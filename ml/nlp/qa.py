"""
Simple retrieval helper for the local health Q&A dataset.

This is not a medical diagnosis engine. It returns the closest seeded triage
answer so developers can test simple question-answer behavior before adding an
embedding model or LLM.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any


STOPWORDS = {
    "a",
    "and",
    "are",
    "baby",
    "can",
    "child",
    "children",
    "could",
    "do",
    "for",
    "have",
    "hello",
    "hey",
    "hi",
    "how",
    "i",
    "in",
    "is",
    "it",
    "me",
    "my",
    "of",
    "or",
    "please",
    "possible",
    "sign",
    "signs",
    "should",
    "thanks",
    "the",
    "to",
    "warning",
    "what",
    "when",
    "with",
    "you",
    "your",
}


def tokenize(text: str) -> set[str]:
    return {
        token
        for token in re.findall(r"[a-z0-9]+", text.lower())
        if token not in STOPWORDS and len(token) > 1
    }


def tokenize_phrase(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


def includes_token_phrase(tokens: list[str], phrase: list[str]) -> bool:
    if not phrase or len(phrase) > len(tokens):
        return False

    for start in range(0, len(tokens) - len(phrase) + 1):
        if all(token == tokens[start + offset] for offset, token in enumerate(phrase)):
            return True
    return False


def load_records() -> list[dict[str, Any]]:
    qa_dir = Path(__file__).resolve().parents[2] / "data" / "qa"
    records: list[dict[str, Any]] = []
    for qa_path in sorted(qa_dir.glob("*.jsonl")):
        with qa_path.open(encoding="utf-8") as handle:
            for line in handle:
                if line.strip():
                    records.append(json.loads(line))
    return records


def answer_question(question: str) -> dict[str, Any]:
    question_tokens = tokenize(question)
    question_phrase_tokens = tokenize_phrase(question)
    best_score = 0
    best_record: dict[str, Any] | None = None

    for record in load_records():
        example_questions = record.get("questions", [])
        question_bank = " ".join(example_questions)
        question_bank_tokens = tokenize(question_bank)
        intent_tokens = tokenize(record.get("intent", ""))
        tag_tokens = tokenize(" ".join(record.get("tags", [])))
        matched_important_terms = 0

        question_matches = len(question_tokens & question_bank_tokens)
        intent_matches = len(question_tokens & intent_tokens)
        tag_matches = len(question_tokens & tag_tokens)
        matched_important_terms += question_matches + intent_matches + tag_matches
        score = question_matches * 3 + intent_matches * 2 + tag_matches

        phrase_bonus = 0
        for example in example_questions:
            example_tokens = tokenize_phrase(example)
            if includes_token_phrase(question_phrase_tokens, example_tokens):
                phrase_bonus = max(
                    phrase_bonus,
                    5 + len(example_tokens) * 2,
                )
        score += phrase_bonus

        if score > 0 and matched_important_terms == 0 and phrase_bonus == 0:
            score = 0

        if score > best_score:
            best_score = score
            best_record = record

    if best_record is None or best_score < 6:
        return {
            "answer": (
                "I do not have enough information to answer that safely. Please tell "
                "me the child age, the main symptom, how long it has been happening, "
                "and whether there is fever, poor feeding, vomiting, diarrhoea, "
                "breathing difficulty, or unusual sleepiness."
            ),
            "next_action": (
                "Ask again with the main symptom and age, or seek help from a health "
                "worker if symptoms are worrying or worsening."
            ),
            "matched_id": None,
            "red_flags": [
                "unable to drink or breastfeed",
                "breathing difficulty",
                "convulsions",
                "lethargy",
                "worsening symptoms",
            ],
            "score": best_score,
        }

    return {
        "answer": best_record["answer"],
        "next_action": best_record.get("next_action"),
        "red_flags": best_record.get("red_flags", []),
        "matched_id": best_record.get("id"),
        "score": best_score,
    }


if __name__ == "__main__":
    user_question = " ".join(sys.argv[1:]).strip()
    if not user_question:
        user_question = input("Question: ").strip()
    print(json.dumps(answer_question(user_question), indent=2))
