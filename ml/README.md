# CliniVoice ML

Offline training and evaluation for maternal / under-5 risk prediction.

The production API still serves **`v0.1-rules`** from `@clini_voice_ai/shared`.
LightGBM artifacts are trained here for comparison and future promotion.

## Setup

```bash
cd clini_voice_ai
python3 -m venv .venv
source .venv/bin/activate
pip install -r ml/requirements.txt
```

## Pipeline (MVP)

```bash
# 1. Synthetic labeled encounters → data/synthetic/encounters_labeled.jsonl
python ml/datasets/generate_synthetic.py --n 5000 --seed 42

# 2. Train GBDT → ml/risk-model/models/
#    Prefers LightGBM; falls back to sklearn if libomp is missing.
python ml/risk-model/train.py

# 3. Evaluate on holdout test vs rules baseline
python ml/risk-model/evaluate.py --split test

# 4. Q&A retrieval + symptom keyword eval
python ml/nlp/evaluate_qa.py

# 5. Build RAG vector index + evaluate hit@k
python ml/rag/ingest.py
python ml/rag/evaluate_rag.py
python ml/rag/retrieve.py "my child has fast breathing and fever"

# 6. Pilot monitoring snapshot (JSONL + latest risk eval)
python ml/evals/pilot_monitoring.py

# 7. Federated learning simulation (facility partitions → FedAvg)
python ml/federated/run_round.py --facilities 3
npm run ml:register-fl-round
```

RAG notes:

- Default embeddings are **TF-IDF + TruncatedSVD** (offline, no model download).
- Optional: `python ml/rag/ingest.py --embeddings sbert` if `sentence-transformers` is installed.
- The API uses **hybrid retrieval**: confident keyword matches win; RAG fills gaps and can confirm matching answers.
- Eval reports both exact-id hit@k and answer-text hit@k (duplicate training IDs).

On macOS, optional: `brew install libomp` to enable LightGBM instead of the sklearn fallback.

## Dissertation pipeline — UCI maternal dataset (Phase 1+)

Primary Chapter 4 modelling track on the public **Maternal Health Risk** dataset (UCI id=863).
Separate from the synthetic encounter loop used for app prototyping.

```bash
# 1. Download / normalise (→ data/maternal/raw/)
python ml/datasets/load_uci_maternal.py

# 2. Preprocess + stratified 70/15/15 split (→ data/maternal/processed/)
python ml/datasets/preprocess_maternal.py

# 3. EDA figures for Chapter 4 §4.1 (→ ml/results/maternal/eda/)
python ml/experiments/eda_maternal.py

# 4. Model comparison — LightGBM, XGBoost, RF, SVM, MLP (→ ml/results/maternal/model_comparison/)
python ml/experiments/run_model_comparison.py
python ml/experiments/run_model_comparison.py --features all

# 5. Feature engineering ablation — raw vs engineered vs RFE-selected (→ ml/results/maternal/feature_ablation/)
python ml/experiments/run_feature_ablation.py

# 6. Class imbalance ablation — none vs SMOTE vs class weights (→ ml/results/maternal/imbalance_ablation/)
python ml/experiments/run_imbalance_ablation.py

# 7. Hyperparameter optimisation — default vs Optuna LightGBM (→ ml/results/maternal/hyperopt/)
python ml/experiments/run_hyperopt.py

# 8. Final evaluation — CV, calibration, threshold, SHAP, errors (→ ml/results/maternal/)
python ml/experiments/run_cross_validation.py
python ml/experiments/run_calibration.py
python ml/experiments/run_threshold_analysis.py
python ml/experiments/run_shap_analysis.py
python ml/experiments/run_error_analysis.py
```

See `data/maternal/README.md` for output paths.

Promotion gate (reported in `manifest.json` / `eval_test.json`):

- val/test **macro-F1 ≥ rules**, and
- **high-risk recall ≥ rules** (safety)

`serve_in_api` stays `false` until that gate is accepted operationally.

## Layout

```text
ml/
├── common/           # Feature schema, rules baseline, metrics, maternal_schema
├── datasets/         # Synthetic, UCI maternal load/preprocess
├── experiments/      # Dissertation EDA + model comparison (Phase 1+)
├── results/          # Chapter 4 figures and metrics exports
├── risk-model/       # train.py, evaluate.py, models/
├── nlp/              # Keyword symptom extraction (Phase 3)
├── rag/              # TF-IDF/SVD RAG index + eval (Phase 4)
├── federated/        # FedAvg FL simulation (Phase 6)
```

## Dataset schema (JSONL)

Each line:

| Field | Description |
|---|---|
| `id` | Stable row id |
| `encounter_type` | `maternal` \| `child` |
| `split` | `train` \| `val` \| `test` |
| `features` | Keys matching `FEATURE_COLUMNS` |
| `rule_risk_level` | Output of `v0.1-rules` |
| `true_risk_level` | Training label (heuristic + noise) |
| `true_action` | `home_care` \| `observe` \| `refer` |
| `label_source` | e.g. `synthetic_heuristic_v1` |

Replace synthetic labels with de-identified pilot outcomes before real deployment.

## Pilot labels + model registry

```bash
# Apply encounter_outcomes migration
npm run db:migrate

# After clinicians label referrals in admin → Edit referral
npm run db:export:pilot

# Register trained manifest into model_versions (inactive by default)
npm run ml:register-model

# Optional: mark as the active risk version metadata (API still serves rules)
npm run ml:register-model -- --activate
```

Train on pilot data once enough labels exist:

```bash
python ml/risk-model/train.py --data data/pilot/encounters_labeled.jsonl
python ml/risk-model/evaluate.py --data data/pilot/encounters_labeled.jsonl --split test
```
