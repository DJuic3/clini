"""Model factory for maternal risk classification experiments (Chapter 3 Table 3.1)."""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.utils.class_weight import compute_class_weight

from experiments.config import RANDOM_SEED

CANDIDATE_MODELS = (
    "lightgbm",
    "xgboost",
    "random_forest",
    "svm",
    "mlp",
)


def _class_weights(y: np.ndarray) -> dict[int, float]:
    classes = np.unique(y)
    weights = compute_class_weight("balanced", classes=classes, y=y)
    return {int(c): float(w) for c, w in zip(classes, weights)}


def build_lightgbm(
    y_train: np.ndarray,
    *,
    class_weight_mode: str = "balanced",
) -> Any:
    """Build LightGBM with optional class weighting (none | balanced)."""
    try:
        import lightgbm as lgb
    except (ImportError, OSError) as exc:
        raise RuntimeError(
            f"LightGBM unavailable ({exc}). Install libomp: brew install libomp"
        ) from exc

    kwargs: dict[str, Any] = {
        "n_estimators": 200,
        "learning_rate": 0.05,
        "num_leaves": 31,
        "random_state": RANDOM_SEED,
        "verbose": -1,
        "n_jobs": -1,
    }
    if class_weight_mode == "balanced":
        kwargs["class_weight"] = _class_weights(y_train)
    elif class_weight_mode != "none":
        raise ValueError("class_weight_mode must be 'none' or 'balanced'")

    return lgb.LGBMClassifier(**kwargs)


def build_model(name: str, y_train: np.ndarray, class_weight_mode: str = "balanced") -> Any:
    """Return an unfitted estimator (possibly a Pipeline)."""
    name = name.lower()
    seed = RANDOM_SEED
    cw = _class_weights(y_train)

    if name == "random_forest":
        return RandomForestClassifier(
            n_estimators=200,
            max_depth=None,
            class_weight="balanced",
            random_state=seed,
            n_jobs=-1,
        )

    if name == "svm":
        return Pipeline(
            [
                ("scaler", StandardScaler()),
                (
                    "clf",
                    SVC(
                        kernel="rbf",
                        C=1.0,
                        gamma="scale",
                        class_weight="balanced",
                        probability=True,
                        random_state=seed,
                    ),
                ),
            ]
        )

    if name == "mlp":
        return Pipeline(
            [
                ("scaler", StandardScaler()),
                (
                    "clf",
                    MLPClassifier(
                        hidden_layer_sizes=(64, 32),
                        max_iter=500,
                        early_stopping=True,
                        validation_fraction=0.1,
                        random_state=seed,
                    ),
                ),
            ]
        )

    if name == "lightgbm":
        return build_lightgbm(y_train, class_weight_mode=class_weight_mode)

    if name == "xgboost":
        try:
            import xgboost as xgb
        except ImportError as exc:
            raise RuntimeError("XGBoost not installed. pip install xgboost") from exc
        sample_weight_map = cw
        # XGBoost uses sample_weight per row at fit time; return configured model
        model = xgb.XGBClassifier(
            n_estimators=200,
            learning_rate=0.05,
            max_depth=6,
            objective="multi:softprob",
            num_class=3,
            eval_metric="mlogloss",
            random_state=seed,
            n_jobs=-1,
        )
        model._maternal_class_weight_map = sample_weight_map  # type: ignore[attr-defined]
        return model

    raise ValueError(f"Unknown model: {name}. Choose from {CANDIDATE_MODELS}")


def fit_model(model: Any, X_train: np.ndarray, y_train: np.ndarray) -> Any:
    if hasattr(model, "_maternal_class_weight_map"):
        cw_map = model._maternal_class_weight_map
        weights = np.array([cw_map[int(y)] for y in y_train])
        model.fit(X_train, y_train, sample_weight=weights)
    else:
        model.fit(X_train, y_train)
    return model
