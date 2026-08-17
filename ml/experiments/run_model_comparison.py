"""
Compare candidate classifiers on the UCI maternal health dataset (Chapter 3 Table 3.1).

Trains on the train split, selects by validation high-risk recall, reports test metrics.
Outputs: ml/results/maternal/model_comparison.json + comparison figure.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_metrics import decode_labels, evaluate_classifier, timed_predict  # noqa: E402
from experiments.config import RANDOM_SEED, RESULTS_MATERNAL  # noqa: E402
from experiments.maternal_io import load_all_splits  # noqa: E402
from experiments.model_registry import CANDIDATE_MODELS, build_model, fit_model  # noqa: E402


def _model_size_bytes(model) -> int:
    import io

    buf = io.BytesIO()
    joblib.dump(model, buf)
    return buf.tell()


def run_comparison(
    feature_set: str = "raw",
    models: tuple[str, ...] = CANDIDATE_MODELS,
) -> dict:
    splits = load_all_splits(feature_set=feature_set)
    X_train, y_train, _ = splits["train"]
    X_val, y_val, _ = splits["val"]
    X_test, y_test, _ = splits["test"]

    results: dict[str, dict] = {}
    for name in models:
        print(f"Training {name}...")
        try:
            model = build_model(name, y_train)
            fit_model(model, X_train, y_train)

            val_pred, val_proba, val_ms = timed_predict(model, X_val)
            test_pred, test_proba, test_ms = timed_predict(model, X_test)

            val_metrics = evaluate_classifier(y_val, val_pred, val_proba)
            test_metrics = evaluate_classifier(y_test, test_pred, test_proba)

            results[name] = {
                "status": "ok",
                "feature_set": feature_set,
                "val": val_metrics,
                "test": test_metrics,
                "inference_ms_per_sample": {
                    "val": round(val_ms, 4),
                    "test": round(test_ms, 4),
                },
                "model_size_bytes": _model_size_bytes(model),
            }
            print(
                f"  val high_risk_recall={val_metrics['high_risk_recall']:.3f} "
                f"test macro_f1={test_metrics['macro_f1']:.3f}"
            )
        except Exception as exc:
            results[name] = {"status": "error", "error": str(exc)}
            print(f"  skipped ({exc})")

    ok = {k: v for k, v in results.items() if v.get("status") == "ok"}
    if ok:
        best = max(ok, key=lambda k: (ok[k]["val"]["high_risk_recall"], ok[k]["val"]["macro_f1"]))
        results["_best_model"] = {
            "name": best,
            "selection_criterion": "max val high_risk_recall, tie-break macro_f1",
            "val_high_risk_recall": ok[best]["val"]["high_risk_recall"],
        }

    results["_meta"] = {
        "feature_set": feature_set,
        "random_seed": RANDOM_SEED,
        "models_requested": list(models),
    }
    return results


def _comparison_table(results: dict) -> pd.DataFrame:
    rows = []
    for name, res in results.items():
        if name.startswith("_") or res.get("status") != "ok":
            continue
        for split in ("val", "test"):
            m = res[split]
            rows.append(
                {
                    "model": name,
                    "split": split,
                    "accuracy": m["accuracy"],
                    "macro_f1": m["macro_f1"],
                    "high_risk_recall": m["high_risk_recall"],
                    "high_risk_specificity": m["high_risk_specificity"],
                    "roc_auc_ovr": m["roc_auc_ovr"],
                    "inference_ms": res["inference_ms_per_sample"][split],
                    "model_size_kb": round(res["model_size_bytes"] / 1024, 1),
                }
            )
    return pd.DataFrame(rows)


def plot_comparison(df: pd.DataFrame, out_path: Path) -> None:
    test_df = df[df["split"] == "test"].copy()
    if test_df.empty:
        return

    sns.set_theme(style="whitegrid", context="paper")
    metrics = ["macro_f1", "high_risk_recall", "accuracy"]
    melted = test_df.melt(
        id_vars=["model"],
        value_vars=metrics,
        var_name="metric",
        value_name="score",
    )
    fig, ax = plt.subplots(figsize=(10, 5))
    sns.barplot(data=melted, x="model", y="score", hue="metric", ax=ax)
    ax.set_ylim(0, 1.05)
    ax.set_title("Model comparison — holdout test set")
    ax.set_xlabel("")
    ax.set_ylabel("Score")
    ax.legend(title="Metric", loc="lower right")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--features",
        choices=("raw", "all"),
        default="raw",
        help="Feature set: raw 6 vitals (Ch.3) or all incl. engineered",
    )
    parser.add_argument(
        "--models",
        nargs="+",
        default=list(CANDIDATE_MODELS),
        help=f"Subset of {CANDIDATE_MODELS}",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=RESULTS_MATERNAL / "model_comparison",
    )
    args = parser.parse_args()

    results = run_comparison(feature_set=args.features, models=tuple(args.models))
    args.out_dir.mkdir(parents=True, exist_ok=True)

    json_path = args.out_dir / f"comparison_{args.features}.json"
    json_path.write_text(json.dumps(results, indent=2), encoding="utf-8")

    table = _comparison_table(results)
    csv_path = args.out_dir / f"comparison_{args.features}.csv"
    table.to_csv(csv_path, index=False)

    fig_path = args.out_dir / f"comparison_{args.features}_test.png"
    plot_comparison(table, fig_path)

    print(json.dumps({"json": str(json_path), "csv": str(csv_path), "figure": str(fig_path)}, indent=2))
    if "_best_model" in results:
        print(f"\nBest model (validation): {results['_best_model']['name']}")


if __name__ == "__main__":
    main()
