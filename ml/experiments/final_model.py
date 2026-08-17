"""Train the final Optuna-tuned LightGBM for maternal risk prediction."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from common.maternal_schema import ALL_FEATURE_COLUMNS
from experiments.config import PROCESSED_DIR, RANDOM_SEED, RESULTS_MATERNAL
from experiments.maternal_io import load_all_splits
from experiments.run_hyperopt import DEFAULT_PARAMS, _make_lgbm


def load_best_params(
    hyperopt_path: Path | None = None,
) -> dict:
    path = hyperopt_path or (RESULTS_MATERNAL / "hyperopt" / "hyperopt_results.json")
    if not path.exists():
        return dict(DEFAULT_PARAMS)
    data = json.loads(path.read_text(encoding="utf-8"))
    return data.get("optuna", {}).get("params", dict(DEFAULT_PARAMS))


def load_combined_train_val(
    processed_dir: Path = PROCESSED_DIR,
) -> tuple[np.ndarray, np.ndarray, pd.DataFrame]:
    train_path = processed_dir / "maternal_train.csv"
    val_path = processed_dir / "maternal_val.csv"
    df = pd.concat([pd.read_csv(train_path), pd.read_csv(val_path)], ignore_index=True)
    from common.maternal_metrics import encode_labels

    X = df[ALL_FEATURE_COLUMNS].astype(float).values
    y = encode_labels(df["risk_level"].tolist())
    return X, y, df


def train_final_model(
    params: dict | None = None,
    *,
    combine_train_val: bool = True,
) -> tuple[Any, dict]:
    """Fit final model; default combines train+val after hyperparameter selection."""
    params = params or load_best_params()
    splits = load_all_splits(feature_set="all")

    if combine_train_val:
        X_train, y_train, df_train = load_combined_train_val()
        meta = {"trained_on": "train+val", "n_samples": len(y_train)}
    else:
        X_train, y_train, df_train = splits["train"][0], splits["train"][1], splits["train"][2]
        meta = {"trained_on": "train", "n_samples": len(y_train)}

    model = _make_lgbm(y_train, params)
    model.fit(X_train, y_train)
    meta.update(
        {
            "params": params,
            "features": ALL_FEATURE_COLUMNS,
            "random_seed": RANDOM_SEED,
        }
    )
    return model, meta
