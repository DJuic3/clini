"""
Clean, engineer features, and split the UCI maternal health dataset.

Implements Chapter 3 preprocessing:
  - duplicate removal
  - clinical range screening
  - shock index + pulse pressure
  - stratified 70/15/15 train/val/test split (seed=42)
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_schema import (  # noqa: E402
    ALL_FEATURE_COLUMNS,
    CLINICAL_RANGES,
    DATA_DICTIONARY,
    RAW_FEATURE_COLUMNS,
)
from datasets.load_uci_maternal import load_raw_dataframe  # noqa: E402
from experiments.config import (  # noqa: E402
    PROCESSED_DIR,
    PROCESSED_FULL,
    PROCESSED_META,
    RANDOM_SEED,
    TRAIN_FRAC,
    VAL_FRAC,
)


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    sbp = out["systolic_bp_mmhg"].astype(float)
    hr = out["heart_rate_bpm"].astype(float)
    dbp = out["diastolic_bp_mmhg"].astype(float)
    out["shock_index"] = hr / sbp.replace(0, np.nan)
    out["pulse_pressure_mmhg"] = sbp - dbp
    return out


def screen_clinical_ranges(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """Flag out-of-range values; log but do not drop unless explicitly implausible."""
    out = df.copy()
    flags: dict[str, int] = {}
    for col, (lo, hi) in CLINICAL_RANGES.items():
        if col not in out.columns:
            continue
        mask = (out[col] < lo) | (out[col] > hi)
        flags[col] = int(mask.sum())
    return out, flags


def assign_splits(
    df: pd.DataFrame,
    seed: int = RANDOM_SEED,
    train_frac: float = TRAIN_FRAC,
    val_frac: float = VAL_FRAC,
) -> pd.DataFrame:
    """Stratified train / val / test assignment."""
    test_frac = 1.0 - train_frac - val_frac
    if test_frac <= 0:
        raise ValueError("train_frac + val_frac must be < 1.0")

    out = df.copy()
    idx = np.arange(len(out))
    y = out["risk_level"]

    idx_train, idx_temp, _, y_temp = train_test_split(
        idx,
        y,
        test_size=(1.0 - train_frac),
        stratify=y,
        random_state=seed,
    )
    relative_val = val_frac / (val_frac + test_frac)
    idx_val, idx_test, _, _ = train_test_split(
        idx_temp,
        y_temp,
        test_size=(1.0 - relative_val),
        stratify=y_temp,
        random_state=seed,
    )

    out["split"] = "train"
    out.loc[idx_val, "split"] = "val"
    out.loc[idx_test, "split"] = "test"
    return out


def preprocess(
    df: pd.DataFrame,
    seed: int = RANDOM_SEED,
) -> tuple[pd.DataFrame, dict]:
    n_start = len(df)
    out = df.copy()

    n_dup = int(out.duplicated(subset=RAW_FEATURE_COLUMNS + ["risk_level"]).sum())
    out = out.drop_duplicates(subset=RAW_FEATURE_COLUMNS + ["risk_level"]).reset_index(drop=True)

    out, range_flags = screen_clinical_ranges(out)
    out = engineer_features(out)
    out = assign_splits(out, seed=seed)

    meta = {
        "n_start": n_start,
        "n_after_dedup": len(out),
        "duplicates_removed": n_dup,
        "out_of_range_flags": range_flags,
        "seed": seed,
        "split_fractions": {
            "train": TRAIN_FRAC,
            "val": VAL_FRAC,
            "test": round(1.0 - TRAIN_FRAC - VAL_FRAC, 4),
        },
        "split_counts": out["split"].value_counts().to_dict(),
        "class_counts": out["risk_level"].value_counts().to_dict(),
        "class_counts_by_split": {
            split: out.loc[out["split"] == split, "risk_level"].value_counts().to_dict()
            for split in ("train", "val", "test")
        },
        "feature_columns": ALL_FEATURE_COLUMNS,
        "data_dictionary": DATA_DICTIONARY,
    }
    return out, meta


def save_splits(df: pd.DataFrame, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    df.to_csv(out_dir / "maternal_full.csv", index=False)
    for split in ("train", "val", "test"):
        part = df.loc[df["split"] == split]
        part.to_csv(out_dir / f"maternal_{split}.csv", index=False)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=RANDOM_SEED)
    parser.add_argument("--out-dir", type=Path, default=PROCESSED_DIR)
    args = parser.parse_args()

    raw = load_raw_dataframe()
    processed, meta = preprocess(raw, seed=args.seed)
    save_splits(processed, args.out_dir)

    meta["paths"] = {
        "full": str(args.out_dir / "maternal_full.csv"),
        "train": str(args.out_dir / "maternal_train.csv"),
        "val": str(args.out_dir / "maternal_val.csv"),
        "test": str(args.out_dir / "maternal_test.csv"),
    }
    meta_path = args.out_dir / "preprocessing.meta.json"
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
