# Dissertation ML Implementation Log

Implementation summary for the **UCI Maternal Health Risk** dissertation track (Chapter 4 modelling experiments) on the CliniVoice AI project.

**Student context:** BCom Honours Data Science and Informatics — CliniVoice AI  
**Primary dataset:** UCI Maternal Health Risk Data Set (Ahmed & Kashem, 2020; id=863)  
**Methodology alignment:** Chapters 1–3 + MSU GL-IMS-002 guidelines  
**Implementation date:** August 2026

---

## Overview

This work adds a full, reproducible **Data Science experiment pipeline** separate from the existing CliniVoice app prototype (which still uses rule-based triage `v0.1-rules` in production).

| Track | Purpose |
|---|---|
| **Track A — Dissertation (new)** | UCI maternal dataset → EDA → model comparison → ablations → Optuna → CV/calibration/SHAP |
| **Track B — App prototype (existing)** | Synthetic encounters, rules-based API, voice/RAG/mobile UI |

---

## Phases implemented

| Phase | Description | Status |
|---|---|---|
| **1** | UCI dataset load, preprocess, EDA | Done |
| **2** | Model comparison (5 algorithms) | Done |
| **3** | Feature engineering ablation (A/B/C) | Done |
| **4** | Class imbalance ablation (none/SMOTE/weights) | Done |
| **5** | Optuna hyperparameter optimisation | Done |
| **6** | CV, calibration, threshold, SHAP, error analysis | Done |
| **7** | Admin UI model deployment demo | Done |

---

## New files

### Documentation

| File | Description |
|---|---|
| `docs/dissertation-ml-implementation.md` | This file |
| `docs/data-collection-and-processing.md` | Data used, collection/processing, cleaning (Ch. 3–4) |
| `data/maternal/README.md` | Maternal dataset pipeline instructions |

### Schema & shared utilities (`ml/common/`)

| File | Description |
|---|---|
| `ml/common/maternal_schema.py` | UCI feature names, label mapping, clinical ranges, data dictionary |
| `ml/common/maternal_metrics.py` | Extended metrics: ROC-AUC OVR, high-risk recall, specificity, bootstrap helpers |

### Dataset pipeline (`ml/datasets/`)

| File | Description |
|---|---|
| `ml/datasets/load_uci_maternal.py` | Download/load UCI dataset; normalise columns and labels |
| `ml/datasets/preprocess_maternal.py` | Dedup, clinical screening, feature engineering, stratified 70/15/15 split |

### Experiment framework (`ml/experiments/`)

| File | Description |
|---|---|
| `ml/experiments/__init__.py` | Package marker |
| `ml/experiments/config.py` | Paths, seeds, split ratios, UCI URLs |
| `ml/experiments/plotting.py` | EDA plot helpers (histograms, boxplots, correlation) |
| `ml/experiments/maternal_io.py` | Load train/val/test CSV splits |
| `ml/experiments/model_registry.py` | Model factory: LightGBM, XGBoost, RF, SVM, MLP |
| `ml/experiments/final_model.py` | Train final Optuna-tuned model from saved hyperopt results |
| `ml/experiments/eda_maternal.py` | **Phase 1** — EDA figures + summary JSON |
| `ml/experiments/run_model_comparison.py` | **Phase 2** — 5-algorithm comparison |
| `ml/experiments/run_feature_ablation.py` | **Phase 3** — raw vs engineered vs RFE-selected |
| `ml/experiments/run_imbalance_ablation.py` | **Phase 4** — none vs SMOTE vs class weights |
| `ml/experiments/run_hyperopt.py` | **Phase 5** — default vs Optuna LightGBM |
| `ml/experiments/run_cross_validation.py` | **Phase 6** — 5-fold CV + bootstrap CIs; saves final model |
| `ml/experiments/run_calibration.py` | **Phase 6** — calibration curve + Brier score |
| `ml/experiments/run_threshold_analysis.py` | **Phase 6** — high-risk threshold sweep |
| `ml/experiments/run_shap_analysis.py` | **Phase 6** — SHAP global + local explanations |
| `ml/experiments/run_error_analysis.py` | **Phase 6** — false negative / false positive analysis |

