# GuardianAI

**Problem:** LLM-generated security patches cannot be trusted blindly — models
hallucinate file paths, truncate code, break syntax, and re-introduce the exact
vulnerability they were asked to fix.

**Approach:** GuardianAI puts the LLM *inside* a verified engineering loop:
deterministic OWASP/CWE rules + TypeScript AST taint analysis + local TF-IDF RAG
grounding + Zod schema validation + structural safety guards + **closed-loop
self-repair** (feeding AST syntax errors and re-scan findings back to the model)
with automatic 3-model 429 failover and full latency/cost observability.

**Result:** On a live 16-case Groq benchmark, single-shot **`pass@1` is 14/16
(87.5%)** and closed-loop self-repair **`pass@3` reaches 16/16 (100.0%)** at
**1.13 mean attempts**, **p50 = 814 ms**, **p95 = 2000 ms**, and
**~$0.00009/call** — with **96.7% Recall@3 (MRR 0.950, n=30)** on the local RAG index
and **26,882 LOC/sec** deterministic scan throughput. See
[RESULTS.md](RESULTS.md) for exact commands and Wilson 95% confidence intervals,
and [docs/engineering-stories.md](docs/engineering-stories.md) for STAR-format
debugging write-ups.

Built for the GenAI Hackathon Mumbai 2025 (CyberSecurity track) by team
AI Security Force, and expanded into a production-structured Applied AI
engineering project.

---

## Why it is different

- **Local engine first.** 40+ pattern rules, file checks, entropy-based secret
  detection, taint paths and OWASP mapping run with no API key. The app still
  gives useful results offline or when a model quota runs out.
- **Safe auto-patch path.** Model-proposed edits are strictly validated with
  Zod, checked by safety guards (path allowlist, traversal block, shrink check),
  and **closed-loop verified** via TypeScript AST syntax checking + scanner
  re-run before any PR can be opened.
- **AST-based taint analysis.** For JS/TS files, `engine/astTaint.ts` uses the
  TypeScript compiler API (`ts.createSourceFile`) to track tainted bindings
  through assignments and destructuring and resolve true enclosing route
  handlers, with a regex window fallback for other languages.
- **Measured evaluation suite.** `npm run eval` runs a 32-case labeled benchmark
  (16 vulnerable + 16 paired clean controls across 8 CWE categories) measuring
  Precision, Recall, F1, FPR, latency, and closed-loop patch verification rate.
- **Coherent scoring.** One posture rule (`lib/posture.ts`) derives the threat
  level from the score and finding counts, so the dashboard, reports and engine
  views never contradict each other.
- **No secrets in the browser.** Keys are read only by the Express API. The
  browser calls `/api/gemini` and `/api/github`; bundling a key is not possible.
- **Reports for real workflows.** Export findings as SARIF, Markdown, CSV, JSON
  or PDF.

---

## Features

| Area | What it does |
|---|---|
| ThreatHunter | OWASP Top 10 threat cards with CWE/OWASP IDs, exploitability and impact meters, posture dimensions |
| SecureVault | Secret detection (API keys, tokens, private keys, connection strings) with masked values |
| PenTest | Checks for SQL injection, XSS, CSRF, command injection and related classes, mapped to ASVS, GDPR, PCI-DSS, HIPAA, SOC 2 and ISO 27001 |
| DevDNA | Contributor metrics, hot spots, complexity and commit activity |
| BugPredictor | Security score, ranked bug predictions with confidence and fix hints |
| ArchGuard | Circular dependencies, layer violations, technical debt estimate |
| CloudCost | Cost breakdown by service and savings suggestions |
| DataLineage | Performance bottlenecks and an interactive D3 dependency graph |
| CodeMap | File tree, language mix, routes, symbols, imports, TODOs, architecture brief and change impact |
| Local Audit | Paste files or load a local folder (`.zip`/files) and run the same engine without GitHub |
| Reports | SARIF, Markdown, CSV, JSON and PDF export |
| Command palette | Keyboard access to every view and action |
| Autoscan | Saved repository list for repeated scans |
| Patch studio | Persisted patches, JSON/ZIP download, HMAC-signed certificates, test skeletons |
| Context reduction | Token-budgeted pipeline for large repositories, with analytics and comparison endpoints |

---

## Architecture

