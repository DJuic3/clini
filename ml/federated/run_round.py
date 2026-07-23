"""
Run one simulated federated learning round across synthetic facility partitions.

Example:
  python ml/federated/run_round.py --facilities 3 --data data/synthetic/encounters_labeled.jsonl
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.features import FEATURE_COLUMNS, int_to_label, label_to_int  # noqa: E402
from common.metrics import summarize  # noqa: E402
from common.rules import assess_risk_rules  # noqa: E402
from federated.client import train_local  # noqa: E402
from federated.server import fedavg, write_round_artifact  # noqa: E402

FACILITY_NAMES = [
    "SENGA-01",
    "MKOBA-01",
    "GWERU-CENTRAL",
    "SHURUGWI-01",
    "CHIWUNDURA-01",
]


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    rows = []
    with path.open(encoding="utf-8") as fh:
        for line in fh:
            if line.strip():
                rows.append(json.loads(line))
    if not rows:
        raise SystemExit(f"No rows in {path}")
    return rows


def partition_by_facility(
    rows: list[dict[str, Any]], n_facilities: int
) -> dict[str, list[dict[str, Any]]]:
    names = FACILITY_NAMES[:n_facilities]
    if len(names) < n_facilities:
        names = [f"FAC-{i+1:02d}" for i in range(n_facilities)]
    buckets: dict[str, list[dict[str, Any]]] = {name: [] for name in names}
    for row in rows:
        # Stable partition without using PHI — hash of synthetic id.
        key = abs(hash(str(row.get("id")))) % n_facilities
        buckets[names[key]].append(row)
    return {k: v for k, v in buckets.items() if v}


def frame_xy(rows: list[dict[str, Any]]) -> tuple[np.ndarray, np.ndarray, list[str]]:
    df = pd.DataFrame([{**r["features"], "y": r["true_risk_level"]} for r in rows])
    x = df[FEATURE_COLUMNS].astype(float).to_numpy()
    labels = df["y"].tolist()
    y = np.array([label_to_int(label) for label in labels], dtype=int)
    return x, y, labels


def predict_from_weights(
    coef: np.ndarray,
    intercept: np.ndarray,
    x: np.ndarray,
    mean: np.ndarray | None = None,
    scale: np.ndarray | None = None,
) -> list[str]:
    if mean is not None and scale is not None:
        safe_scale = np.where(np.asarray(scale) == 0, 1.0, scale)
        x = (x - mean) / safe_scale
    logits = np.einsum("ij,kj->ik", x, coef) + intercept
    preds = np.argmax(logits, axis=1)
    return [int_to_label(int(p)) for p in preds]


def evaluate_rules(rows: list[dict[str, Any]]) -> dict:
    y_true = [r["true_risk_level"] for r in rows]
    y_pred = [
        assess_risk_rules(r["features"])["risk_level"] for r in rows
    ]
    return summarize(y_true, y_pred)


def train_central(rows: list[dict[str, Any]]) -> tuple[LogisticRegression, StandardScaler, dict]:
    x, y, labels = frame_xy(rows)
    scaler = StandardScaler()
    x_scaled = scaler.fit_transform(x)
    model = LogisticRegression(
        solver="lbfgs",
        max_iter=800,
        class_weight="balanced",
        random_state=42,
    )
    model.fit(x_scaled, y)
    y_pred = [int_to_label(int(p)) for p in model.predict(x_scaled)]
    return model, scaler, summarize(labels, y_pred)


def next_round_number(rounds_dir: Path) -> int:
    existing = sorted(rounds_dir.glob("round_*.json"))
    nums = []
    for path in existing:
        if path.name.endswith("_weights.json"):
            continue
        try:
            nums.append(int(path.stem.split("_")[1]))
        except (IndexError, ValueError):
            continue
    return (max(nums) + 1) if nums else 1


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--data",
        type=Path,
        default=Path(__file__).resolve().parents[2]
        / "data"
        / "synthetic"
        / "encounters_labeled.jsonl",
    )
    parser.add_argument("--facilities", type=int, default=3)
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parent / "rounds",
    )
    args = parser.parse_args()

    if not args.data.exists():
        raise SystemExit(
            f"Missing {args.data}. Generate with: python ml/datasets/generate_synthetic.py"
        )

    rows = load_jsonl(args.data)
    train_rows = [r for r in rows if r.get("split") == "train"] or rows
    test_rows = [r for r in rows if r.get("split") == "test"]
    if not test_rows:
        # Hold out 15% by id hash if no split present.
        test_rows = [r for r in rows if abs(hash(str(r.get("id")))) % 100 >= 85]
        train_rows = [r for r in rows if r not in test_rows]

    partitions = partition_by_facility(train_rows, args.facilities)
    updates = []
    for facility_id, local_rows in partitions.items():
        updates.append(train_local(local_rows, facility_id))

    aggregated = fedavg(updates)
    coef = np.asarray(aggregated["coef"], dtype=float)
    intercept = np.asarray(aggregated["intercept"], dtype=float)
    mean = np.asarray(aggregated["scaler_mean"], dtype=float)
    scale = np.asarray(aggregated["scaler_scale"], dtype=float)

    x_test, _, y_true = frame_xy(test_rows)
    fed_pred = predict_from_weights(coef, intercept, x_test, mean, scale)
    fed_metrics = summarize(y_true, fed_pred)

    central_model, central_scaler, _ = train_central(train_rows)
    central_pred = [
        int_to_label(int(p))
        for p in central_model.predict(central_scaler.transform(x_test))
    ]
    central_metrics = summarize(y_true, central_pred)
    rules_metrics = evaluate_rules(test_rows)

    round_number = next_round_number(args.out)
    metrics = {
        "features": FEATURE_COLUMNS,
        "n_train": len(train_rows),
        "n_test": len(test_rows),
        "facilities": {
            facility_id: len(local_rows)
            for facility_id, local_rows in partitions.items()
        },
        "federated": fed_metrics,
        "central_logistic": central_metrics,
        "rules_v0_1": rules_metrics,
        "comparison": {
            "fed_vs_central_macro_f1": fed_metrics["macro_f1"]
            - central_metrics["macro_f1"],
            "fed_vs_rules_macro_f1": fed_metrics["macro_f1"] - rules_metrics["macro_f1"],
            "fed_vs_rules_high_recall": fed_metrics["high_risk_recall"]
            - rules_metrics["high_risk_recall"],
            "beats_rules_macro_f1": fed_metrics["macro_f1"] >= rules_metrics["macro_f1"],
            "beats_rules_high_recall": fed_metrics["high_risk_recall"]
            >= rules_metrics["high_risk_recall"],
        },
    }

    path = write_round_artifact(
        round_number=round_number,
        aggregated=aggregated,
        metrics=metrics,
        updates=updates,
        out_dir=args.out,
    )

    # Persist sklearn-compatible global model for optional reuse.
    global_model = LogisticRegression(solver="lbfgs", max_iter=1)
    global_model.classes_ = np.array([0, 1, 2])
    global_model.coef_ = coef
    global_model.intercept_ = intercept
    global_model.n_features_in_ = len(FEATURE_COLUMNS)
    joblib.dump(
        {
            "model": global_model,
            "scaler_mean": mean.tolist(),
            "scaler_scale": scale.tolist(),
            "framework": "fedavg_logistic",
            "features": FEATURE_COLUMNS,
        },
        args.out / f"round_{round_number:03d}_model.joblib",
    )

    print(
        json.dumps(
            {
                "round_path": str(path),
                "round_number": round_number,
                "participants": aggregated["participants"],
                "fed_macro_f1": fed_metrics["macro_f1"],
                "central_macro_f1": central_metrics["macro_f1"],
                "rules_macro_f1": rules_metrics["macro_f1"],
                "fed_high_recall": fed_metrics["high_risk_recall"],
                "rules_high_recall": rules_metrics["high_risk_recall"],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
