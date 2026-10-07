# Data Used, Collection, Cleaning, and Processing

Dissertation-oriented summary of the datasets and pipelines used in **CliniVoice AI** (BCom Honours Data Science and Informatics). Aligns with Chapters 3–4 methodology and the reproducible scripts under `ml/datasets/` and `data/`.

---

## 1. Which data we used

The project uses **four data categories**. Only the UCI maternal dataset is the **primary modelling track** for Chapter 4 risk prediction. The others support the app prototype (rules, RAG/Q&A, pilot eval).

### 1.1 Primary modelling dataset — UCI Maternal Health Risk

| Attribute | Detail |
|---|---|
| **Name** | Maternal Health Risk Data Set |
| **Source** | UCI Machine Learning Repository (id = **863**) |
| **Citation** | Ahmed & Kashem (2020) |
| **URL** | `https://archive.ics.uci.edu/static/public/863/data.csv` |
| **Geography / setting** | Public records from hospitals and clinics in **Bangladesh** (not local Zimbabwean clinical data) |
| **Raw size** | **1,014** records |
| **After deduplication** | **452** unique records used for modelling |
| **Target** | Expert-assigned maternal risk: `low` / `medium` / `high` |
| **Raw predictors (6)** | Age, systolic BP, diastolic BP, blood glucose, body temperature, heart rate |
| **Role in project** | Dissertation Track A — EDA, model comparison, ablations, Optuna, CV, calibration, SHAP |

**Raw feature dictionary (normalised names used in code):**

| Column | Unit | Description |
|---|---|---|
| `age_years` | years | Patient age |
| `systolic_bp_mmhg` | mmHg | Systolic blood pressure |
| `diastolic_bp_mmhg` | mmHg | Diastolic blood pressure |
| `blood_glucose_mmol_l` | mmol/L | Blood glucose |
| `body_temp_f` | °F | Body temperature |
| `heart_rate_bpm` | bpm | Heart rate |
| `risk_level` | category | Expert-assigned risk (`low` / `medium` / `high`) |

**Class distribution after cleaning (n = 452):**

| Class | Count | Proportion |
|---|---|---|
| Low | 234 | 51.8% |
| Medium | 106 | 23.5% |
| High | 112 | 24.8% |

> Report both **n = 1,014** (raw UCI) and **n = 452** (post-deduplication) in Chapter 4.

### 1.2 Synthetic encounter data (app risk-model loop)

| Attribute | Detail |
|---|---|
| **Generator** | `ml/datasets/generate_synthetic.py` |
| **Typical size** | 5,000 labelled encounters (`--n 5000 --seed 42`) |
| **Outputs** | `data/synthetic/encounters_labeled.jsonl` (+ `.meta.json`) |
| **Content** | Maternal and under-5 symptom/feature rows with heuristic ground-truth risk labels |
| **Role** | Prove the LightGBM train/eval loop vs rule-based `v0.1-rules`; **not** for clinical decisions |

### 1.3 Pilot encounter data (de-identified exports)

| Attribute | Detail |
|---|---|
| **Source** | MySQL exports via `npm run db:export:pilot` |
| **Outputs** | `data/pilot/encounters_labeled.jsonl` (+ `.meta.json`) |
| **Labels** | Clinician risk + disposition from `encounter_outcomes` (referral review) |
| **Role** | Offline pilot monitoring / evaluation when local pilot data exist |
| **Ethics** | Do not commit patient-identifiable clinical data without ethical approval |

### 1.4 Protocol and Q&A knowledge sources (RAG / voice assistant)

Used for retrieval-augmented answers and local Q&A — **not** for the UCI risk classifier.

| Path | Purpose |
|---|---|
| `data/protocols/*.md` | Clinical protocol text (maternal danger signs, IMNCI under-5, FAQ, medicine age bands, etc.) |
| `data/qa/*.jsonl` | Structured Q&A training/eval records for `/assistant/ask` and voice test |

Protocol files include: maternal danger signs, IMNCI child danger signs, under-5 skin temperature guidance, medicine mother/child age bands, simple health FAQ, and curated under-5 web health questions.

---

## 2. Data collection and processing

### 2.1 UCI maternal data — how it was obtained and prepared

**Collection (secondary use of a public dataset):**

1. Records were originally collected in Bangladeshi hospitals/clinics and published as a public UCI dataset (Ahmed & Kashem, 2020).
2. This project **downloads** the dataset (no new primary clinical collection for Chapter 4 modelling).
3. Load order implemented in `ml/datasets/load_uci_maternal.py`:
   - Prefer a **local cached CSV** under `data/maternal/raw/` if present
   - Else fetch via **`ucimlrepo`** (`id=863`)
   - Else download the **UCI static CSV URL**

**Initial processing (normalisation):**

| Step | What happens |
|---|---|
| Column rename | UCI headers (`Age`, `SystolicBP`, …) → snake_case clinical names (`age_years`, `systolic_bp_mmhg`, …) |
| Label normalisation | `low risk` / `mid risk` / `high risk` → `low` / `medium` / `high` |
| Schema validation | Confirm six predictors + risk label; count missing values, duplicates, class counts |
| Persist | Write `data/maternal/raw/maternal_health_normalised.csv` + `.meta.json` |

**Commands:**

```bash
python ml/datasets/load_uci_maternal.py
python ml/datasets/preprocess_maternal.py
python ml/experiments/eda_maternal.py
```

### 2.2 Synthetic data — generation process

1. Sample maternal / under-5 encounter profiles (well / mild / cluster / danger).
2. Assign symptom flags and vitals-like features according to profile weights.
3. Label with a **richer heuristic** than production `v0.1-rules` so the model can learn multi-symptom patterns; optional label noise simulates clinician disagreement.
4. Write JSONL + metadata (split counts, rule/heuristic disagreement stats).

