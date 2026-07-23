"""
Evaluate RAG vector retrieval vs keyword Q&A baseline (hit@k).

Counts a hit when the gold record id appears in top-k, or when the retrieved
answer text matches the gold answer (handles near-duplicate training IDs).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from nlp.qa import answer_question, load_records  # noqa: E402
from rag.retrieve import retrieve  # noqa: E402


def normalize_answer(text: str) -> str:
    return " ".join((text or "").lower().split())


def evaluate(limit_per_record: int = 1, ks: tuple[int, ...] = (1, 3, 5)) -> dict:
    records = load_records()
    rag_id_hits = {k: 0 for k in ks}
    rag_answer_hits = {k: 0 for k in ks}
    kw_id_hits = 0
    kw_answer_hits = 0
    total = 0
    red_flag_total = 0
    red_flag_rag_hits = 0

    for record in records:
        gold_id = record.get("id")
        gold_answer = normalize_answer(str(record.get("answer") or ""))
        if not gold_id:
            continue
        questions = list(record.get("questions") or [])[:limit_per_record]
        has_red = bool(record.get("red_flags"))
        for question in questions:
            total += 1
            rag = retrieve(question, top_k=max(ks), source_type="qa")
            ranked_ids = [
                (hit.get("metadata") or {}).get("id")
                for hit in rag
                if (hit.get("metadata") or {}).get("id")
            ]
            ranked_answers = [
                normalize_answer(str((hit.get("metadata") or {}).get("answer") or ""))
                for hit in rag
            ]

            for k in ks:
                if gold_id in ranked_ids[:k]:
                    rag_id_hits[k] += 1
                if gold_answer and gold_answer in ranked_answers[:k]:
                    rag_answer_hits[k] += 1

            kw = answer_question(question)
            if kw.get("matched_id") == gold_id:
                kw_id_hits += 1
            if gold_answer and normalize_answer(str(kw.get("answer") or "")) == gold_answer:
                kw_answer_hits += 1

            if has_red:
                red_flag_total += 1
                if gold_answer and gold_answer in ranked_answers[:3]:
                    red_flag_rag_hits += 1

    return {
        "n": total,
        "rag_id_hit_at_k": {
            f"hit@{k}": rag_id_hits[k] / total if total else 0.0 for k in ks
        },
        "rag_answer_hit_at_k": {
            f"hit@{k}": rag_answer_hits[k] / total if total else 0.0 for k in ks
        },
        "keyword_id_hit_at_1": kw_id_hits / total if total else 0.0,
        "keyword_answer_hit_at_1": kw_answer_hits / total if total else 0.0,
        "red_flag_questions": {
            "n": red_flag_total,
            "rag_answer_hit_at_3": (
                red_flag_rag_hits / red_flag_total if red_flag_total else 0.0
            ),
        },
    }


def main() -> None:
    report = evaluate()
    out = Path(__file__).resolve().parent / "eval_report.json"
    out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()