### Generated data (gitignored)

| Path | Description |
|---|---|
| `data/maternal/raw/` | Downloaded/normalised UCI CSV |
| `data/maternal/processed/` | Train/val/test splits + preprocessing metadata |

### Generated results (committed for dissertation)

| Path | Description |
|---|---|
| `ml/results/maternal/` | All experiment outputs (JSON, CSV, PNG, joblib) |

---

## Modified files

| File | Changes |
|---|---|
| `ml/requirements.txt` | Added `matplotlib`, `seaborn`, `ucimlrepo`, `xgboost`, `imbalanced-learn`, `optuna`, `shap` |
| `ml/README.md` | Added dissertation pipeline commands (Phases 1–8) |
| `.gitignore` | Ignore `data/maternal/raw/*` and `data/maternal/processed/*` |
| `ml/experiments/model_registry.py` | Added `build_lightgbm()` with `class_weight_mode` (`none` \| `balanced`) |

### Not modified (unchanged production behaviour)

| Area | Notes |
|---|---|
| `apps/api/` | Still uses `v0.1-rules` for live triage |
| `packages/shared/src/risk.ts` | Rule-based risk unchanged |
| `ml/risk-model/train.py` | Synthetic encounter pipeline unchanged |
| Chapters 1–3 PDFs | Text not rewritten yet (code-first priority) |

---

## Environment & infrastructure setup (session)

| Item | Action |
|---|---|
| `.env` | Created from `.env.example` |
| `npm install` | Installed monorepo dependencies |
| `npm run build:shared` | Built shared TypeScript package |
| Docker MySQL | Started `clini_voice_mysql` container |
| `npm run db:migrate` / `db:seed` | Applied schema and demo users |
| Python `.venv` | Created; installed `ml/requirements.txt` |
| `brew install libomp` | Required for LightGBM and XGBoost on macOS Apple Silicon |
| API + admin dev servers | Started on ports 4000 and 3000 |

---

## Feature engineering (Chapter 3 §3.4.6)

Engineered on top of 6 raw vitals:

| Feature | Formula |
|---|---|
| `shock_index` | heart rate / systolic BP |
| `pulse_pressure_mmhg` | systolic BP − diastolic BP |

**Raw features:** age, systolic BP, diastolic BP, blood glucose, body temp, heart rate.

---

## Data preprocessing decisions

| Step | Result |
|---|---|
| Raw UCI records | **1,014** (matches Chapter 3 class counts: 406 / 336 / 272) |
| Exact duplicates removed | **562** |
| Unique records for modelling | **452** |
| Train / val / test split | 316 / 67 / 69 (70 / 15 / 15, stratified, seed=42) |
| Missing values | 0 |
| Out-of-range flags | 1 heart rate value flagged |

> **Dissertation note:** Report both n=1,014 (raw) and n=452 (after deduplication) in Chapter 4.

---

## Experiment results summary

### Phase 2 — Model comparison (6 raw features, test set)

| Model | Macro F1 | High-risk recall | ROC-AUC |
|---|---|---|---|
| LightGBM | 0.590 | 0.706 | 0.763 |
| Random Forest | 0.579 | **0.765** | 0.727 |
| XGBoost | 0.562 | 0.647 | 0.754 |
| SVM | 0.553 | 0.706 | 0.740 |
| MLP | 0.505 | 0.529 | 0.754 |

**Best on validation:** LightGBM

Outputs: `ml/results/maternal/model_comparison/`

---

### Phase 3 — Feature ablation (LightGBM, test set)

| Experiment | Features | Test macro F1 | Test high-risk recall |
|---|---|---|---|
| A — Raw | 6 | 0.590 | 0.706 |
| B — Engineered | 8 | 0.581 | 0.706 |
| C — RFE selected | 8 (all retained) | 0.581 | 0.706 |

**Finding:** Engineered features improve validation macro-F1 and ROC-AUC; RFE kept all 8 features.

Outputs: `ml/results/maternal/feature_ablation/`

---

### Phase 4 — Class imbalance (LightGBM, 8 features, test set)

