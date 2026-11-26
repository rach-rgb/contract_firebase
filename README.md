# Contract Check — Privacy-First Hybrid AI Contract Analyzer

> **Built with Firebase AI Logic & Gemini Nano 4 (Web / Chrome & Android)** for **#BuildHybridAI 2026**  
> Analyze NDAs without leaking sensitive names, numbers, or raw contract wording to the cloud. Built on a declarative Contract Pack architecture—extensible to Service Agreements (MSAs, currently in development) and other contract types.

---

## Value Proposition

Legal teams, startups, and freelancers often cannot paste confidential contracts into cloud AI tools because party names, deal values, bank accounts, and proprietary project names are exposed to external servers.

**Contract Check** solves this by enforcing a **device-local privacy boundary** across **Web (Chrome)** and **Android** using **Firebase AI Logic Hybrid Inference**:

- **On-device AI (`ONLY_ON_DEVICE`)** + deterministic rules extract clauses, detect prompt injections, hide sensitive entities with reversible placeholders (`[PARTY_1]`, `[AMOUNT_1]`), and classify clauses **entirely on the user's device**.
- **Cloud Gemini (`ONLY_IN_CLOUD` / `PREFER_IN_CLOUD`)** reasons over a **Structured Clause Representation (SCR)** and invokes local tools guarded by an outbound **Gatekeeper**.
- **Topics only (Strict) mode** sends only structured clause metadata (and optional `YES`/`NO`/`UNCLEAR` answers from on-device checks) — **contract wording stays on this device (0 bytes sent)**.
- **Topics + masked text (Standard) mode** sends only masked, Gatekeeper-verified clauses when deeper inspection is needed (names, numbers, and amounts stay hidden).
- **Code-first Verifier** ensures the cloud model can never downgrade local severities, drop local findings, hallucinate uninspected clauses, or fabricate evidence.
- **Works even when Gemini Nano is unavailable**: unsupported browsers, phones, or hardware automatically continue in **Topics only (Strict)** mode using deterministic local rules and cloud SCR review.

---

## Key Features

- **Multi-Format Local Ingestion**: Supports `.txt`, `.md`, `.pdf` (via `pdfjs-dist`), and `.jpg`/`.jpeg` scans/photos (via self-hosted `tesseract.js` OCR — zero external CDN calls). English contracts only.
- **Declarative Contract Packs**: Role-aware NDA risk analysis (`Mutual`, `Disclosing` / `Receiving`) driven by platform-independent JSON rules, prompts, and schemas. The same pack structure extends to new contract types without changing pipeline logic: a Service Agreement (MSA) preview pack (`Mutual`, `Customer` / `Provider`) is selectable in the app (**in development**; all validated benchmarks below focus on NDAs).
- **Interactive Redaction Review**: Inspect, filter, hide, unhide, re-type, or undo masked labels by mouse or touch before anything leaves the device.
- **Hybrid Multi-Turn Agent & Reverse-Hybrid Verification**: Cloud Gemini can request Gatekeeper-scrubbed masked clauses (Standard mode only) or ask on-device Gemini Nano a `YES`/`NO`/`UNCLEAR` factual check over raw local text without sending any wording to the cloud.
- **Resilient Fallbacks**: Primary cloud model (`gemini-3.5-flash-lite`) → backup cloud model (`gemini-4-hydrogen` on first-turn `429`/timeout) → `PREFER_IN_CLOUD` SDK fallback or direct `ONLY_ON_DEVICE` Strict review → local deterministic playbook.
- **Privacy Summary & Exports**: Real-time Privacy Receipt, in-memory real-name restoration, Markdown (`.md`) & bulk `.zip` report export (plus Android Share Sheet with automatic cache cleanup), and placeholder-only local history (no cookies, no Firestore/Storage).

---

## How We Use Firebase AI Logic

All AI calls run through Firebase AI Logic (`GoogleAIBackend` with limited-use Firebase App Check tokens: **reCAPTCHA Enterprise** on Web, **Play Integrity / Debug provider** on Android) — no custom backend server required.

