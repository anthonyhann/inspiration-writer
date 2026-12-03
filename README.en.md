<p align="center">
  <img src="./packages/design/assets/mark.svg" width="72" alt="Inspiration Writer" />
</p>

<h1 align="center">Inspiration Writer</h1>

<p align="center"><b>From a single idea to a publish-ready article or spoken script.</b><br />A local-first AI workspace for creators: capture, draft, review, schedule.</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-0.1.0-111?style=flat-square" />
  <img alt="macOS + Web" src="https://img.shields.io/badge/macOS%20%2B%20Web-desktop-111?style=flat-square" />
  <img alt="Node 24" src="https://img.shields.io/badge/Node.js-24-111?style=flat-square" />
  <a href="./LICENSE"><img alt="FSL-1.1-MIT" src="https://img.shields.io/badge/license-FSL--1.1--MIT-111?style=flat-square" /></a>
  <a href="./README.md">中文</a>
</p>

> **Version 0.1.0** focuses on three things: **inspiration → content production → scheduling**. The goal is not to make AI write more, but to make models produce **usable, high-quality drafts** for articles and short-form spoken scripts.

## Why

Most AI writing tools stop at "an answer": complete-looking, fluent, and still requiring a full rewrite. What creators actually need is:

- A clear brief before writing: who it is for, what it solves, why it is credible, and where it may fail.
- An automatic check for empty claims, repetition, unsupported facts, and AI cadence.
- Targeted repairs that only touch the bad sentences instead of rewriting the whole draft every round.
- Model choice and local data ownership, without being locked into one API.

Inspiration Writer turns this into a local workbench: you make the judgment calls, the model executes, and a quality gate blocks anything that is not publishable.

## What v0.1.0 does

| Area | Capability |
|---|---|
| **Inspiration** | Quick capture of text, quotes, links, images, and videos; canvas, tile, and list views; canvas drag/zoom; inbox; search, type filters, sorting |
| **Content** | Board and table views; status filters; drag to change status; open the writing studio |
| **Studio** | Article or video script; writing style; angle and focus; optional opening line; script duration; image and shot planning; writing-skill toggles; SSE streaming |
| **Quality system** | Local 100-point checks, four-perspective review panel, information-density checks, paragraph-level targeted repair; keep the better version only |
| **Schedule** | Monthly calendar; channel filters; create schedule entries; drag to reschedule; reopen content production |
| **Settings** | Local agent/CLI discovery; multiple BYOK profiles; per-purpose model routing; default writing skills; account and security; appearance; backup/restore; update check |

**Not in this version**: automatic publishing, channel finalization, publishing center, video editing, analytics, account ledgers, template library, cloud sync, or an MCP server. See the roadmap below.

## Content pipeline

```text
Idea + format + style + angle + opening + duration
        │
        ▼
1. Strategy: reader situation / one core judgment / evidence plan / counterpoint / emotional arc
        │
        ▼
2. Draft: fact pass → style pass (streaming)
        │
        ▼
3. Local quality gate: 100-point scale, pass at 85; facts, empty claims, AI cadence, platform fit
        │
        ├── fail / below threshold
        ▼
4. Review panel: hook, spoken feel, freshness, structure, evidence
        │
        ▼
5. Density check: new-information ratio, repetition, empty transitions, long-sentence ratio, chars/second
        │
        ▼
6. Paragraph-level repair: original quote → replacement; unique match only, whole-draft replacement rejected
        │
        ▼
7. Re-score; adopt only if the ranking improves
        │
        ▼
Publish-ready article or spoken script
```

### Method: one needle, three proofs, five beats

- **One needle**: one refutable core judgment that explains a concrete phenomenon.
- **Three proofs**: scene evidence, factual evidence, and counterpoints/boundaries. Do not invent numbers, people, or first-hand experience.
- **Five beats**: hook → tension → turn → payoff → action. Every beat must add something new.

The app ships with **14 writing skills** covering structure, hooks, style, visuals, and review. Skills are executable constraints injected into planning and drafting prompts, not decorative tags.

## Quality and A/B results

- Test date: 2026-12-03
- Topic: **Why installing 20 AI tools still does not make your work faster**
- Baseline: the same Claude Code CLI, one-shot output vs the full workbench pipeline
- Blind review: local Qwen Code CLI with randomized candidates

| Format | Workbench fair score | Local agent | Blind review workbench / agent | Workbench time | Agent time |
| --- | ---: | ---: | ---: | ---: | ---: |
| Article | 82 (internal 89) | 81 | **8.7 / 8.6** | 151.8s | 28.5s |
| 60s script | 74 (internal 83) | 70 | **8.8 / 7.6** | 214.4s | 19.9s |

**Honest conclusions:**

- The workbench leads in both formats, but the fair score has not reached 85 yet. We do not claim stable high quality.
- The main advantages are specificity, information density, structure, and review coverage.
- The main gaps are latency, review-panel JSON stability, and script repairs still operating on paragraphs instead of shots.
- Next priorities: retry failed panel calls, repair scripts shot by shot, and prioritize credibility/hook fixes over more review rounds.

Full methodology and reproduction:

- [Content quality system](./docs/CONTENT-QUALITY-SYSTEM.md)
- [A/B results](./docs/CONTENT-AB-RESULTS-2026-12-03.md)
- [Content skill development plan](./docs/CONTENT-SKILL-DEV-PLAN.md)

```bash
pnpm benchmark:content
```

> The benchmark calls a locally logged-in agent and may take several minutes and incur model cost. Results are written to `benchmark-output/`, which is not committed.

## Quick start

### Requirements

