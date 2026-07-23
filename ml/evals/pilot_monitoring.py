"""
Offline pilot monitoring summary from exported labeled JSONL (+ optional
risk-model eval report).

Useful when MySQL is unavailable or for notebook/report artifacts.
"""

from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path


def load_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    rows = []
    with path.open(encoding="utf-8") as fh:
        for line in fh:
            if line.strip():
                rows.append(json.loads(line))
    return rows


def summarize(rows: list[dict]) -> dict:
    model = Counter()
    clinician = Counter()
    disposition = Counter()
    overrides = 0
    fn = 0
    fp = 0
    by_type: dict[str, int] = defaultdict(int)

    for row in rows:
        rule = row.get("rule_risk_level") or row.get("model_risk_level")
        truth = row.get("true_risk_level") or row.get("clinician_risk_level")
        if rule:
            model[rule] += 1
        if truth:
            clinician[truth] += 1
        if rule and truth and rule != truth:
            overrides += 1
        if rule in {"low", "medium"} and truth == "high":
            fn += 1
        if rule == "high" and truth in {"low", "medium"}:
            fp += 1
        disposition[row.get("final_disposition") or row.get("true_action") or "unknown"] += 1
        by_type[str(row.get("encounter_type") or "unknown")] += 1

    n = len(rows)
    return {
        "n": n,
        "override_rate": overrides / n if n else 0.0,
        "false_negative_candidates": fn,
        "false_positive_candidates": fp,
        "model_risk": dict(model),
        "clinician_risk": dict(clinician),
        "dispositions": dict(disposition),
        "by_encounter_type": dict(by_type),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--pilot",
        type=Path,
        default=Path(__file__).resolve().parents[2]
        / "data"
        / "pilot"
        / "encounters_labeled.jsonl",
    )
    parser.add_argument(
        "--synthetic",
        type=Path,
        default=Path(__file__).resolve().parents[2]
        / "data"
        / "synthetic"
        / "encounters_labeled.jsonl",
    )
    parser.add_argument(
        "--eval",
        type=Path,
        default=Path(__file__).resolve().parents[1]
        / "risk-model"
        / "models"
        / "eval_test.json",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parent / "pilot_monitoring_report.json",
    )
    args = parser.parse_args()

    pilot_rows = load_jsonl(args.pilot)
    synthetic_rows = load_jsonl(args.synthetic)
    eval_report = None
    if args.eval.exists():
        eval_report = json.loads(args.eval.read_text(encoding="utf-8"))

    report = {
        "pilot": summarize(pilot_rows),
        "synthetic": summarize(synthetic_rows),
        "risk_model_eval": {
            "path": str(args.eval) if args.eval.exists() else None,
            "promotion_gate": (eval_report or {}).get("promotion_gate"),
            "comparison": (eval_report or {}).get("comparison"),
            "high_risk_recall_gbdt": ((eval_report or {}).get("gbdt") or {}).get(
                "high_risk_recall"
            ),
            "high_risk_recall_rules": ((eval_report or {}).get("rules_v0_1") or {}).get(
                "high_risk_recall"
            ),
        },
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"Wrote {args.out}")


if __name__ == "__main__":
    main()
