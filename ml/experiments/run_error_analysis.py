"""
Error analysis — Chapter 4 §4.12.

False negatives (missed high-risk) and false positives (unnecessary referral).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_metrics import INT_TO_LABEL, LABEL_TO_INT  # noqa: E402
from common.maternal_schema import ALL_FEATURE_COLUMNS  # noqa: E402
from experiments.config import RESULTS_MATERNAL  # noqa: E402
from experiments.final_model import train_final_model  # noqa: E402
from experiments.maternal_io import load_all_splits  # noqa: E402

HIGH_IDX = LABEL_TO_INT["high"]


def _case_records(
    indices: list[int],
    y_test: pd.Series | list,
    pred,
    proba,
    df_test: pd.DataFrame,
    error_type: str,
) -> list[dict]:
    rows = []
    for idx in indices:
        rows.append(
            {
                "index": int(idx),
                "error_type": error_type,
                "true_label": INT_TO_LABEL[int(y_test[idx]) if hasattr(y_test, '__getitem__') else y_test[idx]],
                "predicted_label": INT_TO_LABEL[int(pred[idx])],
                "prob_high": float(proba[idx, HIGH_IDX]),
                "features": {
                    c: float(df_test.iloc[idx][c]) for c in ALL_FEATURE_COLUMNS
                },
            }
        )
    return rows


def run_error_analysis() -> dict:
    model, meta = train_final_model(combine_train_val=True)
    splits = load_all_splits(feature_set="all")
    X_test, y_test, df_test = splits["test"]
    pred = model.predict(X_test)
    proba = model.predict_proba(X_test)

    fn_idx = [i for i in range(len(y_test)) if y_test[i] == HIGH_IDX and pred[i] != HIGH_IDX]
    fp_idx = [i for i in range(len(y_test)) if y_test[i] != HIGH_IDX and pred[i] == HIGH_IDX]

    fn_cases = _case_records(fn_idx, y_test, pred, proba, df_test, "false_negative")
    fp_cases = _case_records(fp_idx, y_test, pred, proba, df_test, "false_positive")

    # Summary stats for error groups vs correct high-risk
    def _mean_features(idxs: list[int]) -> dict:
        if not idxs:
            return {}
        sub = df_test.iloc[idxs][ALL_FEATURE_COLUMNS]
        return sub.mean().round(4).to_dict()

    tp_idx = [i for i in range(len(y_test)) if y_test[i] == HIGH_IDX and pred[i] == HIGH_IDX]

    return {
        "confusion_summary": {
            "false_negatives": len(fn_idx),
            "false_positives": len(fp_idx),
            "true_positives_high": len(tp_idx),
            "n_test": len(y_test),
        },
        "mean_features_false_negatives": _mean_features(fn_idx),
        "mean_features_false_positives": _mean_features(fp_idx),
        "mean_features_true_positives_high": _mean_features(tp_idx),
        "false_negative_cases": fn_cases,
        "false_positive_cases": fp_cases,
        "meta": meta,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out-dir", type=Path, default=RESULTS_MATERNAL / "error_analysis")
    args = parser.parse_args()

    results = run_error_analysis()
    args.out_dir.mkdir(parents=True, exist_ok=True)
    json_path = args.out_dir / "error_analysis.json"
    json_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results["confusion_summary"], indent=2))
    print(f"Saved → {json_path}")


if __name__ == "__main__":
    main()
