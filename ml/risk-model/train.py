"""
Train a gradient-boosted risk classifier on labeled encounter JSONL.

Prefers LightGBM; falls back to sklearn HistGradientBoosting if OpenMP/libomp
is unavailable (common on macOS without `brew install libomp`).

Writes model artifact + metrics manifest under ml/risk-model/models/.
Production API continues to use v0.1-rules until a promotion gate passes.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.utils.class_weight import compute_class_weight

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.features import FEATURE_COLUMNS, int_to_label, label_to_int  # noqa: E402
from common.metrics import summarize  # noqa: E402
from common.rules import assess_risk_rules  # noqa: E402

MODEL_NAME = "maternal_child_risk"
MODEL_VERSION = "v0.2-gbdt"


def _try_import_lightgbm():
    try:
        import lightgbm as lgb  # noqa: WPS410

        return lgb
    except (ImportError, OSError) as exc:
        print(f"LightGBM unavailable ({exc}); using sklearn HistGradientBoosting.")
        return None


def load_jsonl(path: Path) -> pd.DataFrame:
    rows = []
    with path.open(encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            flat = dict(row["features"])
            flat["split"] = row["split"]
            flat["true_risk_level"] = row["true_risk_level"]
            flat["id"] = row["id"]
            rows.append(flat)
    if not rows:
        raise SystemExit(f"No rows found in {path}")
    return pd.DataFrame(rows)


def frame_xy(df: pd.DataFrame) -> tuple[pd.DataFrame, np.ndarray, list[str]]:
    x = df[FEATURE_COLUMNS].astype(float)
    labels = df["true_risk_level"].tolist()
    y = np.array([label_to_int(label) for label in labels], dtype=np.int32)
    return x, y, labels


def sample_weights(y_train: np.ndarray) -> np.ndarray:
    classes = np.unique(y_train)
    weights = compute_class_weight("balanced", classes=classes, y=y_train)
    weight_map = {int(c): float(w) for c, w in zip(classes, weights)}
    return np.array([weight_map[int(y)] for y in y_train], dtype=float)


def train_model(x_train: pd.DataFrame, y_train: np.ndarray) -> tuple[Any, str]:
    lgb = _try_import_lightgbm()
    sw = sample_weights(y_train)

    if lgb is not None:
        classes = np.unique(y_train)
        weights = compute_class_weight("balanced", classes=classes, y=y_train)
        class_weight = {int(c): float(w) for c, w in zip(classes, weights)}
        model = lgb.LGBMClassifier(
            objective="multiclass",
            num_class=3,
            n_estimators=200,
            learning_rate=0.05,
            num_leaves=31,
            subsample=0.9,
            colsample_bytree=0.9,
            class_weight=class_weight,
            random_state=42,
            verbosity=-1,
        )
        model.fit(x_train, y_train)
        return model, "lightgbm"

    model = HistGradientBoostingClassifier(
        max_depth=6,
        learning_rate=0.05,
        max_iter=200,
        random_state=42,
    )
    model.fit(x_train, y_train, sample_weight=sw)
    return model, "sklearn_hist_gradient_boosting"


def predict_labels(model: Any, x: pd.DataFrame) -> list[str]:
    preds = model.predict(x)
    return [int_to_label(int(p)) for p in preds]


def feature_importance(model: Any, framework: str) -> dict[str, float]:
    if framework == "lightgbm" and hasattr(model, "feature_importances_"):
        values = model.feature_importances_
    elif hasattr(model, "feature_importances_"):
        values = model.feature_importances_
    else:
        return {}
    return {
        col: float(val)
        for col, val in sorted(
            zip(FEATURE_COLUMNS, values),
            key=lambda item: item[1],
            reverse=True,
        )
    }


def rule_labels(df: pd.DataFrame) -> list[str]:
    return [
        assess_risk_rules({col: row[col] for col in FEATURE_COLUMNS})["risk_level"]
        for _, row in df.iterrows()
    ]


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
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parent / "models",
    )
    args = parser.parse_args()

    if not args.data.exists():
        raise SystemExit(
            f"Missing dataset {args.data}. Run: python ml/datasets/generate_synthetic.py"
        )

    df = load_jsonl(args.data)
    train_df = df[df["split"] == "train"]
    val_df = df[df["split"] == "val"]
    if train_df.empty:
        raise SystemExit("No train split rows in dataset")

    x_train, y_train, _ = frame_xy(train_df)
    model, framework = train_model(x_train, y_train)

    metrics = {}
    for split_name, split_df in ("train", train_df), ("val", val_df):
        if split_df.empty:
            continue
        x_split, _, y_true = frame_xy(split_df)
        y_pred = predict_labels(model, x_split)
        y_rules = rule_labels(split_df)
        metrics[split_name] = {
            "gbdt": summarize(y_true, y_pred),
            "rules_v0_1": summarize(y_true, y_rules),
        }

    args.out.mkdir(parents=True, exist_ok=True)
    model_path = args.out / "model.joblib"
    joblib.dump({"model": model, "framework": framework, "features": FEATURE_COLUMNS}, model_path)

    val_gbdt = metrics.get("val", {}).get("gbdt", {})
    val_rules = metrics.get("val", {}).get("rules_v0_1", {})
    promote = False
    if val_gbdt and val_rules:
        promote = (
            val_gbdt["macro_f1"] >= val_rules["macro_f1"]
            and val_gbdt["high_risk_recall"] >= val_rules["high_risk_recall"]
        )

    manifest = {
        "name": MODEL_NAME,
        "version": MODEL_VERSION,
        "framework": framework,
        "status": "trained",
        "features": FEATURE_COLUMNS,
        "artifact": str(model_path.name),
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "data_path": str(args.data),
        "n_train": int(len(train_df)),
        "n_val": int(len(val_df)),
        "metrics": metrics,
        "feature_importance": feature_importance(model, framework),
        "promotion_gate": {
            "criteria": "val macro_f1 >= rules AND val high_risk_recall >= rules",
            "passed": promote,
            "serve_in_api": False,
            "notes": "API continues to use v0.1-rules until explicitly switched.",
        },
        "export_targets": ["onnx", "tflite"],
    }
    manifest_path = args.out / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    print(
        json.dumps(
            {
                "model": str(model_path),
                "manifest": str(manifest_path),
                "framework": framework,
                "val_macro_f1_gbdt": val_gbdt.get("macro_f1"),
                "val_macro_f1_rules": val_rules.get("macro_f1"),
                "val_high_recall_gbdt": val_gbdt.get("high_risk_recall"),
                "val_high_recall_rules": val_rules.get("high_risk_recall"),
                "promotion_gate_passed": promote,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
