# Awaz-e-Shehr

**Awaz-e-Shehr** is an independent, voice-first AI electricity complaint assistant for Karachi residents. Speak naturally in Urdu, Roman Urdu, or English (or type instead), review every detail, and explicitly approve before anything leaves via your Gmail or WhatsApp.

> **Disclaimer**: Awaz-e-Shehr is independent and is **not** affiliated with or endorsed by K-Electric. In demo mode, complaints go to configured demo test contacts rather than K-Electric.

---

## Architecture Overview

- **Frontend**: Next.js 16 App Router (`src/`), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Three.js liquid-glass orb (`AwazOrbCanvas`), Zustand.
- **Voice AI**: Browser connects directly to Gemini Live API (`v1alpha`) using single-use, constraint-locked ephemeral tokens minted server-side at `POST /api/live/session` (16 kHz PCM AudioWorklet input, 24 kHz PCM audio playback, real-time `AnalyserNode` levels, interruptions, and server-validated tool calls via `POST /api/tools/[name]`). Text turns fall back to `POST /api/agent/turn`.
- **Auth & Gmail**: Firebase Authentication (Google Sign-In with `profile` and `email`). Incremental `https://www.googleapis.com/auth/gmail.compose` scope is requested only when choosing Email, kept strictly in memory (`X-Gmail-Token` header), and never stored on the server or read from your inbox.
- **Approval Gate & Storage**: `POST /api/approval` issues a single-use HMAC-SHA256 token bound to `uid`, `channelId`, and SHA-256 of the exact report payload (`10 min` expiry, atomic Firestore transaction replay guard). `POST /api/gmail/send` and `POST /api/whatsapp/link` verify and consume the token before sending or returning the server-assembled `wa.me` link.
- **Contact Privacy**: Raw email and WhatsApp contacts stay strictly on the server in `src/lib/server/directory.ts`.
- **Mock Fallback**: When Firebase or Gemini env variables are unset (or `NEXT_PUBLIC_USE_MOCKS=true`), the app builds and runs cleanly against the Phase 1 mock services with a dev-only notice.

---

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy the environment template and fill in your credentials (see [CREDENTIALS.md](./CREDENTIALS.md) for step-by-step instructions):
   ```bash
   cp .env.example .env.local
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000`.
   - Press `Ctrl+Shift+D` (or click **Demo Controls**) to inspect orb states or run scripted scenarios (`Outage Report` / `Sparking Wire Hazard`).

---

## Deploying `firestore.rules`

All Firestore access is routed through verified Next.js API routes (`firebase-admin`). Client direct access is locked down in `firestore.rules` (signed-in users can read only `users/{uid}`; all other client reads and all client writes are denied).

- **Option A — Firebase Console**:
  1. Open Firebase Console -> **Firestore Database** -> **Rules**.
  2. Paste the contents of [`firestore.rules`](./firestore.rules) and click **Publish**.
- **Option B — Firebase CLI**:
  ```bash
  npx firebase-tools login
  npx firebase-tools use <your-firebase-project-id>
  npx firebase-tools deploy --only firestore:rules
  ```
- **Firestore Composite Index**:
  - `GET /api/complaints` queries `complaints` with `where('uid', '==', uid)` + `orderBy('createdAt', 'desc')`. On your first run, Firestore will return an index-creation link in the server log if the composite index (`uid` ASC, `createdAt` DESC on `complaints`) is not yet created—open that link once in Firebase Console to create it.

---

## Deploying to Vercel

1. Push the repository to GitHub and import it in [Vercel](https://vercel.com).
2. In **Project Settings -> Environment Variables**, add every variable from [CREDENTIALS.md](./CREDENTIALS.md) for **Production** (and Preview if desired).
   - Set `ALLOWED_ORIGINS=https://your-domain.vercel.app,https://awaz-e-shehr.vercel.app`
   - Set `NEXT_PUBLIC_APP_URL=https://your-domain.vercel.app`
   - Paste `FIREBASE_PRIVATE_KEY` keeping `\n` line breaks intact (or wrapped in quotes as provided in the Firebase service account JSON; `src/lib/server/env.ts` automatically normalizes `\\n` to `\n`).
3. Add your production Vercel hostname (e.g. `your-domain.vercel.app`) to **Firebase Console -> Authentication -> Settings -> Authorized domains**.
4. Deploy. Verify `npm run build` and `npm run lint` pass cleanly.

---

## Switching CSP from Report-Only to Enforcing

Both `next.config.ts` and `src/proxy.ts` currently send `Content-Security-Policy-Report-Only` so you can verify all Google Sign-In, Firebase Auth, Font, WebGL, AudioWorklet, and Gemini Live WebSocket flows in browser DevTools without accidental breakage.

Once verified in production:
1. Open `next.config.ts` and `src/proxy.ts`.
2. Change the header name `Content-Security-Policy-Report-Only` to `Content-Security-Policy`.
3. Optionally remove `'unsafe-eval'` from `script-src` in production builds if unused by your runtime dependencies, redeploy, and test Google Sign-In + Live Voice end-to-end.

---

## Rate Limiting Note

`src/lib/server/rateLimit.ts` uses an in-memory sliding-window limiter keyed by user UID and client IP. This works reliably on a single server instance or local Node runtime; on multi-instance serverless deployments (e.g., Vercel across multiple warm lambdas), replace the backing store in `src/lib/server/rateLimit.ts` with Redis / Upstash or Firestore counters for globally shared enforcement.
