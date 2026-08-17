"""
Exploratory data analysis for the UCI maternal health dataset.

Generates Chapter 4 §4.1 figures and summary statistics under ml/results/maternal/eda/.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.maternal_schema import RAW_FEATURE_COLUMNS, RISK_LABELS  # noqa: E402
from experiments.config import EDA_DIR, PROCESSED_DIR  # noqa: E402
from experiments.plotting import (  # noqa: E402
    plot_boxplots_by_risk,
    plot_class_distribution,
    plot_correlation_matrix,
    plot_feature_histograms,
)


def descriptive_summary(df: pd.DataFrame) -> dict:
    numeric = df[RAW_FEATURE_COLUMNS].describe().round(4)
    summary = {
        "n_records": len(df),
        "class_counts": df["risk_level"].value_counts().reindex(RISK_LABELS).fillna(0).astype(int).to_dict(),
        "class_proportions": (
            df["risk_level"].value_counts(normalize=True).reindex(RISK_LABELS).fillna(0).round(4).to_dict()
        ),
        "missing_values": {c: int(df[c].isna().sum()) for c in RAW_FEATURE_COLUMNS},
        "descriptive_stats": numeric.to_dict(),
    }
    if "split" in df.columns:
        summary["split_counts"] = df["split"].value_counts().to_dict()
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        type=Path,
        default=PROCESSED_DIR / "maternal_full.csv",
        help="Processed CSV (run preprocess_maternal.py first)",
    )
    parser.add_argument("--out-dir", type=Path, default=EDA_DIR)
    args = parser.parse_args()

    if not args.input.exists():
        raise SystemExit(
            f"Missing {args.input}. Run:\n"
            "  python ml/datasets/load_uci_maternal.py\n"
            "  python ml/datasets/preprocess_maternal.py"
        )

    df = pd.read_csv(args.input)
    args.out_dir.mkdir(parents=True, exist_ok=True)

    summary = descriptive_summary(df)
    summary_path = args.out_dir / "eda_summary.json"
    summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    plot_class_distribution(df, args.out_dir / "01_class_distribution.png")
    plot_feature_histograms(df, args.out_dir / "02_feature_histograms.png")
    plot_boxplots_by_risk(df, args.out_dir / "03_boxplots_by_risk.png")
    plot_correlation_matrix(df, args.out_dir / "04_correlation_matrix.png")

    print(json.dumps({"summary": str(summary_path), "figures": str(args.out_dir)}, indent=2))
    print(f"\nEDA complete → {args.out_dir}")


if __name__ == "__main__":
    main()
