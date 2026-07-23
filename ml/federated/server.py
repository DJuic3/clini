"""
Federated averaging server for risk-model logistic regression coefficients.

Aggregates facility weight updates only — never raw patient encounters.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np


def fedavg(updates: list[dict[str, Any]]) -> dict[str, Any]:
    if not updates:
        raise ValueError("No facility updates to aggregate")

    total_n = sum(int(u["n_samples"]) for u in updates)
    if total_n <= 0:
        raise ValueError("Total sample weight must be positive")

    coef_acc = None
    intercept_acc = None
    mean_acc = None
    scale_acc = None
    for update in updates:
        weight = int(update["n_samples"]) / total_n
        coef = np.asarray(update["coef"], dtype=float)
        intercept = np.asarray(update["intercept"], dtype=float)
        mean = np.asarray(update.get("scaler_mean") or [0.0] * len(coef[0]), dtype=float)
        scale = np.asarray(update.get("scaler_scale") or [1.0] * len(coef[0]), dtype=float)
        coef_acc = coef * weight if coef_acc is None else coef_acc + coef * weight
        intercept_acc = (
            intercept * weight
            if intercept_acc is None
            else intercept_acc + intercept * weight
        )
        mean_acc = mean * weight if mean_acc is None else mean_acc + mean * weight
        scale_acc = scale * weight if scale_acc is None else scale_acc + scale * weight

    assert coef_acc is not None and intercept_acc is not None
    assert mean_acc is not None and scale_acc is not None
    return {
        "coef": coef_acc.tolist(),
        "intercept": intercept_acc.tolist(),
        "scaler_mean": mean_acc.tolist(),
        "scaler_scale": scale_acc.tolist(),
        "n_samples_total": total_n,
        "participants": len(updates),
        "facility_ids": [u["facility_id"] for u in updates],
    }


def write_round_artifact(
    round_number: int,
    aggregated: dict[str, Any],
    metrics: dict[str, Any],
    updates: list[dict[str, Any]],
    out_dir: Path,
) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    payload = {
        "round_number": round_number,
        "status": "completed",
        "algorithm": "fedavg_logistic_regression",
        "participants": aggregated["participants"],
        "n_samples_total": aggregated["n_samples_total"],
        "facility_ids": aggregated["facility_ids"],
        "created_at": datetime.now(timezone.utc).isoformat(),
        "completed_at": datetime.now(timezone.utc).isoformat(),
        "notes": "Aggregate model weights only. Never upload raw encounters.",
        "global_weights": {
            "coef": aggregated["coef"],
            "intercept": aggregated["intercept"],
        },
        "metrics": metrics,
        "client_summaries": [
            {
                "facility_id": u["facility_id"],
                "n_samples": u["n_samples"],
                "classes_present": u["classes_present"],
                "local_macro_f1": (u.get("local_metrics") or {}).get("macro_f1"),
                "local_high_risk_recall": (u.get("local_metrics") or {}).get(
                    "high_risk_recall"
                ),
            }
            for u in updates
        ],
    }
    path = out_dir / f"round_{round_number:03d}.json"
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    latest = out_dir / "latest_round.json"
    latest.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    # Weights artifact for optional warm-start / inference demos
    weights_path = out_dir / f"round_{round_number:03d}_weights.json"
    weights_path.write_text(
        json.dumps(
            {
                "coef": aggregated["coef"],
                "intercept": aggregated["intercept"],
                "features": metrics.get("features"),
                "labels": ["low", "medium", "high"],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    return path
