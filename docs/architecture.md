# CliniVoice AI Architecture

## Apps

- `apps/api` — TypeScript Express API, MySQL, JWT auth, RBAC
- `apps/web-admin` — Next.js TSX admin/clinical console
- `apps/mobile` — Expo React Native TSX CHW/patient app

## Shared

- `packages/shared` — roles, permissions, types, rule-based risk model

## Data & ML

- `infra/mysql` — schema + seed
- `ml/risk-model` — LightGBM training path
- `ml/rag` — protocol ingestion
- `ml/nlp` — local-language symptom extraction
- `ml/federated` — federated learning scaffold

## Roles

- `mother`
- `caregiver`
- `employee_staff`
- `nurse_doctor`
- `admin`

Permissions are stored in MySQL and enforced by API middleware.
