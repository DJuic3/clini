# CliniVoice AI

Voice-first maternal and under-5 child health triage for Senga, Gweru, Zimbabwe.

## Stack

| Layer | Tech |
|---|---|
| Mobile UI | Flutter (mothers/caregivers) + Expo React Native |
| Admin UI | Next.js (TSX) |
| API | Node.js + Express (TypeScript) |
| Database | MySQL 8 |
| Shared types / risk rules | `@clini_voice_ai/shared` |
| ML / RAG / FL scaffolds | Python |

## Roles & rights

- `mother` — own triage and history
- `caregiver` — linked patient triage
- `employee_staff` — CHW field triage
- `nurse_doctor` — referral review and clinical override
- `admin` — users, roles, protocols, pilot metrics

Permissions use `resource:action` codes and are enforced in the API.

## Run everything with Docker (Windows, macOS, Linux)

Only Docker Desktop is needed — no Node, Python or MySQL install.

```bash
docker compose up -d --build
docker compose exec api node apps/api/dist/scripts/seed.js            # demo users (first time)
docker compose exec api node apps/api/dist/scripts/seed-patients.js   # optional demo patients
```

Admin: http://localhost:3000 · API: http://localhost:4000. Migrations run automatically
each time the API container starts. Stop with `docker compose down` (data is kept).

## Quick start

### 1. Install dependencies

```bash
cd clini_voice_ai
npm install
npm run build:shared
```

### 2. Start MySQL

**Option A — Docker**

```bash
npm run db:up
```

Docker loads schema + role/permission seeds automatically.

**Option B — Local MySQL (Homebrew)**

Create the app user/database as root, then migrate and seed:

```bash
mysql -uroot -p < infra/mysql/bootstrap.sql
npm run db:migrate
npm run db:seed
```

Or in one step (prompts/uses root access):

```bash
MYSQL_ROOT_PASSWORD=your_root_password ./scripts/setup-mysql.sh
```

### 3. Seed demo users

```bash
npm run db:seed
```

Demo accounts (password `Password123!`, PIN `1234`):

| Role | Email |
|---|---|
| Admin | `admin@clinivoice.local` |
| Mother | `mother@clinivoice.local` |
| Caregiver | `caregiver@clinivoice.local` |
| Staff / CHW | `chw@clinivoice.local` |
| Nurse / Doctor | `nurse@clinivoice.local` |

To add richer patient demo data for local testing:

```bash
npm run db:seed:patients
```

This creates maternal and under-5 child triage scenarios, caregiver links, encounters,
referrals, and pilot metrics. Seeded patient accounts also use password
`Password123!` and PIN `1234`.

To build the RAG vector index used by `/assistant/ask`:

```bash
python ml/rag/ingest.py
python ml/rag/evaluate_rag.py
```

To run the offline risk-model data science loop (synthetic data → LightGBM → eval vs rules):

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r ml/requirements.txt
python ml/datasets/generate_synthetic.py --n 5000
python ml/risk-model/train.py
python ml/risk-model/evaluate.py --split test
```

See `ml/README.md`. Production triage still uses rule-based `v0.1-rules`.

The source Q&A training records live in `data/qa/simple_health_qa.jsonl`, and
the retrieval-friendly FAQ lives in `data/protocols/simple_health_faq.md`.
The admin web app also includes `/voice-test` for browser mic input and spoken
AI replies using this local Q&A data.

### 4. Run apps

```bash
# API — http://localhost:4000
npm run dev:api

# Admin web — http://localhost:3000
npm run dev:admin

# Mobile (Expo)
npm run dev:mobile

# Mobile (Flutter — mothers / caregivers)
npm run dev:flutter
```

See `apps/mobile_flutter/README.md` for Android emulator / device API URL notes.
## Project layout

```text
clini_voice_ai/
├── apps/
│   ├── api/           # Auth, RBAC, encounters, referrals
│   ├── web-admin/     # Admin / clinical console
│   ├── mobile/        # Expo mobile app
│   └── mobile_flutter/# Flutter app (mothers / caregivers)
├── packages/shared/   # Roles, permissions, risk model
├── ml/                # Risk model, RAG, NLP, federated learning
├── data/protocols/    # Clinical protocol sources
├── data/maternal/     # UCI maternal risk dataset (dissertation)
├── data/synthetic/    # Generated encounter labels
├── data/qa/           # Q&A knowledge for assistant / voice
├── infra/mysql/       # Schema and seeds
└── docs/              # Architecture + data/ML dissertation notes

See `docs/data-collection-and-processing.md` for datasets used, collection,
cleaning, and preprocessing.
```

## API overview

- `POST /auth/login`
- `POST /auth/register` (mother/caregiver only)
- `GET /auth/me`
- `GET|POST /encounters`
- `GET|POST /referrals`
- `PATCH /referrals/:id/review`
- `GET|POST /users` (admin)
- `GET /roles` (admin)
- `GET /protocols`
- `POST /assistant/ask`
- `GET /dashboard/summary`

## Objectives covered in this scaffold

1. Lightweight risk prediction (rule-based starter; LightGBM training path in `ml/risk-model`)
2. RAG protocol knowledge base (`protocol_documents` + `ml/rag`)
3. Voice-ready triage UI with large symptom controls (`apps/mobile`)
4. Federated learning scaffold (`ml/federated`)
5. Pilot metrics tables and admin dashboard hooks
