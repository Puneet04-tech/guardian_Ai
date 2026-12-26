# 🗂️ GuardianAI - Project Structure

> This file lists what is actually in the repository. Commands and ports below match `package.json` and `vite.config.ts`.

```
guardian_Ai-main/
│
├── 📁 App.tsx                        # Root SPA: sidebar nav, 9 engines, PR/patch modals
├── 📁 components/                    # Presentation layer (React)
│   ├── AgentDashboard.tsx            # Autoscan + autofix dashboard, dry-run edit preview
│   ├── AutoscanManager.tsx           # Repo list for continuous scanning
│   ├── Chat.tsx                      # AI security consultant chat
│   ├── EngineViews.tsx               # DevDNA, BugPredictor, ArchGuard, CloudCost, DataLineage
│   ├── GeminiCliHelp.tsx             # gcloud CLI setup help
│   ├── LineageGraph.tsx              # D3 force-directed dependency graph
│   ├── PatchList.tsx                 # Patch browser with JSON / ZIP download
│   └── SecurityEngines.tsx           # ThreatHunter, SecureVault, PenTest views
│
├── 📁 services/                      # Browser-side logic
│   ├── geminiService.ts              # Local 100+ pattern engine + Gemini call + fallback
│   └── githubService.ts              # GitHub repository/file helpers
│
├── 📁 server/                        # Express API (port 4002)
│   ├── autofix.ts                    # Entry point: all routes, patch generation, PR creation
│   ├── geminiServer.ts               # Server-side Gemini fix generation
│   ├── enhancedGeminiServer.ts       # Gemini + context-reduction analysis
│   ├── contextReduction.ts           # Context reduction algorithms
│   ├── contextReductionRoutes.ts     # /context-reduction routes
│   ├── contextReductionTests.ts      # Self-check for the context reduction engine
│   ├── intelligentChunking.ts        # File chunking for large repositories
│   ├── performanceTracker.ts         # Analysis timing metrics
│   ├── rocketChatAnalyzer.ts         # Rocket.Chat scale analyzer
│   ├── contextCache.ts               # Cached analysis context
│   ├── autoscanStore.ts              # Persists autoscan repo list (server/autoscan.json)
│   ├── patchStore.ts                 # Persists patches (server/patches.json)
│   ├── proposalStore.ts              # Persists proposals awaiting approval
│   ├── patches.json                  # Runtime patch storage (generated)
│   └── demo.ts                       # CLI: demo | test | validate | dashboard
│
├── 📁 scripts/                       # Ops and demo helpers
│   ├── test-gemini-cli.js            # CLI-path smoke test (npm run test:gemini-cli)
│   ├── deploy-cloudrun.sh / .ps1     # Cloud Run deployment
│   ├── demo-pr.sh / .ps1             # Demo PR flow
│   ├── generate-presentation-pdf.js  # Presentation → PDF
│   ├── generate-single-pdf.js        # Combined deck → single PDF
│   ├── svg-to-png.js                 # Slide asset conversion
│   └── generate_tts.ps1 / list_voices.ps1  # Narration audio
│
├── 📁 presentation/                  # 11-slide deck (HTML + PDF), script, assets, narration
├── 🎬 Media (root)                   # guardian_pitch.mp4 / .srt, slides.mp4, voice.wav
├── 📁 slides/                        # Slide sources
├── 📁 scratch/                       # Ad-hoc manual test scripts (not wired into npm scripts)
├── 📁 docs/                          # Hackathon and feature write-ups, judge handout
│
├── 🧩 Core files
│   ├── index.html                    # HTML shell (Tailwind CDN + theme config)
│   ├── index.tsx                     # React entry point
│   ├── types.ts                      # Shared type definitions
│   ├── constants.ts                  # Sample data / constants
│   ├── animations.css                # Keyframes and utility animations
│   ├── vite.config.ts                # Vite: port 3000, /api → localhost:4002 proxy
│   ├── tsconfig.json                 # TypeScript config (no strict mode, no emit)
│   ├── metadata.json                 # App metadata
│   ├── package.json                  # Scripts and dependencies
│   ├── .env.example                  # Environment template (copy to .env.local)
│   └── deploy-agent.js               # GCP setup: APIs, Secret Manager, Cloud Function, Scheduler
│
└── 📁 dist/                          # `npm run build` output (git-ignored)
```

---

## 🏗️ Runtime Architecture

```
Browser (React SPA, Vite dev server :3000)
   │
   ├─ services/geminiService.ts ── local regex engine (100+ patterns, works offline)
   │
   └─ fetch('/api/…') ── Vite proxy ── Express :4002 (server/autofix.ts)
                                          ├── GitHub API   (repo files, PRs, check runs)
                                          ├── Gemini 2.5 Flash (fix generation / analysis)
                                          └── JSON stores  (patches, proposals, autoscan list)
```

