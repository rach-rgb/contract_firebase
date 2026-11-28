# Devpost Submission Document & Pre-Submission Checklist (#BuildHybridAI 2026)

> **How to use this file**
>
> - **Sections 1–3** follow the Devpost submission form. Copy each field's content into the matching Devpost field.
> - Fill in `<ADD_GITHUB_RELEASE_APK_URL>` before pasting.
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

**Contract Check** reviews NDAs with on-device Gemini Nano redaction and Cloud Gemini legal reasoning through Firebase AI Logic. It keeps names, numbers, and the raw contract wording on the user's device, on both **Web (Chrome)** and **Android**.

#### Inspiration

Founders, freelancers, and small teams sign NDAs every week without legal counsel. One overlooked clause can create serious liability: a unilateral amendment right, uncapped liquidated damages, perpetual survival, or missing confidentiality exclusions. But pasting a confidential contract into a cloud chatbot exposes party names, addresses, bank accounts, and deal amounts. Cloud-only tools also stop working offline and make users wait on a blank screen, while local-only tools fail on unsupported devices. We wanted a review that adapts to the device and connection while enforcing a privacy boundary the user can verify.

#### What it does

A 5-step guided flow (_Set up → Add a contract → Check before sending → Analyze → Results_) that is the same on Web and Android:

- **Local ingestion and safety gates**: `.txt`, `.md`, `.pdf`, and `.jpg` files are parsed and OCR'd on the device. Prompt injections and hidden Unicode tag characters are blocked before any model call.
- **On-device redaction you can review**: regex and alias rules run first, then Gemini Nano (`ONLY_ON_DEVICE`) hides the remaining names and entities as `[PARTY_1]`, `[AMOUNT_1]`, and so on. Users inspect every label, hide more text by mouse or touch, or undo edits before anything is sent.
- **Two sharing modes**: _Topics only_ sends structured clause topics and **0 bytes of contract wording**. _Topics + masked text_ also lets the cloud read up to 4 Gatekeeper-scrubbed masked clauses (`≤ 4 KB` each).
- **Reverse-hybrid verification**: even in _Topics only_ mode, Cloud Gemini can ask on-device Gemini Nano a `YES`/`NO`/`UNCLEAR` question about a raw clause without ever seeing its text.
- **Verified results**: a deterministic Verifier rejects claims about clauses the cloud never inspected, keeps local severity floors, and restores dropped findings. Each finding shows an evidence badge, and a _Privacy summary_ shows exactly what was shared. Real names are restored in memory only for display and `.md`/`.zip` export.
- **Works on any device and connection**: local screening results appear immediately. Without Gemini Nano, the app runs in _Topics only_ mode on local rules. If the cloud fails or the device is offline, it falls back to an on-device review or the local findings.

#### How we built it

Everything runs client-side through **Firebase AI Logic hybrid inference**, with no custom backend. The Web app is React + TypeScript. The Android app packages the same UI in Capacitor and bridges on-device calls to a native Kotlin layer built on the Firebase AI Logic Android SDK.

We route each step to an explicit inference mode instead of relying on automatic fallback:

- `ONLY_ON_DEVICE`: masking, uncertain-clause classification, yes/no clause checks, and the offline fallback review. We never use `PREFER_ON_DEVICE` on raw text, because a cloud fallback during masking would leak the unredacted contract.
- `ONLY_IN_CLOUD`: the multi-turn tool-calling agent (`gemini-3.5-flash-lite`, switching to `gemini-4-hydrogen` on a `429` or timeout).
- `PREFER_IN_CLOUD`: one-shot _Topics only_ reviews on Web that need no tools and fit the 3,000-token on-device budget.

Every outbound payload passes a local Gatekeeper (session canary tripwire, secret re-masking, byte caps), and every cloud call carries a limited-use App Check token. Rules, prompts, JSON schemas, token budgets, and declarative Contract Packs live in one platform-independent spec shared by Web and Android.

