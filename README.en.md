<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/hero-dark.webp">
  <img src="./docs/assets/readme/hero-light.webp" alt="Inspiration Writer: infinite canvas, 11 demo cards, AI drafts, review panel, and scheduling" width="100%">
</picture>

<h1>Inspiration Writer</h1>

<p><b>Turn one idea into a publish-ready article or spoken script.</b></p>

<p>A local-first AI workspace for creators · inspiration → draft → review → schedule</p>

<p>
  <img alt="version" src="https://img.shields.io/badge/version-0.4.0-111?style=flat-square" />
  <a href="https://github.com/anthonyhann/inspiration-writer/releases/latest"><img alt="download macOS" src="https://img.shields.io/badge/download-macOS-111?style=flat-square" /></a>
  <a href="https://github.com/anthonyhann/inspiration-writer/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/anthonyhann/inspiration-writer/actions/workflows/ci.yml/badge.svg?branch=main" /></a>
  <a href="https://github.com/anthonyhann/inspiration-writer/releases/latest"><img alt="release" src="https://img.shields.io/github/v/release/anthonyhann/inspiration-writer?style=flat-square&color=111&label=release" /></a>
  <a href="./LICENSE"><img alt="license" src="https://img.shields.io/badge/license-FSL--1.1--MIT-111?style=flat-square" /></a>
  <a href="./README.md">中文</a>
</p>

<p>
  <a href="#-motion-preview">Motion preview</a> ·
  <a href="#-quickstart">Quickstart</a> ·
  <a href="#-how-it-works">Pipeline</a> ·
  <a href="#-quality-and-benchmark">Benchmark</a> ·
  <a href="#-layout-and-motion">Layout and motion</a> ·
  <a href="#-download-and-release">Download</a>
</p>

</div>

> **v0.4.0** focuses on three things: **inspiration → content production → scheduling**. The goal is not to make AI write more, but to produce **usable, publish-ready drafts** for articles and short spoken scripts. This release adds **AI image models, performance feedback, two-round quality sprints, and 85+ quality calibration**.

## 🎬 Motion preview

<table>
<tr>
<td width="50%">
  <img src="./docs/assets/readme/inspiration-canvas.gif" alt="Inspiration canvas: drag a card, zoom the canvas, switch to tile view" width="100%">
  <br>
  <sub><b>Inspiration canvas</b> · drag / zoom / tile view; 11 demo cards</sub>
</td>
<td width="50%">
  <img src="./docs/assets/readme/studio-generate.gif" alt="Writing studio: set angle and opening, generate a streaming draft, and reveal the quality panel" width="100%">
  <br>
  <sub><b>Writing studio</b> · angle + opening → streaming draft → quality panel</sub>
</td>
</tr>
</table>

<img src="./docs/assets/readme/schedule-drag.gif" alt="Schedule: drag a December 4 article to December 9 and see the schedule updated toast" width="100%">

<sub><b>Schedule</b> · drag from 12/4 to 12/9; status still advances in content production</sub>

<details>
<summary>See the finished draft: title, cover, body, image plan, and quality panel</summary>
<br>
<img src="./docs/assets/readme/studio-result.webp" alt="Finished draft: title, cover, body, image plan, and quality panel" width="100%">
</details>

## Why

Most AI writing tools stop at "an answer": complete-looking, fluent, and still requiring a full rewrite. What creators actually need is:

- A clear brief before writing: who it is for, what it solves, why it is credible, and where it may fail.
- An automatic check for empty claims, repetition, unsupported facts, and AI cadence.
- Targeted repairs that only touch the bad sentences instead of rewriting the whole draft every round.
- Model choice and local data ownership, without being locked into one API.

Inspiration Writer turns this into a local workbench: you make the judgment calls, the model executes, and a quality gate blocks anything that is not publishable.

## 🚀 Quickstart

### 1. Download for macOS

