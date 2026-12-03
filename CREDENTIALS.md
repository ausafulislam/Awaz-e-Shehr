# Awaz-e-Shehr — Credentials & Setup Checklist

Follow these steps in order to obtain and paste every environment variable required for **Awaz-e-Shehr** (`.env.local` locally and **Vercel -> Settings -> Environment Variables** in production).

---

## 1. Gemini API Key (`GEMINI_API_KEY`)

1. Open [Google AI Studio](https://aistudio.google.com/apikey) and sign in with your Google account.
2. Click **Create API key** and select (or create) a Google Cloud project.
3. Copy the key into:
   - `GEMINI_API_KEY=<your-gemini-api-key>`
4. Optional model overrides (already defaulted in `.env.example`):
   - `GEMINI_LIVE_MODEL=gemini-3.8-live`
   - `GEMINI_LIVE_MODEL_FALLBACK=gemini-3.1-flash-live-preview`

---

## 2. Firebase Project, Google Sign-In & Web App Config (`NEXT_PUBLIC_FIREBASE_*`)

1. Open [Firebase Console](https://console.firebase.google.com/) and create (or select) a project. **Remember this exact Google Cloud Project ID — you will enable the Gmail API in this SAME project in Step 5.**
2. **Register a Web App**:
   - Click the Web (`</>`) icon on Project Overview -> give it a nickname (e.g. `awaz-e-shehr-web`) -> **Register app**.
   - Copy the `firebaseConfig` fields into:
     - `NEXT_PUBLIC_FIREBASE_API_KEY=...`
     - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...`
     - `NEXT_PUBLIC_FIREBASE_PROJECT_ID=...`
     - `NEXT_PUBLIC_FIREBASE_APP_ID=...`
     - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...` *(optional)*
     - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...` *(optional)*
3. **Enable Google Sign-In**:
   - Go to **Build -> Authentication -> Get started -> Sign-in method**.
   - Click **Google**, toggle **Enable**, select a **Project support email**, and click **Save**.
4. **Add Authorized Domains**:
   - Go to **Authentication -> Settings -> Authorized domains**.
   - Confirm `localhost` is listed for local testing.
   - Click **Add domain** and add your production domain(s), e.g. `awaz-e-shehr.vercel.app` (and your custom domain if applicable).

---

## 3. Cloud Firestore Database & Rules

1. In Firebase Console, go to **Build -> Firestore Database -> Create database**.
2. Choose **Standard edition**, select a region close to your users (e.g., `asia-south1` Mumbai or `asia-southeast1` Singapore), and start in **Production mode**.
3. Deploy the repo's [`firestore.rules`](./firestore.rules) file:
   - Either paste it directly in **Firestore Database -> Rules -> Publish**, or run `npx firebase-tools deploy --only firestore:rules`.

---

## 4. Firebase Admin Service Account (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`)

1. In Firebase Console, click the gear icon -> **Project settings -> Service accounts**.
2. Under **Firebase Admin SDK**, click **Generate new private key -> Generate key** to download the JSON file. *(Keep this file private and NEVER commit it to git.)*
3. Copy three values from the downloaded JSON:
   - `FIREBASE_PROJECT_ID` <- `"project_id"`
   - `FIREBASE_CLIENT_EMAIL` <- `"client_email"`
   - `FIREBASE_PRIVATE_KEY` <- `"private_key"`
4. **Escaping `FIREBASE_PRIVATE_KEY` for `.env.local` & Vercel**:
   - In `.env.local`, wrap the entire value in double quotes with literal `\n` characters on one line, e.g.:
     ```env
     FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBg...\n-----END PRIVATE KEY-----\n"
     ```
   - In Vercel **Environment Variables**, paste the exact `"-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"` string (either with `\n` escapes or real newlines; `src/lib/server/env.ts` automatically unescapes `\\n`).

---

## 5. Enable Gmail API & Configure OAuth Consent Screen (Same Google Cloud Project)

> **Important**: You MUST use the **exact same Google Cloud project** linked to your Firebase project so Firebase Google OAuth client IDs receive the `gmail.compose` permission.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select your Firebase project from the top project switcher.
2. **Enable Gmail API**:
   - Go to **APIs & Services -> Library**, search for **Gmail API**, and click **Enable**.
3. **Configure OAuth Consent Screen**:
   - Go to **Google Auth platform** (or **APIs & Services -> OAuth consent screen**).
   - Choose **External** user type -> **Create**.
   - Fill in App name (`Awaz-e-Shehr`), User support email, and Developer contact email.
4. **Add Scopes**:
   - Under **Data Access / Scopes**, add:
     - `openid`
     - `email`
     - `profile`
     - `https://www.googleapis.com/auth/gmail.compose`
   - Do **NOT** add `gmail.readonly` or full mail access.
5. **Testing Mode & Test Users**:
   - While Publishing status is **Testing**, go to **Audience -> Test users -> Add users** and add the Gmail addresses you will use to test sending complaints. *(Until verified by Google, unapproved accounts cannot grant `gmail.compose` unless listed under Test users.)*

---

## 6. Approval Signing Secret (`APPROVAL_SECRET`)

1. Generate a cryptographically random 32-byte secret:
   ```bash
   openssl rand -base64 32
   ```
2. Set:
   - `APPROVAL_SECRET=<generated-base64-string>`

---

## 7. App URL & Origin Allowlist (`ALLOWED_ORIGINS`, `NEXT_PUBLIC_APP_URL`)

1. For local development (`.env.local`):
   ```env
   ALLOWED_ORIGINS=http://localhost:3000
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   NEXT_PUBLIC_DEMO_MODE=true
   NEXT_PUBLIC_USE_MOCKS=false
   ```
2. For Vercel production (**Project Settings -> Environment Variables**):
   ```env
   ALLOWED_ORIGINS=https://awaz-e-shehr.vercel.app
   NEXT_PUBLIC_APP_URL=https://awaz-e-shehr.vercel.app
   NEXT_PUBLIC_DEMO_MODE=true
   NEXT_PUBLIC_USE_MOCKS=false
   ```
   *(If you have multiple Vercel preview/custom domains, separate them with commas in `ALLOWED_ORIGINS` without spaces.)*

---

## Complete Checklist Summary

| Variable | Scope | Where to get it |
|---|---|---|
| `GEMINI_API_KEY` | Server | Google AI Studio -> API Keys |
| `GEMINI_LIVE_MODEL` | Server | Default `gemini-3.8-live` |
| `GEMINI_LIVE_MODEL_FALLBACK` | Server | Default `gemini-3.1-flash-live-preview` |
| `FIREBASE_PROJECT_ID` | Server | Firebase Service Account JSON (`project_id`) |
| `FIREBASE_CLIENT_EMAIL` | Server | Firebase Service Account JSON (`client_email`) |
| `FIREBASE_PRIVATE_KEY` | Server | Firebase Service Account JSON (`private_key`) |
| `APPROVAL_SECRET` | Server | `openssl rand -base64 32` |
| `ALLOWED_ORIGINS` | Server | Comma-separated origin URLs (`http://localhost:3000`, `https://...`) |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Browser | Firebase Web App `apiKey` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Browser | Firebase Web App `authDomain` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Browser | Firebase Web App `projectId` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Browser | Firebase Web App `appId` |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Browser | Firebase Web App `storageBucket` (optional) |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Browser | Firebase Web App `messagingSenderId` (optional) |
| `NEXT_PUBLIC_APP_URL` | Browser | Deployed app URL (`http://localhost:3000` or Vercel URL) |
| `NEXT_PUBLIC_DEMO_MODE` | Browser | `true` (shows demo mode banner & demo contacts notice) |
| `NEXT_PUBLIC_USE_MOCKS` | Browser | `false` (set `true` only to force Phase 1 mocks) |
