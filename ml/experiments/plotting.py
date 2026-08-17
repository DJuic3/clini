"""Plot helpers for maternal-health dissertation experiments."""

from __future__ import annotations

from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns

from common.maternal_schema import RAW_FEATURE_COLUMNS, RISK_LABELS

PALETTE = {"low": "#2ecc71", "medium": "#f39c12", "high": "#e74c3c"}


def setup_style() -> None:
    sns.set_theme(style="whitegrid", context="paper", font_scale=1.1)
    plt.rcParams["figure.dpi"] = 120
    plt.rcParams["savefig.bbox"] = "tight"


def save_fig(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    plt.savefig(path)
    plt.close()


def plot_class_distribution(df: pd.DataFrame, out: Path) -> None:
    setup_style()
    counts = df["risk_level"].value_counts().reindex(RISK_LABELS).fillna(0).astype(int)
    fig, ax = plt.subplots(figsize=(6, 4))
    bars = ax.bar(counts.index, counts.values, color=[PALETTE[l] for l in counts.index])
    ax.set_xlabel("Risk level")
    ax.set_ylabel("Count")
    ax.set_title("Class distribution — UCI Maternal Health Risk dataset")
    for bar, val in zip(bars, counts.values):
        ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 5, str(val), ha="center", fontsize=10)
    save_fig(out)


def plot_feature_histograms(df: pd.DataFrame, out: Path) -> None:
    setup_style()
    n = len(RAW_FEATURE_COLUMNS)
    cols = 3
    rows = int(np.ceil(n / cols))
    fig, axes = plt.subplots(rows, cols, figsize=(12, 3.5 * rows))
    axes = np.atleast_1d(axes).flatten()
    for ax, col in zip(axes, RAW_FEATURE_COLUMNS):
        sns.histplot(df[col], kde=True, ax=ax, color="#3498db", edgecolor="white")
        ax.set_title(col.replace("_", " "))
    for ax in axes[n:]:
        ax.axis("off")
    fig.suptitle("Feature distributions", y=1.02)
    save_fig(out)


def plot_boxplots_by_risk(df: pd.DataFrame, out: Path) -> None:
    setup_style()
    n = len(RAW_FEATURE_COLUMNS)
    cols = 3
    rows = int(np.ceil(n / cols))
    fig, axes = plt.subplots(rows, cols, figsize=(12, 3.5 * rows))
    axes = np.atleast_1d(axes).flatten()
    order = list(RISK_LABELS)
    for ax, col in zip(axes, RAW_FEATURE_COLUMNS):
        sns.boxplot(
            data=df,
            x="risk_level",
            y=col,
            order=order,
            hue="risk_level",
            palette=PALETTE,
            legend=False,
            ax=ax,
        )
        ax.set_title(col.replace("_", " "))
        ax.set_xlabel("")
    for ax in axes[n:]:
        ax.axis("off")
    fig.suptitle("Features by risk level", y=1.02)
    save_fig(out)


def plot_correlation_matrix(df: pd.DataFrame, out: Path) -> None:
    setup_style()
    numeric = df[RAW_FEATURE_COLUMNS].astype(float)
    corr = numeric.corr()
    fig, ax = plt.subplots(figsize=(8, 6))
    sns.heatmap(
        corr,
        annot=True,
        fmt=".2f",
        cmap="coolwarm",
        center=0,
        square=True,
        ax=ax,
        cbar_kws={"shrink": 0.8},
    )
    ax.set_title("Feature correlation matrix")
    save_fig(out)