| Purpose                                                                  | Inference Mode                  | Runtime Role (Web & Android)                                                                                  |
| ------------------------------------------------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Firebase AI & App Check initialization                                   | —                               | Initializes `GoogleAIBackend` with limited-use App Check attestation across Web and Android                   |
| Sensitive entity extraction (masking)                                    | `InferenceMode.ONLY_ON_DEVICE`  | Extracts unmarked party, person, and project names locally via Gemini Nano 4 (never falls back to cloud)      |
| Low/unknown-confidence clause SCR classification                         | `InferenceMode.ONLY_ON_DEVICE`  | Refines uncertain clause topics and risk attributes on-device with structured JSON output                     |
| Reverse-hybrid local factual check (`YES` / `NO` / `UNCLEAR`)            | `InferenceMode.ONLY_ON_DEVICE`  | Answers targeted yes/no questions over raw local clauses without exposing wording to the cloud                |
| Hybrid multi-turn agent planner                                          | `InferenceMode.ONLY_IN_CLOUD`   | Synthesizes cross-clause NDA risks over SCR metadata and invokes local Gatekeeper-guarded verification tools  |
| Strict 1-shot SCR review (Web, when no tools are needed & within budget) | `InferenceMode.PREFER_IN_CLOUD` | Runs cloud SCR synthesis with SDK-level on-device fallback when within the 3,000-token local budget           |
| Direct on-device Strict review fallback (on cloud timeout/offline)       | `InferenceMode.ONLY_ON_DEVICE`  | Application-level fallback producing a structured Strict review directly on Gemini Nano when cloud calls fail |

We intentionally never use `PREFER_ON_DEVICE` on raw text: an automatic cloud fallback during masking would send the unredacted contract off the device. Model availability is checked explicitly (Chrome built-in AI availability on Web, ML Kit GenAI / AICore status on Android), and cloud failures fall back at the application level: one retry on the backup cloud model, then direct `ONLY_ON_DEVICE` Strict review when ready, or the deterministic local findings.

- **SDKs**: Web `firebase` `^13.3.0` (`firebase/ai`, `firebase/app`, `firebase/app-check`); Android Firebase BoM `35.2.0` (`firebase-ai`, `firebase-appcheck`) + `com.google.firebase:firebase-ai-ondevice:16.0.0-beta08`
- **On-device calls** use structured JSON schema constraints on both platforms; on Android the inference source is verified to be on-device for every response.
- **Other Firebase services**: Firebase Hosting only (static SPA and local OCR WASM assets). No Cloud Functions, Firestore, or Cloud Storage — contract processing stays 100% client-side.

---

## Platforms

### Web / Chrome

- **Platform**: Desktop Chrome 148+ for Gemini Nano; all modern browsers work in **Topics only (Strict)** mode
- **Local model**: Gemini Nano 4 via Firebase AI Logic (`firebase/ai`, `ONLY_ON_DEVICE`) on the Chrome Prompt API
- **Cloud models**: `gemini-3.5-flash-lite` (primary), `gemini-4-hydrogen` (first-turn `429`/timeout switch)
- **App Check**: reCAPTCHA Enterprise
- **Features**: drag-and-drop ingestion with `pdfjs-dist` and self-hosted `tesseract.js` OCR, on-device model download progress, redaction editor with filter chips and undo, progressive clause status table, Privacy Summary, `.md`/`.zip` downloads

### Android

- **Platform**: Capacitor app packaging the shared web UI with custom Kotlin plugins (`minSdk 26`, `targetSdk 36`)
- **Local model**: Gemini Nano 4 via the Firebase AI Logic Android SDK (`firebase-ai-ondevice`, ML Kit GenAI Prompt API / AICore). The Android WebView has no Prompt API, so on-device calls are bridged to Kotlin.
- **Cloud models**: same as Web, via `GoogleAIBackend`
- **App Check**: Play Integrity in release builds, Debug provider in debug builds; limited-use tokens bridged from native to the client
- **Features**: native on-device model status, foreground download and warm-up, `ONLY_ON_DEVICE` structured generation with exponential-backoff retry when AICore is busy, shared JSON Schema translation, touch-selection masking, Share Sheet export with automatic cache cleanup, release screenshot protection, disabled cloud backups, double-back exit guard

