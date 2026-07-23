# Pilot encounter datasets

De-identified labeled encounters exported from MySQL for training/evaluation.

```bash
npm run db:export:pilot
```

Outputs (gitignored):

- `encounters_labeled.jsonl` — same schema as `data/synthetic/`
- `encounters_labeled.meta.json` — row counts

Labels come from `encounter_outcomes` (clinician risk + disposition recorded on referral review).
