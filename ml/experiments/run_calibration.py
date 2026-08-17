"""
Calibration analysis — Chapter 4 §4.9.

Binary high-risk vs not-high-risk calibration curve + Brier score.
Optional isotonic recalibration fit on train+val, evaluated on test.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
from sklearn.calibration import calibration_curve
from sklearn.metrics import brier_score_loss

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_metrics import LABEL_TO_INT  # noqa: E402
from experiments.config import RESULTS_MATERNAL  # noqa: E402
from experiments.final_model import load_best_params, load_combined_train_val, train_final_model  # noqa: E402
from experiments.maternal_io import load_all_splits  # noqa: E402

HIGH_IDX = LABEL_TO_INT["high"]


def _high_risk_proba(proba: np.ndarray) -> np.ndarray:
    return proba[:, HIGH_IDX]


def _binary_high(y: np.ndarray) -> np.ndarray:
    return (y == HIGH_IDX).astype(int)


def run_calibration() -> dict:
    params = load_best_params()
    model, _ = train_final_model(params, combine_train_val=True)
    splits = load_all_splits(feature_set="all")
    X_test, y_test, _ = splits["test"]

    proba = model.predict_proba(X_test)
    p_high = _high_risk_proba(proba)
    y_bin = _binary_high(y_test)

    brier = float(brier_score_loss(y_bin, p_high))
    frac_pos, mean_pred = calibration_curve(y_bin, p_high, n_bins=8, strategy="quantile")

    # Isotonic recalibration fit on train+val
    from sklearn.isotonic import IsotonicRegression

    X_tr, y_tr, _ = load_combined_train_val()
    base_model, _ = train_final_model(params, combine_train_val=True)
    p_tr = _high_risk_proba(base_model.predict_proba(X_tr))
    y_tr_bin = _binary_high(y_tr)
    iso = IsotonicRegression(out_of_bounds="clip")
    iso.fit(p_tr, y_tr_bin)
    p_cal = iso.predict(p_high)
    brier_cal = float(brier_score_loss(y_bin, p_cal))
    frac_cal, mean_cal = calibration_curve(y_bin, p_cal, n_bins=8, strategy="quantile")

    return {
        "brier_score_high_risk": brier,
        "brier_score_after_isotonic": brier_cal,
        "calibration_curve": {
            "fraction_of_positives": frac_pos.tolist(),
            "mean_predicted_value": mean_pred.tolist(),
        },
        "calibration_curve_isotonic": {
            "fraction_of_positives": frac_cal.tolist(),
            "mean_predicted_value": mean_cal.tolist(),
        },
        "n_test": int(len(y_test)),
        "high_risk_prevalence_test": float(y_bin.mean()),
    }


def plot_calibration(data: dict, out_path: Path) -> None:
    fig, ax = plt.subplots(figsize=(6, 5))
    ax.plot([0, 1], [0, 1], "k--", label="Perfect calibration")
    c = data["calibration_curve"]
    ax.plot(c["mean_predicted_value"], c["fraction_of_positives"], "o-", label="Uncalibrated")
    ci = data["calibration_curve_isotonic"]
    ax.plot(ci["mean_predicted_value"], ci["fraction_of_positives"], "s-", label="Isotonic")
    ax.set_xlabel("Mean predicted probability (high risk)")
    ax.set_ylabel("Fraction of positives")
    ax.set_title(f"Calibration — Brier={data['brier_score_high_risk']:.3f}")
    ax.legend()
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out-dir", type=Path, default=RESULTS_MATERNAL / "calibration")
    args = parser.parse_args()

    results = run_calibration()
    args.out_dir.mkdir(parents=True, exist_ok=True)
    json_path = args.out_dir / "calibration_results.json"
    json_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    plot_calibration(results, args.out_dir / "calibration_curve.png")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
