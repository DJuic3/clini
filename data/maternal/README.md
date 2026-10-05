# UCI Maternal Health Risk dataset (dissertation primary track)

Primary modelling dataset for Chapter 4 (Ahmed & Kashem, 2020; UCI id=863).

For a full write-up of **which data we used**, **data collection and processing**, and **data cleaning and processing**, see [`docs/data-collection-and-processing.md`](../../docs/data-collection-and-processing.md).

## Pipeline

```bash
source .venv/bin/activate
pip install -r ml/requirements.txt

# 1. Download / normalise raw data
python ml/datasets/load_uci_maternal.py

# 2. Clean, engineer features, stratified split (70/15/15)
python ml/datasets/preprocess_maternal.py

# 3. EDA figures for Chapter 4 §4.1
python ml/experiments/eda_maternal.py
```

## Outputs

| Path | Description |
|---|---|
| `raw/maternal_health_normalised.csv` | Normalised column names + labels |
| `processed/maternal_full.csv` | Full dataset with splits + engineered features |
| `processed/maternal_{train,val,test}.csv` | Split files |
| `processed/preprocessing.meta.json` | Cleaning log and split counts |
| `../ml/results/maternal/eda/` | EDA figures + `eda_summary.json` |

Raw UCI CSV is cached under `raw/` on first download.

Do not commit patient-identifiable local clinical data without ethical approval.