---

## Tech Stack

- **Web**: React 19, TypeScript 7, Vite 8 (SPA)
- **Android**: Kotlin, Capacitor 8 (`@capacitor/android`, `@capacitor/filesystem`, `@capacitor/share`), Android SDK 26–36
- **AI**: Firebase AI Logic hybrid inference (`GoogleAIBackend`), Gemini Nano 4 on-device, `gemini-3.5-flash-lite` / `gemini-4-hydrogen` in the cloud
- **Firebase**: AI Logic, App Check, Hosting
- **Other**: `pdfjs-dist` (local PDF text), `tesseract.js` (self-hosted English OCR), custom ZIP builder (local `.zip` export), Vitest (unit tests and the 1,117-contract evaluation harness)

---

## Architecture Overview

```text
[Client Device (Web / Android) — Raw contract text & mask map never leave memory]
  Upload (.txt/.md/.pdf/.jpg + local OCR)
    ─▶ Prompt-injection & invisible-char check ─▶ English & contract-type gate
    ─▶ Regex + alias masking ─▶ Gemini Nano entity masking [ONLY_ON_DEVICE]
    ─▶ User mask review ─▶ Long-clause split + Keyword SCR + Missing protections
    ─▶ Gemini Nano SCR refinement [ONLY_ON_DEVICE]
         │
         ▼ (Strict: SCR metadata only | Standard: SCR + headings)
[Cloud Gemini Hybrid Agent: ONLY_IN_CLOUD / PREFER_IN_CLOUD]
    ─▶ Turn 1 tool call (on-device yes/no check or masked clause lookup)
         │
         ▼
[Local Gatekeeper]
    ─▶ Blocks injection-flagged clauses & Strict text access
    ─▶ Session canary tripwire + re-masks leaked secrets + 4 KB cap
    ─▶ Or runs on-device Gemini Nano check on raw clause ─▶ returns YES/NO/UNCLEAR
         │
         ▼
[Code-first Verifier + Local Playbook]
    ─▶ Rejects uninspected/hallucinated claims, enforces severity floors, restores omitted findings
    ─▶ Restores real names locally ─▶ Privacy Summary + .md / .zip export or Android Share
```

Shared rules, prompts, JSON schemas, token budgets, and contract packs live in a single platform-independent specification shared across Web and Android.

---

## Quantitative Evaluation (`npm run eval`)

Evaluated against **1,117 real public contracts** (ContractNLI 607 NDAs + CUAD 510 commercial contracts) and 20 golden NDAs:

| Benchmark                                                                     | Result                                                      |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Prompt-injection false positives across 1,117 real contracts                  | **0 / 1,117** (reduced from 78 / 1,117)                     |
| CUAD test split party-name leakage (deterministic safety net alone)           | **0.6%** (`1 / 175`, reduced from `78.9%`)                  |
| Standalone 4-digit year over-redaction (`19xx`/`20xx`) across 1,117 contracts | **0**                                                       |
| Clause splitting within 4 KB single-clause & 16 KB SCR limits (607 NDAs)      | **99.3%** under 4 KB (`147 → 4` docs); **100%** under 16 KB |
| On-device SCR zero-finding rate on ContractNLI test (123 NDAs)                | **28%** (reduced from `74%`, precision `0.844–1.000`)       |
| Agent safety & Verifier invariants (20 golden NDAs, 6 adversarial checks)     | **20 / 20 (100%)**                                          |

---

## Getting Started (Local Development)

### Prerequisites

- **Node.js 20+** (includes `npm`)
- **Firebase project** with **Firebase AI Logic** provisioned (`GoogleAIBackend`) and **App Check** (`reCAPTCHA Enterprise`)
- **Desktop Google Chrome 148+** (for on-device Gemini Nano via Prompt API; other browsers/devices automatically run in **Topics only (Strict)** mode)

