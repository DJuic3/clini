"""
Evaluate local Q&A retrieval and symptom keyword extraction.

Uses seeded JSONL example questions as queries (self-retrieval) and reports
hit@1 / mean score. Also spot-checks NLP keyword extraction.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from nlp.intents import extract_symptoms  # noqa: E402
from nlp.qa import answer_question, load_records  # noqa: E402


def evaluate_qa(limit_per_record: int = 2) -> dict:
    records = load_records()
    hits = 0
    total = 0
    scores: list[float] = []
    misses: list[dict] = []

    for record in records:
        questions = list(record.get("questions") or [])[:limit_per_record]
        for question in questions:
            total += 1
            result = answer_question(question)
            score = float(result.get("score") or 0)
            scores.append(score)
            matched = result.get("matched_id")
            ok = matched == record.get("id")
            if ok:
                hits += 1
            elif len(misses) < 12:
                misses.append(
                    {
                        "expected_id": record.get("id"),
                        "question": question,
                        "matched_id": matched,
                        "score": score,
                    }
                )

    return {
        "n": total,
        "hit_at_1": hits / total if total else 0.0,
        "mean_score": sum(scores) / len(scores) if scores else 0.0,
        "misses_sample": misses,
    }


def evaluate_intents() -> dict:
    cases = [
        ("child has fever and fast breathing", {"fever", "rapid_breathing"}),
        (
            "amai vane severe headache uye blurred vision",
            {"severe_headache", "blurred_vision"},
        ),
        (
            "baby unable to feed and chest indrawing",
            {"unable_to_feed", "chest_indrawing"},
        ),
        (
            "watery stool and vomiting everything",
            {"diarrhea", "vomiting_everything"},
        ),
    ]
    exact = 0
    details = []
    for text, expected in cases:
        predicted = {k for k, v in extract_symptoms(text).items() if v}
        ok = predicted == expected
        if ok:
            exact += 1
        details.append(
            {
                "text": text,
                "expected": sorted(expected),
                "predicted": sorted(predicted),
                "ok": ok,
            }
        )
    return {
        "n": len(cases),
        "exact_match_rate": exact / len(cases) if cases else 0.0,
        "details": details,
    }


def main() -> None:
    report = {
        "qa_retrieval": evaluate_qa(),
        "symptom_extraction": evaluate_intents(),
    }
    out = Path(__file__).resolve().parent / "eval_report.json"
    out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()
