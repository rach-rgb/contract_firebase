# Contract Check — Privacy-First Hybrid AI Contract Analyzer

> **Built with Firebase AI Logic & Gemini Nano 4 (Web / Chrome)** for **#BuildHybridAI 2026**  
> Analyze NDAs without leaking sensitive names, numbers, or raw contract wording to the cloud. Extensible to Service Agreements (MSAs), which are still in development.

---

## Value Proposition

Legal teams, startups, and freelancers often cannot paste confidential contracts into cloud AI tools because party names, deal values, bank accounts, and proprietary project names are exposed to external servers.

**Contract Check** solves this by enforcing a **browser-local privacy boundary** using **Firebase AI Logic Hybrid Inference**:

- **On-device AI (`ONLY_ON_DEVICE`)** + deterministic rules extract clauses, detect prompt injections, hide sensitive entities with reversible placeholders (`[PARTY_1]`, `[AMOUNT_1]`), and classify clauses **entirely inside the browser**.
- **Cloud Gemini (`ONLY_IN_CLOUD` / `PREFER_IN_CLOUD`)** reasons over a **Structured Clause Representation (SCR)** and calls browser-local tools guarded by a **Gatekeeper** (`get_clause` and `ask_device`).
- **Topics only (Strict) mode** sends only structured clause metadata (and optional `YES`/`NO`/`UNCLEAR` answers from on-device checks) — **contract wording stays on this device (0 bytes sent)**.
- **Topics + masked text (Standard) mode** sends only masked, Gatekeeper-verified clauses when deeper inspection is needed (names, numbers, and amounts stay hidden).
- **Code-first Verifier** ensures the cloud model can never downgrade local severities, drop local findings, hallucinate uninspected clauses, or fabricate evidence.
- **Works even when Gemini Nano is unavailable**: unsupported browsers/hardware automatically continue in **Topics only (Strict)** mode using deterministic local rules and cloud SCR review.

---

## Key Features

- **Multi-Format Local Ingestion**: Supports `.txt`, `.md`, `.pdf` (via `pdfjs-dist`), and `.jpg`/`.jpeg` scans/photos (via self-hosted `tesseract.js` OCR in `public/ocr/` — zero CDN calls). English contracts only.
- **Contract Packs**: Role-aware NDA risk analysis (`Mutual`, `Disclosing` / `Receiving`) driven by platform-independent JSON packs in `shared/packs/`. The same structure can extend to other contract types: a Service Agreement (MSA) pack (`Mutual`, `Customer` / `Provider`) is **in development** and its accuracy has not been validated yet.
- **Interactive Redaction Review**: Inspect, filter, hide, unhide, re-type, or undo masked labels before anything leaves the device.
- **Hybrid Multi-Turn Agent & Reverse-Hybrid Tool (`ask_device`)**: Cloud Gemini calls `get_clause` (masked text, Standard mode only) or `ask_device` (asks on-device Gemini Nano a `YES`/`NO`/`UNCLEAR` factual check over raw local text without sending any wording to the cloud).
- **Resilient Fallbacks**: Primary cloud model (`gemini-3.5-flash-lite`) → backup cloud model (`gemini-4-hydrogen` on 1st-call 429/timeout) → `PREFER_IN_CLOUD` SDK fallback or direct `ONLY_ON_DEVICE` Strict review → local deterministic playbook.
- **Privacy Summary & Exports**: Real-time Privacy Receipt, local-only real-name restoration, Markdown (`.md`) & bulk `.zip` report export, and placeholder-only `localStorage` history (no cookies, no Firestore/Storage).

---

## How We Use Firebase AI Logic

All AI calls go directly from the browser through `firebase/ai` (`GoogleAIBackend` + `useLimitedUseAppCheckTokens: true`) protected by **Firebase App Check (reCAPTCHA Enterprise)** — no custom backend server required.

| Purpose                                                                  | Inference Mode                  | Implementation                                                                                                                                      |
| ------------------------------------------------------------------------ | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firebase AI & App Check initialization                                   | —                               | [`src/infra/firebase.ts`](src/infra/firebase.ts)                                                                                                    |
| Sensitive entity extraction (masking)                                    | `InferenceMode.ONLY_ON_DEVICE`  | [`src/features/masking/mask.ts`](src/features/masking/mask.ts)                                                                                      |
| Low/unknown-confidence clause SCR classification                         | `InferenceMode.ONLY_ON_DEVICE`  | [`src/features/analysis/classify.ts`](src/features/analysis/classify.ts), `createClassifyModel` in [`src/infra/firebase.ts`](src/infra/firebase.ts) |
| `ask_device` factual verification tool (`YES`/`NO`/`UNCLEAR`)            | `InferenceMode.ONLY_ON_DEVICE`  | [`src/features/analysis/agentTools.ts`](src/features/analysis/agentTools.ts)                                                                        |
| Hybrid multi-turn agent (`get_clause`, `ask_device`, `submit_review`)    | `InferenceMode.ONLY_IN_CLOUD`   | [`src/features/analysis/agent.ts`](src/features/analysis/agent.ts), [`src/infra/modelParams.ts`](src/infra/modelParams.ts)                          |
| Strict 1-shot review (when no verification tools needed & within budget) | `InferenceMode.PREFER_IN_CLOUD` | `createAgentModel` in [`src/infra/firebase.ts`](src/infra/firebase.ts), [`src/features/analysis/agent.ts`](src/features/analysis/agent.ts)          |
| Direct on-device Strict review fallback (on cloud timeout/failure)       | `InferenceMode.ONLY_ON_DEVICE`  | `createStrictOnDeviceModel` in [`src/infra/firebase.ts`](src/infra/firebase.ts), [`src/features/analysis/agent.ts`](src/features/analysis/agent.ts) |

