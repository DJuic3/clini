"""
Feature engineering ablation — Chapter 4 §4.3.

Experiment A: raw 6 vital signs
Experiment B: raw + engineered (shock index, pulse pressure)
Experiment C: RFE-selected subset from all 8 features (LightGBM primary model)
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
from sklearn.feature_selection import RFE

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_metrics import evaluate_classifier, timed_predict  # noqa: E402
from common.maternal_schema import ALL_FEATURE_COLUMNS, RAW_FEATURE_COLUMNS  # noqa: E402
from experiments.config import RANDOM_SEED, RESULTS_MATERNAL  # noqa: E402
from experiments.maternal_io import load_all_splits  # noqa: E402
from experiments.model_registry import build_model, fit_model  # noqa: E402


def _train_eval(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
    X_test: np.ndarray,
    y_test: np.ndarray,
    feature_names: list[str],
    experiment: str,
) -> dict:
    model = build_model("lightgbm", y_train)
    fit_model(model, X_train, y_train)

    val_pred, val_proba, val_ms = timed_predict(model, X_val)
    test_pred, test_proba, test_ms = timed_predict(model, X_test)

    importances: dict[str, float] = {}
    if hasattr(model, "feature_importances_"):
        for name, imp in zip(feature_names, model.feature_importances_):
            importances[name] = float(imp)

    return {
        "experiment": experiment,
        "model": "lightgbm",
        "n_features": len(feature_names),
        "features": feature_names,
        "feature_importance": importances,
        "val": evaluate_classifier(y_val, val_pred, val_proba),
        "test": evaluate_classifier(y_test, test_pred, test_proba),
        "inference_ms_per_sample": {
            "val": round(val_ms, 4),
            "test": round(test_ms, 4),
        },
    }


def _select_features_rfe(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
    feature_names: list[str],
) -> tuple[list[str], int, dict[int, float]]:
    """Pick feature count by validation high-risk recall (Ch.3 RFE)."""
    base = build_model("lightgbm", y_train)
    scores: dict[int, float] = {}
    selected_by_n: dict[int, list[str]] = {}

    for n in range(max(4, len(feature_names) - 2), len(feature_names) + 1):
        rfe = RFE(estimator=build_model("lightgbm", y_train), n_features_to_select=n, step=1)
        rfe.fit(X_train, y_train)
        mask = rfe.support_
        names = [f for f, keep in zip(feature_names, mask) if keep]
        selected_by_n[n] = names

        X_val_sel = X_val[:, mask]
        model = build_model("lightgbm", y_train)
        fit_model(model, X_train[:, mask], y_train)
        val_pred = model.predict(X_val_sel)
        metrics = evaluate_classifier(y_val, val_pred)
        scores[n] = metrics["high_risk_recall"]

    best_recall = max(scores.values())
    candidates = [n for n, s in scores.items() if s == best_recall]
    best_n = max(candidates)
    return selected_by_n[best_n], best_n, scores


def run_ablation(model_name: str = "lightgbm") -> dict:
    all_splits = load_all_splits(feature_set="all")
    _, y_train, _ = all_splits["train"]
    _, y_val, _ = all_splits["val"]
    _, y_test, _ = all_splits["test"]

    raw_splits = load_all_splits(feature_set="raw")
    X_train_raw, _, _ = raw_splits["train"]
    X_val_raw, _, _ = raw_splits["val"]
    X_test_raw, _, _ = raw_splits["test"]

    X_train_all, _, _ = all_splits["train"]
    X_val_all, _, _ = all_splits["val"]
    X_test_all, _, _ = all_splits["test"]

    print("Experiment A — raw features (n=6)...")
    exp_a = _train_eval(
        X_train_raw,
        y_train,
        X_val_raw,
        y_val,
        X_test_raw,
        y_test,
        RAW_FEATURE_COLUMNS,
        "A_raw",
    )

    print("Experiment B — raw + engineered (n=8)...")
    exp_b = _train_eval(
        X_train_all,
        y_train,
        X_val_all,
        y_val,
        X_test_all,
        y_test,
        ALL_FEATURE_COLUMNS,
        "B_engineered",
    )

    print("Experiment C — RFE feature selection...")
    selected_names, best_n, rfe_scores = _select_features_rfe(
        X_train_all, y_train, X_val_all, y_val, ALL_FEATURE_COLUMNS
    )
    indices = [ALL_FEATURE_COLUMNS.index(n) for n in selected_names]
    X_train_sel = X_train_all[:, indices]
    X_val_sel = X_val_all[:, indices]
    X_test_sel = X_test_all[:, indices]
    exp_c = _train_eval(
        X_train_sel,
        y_train,
        X_val_sel,
        y_val,
        X_test_sel,
        y_test,
        selected_names,
        "C_selected",
    )
    exp_c["rfe_n_selected"] = best_n
    exp_c["rfe_val_recall_by_n"] = {str(k): v for k, v in rfe_scores.items()}

    results = {
        "A_raw": exp_a,
        "B_engineered": exp_b,
        "C_selected": exp_c,
        "_meta": {
            "primary_model": model_name,
            "random_seed": RANDOM_SEED,
            "question": "Does clinically informed feature engineering improve predictive performance?",
        },
    }

    # Best experiment by val high-risk recall
    best_key = max(
        ("A_raw", "B_engineered", "C_selected"),
        key=lambda k: (
            results[k]["val"]["high_risk_recall"],
            results[k]["val"]["macro_f1"],
        ),
    )
    results["_best_experiment"] = {
        "name": best_key,
        "val_high_risk_recall": results[best_key]["val"]["high_risk_recall"],
        "features": results[best_key]["features"],
    }
    return results


def _summary_table(results: dict) -> pd.DataFrame:
    rows = []
    for key in ("A_raw", "B_engineered", "C_selected"):
        res = results[key]
        for split in ("val", "test"):
            m = res[split]
            rows.append(
                {
                    "experiment": res["experiment"],
                    "n_features": res["n_features"],
                    "split": split,
                    "accuracy": m["accuracy"],
                    "macro_f1": m["macro_f1"],
                    "high_risk_recall": m["high_risk_recall"],
                    "roc_auc_ovr": m["roc_auc_ovr"],
                }
            )
    return pd.DataFrame(rows)


def plot_ablation(df: pd.DataFrame, out_path: Path) -> None:
    test_df = df[df["split"] == "test"].copy()
    sns.set_theme(style="whitegrid", context="paper")
    fig, axes = plt.subplots(1, 2, figsize=(11, 4))

    metrics = ["macro_f1", "high_risk_recall"]
    for ax, metric in zip(axes, metrics):
        sns.barplot(
            data=test_df,
            x="experiment",
            y=metric,
            hue="experiment",
            palette="Set2",
            legend=False,
            ax=ax,
        )
        ax.set_ylim(0, 1.05)
        ax.set_title(metric.replace("_", " ").title())
        ax.set_xlabel("")

    fig.suptitle("Feature engineering ablation — LightGBM (test set)", y=1.02)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=RESULTS_MATERNAL / "feature_ablation",
    )
    args = parser.parse_args()

    results = run_ablation()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    json_path = args.out_dir / "ablation_results.json"
    json_path.write_text(json.dumps(results, indent=2), encoding="utf-8")

    table = _summary_table(results)
    csv_path = args.out_dir / "ablation_summary.csv"
    table.to_csv(csv_path, index=False)

    fig_path = args.out_dir / "ablation_test.png"
    plot_ablation(table, fig_path)

    print(json.dumps({"json": str(json_path), "csv": str(csv_path), "figure": str(fig_path)}, indent=2))
    print(f"\nBest experiment: {results['_best_experiment']['name']}")
    print(f"Features: {results['_best_experiment']['features']}")


if __name__ == "__main__":
    main()
