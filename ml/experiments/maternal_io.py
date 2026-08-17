"""Load processed maternal train/val/test splits."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from common.maternal_schema import ALL_FEATURE_COLUMNS, RAW_FEATURE_COLUMNS
from common.maternal_metrics import encode_labels
from experiments.config import PROCESSED_DIR


def load_split(
    split: str,
    feature_set: str = "raw",
    processed_dir: Path = PROCESSED_DIR,
    feature_columns: list[str] | None = None,
) -> tuple[np.ndarray, np.ndarray, pd.DataFrame]:
    if feature_columns is not None:
        cols = feature_columns
    elif feature_set == "raw":
        cols = RAW_FEATURE_COLUMNS
    elif feature_set == "all":
        cols = ALL_FEATURE_COLUMNS
    else:
        raise ValueError("feature_set must be 'raw' or 'all'")

    path = processed_dir / f"maternal_{split}.csv"
    if not path.exists():
        raise FileNotFoundError(f"Missing {path}. Run preprocess_maternal.py first.")

    df = pd.read_csv(path)
    X = df[cols].astype(float).values
    y = encode_labels(df["risk_level"].tolist())
    return X, y, df


def load_all_splits(
    feature_set: str = "raw",
    processed_dir: Path = PROCESSED_DIR,
    feature_columns: list[str] | None = None,
) -> dict[str, tuple[np.ndarray, np.ndarray, pd.DataFrame]]:
    return {
        split: load_split(
            split,
            feature_set=feature_set,
            processed_dir=processed_dir,
            feature_columns=feature_columns,
        )
        for split in ("train", "val", "test")
    }
