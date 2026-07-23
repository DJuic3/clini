# CliniVoice AI Architecture

## Apps

- `apps/api` — TypeScript Express API, MySQL, JWT auth, RBAC
- `apps/web-admin` — Next.js TSX admin/clinical console
- `apps/mobile` — Expo React Native TSX CHW/patient app

## Shared

- `packages/shared` — roles, permissions, types, rule-based risk model

## Data & ML

- `infra/mysql` — schema + seed (`encounter_outcomes`, `assistant_interactions`)
- `ml/risk-model` — GBDT training + eval vs `v0.1-rules`
- `ml/rag` — TF-IDF/SVD RAG index + retrieval for `/assistant/ask`
- `ml/nlp` — local-language symptom extraction + Q&A eval
- `ml/federated` — federated learning scaffold
- `ml/evals` — offline pilot monitoring snapshots
- `ml/federated` — FedAvg logistic FL across simulated facilities
- Admin `/models` — register latest FL round into `fl_rounds`

## Roles

- `mother`
- `caregiver`
- `employee_staff`
- `nurse_doctor`
- `admin`

Permissions are stored in MySQL and enforced by API middleware.
