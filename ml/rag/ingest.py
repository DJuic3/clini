"""
Ingest Zimbabwe MOHCC/WHO protocols and local Q&A data into a RAG index.

Phase 2 placeholder: writes JSON chunks that can later be embedded.
"""

from __future__ import annotations

import json
from pathlib import Path


def chunk_text(text: str, size: int = 400) -> list[str]:
    words = text.split()
    chunks: list[str] = []
    for i in range(0, len(words), size):
        chunk = " ".join(words[i : i + size]).strip()
        if chunk:
            chunks.append(chunk)
    return chunks


def load_protocol_documents(protocols_dir: Path) -> list[dict[str, object]]:
    documents: list[dict[str, object]] = []
    for path in protocols_dir.glob("**/*"):
        if path.suffix.lower() not in {".md", ".txt"}:
            continue
        text = path.read_text(encoding="utf-8")
        for idx, chunk in enumerate(chunk_text(text)):
            documents.append(
                {
                    "source": path.name,
                    "source_type": "protocol",
                    "chunk_id": idx,
                    "text": chunk,
                    "metadata": {},
                }
            )
    return documents


def load_qa_documents(qa_dir: Path) -> list[dict[str, object]]:
    documents: list[dict[str, object]] = []
    for path in qa_dir.glob("**/*.jsonl"):
        with path.open(encoding="utf-8") as handle:
            for line_no, line in enumerate(handle, start=1):
                if not line.strip():
                    continue
                record = json.loads(line)
                questions = record.get("questions", [])
                question_text = "\n".join(f"Q: {question}" for question in questions)
                text = "\n".join(
                    [
                        question_text,
                        f"A: {record['answer']}",
                        f"Next action: {record.get('next_action', '')}",
                        "Red flags: "
                        + ", ".join(record.get("red_flags", [])),
                    ]
                ).strip()
                documents.append(
                    {
                        "source": path.name,
                        "source_type": "qa",
                        "chunk_id": line_no - 1,
                        "text": text,
                        "metadata": {
                            "id": record.get("id"),
                            "domain": record.get("domain"),
                            "intent": record.get("intent"),
                            "tags": record.get("tags", []),
                        },
                    }
                )
    return documents


def main() -> None:
    data_dir = Path(__file__).resolve().parents[2] / "data"
    protocols_dir = data_dir / "protocols"
    qa_dir = data_dir / "qa"
    protocols_dir.mkdir(parents=True, exist_ok=True)
    qa_dir.mkdir(parents=True, exist_ok=True)
    out_dir = Path(__file__).parent / "index"
    out_dir.mkdir(parents=True, exist_ok=True)

    documents = [
        *load_protocol_documents(protocols_dir),
        *load_qa_documents(qa_dir),
    ]

    (out_dir / "chunks.json").write_text(json.dumps(documents, indent=2))
    print(
        f"Indexed {len(documents)} chunks from {protocols_dir} and {qa_dir}"
    )


if __name__ == "__main__":
    main()