---

## Architecture Overview

```text
[Browser — Raw contract text & placeholder map never leave memory]
  Upload (.txt/.md/.pdf/.jpg + local OCR)
    ─▶ Prompt-injection & invisible-char check ─▶ English & contract-type gate
    ─▶ Regex + alias masking ─▶ Gemini Nano entity masking [ONLY_ON_DEVICE]
    ─▶ User mask review ─▶ Long-clause split + Keyword SCR + Missing protections
    ─▶ Gemini Nano SCR refinement [ONLY_ON_DEVICE]
         │
         ▼ (Strict: SCR metadata only | Standard: SCR + headings)
[Cloud Gemini Hybrid Agent: ONLY_IN_CLOUD / PREFER_IN_CLOUD]
    ─▶ Turn 1 tool call (`ask_device` / `get_clause`)
         │
         ▼
[Browser Gatekeeper]
    ─▶ Blocks injection-flagged clauses & Strict text access
    ─▶ Canary tripwire (`CanaryCorp_*`) + re-masks leaked secrets + 4 KB cap
    ─▶ Or executes `ask_device` locally on raw clause ─▶ returns YES/NO/UNCLEAR
         │
         ▼
[Code-first Verifier + Local Playbook]
    ─▶ Rejects uninspected/hallucinated claims, enforces severity floors, restores omitted findings
    ─▶ Restores real names locally ─▶ Privacy Summary + .md / .zip export
```

Shared rules, prompts, JSON schemas, token budgets, and contract packs live in [`shared/`](shared/) as a single source of truth across platforms. See [`docs/architecture.md`](docs/architecture.md) and [`docs/analysis-process.md`](docs/analysis-process.md) for detailed design docs (in Korean).

---

## Quantitative Evaluation (`npm run eval`)

Evaluated against **1,117 real public contracts** (ContractNLI 607 NDAs + CUAD 510 commercial contracts) and 20 golden NDAs (see [`docs/evaluate.md`](docs/evaluate.md)):

| Benchmark                                                                     | Result                                                      |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Prompt-injection false positives across 1,117 real contracts                  | **0 / 1,117** (reduced from 78 / 1,117)                     |
| CUAD test split party-name leakage (deterministic safety net alone)           | **0.6%** (`1 / 175`, reduced from `78.9%`)                  |
| Standalone 4-digit year over-redaction (`19xx`/`20xx`) across 1,117 contracts | **0**                                                       |
| Clause splitting within 4 KB `get_clause` & 16 KB SCR limits (607 NDAs)       | **99.3%** under 4 KB (`147 → 4` docs); **100%** under 16 KB |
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

Run from the repository root (where `firebase.json` lives):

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
npm run verify   # Prettier format check + Vitest unit tests (44 files, 370 tests)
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

- Inspect live latency, token usage, `inferenceSource`, and model versions for every call.
- Run **Latency probe (P1–P4)** against the configured cloud models.
- Test **Topics + masked text (Standard)** mode without a local Nano GPU by checking **`skip device checks and model download`**, **`simulate on-device ready`**, and setting `mask`, `classify`, `ask_device` to `mock` while keeping `agent` on `real`.

---

## Android 앱

같은 웹 소스를 Capacitor로 감싼 Android 앱이 `android/`에 있습니다. 온디바이스 모델은 네이티브 Firebase AI Logic(Gemini Nano)으로 호출합니다. 웹 코드를 바꾸면 다음 APK 빌드에 그대로 반영됩니다.

```powershell
npm run android:doctor
```

```powershell
npm run android:run
```

- `android:doctor`: JDK·Android SDK·adb·연결된 기기 점검
- `android:debug` / `android:release`: debug(디버그 도구, App Check debug provider) / release(Play Integrity) APK 빌드
- `android:run`: debug APK를 연결된 휴대폰에 설치하고 실행
- `android:logcat`: 앱·App Check·AICore 로그

개발 PC 준비, 실기기 연결, debug token 등록, 점검 시나리오는 [docs/android.md](docs/android.md)에 있습니다.

## Deployment (Firebase Hosting)

```bash
npm run build
npx -y firebase-tools@latest deploy --only hosting
```

Production security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP, and MIME types for `.mjs`/`.wasm`) are configured in [`firebase.json`](firebase.json). See [`docs/operations.md`](docs/operations.md) for App Check enforcement, rate limits, and preview-channel sharing for reviewers.

---

## License

Licensed under the [Apache License 2.0](LICENSE).
