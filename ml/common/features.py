"""Feature schema shared by synthetic data, training, and evaluation."""

from __future__ import annotations

FEATURE_COLUMNS = [
    "age_years",
    "is_pregnant",
    "gestational_weeks",
    "gravida",
    "para",
    "severe_headache",
    "blurred_vision",
    "convulsions",
    "vaginal_bleeding",
    "severe_abdominal_pain",
    "fever",
    "reduced_fetal_movement",
    "unable_to_feed",
    "vomiting_everything",
    "lethargy",
    "chest_indrawing",
    "rapid_breathing",
    "diarrhea",
]

RISK_LABELS = ("low", "medium", "high")
ACTION_BY_RISK = {
    "low": "home_care",
    "medium": "observe",
    "high": "refer",
}


def label_to_int(label: str) -> int:
    return RISK_LABELS.index(label)


def int_to_label(value: int) -> str:
    return RISK_LABELS[value]


def action_for_risk(risk_level: str) -> str:
    return ACTION_BY_RISK[risk_level]
