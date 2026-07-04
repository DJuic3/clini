"""
Train a lightweight gradient-boosted risk model for offline mobile use.

Phase 1 placeholder: exports feature schema and documents the LightGBM path.
Replace synthetic data with approved de-identified cases before pilot use.
"""

from __future__ import annotations

import json
from pathlib import Path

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


def main() -> None:
    out_dir = Path(__file__).parent / "models"
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = {
        "name": "maternal_child_risk",
        "version": "v0.1-rules",
        "framework": "lightgbm",
        "features": FEATURE_COLUMNS,
        "export_targets": ["onnx", "tflite"],
        "status": "scaffold",
        "notes": "Use LightGBM on labeled data, then export ONNX for mobile.",
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"Wrote {out_dir / 'manifest.json'}")


if __name__ == "__main__":
    main()