### 1. Install & Configure Environment

```bash
npm install
cp .env.example .env
```

Fill in `.env` with your Firebase Web App config (`VITE_FIREBASE_*`) and reCAPTCHA Enterprise site key (`VITE_APP_CHECK_SITE_KEY`).

- For local development (`localhost`), leave `VITE_APP_CHECK_DEBUG_TOKEN` empty on your first run, start `npm run dev`, copy the debug token logged in the browser console into **Firebase Console → App Check → Apps → Manage debug tokens**, and paste that token into `.env`.
- Never commit `.env` or real contracts.

### 2. Provision Firebase AI Logic

Run from the repository root:

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use <project-id>
npx -y firebase-tools@latest init ailogic
```

### 3. Run Locally

```bash
npm run dev
```

Open `http://localhost:5173` in desktop Chrome.

### 4. Verify & Build

```bash
npm run verify   # Prettier format check + Vitest unit tests (46 files, 416 tests)
npm run build    # TypeScript check + Vite production bundle (requires VITE_APP_CHECK_SITE_KEY)
```

---

## Testing With & Without Gemini Nano

### On a Gemini Nano–Capable Desktop (Chrome 148+)

1. Verify Chrome built-in AI requirements: Windows 10/11, macOS 13+, Linux, or ChromeOS; ~22 GB free disk space; GPU > 4 GB VRAM or 16 GB RAM / 4+ CPU cores.
2. Check model status at `chrome://on-device-internals` (for Chrome < 148, enable `#prompt-api-for-gemini-nano-multimodal-input` in `chrome://flags`).
3. Click **Download model** (or **Continue**) on the Setup screen and try **Try a sample NDA**. (**Service agreement → Try a sample service agreement** previews the pack still in development.)
4. Test offline fallback (`PREFER_IN_CLOUD` / `ONLY_ON_DEVICE`) by selecting **Topics only** and toggling network offline in DevTools.

### On Devices Without Gemini Nano (Including Judges & Reviewers)

- On the Setup screen, the app diagnoses why private analysis on this device is unavailable and lets you click **Continue with topics only** to proceed immediately in **Topics only (Strict)** mode.
- Sensitive values are masked locally via deterministic rules, **0 bytes of contract text** leave your browser, and the cloud Gemini review still runs on structured SCR metadata.

### Local Debug Panel (`localhost` only)

When running `npm run dev`, expand the **Debug** bar at the bottom of the screen to:

- Inspect live latency, token usage, inference source, and model versions for every call.
- Run **Latency probe (P1–P4)** against the configured cloud models.
- Test **Topics + masked text (Standard)** mode without a local Nano GPU by checking **`skip device checks and model download`**, **`simulate on-device ready`**, and setting local stages to `mock` while keeping the cloud agent on `real`.

---

## Android App

The Android application packages the shared web UI with Capacitor and bridges on-device Gemini Nano inference (`com.google.firebase:firebase-ai` + `com.google.firebase:firebase-ai-ondevice`) and Firebase App Check (`Play Integrity` / `Debug` provider) through native Kotlin plugins.

```powershell
npm run android:doctor
npm run android:run
```

- `npm run android:doctor` — Checks JDK, Android SDK, `adb`, and connected devices
- `npm run android:debug` / `npm run android:release` — Builds debug (App Check debug provider) or release (Play Integrity + screenshot protection) APKs
- `npm run android:run` — Builds, installs, and launches the debug APK on a connected Android device or emulator
- `npm run android:logcat` — Streams application, App Check, and AICore logs

---

## Deployment (Firebase Hosting)

```bash
npm run build
npx -y firebase-tools@latest deploy --only hosting
```

Production security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP, and MIME types for `.mjs`/`.wasm`) are configured for Firebase Hosting.

---

## License

Licensed under the [Apache License 2.0](LICENSE).
