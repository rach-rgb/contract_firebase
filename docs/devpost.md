# Devpost 제출용 영문 설명문 초안 (#BuildHybridAI 2026)

> 아래 영문 텍스트를 Devpost **Project Story**에 그대로 복사해 사용할 수 있습니다. 제출 전 `Hosted Demo URL`과 `YouTube Demo URL`만 채워 넣으세요.

---

## Project Name

**Contract Check** — Privacy-First Hybrid AI Contract Analyzer

## Tagline (Elevator Pitch)

Review NDAs and Service Agreements with Gemini Nano on-device redaction + Cloud Gemini reasoning — zero raw contract text leaves your browser in Topics-only mode.

---

## Inspiration

Startups, legal teams, and independent contractors review NDAs and Master Services Agreements (MSAs) every day, yet pasting confidential agreements into cloud AI tools risks exposing party names, deal sizes, bank accounts, personal contacts, and proprietary project names.

Existing "on-device only" tools struggle with multi-clause legal reasoning, while "cloud only" tools force users to trust external servers with unredacted documents. We built **Contract Check** to turn **Firebase AI Logic Hybrid Inference** into a strict, verifiable privacy boundary in the browser.

## What It Does

**Contract Check** runs a complete contract risk review pipeline directly in a serverless React/Vite SPA:

1. **Local Ingestion & OCR**: Reads `.txt`, `.md`, `.pdf` (`pdfjs-dist`), and `.jpg` scans/photos using self-hosted `tesseract.js` OCR (`public/ocr/`). Raw files and text never leave browser memory.
2. **Pre-Model Safety Gates**: Detects prompt injections and hidden Unicode tag characters (`U+E0000–U+E007F`) before any model sees the text, validates English script coverage (`isMostlyLatin`), and scores contract type fit (`NDA` or `Service agreement / MSA`).
3. **On-Device Entity Hiding (`ONLY_ON_DEVICE`)**: Combines deterministic rules (`shared/masking-rules.json`) + alias propagation + **Gemini Nano** to replace parties, people, addresses, contacts, amounts, dates, IDs, accounts, and project names with reversible placeholders like `[PARTY_1]`. Users can review, edit, undo, or filter every label before sending.
4. **Two Privacy Sharing Modes**:
   - **Topics only (Strict)**: Sends only a Structured Clause Representation (SCR — clause topics, issue codes, severities, and confidence levels) with **0 bytes of contract wording**. When Nano is available and a clause needs verification, Cloud Gemini can ask the on-device model `YES`/`NO`/`UNCLEAR` factual checks via our reverse-hybrid `ask_device` tool.
   - **Topics + masked text (Standard)**: Allows Cloud Gemini to request specific masked clauses via `get_clause`, guarded by a local **Gatekeeper** (Canary tripwire, secret re-masking, injection block, 4 KB cap).
5. **Code-First Verifier & Local Restoration**: Rejects uninspected or hallucinated cloud claims, enforces severity floors, restores omitted local findings, attaches local role-specific playbook guidance (`Mutual`, `Disclosing`/`Receiving`, `Customer`/`Provider`), and restores real names only inside the user's browser for Markdown/ZIP export and `localStorage` history.

## How We Built It & How We Use Firebase AI Logic

Everything runs client-side with **Firebase Hosting**, **Firebase App Check (`reCAPTCHA Enterprise`, `useLimitedUseAppCheckTokens: true`)**, and **`firebase/ai`** (`GoogleAIBackend`):

- **`InferenceMode.ONLY_ON_DEVICE`**:
  - Entity extraction (`maskModel` in `src/infra/firebase.ts`, `src/features/masking/mask.ts`) — strictly on-device so raw contracts can never fall back to the cloud.
  - Low/unknown-confidence clause classification (`createClassifyModel(contractType)` in `src/infra/firebase.ts`, `src/features/analysis/classify.ts`) with contract-pack-specific JSON schemas.
  - Reverse-hybrid verification (`askDeviceModel` in `src/infra/firebase.ts`, `src/features/analysis/agentTools.ts`) answering structured `YES`/`NO`/`UNCLEAR` checks over local raw clauses.
  - Direct on-device Strict review fallback (`createStrictOnDeviceModel`) when cloud calls fail or time out.