Open [GitHub Releases](https://github.com/anthonyhann/inspiration-writer/releases/latest) and choose:

| File | For |
|---|---|
| `InspirationWriter-0.4.0-arm64.dmg` | Apple Silicon (M1/M2/M3/M4) |
| `InspirationWriter-0.4.0-x64.dmg` | Intel Mac |
| `InspirationWriter-0.4.0-*.zip` | Auto-update package; use DMG for normal install |
| `SHA256SUMS.txt` | Download verification |

> The current build is **unsigned**. If Gatekeeper blocks the first launch, right-click the app → **Open**. Signed and notarized builds will replace this once the Apple Developer setup is ready.

### 2. Run from source

```bash
pnpm install
pnpm dev          # Hono :7380 + Vite :5173
pnpm dev:desktop  # in another terminal; Electron loads Vite
```

Open `http://localhost:5173` and create a local account with an email, a password of at least 8 characters, and a 6-digit email verification code. The default is local development mode (`IW_EMAIL_PROVIDER=console`): the code is filled into the input and written to the server log. Configure SMTP / Resend for real delivery. Account data and content still stay on this machine.

### 3. Configure email verification

```bash
cp .env.example .env

# Development: show the code in the input and server log
IW_EMAIL_PROVIDER=console

# Real delivery: choose one
# SMTP (Aliyun DirectMail SMTP / corporate mail / Resend SMTP)
IW_EMAIL_PROVIDER=smtp
IW_SMTP_HOST=smtp.example.com
IW_SMTP_PORT=465
IW_SMTP_SECURE=true
IW_SMTP_USER=no-reply@example.com
IW_SMTP_PASS=your-smtp-password
IW_EMAIL_FROM="Inspiration Writer <no-reply@example.com>"

# Or Resend
IW_EMAIL_PROVIDER=resend
RESEND_API_KEY=re_xxx
IW_EMAIL_FROM="Inspiration Writer <no-reply@example.com>"
```

`pnpm dev` loads `.env` from the repository root. The macOS desktop app reads `~/Library/Application Support/灵感写手/.env`, or use `IW_ENV_FILE=/absolute/path/.env`. Production disables the `console` provider by default. If email delivery is not configured, the registration page says so instead of pretending the code was sent. For local testing only, set `IW_ALLOW_CONSOLE_EMAIL=1` in that `.env`; never use it for public distribution.

### 4. Prompt for your AI agent

Paste this into Codex / Claude Code / Cursor / Qwen Code:

> Clone `https://github.com/anthonyhann/inspiration-writer`, read the Quickstart in README, install dependencies, run `pnpm dev`, then open `http://localhost:5173` and walk me through creating the first local account.

## ✨ What it does

Organized by what you say, not by technical modules:

| You say | It does | You get |
|---|---|---|
| "Remember this: …" | Capture an inspiration card on the canvas | A material card you will not lose |
| "Turn this into a WeChat article" | Pick format, style, angle, opening, duration | An editable draft |
| "This paragraph is empty / the hook is weak" | Review panel + density check + paragraph patches | A revision that only touches bad sentences |
| "Schedule it for next Thursday evening" | Drag it into the month calendar | A schedule entry |
| "Use my own model" | Local CLI discovery + multiple BYOK profiles | Your own account and quota |
| "I forgot my password" | Reset with an email code; other devices are signed out | A new password you can log in with |

**Not in this version**: automatic publishing, channel finalization, publishing center, video editing, analytics, account ledgers, template library, cloud sync, or an MCP server.

## 🧭 Layout and motion

The UI source of truth is [`docs/自媒体工作台-UI-原型/v2/`](./docs/自媒体工作台-UI-原型/v2/). React handles data and interaction wiring; it does not redesign the page skeleton.

| Dimension | Rule |
|---|---|
| **Layout** | 1440×900 canvas; four top-level destinations (inspiration / content / schedule / settings); inspiration is canvas-first; studio uses settings / draft / image columns; schedule uses calendar + right rail |
| **Spacing** | 4 / 8 / 12 / 16 / 20 / 24 / 32 / 48 px tokens |
| **Radius** | 18px panels, 12px cards, smaller radii for compact controls |
| **Timing** | hover 150ms; panels/drawers/toasts 220ms; one shared `cubic-bezier(.28, 0, .22, 1)` |
| **Properties** | animate `transform` / `opacity` first; avoid layout thrash |
| **Canvas** | pointer capture + camera transform; card positions persist to SQLite and restore on restart |
| **Streaming** | SSE tokens fill the draft; progress moves forward, then stops at the quality panel |
| **Schedule** | native drag/drop; the dropped slot highlights and shows "schedule updated" |
| **Reduced motion** | settings toggle + `prefers-reduced-motion` + `html[data-motion="reduced"]` |
| **Responsive** | 980px minimum desktop width; no horizontal overflow at 720px |

Motion is not decoration. It exists to explain what just changed. If an animation does not clarify a state change, it does not ship.

## 🔁 How it works

```mermaid
flowchart LR
  A[Inspiration] --> B[Strategy]
  B --> C[Fact pass]
  C --> K[Content IR blueprint]
  K --> D[Style pass]
  D --> E{Quality gate 85}
  E -->|pass| F[Publish-ready draft]
  F --> L[One draft · six channel versions]
  E -->|fail| G[Four-perspective review]
  G --> H[Density check]
  H --> I[Paragraph-level patches]
  I --> J[Re-score]
  J --> E
```

### Method: one needle, three proofs, five beats

- **One needle**: one refutable core judgment that explains a concrete phenomenon.
- **Three proofs**: scene evidence, factual evidence, and counterpoints/boundaries. Do not invent numbers, people, or first-hand experience.
- **Five beats**: hook → tension → turn → payoff → action. Every beat must add something new.

The app ships with **14 writing skills** covering structure, hooks, style, visuals, and review. Skills are executable constraints injected into planning and drafting prompts, not decorative tags.

## 📈 Quality and benchmark

### How we tested

- Date: 2026-12-04
- Topic: **Why installing 20 AI tools still does not make your work faster**
- Baseline: the same Claude Code CLI, one-shot output vs the full workbench pipeline
- Sample: 1 topic × 2 formats (article / 60s script). **This is directional evidence, not a leaderboard.**

| Format | Workbench production score | Fair score | Local agent fair score | Blind review |
| --- | ---: | ---: | ---: | --- |
| Article | **92 (passed)** | 84 | 80 | API judge 429, incomplete |
| 60s script | **92 (passed)** | 84 | 81 | API judge 429, incomplete |

**Honest conclusions:**

- The production quality gate passes 85; the fair A/B score is 84, still 4/3 points above the local agent but 1 point below the fair 85 target.
- The advantage comes from Content IR, two-round targeted repair, title/hook candidates, and factual-discipline cleanup.
- The gaps are fair-score calibration, independent judge stability, and multi-model sample size.
- Next priorities: improve the Codex script path, collect more real performance feedback, and run multi-model repeated benchmarks rather than more review rounds.

Multi-model retest: Claude workbench 84/84 fair vs agent 80/81; Codex 80/81 vs agent 78/83 (the agent wins the script). See [multi-model results](./docs/CONTENT-AB-MULTIMODEL-2026-12-05.md).

Reproduce: `pnpm benchmark:content` · Data: [A/B results](./docs/CONTENT-AB-RESULTS-2026-12-04.md) · Method: [content quality system](./docs/CONTENT-QUALITY-SYSTEM.md)

## 🧠 Model connections

Settings → Model connections supports two families:

| Type | Support |
|---|---|
| Local gateway | Magpie (`~/.config/magpie/gateway.json`, default `127.0.0.1:3425/v1`) |
| CLI | Codex CLI, Claude Code CLI, Qwen Code CLI, Cursor Agent CLI |
| Local inference | Ollama, LM Studio, llama.cpp |
| Custom | Any stdin → stdout local command |
| Scheduler | Multica is detected but is not a direct model runtime |

Remote API profiles support multiple BYOK entries, OpenAI-compatible endpoints, masked keys, and per-purpose routing for outline / write / proofread / summary. Keys live only in a local 0600 file.

Image models have a separate BYOK configuration: Base URL + image model + key, calling an OpenAI-compatible `/images/generations` endpoint. Generated covers and inline images are stored locally under `data/files/generated/` and survive reloads; without an image model, the app keeps using local SVG variants.

If a model is unavailable, the app falls back to a local structural draft and marks it **degraded** instead of pretending it succeeded.

## 🔒 Data and privacy

- Content, accounts, sessions, schedules, and timelines live in local SQLite.
- Passwords are scrypt-hashed; sessions stay local.
- Registration codes only verify email ownership; the email service never receives content, passwords, or model keys.
- API keys are stored only in a local 0600 file and never enter the frontend or logs.
- Backup and export run locally and are never uploaded.
- No telemetry, no cloud sync, and no official hosted quota dependency in this version.

## 🏗 Architecture

```text
apps/
  desktop/   Electron main process; starts the local server and serves the web build
  server/    Hono + SQLite; REST + SSE; single write entry
  web/       React 19 + Vite; prototype-aligned interaction layer
  landing/   Static intro / waitlist page
packages/
  core/      ops DSL + Timeline; pure TS, no IO
  shared/    domain types, quality scoring, density checks, patches, writing skills
  adapters/  OpenAI-compatible / local CLI / mock adapters and prompts
  channels/  channel profiles and validation gates
  design/    design tokens, component CSS, brand mark
scripts/
  ab-content-benchmark.mjs   reproducible workbench vs local-agent benchmark
  ab-content-multimodel.mjs  multi-runtime benchmark orchestrator
```

Core rules:

1. **Single write entry**: every content change goes through the ops DSL and lands on a timeline with undo.
2. **Whitelisted model output**: unknown ops, fields, and out-of-range values are rejected.
3. **Facts separated from prose**: strategy, fact card, and draft are distinct layers.
4. **Keep only the better version**: repaired drafts are re-scored and adopted only if the ranking improves.
5. **Local first**: keys, content, and backups never leave the machine.

## 📦 Download and release

- Download: [GitHub Releases](https://github.com/anthonyhann/inspiration-writer/releases/latest)
- Release flow: push a `v*` tag → GitHub Actions builds DMG + ZIP on a macOS runner → uploads `latest-mac.yml` and `SHA256SUMS.txt` → creates/updates the Release.
- Local packaging: `pnpm release:mac` (unsigned) or `pnpm release:mac:signed` (requires an Apple Developer certificate).
- Version check: `pnpm release:check v0.4.0`.

Auto-update needs the ZIP and `latest-mac.yml`. Do not enable auto-update for unsigned builds; wait for signing/notarization.

## ⚠️ When not to use it

- You need **one-click publishing to ten platforms**: this version stops at scheduling.
- You need **team collaboration / cloud sync**: this is local-first and single-machine.
- You do not want to configure a model or local CLI: there is no official hosted quota.
- You need **long-form video editing / final cuts**: only scripts and shot planning are in scope today.

## 🗺 Roadmap

| Stage | Focus |
|---|---|
| **v0.1.x** | Stabilize the pipeline; retry failed panel JSON; shot-level script repair; draft comparison and generation manifest |
| **v0.2** | Content IR; title/hook/CTA matrix; content skeleton in the studio; generation reliability |
| **v0.3** | One draft, six channel versions; per-platform validation; publishing package export |
| **v0.4** | AI image models (BYOK); local cover/image generation with PNG/SVG export; performance feedback; two-round quality sprint and 85+ calibration |
| **Later** | Editing/storyboards, analytics, account ledgers, templates, MCP / multiple harnesses, Windows, optional cloud sync |

## 📚 Docs

- [Focused scope](./docs/FOCUSED-SCOPE.md)
- [Content quality system](./docs/CONTENT-QUALITY-SYSTEM.md)
- [Content A/B results (2026-12-04)](./docs/CONTENT-AB-RESULTS-2026-12-04.md)
- [Multi-model A/B (2026-12-05)](./docs/CONTENT-AB-MULTIMODEL-2026-12-05.md)
- [Content skill development plan](./docs/CONTENT-SKILL-DEV-PLAN.md)
- [Competitive analysis](./docs/COMPETITIVE-ANALYSIS.md)
- [Local model and CLI providers](./docs/LOCAL-MODEL-PROVIDERS.md)
- [Image model integration (BYOK)](./docs/IMAGE-GENERATION.md)
- [Runbook](./docs/RUNBOOK.md)
- [macOS release](./docs/RELEASE.md)
- [Frontend fidelity rules](./docs/FRONTEND-FIDELITY.md)
- [Long-term vision and full scope](./docs/自媒体工作台-UI-原型/PLAN.md)
- [llms.txt](./llms.txt) — project summary and install prompt for AI agents

## 🤝 Open source and license

- License: **FSL-1.1-MIT** ([LICENSE](./LICENSE)). Source-available; competing commercial use is not permitted. Each release converts to MIT after two years.
- Contributing: [CONTRIBUTING.md](./CONTRIBUTING.md).
- Code of conduct: [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
- Security: [SECURITY.md](./SECURITY.md).
- Changelog: [CHANGELOG.md](./CHANGELOG.md).

### About the author

This project is maintained by an independent developer who publishes content every day. It started as a fix for one writer's own workflow: **you make the judgment calls, the model executes, and the quality gate blocks anything that is not publishable.**

If it saves you one rewrite, a Star, an Issue, or a PR is welcome.

### Clean-room notice

This is an independent implementation. `dsh-media-desk` (MIT) is used only as architectural and feature-spec reference. `moka` and `dbskill` are product-spec references only. No competitor code, prompt text, or visual assets are copied. MIT/Apache dependencies do not change this project's own license.
