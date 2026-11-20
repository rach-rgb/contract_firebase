# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

## Project

NDA contract-analysis web app that runs a hybrid agent directly from the client through Firebase AI Logic (no custom backend). On-device rules and Gemini Nano split clauses, mask sensitive entities, and produce a Structured Clause Representation (SCR); Cloud Gemini runs a multi-turn function-calling loop over the SCR and calls browser-local tools guarded by a Gatekeeper.

Stack, inference modes, on-device limits, data flow and platform expansion: [docs/architecture.md](docs/architecture.md). Requirements and MVP scope: [docs/requirements.md](docs/requirements.md). Index of all design documents: [docs/README.md](docs/README.md). Record new design decisions in `docs/` before building on them.

## Hard rules

- Masking must run in on-device-only mode. Never use a mode that can fall back to the cloud — it would send the raw contract off the device.
- Regex-only masked text must never be sent to the cloud without on-device model masking or explicit user Marker review. When the on-device model is unavailable, enforce Strict mode (SCR-only).
- Raw text and the placeholder↔original mapping stay in browser memory only; never send them to Gemini Cloud, Firestore, or Storage. All outbound cloud requests and tool responses must pass through the local Gatekeeper.
- Size on-device requests to the cross-platform budget, not the Web limit ([docs/architecture.md](docs/architecture.md#플랫폼-확장-android--ios)). Say "on-device model" in requirements, not a specific model name.
- Masking rules, entity types, prompts, schemas, and token budgets live in `shared/` as the single source for all platforms. Model names belong in Remote Config (a constant in the Web MVP).
- Contracts are sensitive: never commit real contract documents or `.env`.
- Firebase AI Logic usage (provisioning, model naming, structured output, App Check): follow `.claude/skills/firebase-ai-logic-basics`. Use only current model names listed in the [Firebase model docs](https://firebase.google.com/docs/ai-logic/models).

## Language

- UI text and LLM responses are English-first. System prompts must instruct the model to answer in English regardless of the contract's language, unless a requirement says otherwise.
- UI wording follows [docs/ui-glossary.md](docs/ui-glossary.md): no developer terms (SCR, ask_device, step names, masking, placeholder, Strict/Standard, "AI on this device") on screen; say "on this device" / "online". Shared phrases live in `src/core/uiText.ts`.
- Documents in `docs/` are written in Korean.
- Pull request titles and descriptions are written in Korean.

## Repository layout

- `src/` — application source, by role: `app/` (root component, `useWorkflow` hook + `workflowReducer` stage transitions), `features/{setup,upload,masking,analysis,history}/` (screens + their logic), `core/` (shared types, placeholders, chunking, labels), `components/` (shared UI), `infra/` (Firebase, config, model-call port, `debug/`), `styles/`. Import across folders with the `@/` alias.
- `shared/` — platform-independent rules, prompts, schemas, budgets.
- `android/` — native Android app (Kotlin + Compose; `:app` + pure-Kotlin `:core`). Reads `shared/` at build time. Design: [docs/android.md](docs/android.md).
- `test/` — Vitest tests mirroring `src/` (e.g. `src/infra/firebase.ts` → `test/infra/…`).
- `docs/` — design documents. `samples/` — fictional sample NDAs only.
- `.env.example` — template for local config; copy to `.env` (git-ignored).
- `.claude/skills/`, `.agents/skills/`, `.kiro/`, `skills-lock.json` — installed third-party agent skills; do not edit by hand.
- Environment setup (venv, CLIs): [README.md](README.md).

## Coding rules

- Place `import` statements at the top of the file, ordered: built-in packages, external packages, internal modules.
- Do not keep legacy code alive with conditional branches or re-exports; migrate callers and remove the old path.
- Do not add shallow abstractions in anticipation of future extension.
- Declare constants at the top of the file.
- Move shared types and constants into common files.
- Define each magic string, contract-analysis constant (severity, confidence, perspective, sentinel codes such as `NONE`/`DOCUMENT`), and type in exactly one place; import it everywhere else instead of retyping the literal or restating the union. Per-contract-type values live in the ContractPack JSON, not repeated in code or schemas.
- Split files by feature. Keep files small by reusing common UI components, validation functions, and parsing functions instead of duplicating them.
- Manage configuration values through environment variables (`.env`; document each in `.env.example`).
- Components: keep state and event logic in a `use*` hook and rendering in small prop-driven components; consider splitting a component past ~150 lines.
- One responsibility per file. Logic used by several screens (e.g. severity sorting) lives in `core/`, not in one feature's file.
- Multi-step flows that change several states together use `useReducer`: define every transition as a named action in a pure reducer and test it. Hooks only dispatch.
- Async runs carry a run id; dispatch results through one guard (`send(id, action)`) so abandoned runs are ignored, instead of scattering `id !== run.current` checks.
- Refactors keep behavior unchanged: split `test/` to mirror the new `src/` files, fix path mentions in `docs/`, then run `npm run verify` and check UI changes (effects, popovers) in the dev server.

## Testing & formatting

- Tests: `npm test` (watch: `npm run test:watch`); mock the Firebase module when testing code that imports it.
- Formatting: `npm run format` to fix, `npm run format:check` to verify.
- Run the app with `npm run dev` and open it in Chrome (`http://localhost:5173`). Do not add `.claude/launch.json` or use the built-in preview browser.
- A Husky `pre-push` hook runs `npm run verify` (format check + tests) and aborts the push on failure. Do not bypass it with `--no-verify`.
