"""
Federated learning client: trains a local logistic regression on facility data.

Only coefficients leave the facility — never raw encounters.
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.features import FEATURE_COLUMNS, label_to_int  # noqa: E402
from common.metrics import summarize  # noqa: E402


def rows_to_frame(rows: list[dict[str, Any]]) -> pd.DataFrame:
    flat = []
    for row in rows:
        item = dict(row.get("features") or {})
        item["true_risk_level"] = row["true_risk_level"]
        item["id"] = row.get("id")
        flat.append(item)
    return pd.DataFrame(flat)


def train_local(
    rows: list[dict[str, Any]],
    facility_id: str,
    max_iter: int = 400,
) -> dict[str, Any]:
    if len(rows) < 5:
        raise ValueError(f"{facility_id}: need at least 5 local rows")

    df = rows_to_frame(rows)
    x = df[FEATURE_COLUMNS].astype(float).to_numpy()
    y = np.array([label_to_int(label) for label in df["true_risk_level"]], dtype=int)
    scaler = StandardScaler()
    x_scaled = scaler.fit_transform(x)

    model = LogisticRegression(
        solver="lbfgs",
        max_iter=max_iter,
        class_weight="balanced",
        random_state=42,
    )
    model.fit(x_scaled, y)

    y_pred = [["low", "medium", "high"][int(p)] for p in model.predict(x_scaled)]
    local_metrics = summarize(df["true_risk_level"].tolist(), y_pred)

    # Pad coef_ to full 3-class layout for FedAvg when a class is missing locally.
    # Coefficients are in scaled feature space; also export scaler for inference.
    coef = np.zeros((3, len(FEATURE_COLUMNS)), dtype=float)
    intercept = np.zeros(3, dtype=float)
    for i, cls in enumerate(model.classes_):
        coef[int(cls)] = model.coef_[i]
        intercept[int(cls)] = model.intercept_[i]

    return {
        "facility_id": facility_id,
        "n_samples": int(len(rows)),
        "classes_present": [int(c) for c in model.classes_],
        "coef": coef.tolist(),
        "intercept": intercept.tolist(),
        "scaler_mean": scaler.mean_.tolist(),
        "scaler_scale": scaler.scale_.tolist(),
        "local_metrics": local_metrics,
        "privacy": "weights_only",
    }
