# Offline evaluation reports

```bash
# Risk model holdout
python ml/risk-model/evaluate.py --split test

# Q&A + NLP
python ml/nlp/evaluate_qa.py

# RAG hit@k
python ml/rag/evaluate_rag.py

# Pilot / synthetic monitoring snapshot
python ml/evals/pilot_monitoring.py
```

Live facility monitoring UI: admin app → **Model monitoring** (`/monitoring`).
