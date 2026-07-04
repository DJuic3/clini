"""
Federated learning aggregator scaffold.

Phase 4 placeholder: records FL rounds without transmitting raw patient data.
Integrate Flower / FedML when on-device training buffers are ready.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path


def start_round(round_number: int, participants: int = 0) -> dict:
    return {
        "round_number": round_number,
        "participants": participants,
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "notes": "Aggregate model weights only. Never upload raw encounters.",
    }


def main() -> None:
    out_dir = Path(__file__).parent / "rounds"
    out_dir.mkdir(parents=True, exist_ok=True)
    payload = start_round(1)
    path = out_dir / "round_001.json"
    path.write_text(json.dumps(payload, indent=2))
    print(f"Wrote {path}")


if __name__ == "__main__":
    main()
