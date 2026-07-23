# CliniVoice AI — Flutter mobile

Mother / caregiver app for PIN login, symptom triage, ward patients (caregivers), and profile.

## Run

By default the app talks to the production server API:

`http://64.23.132.106:82/backend`

(nginx port **82** → Next.js `/backend` proxy → API `:4000`)

```bash
cd apps/mobile_flutter
flutter pub get
flutter run
# or from this folder:
npm start
```

### Local API overrides

```bash
# USB phone + adb reverse
npm run start:local

# Android emulator
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000

# Mac LAN IP
npm run start:lan
```

## Demo accounts

Seeded users typically use PIN `1234`. Examples:

- Mother: `mother@clinivoice.local`
- Caregiver: `caregiver@clinivoice.local`

## Features

- Secure session (token + user) via `flutter_secure_storage`
- Role-aware home (mother vs caregiver copy and actions)
- Maternal / under-5 triage → risk result
- Care chat, sickness, campaigns, and clinic (facility / ward) details
