# Devpost Submission Document & Pre-Submission Checklist (#BuildHybridAI 2026)

> **How to use this file**
> - **Sections 1–3** follow the Devpost submission form. Copy each field's content into the matching Devpost field.
> - Fill in `<ADD_GITHUB_RELEASE_APK_URL>` and `<ADD_YOUTUBE_URL>` before pasting.
> - **Appendix** is internal to the team (other form values and the pre-submission checklist).

---

# 1. Project Overview

## 1.1 General Info

### 1.1.1 Project name

Contract Check

### 1.1.2 Elevator pitch

Review NDAs with on-device Gemini Nano redaction + Cloud Gemini reasoning, keeping sensitive names, numbers, and raw wording under local control on Web and Android.

---

# 2. Project Details

## 2.1 Project Story

### 2.1.1 About the project

<!-- ==================== ABOUT THE PROJECT (COPY BELOW) ==================== -->

Review NDAs with on-device Gemini Nano redaction and Cloud Gemini legal reasoning — keeping sensitive names, numbers, and raw contract wording under strict local control across Web and Android.

A hybrid AI application for Web and Android, combining on-device intelligence with cloud-based AI through Firebase AI Logic.

---

#### Inspiration

##### The Problem

Founders, consultants, and small teams sign NDAs every week without dedicated legal counsel. One overlooked clause—unilateral amendment rights, uncapped liquidated damages, perpetual survival, missing standard confidentiality exclusions, or an overbroad non-solicitation obligation—can create serious financial and operational liability.

Existing AI applications depend heavily on cloud-only processing. This introduces critical challenges when reviewing confidential legal agreements:

* **Privacy concerns when processing sensitive information**: Pasting a raw contract into a standard cloud chatbot exposes party names, personal contacts, street addresses, bank accounts, deal amounts, and confidential project codenames to external servers.
* **Dependence on network connectivity**: Users reviewing documents in transit or behind restricted networks lose access completely when cloud APIs time out, hit rate limits, or go offline.
* **Response latency**: Waiting on a cloud model to read an entire multi-page contract before seeing any feedback leaves users staring at a blank loading state.
* **Limited availability across different devices**: Purely local LLM tools fail on unsupported phones or browsers, while cloud-only tools offer no local privacy boundary on capable devices.

Users need an experience that can adapt to their device capabilities and connectivity conditions while enforcing a verifiable local privacy boundary.

##### Overview

**Contract Check** helps startups, freelancers, independent contractors, and small business teams review Non-Disclosure Agreements (NDAs) for hidden legal risks through an AI-powered experience that works across **Web (Chrome)** and **Android**.

The application intelligently uses **on-device inference** (`InferenceMode.ONLY_ON_DEVICE`) when a supported local Gemini Nano model is available—handling sensitive entity extraction, clause classification, and yes/no local clause checks—and uses **cloud inference** (`InferenceMode.ONLY_IN_CLOUD` / `InferenceMode.PREFER_IN_CLOUD`) when multi-clause legal reasoning and structured risk synthesis are required.

Our goal is to provide a practical balance of **privacy, responsiveness, accessibility, and AI capability**—so anyone can check a contract before signing without exposing confidential deal terms to external servers, and still get useful results even when offline or on hardware without an on-device model.

---

#### What we learned

* Hybrid AI is strongest when **the privacy boundary itself** is modeled as a hybrid tool contract (`ask_device` + Gatekeeper + Verifier), rather than a simple online/offline switch.
* An automatic cloud fallback is not safe for every step: masking must run `ONLY_ON_DEVICE`, so availability checks and fallbacks belong in the application.
* Evaluating deterministic components against large real-world corpora (1,117 contracts) catches edge cases that synthetic samples never expose.

---

#### How we built it

##### Our Solution

**Contract Check** turns hybrid inference into an explicit, user-verifiable **privacy boundary** rather than a black-box router. Before any network call is made, the app ingests documents locally, screens for adversarial prompt injections, masks sensitive entities on the device, lets the user inspect and edit every hidden label, and builds a compact **Structured Clause Representation (SCR)**.

Our application combines local and cloud AI inference to provide an adaptive user experience.

Key capabilities:

