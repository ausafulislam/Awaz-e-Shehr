# Awaz-e-Shehr (Phase 1 — UI, Motion & Swappable Mock Services)

**Awaz-e-Shehr** is an independent, voice-first AI complaint assistant for Karachi electricity customers. It is **not** affiliated with or endorsed by K-Electric.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Press `Ctrl+Shift+D` (or click **Demo Controls** in the top banner) to force orb states, scrub audio levels, run scripted Scenario A (Outage) or Scenario B (Hazard), and test edge/error states.

## What Is Mocked in Phase 1

All external integrations run cleanly behind swappable TypeScript interfaces in `src/services/interfaces.ts` and are wired through `src/services/index.ts`. Screens never import mock implementations directly.

| Capability | Phase 1 Mock File | Replaced In Later Phase By |
|---|---|---|
| Voice Agent & Tool Loop | `src/services/mockAgentService.ts` | Gemini Live API + server `/api/tools/*` route handlers |
| Agent Audio Output Level | `SimulatedSpeechSource` in `src/services/audioSources.ts` | Real Gemini Live PCM output analyser |
| Google Sign-In & Gmail OAuth | `src/services/mockAuthService.ts` | Firebase Authentication (Google provider + `gmail.compose` scope) |
| Gmail Draft & Send | `src/services/mockGmailService.ts` | `/api/approval` + `/api/gmail/send` calling Gmail REST API |
| WhatsApp Click-to-Chat | `src/services/mockWhatsappService.ts` | Server-validated `wa.me` link builder |
| Complaint Persistence | `src/services/mockComplaintsService.ts` | `/api/complaints` backed by Cloud Firestore |
| Contact Directory | `src/services/mockDirectoryService.ts` + `src/config/directory.ts` | Production directory values when going live |

## Architecture Highlights

- **Single Contact Directory**: `src/config/directory.ts` holds the only contact values (`ke_email` and `ke_whatsapp`). The UI displays labels; the agent layer only references channel IDs.
- **Code-Level Hazard Scanner**: `src/lib/hazard.ts` scans English, Roman Urdu, and Urdu transcript text deterministically outside the AI model and opens `SafetyAlertOverlay` immediately.
- **WebGL Liquid-Glass Orb**: `src/components/orb/AwazOrbCanvas.tsx` (loaded via `next/dynamic` with `ssr: false` and a CSS/SVG turbulence fallback) reacts smoothly to `MicLevelSource` (`getUserMedia` + `AnalyserNode` `fftSize: 256`) and `SimulatedSpeechSource`.
- **Honest Status Labels**: Only verified status labels (`Draft created`, `Draft saved in your Gmail`, `Email sent from your Gmail`, `WhatsApp opened`, `User says sent`, `Reference number added`) are ever displayed.