| Method | Train n | Test macro F1 | Test high-risk recall |
|---|---|---|---|
| None | 316 | 0.580 | 0.706 |
| SMOTE | 492 | **0.624** | **0.765** |
| Class weights | 316 | 0.581 | 0.706 |

**Best on validation:** Class weighting  
**Best test high-risk recall:** SMOTE (0.765)

Outputs: `ml/results/maternal/imbalance_ablation/`

---

### Phase 5 — Optuna hyperparameter tuning (50 trials)

| Variant | Val high-risk recall | Val macro F1 | Test high-risk recall |
|---|---|---|---|
| Default LightGBM | 0.765 | 0.618 | 0.706 |
| **Optuna-tuned** | **0.824** | **0.697** | **0.765** |

**Best Optuna hyperparameters:**

```json
{
  "n_estimators": 191,
  "learning_rate": 0.013,
  "num_leaves": 47,
  "min_child_samples": 20,
  "feature_fraction": 0.649,
  "bagging_fraction": 0.798,
  "bagging_freq": 0,
  "reg_alpha": 4.34,
  "reg_lambda": 0.011
}
```

Outputs: `ml/results/maternal/hyperopt/`

---

### Phase 6 — Final evaluation (Optuna model, train+val fit, test eval)

#### 5-fold cross-validation (train+val)

| Metric | Mean ± Std |
|---|---|
| Accuracy | 0.697 ± 0.037 |
| Macro F1 | 0.638 ± 0.037 |
| High-risk recall | 0.789 ± 0.082 |
| ROC-AUC | 0.803 ± 0.023 |

**Test bootstrap 95% CI (high-risk recall):** 0.545 – 0.945 (n=69 test set)

#### Calibration (binary high-risk)

| Metric | Value |
|---|---|
| Brier score (uncalibrated) | 0.089 |
| Brier score (isotonic) | 0.082 |

#### Threshold optimisation

| Setting | Value |
|---|---|
| Selected threshold | **0.30** |
| Sensitivity | 0.765 |
| Specificity | 0.885 |
| Precision | 0.684 |

#### SHAP — top drivers (high-risk class)

1. Blood glucose  
2. Systolic BP  
3. Body temperature  
4. Age  

#### Error analysis (test set)

| Type | Count |
|---|---|
| True positives (high) | 13 |
| False negatives | 4 |
| False positives | 5 |

**Final model artifact:** `ml/results/maternal/cross_validation/final_model.joblib`

---

## How to run the full pipeline

```bash
cd /path/to/clini
python3 -m venv .venv
source .venv/bin/activate
pip install -r ml/requirements.txt

# macOS only — required for LightGBM + XGBoost
brew install libomp

# Phase 1
python ml/datasets/load_uci_maternal.py
python ml/datasets/preprocess_maternal.py
python ml/experiments/eda_maternal.py

# Phase 2
python ml/experiments/run_model_comparison.py
python ml/experiments/run_model_comparison.py --features all

# Phase 3
python ml/experiments/run_feature_ablation.py

# Phase 4
python ml/experiments/run_imbalance_ablation.py

# Phase 5
python ml/experiments/run_hyperopt.py
python ml/experiments/run_hyperopt.py --trials 100   # optional: more thorough

# Phase 6
python ml/experiments/run_cross_validation.py
python ml/experiments/run_calibration.py
python ml/experiments/run_threshold_analysis.py
python ml/experiments/run_shap_analysis.py
python ml/experiments/run_error_analysis.py
```

> On this Mac, use `python3` or activate `.venv` first — plain `python` may not be on PATH.

---

## Results directory map

```
ml/results/maternal/
├── eda/                          # Phase 1 — class dist, histograms, boxplots, correlation
├── model_comparison/               # Phase 2 — 5 models, raw + all features
├── feature_ablation/               # Phase 3 — A/B/C experiments
├── imbalance_ablation/             # Phase 4 — none / SMOTE / class weights
├── hyperopt/                       # Phase 5 — default vs Optuna + trial log
├── cross_validation/               # Phase 6 — CV + final_model.joblib
├── calibration/                    # Phase 6 — calibration curve
├── threshold/                      # Phase 6 — threshold sweep
├── shap/                           # Phase 6 — SHAP plots + JSON
└── error_analysis/                 # Phase 6 — FN/FP cases
```