* **On-device AI processing when supported**: Uses Gemini Nano in `ONLY_ON_DEVICE` mode to extract unmarked party/person/project names, refine `UNKNOWN`-confidence clause topics, answer local `YES`/`NO`/`UNCLEAR` verification checks, and run an offline Strict review fallback—never allowing raw text to fall back to the cloud.
* **Cloud-based inference when local processing is unavailable or deeper reasoning is needed**: Cloud Gemini reasons over structured clause topics (and, only when permitted in *Topics + masked text* mode, Gatekeeper-scrubbed masked clauses) to synthesize cross-clause risks. When Gemini Nano is unavailable on a device, the app defaults to *Topics only* mode using deterministic local rules plus cloud SCR review.
* **A consistent experience across Web and Android**: Both platforms share a single 5-step guided UI (*Set up → Add a contract → Check before sending → Analyze → Results*) and a single platform-independent `shared/` rule, prompt, schema, and contract-pack directory.
* **Reverse-Hybrid `ask_device` Tool + Local Gatekeeper & Code-First Verifier**: Even in *Topics only* mode (0 bytes of contract wording sent online), the cloud agent can invoke `ask_device(clauseId, checkId)` to ask the local Gemini Nano model a targeted `YES`/`NO`/`UNCLEAR` question about a raw clause on the device. Every outbound payload is inspected by a local Gatekeeper with Canary tripwires, and a deterministic Verifier cross-checks all cloud claims against local evidence.

##### Hybrid AI Architecture

The application uses **Firebase AI Logic** to integrate on-device and cloud inference with explicit, non-leaky routing rules (we intentionally never use `PREFER_ON_DEVICE` on raw text, because an automatic cloud fallback during masking would leak unredacted contracts).

Inference flow:

1. **The user submits an input**: Selects the `NDA` contract pack, role (`Mutual` or `Disclosing`/`Receiving`), and sharing option (*Topics only* or *Topics + masked text*), then adds a `.txt`, `.md`, `.pdf`, or `.jpg`/`.jpeg` scan (or loads a built-in sample). All PDF text extraction and Tesseract OCR run locally.
2. **The application checks the availability of the supported local inference capability & runs pre-model safety gates**:
   - Local pre-checks block prompt injections and hidden Unicode tag characters (`U+E0000–U+E007F`), verify English script coverage, and score contract-type fit.
   - Local model availability is checked via Chrome's `LanguageModel.availability()` on Web (`src/features/setup/env.ts`) and `OnDeviceExtension.checkStatus()` via our native Capacitor plugin on Android (`OnDeviceModelPlugin.kt`).
3. **When available, the request is processed on-device (`ONLY_ON_DEVICE`)**:
   - Deterministic regex + alias propagation run first, followed by Gemini Nano (`maskModel`) to hide remaining names and entities as `[PARTY_1]`, `[AMOUNT_1]`, etc.
   - After the user reviews/edits labels on the *Check before sending* screen, local keyword rules + Gemini Nano (`createClassifyModel`) build the SCR and immediately render preliminary *Initial screening* results on screen.
4. **When local inference is unavailable or a cloud capability is needed, the application uses the guarded cloud inference path**:
   - If Gemini Nano is `unavailable`, the app skips on-device model calls, relies on deterministic regex/alias masking + keyword SCR, and defaults to *Topics only* (0 bytes of contract wording sent).
   - Cloud Gemini (`ONLY_IN_CLOUD` for tool-calling turns; `PREFER_IN_CLOUD` on Web for eligible 1-shot Strict SCR reviews) inspects the SCR and optionally calls local tools (`ask_device` for on-device `YES`/`NO`/`UNCLEAR` checks, or `get_clause` in Standard mode through the local Gatekeeper).
   - If the cloud call hits a quota error (`429`) or times out, the app retries once with a backup cloud model; if cloud inference still fails (or the device is offline), the app falls back at the application level to `createStrictOnDeviceModel` (`ONLY_ON_DEVICE`) when ready, or preserves the deterministic local SCR findings with a clear status banner.
5. **The application presents the result through a consistent interface**:
   - A local Code-First Verifier drops uninspected cloud hallucinations, enforces local severity floors, promotes `YES` answers from `ask_device`, attaches role-specific playbook suggestions locally, and restores real names in memory only for display and `.md`/`.zip` report export.

