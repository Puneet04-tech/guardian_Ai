import React, { useState } from "react";
import {
  ArrowRight,
  Bot,
  Bug,
  Cpu,
  DollarSign,
  FileCode2,
  GitCommit,
  GitPullRequest,
  Network,
  Play,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Target,
  Timer,
  Lock,
  X,
} from "lucide-react";
import AutoscanManager from "./AutoscanManager";
import { countLabel } from "../lib/format";
import { EngineType } from "../types";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  meta?: string;
  footer?: React.ReactNode;
  children?: React.ReactNode;
};

const Modal: React.FC<ModalProps> = ({ open, onClose, title, meta, footer, children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col border border-line-2 bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-ink-1">{title}</h4>
            {meta && <p className="mono-label mt-0.5 truncate">{meta}</p>}
          </div>
          <button onClick={onClose} className="btn btn-quiet px-2" aria-label="Close dialog">
            <X size={15} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
};

const EngineRow = ({
  index,
  icon: Icon,
  name,
  note,
  engine,
  onSelect,
}: {
  key?: React.Key;
  index: string;
  icon: any;
  name: string;
  note: string;
  engine: EngineType;
  onSelect?: (engine: EngineType) => void;
}) => (
  <button
    onClick={() => onSelect?.(engine)}
    className="group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2"
  >
    <span className="w-6 shrink-0 font-mono text-[10px] tabular-nums text-ink-3">{index}</span>
    <Icon size={14} className="shrink-0 text-ink-3 group-hover:text-amber-500" />
    <span className="min-w-0 flex-1 truncate text-[13px] text-ink-2 group-hover:text-ink-1">{name}</span>
    <span className="hidden shrink-0 truncate text-[11px] text-ink-3 sm:block">{note}</span>
    <ArrowRight
      size={13}
      className="shrink-0 text-transparent transition-colors group-hover:text-amber-500"
      aria-hidden="true"
    />
  </button>
);

const AgentDashboard = (props: any) => {
  const runtime = props?.runtime as { provider?: string; model?: string } | null | undefined;
  const hasModel = Boolean(runtime?.provider && runtime.provider !== "none");
  const runtimeLabel = hasModel ? `${runtime?.provider} · ${runtime?.model}` : "local engine";
  const [repoUrl, setRepoUrl] = useState("");
  React.useEffect(() => {
    if (props && props.repoUrl) setRepoUrl(props.repoUrl);
  }, [props && props.repoUrl]);

  const [agentMode, setAgentMode] = useState<string>(props?.agentMode === "autonomous" ? "autonomous" : "manual");
  const [autoscanOpen, setAutoscanOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  React.useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const [autofixLoading, setAutofixLoading] = useState(false);
  const [autofixResults, setAutofixResults] = useState<{ path: string; updatedContent: string; summary?: string }[] | null>(null);
  const [autofixModalOpen, setAutofixModalOpen] = useState(false);
  const [autofixError, setAutofixError] = useState<string | null>(null);
  const [prLoading, setPrLoading] = useState(false);
  const [prUrl, setPrUrl] = useState<string | null>(null);
  const [prModalOpen, setPrModalOpen] = useState(false);
  const [prOptionsOpen, setPrOptionsOpen] = useState(false);
  const [prBase, setPrBase] = useState<string>("");
  const [prTitleInput, setPrTitleInput] = useState<string>("");
  const [prBodyInput, setPrBodyInput] = useState<string>("");
  const [prError, setPrError] = useState<string | null>(null);

  const runAutofixDryRun = async () => {
    if (!repoUrl) return alert("Please enter a repository URL first.");
    try {
      setAutofixLoading(true);
      setAutofixResults(null);
      setAutofixError(null);
      const res = await fetch("/api/autofix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl, dryRun: true }),
      });
      if (!res.ok) {
        const t = await res.text();
        throw new Error(t || "Server error");
      }
      const data = await res.json();
      setAutofixResults(data.edits || []);
      setAutofixModalOpen(true);
    } catch (e: any) {
      console.error("Autofix failed", e);
      setAutofixError(e.message || String(e));
      setAutofixModalOpen(true);
    } finally {
      setAutofixLoading(false);
    }
  };

  const downloadEdits = () => {
    if (!autofixResults) return;
    const zip = autofixResults.map((e) => `--- ${e.path} ---\n${e.updatedContent}\n\n`).join("\n");
    const blob = new Blob([zip], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "autofix-results.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const openPrOptions = () => {
    if (!repoUrl) return alert("Please enter a repository URL first.");
    setPrError(null);
    setPrBase("");
    setPrTitleInput(`GuardianAI: Automated Fixes ${new Date().toISOString().split("T")[0]}`);
    setPrBodyInput("Proposed fixes generated by GuardianAI autonomous patch generator.");
    setPrOptionsOpen(true);
  };

  const createPr = async () => {
    try {
      setPrLoading(true);
      setPrUrl(null);
      setPrError(null);
      const body: any = { repoUrl, dryRun: false };
      if (prTitleInput) body.prTitle = prTitleInput;
      if (prBodyInput) body.prBody = prBodyInput;
      if (prBase) body.prBase = prBase;
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(text || "Server error");
      let data: any = {};
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
      const pr = data.pr || data;
      const url = pr?.html_url || pr?.url || null;
      if (url) {
        setPrUrl(url);
        setPrOptionsOpen(false);
        setPrModalOpen(true);
      } else {
        setPrError("The scan completed but no pull-request URL was returned. Check the server log.");
      }
    } catch (e: any) {
      console.error("Create PR failed", e);
      setPrError(e.message || String(e));
    } finally {
      setPrLoading(false);
    }
  };

  const createPrFromEdits = async () => {
    if (!autofixResults) return;
    try {
      const res = await fetch("/api/autofix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl, edits: autofixResults }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      const url = data.html_url || data.pr?.html_url || null;
      if (url) {
        setAutofixModalOpen(false);
        setPrUrl(url);
        setPrModalOpen(true);
      } else {
        setAutofixError("No pull-request URL returned. " + JSON.stringify(data).slice(0, 200));
      }
    } catch (err: any) {
      setAutofixError(err.message || String(err));
    }
  };

  const scanned = Boolean(props?.isAgentActive);

  return (
    <div className="space-y-4">
      {/* identity strip */}
      <section className="panel">
        <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <p className="mono-label">workspace</p>
            <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-ink-1 sm:text-[22px]">
              Security operations
            </h1>
            <p className="mt-1 truncate font-mono text-xs text-ink-3">
              {repoUrl.replace("https://github.com/", "") || "no repository selected"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="chip">
              <span className={`h-1.5 w-1.5 rounded-full ${scanned ? "bg-amber-500" : "bg-green-400"}`} />
              {scanned ? "scanning" : "engine idle"}
            </span>
            <span className="chip">{agentMode === "autonomous" ? "autonomous" : "manual"}</span>
            <span className="chip" title="Configured model provider">{runtimeLabel}</span>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* new analysis */}
        <section className="panel lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
            <h2 className="text-[13px] font-semibold text-ink-1">New analysis</h2>
            <span className="mono-label">github · public</span>
          </div>

          <div className="px-4 py-4 sm:px-5">
            <label htmlFor="dash-repo-url" className="mono-label block">
              repository url
            </label>
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <input
                id="dash-repo-url"
                type="url"
                inputMode="url"
                className="field font-mono sm:flex-1"
                placeholder="https://github.com/owner/repo"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && props?.onAnalyze?.(repoUrl)}
              />
              <button
                onClick={() => props?.onAnalyze?.(repoUrl)}
                disabled={!repoUrl}
                className="btn btn-primary h-9 sm:w-28"
              >
                Analyze <ArrowRight size={14} />
              </button>
            </div>

            <div className="mt-4">
              <span className="mono-label">scan mode</span>
              <div className="mt-1.5 grid grid-cols-2 gap-px border border-line bg-line">
                <button
                  onClick={() => setAgentMode("manual")}
                  aria-pressed={agentMode === "manual"}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs transition-colors ${
                    agentMode === "manual" ? "bg-surface-3 text-ink-1" : "bg-canvas text-ink-3 hover:text-ink-1"
                  }`}
                >
                  <Play size={12} /> Manual
                </button>
                <button
                  onClick={() => setAgentMode("autonomous")}
                  aria-pressed={agentMode === "autonomous"}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs transition-colors ${
                    agentMode === "autonomous" ? "bg-surface-3 text-ink-1" : "bg-canvas text-ink-3 hover:text-ink-1"
                  }`}
                >
                  <Timer size={12} /> Autonomous 24/7
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-3">
                Manual mode runs a single pass. Autonomous mode re-scans on an interval and records every patch it
                proposes.
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <button onClick={runAutofixDryRun} disabled={!repoUrl || autofixLoading} className="btn">
                <FileCode2 size={14} />
                {autofixLoading ? "Running dry run…" : "Autofix dry run"}
              </button>
              <button onClick={openPrOptions} disabled={!repoUrl || prLoading} className="btn btn-quiet">
                <GitPullRequest size={14} />
                {prLoading ? "Creating…" : "Create PR"}
              </button>
              <button onClick={() => setAutoscanOpen(true)} className="btn btn-quiet">
                <Cpu size={14} /> Autoscan
              </button>
            </div>
          </div>
        </section>

        {/* agent status */}
        <section className="panel lg:col-span-5">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
            <h2 className="text-[13px] font-semibold text-ink-1">Agent status</h2>
            <ShieldCheck size={14} className="text-green-400" />
          </div>

          <div className="px-4 py-4 sm:px-5">
            <div className="flex items-baseline gap-2">
              <span className="metric text-2xl font-semibold text-ink-1">
                {agentMode === "autonomous" ? "Monitoring" : "Ready"}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-3">
              {agentMode === "autonomous"
                ? `Re-scanning every ${props?.nextScanIn ?? 0} minutes.`
                : "Idle until the next manual pass."}
            </p>

            <dl className="mt-4 divide-y divide-line border-t border-line text-xs">
              {[
                ["last scan", props?.totalScansToday ? currentTime.toLocaleTimeString() : "never"],
                ["scans today", String(props?.totalScansToday ?? 0)],
                ["interval", `${props?.nextScanIn ?? 0}m`],
                ["runtime", hasModel ? String(runtime?.provider) : "local engine"],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3 py-1.5">
                  <dt className="text-ink-3">{label}</dt>
                  <dd className="metric text-ink-2">{value}</dd>
                </div>
              ))}
            </dl>

            <p className="mt-3 text-[11px] leading-relaxed text-ink-3">
              {hasModel
                ? `Pattern rules run locally. Model calls use ${runtimeLabel} through the server proxy.`
                : "Local engine only. Pattern rules run here. Set GROQ_API_KEY, GEMINI_API_KEY or Vertex AI env vars in .env.local to add model review."}
            </p>
          </div>
        </section>
      </div>

      {/* engine index */}
      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 className="text-[13px] font-semibold text-ink-1">Engines</h2>
          <span className="mono-label">10 available</span>
        </div>
        <div className="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0">
          <div className="divide-y divide-line sm:border-r sm:border-line">
            {[
              { icon: Target, name: "ThreatHunter", note: "owasp top 10", engine: EngineType.THREATHUNTER },
              { icon: Lock, name: "SecureVault", note: "secrets & keys", engine: EngineType.SECUREVAULT },
              { icon: Shield, name: "PenTest", note: "exploit checks", engine: EngineType.PENTEST },
              { icon: GitCommit, name: "DevDNA", note: "commit history", engine: EngineType.DEVDNA },
              { icon: Bug, name: "BugPredictor", note: "defect risk", engine: EngineType.BUGPREDICTOR },
            ].map((e, i) => (
              <EngineRow
                key={e.name}
                index={String(i + 1).padStart(2, "0")}
                icon={e.icon}
                name={e.name}
                note={e.note}
                engine={e.engine}
                onSelect={props?.onSelectEngine}
              />
            ))}
          </div>
          <div className="divide-y divide-line">
            {[
              { icon: ShieldAlert, name: "ArchGuard", note: "design review", engine: EngineType.ARCHGUARD },
              { icon: DollarSign, name: "CloudCost", note: "infra spend", engine: EngineType.CLOUDCOST },
              { icon: Network, name: "DataLineage", note: "schema flow", engine: EngineType.DATALINEAGE },
              { icon: Bot, name: "Agent console", note: "automation", engine: EngineType.AGENT },
            ].map((e, i) => (
              <EngineRow
                key={e.name}
                index={String(i + 6).padStart(2, "0")}
                icon={e.icon}
                name={e.name}
                note={e.note}
                engine={e.engine}
                onSelect={props?.onSelectEngine}
              />
            ))}
          </div>
        </div>
      </section>

      <p className="mono-label pt-1">
        genai hackathon mumbai · cybersecurity track · guardianai v1.0
      </p>

      {/* autofix results */}
      <Modal
        open={autofixModalOpen}
        onClose={() => setAutofixModalOpen(false)}
        title="Proposed autofix edits"
        meta={autofixResults ? `${countLabel(autofixResults.length, "file")} · dry run` : "dry run"}
        footer={
          autofixResults && autofixResults.length > 0 ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button onClick={downloadEdits} className="btn btn-quiet">
                Download edits
              </button>
              <button onClick={createPrFromEdits} className="btn btn-primary">
                <GitPullRequest size={14} /> Open pull request
              </button>
            </div>
          ) : null
        }
      >
        {autofixError && (
          <div className="border border-red-700/60 bg-red-950/30 px-3 py-2 text-xs text-red-200">
            {autofixError}
          </div>
        )}
        {!autofixError && (!autofixResults || autofixResults.length === 0) && (
          <div className="border border-dashed border-line px-4 py-8 text-center">
            <p className="text-xs text-ink-3">No edits were proposed for this repository.</p>
          </div>
        )}
        {autofixResults && autofixResults.length > 0 && (
          <div className="space-y-3">
            {autofixResults.map((e, i) => (
              <div key={i} className="border border-line">
                <div className="flex flex-col gap-1 border-b border-line bg-surface-2 px-3 py-2 sm:flex-row sm:items-baseline sm:justify-between">
                  <span className="break-all font-mono text-xs text-ink-1">{e.path}</span>
                  <span className="text-[11px] text-ink-3">{e.summary}</span>
                </div>
                <pre className="max-h-64 overflow-auto bg-canvas p-3 text-[11px] leading-relaxed text-ink-2">
                  {e.updatedContent.substring(0, 800)}
                </pre>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* pr options */}
      <Modal
        open={prOptionsOpen}
        onClose={() => setPrOptionsOpen(false)}
        title="Create pull request"
        meta="review before opening"
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button onClick={() => setPrOptionsOpen(false)} className="btn btn-quiet">
              Cancel
            </button>
            <button onClick={createPr} disabled={prLoading} className="btn btn-primary">
              {prLoading ? "Creating…" : "Confirm create PR"}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="mono-label">repository</label>
              <input disabled value={repoUrl} className="field mt-1 font-mono text-xs" />
            </div>
            <div className="min-w-0">
              <label className="mono-label">base branch (optional)</label>
              <input
                value={prBase}
                onChange={(e) => setPrBase(e.target.value)}
                placeholder="main"
                className="field mt-1 font-mono text-xs"
              />
            </div>
          </div>
          <div>
            <label className="mono-label">pr title</label>
            <input
              value={prTitleInput}
              onChange={(e) => setPrTitleInput(e.target.value)}
              className="field mt-1"
            />
          </div>
          <div>
            <label className="mono-label">pr body</label>
            <textarea
              value={prBodyInput}
              onChange={(e) => setPrBodyInput(e.target.value)}
              rows={4}
              className="field mt-1"
            />
          </div>
          <p className="text-[11px] leading-relaxed text-ink-3">
            The server needs <code className="font-mono text-ink-2">AUTO_PR</code> and a configured{" "}
            <code className="font-mono text-ink-2">GITHUB_TOKEN</code> to open pull requests.
          </p>
          {prError && (
            <div className="border border-red-700/60 bg-red-950/30 px-3 py-2 text-xs break-words text-red-200">
              {prError}
            </div>
          )}
        </div>
      </Modal>

      {/* pr created */}
      <Modal
        open={prModalOpen}
        onClose={() => setPrModalOpen(false)}
        title="Pull request created"
        footer={
          prUrl ? (
            <div className="flex justify-end gap-2">
              <button
                onClick={() => navigator.clipboard?.writeText(prUrl || "")}
                className="btn btn-quiet"
              >
                Copy link
              </button>
              <button onClick={() => setPrModalOpen(false)} className="btn btn-primary">
                Done
              </button>
            </div>
          ) : null
        }
      >
        {prUrl ? (
          <div className="space-y-3">
            <p className="text-xs text-ink-2">The patch set was pushed and a pull request opened.</p>
            <a
              href={prUrl}
              target="_blank"
              rel="noreferrer"
              className="block break-words border border-line bg-canvas p-2 font-mono text-[11px] text-amber-500 underline underline-offset-2"
            >
              {prUrl}
            </a>
          </div>
        ) : (
          <p className="text-xs text-ink-3">No PR URL available.</p>
        )}
      </Modal>

      <AutoscanManager open={autoscanOpen} onClose={() => setAutoscanOpen(false)} />
    </div>
  );
};

export default AgentDashboard;
