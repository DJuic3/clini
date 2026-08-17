"""
SHAP explainability — Chapter 4 §4.11.

Global feature importance + local explanations for high-risk cases.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import shap

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_metrics import INT_TO_LABEL, LABEL_TO_INT  # noqa: E402
from common.maternal_schema import ALL_FEATURE_COLUMNS, RISK_LABELS  # noqa: E402
from experiments.config import RESULTS_MATERNAL  # noqa: E402
from experiments.final_model import train_final_model  # noqa: E402
from experiments.maternal_io import load_all_splits  # noqa: E402

HIGH_IDX = LABEL_TO_INT["high"]


def run_shap(max_local: int = 5) -> dict:
    model, meta = train_final_model(combine_train_val=True)
    splits = load_all_splits(feature_set="all")
    X_test, y_test, df_test = splits["test"]

    X_df = pd.DataFrame(X_test, columns=ALL_FEATURE_COLUMNS)
    explainer = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X_df)

    # Handle SHAP API variants: list per class, 2D, or 3D (samples, features, classes)
    if isinstance(shap_values, list):
        high_shap = np.asarray(shap_values[HIGH_IDX])
        global_importance = {
            RISK_LABELS[i]: {
                ALL_FEATURE_COLUMNS[j]: float(np.abs(np.asarray(shap_values[i])[:, j]).mean())
                for j in range(len(ALL_FEATURE_COLUMNS))
            }
            for i in range(len(RISK_LABELS))
        }
    elif np.asarray(shap_values).ndim == 3:
        sv = np.asarray(shap_values)
        high_shap = sv[:, :, HIGH_IDX]
        global_importance = {
            RISK_LABELS[c]: {
                ALL_FEATURE_COLUMNS[j]: float(np.abs(sv[:, j, c]).mean())
                for j in range(len(ALL_FEATURE_COLUMNS))
            }
            for c in range(len(RISK_LABELS))
        }
    else:
        high_shap = np.asarray(shap_values)
        global_importance = {
            "all": {
                ALL_FEATURE_COLUMNS[j]: float(np.abs(high_shap[:, j]).mean())
                for j in range(len(ALL_FEATURE_COLUMNS))
            }
        }

    pred = model.predict(X_test)
    proba = model.predict_proba(X_test)

    # Local explanations for true high-risk cases
    high_mask = y_test == HIGH_IDX
    local_cases = []
    high_indices = np.where(high_mask)[0][:max_local]
    for idx in high_indices:
        local_cases.append(
            {
                "index": int(idx),
                "true_label": INT_TO_LABEL[int(y_test[idx])],
                "predicted_label": INT_TO_LABEL[int(pred[idx])],
                "probabilities": {
                    RISK_LABELS[c]: float(proba[idx, c]) for c in range(len(RISK_LABELS))
                },
                "shap_high_class": {
                    ALL_FEATURE_COLUMNS[j]: float(high_shap[idx, j])
                    for j in range(len(ALL_FEATURE_COLUMNS))
                },
            }
        )

    return {
        "global_mean_abs_shap": global_importance,
        "local_high_risk_cases": local_cases,
        "meta": meta,
    }


def plot_shap(model, X_df: pd.DataFrame, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    explainer = shap.TreeExplainer(model)
    sv = explainer.shap_values(X_df)
    if isinstance(sv, list):
        high_sv = sv[HIGH_IDX]
    elif np.asarray(sv).ndim == 3:
        high_sv = np.asarray(sv)[:, :, HIGH_IDX]
    else:
        high_sv = sv

    plt.figure(figsize=(10, 6))
    shap.summary_plot(high_sv, X_df, show=False, max_display=len(ALL_FEATURE_COLUMNS))
    plt.tight_layout()
    plt.savefig(out_dir / "shap_summary_high_risk.png", bbox_inches="tight", dpi=120)
    plt.close()

    plt.figure(figsize=(8, 5))
    shap.summary_plot(high_sv, X_df, plot_type="bar", show=False)
    plt.tight_layout()
    plt.savefig(out_dir / "shap_bar_high_risk.png", bbox_inches="tight", dpi=120)
    plt.close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out-dir", type=Path, default=RESULTS_MATERNAL / "shap")
    args = parser.parse_args()

    results = run_shap()
    model, _ = train_final_model(combine_train_val=True)
    splits = load_all_splits(feature_set="all")
    X_test = pd.DataFrame(splits["test"][0], columns=ALL_FEATURE_COLUMNS)

    args.out_dir.mkdir(parents=True, exist_ok=True)
    json_path = args.out_dir / "shap_results.json"
    json_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    plot_shap(model, X_test, args.out_dir)
    print(json.dumps({"json": str(json_path), "figures": str(args.out_dir)}, indent=2))


if __name__ == "__main__":
    main()