```text
[User Input: .txt / .md / .pdf / .jpg + Local OCR]  (Raw text & mask map stay in device memory)
        │
        ▼
[Pre-Model Local Gates] ──► Prompt-injection & hidden-tag check ─► English & NDA gate
        │
        ▼
[Availability Check] ─────► Web: LanguageModel.availability() | Android: OnDeviceExtension.checkStatus()
        │
        ├──► Available: Regex + Alias Rules ──► Gemini Nano Masking [ONLY_ON_DEVICE]
        └──► Unavailable: Regex + Alias Rules only (Defaults to "Topics only" mode)
        │
        ▼
[User Review ("Check before sending")] ──► Hide / Show / Retype / Undo labels
        │
        ▼
[Local SCR Builder] ──────► Keyword Rules + Missing Protections + Gemini Nano Refine [ONLY_ON_DEVICE]
        │                   (Shows immediate preliminary findings on screen)
        ▼
[Local Gatekeeper] ───────► Canary tripwire (CanaryCorp_*) + secret re-scrub + byte cap
        │
        ▼  (Topics only: 0 bytes of wording, SCR enums only | Standard: SCR + headings)
[Cloud Gemini Planner: ONLY_IN_CLOUD / PREFER_IN_CLOUD]
        │
        ├──► Tool: ask_device(clauseId, checkId) ──► Gemini Nano [ONLY_ON_DEVICE] ──► YES / NO / UNCLEAR
        ├──► Tool: get_clause(clauseId) [Standard] ─► Gatekeeper Scrub ──► Masked clause (≤ 4 KB)
        └──► On Offline / Timeout / Error ──► App-level Fallback: Gemini Nano Strict [ONLY_ON_DEVICE] or Local SCR
        │
        ▼
[Code-First Verifier + Local Playbook + In-Memory Name Restoration]
        │
        ▼
[Consistent Results UI] ──► 3-Tier Evidence Badges + Privacy Summary + .md / .zip Export / Share
```

##### Platform Implementation

###### Web / Chrome

* **Platform**: Web application / Desktop Chrome 148+ for Gemini Nano (all modern browsers supported via *Topics only* mode)
* **Local model**: Gemini Nano 4 through Firebase AI Logic (`firebase/ai`, `InferenceMode.ONLY_ON_DEVICE`)
* **Cloud inference**: `gemini-3.5-flash-lite` (primary) with automatic first-turn `429`/timeout switch to `gemini-4-hydrogen` via Firebase AI Logic (`GoogleAIBackend`)
* **Key features**: Drag-and-drop `.txt`/`.md`/`.pdf`/`.jpg` ingestion with `pdfjs-dist` and self-hosted `tesseract.js` OCR (`public/ocr/`), Chrome download progress polling (`prepareOnDeviceModels`), interactive redaction editor with filter chips and undo, progressive clause status table, Privacy Summary receipt, and local `.md`/`.zip` report downloads.

###### Android

* **Platform**: Android application (`minSdk 26`, `targetSdk 36`) packaging the shared web UI in Capacitor with custom Kotlin native plugins
* **Local model**: Gemini Nano 4 through Firebase AI Logic Android SDK (`com.google.firebase:firebase-ai` + `com.google.firebase:firebase-ai-ondevice:16.0.0-beta08` via ML Kit GenAI Prompt API / AICore)
* **Cloud inference**: `gemini-3.5-flash-lite` / `gemini-4-hydrogen` via Firebase AI Logic (`GoogleAIBackend`), attested with native limited-use App Check tokens bridged to the client
* **Key features**: Native `OnDeviceModelPlugin` (`status`, foreground `download` + `warmUp`, `ONLY_ON_DEVICE` `generate` with `InferenceSource.ON_DEVICE` verification and `BUSY` exponential backoff), `JsonSchemaConverter` translating `shared/schemas/*.json` to Android `JsonSchema`, touch-selection masking support, system Share Sheet export with automatic cache file deletion, `FLAG_SECURE` screenshot/recents protection in release builds, `allowBackup="false"`, and double-back exit guard.

Both platforms implement the same core product concept while adapting their inference, attestation, file sharing, and device-readiness user experience to their respective environments.

##### Key Features

###### Feature 1 — Verifiable Two-Tier Privacy Modes & Interactive Redaction Review

Users choose exactly what the online AI can read (*Topics only* vs. *Topics + masked text*) and inspect every `[PARTY_1]`, `[PERSON_1]`, `[AMOUNT_1]`, or `[ACCOUNT_1]` placeholder on the *Check before sending* screen. Users can select text by mouse or touch to hide more items, toggle between *Hidden version* and *Original*, filter by entity type, or undo edits—giving non-technical users transparent control before a single byte is sent.

###### Feature 2 — Reverse-Hybrid `ask_device` Verification & Local Gatekeeper