The Gemini key is read server-side; the browser never receives it. On HTTP 429 or any
API error the analysis falls back to the local pattern engine instead of failing.

---

## 🚀 Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Vite (`:3000`) + Express API (`:4002`) together |
| `npm run dev:server` | Express API only |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` over app, components, services, server |
| `npm run deploy:agent` | GCP setup script (needs `gcloud` auth + `VITE_VERTEX_PROJECT_ID`) |
| `npm run demo` / `test:context` / `validate:rocketchat` / `dashboard` | `server/demo.ts` CLI modes |
| `npm run test:gemini-cli` | Exercises the optional gcloud CLI model path |

**Ports:** frontend `3000`, backend `4002`. The `/api` prefix is stripped by the Vite proxy,
so browser calls `/api/patches` reach `/patches` on the Express server.

---

## 🔑 Environment (`.env.local`)

```env
GEMINI_API_KEY=…                 # server-side model key (VITE_GEMINI_API_KEY also accepted)
GITHUB_TOKEN=…                   # server-side repo/PR token (VITE_GITHUB_TOKEN also accepted)
VITE_VERTEX_PROJECT_ID=…         # used by deploy-agent.js
VITE_VERTEX_LOCATION=us-central1
ADMIN_KEY=…                      # optional: protects signing / CI endpoints (x-admin-key header)
SIGNING_KEY=…                    # optional: HMAC key for patch certificates
DEMO_FALLBACK=true               # optional: simulated edits when the quota is exhausted
```

`.env.local` is git-ignored and must never be committed.

---

## 📊 HTTP API (Express, `:4002`; browser path is prefixed with `/api`)

| Method | Path | Purpose |
|---|---|---|
| POST | `/scan` | Analyze a repository (Gemini + local patterns) |
| POST | `/autofix` | Generate fix edits (`dryRun: true` for preview) |
| POST | `/demo-edits` | Simulated edits for demos |
| GET/POST | `/autoscan/repos` | Read/write the continuous-scan repo list |
| GET | `/proposals` | List proposals awaiting approval |
| POST | `/proposals/:id/approve` | Approve a proposal (creates the PR when `GITHUB_TOKEN` is set) |
| GET | `/patches` | List persisted patches |
| GET | `/patches/:id` | Fetch one patch |
| GET | `/patches/:id/download` | Download one patch as JSON |
| GET | `/patches/download-all` | Download all patches as JSON |
| GET | `/patches/download-zip` | Download patches as ZIP (`?ids=…` optional) |
| POST | `/patches/:id/sign` | HMAC-sign a patch (admin key) |
| GET | `/patches/:id/certificate` | Signed certificate as JSON |
| GET | `/patches/:id/certificate.pdf` | Signed PDF certificate (requires the Puppeteer Chromium download: `npx puppeteer browsers install chrome`) |
| POST | `/patches/:id/generate-tests` | Jest test skeleton for patched files |
| POST | `/sca` | Dependency/version + license check |
| POST | `/dast` | Dynamic application security test against a running endpoint |
| POST | `/iac-scan` | Infrastructure-as-code scan (Terraform, CloudFormation, k8s) |
| POST | `/ci/check-run` | GitHub Check Run (needs `GITHUB_TOKEN`, admin key) |
| POST | `/analyze-enhanced` | Gemini analysis with context reduction |
| POST | `/analyze-rocketchat` | Rocket.Chat-specific analysis preset |
| POST | `/compare-context-reduction` | Runs both paths and reports the token/cost delta |
| GET | `/token-analytics` | Token, cost and quota analytics |
| POST | `/configure-context-reduction` | Context reduction tuning parameters |

Routes marked *admin key* require `x-admin-key` (or `?adminKey=`) once `ADMIN_KEY` is set;
with no `ADMIN_KEY` configured they are open and log a warning (development default).
All paths above are the **browser** paths — the Vite proxy strips the `/api` prefix, so
`/api/token-analytics` on `:3000` reaches `/token-analytics` on `:4002`.

---

## ✅ Verified state

- `npm run typecheck` → 0 errors
- `npm run build` → successful production build
- `npm run dev` → frontend answers on `:3000`, `/api/patches` proxies to `:4002`

**Demo note:** `deploy-agent.js` performs real `gcloud` calls, but it does not create a
Vertex AI reasoning engine — that step is a placeholder. The functional agent path for a
demo is the local server (`npm run dev:server`).
