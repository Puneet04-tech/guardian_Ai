# Reproducible Evaluation Results

Every metric below comes from commands committed to this repository. No numbers
are mocked or cherry-picked.

---

## 1. Deterministic Security Scanner Benchmark

**Command:** `npm run eval` (add `--json` for machine-readable output)  
**Dataset:** 32 paired synthetic cases (`evals/dataset.ts`): 16 vulnerable + 16 clean hard-negative controls across 8 categories (`sqli`, `cmdi`, `code-exec`, `xss`, `path-ssrf`, `secrets`, `crypto`, `config`).

| Metric | Initial run | After `path-traversal` rule fix |
|---|---:|---:|
| True Positives / False Negatives | 15 / 1 | 16 / 0 |
| False Positives / True Negatives | 0 / 16 | 0 / 16 |
| Precision | 100.0% | **100.0%** |
| Recall | 93.8% | **100.0%** |
| F1 Score | 96.8% | **100.0%** |
| False Positive Rate | 0.0% | **0.0%** |
| Closed-loop patch verification | 16/16 (100.0%) | **16/16 (100.0%)** |
| Mean scan latency | 0.73 ms/file | 1.82 ms/file |

**What changed:** the initial run caught a real false negative in `path-traversal`
(`fs.readFileSync('/data/' + req.query.file, 'utf8')`). Updating the rule in
`engine/rules.ts` closed the gap without introducing false positives on
`path.basename(...)`.

---

## 2. Live LLM Self-Repair Benchmark (`pass@1` vs `pass@3`)

**Command:** `npm run eval:llm -- --limit 16 --max-attempts 3`  
**Requires:** `GROQ_API_KEY` (or `GEMINI_API_KEY` / Vertex ADC) in `.env.local`.  
**Pipeline:** Zod schema validation → structural safety guards → TypeScript AST syntax check → scanner re-run → bounded feedback-guided self-repair (`server/autofixLoop.ts`) with automatic 3-model 429 failover (`server/llm.ts`).

| Stage | Schema-valid @1 | Verified Fixes | Wilson 95% CI | Mean Attempts |
|---|---:|---:|---:|---:|
| Before `json_object` parsing fix (`n=6`) | 0/6 (0.0%) | 0/6 (0.0%) | 0.0%–39.0% | 1.00 |
| Single-shot `pass@1` (`n=16`) | **16/16 (100.0%)** | **14/16 (87.5%)** | **64.0%–96.5%** | 1.00 |
| Self-repair `pass@3` (`n=16`) | 16/16 (100.0%) | **16/16 (100.0%)** | **80.6%–100.0%** | **1.13** |

**Observability & Cost (`server/telemetry.ts`, 18 total LLM calls):**
- **Latency (per call):** `p50 = 814 ms` | `p95 = 2000 ms` | `p99 = 2000 ms` | `mean = 966 ms`
- **Tokens / case:** `~204 in / ~134 out`
- **Estimated cost (blended public pricing):** `$0.001625` total (`~$0.000090 / call`)
- **Model failover exercised live:** `{"openai/gpt-oss-120b": 11, "openai/gpt-oss-20b": 7}`
- **Self-repaired on attempt 2 (`PASS@2`):** `xss-innerhtml-vuln`, `xss-dangerously-vuln`

*Note on variance:* Wilson 95% confidence intervals are reported intentionally
because `n=16` is a small live regression suite; a single failure moves the point
estimate by `6.25%`.

---

## 3. Local RAG Retrieval Benchmark (TF-IDF + Cosine)

**Command:** `npm run eval:rag` (`engine/rag.ts`, `evals/ragEval.ts`)  
Indexes all **45** built-in rules and file checks with CWE/OWASP mappings and
remediation guidance.

| Metric | Score (`n=30` queries) | Wilson 95% CI |
|---|---:|---:|
| Recall@1 | **28/30 (93.3%)** | **78.7%–98.2%** |
| Recall@3 | **29/30 (96.7%)** | **83.3%–99.4%** |
| MRR (Mean Reciprocal Rank) | **0.950** | — |

Served live via `POST /api/rag` and optionally injected into `POST /api/gemini`
when `rag: true`.

### Design tradeoff: Why TF-IDF over dense embeddings?
- **Corpus size & vocabulary:** 45 curated security rules where exact identifiers
  (`CWE-89`, `dangerouslySetInnerHTML`, `rejectUnauthorized`, `readFileSync`)
  carry high signal. Lexical TF-IDF + cosine beats small dense models on exact
  API/CWE lookups and never hallucinates semantic neighbors.
- **Systems cost:** zero embedding API calls, `<1 ms` retrieval latency,
  deterministic offline CI, and full explainability (every hit shows its cosine
  score).
- **When to upgrade:** once the corpus grows past ~500 unstructured docs (runbooks,
  CVE write-ups, past PR diffs), switch to **hybrid BM25 + dense embeddings**
  with Reciprocal Rank Fusion (RRF).

---

## 4. Real-World Repository Self-Audit

**Command:** `npm run eval:real` (or `-- --dir path/to/repo`)  
Scanned this repository's own `engine/`, `server/`, and `services/` directories.

| Metric | Value |
|---|---:|
| Files / LOC | 29 files / 12,084 LOC |
| Elapsed | 449.5 ms (`15.5 ms/file`, **`26,882 LOC/sec`**) |
| Findings | 67 (`CRITICAL=8, HIGH=7, MEDIUM=52, LOW=0`) |
| Top rule triggered | `log-secret` (43 hits — motivates LLM triage) |

---

## 5. Automated Checks & Bundle Size

```bash
npm run typecheck   # tsc --noEmit -> 0 errors
npm test            # Vitest -> 6 files, 25/25 tests passed (740 ms)
npm run build       # Vite -> dist/assets/index-*.js 1,064.40 kB (318.58 kB gzip)
```

---

## Known Limitations (Honest Scope)

- The 32-case scanner benchmark and 16-case live LLM suite are **paired synthetic
  regression tests**, not full-repository SAST benchmarks (e.g., OWASP Juice Shop
  or Juliet Test Suite).
- AST taint analysis (`engine/astTaint.ts`) is **intra-file** (single-function
  and parent-scope binding propagation), not inter-procedural across modules.
- Patch verification checks **syntax diagnostics + static re-scan**, not
  sandboxed execution of the target repository's unit tests.
- RAG retrieval uses local **TF-IDF + cosine similarity** (fast, deterministic,
  zero external vector DB) rather than dense semantic embeddings.
