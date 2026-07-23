# CliniVoice AI — Flutter mobile

Mother / caregiver app for PIN login, symptom triage, ward patients (caregivers), and profile.

## Run

Start the API first (`npm run dev:api` from the repo root).

```bash
cd apps/mobile_flutter
flutter pub get

# iOS Simulator / desktop (API on same machine)
flutter run --dart-define=API_BASE_URL=http://localhost:4000

# Android emulator
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000

# Physical device (use your Mac LAN IP)
flutter run --dart-define=API_BASE_URL=http://192.168.x.x:4000
```

From the monorepo root you can also use:

```bash
npm run dev:flutter
```

## Demo accounts

Seeded users typically use PIN `1234`. Examples:

- CHW / staff: `chw@clinivoice.local`
- Mothers and caregivers from `npm run db:seed` / `db:seed:wards`

## Features

- Secure session (token + user) via `flutter_secure_storage`
- Role-aware home (mother vs caregiver copy and actions)
- Maternal / under-5 triage → risk result (same `/encounters` API as Expo)
- Caregiver patient list from ward-scoped `GET /users`
- Profile + sign out
