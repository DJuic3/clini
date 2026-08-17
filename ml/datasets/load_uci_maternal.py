"""
Download and load the UCI Maternal Health Risk dataset.

Source: Ahmed & Kashem (2020), UCI ML Repository id=863.
Used for the primary dissertation modelling track (Chapter 3 / 4).
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_schema import RAW_FEATURE_COLUMNS, RISK_LEVEL_MAP  # noqa: E402
from experiments.config import (  # noqa: E402
    DATA_MATERNAL,
    RAW_CSV_CANDIDATES,
    UCI_DATASET_ID,
    UCI_DATA_URL,
)

# UCI column names → normalised names
COLUMN_MAP = {
    "Age": "age_years",
    "SystolicBP": "systolic_bp_mmhg",
    "DiastolicBP": "diastolic_bp_mmhg",
    "BS": "blood_glucose_mmol_l",
    "BodyTemp": "body_temp_f",
    "HeartRate": "heart_rate_bpm",
    "RiskLevel": "risk_level_raw",
}


def _download(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"Downloading {url} → {dest}")
    urllib.request.urlretrieve(url, dest)


def _load_via_ucimlrepo() -> pd.DataFrame | None:
    try:
        from ucimlrepo import fetch_ucirepo
    except ImportError:
        return None

    repo = fetch_ucirepo(id=UCI_DATASET_ID)
    features = repo.data.features
    targets = repo.data.targets
    if targets is None:
        return None
    df = pd.concat([features, targets], axis=1)
    return df


def _normalise_columns(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    out.columns = [str(c).strip() for c in out.columns]
    rename = {k: v for k, v in COLUMN_MAP.items() if k in out.columns}
    if not rename:
        # Already normalised or alternate header row
        lower = {c.lower(): c for c in out.columns}
        alt = {
            "age": "age_years",
            "systolicbp": "systolic_bp_mmhg",
            "diastolicbp": "diastolic_bp_mmhg",
            "bs": "blood_glucose_mmol_l",
            "bodytemp": "body_temp_f",
            "heartrate": "heart_rate_bpm",
            "risklevel": "risk_level_raw",
        }
        rename = {lower[k]: v for k, v in alt.items() if k in lower}
    out = out.rename(columns=rename)
    if "risk_level_raw" not in out.columns and "RiskLevel" in df.columns:
        out["risk_level_raw"] = df["RiskLevel"]
    return out


def _normalise_labels(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    out["risk_level_raw"] = out["risk_level_raw"].astype(str).str.strip().str.lower()
    out["risk_level"] = out["risk_level_raw"].map(RISK_LEVEL_MAP)
    unknown = out["risk_level"].isna().sum()
    if unknown:
        bad = out.loc[out["risk_level"].isna(), "risk_level_raw"].unique().tolist()
        raise ValueError(f"Unmapped risk labels: {bad}")
    return out


def load_raw_dataframe(force_download: bool = False) -> pd.DataFrame:
    """Load dataset from local cache, ucimlrepo, or UCI static URL."""
    if not force_download:
        for path in RAW_CSV_CANDIDATES:
            if path.exists():
                print(f"Loading local file: {path}")
                df = pd.read_csv(path)
                return _normalise_labels(_normalise_columns(df))

    df = _load_via_ucimlrepo()
    if df is not None:
        print("Loaded via ucimlrepo")
        return _normalise_labels(_normalise_columns(df))

    dest = RAW_CSV_CANDIDATES[0]
    if force_download or not dest.exists():
        _download(UCI_DATA_URL, dest)
    df = pd.read_csv(dest)
    return _normalise_labels(_normalise_columns(df))


def validate_schema(df: pd.DataFrame) -> dict:
    """Basic checks against Chapter 3 expectations."""
    required = RAW_FEATURE_COLUMNS + ["risk_level"]
    missing = [c for c in required if c not in df.columns]
    if missing:
        raise ValueError(f"Missing columns: {missing}")

    report = {
        "n_records": len(df),
        "n_features": len(RAW_FEATURE_COLUMNS),
        "columns": list(df.columns),
        "missing_values": {c: int(df[c].isna().sum()) for c in RAW_FEATURE_COLUMNS},
        "duplicates": int(df.duplicated().sum()),
        "class_counts": df["risk_level"].value_counts().sort_index().to_dict(),
    }
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--out",
        type=Path,
        default=DATA_MATERNAL / "raw" / "maternal_health_normalised.csv",
    )
    parser.add_argument("--force-download", action="store_true")
    parser.add_argument("--save-raw", action="store_true", help="Also save UCI raw CSV")
    args = parser.parse_args()

    df = load_raw_dataframe(force_download=args.force_download)
    report = validate_schema(df)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(args.out, index=False)
    report["output"] = str(args.out)
    meta_path = args.out.with_suffix(".meta.json")
    meta_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    if args.save_raw:
        raw_dest = RAW_CSV_CANDIDATES[0]
        raw_dest.parent.mkdir(parents=True, exist_ok=True)
        # Re-read original columns for archival
        if raw_dest.exists():
            print(f"Raw CSV already at {raw_dest}")
        else:
            df.rename(
                columns={v: k for k, v in COLUMN_MAP.items() if v != "risk_level_raw"},
                errors="ignore",
            ).to_csv(raw_dest, index=False)

    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
