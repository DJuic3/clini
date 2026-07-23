"""
Generate synthetic labeled maternal / under-5 encounters for risk-model training.

Ground-truth labels use a richer heuristic than v0.1-rules so LightGBM can learn
multi-symptom escalation patterns that pure OR-rules miss. A small amount of
label noise simulates clinician disagreement.
"""

from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.features import FEATURE_COLUMNS, action_for_risk  # noqa: E402
from common.rules import assess_risk_rules  # noqa: E402

MATERNAL_DANGER = [
    "severe_headache",
    "blurred_vision",
    "convulsions",
    "vaginal_bleeding",
    "severe_abdominal_pain",
    "reduced_fetal_movement",
]
CHILD_DANGER = [
    "unable_to_feed",
    "vomiting_everything",
    "convulsions",
    "lethargy",
    "chest_indrawing",
]
MEDIUM_SYMPTOMS = ["fever", "rapid_breathing", "diarrhea"]


def _bernoulli(rng: random.Random, p: float) -> int:
    return 1 if rng.random() < p else 0


def _sample_maternal(rng: random.Random) -> dict:
    gestational = rng.randint(12, 42)
    features = {
        "age_years": rng.randint(16, 42),
        "is_pregnant": 1,
        "gestational_weeks": gestational,
        "gravida": rng.randint(1, 6),
        "para": rng.randint(0, 5),
        "severe_headache": 0,
        "blurred_vision": 0,
        "convulsions": 0,
        "vaginal_bleeding": 0,
        "severe_abdominal_pain": 0,
        "fever": 0,
        "reduced_fetal_movement": 0,
        "unable_to_feed": 0,
        "vomiting_everything": 0,
        "lethargy": 0,
        "chest_indrawing": 0,
        "rapid_breathing": 0,
        "diarrhea": 0,
    }

    profile = rng.choices(
        ["well", "mild", "cluster", "danger"],
        weights=[0.45, 0.25, 0.15, 0.15],
    )[0]

    if profile == "mild":
        features[rng.choice(MEDIUM_SYMPTOMS)] = 1
        if gestational < 37 and rng.random() < 0.4:
            features["fever"] = 1
    elif profile == "cluster":
        for key in rng.sample(MEDIUM_SYMPTOMS, k=rng.randint(2, 3)):
            features[key] = 1
        if rng.random() < 0.35:
            features["severe_headache"] = 1
    elif profile == "danger":
        for key in rng.sample(MATERNAL_DANGER, k=rng.randint(1, 2)):
            features[key] = 1
        if rng.random() < 0.4:
            features["fever"] = 1

    return features


def _sample_child(rng: random.Random) -> dict:
    age_years = round(rng.uniform(0.1, 5.0), 2)
    features = {
        "age_years": age_years,
        "is_pregnant": 0,
        "gestational_weeks": 0,
        "gravida": 0,
        "para": 0,
        "severe_headache": 0,
        "blurred_vision": 0,
        "convulsions": 0,
        "vaginal_bleeding": 0,
        "severe_abdominal_pain": 0,
        "fever": 0,
        "reduced_fetal_movement": 0,
        "unable_to_feed": 0,
        "vomiting_everything": 0,
        "lethargy": 0,
        "chest_indrawing": 0,
        "rapid_breathing": 0,
        "diarrhea": 0,
    }

    profile = rng.choices(
        ["well", "mild", "cluster", "danger"],
        weights=[0.40, 0.25, 0.20, 0.15],
    )[0]

    if profile == "mild":
        features[rng.choice(MEDIUM_SYMPTOMS)] = 1
    elif profile == "cluster":
        for key in rng.sample(MEDIUM_SYMPTOMS, k=rng.randint(2, 3)):
            features[key] = 1
        if rng.random() < 0.3:
            features["lethargy"] = 1
    elif profile == "danger":
        for key in rng.sample(CHILD_DANGER, k=rng.randint(1, 2)):
            features[key] = 1
        if rng.random() < 0.5:
            features["fever"] = 1
            features["rapid_breathing"] = 1

    return features


