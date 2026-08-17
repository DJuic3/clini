"""Schema for the UCI Maternal Health Risk dataset (Ahmed & Kashem, 2020)."""

from __future__ import annotations

# Raw features as recorded in the public dataset and Chapter 3.
RAW_FEATURE_COLUMNS = [
    "age_years",
    "systolic_bp_mmhg",
    "diastolic_bp_mmhg",
    "blood_glucose_mmol_l",
    "body_temp_f",
    "heart_rate_bpm",
]

ENGINEERED_FEATURE_COLUMNS = [
    "shock_index",
    "pulse_pressure_mmhg",
]

ALL_FEATURE_COLUMNS = RAW_FEATURE_COLUMNS + ENGINEERED_FEATURE_COLUMNS

RISK_LABELS = ("low", "medium", "high")

# UCI RiskLevel strings → normalised labels used in training code.
RISK_LEVEL_MAP = {
    "low risk": "low",
    "mid risk": "medium",
    "high risk": "high",
}

# Permissible clinical ranges for data-quality screening (Chapter 3 / data dictionary).
CLINICAL_RANGES = {
    "age_years": (10, 70),
    "systolic_bp_mmhg": (70, 200),
    "diastolic_bp_mmhg": (40, 130),
    "blood_glucose_mmol_l": (3.0, 25.0),
    "body_temp_f": (95.0, 105.0),
    "heart_rate_bpm": (40, 150),
}

DATA_DICTIONARY = {
    "age_years": {"unit": "years", "description": "Patient age"},
    "systolic_bp_mmhg": {"unit": "mmHg", "description": "Systolic blood pressure"},
    "diastolic_bp_mmhg": {"unit": "mmHg", "description": "Diastolic blood pressure"},
    "blood_glucose_mmol_l": {"unit": "mmol/L", "description": "Blood glucose"},
    "body_temp_f": {"unit": "°F", "description": "Body temperature"},
    "heart_rate_bpm": {"unit": "bpm", "description": "Heart rate"},
    "shock_index": {"unit": "ratio", "description": "Heart rate / systolic BP"},
    "pulse_pressure_mmhg": {"unit": "mmHg", "description": "Systolic BP − diastolic BP"},
    "risk_level": {"unit": "category", "description": "Expert-assigned risk (low/medium/high)"},
}
