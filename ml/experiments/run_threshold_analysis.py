"""
Threshold optimisation for high-risk detection — Chapter 4 §4.10.

Sweeps probability thresholds; selects threshold maximising high-risk recall
subject to minimum specificity (clinical safety vs false referrals).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_metrics import LABEL_TO_INT  # noqa: E402
from experiments.config import RESULTS_MATERNAL  # noqa: E402
from experiments.final_model import train_final_model  # noqa: E402
from experiments.maternal_io import load_all_splits  # noqa: E402

HIGH_IDX = LABEL_TO_INT["high"]


def _metrics_at_threshold(y_true_bin: np.ndarray, p_high: np.ndarray, threshold: float) -> dict:
    pred = (p_high >= threshold).astype(int)
    tp = int(((pred == 1) & (y_true_bin == 1)).sum())
    fn = int(((pred == 0) & (y_true_bin == 1)).sum())
    fp = int(((pred == 1) & (y_true_bin == 0)).sum())
    tn = int(((pred == 0) & (y_true_bin == 0)).sum())
    sens = tp / (tp + fn) if (tp + fn) else 0.0
    spec = tn / (tn + fp) if (tn + fp) else 0.0
    prec = tp / (tp + fp) if (tp + fp) else 0.0
    return {
        "threshold": threshold,
        "sensitivity": sens,
        "specificity": spec,
        "precision": prec,
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
    }


def run_threshold_sweep(
    thresholds: np.ndarray | None = None,
    min_specificity: float = 0.85,
) -> dict:
    if thresholds is None:
        thresholds = np.arange(0.30, 0.71, 0.05)

    model, _ = train_final_model(combine_train_val=True)
    splits = load_all_splits(feature_set="all")
    X_test, y_test, _ = splits["test"]
    p_high = model.predict_proba(X_test)[:, HIGH_IDX]
    y_bin = (y_test == HIGH_IDX).astype(int)

    rows = [_metrics_at_threshold(y_bin, p_high, float(t)) for t in thresholds]

    # Default multiclass argmax threshold (~ implicit 1/3 per class) — use 0.33 for binary high
    default_row = _metrics_at_threshold(y_bin, p_high, 1.0 / 3.0)
    default_row["threshold"] = 0.333

    # Select: max sensitivity where specificity >= min_specificity
    eligible = [r for r in rows if r["specificity"] >= min_specificity]
    if eligible:
        selected = max(eligible, key=lambda r: r["sensitivity"])
    else:
        selected = max(rows, key=lambda r: r["sensitivity"])

    return {
        "sweep": rows,
        "default_threshold_0.33": default_row,
        "selected_threshold": selected,
        "selection_rule": f"max sensitivity with specificity >= {min_specificity}",
        "min_specificity": min_specificity,
    }


def plot_sweep(results: dict, out_path: Path) -> None:
    df = pd.DataFrame(results["sweep"])
    sns.set_theme(style="whitegrid", context="paper")
    fig, ax = plt.subplots(figsize=(8, 4))
    ax.plot(df["threshold"], df["sensitivity"], "o-", label="Sensitivity (high-risk recall)")
    ax.plot(df["threshold"], df["specificity"], "s-", label="Specificity")
    sel = results["selected_threshold"]["threshold"]
    ax.axvline(sel, color="red", linestyle="--", label=f"Selected ({sel:.2f})")
    ax.set_xlabel("Probability threshold")
    ax.set_ylabel("Rate")
    ax.set_ylim(0, 1.05)
    ax.set_title("Threshold optimisation — high-risk vs not-high-risk")
    ax.legend()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--min-specificity", type=float, default=0.85)
    parser.add_argument("--out-dir", type=Path, default=RESULTS_MATERNAL / "threshold")
    args = parser.parse_args()

    results = run_threshold_sweep(min_specificity=args.min_specificity)
    args.out_dir.mkdir(parents=True, exist_ok=True)
    json_path = args.out_dir / "threshold_results.json"
    json_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    plot_sweep(results, args.out_dir / "threshold_sweep.png")
    print(json.dumps({"selected": results["selected_threshold"], "json": str(json_path)}, indent=2))


if __name__ == "__main__":
    main()
