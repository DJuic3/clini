# Datasets and Training — Quick Guide

Where the data lives, what format it is in, and how the models were trained.
For deeper detail see:

| Document | What it covers |
|---|---|
| [`docs/data-collection-and-processing.md`](data-collection-and-processing.md) | Data sources, cleaning, feature engineering, split |
| [`docs/dissertation-ml-implementation.md`](dissertation-ml-implementation.md) | Full experiment log (phases, scripts, outputs) |
| [`docs/model-selection-and-validation.md`](model-selection-and-validation.md) | Why each model was chosen and how it was validated |
| [`ml/README.md`](../ml/README.md) | Setup and pipeline commands, JSONL schema |
| [`data/maternal/README.md`](../data/maternal/README.md) | UCI maternal dataset folder |
| [`data/synthetic/README.md`](../data/synthetic/README.md) | Synthetic encounter dataset folder |
| [`data/pilot/README.md`](../data/pilot/README.md) | Pilot export folder |

---

## 1. Datasets and formats

| Dataset | Format | Location | In git? |
|---|---|---|---|
| UCI Maternal Health Risk — raw (1,014 rows) | CSV + `.meta.json` | `data/maternal/raw/maternal_health_normalised.csv` | No (regenerate) |
| UCI Maternal Health Risk — cleaned and split (452 rows) | CSV + `.meta.json` | `data/maternal/processed/` | No (regenerate) |
| Synthetic encounters (5,000 rows) | JSONL + `.meta.json` | `data/synthetic/encounters_labeled.jsonl` | No (regenerate) |
| Pilot encounters (de-identified) | JSONL + `.meta.json` | `data/pilot/encounters_labeled.jsonl` | No (contains clinic data) |
| Voice assistant Q&A | JSONL | `data/qa/*.jsonl` | Yes |
| Clinical protocol text (RAG) | Markdown | `data/protocols/*.md` | Yes |
| Final maternal model | `.joblib` | `ml/results/maternal/cross_validation/final_model.joblib` | Yes |
| Synthetic-track models | `.joblib` | `ml/risk-model/models/` | No (regenerate) |
| Experiment results | JSON, CSV, PNG | `ml/results/maternal/<experiment>/` | Yes |

### 1.1 UCI Maternal Health Risk (primary dissertation dataset)

- **Source:** UCI Machine Learning Repository, dataset id 863 (Ahmed & Kashem, 2020) —
  `https://archive.ics.uci.edu/static/public/863/data.csv`
- **Setting:** hospitals and clinics in Bangladesh (secondary public data).
- **Columns:**

| Column | Unit | Description |
|---|---|---|
| `age_years` | years | Patient age |
| `systolic_bp_mmhg` | mmHg | Systolic blood pressure |
| `diastolic_bp_mmhg` | mmHg | Diastolic blood pressure |
| `blood_glucose_mmol_l` | mmol/L | Blood glucose |
| `body_temp_f` | °F | Body temperature |
| `heart_rate_bpm` | bpm | Heart rate |
| `risk_level` | category | `low` / `medium` / `high` |

Processed files in `data/maternal/processed/`:

| File | Rows | Description |
|---|---|---|
| `maternal_full.csv` | 452 | All cleaned rows, plus `shock_index`, `pulse_pressure_mmhg` and a `split` column |
| `maternal_train.csv` | 316 | Training set |
| `maternal_val.csv` | 67 | Validation set |
| `maternal_test.csv` | 69 | Test set |
| `preprocessing.meta.json` | — | Cleaning log, split and class counts |

Class counts per split:

| Split | Low | Medium | High | Total |
|---|---|---|---|---|
| Train | 164 | 74 | 78 | 316 |
| Validation | 34 | 16 | 17 | 67 |
| Test | 36 | 16 | 17 | 69 |
| **All** | **234** | **106** | **112** | **452** |

### 1.2 Synthetic and pilot encounters (JSONL)

One JSON object per line:

| Field | Description |
|---|---|
| `id` | Stable row id |
| `encounter_type` | `maternal` or `child` |
| `split` | `train`, `val` or `test` |
| `features` | Symptom and vital-sign values keyed by `FEATURE_COLUMNS` |
| `rule_risk_level` | Output of the production rules (`v0.1-rules`) |
| `true_risk_level` | Training label |
| `true_action` | `home_care`, `observe` or `refer` |
| `label_source` | e.g. `synthetic_heuristic_v1` |

### 1.3 Q&A records (JSONL)

Each line holds one intent with several phrasings and one answer:

```json
{"id": "under5_fever_yellow_stool", "domain": "under5_child", "intent": "fever_yellow_stool",
 "questions": ["My child has fever and yellow stool", "..."], "answer": "..."}
```

| File | Records |
|---|---|
| `pregnancy_newborn_training_dataset_500.jsonl` | 500 |
| `medicine_mother_child_age_bands.jsonl` | 39 |
| `simple_health_qa.jsonl` | 31 |
| `child_sleep_feeding_qa.jsonl` | 30 |
| `general_mother_baby_questions.jsonl` | 30 |
| `under5_skin_temperature_qa.jsonl` | 28 |
| `under5_web_health_qa.jsonl` | 16 |
| `system_child_relationship_questions_1000.jsonl` | 1 record with 1,000 question phrasings |

