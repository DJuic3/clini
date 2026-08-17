#!/usr/bin/env python3
"""
Offline maternal risk inference for API / admin demo.

Reads JSON from stdin:
{
  "age_years": 25,
  "systolic_bp_mmhg": 120,
  "diastolic_bp_mmhg": 80,
  "blood_glucose_mmol_l": 7.5,
  "body_temp_f": 98,
  "heart_rate_bpm": 76,
  "include_shap": true
}

Writes JSON to stdout with prediction, probabilities, top SHAP features.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import joblib
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_schema import ALL_FEATURE_COLUMNS, RISK_LABELS  # noqa: E402

DEFAULT_MODEL = ROOT / "results" / "maternal" / "cross_validation" / "final_model.joblib"


VITAL_KEYS = [
    "age_years",
    "systolic_bp_mmhg",
    "diastolic_bp_mmhg",
    "blood_glucose_mmol_l",
    "body_temp_f",
    "heart_rate_bpm",
]


def _engineer(raw: dict) -> dict:
    sbp = float(raw["systolic_bp_mmhg"])
    hr = float(raw["heart_rate_bpm"])
    dbp = float(raw["diastolic_bp_mmhg"])
    out = {k: float(raw[k]) for k in VITAL_KEYS}
    out["shock_index"] = hr / sbp if sbp else 0.0
    out["pulse_pressure_mmhg"] = sbp - dbp
    return out


def _vector(payload: dict) -> np.ndarray:
    eng = _engineer(payload)
    return np.array([[float(eng[c]) for c in ALL_FEATURE_COLUMNS]], dtype=float)


def _top_shap(model, X_df, class_index: int = 2, top_k: int = 3) -> list[dict]:
    try:
        import pandas as pd
        import shap
    except ImportError:
        return []

    explainer = shap.TreeExplainer(model)
    sv = explainer.shap_values(X_df)
    if isinstance(sv, list):
        row = np.asarray(sv[class_index])[0]
    elif np.asarray(sv).ndim == 3:
        row = np.asarray(sv)[0, :, class_index]
    else:
        row = np.asarray(sv)[0]

    pairs = sorted(
        zip(ALL_FEATURE_COLUMNS, row.tolist()),
        key=lambda x: abs(x[1]),
        reverse=True,
    )[:top_k]
    return [{"feature": f, "shap_value": round(v, 6)} for f, v in pairs]


def predict(payload: dict, model_path: Path) -> dict:
    if not model_path.exists():
        raise FileNotFoundError(f"Model not found: {model_path}")

    model = joblib.load(model_path)
    import pandas as pd

    eng = _engineer(payload)
    X_df = pd.DataFrame([{c: eng[c] for c in ALL_FEATURE_COLUMNS}])
    pred_idx = int(model.predict(X_df)[0])
    proba = model.predict_proba(X_df)[0]

    result = {
        "risk_level": RISK_LABELS[pred_idx],
        "probabilities": {
            RISK_LABELS[i]: round(float(proba[i]), 4) for i in range(len(RISK_LABELS))
        },
        "high_risk_probability": round(float(proba[RISK_LABELS.index("high")]), 4),
        "features_used": eng,
        "model_path": str(model_path),
        "framework": "lightgbm",
        "version": "v1.0-uci-optuna",
        "note": "For admin review. Does not replace live encounter triage.",
    }

    if payload.get("include_shap"):
        result["shap_top_features_high_class"] = _top_shap(model, X_df, class_index=2)

    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    args = parser.parse_args()

    try:
        raw_in = sys.stdin.read().strip()
        payload = json.loads(raw_in) if raw_in else {}
    except json.JSONDecodeError as exc:
        print(json.dumps({"error": f"Invalid JSON: {exc}"}))
        sys.exit(1)

    try:
        out = predict(payload, args.model)
        print(json.dumps(out))
    except Exception as exc:
        print(json.dumps({"error": str(exc)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