```text
[Upload + local OCR] ─► Injection / language / NDA gates
        ▼
[Regex + alias masking] ─► Gemini Nano masking [ONLY_ON_DEVICE] ─► User reviews labels
        ▼
[Local clause topics (SCR)] ─► Gemini Nano refine [ONLY_ON_DEVICE] ─► Initial screening on screen
        ▼
[Local Gatekeeper] ─► Cloud Gemini agent [ONLY_IN_CLOUD / PREFER_IN_CLOUD]
        ├─► On-device yes/no check ─► Gemini Nano [ONLY_ON_DEVICE]
        ├─► Masked clause lookup (Topics + masked text only)
        └─► Offline / timeout ─► On-device review [ONLY_ON_DEVICE] or local findings
        ▼
[Code-first Verifier + local playbook + in-memory name restoration] ─► Results & export
```

Full tech stack and platform details are in the repository README.

#### Challenges we ran into

- **Cloud hallucinations and playbook echoing**: lightweight cloud models copied playbook remedies into issues or flagged clauses they had not inspected. We removed playbook text from cloud prompts and built a deterministic Verifier that checks every claim against local evidence.
- **On-device download and timeout edge cases**: starting Chrome's Gemini Nano download does not wait for readiness, and request timeouts bypass `PREFER_IN_CLOUD` fallback. We added explicit readiness polling and an app-level `ONLY_ON_DEVICE` fallback.
- **No Prompt API in the Android WebView**: we built a native Kotlin bridge on the Firebase AI Logic Android SDK that verifies every response came from the device and retries when AICore is busy.
- **Real contracts, not toy demos**: evaluating on 1,117 public contracts exposed false-positive injections, over-redacted years, and oversized clauses, so we tuned rules by measurement.

#### Accomplishments that we're proud of

Measured on **1,117 real public contracts** (607 ContractNLI NDAs + 510 CUAD contracts) plus 20 adversarial/bilingual golden NDAs:

- **Prompt-injection false positives**: **0 / 1,117** (from 78), while still blocking hidden-tag and instruction-override attacks
- **Party-name leakage from rules alone (CUAD test split)**: **0.6%** (`1 / 175`, from 78.9%) before Gemini Nano even runs
- **Year over-redaction (`19xx`/`20xx`)**: **0** (from 9,772)
- **Clauses within budget**: **99.3%** of NDAs under the 4 KB clause cap (`147 → 4` docs), **100%** under the 16 KB SCR cap
- **Zero-finding rate on ContractNLI test**: **74% → 28%** with local rules (precision `0.844–1.000`)
- **Verifier and safety invariants**: **20 / 20** golden NDAs pass all 6 adversarial checks
- **46 Vitest files (416 tests)** and Kotlin JUnit tests in CI, plus device checks on Galaxy S24/S26 and an Android 16 emulator

All of Contract Check was built from scratch during #BuildHybridAI 2026 (first commit `2b456ab`, November 13, 2026).

#### What we learned

- Hybrid AI works best when **the privacy boundary itself** is hybrid: local yes/no checks, an outbound Gatekeeper, and a deterministic Verifier, not just an online/offline switch.
- Automatic cloud fallback is not safe for every step. Masking must be strictly `ONLY_ON_DEVICE`, so capability checks and fallbacks belong in the app layer.
- Large real-world corpora catch edge cases that synthetic samples never show.

#### What's next

Contract Packs are declarative, so the same pipeline can cover MSAs, employment, or lease contracts without changing core logic. A Service Agreement (MSA) pack is selectable in the app as a preview, but it is still in development and not yet validated; all results above are for NDAs.

<!-- ==================== END OF ABOUT THE PROJECT ==================== -->

### 2.1.2 Built with

`firebase`, `firebase-ai-logic`, `firebase-hosting`, `firebase-app-check`, `gemini`, `gemini-nano`, `react`, `typescript`, `vite`, `android`, `kotlin`, `capacitor`, `ml-kit`, `tesseract.js`, `pdf.js`

### 2.1.3 Try it out links

- **Web Demo**: https://contract-firebase.web.app/
- **Android Test Build**: `<ADD_GITHUB_RELEASE_APK_URL>` _(Download `app-debug.apk` from GitHub Releases and install on Android 8.0+)_
- **Source Code**: https://github.com/rach-rgb/contract_firebase

### 2.1.4 Project Media

