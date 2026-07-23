# Risk model evaluation notes

Run the CLI eval (preferred over committing large notebooks):

```bash
python ml/datasets/generate_synthetic.py
python ml/risk-model/train.py
python ml/risk-model/evaluate.py --split test
```

Artifacts:

- `ml/risk-model/models/manifest.json` — train/val metrics + promotion gate
- `ml/risk-model/models/eval_test.json` — holdout comparison vs `v0.1-rules`

Optional: open those JSON files in a notebook for plots (confusion matrices, feature importance).
