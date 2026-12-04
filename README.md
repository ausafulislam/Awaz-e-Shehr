# Awaz-e-Shehr

> **Your voice. Your city. Your solution.**

![Next.js](https://img.shields.io/badge/Next.js-16.5.0-000000?style=flat-square&logo=nextdotjs)
![React](https://img.shields.io/badge/React-19.3.1-149ECA?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3.3-06B6D4?style=flat-square&logo=tailwindcss)
![Firebase](https://img.shields.io/badge/Firebase-13.4.0-FFCA28?style=flat-square&logo=firebase)
![Gemini Live](https://img.shields.io/badge/Gemini_Live_API-v1alpha-4285F4?style=flat-square&logo=googlegemini)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=flat-square)

**Awaz-e-Shehr** is a voice-first AI electricity complaint assistant built for Karachi residents. Speak naturally in Pakistani Urdu, Roman Urdu, or English (or type instead) while an interactive Three.js liquid-glass orb guides a single-question-at-a-time intake, reads back your summary, asks for explicit confirmation, and sends your structured English complaint through your own Gmail or WhatsApp.

> **Independent Assistant Disclaimer:** Awaz-e-Shehr is an independent project and is **not affiliated with, endorsed by, or connected to K-Electric**. It cannot submit tickets directly into utility internal systems or confirm restoration times. When `NEXT_PUBLIC_DEMO_MODE=true`, messages are routed only to server-configured demo test contacts.

---

## 1. Problem & Solution

Reporting an electricity outage, low voltage fluctuation, or meter/billing fault during a blackout in Karachi often means navigating confusing forms or repeating details across phone calls and messages.

**Awaz-e-Shehr** turns that into a calm, structured voice conversation:
1. **Speak in your own words** — Urdu, Roman Urdu, or English via live 16 kHz PCM audio or keyboard fallback.
2. **One question at a time** — collects only missing facts (`category`, `area`, `startedAt`, `impact`, and optional `consumerNumber`).
3. **English report + explicit voice confirmation** — translates/normalizes details into a clean English report signed with your account name, reads back the summary, confirms your channel choice, and waits for an explicit **yes** before sending.
4. **Honest records & safety first** — tracks only verified actions (`Email sent from your Gmail`, `WhatsApp opened`, etc.) and immediately blocks sending when an electrical hazard is mentioned.

---

## 2. Key Features

- **Gemini Live Bidirectional Voice (`v1alpha`)**: Browser connects directly via WebSocket using single-use, constraint-locked ephemeral tokens minted server-side (`POST /api/live/session`), with 16 kHz `AudioWorklet` capture, 24 kHz PCM playback, interruption handling, and a 5-minute session cap.
- **Interactive Three.js Liquid-Glass Orb**: Reactive WebGL shader orb + live `AnalyserNode` frequency waveform responding across `idle`, `connecting`, `listening`, `thinking`, `speaking`, `muted`, `error`, and `hazard` states.
- **Pakistani Urdu & Script Normalization**: Automatically keeps English in Latin, Pakistani Urdu in Arabic/Nastaliq script (`Noto Nastaliq Urdu` / RTL), and Roman Urdu in Latin—never displaying Devanagari in transcripts (`POST /api/text/normalize`).
- **Complete In-Conversation Voice Submission**: Summary readback, channel selection (`Email`, `WhatsApp`, or `Both`), confirmation gate (`request_send_confirmation` -> explicit yes -> `submit_complaint`), inline Gmail reconnect, and WhatsApp popup-block recovery right on `/voice`.
- **Deterministic Electrical Safety Guard**: Code-level hazard scanning (23 patterns across English, Roman Urdu, and Urdu script) overrides AI turns, clears pending confirmation, triggers the Safety Alert overlay (`Call 118`), and blocks all sends.
- **One-Time Consent & Single Sign-In**: Stores privacy consent per user in Firestore + local cache and requests `gmail.compose` during Google Sign-In so users aren't prompted repeatedly unless their Gmail token expires.
- **Installable Offline-Aware PWA**: Web App Manifest (`src/app/manifest.ts`), Service Worker (`public/sw.js`), offline fallback (`public/offline.html`), and automatic preservation of confirmed drafts when offline.

---

## 3. Live Links & Screenshots

- **Production App**: https://awaz-e-shehr.vercel.app *(configure your Firebase & Vercel environment variables before public use)*
- **Source Repository**: https://github.com/ausafulislam/Awaz-e-Shehr
- **Credits / Proof Screenshot**: `docs/credits-proof.png` *(placeholder — add your deployment or credit screenshot to `docs/credits-proof.png` before publishing)*

---

## 4. Architecture Overview

```mermaid
flowchart LR
    U[Karachi Resident Browser\nNext.js 16 + React 19 + Zustand] -->|Mic 16kHz PCM + WS v1alpha\nEphemeral Token| GL[Gemini Live API\nv1alpha WebSocket]
    U -->|Three.js Orb + AudioWorklet| UI[Voice / Complaints / Review UI]
    U -->|Bearer Firebase ID Token\n+ Same-Origin Check| API[Next.js API Routes\n/api/*]
    API -->|Fetch Identity Lookup| FA[Firebase Identity Toolkit\nREST Auth Verification]
    API -->|Admin SDK| FS[(Cloud Firestore\ncomplaints, consents,\napprovals, auditEvents)]
    API -->|X-Gmail-Token\ngmail.compose| GM[Gmail REST API\nsend / drafts.create]
    API -->|@google/genai| GEM[Gemini Text & Ephemeral\nToken Minting]
```

---

## 5. How the Voice Flow Works

```mermaid
sequenceDiagram
    actor User
    participant Browser as Browser (/voice + Zustand)
    participant Live as Gemini Live WS (v1alpha)
    participant API as Next.js Server (/api/*)
    participant Ext as Gmail / WhatsApp / Firestore

    User->>Browser: Sign in with Google (once) + Accept Privacy Consent (once)
    Browser->>API: POST /api/live/session (Bearer ID token)
    API-->>Browser: Single-use locked ephemeral token + model
    Browser->>Live: Connect WS + stream 16 kHz PCM AudioWorklet
    User->>Live: Speaks issue in Urdu, Roman Urdu, or English
    Live->>Browser: Tool calls (classify_complaint, update_complaint_fields)
    Browser->>API: POST /api/tools/[name] (hazard scan + field updates)
    Live->>User: Reads back short summary & asks final send permission
    Live->>Browser: Tool call request_send_confirmation(channelIds)
    Note over Browser: Confirmation card opens; early "yes" is ignored
    User->>Live: Explicit confirmation ("Haan bhej do" / "Yes send it")
    Browser->>Browser: processConfirmationUtterance() -> confirmed = true
    Live->>Browser: Tool call submit_complaint(channelIds)
    Browser->>API: POST /api/tools/compose_report -> English report
    Browser->>API: POST /api/approval -> HMAC-SHA256 single-use token
    Browser->>API: POST /api/gmail/send or /api/whatsapp/link
    API->>Ext: Verify & consume approval token + send/create record
    Browser-->>User: Truthful status chips + voice closing message
```

---

## 6. Safety & Security Model

| Control | Implementation | Location |
|---|---|---|
| **Serverless Auth Verification** | Verifies Firebase ID tokens via `fetch` to Firebase Identity Toolkit REST API (`accounts:lookup`) with 5s timeout (no `firebase-admin/auth` ESM issues on Vercel). | `src/lib/server/auth.ts` |
| **Single-Use Approval Tokens** | HMAC-SHA256 tokens bound to `uid`, `channelId`, and SHA-256 of exact `subject + body`, 10-minute expiry, consumed atomically in a Firestore transaction. | `src/lib/server/approval.ts` |
| **Confirmation Lock & Idempotency** | Voice submissions require `request_send_confirmation` + completed readback + explicit affirmative utterance (`isNegative` always wins) + `uid:draftHash` in-flight lock. | `src/lib/confirmation.ts`, `src/lib/voiceSubmit.ts`, `src/store/useAwazStore.ts` |
| **Deterministic Hazard Scanner** | 23 regex patterns (English, Roman Urdu, Urdu script) run outside the AI on every input, field update, and composed report; active hazard clears confirmation and blocks sending. | `src/lib/hazard.ts` |
| **Server-Only Directory** | Raw email addresses and WhatsApp numbers never enter the client bundle or AI prompts; models reference only `ke_email` and `ke_whatsapp`. | `src/lib/server/directory.ts`, `src/config/directory.ts` |
| **Locked Firestore Rules** | Signed-in users can read only `users/{uid}`; all client writes and all reads/writes to `complaints`, `consents`, `approvals`, and `auditEvents` are denied (`firebase-admin` only). | `firestore.rules` |
| **Origin, Validation & Headers** | Enforces `ALLOWED_ORIGINS`, strict Zod `.strict()` payload schemas, per-user & per-IP rate limiting, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Permissions-Policy`, and `Content-Security-Policy-Report-Only`. | `src/lib/server/origin.ts`, `src/lib/server/validate.ts`, `src/lib/server/rateLimit.ts`, `src/lib/securityHeaders.ts`, `src/proxy.ts` |

---

## 7. Honest Status Labels

Awaz-e-Shehr only displays outcomes directly proven by server or browser verification:

| Status Label | Meaning |
|---|---|
| `Draft created` | Structured complaint record saved in Firestore (or mock store). |
| `Draft saved in your Gmail` | Gmail `drafts.create` API succeeded using the user's OAuth token. |
| `Email sent from your Gmail` | Gmail `messages.send` API succeeded after consuming a valid approval token. |
| `WhatsApp opened` | Recorded **only** after `window.open` opens the server-generated `wa.me` link (or after tapping **Open WhatsApp** when popups are blocked). |
| `User says sent` | Self-reported by the user after opening WhatsApp (`PATCH /api/complaints/[id]`). |
| `Reference number added` | User saved an external reference number on their complaint record. |

---

## 8. Supported Categories & Channels

**Categories**
- `power_outage` — Power outage
- `voltage_problem` — Voltage problem
- `transformer_feeder` — Transformer / Feeder problem
- `broken_wire` — Broken or hanging wire *(always checks/flags hazard precautions)*
- `meter_complaint` — Meter complaint
- `billing_complaint` — Billing complaint
- `connection_inquiry` — Connection inquiry

**Reporting Channels**
- `ke_email` — Sent directly from the signed-in user's Gmail (`gmail.compose` scope, passed via `X-Gmail-Token` header and never persisted).
- `ke_whatsapp` — Server-assembled `https://wa.me/...` click-to-chat URL safely truncated at 1,800 characters (`formatSafeWhatsAppText`).

---

## 9. Tech Stack

| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router, Turbopack) | `16.5.0` |
| UI Library | React / React DOM | `19.3.1` |
| Language | TypeScript | `^5` |
| Styling | Tailwind CSS (`@tailwindcss/turbopack`) | `4.3.3` |
| State Management | Zustand | `^5.1.0` |
| 3D & Motion | Three.js, Framer Motion, Lucide React | `^0.187.0`, `^14.14.0`, `^1.87.0` |
| AI SDK | `@google/genai` (Live API + Text) | `^3.7.0` |
| Auth & Database | Firebase Client SDK + Firebase Admin SDK | `^13.4.0`, `^14.5.1` |
| Validation | Zod | `^4.6.7` |
| Runtime | Node.js | `22.x` |

---

## 10. Repository Structure

```text
.
├── public/
│   ├── icons/                # PWA icons (192x192, 512x512, maskable, apple-touch-icon, svg)
│   ├── offline.html          # Offline fallback page served by sw.js
│   ├── pcm-processor.js      # 16 kHz PCM AudioWorklet processor
│   └── sw.js                 # Service worker for app shell & offline navigation
├── src/
│   ├── app/
│   │   ├── api/              # Protected Next.js Route Handlers (13 endpoints)
│   │   ├── complaints/       # Saved complaints history & reference drawer
│   │   ├── diagnostics/      # Configuration & environment presence diagnostics
│   │   ├── help/             # Transparency, limits & delete-all-data controls
│   │   ├── result/           # Standalone action summary page (for manual /review flow)
│   │   ├── review/           # Manual review & approval screen
│   │   ├── settings/         # Language (EN/UR), reduce motion, Gmail & account settings
│   │   ├── signin/           # Minimal Google Sign-In page
│   │   ├── voice/            # Primary voice-first AI workspace + inline confirmation/results
│   │   ├── layout.tsx        # Fonts, metadata, AppShell, Auth & PWA providers
│   │   ├── manifest.ts       # Web App Manifest
│   │   └── page.tsx          # Landing screen
│   ├── components/
│   │   ├── complaint/        # ComplaintDetailsPanel
│   │   ├── layout/           # AppShell, AuthSessionBootstrap, SafetyAlertOverlay, DemoControls
│   │   ├── orb/              # Three.js AwazOrbCanvas & AwazOrb
│   │   ├── pwa/              # PwaManager & install banner
│   │   ├── ui/               # ModalShell & ToastHost
│   │   └── voice/            # ConsentModal, MicPermissionModal, TranscriptStream, VoiceWaveform
│   ├── config/               # Browser-safe channel metadata (directory.ts)
│   ├── hooks/                # Responsive & helper hooks
│   ├── i18n/                 # English (LTR) & Urdu (RTL) dictionaries
│   ├── lib/
│   │   ├── agent/            # System instruction & Gemini tool declarations
│   │   ├── live/             # GeminiLiveVoiceSession & active session ref
│   │   ├── server/           # Auth, approval HMAC, Firestore admin, rate limit, origin, env
│   │   ├── confirmation.ts   # Affirmative/negative matching & channel parsing
│   │   ├── consent.ts        # One-time privacy consent helpers
│   │   ├── gmailSession.ts   # Short-lived per-UID Gmail token session storage
│   │   ├── hazard.ts         # Deterministic electrical hazard scanner & WhatsApp limiter
│   │   ├── script.ts         # Script detection & Devanagari prevention
│   │   └── voiceSubmit.ts    # Confirmation-gated submission & Gmail reconnect recovery
│   ├── services/             # Real & mock service implementations + scenarioRunner
│   ├── store/                # Zustand global store (useAwazStore.ts)
│   ├── types/                # Shared TypeScript interfaces
│   └── proxy.ts              # Next.js proxy attaching security headers & no-store API cache
├── .env.example              # Environment variable template
├── firestore.rules           # Locked Firestore security rules
├── next.config.ts            # Turbopack, Cache Components & security/SW headers
└── package.json
```

---

## 11. Prerequisites

- **Node.js `22.x`** and `npm`
- **Firebase Project** with **Authentication** (Google provider enabled) and **Cloud Firestore**
- **Firebase Service Account** credentials (`project_id`, `client_email`, `private_key`)
- **Gemini API Key** from Google AI Studio (`GEMINI_API_KEY`)
- **Google Cloud OAuth Consent Screen** configured in the same GCP/Firebase project with `https://www.googleapis.com/auth/gmail.compose` added (and test users added while the app is in Testing status)

---

## 12. Environment Variables

Copy `.env.example` to `.env.local` for local development. **Never commit `.env.local` or secrets.**

| Variable | Scope | Required | Description |
|---|---|---|---|
| `GEMINI_API_KEY` | Server | Yes (live) | Gemini API key for ephemeral tokens, agent turns, and text normalization |
| `GEMINI_LIVE_MODEL` | Server | No | Primary Live API model (default: `gemini-3.8-live`) |
| `GEMINI_LIVE_MODEL_FALLBACK` | Server | No | Fallback Live model on 404 (default: `gemini-3.1-flash-live-preview`) |
| `GEMINI_TEXT_MODEL` | Server | No | Text normalization & English translation model (default: `gemini-3.5-flash-lite`) |
| `FIREBASE_PROJECT_ID` | Server | Yes (live) | Firebase project ID for `firebase-admin` |
| `FIREBASE_CLIENT_EMAIL` | Server | Yes (live) | Service account client email |
| `FIREBASE_PRIVATE_KEY` | Server | Yes (live) | Service account private key (quotes / `\n` normalized automatically) |
| `APPROVAL_SECRET` | Server | Yes (prod) | 32+ byte random base64 secret (`openssl rand -base64 32`) for HMAC approval tokens |
| `ALLOWED_ORIGINS` | Server | Prod | Comma-separated allowed origins for mutating API calls |
| `DEMO_COMPLAINT_EMAIL` | Server | No | Optional server override for demo email destination |
| `DEMO_COMPLAINT_WHATSAPP` | Server | No | Optional server override for demo WhatsApp number (digits) |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Public | Yes (live) | Firebase Web API key (referenced statically in client bundle) |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Public | Yes (live) | Firebase Auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Public | Yes (live) | Firebase Web project ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Public | Yes (live) | Firebase Web app ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Public | No | Firebase storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Public | No | Firebase messaging sender ID |
| `NEXT_PUBLIC_APP_URL` | Public | Yes | Canonical app URL (`http://localhost:3000` locally) |
| `NEXT_PUBLIC_DEMO_MODE` | Public | No | Shows demo mode notice (`true` / `false`) |
| `NEXT_PUBLIC_USE_MOCKS` | Public | No | Must be `true` to use Phase 1 mock services instead of Firebase/Gemini |

---

## 13. Local Development Setup

```bash
git clone https://github.com/ausafulislam/Awaz-e-Shehr.git
cd Awaz-e-Shehr
npm install
cp .env.example .env.local
```

1. Fill in `.env.local` (for UI-only exploration without credentials, set `NEXT_PUBLIC_USE_MOCKS=true`).
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Open **http://localhost:3000**.
4. Verify build and code quality checks:
   ```bash
   npm run build
   npm run lint
   npx tsc --noEmit
   ```

---

## 14. Deploying `firestore.rules` & Composite Index

Deploy the locked security rules before going live:

```bash
npx firebase-tools login
npx firebase-tools use <your-firebase-project-id>
npx firebase-tools deploy --only firestore:rules
```

**Required Composite Index:** `GET /api/complaints` queries `complaints` filtered by `uid == <uid>` and ordered by `createdAt DESC`. Create a composite index on collection `complaints` (`uid` Ascending, `createdAt` Descending) in Firebase Console -> Firestore Database -> Indexes (or follow the index-creation link returned on the first `GET /api/complaints` call).

---

## 15. Deploying to Vercel

1. Import the repository in **Vercel** and configure all environment variables from Section 12 under **Project Settings -> Environment Variables**.
2. Set `ALLOWED_ORIGINS` and `NEXT_PUBLIC_APP_URL` to your exact production domain(s) (e.g., `https://awaz-e-shehr.vercel.app`).
3. Keep `\n` escapes intact in `FIREBASE_PRIVATE_KEY` (`src/lib/server/env.ts` / `firebaseAdmin.ts` normalizes escaped newlines).
4. In **Firebase Console -> Authentication -> Settings -> Authorized domains**, add your Vercel domain(s).
5. In **Google Cloud Console -> APIs & Services -> OAuth consent screen**, ensure `gmail.compose` is listed and any test accounts are added if the OAuth app is not published.

---

## 16. PWA & Offline Behavior

- **Manifest**: Configured in `src/app/manifest.ts` (`standalone`, `#050505` background/theme, portrait orientation, icons in `public/icons/`).
- **Service Worker (`public/sw.js`)**: Registered by `src/components/pwa/PwaManager.tsx`, caches core shell assets, skips `/api/*` caching, and serves `public/offline.html` for failed offline document navigations.
- **Offline Safeguard**: If connectivity drops before or during sending on `/voice`, Awaz-e-Shehr never fakes a sent status—your confirmed draft stays ready on screen with a **Retry send** action once online.

---

## 17. API Routes Reference

| Endpoint | Methods | Purpose |
|---|---|---|
| `/api/live/session` | `POST` | Mints single-use, constraint-locked Gemini Live ephemeral token (5/hr limit) |
| `/api/agent/turn` | `POST` | Text-mode fallback turn handler using `@google/genai` + tool parsing |
| `/api/tools/[name]` | `POST` | Validates tool calls (`classify_complaint`, `update_complaint_fields`, `lookup_channel`, `compose_report`, `request_send_confirmation`, `submit_complaint`, `report_hazard`) |
| `/api/text/normalize` | `POST` | Normalizes/transliterates transcript text into Urdu script or Roman Urdu (blocks Devanagari) |
| `/api/approval` | `POST` | Issues single-use HMAC-SHA256 approval token bound to `uid`, `channelId`, and report hash |
| `/api/gmail/send` | `POST` | Consumes approval token (`mode: send`) or creates draft (`mode: draft`) via Gmail API using `X-Gmail-Token` |
| `/api/whatsapp/link` | `POST` | Consumes approval token and builds server-directory `wa.me` URL (supports `deferStatus`) |
| `/api/complaints` | `GET`, `POST` | Lists user complaints (`uid` + `createdAt desc`) or creates complaint draft |
| `/api/complaints/[id]` | `GET`, `PATCH`, `DELETE` | Reads, updates (`markWhatsappOpened`, `markUserSent`, `userReference`), or deletes owned complaint |
| `/api/consents` | `GET`, `POST` | Reads or persists one-time voice privacy consent and transcript opt-in |
| `/api/directory` | `GET` | Returns browser-safe channel metadata (no raw emails or phone numbers) |
| `/api/me` | `DELETE` | Deletes all Firestore data for the signed-in user |
| `/api/diagnostics` | `GET` | Non-secret environment presence and system readiness diagnostics |

---

## 18. Production Hardening Notes

- **Enforcing CSP**: `next.config.ts` and `src/proxy.ts` currently emit `Content-Security-Policy-Report-Only`. After verifying all Google Auth popups, AudioWorklet, Three.js, and Gemini Live WebSocket connections in production DevTools, rename `Content-Security-Policy-Report-Only` to `Content-Security-Policy` in `src/lib/securityHeaders.ts`.
- **Distributed Rate Limiting**: `src/lib/server/rateLimit.ts` uses an in-memory sliding-window store per instance. For strict cross-lambda enforcement at scale on Vercel, back `rateLimit.ts` with Upstash Redis or Firestore counters.

---

## 19. Credits & License

- Built by **Ausaf-ul-Islam** ([GitHub](https://github.com/ausafulislam/Awaz-e-Shehr)).
- **License**: *License: to be added* (no `LICENSE` file is currently included in the repository).