- macOS 13+ / Linux for development
- Node.js >= 24
- pnpm 11.28.5 (pinned in `packageManager`)

### Development

```bash
pnpm install
pnpm dev          # Hono :7380 + Vite :5173
pnpm dev:desktop  # in another terminal; Electron loads Vite
```

Open `http://localhost:5173` and create a local account with any valid email and a password of at least 8 characters. The email is only a local account identifier; no verification email is sent in this version. Account data and content stay on this machine.

### Test and build

```bash
pnpm test         # core / adapters / channels / server
pnpm typecheck
pnpm build        # Web + Electron main process
```

Current baseline: **59 tests pass**, `typecheck` and `build` pass.

### Desktop

```bash
pnpm --filter @iw/web build
pnpm --filter @iw/desktop build
pnpm --filter @iw/desktop start
```

Packaging, signing, notarization, and update configuration are documented in [docs/RELEASE.md](./docs/RELEASE.md). Signing/notarization requires an Apple Developer account. The update-check entry is wired, but `build.publish` must point to the real release host before shipping.

## Model connections

Settings → Model connections supports two families:

### 1. Local agents and CLIs

| Type | Support |
|---|---|
| Local gateway | Magpie (`~/.config/magpie/gateway.json`, default `127.0.0.1:3425/v1`) |
| CLI | Codex CLI, Claude Code CLI, Qwen Code CLI, Cursor Agent CLI |
| Local inference | Ollama, LM Studio, llama.cpp |
| Custom | Any stdin → stdout local command |
| Scheduler | Multica is detected but is not a direct model runtime |

Status is reported honestly: available, not running, not installed, needs a key, or not directly usable.

### 2. Remote APIs (multiple BYOK profiles)

- Save multiple profiles: name, base URL, model, API key.
- OpenAI-compatible endpoints are supported; common Volcengine Ark, DeepSeek, and OpenAI URLs get the correct version path automatically.
- Keys are written only to the local `data/secrets.json` file (0600) and returned to the UI as masks.
- Bind different runtimes or API profiles to "outline", "write", "proofread", and "summary / topics".

If a model is unavailable, the app falls back to a local structural draft and marks it **degraded** instead of pretending it succeeded.

More: [Local model and CLI providers](./docs/LOCAL-MODEL-PROVIDERS.md).

## Data and privacy

- Content, accounts, sessions, schedules, and timelines live in local SQLite.
- Passwords are scrypt-hashed; sessions stay local.
- API keys are stored only in a local 0600 file and never enter the frontend or logs.
- Backup and export run locally and are never uploaded.
- No telemetry, no cloud sync, and no official hosted quota dependency in this version.

Data locations:

- Web development: `apps/server/data/`
- Desktop: Electron `userData/data/`

## Architecture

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
```

Core rules:

1. **Single write entry**: every content change goes through the ops DSL and lands on a timeline with undo.
2. **Whitelisted model output**: unknown ops, fields, and out-of-range values are rejected.
3. **Facts separated from prose**: strategy, fact card, and draft are distinct layers.
4. **Keep only the better version**: repaired drafts are re-scored and adopted only if the ranking improves.
5. **Local first**: keys, content, and backups never leave the machine.

## Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Local server + web |
| `pnpm dev:desktop` | Electron development mode |
| `pnpm test` | All tests |
| `pnpm typecheck` | Type-check the workspace |
| `pnpm build` | Build web + Electron |
| `pnpm benchmark:content` | Content-quality A/B benchmark |
| `pnpm --filter @iw/desktop dist:mac:unsigned` | Unsigned macOS package for internal testing |

## Docs

- [Focused scope](./docs/FOCUSED-SCOPE.md)
- [Content quality system](./docs/CONTENT-QUALITY-SYSTEM.md)
- [Content A/B results](./docs/CONTENT-AB-RESULTS-2026-12-03.md)
- [Content skill development plan](./docs/CONTENT-SKILL-DEV-PLAN.md)
- [Competitive analysis](./docs/COMPETITIVE-ANALYSIS.md)
- [Local model and CLI providers](./docs/LOCAL-MODEL-PROVIDERS.md)
- [Runbook](./docs/RUNBOOK.md)
- [macOS release](./docs/RELEASE.md)
- [Frontend fidelity rules](./docs/FRONTEND-FIDELITY.md)
- [Long-term vision and full scope](./docs/自媒体工作台-UI-原型/PLAN.md)

## Roadmap

| Stage | Focus |
|---|---|
| **v0.1.x** | Stabilize the current pipeline; retry failed panel JSON; shot-level script repair; stronger credibility and hook gates |
| **v0.2** | Image/cover generation and image settings; finer model routing; draft comparison; push fair quality above 85 |
| **v0.3** | Channel finalization, validation gates, scheduling and manual publishing loop; export package |
| **Later** | Editing/storyboards, analytics, account ledgers, templates, MCP / multiple harnesses, Windows, optional cloud sync |

## Open source and license

- License: **FSL-1.1-MIT** ([LICENSE](./LICENSE)). Source-available; competing commercial use is not permitted. Each release converts to MIT after two years.
- Contributing: [CONTRIBUTING.md](./CONTRIBUTING.md).
- Code of conduct: [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
- Security: [SECURITY.md](./SECURITY.md).
- Changelog: [CHANGELOG.md](./CHANGELOG.md).

### Clean-room notice

This is an independent implementation. `dsh-media-desk` (MIT) is used only as architectural and feature-spec reference. `moka` and `dbskill` are product-spec references only. No competitor code, prompt text, or visual assets are copied. MIT/Apache dependencies do not change this project's own license.

If this project helps you, a Star, an Issue, or a PR is welcome.