```
Browser (React 19 + TypeScript, Vite :3000)
  |
  |-- engine/*        deterministic scan, taint, codemap, fixes, custom rules, suppressions
  |-- lib/*           posture, report builders, snapshots, formatting
  |
  `-- /api/*  -->  Vite proxy  -->  Express API (:4002, server/autofix.ts)
                                     |-- server/llm.ts      Groq (primary) · Google optional
                                     |-- server/aiProxy.ts  /api/gemini and /api/github proxy
                                     |-- server/autofix.ts  scan, autofix, PR creation, SCA, DAST, IaC
                                     |-- server/repoAudit.ts server-side run of the local engine
                                     |-- server/patchGuard.ts validation before any file write
                                     `-- JSON stores        patches, proposals, autoscan repos
```

**Model layer.** `server/llm.ts` is the single place for model calls. **Groq is
the primary provider** and the only key you need: set `GROQ_API_KEY` in
`.env.local`. Groq uses OpenAI-compatible chat completions with a model pool
and a tokens-per-minute budget (`GROQ_TPM`) that fits your plan. Google models
are optional: `GEMINI_API_KEY` (Gemini API) and Vertex AI with Application
Default Credentials (`LLM_PROVIDER=vertex`, `GOOGLE_VERTEX_PROJECT`).
`LLM_PROVIDER` can force `groq`, `gemini` or `vertex`; the default `auto` uses
Groq first. When no provider is configured, or a provider fails, the local
engine result is used. The sidebar and Agent console show the live provider
from `/api/health`.

**Google Cloud.** The repo includes `scripts/deploy-cloudrun.sh` / `.ps1` for
Cloud Run and `deploy-agent.js` for optional GCP setup (enables APIs, service
account, Secret Manager, Cloud Function, scheduler). `deploy-agent.js` does not
create a Vertex AI reasoning engine; that part is a placeholder. See
[Known limitations](#known-limitations).

---

## Quick start

Requirements: Node.js 18+.

```bash
npm install
cp .env.example .env.local   # fill in GROQ_API_KEY and GITHUB_TOKEN
npm run dev                  # frontend :3000, API :4002
```

Open `http://localhost:3000`.

- `GROQ_API_KEY` is the one model key you need. Get one at
  https://console.groq.com/keys. `GROQ_MODEL` defaults to `openai/gpt-oss-120b`.
  Set `GROQ_TPM` to match your plan (8000 free, 250000 Developer).
- `GITHUB_TOKEN` is needed for repository fetching, SCA and PR creation. Use a
  fine-grained token with repository contents and pull request write access.
- Google models are optional and need no extra setup for the Groq path. Gemini
  API (`GEMINI_API_KEY`) or Vertex AI (`LLM_PROVIDER=vertex` with ADC) can be
  enabled later; see the table below.

Missing keys do not crash the app. AI features fall back to the local engine,
and GitHub features show an actionable error.

### Environment variables

| Variable | Purpose |
|---|---|
| `GROQ_API_KEY` | Primary model provider (recommended and sufficient) |
| `GROQ_MODEL` | Groq model id (default `openai/gpt-oss-120b`) |
| `GROQ_MODELS` | Optional comma-separated failover model pool |
| `GROQ_TPM` | Tokens-per-minute limit for the Groq plan (default 8000) |
| `LLM_PROVIDER` | Optional: `auto` (default), `groq`, `gemini` or `vertex` |
| `GEMINI_API_KEY` | Optional: Gemini API (`gemini-2.5-flash`) |
| `GOOGLE_VERTEX_PROJECT`, `GOOGLE_VERTEX_LOCATION` | Optional: Vertex AI project and region (with ADC) |
| `VERTEX_MODEL` | Optional: Vertex model id (default `gemini-2.5-flash`) |
| `GITHUB_TOKEN` | Repository read and PR write |
| `ADMIN_KEY` | Protects signing and CI endpoints (`x-admin-key` header) |
| `SIGNING_KEY` | Optional HMAC key for patch certificates |
| `AUTO_PR` | Allow PR creation without extra approval |
| `AUTOSCAN_INTERVAL_MIN`, `AUTOSCAN_REPOS` | Continuous scan settings |
| `VITE_VERTEX_PROJECT_ID`, `VITE_VERTEX_LOCATION` | Project and region for the GCP setup script (`deploy-agent.js`) |

`.env.local` is git-ignored. Never put server keys in a `VITE_` variable.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite on `:3000` and Express API on `:4002` |
| `npm run dev:server` | API server only |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript check, no emit |
| `npm test` | Vitest unit & integration suite (`tests/`) |
| `npm run eval` | Labeled 32-case security & patch-verification benchmark (`evals/`) |
| `npm run eval:json` | Same benchmark with machine-readable JSON output |
| `npm run eval:real` | Real-world repo benchmark (`--dir <path>` or self-audit default) |
| `npm run eval:llm` | Live LLM-in-the-loop autofix `pass@1`, latency & token benchmark |
| `npm run demo`, `test:context`, `validate:rocketchat`, `dashboard` | Context-reduction and analyzer CLI modes |
| `npm run deploy:agent` | GCP setup script (needs `gcloud` auth and `VITE_VERTEX_PROJECT_ID`) |
| `npm run test:gemini-cli` | Tests the optional `gcloud` model path |

---

## Auto-patch flow

1. **Analyze** a GitHub URL or local files. The local engine returns findings
   and a posture score.
2. **Generate fixes** through `/api/autofix`. The model proposes edits as JSON.
3. **Schema & closed-loop verification.** `server/patchGuard.ts` validates the
   model JSON with Zod (`PatchArraySchema`), rejects edits whose path was not
   read, paths outside the repo, empty/unchanged content, and large shrinks.
   `verifyEdits()` then parses patched JS/TS with the TypeScript compiler API
   to reject syntax breaks and re-scans `before` vs `after` to confirm findings
   decreased and no new `CRITICAL`/`HIGH` vulnerability was introduced.
4. **Dry-run & confirm** previews the verified edits, writes a branch, and opens
   a GitHub pull request (or saves the patch for download).
5. Every patch is stored in `server/patches.json`. You can inspect, download,
   sign and generate a test skeleton for it.

## Evaluation benchmark

Run `npm run eval` to reproduce the benchmark (`evals/dataset.ts` + `evals/run.ts`).
It evaluates 32 paired synthetic cases (16 vulnerable + 16 clean hard-negative
controls across 8 categories):

| Metric | Initial run | After rule fix |
|---|---:|---:|
| True Positives / False Negatives | 15 / 1 | 16 / 0 |
| False Positives / True Negatives | 0 / 16 | 0 / 16 |
| Precision | 100.0% | 100.0% |
| Recall | 93.8% | 100.0% |
| F1 Score | 96.8% | 100.0% |
| False Positive Rate | 0.0% | 0.0% |
| Closed-loop patch verification | 16/16 (100.0%) | 16/16 (100.0%) |
| Mean scan latency | 0.73 ms/file | 1.82 ms/file |

The initial benchmark caught a real false negative in `path-traversal`
(`fs.readFileSync('/data/' + req.query.file)`), which was then fixed in
`engine/rules.ts`. *Note: this is a synthetic paired regression benchmark for
unit/CI gating, not a substitute for evaluating against full real-world
vulnerable repositories (e.g., OWASP Juice Shop or Juliet).*

GitHub Actions (`.github/workflows/ci.yml`) runs `typecheck`, `test`, `eval`,
and `build` on every push and pull request.

### Live self-repair benchmark (`npm run eval:llm -- --limit 16 --max-attempts 3`)

Measured live on Groq across all 16 vulnerable cases using the bounded
verifier-feedback loop (`server/autofixLoop.ts`) with automatic 3-model 429
failover (`openai/gpt-oss-120b` → `openai/gpt-oss-20b` → `qwen/qwen3.8-27b`):

| Metric | Single-shot (`pass@1`) | Self-repair (`pass@3`) |
|---|---:|---:|
| Cases tested | 16 | 16 |
| Schema-valid JSON (Zod) | 15/16 (93.8%) | — |
| Closed-loop verified fixes | **14/16 (87.5%)** | **16/16 (100.0%)** (+2 repaired) |
| Mean attempts / case | 1.00 | **1.13** |
| Mean total latency | — | **1280 ms/case** |
| Est. tokens / case | — | 202 in / 131 out |

- **Self-repaired on attempt 2 (`PASS@2`):** `xss-dangerously-vuln` and `config-tls-vuln`.
- **Both fallback models exercised live:** `qwen/qwen3.8-27b` and `openai/gpt-oss-20b` seamlessly handled 429 rate limits mid-run.
- **Earlier parsing bug caught by live eval:** Groq's `json_object` mode returns a JSON object, and bracket-slicing inside `extractJsonArray()` previously matched `[id]` inside code strings (`0/6` → `8/8` schema-valid after parsing JSON first in `server/patchGuard.ts`).

## API overview

All browser paths use `/api`. The Vite proxy strips the prefix.

| Method | Path | Purpose |
|---|---|---|
| POST | `/scan` | Analyze a repository |
| POST | `/autofix` | Generate fix edits (`dryRun: true` previews) |
| POST | `/demo-edits` | Simulated edits for demos |
| POST | `/repo-audit` | Local engine on GitHub files |
| POST | `/sca`, `/dast`, `/iac-scan` | Dependency, dynamic and IaC checks |
| GET/POST | `/autoscan/repos` | Continuous scan repo list |
| GET | `/proposals` | Pending proposals |
| POST | `/proposals/:id/approve` | Approve and create PR |
| GET | `/patches` | List patches |
| GET | `/patches/:id`, `/patches/:id/download` | View or download one patch |
| GET | `/patches/download-all`, `/patches/download-zip` | Export all patches |
| POST | `/patches/:id/sign` | HMAC-sign a patch (admin key) |
| GET | `/patches/:id/certificate(.pdf)` | Signed certificate |
| POST | `/patches/:id/generate-tests` | Test skeleton for patched files |
| POST | `/ci/check-run` | GitHub check run (admin key) |
| POST | `/gemini` | Model proxy |
| GET/POST | `/github` | GitHub API proxy |
| GET | `/health` | Provider and key status |
| POST | `/analyze-enhanced`, `/analyze-rocketchat`, `/compare-context-reduction` | Context-reduction paths |
| GET | `/token-analytics` | Token and cost analytics |

Routes marked admin key require `x-admin-key` once `ADMIN_KEY` is set.

---

## Project structure

```
App.tsx                  Root SPA: navigation, dashboard, repo switcher, modals
components/              Views: engines, chat, codemap, local audit, reports, patches, rules
engine/                  scan.ts, rules.ts, taint.ts, fixes.ts, codemap.ts, atlas.ts, customRules.ts, suppressions.ts
lib/                     posture.ts, report.ts, snapshot.ts, format.ts
services/                geminiService.ts (analysis orchestration), githubService.ts
server/                  Express API: autofix.ts, llm.ts, aiProxy.ts, repoAudit.ts, patchGuard.ts, stores, context reduction
scripts/                 Cloud Run deploy scripts, demo PR helpers, smoke tests
docs/                    Architecture, deployment, and optional Vertex AI setup guides
theme.css, index.html    Sepia-charcoal design system and Tailwind config
```

See [docs/architecture.md](docs/architecture.md) for the full file map.

---

## Tech stack

- React 19, TypeScript 5.8, Vite 6
- Tailwind CSS (CDN config), custom CSS variables in `theme.css`
- Express 5 API server, Node 18+
- Groq OpenAI-compatible API (primary model provider)
- `@google/genai` (optional Gemini API / Vertex AI provider)
- D3 for dependency graphs, Recharts for charts
- Puppeteer for signed PDF certificates
- `ts-node` loader for server TypeScript

## Known limitations

- **Model-dependent quality.** Patch generation and natural-language review
  need a model key. Without one, only the local engine runs.
- **Google models are optional.** Groq is the primary provider. Gemini API
  and Vertex AI work as real model providers, but Vertex needs Application
  Default Credentials (`LLM_PROVIDER=vertex`). There is no ADK agent and no
  Vertex reasoning engine: `deploy-agent.js` provisions GCP resources (APIs,
  secrets, Cloud Function, Scheduler). The working runtime is the local Express
  server or Cloud Run.
- **Demo fallback.** With `DEMO_FALLBACK=true`, quota errors return simulated
  edits. They are marked as demo edits and are not model output.
- **Single-user storage.** Patches, proposals and scan lists are JSON files.
  There is no database and no user authentication. Run admin endpoints behind
  `ADMIN_KEY`.
- **Scan scope.** GitHub analysis reads the default branch up to a size limit
  (see `server/repoAudit.ts`). It is a review aid, not a replacement for a full
  SAST/DAST program.

## Documentation

- [docs/architecture.md](docs/architecture.md) - file map, commands, and API reference
- [docs/deployment.md](docs/deployment.md) - deployment guide
- [docs/vertex-ai.md](docs/vertex-ai.md) - optional Google Cloud / Vertex AI setup
