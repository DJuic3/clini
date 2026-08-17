"""
Stratified 5-fold cross-validation + bootstrap 95% CIs — Chapter 4 §4.8.

CV runs on train+val combined; bootstrap CIs computed on held-out test set.
Uses Optuna-tuned hyperparameters.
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
from sklearn.model_selection import StratifiedKFold

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_metrics import evaluate_classifier  # noqa: E402
from experiments.config import RANDOM_SEED, RESULTS_MATERNAL  # noqa: E402
from experiments.final_model import load_best_params, load_combined_train_val, train_final_model  # noqa: E402
from experiments.maternal_io import load_all_splits  # noqa: E402
from experiments.run_hyperopt import _make_lgbm  # noqa: E402

METRICS = ("accuracy", "macro_f1", "high_risk_recall", "roc_auc_ovr")


def _bootstrap_ci(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_proba: np.ndarray | None,
    n_boot: int = 1000,
    seed: int = RANDOM_SEED,
) -> dict[str, dict[str, float]]:
    rng = np.random.default_rng(seed)
    n = len(y_true)
    samples: dict[str, list[float]] = {m: [] for m in METRICS}

    for _ in range(n_boot):
        idx = rng.integers(0, n, size=n)
        yt, yp = y_true[idx], y_pred[idx]
        yprob = y_proba[idx] if y_proba is not None else None
        m = evaluate_classifier(yt, yp, yprob)
        for key in METRICS:
            val = m.get(key)
            if val is not None:
                samples[key].append(float(val))

    out: dict[str, dict[str, float]] = {}
    for key, vals in samples.items():
        if not vals:
            continue
        arr = np.array(vals)
        out[key] = {
            "mean": float(arr.mean()),
            "ci_low": float(np.percentile(arr, 2.5)),
            "ci_high": float(np.percentile(arr, 97.5)),
        }
    return out


def run_cv(n_splits: int = 5) -> dict:
    params = load_best_params()
    X, y, _ = load_combined_train_val()
    skf = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=RANDOM_SEED)

    fold_metrics: list[dict] = []
    for fold, (tr_idx, va_idx) in enumerate(skf.split(X, y), start=1):
        model = _make_lgbm(y[tr_idx], params)
        model.fit(X[tr_idx], y[tr_idx])
        pred = model.predict(X[va_idx])
        proba = model.predict_proba(X[va_idx])
        m = evaluate_classifier(y[va_idx], pred, proba)
        fold_metrics.append({"fold": fold, **{k: m[k] for k in METRICS if m.get(k) is not None}})

    summary = {}
    for key in METRICS:
        vals = [f[key] for f in fold_metrics if key in f and f[key] is not None]
        if vals:
            summary[key] = {
                "mean": float(np.mean(vals)),
                "std": float(np.std(vals)),
                "fold_values": vals,
            }

    # Test set — single evaluation with model trained on full train+val
    model, _ = train_final_model(params, combine_train_val=True)
    splits = load_all_splits(feature_set="all")
    X_test, y_test, _ = splits["test"]
    test_pred = model.predict(X_test)
    test_proba = model.predict_proba(X_test)
    test_metrics = evaluate_classifier(y_test, test_pred, test_proba)
    bootstrap = _bootstrap_ci(y_test, test_pred, test_proba)

    return {
        "cv_folds": fold_metrics,
        "cv_summary": summary,
        "test_point_estimate": {k: test_metrics[k] for k in METRICS if test_metrics.get(k) is not None},
        "test_bootstrap_95ci": bootstrap,
        "n_splits": n_splits,
        "params": params,
    }


def plot_cv(summary: dict, out_path: Path) -> None:
    rows = []
    for metric, stats in summary.items():
        rows.append({"metric": metric, "mean": stats["mean"], "std": stats["std"]})
    df = pd.DataFrame(rows)
    sns.set_theme(style="whitegrid", context="paper")
    fig, ax = plt.subplots(figsize=(8, 4))
    sns.barplot(data=df, x="metric", y="mean", hue="metric", legend=False, ax=ax, palette="Blues_d")
    for i, row in df.iterrows():
        ax.errorbar(i, row["mean"], yerr=row["std"], fmt="none", color="black", capsize=4)
    ax.set_ylim(0, 1.05)
    ax.set_title(f"{len(summary)}-fold CV mean ± std (train+val)")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folds", type=int, default=5)
    parser.add_argument("--out-dir", type=Path, default=RESULTS_MATERNAL / "cross_validation")
    args = parser.parse_args()

    results = run_cv(n_splits=args.folds)
    args.out_dir.mkdir(parents=True, exist_ok=True)

    json_path = args.out_dir / "cv_results.json"
    json_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    plot_cv(results["cv_summary"], args.out_dir / "cv_summary.png")

    # Persist final model artifact
    import joblib

    model, meta = train_final_model(combine_train_val=True)
    model_path = args.out_dir / "final_model.joblib"
    joblib.dump(model, model_path)
    meta["artifact"] = str(model_path)
    (args.out_dir / "final_model.meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    print(json.dumps({"results": str(json_path), "model": str(model_path)}, indent=2))
    for k, v in results["cv_summary"].items():
        print(f"  CV {k}: {v['mean']:.3f} ± {v['std']:.3f}")
    print("  Test bootstrap 95% CI (high_risk_recall):", results["test_bootstrap_95ci"].get("high_risk_recall"))


if __name__ == "__main__":
    main()
