"""
Ingest protocols + Q&A into a retrieval index with dense vectors.

Uses TF-IDF + TruncatedSVD (no cloud / no large model download). Optionally
upgrades to sentence-transformers when installed and --embeddings sbert.

Writes:
  ml/rag/index/chunks.json
  ml/rag/index/vectors.json   # L2-normalized dense vectors for Node + Python
  ml/rag/index/manifest.json
  ml/rag/index/vectorizer.joblib  # Python-only re-encode helper
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize


def chunk_text(text: str, size: int = 180) -> list[str]:
    """Smaller chunks improve protocol retrieval precision."""
    words = text.split()
    chunks: list[str] = []
    for i in range(0, len(words), size):
        chunk = " ".join(words[i : i + size]).strip()
        if chunk:
            chunks.append(chunk)
    return chunks


def load_protocol_documents(protocols_dir: Path) -> list[dict[str, Any]]:
    documents: list[dict[str, Any]] = []
    for path in sorted(protocols_dir.glob("**/*")):
        if path.suffix.lower() not in {".md", ".txt"}:
            continue
        text = path.read_text(encoding="utf-8")
        for idx, chunk in enumerate(chunk_text(text)):
            documents.append(
                {
                    "doc_id": f"protocol:{path.name}:{idx}",
                    "source": path.name,
                    "source_type": "protocol",
                    "chunk_id": idx,
                    "text": chunk,
                    "metadata": {"title": path.stem},
                }
            )
    return documents


def load_qa_documents(qa_dir: Path) -> list[dict[str, Any]]:
    """One retrieval unit per example question for better hit@k."""
    documents: list[dict[str, Any]] = []
    for path in sorted(qa_dir.glob("**/*.jsonl")):
        with path.open(encoding="utf-8") as handle:
            for line_no, line in enumerate(handle, start=1):
                if not line.strip():
                    continue
                record = json.loads(line)
                record_id = record.get("id") or f"{path.stem}-{line_no}"
                questions = record.get("questions") or []
                # Skip pathological mega-records (one row with hundreds of questions).
                if len(questions) > 40:
                    questions = questions[:20]
                answer = str(record.get("answer", ""))[:1200]
                next_action = str(record.get("next_action", ""))[:400]
                red_flags = record.get("red_flags") or []
                base_meta = {
                    "id": record_id,
                    "domain": record.get("domain"),
                    "intent": record.get("intent"),
                    "tags": record.get("tags", []),
                    "answer": answer,
                    "next_action": next_action,
                    "red_flags": red_flags,
                }
                if not questions:
                    text = f"A: {answer}\nNext action: {next_action}\nRed flags: {', '.join(red_flags)}"
                    documents.append(
                        {
                            "doc_id": f"qa:{record_id}:0",
                            "source": path.name,
                            "source_type": "qa",
                            "chunk_id": 0,
                            "text": text.strip()[:2000],
                            "metadata": base_meta,
                        }
                    )
                    continue
                for q_idx, question in enumerate(questions):
                    text = "\n".join(
                        [
                            f"Q: {question}",
                            f"A: {answer}",
                            f"Next action: {next_action}",
                            "Red flags: " + ", ".join(red_flags),
                            f"Intent: {record.get('intent', '')}",
                            "Tags: " + ", ".join(record.get("tags") or []),
                        ]
                    ).strip()[:2000]
                    documents.append(
                        {
                            "doc_id": f"qa:{record_id}:{q_idx}",
                            "source": path.name,
                            "source_type": "qa",
                            "chunk_id": q_idx,
                            "text": text,
                            "metadata": {**base_meta, "question": question},
                        }
                    )
    return documents


def embed_tfidf_svd(texts: list[str], dim: int = 64) -> tuple[np.ndarray, dict[str, Any]]:
    vectorizer = TfidfVectorizer(
        max_features=8000,
        ngram_range=(1, 2),
        min_df=2,
        max_df=0.9,
        stop_words="english",
        token_pattern=r"(?u)\b[a-zA-Z][a-zA-Z0-9]+\b",
    )
    sparse = vectorizer.fit_transform(texts)
    n_comp = min(dim, max(2, sparse.shape[0] - 1), max(2, sparse.shape[1] - 1))
    svd = TruncatedSVD(n_components=n_comp, algorithm="randomized", random_state=42)
    dense = svd.fit_transform(sparse)
    dense = np.nan_to_num(dense, nan=0.0, posinf=0.0, neginf=0.0)
    dense = normalize(dense)
    dense = np.nan_to_num(dense, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)
    bundle = {"vectorizer": vectorizer, "svd": svd, "method": "tfidf_svd", "dim": n_comp}
    return dense, bundle


def embed_sbert(texts: list[str]) -> tuple[np.ndarray, dict[str, Any]]:
    from sentence_transformers import SentenceTransformer

    model_name = "sentence-transformers/all-MiniLM-L6-v2"
    model = SentenceTransformer(model_name)
    dense = model.encode(texts, normalize_embeddings=True, show_progress_bar=True)
    bundle = {"model_name": model_name, "method": "sbert", "dim": int(dense.shape[1])}
    return np.asarray(dense, dtype=np.float32), bundle


def export_query_encoder(bundle: dict[str, Any], out_path: Path) -> None:
    """Serialize TF-IDF + SVD weights for the Node ragService encoder."""
    if bundle.get("method") != "tfidf_svd":
        return
    vectorizer: TfidfVectorizer = bundle["vectorizer"]
    svd: TruncatedSVD = bundle["svd"]
    payload = {
        "method": "tfidf_svd",
        "dim": int(bundle["dim"]),
        "vocabulary": {str(k): int(v) for k, v in vectorizer.vocabulary_.items()},
        "idf": [float(x) for x in vectorizer.idf_.tolist()],
        "sublinear_tf": bool(getattr(vectorizer, "sublinear_tf", False)),
        "svdComponents": [[float(x) for x in row] for row in svd.components_.tolist()],
    }
    out_path.write_text(json.dumps(payload), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--embeddings",
        choices=["tfidf", "sbert"],
        default="tfidf",
        help="Embedding backend (tfidf is offline-friendly)",
    )
    parser.add_argument("--dim", type=int, default=64, help="SVD dimensions for tfidf")
    args = parser.parse_args()

    data_dir = Path(__file__).resolve().parents[2] / "data"
    protocols_dir = data_dir / "protocols"
    qa_dir = data_dir / "qa"
    out_dir = Path(__file__).parent / "index"
    out_dir.mkdir(parents=True, exist_ok=True)

    documents = [
        *load_protocol_documents(protocols_dir),
        *load_qa_documents(qa_dir),
    ]
    if not documents:
        raise SystemExit("No documents found under data/protocols or data/qa")

    texts = [str(doc["text"]) for doc in documents]
    if args.embeddings == "sbert":
        try:
            dense, bundle = embed_sbert(texts)
        except Exception as exc:  # noqa: BLE001
            print(f"sbert unavailable ({exc}); falling back to tfidf")
            dense, bundle = embed_tfidf_svd(texts, dim=args.dim)
    else:
        dense, bundle = embed_tfidf_svd(texts, dim=args.dim)

    vectors_payload = []
    for i, doc in enumerate(documents):
        vectors_payload.append(
            {
                "doc_id": doc["doc_id"],
                "source": doc["source"],
                "source_type": doc["source_type"],
                "chunk_id": doc["chunk_id"],
                "metadata": doc["metadata"],
                "text_preview": re.sub(r"\s+", " ", str(doc["text"]))[:280],
                "vector": dense[i].tolist(),
            }
        )

    (out_dir / "chunks.json").write_text(json.dumps(documents, indent=2), encoding="utf-8")
    (out_dir / "vectors.json").write_text(json.dumps(vectors_payload), encoding="utf-8")

    if bundle.get("method") == "tfidf_svd":
        joblib.dump(
            {"vectorizer": bundle["vectorizer"], "svd": bundle["svd"]},
            out_dir / "vectorizer.joblib",
        )
        export_query_encoder(bundle, out_dir / "query_encoder.json")

    manifest = {
        "n_documents": len(documents),
        "n_protocol": sum(1 for d in documents if d["source_type"] == "protocol"),
        "n_qa": sum(1 for d in documents if d["source_type"] == "qa"),
        "method": bundle.get("method"),
        "dim": bundle.get("dim"),
        "model_name": bundle.get("model_name"),
        "files": [
            "chunks.json",
            "vectors.json",
            "manifest.json",
            "query_encoder.json",
            "vectorizer.joblib",
        ],
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