Each folder contains `.json` (machine-readable), `.csv` where applicable, and `.png` figures ready for Chapter 4.

---

## Chapter 4 section mapping

| Section | Source script / folder |
|---|---|
| 3.x / 4.0 Data used, collection, cleaning | `docs/data-collection-and-processing.md` |
| 4.x Model selection and validation | `docs/model-selection-and-validation.md` |
| 4.1 Dataset description & EDA | `eda_maternal.py` → `eda/` |
| 4.2 Preprocessing results | `preprocess_maternal.py` → `processed/preprocessing.meta.json` |
| 4.3 Feature engineering | `run_feature_ablation.py` → `feature_ablation/` |
| 4.4 Model comparison | `run_model_comparison.py` → `model_comparison/` |
| 4.5 Class imbalance | `run_imbalance_ablation.py` → `imbalance_ablation/` |
| 4.6 Hyperparameter optimisation | `run_hyperopt.py` → `hyperopt/` |
| 4.7 Final model performance | `hyperopt/` + `cross_validation/cv_results.json` |
| 4.8 Cross-validation & bootstrap CIs | `run_cross_validation.py` → `cross_validation/` |
| 4.9 Calibration | `run_calibration.py` → `calibration/` |
| 4.10 Threshold optimisation | `run_threshold_analysis.py` → `threshold/` |
| 4.11 SHAP explainability | `run_shap_analysis.py` → `shap/` |
| 4.12 Error analysis | `run_error_analysis.py` → `error_analysis/` |
| 4.13 Computational efficiency | `model_comparison/*.csv` (inference_ms, model_size_kb) |
| 4.14 Prototype deployment | CliniVoice app — rules live; ML demo at `/maternal-risk` (Phase 7 done) |
| 4.15 Brief: outbreak / FL / voice | Existing scaffolds — brief mention only |

---

## Dependencies added (`ml/requirements.txt`)

```
matplotlib>=3.8.0
seaborn>=0.13.0
ucimlrepo>=0.0.7
xgboost>=2.0.0
imbalanced-learn>=0.12.0
optuna>=3.6.0
shap>=0.45.0
```

Existing: `lightgbm`, `scikit-learn`, `pandas`, `numpy`, `joblib`

---

## Known limitations (for dissertation discussion)

1. **Small test set (n=69)** after deduplication → wide bootstrap confidence intervals.
2. **Validation set used for Optuna** → report test metrics as single final estimate; acknowledge in limitations.
3. **Public Bangladeshi UCI dataset** — not local Zimbabwean clinical data (future work per Ch.3).
4. **Production API unchanged** — `v0.1-rules` still serves live triage; ML model is offline/research only.
5. **Child health** — not a separate trained model; covered via app rules + RAG (per agreed scope).
6. **Outbreak prediction & federated learning** — brief mentions only; not expanded in this implementation.

---

## What is still pending

- [x] Phase 7: Admin demo at `/maternal-risk` + API `POST /maternal-risk/predict`
- [x] Register in DB: `npm run ml:register-maternal-model -- --activate`
- [x] Verified E2E: API returns high-risk prediction + SHAP for demo vitals
- [ ] Draft Chapter 4 prose from result files
- [ ] Update Chapters 1–3 aim/objectives/RQs to match Data Science framing
- [ ] Flutter arm64 SDK setup (mobile app — separate from dissertation ML track)
- [ ] Optional: run Optuna with `--trials 100` for stronger hyperparameter search

---

## Quick reference — demo app (unchanged)

```bash
npm run db:up          # MySQL via Docker
npm run dev:api        # http://localhost:4000
npm run dev:admin      # http://localhost:3000
```

Demo login: `admin@clinivoice.local` / `Password123!` (PIN: `1234`)

**Maternal ML demo:** http://localhost:3000/maternal-risk (sidebar: Administration → Maternal ML demo)
