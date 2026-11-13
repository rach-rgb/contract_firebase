# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

NDA contract-analysis web app that calls Gemini directly from the client through **Firebase AI Logic** hybrid inference (no custom backend). Flow: Gemini Nano masks sensitive info on-device → masked text is analyzed by cloud Gemini → on cloud failure, fall back to a reduced on-device analysis. The repo is at the scaffolding stage: no application source, build tooling, or tests exist yet. Decided stack (Vite + TS + React, Firebase Hosting/Auth/App Check/Remote Config, optional Firestore, no Storage) is in `docs/architecture.md`; record further decisions in `docs/` before building on them.

Hard rules from the design:

- Masking must use `InferenceMode.ONLY_ON_DEVICE` — never `PREFER_ON_DEVICE`, which sends the raw contract to the cloud when Nano is unavailable.
- Raw text and the placeholder↔original mapping stay in browser memory only; never send them to Gemini Cloud, Firestore, or Storage.
- On-device limits (Web): desktop Chrome 139+, SDK ≥ 12.5.0, text/JPEG/PNG input only (no PDF — extract text with pdfjs), 9,216 tokens, single-turn.
- Design for Android → iOS later (see "플랫폼 확장" in `docs/architecture.md`): size on-device requests to the cross-platform budget (≈3,000 input tokens incl. prompt, ≤256 output tokens), not the Web limit. iOS on-device is Apple Foundation Models, not Gemini Nano — say "on-device model" in requirements.
- Masking regexes, entity types, prompts, schemas, and token budgets live in `shared/` as the single source for all platforms; don't hardcode them in platform code. Model names go in Remote Config (constant in the Web MVP).

## Repository layout

- `docs/` — design documents (Korean): `requirements.md`, `architecture.md`, `data-model.md`, `prompts.md`; index in `docs/README.md`. Keep them updated as design decisions are made.
- `.env.example` — template for local config (Firebase web config, AI Logic backend/model, App Check keys). Copy to `.env`; `.env` is git-ignored.
- `venv/` — Python virtual environment (git-ignored). Create/activate:
  ```bash
  py -m venv venv            # already created
  source venv/Scripts/activate   # Git Bash; PowerShell: .\venv\Scripts\Activate.ps1
  ```
- `.claude/skills/`, `.agents/skills/`, `.kiro/`, `skills-lock.json` — installed `firebase/agent-skills` (same skills mirrored for several agents). Third-party; do not edit by hand.

## Firebase AI Logic rules (from the installed `firebase-ai-logic-basics` skill)

- Provisioning is mandatory and separate from client config files: run `npx -y firebase-tools@latest init ailogic` from a directory containing `firebase.json`, otherwise calls fail with `PERMISSION_DENIED`. Check the active project first with `npx -y firebase-tools@latest projects:list`.
- Default to the Gemini Developer API backend; use the Vertex/Agent Platform backend only if required (needs Blaze plan).
- Use only current Gemini 3+ model names (check https://firebase.google.com/docs/ai-logic/models). Do not use Gemini 1.x/2.x names — they are deprecated/shut down.
- Contract files (PDF/images) can be sent as inline data with a MIME type; inline data over ~20 MB causes HTTP 413 — put large files in Cloud Storage for Firebase and pass the URL.
- Use structured output (JSON schema) for analysis results; protect the app with Firebase App Check.
- Platform-specific code patterns: `.claude/skills/firebase-ai-logic-basics/references/usage_patterns_web.md`.

## Conventions

- Contracts are sensitive data: never commit real contract documents or `.env`; restrict access via Auth + Security Rules + App Check.
- Language: UI text and LLM responses are **English-first** — all user-facing strings (labels, buttons, messages, errors) and Gemini output (analysis results, summaries) default to English. System prompts must explicitly instruct the model to respond in English regardless of the contract's language, unless a requirement says otherwise.
- Design documents in `docs/` are written in **Korean**.

## Testing & formatting

- Unit tests: Vitest (`npm test`, watch with `npm run test:watch`); test files are `test/**/*.test.ts`. Mock `src/lib/firebase` when testing code that imports it.
- Formatter: Prettier (`npm run format` to fix, `npm run format:check` to verify). Config in `.prettierrc.json`, exclusions in `.prettierignore`.
- `git push` always runs `npm run verify` (format check + tests) via a Husky `pre-push` hook (`.husky/pre-push`); the push is aborted if either fails. Hooks are installed by `npm install` (`prepare` script). Don't bypass with `--no-verify`.