def true_risk_heuristic(features: dict) -> str:
    """Richer label than OR-rules: escalate multi-symptom clusters to high."""
    maternal_danger = any(features.get(k) for k in MATERNAL_DANGER)
    child_danger = any(features.get(k) for k in CHILD_DANGER)
    if maternal_danger or child_danger:
        return "high"

    fever = bool(features.get("fever"))
    rapid = bool(features.get("rapid_breathing"))
    diarrhea = bool(features.get("diarrhea"))
    age = features.get("age_years") or 0
    under_five = age <= 5 and not features.get("is_pregnant")
    gestational = features.get("gestational_weeks") or 0
    preterm = bool(features.get("is_pregnant")) and gestational < 37

    medium_count = sum([fever, rapid, diarrhea])

    # Under-5: fever + breathing distress, or three medium signs → urgent
    if under_five and fever and rapid:
        return "high"
    if under_five and medium_count >= 3:
        return "high"
    if under_five and fever and diarrhea and age < 1:
        return "high"

    # Maternal: preterm + fever/headache cluster without classic danger sign
    if preterm and fever and medium_count >= 2:
        return "high"

    if medium_count >= 1 or preterm:
        return "medium"
    return "low"


def _maybe_flip_label(rng: random.Random, label: str, noise: float) -> str:
    if rng.random() >= noise:
        return label
    options = [x for x in ("low", "medium", "high") if x != label]
    return rng.choice(options)


def _assign_split(rng: random.Random, train: float, val: float) -> str:
    r = rng.random()
    if r < train:
        return "train"
    if r < train + val:
        return "val"
    return "test"


def generate_row(idx: int, rng: random.Random, noise: float, splits: tuple[float, float]) -> dict:
    encounter_type = rng.choice(["maternal", "child"])
    features = (
        _sample_maternal(rng) if encounter_type == "maternal" else _sample_child(rng)
    )
    # Ensure feature column order / completeness
    ordered = {col: features.get(col, 0) for col in FEATURE_COLUMNS}

    rule = assess_risk_rules(ordered)
    true_risk = _maybe_flip_label(rng, true_risk_heuristic(ordered), noise)

    return {
        "id": f"syn-{idx:06d}",
        "encounter_type": encounter_type,
        "split": _assign_split(rng, splits[0], splits[1]),
        "features": ordered,
        "rule_risk_level": rule["risk_level"],
        "rule_action": rule["recommended_action"],
        "true_risk_level": true_risk,
        "true_action": action_for_risk(true_risk),
        "label_source": "synthetic_heuristic_v1",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--n", type=int, default=5000, help="Number of encounters")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--noise", type=float, default=0.05, help="Label flip rate")
    parser.add_argument("--train-frac", type=float, default=0.70)
    parser.add_argument("--val-frac", type=float, default=0.15)
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parents[2] / "data" / "synthetic" / "encounters_labeled.jsonl",
    )
    args = parser.parse_args()

    if args.train_frac + args.val_frac >= 1.0:
        raise SystemExit("train-frac + val-frac must be < 1.0 (remainder is test)")

    rng = random.Random(args.seed)
    args.out.parent.mkdir(parents=True, exist_ok=True)

    counts = {"train": 0, "val": 0, "test": 0}
    label_counts = {"low": 0, "medium": 0, "high": 0}
    disagree = 0

    with args.out.open("w", encoding="utf-8") as fh:
        for i in range(1, args.n + 1):
            row = generate_row(i, rng, args.noise, (args.train_frac, args.val_frac))
            fh.write(json.dumps(row) + "\n")
            counts[row["split"]] += 1
            label_counts[row["true_risk_level"]] += 1
            if row["true_risk_level"] != row["rule_risk_level"]:
                disagree += 1

    meta = {
        "n": args.n,
        "seed": args.seed,
        "noise": args.noise,
        "splits": counts,
        "true_risk_distribution": label_counts,
        "rule_vs_true_disagreement": disagree,
        "path": str(args.out),
    }
    meta_path = args.out.with_suffix(".meta.json")
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