- **Thumbnail**: Opening styleframe image from the demo video assets (JPG/PNG/GIF, under 5 MB, 3:2 aspect ratio recommended)
- **Image Gallery** (up to 15 images): Web workflow screenshots + Android physical-device/emulator screenshots + Hybrid AI architecture diagram (exclude any draft frame containing `"stand-in"` placeholder text)

### 2.1.5 Demo video URL

https://www.youtube.com/watch?v=ys5UzkU6MfE

---

# 3. Additional Info

## 3.1 Explain how your project meets the main technology requirement.

Contract Check runs on both Web (Chrome) and Android and uses Firebase AI Logic Hybrid Inference (`GoogleAIBackend`) as its core privacy-preserving architecture. On Web (`firebase/ai` ^13.3.0) and Android (`com.google.firebase:firebase-ai` BoM 35.2.0 + `com.google.firebase:firebase-ai-ondevice:16.0.0-beta08` via our native Kotlin Capacitor bridge), `InferenceMode.ONLY_ON_DEVICE` runs Gemini Nano 4 for entity masking, unknown-confidence clause classification, reverse-hybrid `YES`/`NO`/`UNCLEAR` local clause checks, and offline/timeout Strict review fallback—ensuring raw contract text never falls back to the cloud. `InferenceMode.ONLY_IN_CLOUD` drives the multi-turn tool-calling agent (`gemini-3.5-flash-lite` with `gemini-4-hydrogen` quota/timeout switch), and `InferenceMode.PREFER_IN_CLOUD` handles eligible one-shot Strict SCR reviews on Web. All cloud calls are protected by limited-use Firebase App Check tokens (reCAPTCHA Enterprise on Web; Play Integrity / Debug provider on Android) and a local Gatekeeper + deterministic Verifier.

## 3.2 Provide a URL to a working demo, hosted application or test build of your project.

- **Web (hosted application)**: https://contract-firebase.web.app/
- **Android (test build)**: `<ADD_GITHUB_RELEASE_APK_URL>`

## 3.3 Testing instructions or credentials the judges need to test your project, if any.\*

No login, account, or API key is required.
**Web (Chrome)**: 1) Open https://contract-firebase.web.app/ in desktop Chrome 148+ for on-device Gemini Nano (other browsers work immediately without Nano, defaulting to _Topics only_ mode) and complete _Set up_ (_Download model_ on first run, or _Continue_ / _Skip for now_). 2) On _Check a contract_, choose `NDA` (`Service agreement` is selectable as an in-development preview), pick _Our role_, select _Topics only_ (0 bytes of contract wording sent online) or _Topics + masked text_ under _What can the online AI read?_, and click _Try a sample NDA_ (or upload any English `.txt`/`.md`/`.pdf`/`.jpg` NDA—sample clean, risky, and prompt-injection NDAs are included in the repository). 3) On _Check before sending_, inspect or edit the hidden labels (`Hide` / `Show`) and click _Send for analysis_. 4) On _Results_, inspect the risks, 3-tier evidence badges, _Clauses reviewed_ table, _Privacy summary_ receipt, and _Download report (.md)_.
**Android**: Download `app-debug.apk` from `<ADD_GITHUB_RELEASE_APK_URL>` (Android 8.0+). Supported Gemini Nano devices (e.g., Pixel 9+, Galaxy S25/S26+) can download the on-device model on _Set up_; other phones/emulators automatically run with _Topics only_ local rules and on-device fallback. Note: sideloaded debug APKs complete on-device review automatically unless the device's App Check debug token is registered (setup instructions are provided in the repository documentation).

## 3.4 \* Provide a URL to your open-source license within your code repository.

https://github.com/rach-rgb/contract_firebase/blob/main/LICENSE _(Apache-2.0)_

---

# Appendix (Internal — Do Not Paste as Is)

## Other Devpost form values

| Field                                                                             | Value                                                                                    |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Submitter type                                                                    | `<SELECT: Individual / Team>`                                                            |
| Submitter country of residence                                                    | `<SELECT>`                                                                               |
| Organization name (if applicable)                                                 | `<ADD_ORGANIZATION_OR_NONE>`                                                             |
| Project start date (MM-DD-YY)                                                     | `11-13-26` (first commit: `2026-11-13`)                                                  |
| New or existing                                                                   | New — built entirely from scratch starting November 13, 2026 (did not exist before Nov 11, 2026). |
| Platform(s)                                                                       | `Web (Chrome)`, `Android`                                                                |
| Eligibility checkboxes (Age of majority, Eligible country, Not affiliated with organizers) | Verify and check directly on Devpost before submitting                                   |

