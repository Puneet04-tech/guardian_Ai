# GuardianAI — Judge Handout (One Page)

Date: 2025-12-24

---

## Project Summary
GuardianAI is an autonomous AI security engineer that detects vulnerabilities, generates secure patches, and creates GitHub PRs — safely and audibly. Key technologies: Google ADK (orchestration), Vertex AI & Gemini 2.5 Flash (analysis), React+TS frontend, Express server with server-side keys.

---

## Key Features (short)
- Continuous monitoring (Cloud Scheduler / ADK) and webhook-triggered scans
- 100+ local vulnerability patterns (OWASP Top 10 + advanced logic checks)
- Gemini 2.5 Flash for patch generation, with optional gcloud CLI fallback
- **Dry-Run** preview of proposed edits before PR creation (safety-first)
- **Demo fallback** when Gemini quota exhausted — simulated edits that are persisted
- Patch persistence for audit: JSON per patch + ZIP export (`/api/patches` & `/api/patches/download-zip`)
- Judge artifacts: downloadable patch JSONs, ZIP, and presentation PDF

---

## Demo Checklist (3–5 minute flow)
1. Open the app (http://localhost:5173 or deployed URL)
2. Paste a public GitHub repo URL and click **Analyze** (show analysis steps)
3. Click **Create PR** → Click **Dry Run** (preview edits under "Proposed Edits")
4. Inspect edits, then click **Confirm Create PR** (if quota blocked, choose "Use Demo Edits")
5. Open the PR link shown in the PR modal (copy link) and then open **View Patches** → Download JSON + Download ZIP
6. Show `presentation/GuardianAI-presentation.pdf` or `presentation/fresh-presentation.html` as judge-ready slides

---

## What to look for (Evaluation criteria)
- Safety: Dry-Run preview exists and Confirm is disabled if no edits
- Traceability: Each generated edit is persisted and downloadable
- Autonomy: ADK + Vertex deployment / deploy script is available
- Robustness: Demo fallback and CLI fallback present for quota conditions

---

## Quick commands (local demo)
```bash
# Start frontend & server locally
npm install
npm run dev
# Dry-run (example via curl)
curl -s -X POST http://localhost:4002/scan -H 'Content-Type: application/json' -d '{"repoUrl":"https://github.com/githubtraining/hellogitworld","dryRun":true}' | jq
# List patches
curl http://localhost:4002/patches | jq
```

---

## Proof & Artifacts
- Presentation PDF: `presentation/GuardianAI-presentation.pdf`
- Patch list & downloads: `GET /api/patches`, `GET /api/patches/:id/download`, `GET /api/patches/download-zip`

---

Contact: AI Security Force — Show the PR, patched file contents, and patch JSON as immutable proof.

(One page printable — keep as single PDF or print from Markdown viewer.)
