"""
Hyperparameter optimisation with Optuna — Chapter 4 §4.6.

Compares default LightGBM vs Bayesian-optimised LightGBM.
Objective: validation high-risk recall (primary), macro-F1 (tie-breaker).

Uses 8 engineered features + class weighting (best settings from Phases 3–4).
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


DEFAULT_PARAMS = {
    "n_estimators": 200,
    "learning_rate": 0.05,
    "num_leaves": 31,
    "min_child_samples": 20,
    "feature_fraction": 1.0,
    "bagging_fraction": 1.0,
    "bagging_freq": 0,
    "reg_alpha": 0.0,
    "reg_lambda": 0.0,
}


def _make_lgbm(y_train: np.ndarray, params: dict):
    import lightgbm as lgb

    from experiments.model_registry import _class_weights

    return lgb.LGBMClassifier(
        n_estimators=params["n_estimators"],
        learning_rate=params["learning_rate"],
        num_leaves=params["num_leaves"],
        min_child_samples=params["min_child_samples"],
        colsample_bytree=params["feature_fraction"],
        subsample=params["bagging_fraction"],
        subsample_freq=params["bagging_freq"],
        reg_alpha=params["reg_alpha"],
        reg_lambda=params["reg_lambda"],
        class_weight=_class_weights(y_train),
        random_state=RANDOM_SEED,
        verbose=-1,
        n_jobs=-1,
    )


def _evaluate_model(model, X_val, y_val, X_test, y_test) -> dict:
    val_pred, val_proba, val_ms = timed_predict(model, X_val)
    test_pred, test_proba, test_ms = timed_predict(model, X_test)
    return {
        "val": evaluate_classifier(y_val, val_pred, val_proba),
        "test": evaluate_classifier(y_test, test_pred, test_proba),
        "inference_ms_per_sample": {
            "val": round(val_ms, 4),
            "test": round(test_ms, 4),
        },
    }


def run_default(
    X_train, y_train, X_val, y_val, X_test, y_test
) -> dict:
    model = build_lightgbm(y_train, class_weight_mode="balanced")
    fit_model(model, X_train, y_train)
    metrics = _evaluate_model(model, X_val, y_val, X_test, y_test)
    return {
        "label": "default",
        "params": DEFAULT_PARAMS,
        "metrics": metrics,
    }


def run_optuna(
    X_train,
    y_train,
    X_val,
    y_val,
    X_test,
    y_test,
    n_trials: int,
) -> dict:
    import optuna

    optuna.logging.set_verbosity(optuna.logging.WARNING)

    def objective(trial: optuna.Trial) -> float:
        params = {
            "n_estimators": trial.suggest_int("n_estimators", 100, 400),
            "learning_rate": trial.suggest_float("learning_rate", 0.01, 0.2, log=True),
            "num_leaves": trial.suggest_int("num_leaves", 8, 64),
            "min_child_samples": trial.suggest_int("min_child_samples", 5, 40),
            "feature_fraction": trial.suggest_float("feature_fraction", 0.6, 1.0),
            "bagging_fraction": trial.suggest_float("bagging_fraction", 0.6, 1.0),
            "bagging_freq": trial.suggest_int("bagging_freq", 0, 5),
            "reg_alpha": trial.suggest_float("reg_alpha", 1e-3, 10.0, log=True),
            "reg_lambda": trial.suggest_float("reg_lambda", 1e-3, 10.0, log=True),
        }
        model = _make_lgbm(y_train, params)
        model.fit(X_train, y_train)
        val_pred = model.predict(X_val)
        val_metrics = evaluate_classifier(y_val, val_pred)
        # Optuna maximises; store tie-breaker for reporting
        trial.set_user_attr("macro_f1", val_metrics["macro_f1"])
        trial.set_user_attr("roc_auc", val_metrics["roc_auc_ovr"])
        return val_metrics["high_risk_recall"]

    study = optuna.create_study(
        direction="maximize",
        sampler=optuna.samplers.TPESampler(seed=RANDOM_SEED),
    )
    study.optimize(objective, n_trials=n_trials, show_progress_bar=False)

    # Re-rank trials: high_risk_recall first, macro_f1 tie-break (Ch.3)
    best_trial = max(
        study.trials,
        key=lambda t: (
            t.value if t.value is not None else -1.0,
            t.user_attrs.get("macro_f1", 0.0),
        ),
    )
    best_params = best_trial.params
    # Restore fixed keys not in trial params
    full_params = {**DEFAULT_PARAMS, **best_params}

    model = _make_lgbm(y_train, full_params)
    model.fit(X_train, y_train)
    metrics = _evaluate_model(model, X_val, y_val, X_test, y_test)

    trial_log = [
        {
            "trial": t.number,
            "high_risk_recall": t.value,
            "macro_f1": t.user_attrs.get("macro_f1"),
            "roc_auc_ovr": t.user_attrs.get("roc_auc"),
            "params": t.params,
        }
        for t in study.trials
        if t.value is not None
    ]

    return {
        "label": "optuna",
        "params": full_params,
        "best_trial": best_trial.number,
        "n_trials": n_trials,
        "study_best_value": best_trial.value,
        "trials": trial_log,
        "metrics": metrics,
    }


def run_hyperopt(n_trials: int = 50) -> dict:
    splits = load_all_splits(feature_set="all")
    X_train, y_train, _ = splits["train"]
    X_val, y_val, _ = splits["val"]
    X_test, y_test, _ = splits["test"]

    print("Training default LightGBM...")
    default = run_default(X_train, y_train, X_val, y_val, X_test, y_test)

    print(f"Running Optuna ({n_trials} trials)...")
    tuned = run_optuna(
        X_train, y_train, X_val, y_val, X_test, y_test, n_trials=n_trials
    )

    improved = (
        tuned["metrics"]["val"]["high_risk_recall"]
        > default["metrics"]["val"]["high_risk_recall"]
        or (
            tuned["metrics"]["val"]["high_risk_recall"]
            == default["metrics"]["val"]["high_risk_recall"]
            and tuned["metrics"]["val"]["macro_f1"]
            > default["metrics"]["val"]["macro_f1"]
        )
    )

    results = {
        "default": default,
        "optuna": tuned,
        "_meta": {
            "model": "lightgbm",
            "features": ALL_FEATURE_COLUMNS,
            "class_weight": "balanced",
            "random_seed": RANDOM_SEED,
            "n_trials": n_trials,
            "optuna_improved_over_default": improved,
        },
    }
    return results


def _comparison_table(results: dict) -> pd.DataFrame:
    rows = []
    for key in ("default", "optuna"):
        m = results[key]["metrics"]
        for split in ("val", "test"):
            s = m[split]
            rows.append(
                {
                    "variant": results[key]["label"],
                    "split": split,
                    "accuracy": s["accuracy"],
                    "macro_f1": s["macro_f1"],
                    "high_risk_recall": s["high_risk_recall"],
                    "roc_auc_ovr": s["roc_auc_ovr"],
                }
            )
    return pd.DataFrame(rows)


def plot_comparison(df: pd.DataFrame, out_path: Path) -> None:
    test_df = df[df["split"] == "test"].copy()
    sns.set_theme(style="whitegrid", context="paper")
    fig, ax = plt.subplots(figsize=(8, 4))
    melted = test_df.melt(
        id_vars=["variant"],
        value_vars=["macro_f1", "high_risk_recall", "accuracy"],
        var_name="metric",
        value_name="score",
    )
    sns.barplot(data=melted, x="variant", y="score", hue="metric", ax=ax)
    ax.set_ylim(0, 1.05)
    ax.set_title("Default vs Optuna-tuned LightGBM (test set)")
    ax.set_xlabel("")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--trials", type=int, default=50, help="Optuna trial count")
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=RESULTS_MATERNAL / "hyperopt",
    )
    args = parser.parse_args()

    results = run_hyperopt(n_trials=args.trials)
    args.out_dir.mkdir(parents=True, exist_ok=True)

    json_path = args.out_dir / "hyperopt_results.json"
    json_path.write_text(json.dumps(results, indent=2), encoding="utf-8")

    table = _comparison_table(results)
    csv_path = args.out_dir / "hyperopt_summary.csv"
    table.to_csv(csv_path, index=False)

    fig_path = args.out_dir / "hyperopt_test.png"
    plot_comparison(table, fig_path)

    print(json.dumps({"json": str(json_path), "csv": str(csv_path), "figure": str(fig_path)}, indent=2))
    d = results["default"]["metrics"]["val"]["high_risk_recall"]
    o = results["optuna"]["metrics"]["val"]["high_risk_recall"]
    print(f"\nVal high-risk recall: default={d:.3f}  optuna={o:.3f}")
    print(f"Best params: {json.dumps(results['optuna']['params'], indent=2)}")


if __name__ == "__main__":
    main()