In *Topics only* mode, **0 bytes of contract wording leave the device**, yet the cloud planner is not blind: when a clause has `HIGH` severity or `LOW`/`UNKNOWN` confidence, Cloud Gemini calls `ask_device(clauseId, checkId)` to ask the local Gemini Nano model a structured `YES`/`NO`/`UNCLEAR` question over the raw clause on the device. Every outbound payload also passes through a local Gatekeeper armed with per-session Canary tokens (`CanaryCorp_*`), secret re-masking, prompt-injection blocks, and strict byte caps (`4 KB` per clause, `16 KB` SCR).

###### Feature 3 — Code-First Verifier, 3-Tier Evidence Badges & Privacy Summary

Cloud models never have the final word. Our deterministic Verifier (`verifyReview`) rejects hallucinated claims on uninspected clauses, prevents the cloud from lowering local risk severities, restores omitted local findings, and promotes local `YES` answers from `ask_device`. Every finding displays a clear 3-tier evidence badge (*Topic check*, *Checked on this device*, or *Checked in masked text*) alongside a *Privacy summary* receipt showing exact bytes and clauses shared.

###### Feature 4 — Progressive Screening & Resilient Offline / Unsupported-Device UX

Users see local SCR screening results immediately while cloud reasoning runs in the background with live per-clause status (*Reviewed* / *Reviewing now* / *Waiting*). If the device is offline, App Check fails, or cloud quotas time out, the UI seamlessly falls back to on-device Nano Strict review or local deterministic rules with a clear explanation and a one-tap *Try online again* action.

##### Firebase AI Logic Integration

Firebase AI Logic is a core part of the application’s inference architecture, not merely an external integration.

* **Firebase AI Logic Hybrid Inference SDK**:
  * Web: `firebase` `^13.3.0` (`firebase/ai`, `firebase/app`, `firebase/app-check`)
  * Android: Firebase BoM `35.2.0` (`com.google.firebase:firebase-ai`, `com.google.firebase:firebase-appcheck`) + `com.google.firebase:firebase-ai-ondevice:16.0.0-beta08`
* **On-device inference**:
  * Configured exclusively with `InferenceMode.ONLY_ON_DEVICE` (Web `getGenerativeModel` with `onDeviceParams` JSON `responseConstraint`; Android `OnDeviceConfig(mode = InferenceMode.ONLY_ON_DEVICE)` with `JsonSchema` + explicit `response.inferenceSource == InferenceSource.ON_DEVICE` enforcement) for entity masking, unknown-clause classification, `ask_device` checks, and timeout fallback reviews.
* **Cloud inference**:
  * `InferenceMode.ONLY_IN_CLOUD` for multi-turn function-calling agent loops (`get_clause`, `ask_device`, `submit_review`) with `thinkingConfig`, and `InferenceMode.PREFER_IN_CLOUD` on Web when one-shot Strict SCR review requires no tools and fits within the cross-platform 3,000-token on-device budget.
* **App Check**:
  * Enabled with `useLimitedUseAppCheckTokens: true` on `getAI(app, { backend: new GoogleAIBackend(), ... })`.
  * Web uses `ReCaptchaEnterpriseProvider`.
  * Android uses `PlayIntegrityAppCheckProviderFactory` in release builds (`DebugAppCheckProviderFactory` in debug builds) bridged into the WebView JS SDK via `CustomProvider` and `NativeAppCheckPlugin.getLimitedUseToken()`.
* **Additional Firebase services**:
  * **Firebase Hosting** (static SPA + WASM/OCR asset delivery with strict security headers in `firebase.json`). No Cloud Functions, Firestore, or Cloud Storage are used—keeping contract processing 100% client-side.

Runtime implementation:

* **Web implementation**:
  * [`src/infra/firebase.ts`](../src/infra/firebase.ts) — `maskModel`, `createClassifyModel`, `askDeviceModel`, `createAgentModel`, `createStrictOnDeviceModel`
  * [`src/features/masking/mask.ts`](../src/features/masking/mask.ts) — `maskText`, `extractEntities`
  * [`src/features/analysis/classify.ts`](../src/features/analysis/classify.ts) — `classifyLowConfidenceClauses`
  * [`src/features/analysis/agent.ts`](../src/features/analysis/agent.ts) & [`src/features/analysis/agentTools.ts`](../src/features/analysis/agentTools.ts) — `runHybridAgent`, `defaultAskDevice`, `executeTool`
