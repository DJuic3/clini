"""
Local-language NLP helpers for voice triage transcripts.

Phase 3 placeholder: keyword intent/slot extraction for English + Shona terms.
"""

from __future__ import annotations

SYMPTOM_KEYWORDS = {
    "severe_headache": ["severe headache", "musoro unorwadza", "headache"],
    "blurred_vision": ["blurred vision", "kuona zvisina kujeka"],
    "convulsions": ["convulsions", "kudetemba", "fits"],
    "vaginal_bleeding": ["bleeding", "kubuda ropa", "vaginal bleeding"],
    "fever": ["fever", "fivha", "kupisa muviri"],
    "unable_to_feed": [
        "unable to feed",
        "unable to breastfeed",
        "not breastfeeding",
        "not drinking",
        "haakwanisi kumwa",
    ],
    "vomiting_everything": [
        "vomits everything",
        "vomiting everything",
        "cannot keep anything down",
    ],
    "lethargy": ["lethargic", "very sleepy", "unconscious", "not waking"],
    "chest_indrawing": [
        "chest indrawing",
        "chest pulling in",
        "ribs pulling in",
    ],
    "rapid_breathing": ["fast breathing", "rapid breathing", "breathing fast"],
    "diarrhea": ["diarrhoea", "diarrhea", "watery stool", "loose stool"],
}


def extract_symptoms(transcript: str) -> dict[str, bool]:
    text = transcript.lower()
    return {
        key: any(keyword in text for keyword in keywords)
        for key, keywords in SYMPTOM_KEYWORDS.items()
    }


if __name__ == "__main__":
    sample = "Amai vane severe headache uye blurred vision"
    print(extract_symptoms(sample))