- **`InferenceMode.ONLY_IN_CLOUD`**:
  - Multi-turn tool-calling agent (`createAgentModel` in `src/infra/firebase.ts`, `src/features/analysis/agent.ts`) using `gemini-3.5-flash-lite` (with 1st-call 429/timeout switch to `gemini-4-hydrogen`) and `thinkingConfig.thinkingLevel`.
- **`InferenceMode.PREFER_IN_CLOUD`**:
  - Used for Strict one-shot SCR review when no tool verification is required and the SCR fits the cross-platform on-device token budget, automatically falling back to Gemini Nano on network/fetch errors.

All prompts, schemas, masking rules, injection patterns, token budgets, and contract packs live in `shared/` as a single source of truth designed for cross-platform expansion (Web → Android → iOS).

## Challenges We Ran Into

- **Preventing Cloud Model Hallucinations & Playbook Echoing**: Early tests showed lightweight cloud models copying playbook remedies into issue descriptions or hallucinating issues on uninspected clauses. We separated playbook remedies from cloud prompts and built a deterministic `verifyReview` gate (`src/features/analysis/verify.ts`) that checks every claim against the local `PrivacyReceipt`.
- **SDK Async Download & Timeout Edge Cases**: Inspecting `@firebase/ai` revealed that `initializeDeviceModel()` starts Chrome's Nano download without awaiting completion, and `AbortError` timeouts bypass `PREFER_IN_CLOUD` fallback. We added `prepareOnDeviceModels` (`LanguageModel.availability()` polling) and explicit app-level fallback to `createStrictOnDeviceModel`.
- **Real-Contract Precision Over Toy Demos**: Running `npm run eval` on **1,117 real public contracts** (ContractNLI + CUAD) uncovered false-positive prompt injections (`78 → 0`), over-redacted years (`9,772 → 0`), and oversized clauses (`147 → 4` above 4 KB), letting us tune rules rigorously without guessing.

## Accomplishments That We're Proud Of

- **0 / 1,117** prompt-injection false positives across ContractNLI + CUAD
- **78.9% → 0.6%** party-name leakage on the CUAD test split from the deterministic masking safety net alone (before Nano even runs)
- **20 / 20 (100%)** pass rate on adversarial Verifier & Canary leak invariants
- **44 unit test files / 370 tests** passing (`npm run verify`)
- Graceful degradation: users on machines without Gemini Nano can still run the full **Topics only** review end-to-end with 0 bytes of raw contract wording sent online.

## What We Learned

- Hybrid AI is strongest when **the privacy boundary itself** is modeled as a hybrid tool contract (`ask_device` + Gatekeeper + Verifier), rather than a simple online/offline switch.
- Evaluating deterministic + on-device components against large real-world corpora (1,117 contracts) catches edge cases that synthetic samples never expose.

## What's Next

- Native **Android** (Gemini Nano via ML Kit Prompt API) and **iOS** (Apple Foundation Models) clients reusing the `shared/` rule & pack definitions
- Additional Contract Packs (Employment, Lease, Software License, Freelance)
- Remote Config–managed cloud model selection and optional encrypted cloud sync

---

## Built During the Submission Period

Built from scratch during the `#BuildHybridAI 2026` submission window (initial commit Nov 13, 2026).

## Try It Out

- **Live Demo**: `<ADD_FIREBASE_HOSTING_URL>` *(Desktop Chrome 148+ recommended for on-device Gemini Nano; other browsers automatically run in Topics-only Strict mode)*
- **Source Code**: `<ADD_PUBLIC_GITHUB_REPO_URL>`
- **Demo Video**: `<ADD_YOUTUBE_URL>`

