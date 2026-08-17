"""
Class imbalance ablation — Chapter 4 §4.5.

Experiment D: no balancing
Experiment E: SMOTE on training data only (Ch.3 — no leakage to val/test)
Experiment F: cost-sensitive class weighting (LightGBM balanced weights)

Uses all 8 features (best feature set from Phase 3).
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

from common.maternal_metrics import evaluate_classifier, timed_predict  # noqa: E402
from common.maternal_schema import ALL_FEATURE_COLUMNS  # noqa: E402
from experiments.config import RANDOM_SEED, RESULTS_MATERNAL  # noqa: E402
from experiments.maternal_io import load_all_splits  # noqa: E402
from experiments.model_registry import build_lightgbm, fit_model  # noqa: E402


def _apply_smote(
    X_train: np.ndarray, y_train: np.ndarray
) -> tuple[np.ndarray, np.ndarray, dict]:
    from imblearn.over_sampling import SMOTE

    smote = SMOTE(random_state=RANDOM_SEED)
    X_res, y_res = smote.fit_resample(X_train, y_train)
    meta = {
        "n_train_before": int(len(y_train)),
        "n_train_after": int(len(y_res)),
        "class_counts_before": {
            str(k): int(v) for k, v in zip(*np.unique(y_train, return_counts=True))
        },
        "class_counts_after": {
            str(k): int(v) for k, v in zip(*np.unique(y_res, return_counts=True))
        },
    }
    return X_res, y_res, meta


def _run_one(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
    X_test: np.ndarray,
    y_test: np.ndarray,
    experiment: str,
    imbalance: str,
    smote_meta: dict | None = None,
) -> dict:
    if imbalance == "smote":
        cw_mode = "none"
    elif imbalance == "class_weight":
        cw_mode = "balanced"
    elif imbalance == "none":
        cw_mode = "none"
    else:
        raise ValueError(f"Unknown imbalance mode: {imbalance}")

    model = build_lightgbm(y_train, class_weight_mode=cw_mode)
    fit_model(model, X_train, y_train)

    val_pred, val_proba, val_ms = timed_predict(model, X_val)
    test_pred, test_proba, test_ms = timed_predict(model, X_test)

    result = {
        "experiment": experiment,
        "imbalance_method": imbalance,
        "class_weight_mode": cw_mode,
        "n_train": int(len(y_train)),
        "features": ALL_FEATURE_COLUMNS,
        "val": evaluate_classifier(y_val, val_pred, val_proba),
        "test": evaluate_classifier(y_test, test_pred, test_proba),
        "inference_ms_per_sample": {
            "val": round(val_ms, 4),
            "test": round(test_ms, 4),
        },
    }
    if smote_meta:
        result["smote"] = smote_meta
    return result


def run_ablation() -> dict:
    splits = load_all_splits(feature_set="all")
    X_train, y_train, _ = splits["train"]
    X_val, y_val, _ = splits["val"]
    X_test, y_test, _ = splits["test"]

    print("Experiment D — no balancing...")
    exp_d = _run_one(
        X_train, y_train, X_val, y_val, X_test, y_test,
        "D_none", "none",
    )

    print("Experiment E — SMOTE (train only)...")
    X_smote, y_smote, smote_meta = _apply_smote(X_train, y_train)
    exp_e = _run_one(
        X_smote, y_smote, X_val, y_val, X_test, y_test,
        "E_smote", "smote", smote_meta=smote_meta,
    )

    print("Experiment F — class weighting...")
    exp_f = _run_one(
        X_train, y_train, X_val, y_val, X_test, y_test,
        "F_class_weight", "class_weight",
    )

    results = {
        "D_none": exp_d,
        "E_smote": exp_e,
        "F_class_weight": exp_f,
        "_meta": {
            "model": "lightgbm",
            "n_features": len(ALL_FEATURE_COLUMNS),
            "random_seed": RANDOM_SEED,
            "question": "How does class-imbalance handling affect high-risk recall and calibration?",
        },
    }

    best_key = max(
        ("D_none", "E_smote", "F_class_weight"),
        key=lambda k: (
            results[k]["val"]["high_risk_recall"],
            results[k]["val"]["macro_f1"],
        ),
    )
    results["_best_method"] = {
        "name": best_key,
        "imbalance_method": results[best_key]["imbalance_method"],
        "val_high_risk_recall": results[best_key]["val"]["high_risk_recall"],
    }
    return results


def _summary_table(results: dict) -> pd.DataFrame:
    rows = []
    for key in ("D_none", "E_smote", "F_class_weight"):
        res = results[key]
        for split in ("val", "test"):
            m = res[split]
            rows.append(
                {
                    "experiment": res["experiment"],
                    "imbalance_method": res["imbalance_method"],
                    "n_train": res["n_train"],
                    "split": split,
                    "accuracy": m["accuracy"],
                    "macro_f1": m["macro_f1"],
                    "high_risk_recall": m["high_risk_recall"],
                    "high_risk_specificity": m["high_risk_specificity"],
                    "roc_auc_ovr": m["roc_auc_ovr"],
                }
            )
    return pd.DataFrame(rows)


def plot_ablation(df: pd.DataFrame, out_path: Path) -> None:
    test_df = df[df["split"] == "test"].copy()
    sns.set_theme(style="whitegrid", context="paper")
    fig, axes = plt.subplots(1, 2, figsize=(10, 4))
    for ax, metric in zip(axes, ("macro_f1", "high_risk_recall")):
        sns.barplot(
            data=test_df,
            x="imbalance_method",
            y=metric,
            hue="imbalance_method",
            palette="muted",
            legend=False,
            ax=ax,
        )
        ax.set_ylim(0, 1.05)
        ax.set_title(metric.replace("_", " ").title())
        ax.set_xlabel("Imbalance method")
    fig.suptitle("Class imbalance ablation — LightGBM (test set)", y=1.02)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=RESULTS_MATERNAL / "imbalance_ablation",
    )
    args = parser.parse_args()

    results = run_ablation()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    json_path = args.out_dir / "imbalance_results.json"
    json_path.write_text(json.dumps(results, indent=2), encoding="utf-8")

    table = _summary_table(results)
    csv_path = args.out_dir / "imbalance_summary.csv"
    table.to_csv(csv_path, index=False)

    fig_path = args.out_dir / "imbalance_test.png"
    plot_ablation(table, fig_path)

    print(json.dumps({"json": str(json_path), "csv": str(csv_path), "figure": str(fig_path)}, indent=2))
    print(f"\nBest method: {results['_best_method']['imbalance_method']}")


if __name__ == "__main__":
    main()