```bash
python ml/datasets/generate_synthetic.py --n 5000 --seed 42
```

### 2.3 Pilot data — collection process

1. Encounters are created in the CliniVoice app (mobile / CHW / clinical review).
2. Clinicians record risk and disposition on referral review → stored in MySQL `encounter_outcomes`.
3. De-identified export produces the same JSONL schema as synthetic data for offline eval.

```bash
npm run db:export:pilot
```

### 2.4 Protocol / Q&A processing

1. Curate markdown protocols under `data/protocols/`.
2. Curate or author JSONL Q&A under `data/qa/`.
3. Ingest into the RAG index:

```bash
python ml/rag/ingest.py
python ml/rag/evaluate_rag.py
```

---

## 3. Data cleaning and processing

This section focuses on the **UCI maternal pipeline** implemented in `ml/datasets/preprocess_maternal.py` (Chapter 3 preprocessing decisions).

### 3.1 Cleaning steps

| Step | Action | Result |
|---|---|---|
| **1. Deduplication** | Drop exact duplicates on the six raw features + risk label | **562** duplicates removed → **452** unique rows |
| **2. Missing values** | Inspect all predictors | **0** missing values (no imputation required) |
| **3. Clinical range screening** | Flag values outside permissible ranges (see below); **log, do not auto-drop** unless clearly implausible | **1** heart-rate value flagged (min observed 7 bpm in EDA) |
| **4. Label integrity** | Reject unmapped risk strings | Raises error if any unknown label |

**Permissible clinical ranges used for screening:**

| Feature | Allowed range |
|---|---|
| Age (years) | 10 – 70 |
| Systolic BP (mmHg) | 70 – 200 |
| Diastolic BP (mmHg) | 40 – 130 |
| Blood glucose (mmol/L) | 3.0 – 25.0 |
| Body temperature (°F) | 95.0 – 105.0 |
| Heart rate (bpm) | 40 – 150 |

### 3.2 Feature engineering (processing after cleaning)

Engineered on top of the six raw vitals (Chapter 3 §3.4.6):

| Feature | Formula | Clinical rationale |
|---|---|---|
| `shock_index` | heart rate ÷ systolic BP | Circulatory stress marker |
| `pulse_pressure_mmhg` | systolic BP − diastolic BP | Vascular / haemodynamic signal |

Modelling feature sets used in experiments:

- **Raw (6):** age, SBP, DBP, glucose, temperature, heart rate  
- **Engineered (8):** raw + shock index + pulse pressure  

### 3.3 Train / validation / test split

| Setting | Value |
|---|---|
| Method | Stratified by `risk_level` |
| Ratios | **70% / 15% / 15%** train / val / test |
| Random seed | **42** |
| Counts (n = 452) | Train **316** · Val **67** · Test **69** |

Outputs written to `data/maternal/processed/`:

| File | Description |
|---|---|
| `maternal_full.csv` | Full cleaned table + engineered features + `split` column |
| `maternal_train.csv` / `maternal_val.csv` / `maternal_test.csv` | Split files |
| `preprocessing.meta.json` | Cleaning log: start/end n, duplicates removed, out-of-range flags, split/class counts |

### 3.4 Downstream processing (modelling only — not row deletion)

After the cleaned splits exist, training-time processing includes:

| Technique | Where used | Purpose |
|---|---|---|
| **SMOTE** | Imbalance ablation | Oversample minority classes in **train** only |
| **Class weights** | Imbalance ablation / LightGBM | Penalise majority-class errors |
| **Optuna tuning** | Hyperparameter search on validation | Improve high-risk recall / macro-F1 |
| **Isotonic calibration** | Calibration experiment | Improve probability reliability for high-risk |

These steps do **not** change the cleaned CSV row set; they operate inside experiment scripts under `ml/experiments/`.

### 3.5 Cleaning summary table (for Chapter 4)

| Metric | Value |
|---|---|
| Raw UCI records | 1,014 |
| Exact duplicates removed | 562 |
| Unique records for modelling | 452 |
| Missing values | 0 |
| Out-of-range flags | 1 (heart rate) |
| Train / val / test | 316 / 67 / 69 |
| Features after engineering | 8 |

---

## 4. Reproducibility map

| Concern | Script / path |
|---|---|
| Download + normalise UCI | `ml/datasets/load_uci_maternal.py` |
| Clean, engineer, split | `ml/datasets/preprocess_maternal.py` |
| Schema / ranges / dictionary | `ml/common/maternal_schema.py` |
| Seeds & paths | `ml/experiments/config.py` |
| EDA after cleaning | `ml/experiments/eda_maternal.py` → `ml/results/maternal/eda/` |
| Dataset instructions | `data/maternal/README.md` |
| Full experiment log | `docs/dissertation-ml-implementation.md` |
| Model selection and validation | `docs/model-selection-and-validation.md` |

---

## 5. Limitations (disclose in dissertation)

1. **Secondary public data** — UCI Bangladeshi cohort; not primary Zimbabwean (Senga/Gweru) clinical collection.
2. **Heavy duplication** — more than half of raw rows are exact duplicates; effective sample is 452.
3. **Small test set (n = 69)** — wide uncertainty on test metrics.
4. **Synthetic / pilot tracks** — support the prototype and future local eval; they are **not** substitutes for the UCI Chapter 4 results unless explicitly scoped.
5. **No PHI in git** — raw/processed maternal CSVs and pilot exports are gitignored; regenerate via the scripts above.
