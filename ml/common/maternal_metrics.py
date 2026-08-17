"""Extended classification metrics for maternal dissertation experiments."""

from __future__ import annotations

import time
from typing import Any, Callable

import numpy as np
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.preprocessing import label_binarize

from common.maternal_schema import RISK_LABELS

LABEL_TO_INT = {label: i for i, label in enumerate(RISK_LABELS)}
INT_TO_LABEL = {i: label for label, i in LABEL_TO_INT.items()}


def encode_labels(y: np.ndarray | list[str]) -> np.ndarray:
    return np.array([LABEL_TO_INT[v] for v in y])


def decode_labels(y: np.ndarray) -> list[str]:
    return [INT_TO_LABEL[int(v)] for v in y]


def high_risk_recall(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Recall (sensitivity) for the high-risk class — primary safety metric (Ch.3)."""
    idx = LABEL_TO_INT["high"]
    mask = y_true == idx
    if mask.sum() == 0:
        return 0.0
    return float((y_pred[mask] == idx).sum() / mask.sum())


def specificity_per_class(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    cm = confusion_matrix(y_true, y_pred, labels=list(range(len(RISK_LABELS))))
    out: dict[str, float] = {}
    for i, label in enumerate(RISK_LABELS):
        tp = cm[i, i]
        fn = cm[i, :].sum() - tp
        fp = cm[:, i].sum() - tp
        tn = cm.sum() - tp - fn - fp
        out[label] = float(tn / (tn + fp)) if (tn + fp) else 0.0
    return out


def roc_auc_ovr(y_true: np.ndarray, y_proba: np.ndarray | None) -> float | None:
    if y_proba is None:
        return None
    n_classes = len(RISK_LABELS)
    y_bin = label_binarize(y_true, classes=list(range(n_classes)))
    try:
        return float(roc_auc_score(y_bin, y_proba, multi_class="ovr", average="macro"))
    except ValueError:
        return None


def evaluate_classifier(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_proba: np.ndarray | None = None,
) -> dict[str, Any]:
    report = classification_report(
        y_true,
        y_pred,
        target_names=list(RISK_LABELS),
        output_dict=True,
        zero_division=0,
    )
    spec = specificity_per_class(y_true, y_pred)
    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "macro_f1": float(f1_score(y_true, y_pred, average="macro", zero_division=0)),
        "macro_precision": float(precision_score(y_true, y_pred, average="macro", zero_division=0)),
        "macro_recall": float(recall_score(y_true, y_pred, average="macro", zero_division=0)),
        "high_risk_recall": high_risk_recall(y_true, y_pred),
        "high_risk_specificity": spec["high"],
        "roc_auc_ovr": roc_auc_ovr(y_true, y_proba),
        "per_class": {
            label: {
                "precision": report[label]["precision"],
                "recall": report[label]["recall"],
                "f1": report[label]["f1-score"],
                "support": report[label]["support"],
            }
            for label in RISK_LABELS
        },
        "confusion_matrix": confusion_matrix(
            y_true, y_pred, labels=list(range(len(RISK_LABELS)))
        ).tolist(),
        "n": int(len(y_true)),
    }


def timed_predict(model: Any, X: np.ndarray) -> tuple[np.ndarray, np.ndarray | None, float]:
    start = time.perf_counter()
    y_pred = model.predict(X)
    elapsed_ms = (time.perf_counter() - start) * 1000.0 / max(len(X), 1)
    y_proba = None
    if hasattr(model, "predict_proba"):
        y_proba = model.predict_proba(X)
    return y_pred, y_proba, elapsed_ms