## Pre-Submission Action Items & Disqualification Checklist

> **Important**: Keep this checklist for final team verification. Do not paste this appendix into the Devpost submission form.

### Priority 1 — Mandatory Action Items Before Clicking Submit

- [ ] **Switch GitHub Repository Visibility from `Private` to `Public` (Disqualification Risk)**
  - `https://github.com/rach-rgb/contract_firebase` is currently **`Private`**. Judges must be able to inspect the source code, `LICENSE`, and sample files without logging in.
  - Merge `feat/android-capacitor` (and this documentation branch) into `main`, go to _GitHub Settings → General → Danger Zone → Change repository visibility → Make public_, and verify in an incognito browser window that both the repository root and `LICENSE` URL load publicly.
- [ ] **Publish `app-debug.apk` to GitHub Releases & Replace `<ADD_GITHUB_RELEASE_APK_URL>`**
  - GitHub Actions workflow artifacts require a GitHub login and expire automatically.
  - After making the repository public, create a GitHub Release (e.g., `v0.1.0`), attach the latest `app-debug.apk`, and paste the direct public release URL into `<ADD_GITHUB_RELEASE_APK_URL>` in `Try it out links`, item 3.2, and `Testing instructions`.
- [ ] **Polish YouTube Video Title & Verify Playback (`https://www.youtube.com/watch?v=ys5UzkU6MfE`)**
  - Verified: Duration is **2:58** (under 3:00), Unlisted, English voiceover + burned-in English captions, NDA-focused, and includes Web workflow, Android UI screens, 1,117-contract benchmark highlights, and offline fallback.
  - Action item: In YouTube Studio, remove `(Private)` from the video title (`Contract Check — Privacy-First Hybrid AI Contract Analyzer (Private)` → `Contract Check — Privacy-First Hybrid AI Contract Analyzer`), keep visibility **Unlisted** or **Public**, and confirm playback in an incognito browser window.
- [ ] **Smoke-Test Live Web Deployment After Final Merge to `main`**
  - After merging to `main`, wait for `Deploy to Firebase Hosting` to finish, open https://contract-firebase.web.app/ in an incognito Chrome window, and run _Try a sample NDA → Send for analysis_ end-to-end.
- [ ] **Ensure Zero Unfilled `<...>` Placeholders in Devpost Form**
  - Search (`Ctrl+F` for `<`) before submitting to ensure `<ADD_GITHUB_RELEASE_APK_URL>`, `<SELECT: Individual / Team>`, `<SELECT>`, and `<ADD_ORGANIZATION_OR_NONE>` are all replaced.

### Priority 2 — Already Verified Compliance Items (Checked 2026-11-26)

- [x] **Open-Source License Present**: Root `LICENSE` is **Apache License 2.0**.
- [x] **Secret & Credential History Audit Passed**: Full Git history scanned across all branches—zero `.env`, `google-services.json`, `service-account*.json`, `.jks`/`.keystore`, `AIza*` API keys, private keys, or App Check debug tokens committed. _(Keep redacting any debug tokens from screenshots and logs.)_
- [x] **Real Firebase AI Logic Imports & Runtime Calls Verified**: Both the Web client and the Android Kotlin layer import and invoke Firebase AI Logic SDKs at runtime.
- [x] **Accurate Routing & Fallback Descriptions**: Every statement matches actual runtime behavior—`ONLY_ON_DEVICE` never falls back to the cloud; model availability is checked explicitly on Web and Android; unsupported devices default to _Topics only_ mode; cloud failures fall back at the application level.
- [x] **Free, Frictionless Judge Access**: Web demo and built-in sample NDA require zero sign-up, credentials, or payment.
- [x] **Hackathon-Period Work Clearly Identified**: Repository history starts on November 13, 2026 (`2b456ab`), with 100% of Web, Android, and evaluation code built during the hackathon window.