* **Android implementation**:
  * [`android/app/src/main/java/com/contractfirebase/ndaanalyzer/OnDeviceModelPlugin.kt`](../android/app/src/main/java/com/contractfirebase/ndaanalyzer/OnDeviceModelPlugin.kt) — `status`, `download`, `generate`, `modelFor`
  * [`android/app/src/main/java/com/contractfirebase/ndaanalyzer/JsonSchemaConverter.kt`](../android/app/src/main/java/com/contractfirebase/ndaanalyzer/JsonSchemaConverter.kt) — `convert`
  * [`android/app/src/main/java/com/contractfirebase/ndaanalyzer/NativeAppCheckPlugin.kt`](../android/app/src/main/java/com/contractfirebase/ndaanalyzer/NativeAppCheckPlugin.kt) — `getLimitedUseToken`
  * [`src/infra/onDevice/native.ts`](../src/infra/onDevice/native.ts) — `createNativeOnDeviceModel`, `nativeAvailability`, `nativeAppCheckToken`

The source repository includes the actual Firebase AI Logic imports and runtime calls used by the application.

##### Technology Stack

* **Web**: React 19, TypeScript 7, Vite 8 (SPA)
* **Android**: Kotlin, Capacitor 8 (`@capacitor/android`, `@capacitor/filesystem`, `@capacitor/share`), Android SDK 26–36
* **AI**: Firebase AI Logic Hybrid Inference (`GoogleAIBackend`)
* **Local inference**: Gemini Nano 4 (Chrome Prompt API on Web; ML Kit GenAI Prompt API / AICore via `firebase-ai-ondevice` on Android)
* **Cloud inference**: `gemini-3.5-flash-lite` (primary) and `gemini-4-hydrogen` (quota/timeout fallback)
* **Firebase services**: Firebase AI Logic, Firebase App Check (reCAPTCHA Enterprise on Web, Play Integrity + Debug provider on Android), Firebase Hosting
* **Other**: `pdfjs-dist` (local PDF text extraction), `tesseract.js` (self-hosted local English OCR), `fflate` / custom ZIP builder (local multi-report `.zip` export), Vitest (unit & 1,117-contract evaluation harness)

---

#### Challenges we faced

* **Preventing cloud model hallucinations and playbook echoing**: Early tests showed lightweight cloud models copying playbook remedies into issue descriptions or raising issues on clauses they had not inspected. We separated playbook remedies from cloud prompts and built a deterministic `verifyReview` gate (`src/features/analysis/verify.ts`) that checks every claim against the local Privacy Receipt.
* **On-device model download and timeout edge cases**: Inspecting `@firebase/ai` showed that `initializeDeviceModel()` starts Chrome's Nano download without awaiting completion, and `AbortError` timeouts bypass the `PREFER_IN_CLOUD` fallback. We added `prepareOnDeviceModels` (`LanguageModel.availability()` polling) and an explicit app-level fallback to `createStrictOnDeviceModel`.
* **No Prompt API in the Android WebView**: The on-device model had to run through a native Kotlin plugin on the Firebase AI Logic SDK (`ONLY_ON_DEVICE`), which rejects any response that did not come from the on-device model and retries when AICore is busy.
* **Real-contract precision over toy demos**: Running `npm run eval` on 1,117 real public contracts (ContractNLI + CUAD) uncovered false-positive prompt injections (`78 → 0`), over-redacted years (`9,772 → 0`), and oversized clauses (`147 → 4` documents above 4 KB), letting us tune rules by measurement instead of guesswork.

---

#### Impact and Value Proposition

