"""Shared configuration for maternal-health dissertation experiments."""

from __future__ import annotations

from pathlib import Path

# Repository roots
REPO_ROOT = Path(__file__).resolve().parents[2]
ML_ROOT = REPO_ROOT / "ml"
DATA_MATERNAL = REPO_ROOT / "data" / "maternal"
RESULTS_MATERNAL = ML_ROOT / "results" / "maternal"

# Raw / processed paths
RAW_CSV_CANDIDATES = [
    DATA_MATERNAL / "raw" / "Maternal Health Risk Data Set.csv",
    DATA_MATERNAL / "raw" / "data.csv",
    DATA_MATERNAL / "raw" / "maternal_health.csv",
]
PROCESSED_DIR = DATA_MATERNAL / "processed"
PROCESSED_FULL = PROCESSED_DIR / "maternal_full.csv"
PROCESSED_META = PROCESSED_DIR / "preprocessing.meta.json"
EDA_DIR = RESULTS_MATERNAL / "eda"

# Reproducibility (Chapter 3)
RANDOM_SEED = 42
TRAIN_FRAC = 0.70
VAL_FRAC = 0.15
# Remainder is test (0.15)

# UCI dataset
UCI_DATASET_ID = 863
UCI_DATA_URL = (
    "https://archive.ics.uci.edu/static/public/863/data.csv"
)
