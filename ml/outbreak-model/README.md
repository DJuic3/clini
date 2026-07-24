# Child disease outbreak early warning

This model watches **sick-child assessments** already entered on child profiles
(`child_sick_assessments` + `childhood_diseases`) and raises a plain-language
warning when cases of the same disease rise quickly at a clinic or ward.

## How it works (v0.1 rules)

For each disease × clinic × ward group:

1. Count cases in the last **7 days** and **3 days**
2. Compare with the usual weekly level from the prior ~4 weeks
3. Assign a level:
   - **Watch** – a bit higher than usual
   - **Alert** – clearly rising
   - **Critical** – urgent (especially measles / diarrhoea / malaria / pneumonia)

The live API is:

```http
GET /outbreaks/summary?from=YYYY-MM-DD&to=YYYY-MM-DD
```

Admin UI: `/outbreaks`

Registered model version: `child_disease_outbreak` / `v0.1-rules` (`model_type=outbreak`)

## Future trained model

Once enough historical labels exist (confirmed outbreaks / district notices),
train a classifier that predicts “elevated incidence in the next 7 days” from
lag features (recent counts, ratio to baseline, seasonality). Keep it separate
from the per-child risk triage model.

Suggested next scripts:

- `export_daily_counts.py` – disease × facility × day matrix from MySQL
- `train.py` – LightGBM / logistic regression on lag features
- register via the existing `model_versions` flow with `model_type=outbreak`