**Target Audience & Real-World Value**: Independent freelancers, early-stage founders, and small operations teams routinely sign NDAs under time pressure without in-house legal review. **Contract Check** gives them immediate, role-specific risk detection and actionable revision guidance (*Mutual*, *Disclosing*/*Receiving*) while guaranteeing that confidential counterparties and deal figures stay hidden—or that **0 bytes of contract wording** leave their device in *Topics only* mode.

The application improves:

* **Data minimization & verifiable privacy**: Raw contracts and placeholder-to-original maps stay in volatile memory only; *Topics only* sends 0 bytes of contract wording, and *Topics + masked text* sends at most 4 inspected masked clauses (`≤ 4 KB` each) guarded by Canary tripwires.
* **Responsiveness & offline resilience**: Local screening renders findings immediately before cloud turns complete, and offline/quota-limited sessions still produce complete role-aware reports on the device.
* **Cross-device usability**: Works in desktop Chrome with Gemini Nano, in any standard browser via deterministic local rules, and on Android phones (with native AICore Gemini Nano support on supported devices and automatic *Topics only* fallback on unsupported phones).

**Verified Quantitative Results** (reproducible via `npm run eval` and `npm run verify` — see [`docs/evaluate.md`](evaluate.md)):

* **1,117 real public contracts evaluated** (607 ContractNLI NDAs + 510 CUAD commercial contracts) plus 20 adversarial/bilingual golden NDAs:
  * **Prompt-injection false positives**: **0 / 1,117** (reduced from `78 / 1,117` while blocking hidden Unicode tag and instruction-override attacks)
  * **Deterministic party-name leakage on CUAD test split**: **0.6%** (`1 / 175` parties, reduced from `78.9%` before Nano even runs)
  * **Standalone 4-digit year over-redaction (`19xx`/`20xx`)**: **0** across all 1,117 contracts (reduced from `9,772`)
  * **Clause splitting within `get_clause` (4 KB) & SCR (16 KB) budgets**: **99.3%** of 607 NDAs under 4 KB (`147 → 4` docs) and **100%** under the 16 KB SCR limit
  * **ContractNLI test zero-finding rate**: Reduced from **74% → 28%** with local missing-protection & keyword rules (`0.844–1.000` precision)
  * **Adversarial safety & Verifier invariants**: **20 / 20 (100%)** pass rate across 6 checks (uninspected claim rejection, `ask_device` promotion, severity floor enforcement, omitted finding restoration, playbook echo replacement, Canary leak blocking)
* **Automated test suite & device checks**: **46 Vitest test files (389+ tests)** + **Kotlin JUnit schema tests** passing in CI, plus physical-device verification on Android (Galaxy S24 / S26) and Android 16 emulator.

---

#### What We Built During the Hackathon

**100% of Contract Check was designed and built from scratch during the #BuildHybridAI 2026 hackathon period** (first repository commit: **November 13, 2026**, commit `2b456ab` — no pre-existing codebase, templates, or prior project).

During the #BuildHybridAI 2026 submission period, we developed and integrated:

* **New Web functionality**: 5-stage guided contract review SPA, local `.txt`/`.md`/`.pdf`/`.jpg` ingestion with self-hosted OCR, prompt-injection & hidden-tag pre-screening, interactive redaction editor (mouse/touch selection, filter chips, undo), progressive clause review table, Privacy Summary receipt, `localStorage` masked history, and `.md`/`.zip` report export.
* **New Android functionality**: Capacitor Android app with custom Kotlin `OnDeviceModelPlugin` (`firebase-ai-ondevice` status/download/warmup/generate + `BUSY` retry), `JsonSchemaConverter` for `shared/schemas/`, `NativeAppCheckPlugin` bridging Play Integrity / Debug App Check tokens, Share Sheet export with automatic cache cleanup, `FLAG_SECURE` screenshot protection, `allowBackup="false"`, and double-back exit guard.
* **Firebase AI Logic integration**: End-to-end `ONLY_ON_DEVICE`, `ONLY_IN_CLOUD`, and `PREFER_IN_CLOUD` model orchestration with structured JSON schemas and limited-use App Check tokens across Web and Android.
* **Hybrid inference and fallback behavior**: Shared NDA Contract Pack in `shared/`, reverse-hybrid `ask_device` tool, local Gatekeeper with Canary tripwires, deterministic `verifyReview` Verifier, cloud backup model switching, and app-level offline/timeout fallback to on-device Strict review or local SCR rules.
* **Testing and user experience improvements**: 1,117-contract evaluation suite (`eval/`) over ContractNLI and CUAD, 20 bilingual/adversarial golden NDAs, 46 automated test files, dark-mode contrast polish, touch-friendly manual redaction, and CI workflows for Firebase Hosting and Android APK builds.

**Next: Service Agreements (in development).** The Contract Pack structure in `shared/packs/` lets the same pipeline extend to other contract types. A Service Agreement (MSA) pack is the first extension: it is selectable in the app but still in development, and its accuracy has not been validated yet. The results and evaluation in this document focus on NDAs.

<!-- ==================== END OF ABOUT THE PROJECT ==================== -->

### 2.1.2 Built with

`firebase`, `firebase-ai-logic`, `firebase-hosting`, `firebase-app-check`, `gemini`, `gemini-nano`, `react`, `typescript`, `vite`, `android`, `kotlin`, `capacitor`, `ml-kit`, `tesseract.js`, `pdf.js`

### 2.1.3 Try it out links

* **Web Demo**: https://contract-firebase.web.app/
* **Android Test Build**: `<ADD_GITHUB_RELEASE_APK_URL>` *(Download `app-debug.apk` from GitHub Releases and install on Android 8.0+; full setup & troubleshooting in [`docs/android-install.md`](android-install.md))*
* **Source Code**: https://github.com/rach-rgb/contract_firebase

### 2.1.4 Project Media

* **Thumbnail**: `video/styleframes/f1-opening.png` from the `demo-video` branch (JPG/PNG/GIF, under 5 MB, 3:2 aspect ratio recommended)
* **Image Gallery** (up to 15 images): Web workflow screenshots + Android physical-device/emulator screenshots + Hybrid AI architecture diagram (exclude any draft frame containing `"stand-in"` placeholder text)

### 2.1.5 Demo video URL

`<ADD_YOUTUBE_URL>`

---

# 3. Additional Info

## 3.1 Explain how your project meets the main technology requirement.

Contract Check runs on both Web (Chrome) and Android and uses Firebase AI Logic Hybrid Inference (`GoogleAIBackend`) as its core privacy-preserving architecture. On Web (`firebase/ai` ^13.3.0) and Android (`com.google.firebase:firebase-ai` BoM 35.2.0 + `com.google.firebase:firebase-ai-ondevice:16.0.0-beta08` via our Kotlin `OnDeviceModelPlugin`), `InferenceMode.ONLY_ON_DEVICE` runs Gemini Nano 4 for entity masking, unknown-confidence clause classification, reverse-hybrid `YES`/`NO`/`UNCLEAR` verification (`ask_device`), and offline/timeout Strict review fallback—ensuring raw contract text never falls back to the cloud. `InferenceMode.ONLY_IN_CLOUD` drives the multi-turn tool-calling agent (`gemini-3.5-flash-lite` with `gemini-4-hydrogen` quota/timeout switch), and `InferenceMode.PREFER_IN_CLOUD` handles eligible one-shot Strict SCR reviews on Web. All cloud calls are protected by limited-use Firebase App Check tokens (reCAPTCHA Enterprise on Web; Play Integrity / Debug provider on Android) and a local Gatekeeper + deterministic Verifier.

## 3.2 Provide a URL to a working demo, hosted application or test build of your project.

* **Web (hosted application)**: https://contract-firebase.web.app/
* **Android (test build)**: `<ADD_GITHUB_RELEASE_APK_URL>`

## 3.3 Testing instructions or credentials the judges need to test your project, if any.*

No login, account, or API key is required.
**Web (Chrome)**: 1) Open https://contract-firebase.web.app/ in desktop Chrome 148+ for on-device Gemini Nano (other browsers work immediately without Nano, defaulting to *Topics only* mode) and complete *Set up* (*Download model* on first run, or *Continue* / *Skip for now*). 2) On *Check a contract*, choose `NDA` (`Service agreement` is still in development), pick *Our role*, select *Topics only* (0 bytes of contract wording sent online) or *Topics + masked text* under *What can the online AI read?*, and click *Try a sample NDA* (or drop a `.txt`/`.md`/`.pdf`/`.jpg` file from `samples/`, including `sample-nda-injection.txt` to see the prompt-injection block). 3) On *Check before sending*, inspect or edit the hidden labels (`Hide` / `Show`) and click *Send for analysis*. 4) On *Results*, inspect the risks, 3-tier evidence badges, *Clauses reviewed* table, *Privacy summary* receipt, and *Download report (.md)*.
**Android**: Download `app-debug.apk` from `<ADD_GITHUB_RELEASE_APK_URL>` (Android 8.0+). Supported Gemini Nano devices (e.g., Pixel 9+, Galaxy S25/S26+) can download the on-device model on *Set up*; other phones/emulators automatically run with *Topics only* local rules and on-device fallback. Note: sideloaded debug APKs show the on-device review unless the device's App Check debug token is registered (see `docs/android-install.md`).

## 3.4 * Provide a URL to your open-source license within your code repository.

https://github.com/rach-rgb/contract_firebase/blob/main/LICENSE *(Apache-2.0)*

---

# Appendix (Internal — Do Not Paste as Is)

## Other Devpost form values

| Field | Value |
| --- | --- |
| Submitter type | `<SELECT: Individual / Team>` |
| Submitter country of residence | `<SELECT>` |
| Organization name (if applicable) | `<ADD_ORGANIZATION_OR_NONE>` |
| Project start date (MM-DD-YY) | `11-13-26` (first commit: `2026-11-13`) |
| New or existing | New — built entirely from scratch starting November 13, 2026 (did not exist before Nov 11, 2026). |
| Platform(s) | `Web (Chrome)`, `Android` |
| Eligibility checkboxes (Age of majority, Eligible country, Not affiliated with organizers) | Verify and check directly on Devpost before submitting |

## Pre-Submission Action Items & Disqualification Checklist

> **Important**: Keep this checklist for final team verification. Do not paste this appendix into the Devpost submission form.

### Priority 1 — Mandatory Action Items Before Clicking Submit

- [ ] **Switch GitHub Repository Visibility from `Private` to `Public` (Disqualification Risk)**
  - `https://github.com/rach-rgb/contract_firebase` is currently **`Private`**. Judges must be able to inspect the source code, `LICENSE`, and `samples/` without logging in.
  - Merge `feat/android-capacitor` (and this documentation branch) into `main`, go to *GitHub Settings → General → Danger Zone → Change repository visibility → Make public*, and verify in an incognito browser window that both the repository root and `LICENSE` URL load publicly.
- [ ] **Publish `app-debug.apk` to GitHub Releases & Replace `<ADD_GITHUB_RELEASE_APK_URL>`**
  - GitHub Actions workflow artifacts require a GitHub login and expire automatically.
  - After making the repository public, create a GitHub Release (e.g., `v0.1.0`), attach the latest `app-debug.apk`, and paste the direct public release URL into `<ADD_GITHUB_RELEASE_APK_URL>` in `Try it out links`, item 3.2, and `Testing instructions`.
- [ ] **Verify Demo Video Requirements & Replace `<ADD_YOUTUBE_URL>`**
  - Must be **3 minutes or under** (judges are not required to watch past 3:00).
  - Must include **English audio narration or English subtitles/captions**.
  - Must show **both Web (Chrome) and Android working in the video** (judges may evaluate solely from the video, screenshots, and written description without installing the app).
  - Upload to YouTube or Vimeo as **Public** or **Unlisted**, paste the URL into `<ADD_YOUTUBE_URL>`, and test playback in an incognito window.
- [ ] **Smoke-Test Live Web Deployment After Final Merge to `main`**
  - After merging to `main`, wait for `Deploy to Firebase Hosting` to finish, open https://contract-firebase.web.app/ in an incognito Chrome window, and run *Try a sample NDA → Send for analysis* end-to-end.
- [ ] **Ensure Zero Unfilled `<...>` Placeholders in Devpost Form**
  - Search (`Ctrl+F` for `<`) before submitting to ensure `<ADD_GITHUB_RELEASE_APK_URL>`, `<ADD_YOUTUBE_URL>`, `<SELECT: Individual / Team>`, `<SELECT>`, and `<ADD_ORGANIZATION_OR_NONE>` are all replaced.

### Priority 2 — Already Verified Compliance Items (Checked 2026-11-25)

- [x] **Open-Source License Present**: Root [`LICENSE`](../LICENSE) is **Apache License 2.0**.
- [x] **Secret & Credential History Audit Passed**: Full Git history scanned across all branches—zero `.env`, `google-services.json`, `service-account*.json`, `.jks`/`.keystore`, `AIza*` API keys, private keys, or App Check debug tokens committed. *(Keep redacting any debug tokens from screenshots and logs.)*
- [x] **Real Firebase AI Logic Imports & Runtime Calls Verified**: Both Web (`src/infra/firebase.ts`) and Android (`OnDeviceModelPlugin.kt`) import and invoke Firebase AI Logic at runtime, matching all file paths cited in *Firebase AI Logic Integration*.
- [x] **Accurate Routing & Fallback Descriptions**: Every statement matches actual code behavior—`ONLY_ON_DEVICE` never falls back to the cloud; availability is checked explicitly via `LanguageModel.availability()` / `OnDeviceExtension.checkStatus()`; unsupported devices default to *Topics only* mode; cloud failures fall back at the application level.
- [x] **Free, Frictionless Judge Access**: Web demo and built-in sample NDA requires zero sign-up, credentials, or payment.
- [x] **Hackathon-Period Work Clearly Identified**: Repository history starts on November 13, 2026 (`2b456ab`), with 100% of Web, Android, and evaluation code built during the hackathon window.