---

## 2. How the models were trained

### 2.1 Environment

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r ml/requirements.txt
brew install libomp   # macOS only, needed by LightGBM and XGBoost
```

### 2.2 Dissertation track — UCI maternal risk models

| Step | Command | Output |
|---|---|---|
| 1. Download and normalise | `python ml/datasets/load_uci_maternal.py` | `data/maternal/raw/` |
| 2. Clean, engineer features, split | `python ml/datasets/preprocess_maternal.py` | `data/maternal/processed/` |
| 3. Exploratory analysis | `python ml/experiments/eda_maternal.py` | `ml/results/maternal/eda/` |
| 4. Model comparison | `python ml/experiments/run_model_comparison.py` | `ml/results/maternal/model_comparison/` |
| 5. Feature ablation | `python ml/experiments/run_feature_ablation.py` | `ml/results/maternal/feature_ablation/` |
| 6. Class imbalance ablation | `python ml/experiments/run_imbalance_ablation.py` | `ml/results/maternal/imbalance_ablation/` |
| 7. Hyperparameter tuning (Optuna) | `python ml/experiments/run_hyperopt.py` | `ml/results/maternal/hyperopt/` |
| 8. Cross-validation and final model | `python ml/experiments/run_cross_validation.py` | `ml/results/maternal/cross_validation/` |
| 9. Calibration | `python ml/experiments/run_calibration.py` | `ml/results/maternal/calibration/` |
| 10. Threshold analysis | `python ml/experiments/run_threshold_analysis.py` | `ml/results/maternal/threshold/` |
| 11. SHAP explanations | `python ml/experiments/run_shap_analysis.py` | `ml/results/maternal/shap/` |
| 12. Error analysis | `python ml/experiments/run_error_analysis.py` | `ml/results/maternal/error_analysis/` |

What happens in each stage:

1. **Cleaning** — 562 exact duplicate rows removed (1,014 → 452). No missing values.
   Values outside clinical ranges are logged, not dropped (one heart-rate value flagged).
2. **Feature engineering** — `shock_index` = heart rate ÷ systolic BP;
   `pulse_pressure_mmhg` = systolic BP − diastolic BP.
3. **Split** — stratified by risk level, seed 42. 70% is taken for training first,
   and the remaining 30% is divided equally into validation and test.
4. **Model comparison** — Random Forest, XGBoost, SVM, LightGBM and an MLP neural network
   (defined in `ml/experiments/model_registry.py`, `random_state = 42`), trained on the six raw
   features by default (`--features all` uses all eight). Models are tuned and selected on
   validation; the test set is scored once at the end.
5. **Extended LightGBM work** — derived features, SMOTE and class weights (training data only),
   Optuna tuning, 5-fold cross-validation with bootstrap confidence intervals,
   isotonic calibration, threshold analysis and SHAP.
6. **Final model** — LightGBM `v1.0-uci-optuna` on eight features, trained on train + validation
   (383 rows), saved to `ml/results/maternal/cross_validation/final_model.joblib`.
   It is served on the admin **Maternal risk** page through `ml/inference/predict_maternal.py`;
   it is not used in live triage, which still uses the `v0.1-rules` rules.

Main metrics: macro-F1 and high-risk recall (safety), with accuracy and per-class precision and recall.

### 2.3 App prototype track — synthetic encounters

```bash
python ml/datasets/generate_synthetic.py --n 5000 --seed 42
python ml/risk-model/train.py
python ml/risk-model/evaluate.py --split test
```

Once clinicians have labelled referrals, the same scripts can train on pilot data:

```bash
npm run db:export:pilot
python ml/risk-model/train.py --data data/pilot/encounters_labeled.jsonl
python ml/risk-model/evaluate.py --data data/pilot/encounters_labeled.jsonl --split test
```

A model is only promoted when validation and test macro-F1 and high-risk recall are at least as
good as the rules baseline.

### 2.4 Voice assistant retrieval (Q&A and protocols)

```bash
python ml/rag/ingest.py          # TF-IDF + TruncatedSVD (64 dimensions) index
python ml/rag/evaluate_rag.py    # hit@k evaluation
python ml/nlp/evaluate_qa.py     # Q&A retrieval + symptom keyword evaluation
```

### 2.5 Federated learning simulation

```bash
python ml/federated/run_round.py --facilities 3
npm run ml:register-fl-round
```

---

## 3. Recreating the data on a new machine

The maternal CSVs and the synthetic and pilot JSONL files are listed in `.gitignore`.
After cloning, regenerate them:

```bash
python ml/datasets/load_uci_maternal.py
python ml/datasets/preprocess_maternal.py
python ml/datasets/generate_synthetic.py --n 5000 --seed 42
```

The Q&A files, protocol text and experiment results are committed and need no regeneration.
