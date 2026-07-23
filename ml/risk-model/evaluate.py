"""
Evaluate trained GBDT risk model vs v0.1-rules on the holdout test split.

Exit code 1 if --strict-gate is set and high-risk recall is below rules.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.features import FEATURE_COLUMNS, int_to_label  # noqa: E402
from common.metrics import label_distribution, summarize  # noqa: E402
from common.rules import assess_risk_rules  # noqa: E402


def load_jsonl(path: Path, split: str | None = None) -> pd.DataFrame:
    rows = []
    with path.open(encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            if split and row.get("split") != split:
                continue
            flat = dict(row["features"])
            flat["true_risk_level"] = row["true_risk_level"]
            flat["id"] = row["id"]
            flat["split"] = row["split"]
            rows.append(flat)
    if not rows:
        raise SystemExit(f"No rows for split={split!r} in {path}")
    return pd.DataFrame(rows)


def unwrap_model(raw: Any) -> tuple[Any, str]:
    if isinstance(raw, dict) and "model" in raw:
        return raw["model"], str(raw.get("framework", "unknown"))
    return raw, "unknown"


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
        "--model-dir",
        type=Path,
        default=Path(__file__).resolve().parent / "models",
    )
    parser.add_argument("--split", default="test", choices=["train", "val", "test"])
    parser.add_argument(
        "--report",
        type=Path,
        default=None,
        help="Optional path for metrics JSON (default: models/eval_<split>.json)",
    )
    parser.add_argument(
        "--strict-gate",
        action="store_true",
        help="Exit non-zero if model does not beat rules on macro-F1 and high-risk recall",
    )
    args = parser.parse_args()

    model_path = args.model_dir / "model.joblib"
    if not model_path.exists():
        raise SystemExit(f"Missing {model_path}. Run: python ml/risk-model/train.py")

    model, framework = unwrap_model(joblib.load(model_path))
    df = load_jsonl(args.data, split=args.split)
    x = df[FEATURE_COLUMNS].astype(float)
    y_true = df["true_risk_level"].tolist()
    y_pred = [int_to_label(int(p)) for p in model.predict(x)]
    y_rules = [
        assess_risk_rules({col: row[col] for col in FEATURE_COLUMNS})["risk_level"]
        for _, row in df.iterrows()
    ]

    report = {
        "split": args.split,
        "n": len(df),
        "framework": framework,
        "label_distribution": label_distribution(y_true),
        "gbdt": summarize(y_true, y_pred),
        "rules_v0_1": summarize(y_true, y_rules),
    }
    gbdt = report["gbdt"]
    rules = report["rules_v0_1"]
    report["comparison"] = {
        "macro_f1_delta": gbdt["macro_f1"] - rules["macro_f1"],
        "accuracy_delta": gbdt["accuracy"] - rules["accuracy"],
        "high_risk_recall_delta": gbdt["high_risk_recall"] - rules["high_risk_recall"],
        "beats_rules_macro_f1": gbdt["macro_f1"] >= rules["macro_f1"],
        "beats_rules_high_recall": gbdt["high_risk_recall"] >= rules["high_risk_recall"],
    }
    report["promotion_gate"] = {
        "passed": (
            report["comparison"]["beats_rules_macro_f1"]
            and report["comparison"]["beats_rules_high_recall"]
        ),
        "criteria": "macro_f1 >= rules AND high_risk_recall >= rules",
    }

    report_path = args.report or (args.model_dir / f"eval_{args.split}.json")
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    print(json.dumps(report, indent=2))
    print(f"\nWrote {report_path}")

    if args.strict_gate and not report["promotion_gate"]["passed"]:
        raise SystemExit("Promotion gate failed: GBDT did not beat rules safely.")


if __name__ == "__main__":
    main()
