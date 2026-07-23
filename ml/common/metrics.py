"""Classification metrics for risk-level evaluation."""

from __future__ import annotations

from collections import defaultdict
from typing import Iterable, Sequence

from .features import RISK_LABELS


def accuracy(y_true: Sequence[str], y_pred: Sequence[str]) -> float:
    if not y_true:
        return 0.0
    return sum(t == p for t, p in zip(y_true, y_pred)) / len(y_true)


def confusion_matrix(
    y_true: Sequence[str], y_pred: Sequence[str], labels: Sequence[str] = RISK_LABELS
) -> dict[str, dict[str, int]]:
    matrix = {row: {col: 0 for col in labels} for row in labels}
    for truth, pred in zip(y_true, y_pred):
        if truth in matrix and pred in matrix[truth]:
            matrix[truth][pred] += 1
    return matrix


def per_class_scores(
    y_true: Sequence[str], y_pred: Sequence[str], labels: Sequence[str] = RISK_LABELS
) -> dict[str, dict[str, float]]:
    counts: dict[str, dict[str, int]] = {
        label: {"tp": 0, "fp": 0, "fn": 0} for label in labels
    }
    for truth, pred in zip(y_true, y_pred):
        for label in labels:
            if truth == label and pred == label:
                counts[label]["tp"] += 1
            elif pred == label and truth != label:
                counts[label]["fp"] += 1
            elif truth == label and pred != label:
                counts[label]["fn"] += 1

    scores: dict[str, dict[str, float]] = {}
    for label, c in counts.items():
        precision = c["tp"] / (c["tp"] + c["fp"]) if (c["tp"] + c["fp"]) else 0.0
        recall = c["tp"] / (c["tp"] + c["fn"]) if (c["tp"] + c["fn"]) else 0.0
        f1 = (
            2 * precision * recall / (precision + recall)
            if (precision + recall)
            else 0.0
        )
        scores[label] = {
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "support": float(c["tp"] + c["fn"]),
        }
    return scores


def macro_f1(y_true: Sequence[str], y_pred: Sequence[str]) -> float:
    scores = per_class_scores(y_true, y_pred)
    return sum(s["f1"] for s in scores.values()) / len(scores)


def summarize(y_true: Sequence[str], y_pred: Sequence[str]) -> dict:
    class_scores = per_class_scores(y_true, y_pred)
    return {
        "accuracy": accuracy(y_true, y_pred),
        "macro_f1": macro_f1(y_true, y_pred),
        "per_class": class_scores,
        "high_risk_recall": class_scores["high"]["recall"],
        "confusion_matrix": confusion_matrix(y_true, y_pred),
        "n": len(y_true),
    }


def label_distribution(labels: Iterable[str]) -> dict[str, int]:
    dist: dict[str, int] = defaultdict(int)
    for label in labels:
        dist[label] += 1
    return dict(dist)
