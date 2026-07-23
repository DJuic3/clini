"""
Python port of packages/shared/src/risk.ts assessRisk.

Used as the offline baseline when evaluating LightGBM.
"""

from __future__ import annotations

from typing import Any

MODEL_VERSION = "v0.1-rules"


def _flag(features: dict[str, Any], key: str) -> bool:
    return bool(features.get(key))


def assess_risk_rules(features: dict[str, Any]) -> dict[str, Any]:
    maternal_danger = any(
        _flag(features, key)
        for key in (
            "severe_headache",
            "blurred_vision",
            "convulsions",
            "vaginal_bleeding",
            "severe_abdominal_pain",
            "reduced_fetal_movement",
        )
    )

    age = features.get("age_years")
    is_under_five = isinstance(age, (int, float)) and age <= 5

    child_danger = any(
        _flag(features, key)
        for key in (
            "unable_to_feed",
            "vomiting_everything",
            "convulsions",
            "lethargy",
            "chest_indrawing",
        )
    )

    gestational = features.get("gestational_weeks")
    preterm_pregnant = (
        isinstance(gestational, (int, float))
        and gestational < 37
        and _flag(features, "is_pregnant")
    )

    medium_flags = any(
        [
            _flag(features, "fever"),
            _flag(features, "rapid_breathing"),
            _flag(features, "diarrhea"),
            preterm_pregnant,
        ]
    )

    if maternal_danger or child_danger:
        risk_level = "high"
        score = 0.92
        recommended_action = "refer"
    elif medium_flags:
        risk_level = "medium"
        score = 0.55
        recommended_action = "observe"
    else:
        risk_level = "low"
        score = 0.15
        recommended_action = "home_care"

    return {
        "risk_level": risk_level,
        "score": score,
        "recommended_action": recommended_action,
        "model_version": MODEL_VERSION,
        "is_under_five": is_under_five,
    }
