# SoundBeacon

Mobile app for deaf and hard-of-hearing people. The phone listens, an AI model recognizes important
sounds (siren, fire alarm, glass breaking, baby crying, door knock, doorbell) and the app shows a
clear visual alert with vibration.

Samsung Innovation Campus AI course capstone, team "Hertz and Minds".
Expo SDK 58, expo-router, TypeScript.

## Features

- Home: tap the ear to start/stop listening. The circle reacts to the mic level and turns the
  sound's color when something is recognized.
- Full-screen alerts with a vibration pattern per sound. Urgent alerts flash and repeat until
  tapped. Optional tone and spoken name for hard-of-hearing users.
- History with a daily summary. Tap a sound to say if it was right (feedback for the AI team).
- Emergency contact: on urgent alerts, one tap opens a ready text (optionally with a map link).
- Per-sound settings: on/off, Urgent / Important / Quiet, and "Feel it" to learn the vibration.
- English, Arabic (RTL), French, German, Spanish. Light/dark mode, large text, Reduce Motion.

## Run it

```bash
npm install
cp .env.example .env   # fill in the values
npx expo start
```

Scan the QR code with Expo Go (phone and computer on the same Wi-Fi, otherwise use `--tunnel`).

On a real iPhone, Expo Go needs you to be logged in: create an account on expo.dev, run
`npx expo login`, and sign in with the same account in Expo Go.

## Mock vs real backend

| `EXPO_PUBLIC_USE_MOCK` | |
|---|---|
| `true` | No backend. Mic works but nothing is recognized; alerts only come from Settings > Developer options (tap the version 5 times) > Simulate. |
| `false` | Every clip is sent to `EXPO_PUBLIC_API_URL`. |

Restart with `npx expo start -c` after changing `.env`.

To test the real path without the real server there is a fake backend:

```bash
node scripts/dev-backend.mjs     # port 8787
# .env: EXPO_PUBLIC_USE_MOCK=false
#       EXPO_PUBLIC_API_URL=http://<your computer's IP>:8787
```

Options: `SOUND_RATE=0.25`, `FAIL_RATE=0.3`, `SLOW_MS=5000`.

## Run with the real backend

The backend (FastAPI + YAMNet) is in the team repo, in `backend/`. Set it up with its README
(Python packages, the YAMNet model and `backend/.env` with the Supabase keys, which Nagham has),
then start it from the `backend` folder:

```bash
python -m uvicorn app.main:app      # http://127.0.0.1:8000
```

The phone can't reach `127.0.0.1`, so open a Cloudflare tunnel in a second terminal:

```bash
brew install cloudflared                        # Mac (once)
winget install --id Cloudflare.cloudflared      # Windows (once)
cloudflared tunnel --url http://127.0.0.1:8000
```

It prints a link like `https://some-words.trycloudflare.com`. The link is new every time.
Before opening the app, wait until `<link>/ready` opens in the browser (up to a minute). If the
phone tries the link too early, it can keep failing for a few minutes.

Then in the app's `.env`:

```bash
EXPO_PUBLIC_USE_MOCK=false
EXPO_PUBLIC_API_URL=https://some-words.trycloudflare.com
EXPO_PUBLIC_SUPABASE_URL=...         # same Supabase project as the backend
EXPO_PUBLIC_SUPABASE_ANON_KEY=...    # its public (anon) key, never the secret key
```

and start it with `npx expo start -c`. Sign in with an account in that Supabase project.

## API (for the backend team)

Every request has `Authorization: Bearer <Supabase access token>`.

- `POST /predict`: multipart field `audio`, WAV 16 kHz mono 16-bit, about 3.1 s (one per clip while
  listening). Returns `{ "prediction_id", "label", "confidence", "model_version" }`.
- `GET /api/v1/auth/me?limit=100&offset=0`: the user's saved predictions, newest first, in `history`
  (`id`, `created_at`, `label`, `confidence`, ...) with `has_more` for the next page. History reads
  up to 5 pages.
- `POST /api/v1/predictions/{id}/feedback`: `{ "is_correct": true, "correct_label": null }`, or `false`
  with the right label (or `null` for "I don't know"). Until the backend has this endpoint, answers are
  kept on the phone and sent later. History shows `is_correct` and `correct_label` once `/me` returns them.

`label` must be one of `siren`, `fire_alarm`, `glass_breaking`, `baby_crying`, `door_knock`,
`doorbell`, `background` (no alert). The app waits 9 s for `/predict` and 10 s for the others.

## Demo

- `npx expo start --no-dev --minify` (faster, no dev warnings)
- Turn off auto updates for Expo Go on the demo phones.

## Checks

```bash
npm run typecheck
npm run lint
npm test
```

## Structure

```
app/          screens (expo-router)
components/   UI components, icons, ripples
config/       theme, fonts, sound classes
hooks/        auth, i18n, settings, listening, detections
i18n/         translations
services/     API (real + mock), auth, alert rules, audio, notifications, vibration
tests/        unit tests
scripts/      fake backend, tone and icon generators
assets/       logo, icons, splash, sounds
```
