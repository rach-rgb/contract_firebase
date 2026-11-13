# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

NDA contract-analysis web app that calls Gemini directly from the client through **Firebase AI Logic** hybrid inference (no custom backend). Flow: Gemini Nano masks sensitive info on-device → masked text is analyzed by cloud Gemini → on cloud failure, fall back to a reduced on-device analysis. The repo is at the scaffolding stage: no application source, build tooling, or tests exist yet. Decided stack (Vite + TS + React, Firebase Hosting/Auth/App Check/Remote Config, optional Firestore, no Storage) is in `docs/architecture.md`; record further decisions in `docs/` before building on them.

Hard rules from the design:
- Masking must use `InferenceMode.ONLY_ON_DEVICE` — never `PREFER_ON_DEVICE`, which sends the raw contract to the cloud when Nano is unavailable.
- Raw text and the placeholder↔original mapping stay in browser memory only; never send them to Gemini Cloud, Firestore, or Storage.
- On-device limits: desktop Chrome 139+, SDK ≥ 12.5.0, text/JPEG/PNG input only (no PDF — extract text with pdfjs), 9,216 tokens, single-turn.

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
