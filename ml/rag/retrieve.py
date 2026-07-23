"""Retrieve top-k chunks from the RAG vector index."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import joblib
import numpy as np
from sklearn.preprocessing import normalize

INDEX_DIR = Path(__file__).resolve().parent / "index"

_rows_cache: list[dict] | None = None
_matrix_cache: np.ndarray | None = None
_encoder_cache: dict | None = None


def load_index() -> tuple[list[dict], np.ndarray]:
    global _rows_cache, _matrix_cache
    if _rows_cache is not None and _matrix_cache is not None:
        return _rows_cache, _matrix_cache
    path = INDEX_DIR / "vectors.json"
    if not path.exists():
        raise SystemExit(f"Missing {path}. Run: python ml/rag/ingest.py")
    rows = json.loads(path.read_text(encoding="utf-8"))
    matrix = np.asarray([row["vector"] for row in rows], dtype=np.float32)
    matrix = np.nan_to_num(matrix, nan=0.0, posinf=0.0, neginf=0.0)
    _rows_cache = rows
    _matrix_cache = matrix
    return rows, matrix


def encode_query(question: str) -> np.ndarray:
    global _encoder_cache
    bundle_path = INDEX_DIR / "vectorizer.joblib"
    if not bundle_path.exists():
        raise SystemExit(
            f"Missing {bundle_path}. Re-run ingest with --embeddings tfidf."
        )
    if _encoder_cache is None:
        _encoder_cache = joblib.load(bundle_path)
    sparse = _encoder_cache["vectorizer"].transform([question])
    dense = _encoder_cache["svd"].transform(sparse)
    dense = np.nan_to_num(dense, nan=0.0, posinf=0.0, neginf=0.0)
    dense = normalize(dense)
    return np.nan_to_num(dense, nan=0.0).astype(np.float32)[0]


def retrieve(question: str, top_k: int = 5, source_type: str | None = None) -> list[dict]:
    rows, matrix = load_index()
    query = encode_query(question)
    # Use einsum to avoid flaky BLAS overflow warnings on some macOS builds.
    scores = np.einsum("ij,j->i", matrix, query, optimize=True)
    scores = np.nan_to_num(scores, nan=-1.0)
    if source_type:
        mask = np.array([row.get("source_type") == source_type for row in rows])
        scores = np.where(mask, scores, -1.0)
    order = np.argsort(-scores)[:top_k]
    results: list[dict] = []
    for idx in order:
        row = rows[int(idx)]
        if scores[int(idx)] < 0:
            continue
        results.append(
            {
                "doc_id": row["doc_id"],
                "source": row["source"],
                "source_type": row["source_type"],
                "score": float(scores[int(idx)]),
                "metadata": row.get("metadata") or {},
                "text_preview": row.get("text_preview"),
            }
        )
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("question", nargs="*", help="Query text")
    parser.add_argument("--top-k", type=int, default=5)
    parser.add_argument("--source-type", choices=["qa", "protocol"], default=None)
    args = parser.parse_args()
    question = " ".join(args.question).strip() or input("Question: ").strip()
    print(json.dumps(retrieve(question, top_k=args.top_k, source_type=args.source_type), indent=2))


if __name__ == "__main__":
    main()
