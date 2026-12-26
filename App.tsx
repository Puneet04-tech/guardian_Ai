import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutDashboard, 
  GitCommit, 
  Bug, 
  ShieldAlert, 
  DollarSign, 
  Network, 
  MessageSquare,
  Menu,
  X,
  Github,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Cloud,
  Lock,
  Target,
  Shield,
  Sparkles,
  Zap,
  Bot,
  Play,
  Pause,
  Timer,
  Rocket,
  Cpu,
  FileText,
  FileCode2,
  Activity,
  ChevronDown,
  Copy,
  Check,
  Command as CommandIcon
} from 'lucide-react';
import { EngineType, AnalysisResult } from './types';
import { DevDNAView, BugPredictorView, ArchGuardView, CloudCostView, DataLineageView } from './components/EngineViews';
import { ThreatHunterView, SecureVaultView, PenTestView } from './components/SecurityEngines';
import { Chat } from './components/Chat';
import ContextReduction from './components/ContextReduction';
import AgentDashboard from './components/AgentDashboard';
import GeminiCliHelp from './components/GeminiCliHelp';
import PatchList from './components/PatchList';
import ReportExport from './components/ReportExport';
import LocalAudit from './components/LocalAudit';
import HealthPanel from './components/HealthPanel';
import CommandPalette, { type PaletteAction } from './components/CommandPalette';
import { analyzeRepository } from './services/geminiService';
import { saveSnapshot } from './lib/snapshot';
import { clampScore, deriveThreatLevel, threatLevelLabel, threatLevelSev } from './lib/posture';

const ENGINE_LABELS: Partial<Record<EngineType, string>> = {
  [EngineType.DASHBOARD]: 'Dashboard',
  [EngineType.THREATHUNTER]: 'ThreatHunter',
  [EngineType.SECUREVAULT]: 'SecureVault',
  [EngineType.PENTEST]: 'PenTest',
  [EngineType.DEVDNA]: 'DevDNA',
  [EngineType.BUGPREDICTOR]: 'BugPredictor',
  [EngineType.ARCHGUARD]: 'ArchGuard',
  [EngineType.CLOUDCOST]: 'CloudCost',
  [EngineType.DATALINEAGE]: 'DataLineage',
  [EngineType.LOCALAUDIT]: 'Local audit',
  [EngineType.AGENT]: 'Agent console',
};

/** Interactive pill switch for the agent / manual mode. */
const ModePill = ({
  mode,
  onChange,
}: {
  mode: 'manual' | 'autonomous';
  onChange: (mode: 'manual' | 'autonomous') => void;
}) => (
  <div
    className="flex items-center gap-0.5 rounded-full border border-line-2 bg-canvas p-0.5"
    role="group"
    aria-label="Agent mode"
  >
    {(['manual', 'autonomous'] as const).map((item) => {
      const active = mode === item;
      return (
        <button
          key={item}
          type="button"
          onClick={() => onChange(item)}
          aria-pressed={active}
          title={item === 'manual' ? 'Single pass on demand' : 'Autonomous 24/7 re-scanning'}
          className={`flex-1 rounded-full px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.1em] transition-colors ${
            active
              ? 'bg-amber-500 text-[#1b1611]'
              : 'text-ink-3 hover:bg-surface-2 hover:text-ink-1'
          }`}
        >
          {item === 'manual' ? 'Manual' : 'Agent'}
        </button>
      );
    })}
  </div>
);

const App: React.FC = () => {
  const [activeEngine, setActiveEngine] = useState<EngineType>(EngineType.DASHBOARD);
  const [isChatOpen, setIsChatOpen] = useState(() => (typeof window === 'undefined' ? true : window.innerWidth >= 1280));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showGeminiCliHelp, setShowGeminiCliHelp] = React.useState(false);
  
  // Repo Input State
  const [repoUrl, setRepoUrl] = useState('');
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [analysisData, setAnalysisData] = useState<AnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // RocketChat Analyzer State
  const [showRocketChatAnalyzer, setShowRocketChatAnalyzer] = useState(false);

  // Pull Request UI State (global so PR button is available even when analysisData exists)
  const [prOptionsOpen, setPrOptionsOpen] = useState(false);
  const [prModalOpen, setPrModalOpen] = useState(false);
  const [prLoading, setPrLoading] = useState(false);
  const [prUrl, setPrUrl] = useState<string | null>(null);
  const [prTitleInput, setPrTitleInput] = useState<string>('');
  const [prBodyInput, setPrBodyInput] = useState<string>('');
  const [prBase, setPrBase] = useState<string>('');
  // Dry-run edits preview state
  const [prEdits, setPrEdits] = useState<{ path: string; updatedContent: string; summary?: string }[]>([]);
  const [prError, setPrError] = useState<any>(null);

  const downloadPrEdits = () => {
    if (!prEdits || prEdits.length === 0) return;
    const zip = prEdits.map(e => `--- ${e.path} ---\n${e.updatedContent}\n\n`).join('\n');
    const blob = new Blob([zip], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pr-edits.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const fetchDemoEdits = async () => {
    try {
      const res = await fetch('/api/demo-edits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repoUrl }) });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setPrEdits(data.edits || []);
      setPrOptionsOpen(true);
      setPrError(null);
    } catch (e: any) {
      console.error('Failed to fetch demo edits', e);
      alert('Failed to fetch demo edits: ' + (e.message || e));
    }
  };

  // Agent State
  const [agentMode, setAgentMode] = useState<'manual' | 'autonomous'>('manual');
  const [isAgentActive, setIsAgentActive] = useState(false);
  const [nextScanIn, setNextScanIn] = useState(60); // minutes
  const [totalScansToday, setTotalScansToday] = useState(0);
  const [runtime, setRuntime] = useState<{ provider: string; model: string } | null>(null);
  const [showPatches, setShowPatches] = useState(false);

  // Ask the API which model provider is configured. No secrets are exposed.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/health?quick=1')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.model) {
          setRuntime({ provider: String(data.model.provider || 'none'), model: String(data.model.model || '') });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Report export + command palette
  const [reportOpen, setReportOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [localAuditOpen, setLocalAuditOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [repoMenuOpen, setRepoMenuOpen] = useState(false);
  const [repoCopied, setRepoCopied] = useState(false);
  const repoMenuRef = React.useRef<HTMLDivElement>(null);

  // Close the repository switcher on outside click or Escape.
  useEffect(() => {
    if (!repoMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (repoMenuRef.current && !repoMenuRef.current.contains(event.target as Node)) {
        setRepoMenuOpen(false);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setRepoMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onEscape);
    };
  }, [repoMenuOpen]);

  const repoSlug = repoUrl.replace('https://github.com/', '') || 'no repository';
  const runtimeLabel = runtime
    ? runtime.provider === 'none'
      ? 'local engine only'
      : `${runtime.provider} · ${runtime.model}`
    : 'local engine';
  const copyRepoPath = async () => {
    try {
      await navigator.clipboard?.writeText(repoUrl);
      setRepoCopied(true);
      window.setTimeout(() => setRepoCopied(false), 1600);
    } catch {
      /* clipboard may be blocked; the full path is still visible in the menu */
    }
  };

  // ⌘K / Ctrl+K opens the command menu; Escape closes the overlays it opened.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (event.key === 'Escape') {
        setPaletteOpen((open) => (open ? false : open));
        setReportOpen((open) => (open ? false : open));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const paletteActions: PaletteAction[] = React.useMemo(() => {
    const actions: PaletteAction[] = [];

    actions.push(
      {
        id: 'analyze',
        label: 'Analyze the current repository',
        hint: 'run',
        group: 'Analysis',
        keywords: 'scan start run',
        run: () => handleAnalyze(),
      },
      {
        id: 'local-audit',
        label: 'Local audit — scan files without a key',
        hint: 'offline',
        group: 'Analysis',
        keywords: 'sast local upload offline rules sarif workbench',
        run: () => {
          if (hasAnalyzed) setActiveEngine(EngineType.LOCALAUDIT);
          else setLocalAuditOpen(true);
        },
      }
    );

    if (analysisData) {
      actions.push({
        id: 'report',
        label: 'Open report and export',
        hint: 'sarif · md · json',
        group: 'Analysis',
        keywords: 'download print pdf controls compliance',
        run: () => setReportOpen(true),
      });
    }

    const engines: { label: string; engine: EngineType; hint: string }[] = [
      { label: 'ThreatHunter — OWASP Top 10', engine: EngineType.THREATHUNTER, hint: 'security' },
      { label: 'SecureVault — secrets and keys', engine: EngineType.SECUREVAULT, hint: 'security' },
      { label: 'PenTest — exploit checks', engine: EngineType.PENTEST, hint: 'security' },
      { label: 'DevDNA — commit history', engine: EngineType.DEVDNA, hint: 'analysis' },
      { label: 'BugPredictor — defect risk', engine: EngineType.BUGPREDICTOR, hint: 'analysis' },
      { label: 'ArchGuard — design review', engine: EngineType.ARCHGUARD, hint: 'analysis' },
      { label: 'CloudCost — infrastructure spend', engine: EngineType.CLOUDCOST, hint: 'analysis' },
      { label: 'DataLineage — schema flow', engine: EngineType.DATALINEAGE, hint: 'analysis' },
      { label: 'Agent console — automation', engine: EngineType.AGENT, hint: 'tools' },
    ];

    if (analysisData) {
      engines.forEach((item) =>
        actions.push({
          id: `engine-${item.engine}`,
          label: item.label,
          hint: item.hint,
          group: 'Engines',
          run: () => setActiveEngine(item.engine),
        })
      );
    }

    actions.push(
      {
        id: 'patches',
        label: 'Patch log',
        hint: 'history',
        group: 'Tools',
        keywords: 'patches diffs recorded',
        run: () => setShowPatches(true),
      },
      {
        id: 'context',
        label: 'Context reduction',
        hint: 'large repos',
        group: 'Tools',
        keywords: 'tokens chunk compare savings',
        run: () => setShowRocketChatAnalyzer(true),
      },
      {
        id: 'gcloud',
        label: 'gcloud CLI setup',
        hint: 'vertex',
        group: 'Tools',
        keywords: 'deploy help vertex',
        run: () => setShowGeminiCliHelp(true),
      },
      {
        id: 'switch',
        label: 'Switch repository',
        hint: 'reset',
        group: 'Workspace',
        keywords: 'change url home landing',
        run: () => {
          setHasAnalyzed(false);
          setRepoUrl('');
          setErrorMsg(null);
          setActiveEngine(EngineType.DASHBOARD);
        },
      }
    );

    return actions;
  }, [analysisData, hasAnalyzed]);

  const ANALYSIS_STEPS = [
    "Initializing AI Analysis Engine...",
    "Fetching Commit History (DevDNA)...",
    "Deep-scanning Critical Source Files (BugPredictor)...",
    "Running OWASP Top 10 Threat Scan (ThreatHunter)...",
    "Detecting Secrets & Credentials (SecureVault)...",
    "Executing Penetration Tests (PenTest)...",
    "Calculating Cloud Infrastructure Costs...",
    "Tracing Data Lineage & Schema...",
    "Finalizing AI intelligence report..."
  ];

  const handleAnalyze = async (targetUrl?: string) => {
    const target = (typeof targetUrl === 'string' ? targetUrl : repoUrl).trim();
    if (!target) return;
    if (target !== repoUrl) setRepoUrl(target);
    setIsAnalyzing(true);
    setErrorMsg(null);
    
    // Start visual steps
    const stepInterval = setInterval(() => {
        setAnalysisStep(prev => {
            if (prev < ANALYSIS_STEPS.length - 1) return prev + 1;
            return prev;
        });
    }, 1500); // Slower for "Deep" analysis feel

    try {
      const result = await analyzeRepository(target);
      clearInterval(stepInterval);
      setAnalysisStep(ANALYSIS_STEPS.length); // Done
      setAnalysisData(result);
      setHasAnalyzed(true);
      try {
        saveSnapshot(result, target);
      } catch {
        /* history is best effort; the report still renders */
      }
    } catch (error: any) {
      clearInterval(stepInterval);
      console.error("Analysis error:", error);
      
      // Provide specific error message
      let errorMessage = "Failed to analyze repository. ";
      if (error.message?.includes("API key")) {
        errorMessage += "Please check the model key (GROQ_API_KEY or GEMINI_API_KEY) in .env.local.";
      } else if (error.message?.includes("404")) {
        errorMessage += "Repository not found or model unavailable. Please check the GitHub URL.";
      } else if (error.message?.includes("429")) {
        errorMessage += "Rate limit exceeded. Please wait a moment and try again.";
      } else {
        errorMessage += error.message || "Please check your configuration and try again.";
      }
      
      setErrorMsg(errorMessage);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Global PR creation flow (works from dashboard regardless of analysisData)
  const handleCreatePR = async (options: { dryRun?: boolean } = {}) => {
    if (!repoUrl) return alert('Please enter a repository URL first (top input).');
    try {
      setPrLoading(true);
      setPrUrl(null);
      const body: any = { repoUrl, dryRun: !!options.dryRun };
      if (prTitleInput) body.prTitle = prTitleInput;
      if (prBodyInput) body.prBody = prBodyInput;
      if (prBase) body.prBase = prBase;
      
      // Collect findings to fix
      if (analysisData) {
        const findings = [
          ...(analysisData.bugs || []),
          ...(analysisData.secrets || []),
          ...(analysisData.threats || []),
          ...(analysisData.pentestFindings || [])
        ];
        if (findings.length > 0) body.findings = findings;
      }

      // If we have previewed edits (demo or dry-run), submit them so server uses these edits instead of re-generating
      if (prEdits && prEdits.length > 0) body.edits = prEdits;

      // Use /api/scan which runs generation + PR creation (server-side config may require AUTO_PR)
      const res = await fetch('/api/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch { data = text; }
      if (!res.ok) {
        // If server returned structured JSON about quota, surface it to UI
        if (data && data.quotaExceeded) {
          setPrError(data);
          return;
        }
        throw new Error(data?.error || text || 'Server error');
      }

      if (options.dryRun) {
        const edits = data.edits || [];
        setPrEdits(edits);
        // If the server indicated demo edits were returned because of quota, show a friendly message
        if (data?.demoFallback) {
          setPrError({ message: `Model quota exceeded; demo edits were used for the dry-run (retry after ${data.retryAfter || 'unknown'}s).`, demo: true, retryAfter: data.retryAfter });
        }
        // Keep the PR options modal open so user can review edits, and show the edits preview
        console.log('Dry-run edits:', edits);
        return;
      }

      // Handle 'no fixes proposed' gracefully
      if (data?.noPatches) {
        setPrError({ message: data.message || 'No fixes proposed by the AI. Try a different repo, adjust scan settings, or use Demo Edits.', noPatches: true });
        setPrOptionsOpen(true);
        setPrEdits([]);
        return;
      }

      const url = data.html_url || data.pr?.html_url || data.url || null;
      if (url) {
        setPrUrl(url);
        setPrModalOpen(true);
        setPrOptionsOpen(false);
        // If the PR was created using demo edits due to quota, notify the user
        if (data?.demoFallback || data?.guardianai_demoFallback || data?.pr?.guardianai_demoFallback) {
          const retry = data?.retryAfter || data?.guardianai_retryAfter || data?.pr?.guardianai_retryAfter;
          setPrError({ message: `Model quota exceeded; demo edits were used to create this PR (retry after ${retry || 'unknown'}s).`, demo: true, retryAfter: retry });
        }
      } else {
        alert('No PR URL returned. Check server logs or console.');
        console.log('Scan response:', data);
      }
    } catch (e: any) {
      console.error('Create PR failed', e);
      // If we received structured quota error on the catch path, show it
      if (e && e.quotaExceeded) {
        setPrError(e);
        return;
      }
      // Otherwise show a user-friendly message
      setPrError({ message: e.message || String(e) });
    } finally {
      setPrLoading(false);
    }
  };

  const handleFixFinding = (findings: any[], title?: string) => {
    setPrTitleInput(title || `GuardianAI: Automatic Fixes ${new Date().toISOString().split('T')[0]}`);
    setPrBodyInput(`Automated fixes for detected issues:\n${findings.map(f => `- ${f.title || f.message || f.issue}`).join('\n')}`);
    setPrOptionsOpen(true);
    // Set findings as prEdits temporarily to trigger the correct backend flow
    // Actually, we should clear prEdits and let the server generate them from findings
    setPrEdits([]);
    // Trigger dry-run automatically to show what's being fixed
    // We need to make sure the findings are sent, which handleCreatePR does now
    handleCreatePR({ dryRun: true });
  };

  const NavItem = ({ engine, icon: Icon, label, onSelect, active: activeOverride }: {
    engine?: EngineType;
    icon: any;
    label: string;
    onSelect?: () => void;
    active?: boolean;
  }) => {
    const active = activeOverride ?? (engine ? activeEngine === engine : false);
    return (
      <button
        onClick={() => {
          if (onSelect) onSelect();
          else if (engine) setActiveEngine(engine);
          setMobileMenuOpen(false);
        }}
        aria-current={active ? 'page' : undefined}
        className={`group relative flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors ${
          active
            ? 'bg-surface-3 text-ink-1'
            : 'text-ink-3 hover:bg-surface-2 hover:text-ink-1'
        }`}
      >
        <span
          className={`absolute bottom-1 left-0 top-1 w-[2px] ${active ? 'bg-amber-500' : 'bg-transparent'}`}
          aria-hidden="true"
        />
        <Icon size={15} className={active ? 'text-amber-500' : 'text-ink-3 group-hover:text-ink-2'} />
        <span className="truncate">{label}</span>
      </button>
    );
  };

  // 0. Local audit workbench (standalone, no keys)
  if (localAuditOpen) {
    return <LocalAudit standalone onClose={() => setLocalAuditOpen(false)} />;
  }

  // 1. Repository entry
  if (!hasAnalyzed && !isAnalyzing) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas font-sans text-ink-1">
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] border border-line-2 bg-surface-2 shadow-md">
                <Shield size={16} className="text-amber-500" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-semibold tracking-tight text-ink-1">GuardianAI</div>
                <div className="mono-label truncate">security review console</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button onClick={() => setPaletteOpen(true)} title="Command palette (Ctrl/Cmd + K)" aria-label="Command palette" className="btn btn-quiet">
                <CommandIcon size={14} /> <span className="hidden sm:inline">Search</span>
                <kbd className="ml-0.5 hidden md:inline-flex">⌘K</kbd>
              </button>
              <button onClick={() => setHealthOpen(true)} title="Live activity and system health" aria-label="Live activity" className="btn btn-quiet">
                <Activity size={14} /> <span className="hidden lg:inline">Activity</span>
              </button>
              <button onClick={() => setShowPatches(true)} title="View recorded patches" aria-label="Patch log" className="btn btn-quiet">
                <GitCommit size={14} /> <span className="hidden sm:inline">Patch log</span>
              </button>
              <button
                onClick={() => setShowRocketChatAnalyzer(true)}
                title="Reduce large repositories to fit the model context"
                aria-label="Context reduction"
                className="btn btn-quiet"
              >
                <Cpu size={14} /> <span className="hidden md:inline">Context reduction</span>
              </button>
            </div>
          </div>
        </header>

        <main className="relative flex-1">
          <div aria-hidden="true" className="matrix pointer-events-none absolute inset-x-0 top-0 h-[460px] opacity-80" />

          <div className="relative mx-auto w-full max-w-[1240px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:pt-16">
            <div className="grid gap-10 lg:grid-cols-[1.06fr_0.94fr] lg:items-start lg:gap-14">
              <section className="rise">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="h-px w-8 shrink-0 bg-amber-500" />
                  <p className="mono-label">owasp top 10 · secrets · dependencies · pentest</p>
                </div>

                <h1 className="display mt-6 text-[42px] text-ink-1 sm:text-[58px] lg:text-[64px]">
                  A full security review of a public repository,{" "}
                  <span className="italic text-amber-500">in one pass.</span>
                </h1>

                <p className="mt-6 max-w-[33rem] text-[14px] leading-[1.75] text-ink-2">
                  GuardianAI reads the code, maps findings to OWASP categories, scores the posture and
                  proposes reviewable patches. Pattern matching runs locally; with a Groq key, Groq
                  does the deeper reasoning and patch generation through the server. Google models
                  are optional.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                  <span className="chip">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-400" /> local engine ready
                  </span>
                  <span className="chip">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        agentMode === 'autonomous' ? 'bg-amber-500' : 'bg-ink-3'
                      }`}
                    />
                    {agentMode === 'autonomous' ? 'autonomous' : 'manual'}
                  </span>
                  <button
                    onClick={() => setPaletteOpen(true)}
                    className="inline-flex items-center gap-1.5 text-[11px] text-ink-3 underline decoration-line-3 underline-offset-4 transition-colors hover:text-ink-1"
                  >
                    command menu <kbd>⌘K</kbd>
                  </button>
                  <button
                    onClick={() => setShowGeminiCliHelp(true)}
                    className="text-[11px] text-ink-3 underline decoration-line-3 underline-offset-4 transition-colors hover:text-ink-1"
                  >
                    model setup
                  </button>
                </div>
              </section>

              <section className="panel rise rise-2">
                <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                  <h2 className="text-[13px] font-semibold text-ink-1">New analysis</h2>
                  <span className="mono-label">github · public</span>
                </div>

                <div className="p-4 sm:p-5">
                  <label htmlFor="repo-url" className="mono-label block">
                    repository url
                  </label>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      id="repo-url"
                      type="url"
                      inputMode="url"
                      autoComplete="off"
                      value={repoUrl}
                      onChange={(e) => setRepoUrl(e.target.value)}
                      placeholder="https://github.com/owner/repo"
                      className="field font-mono sm:flex-1"
                      onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
                    />
                    <button
                      onClick={() => handleAnalyze()}
                      disabled={!repoUrl}
                      className="btn btn-primary h-[38px] sm:w-28"
                    >
                      Analyze <ArrowRight size={14} />
                    </button>
                  </div>

                  <AnimatePresence>
                    {errorMsg && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        role="alert"
                        className="mt-3 flex items-start gap-2 rounded-[6px] border border-red-700/60 bg-red-950/40 px-3 py-2 text-[11px] leading-relaxed text-red-200"
                      >
                        <AlertCircle size={13} className="mt-0.5 shrink-0" />
                        <span className="break-words">{errorMsg}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="mt-5 border-t border-line pt-4">
                    <span className="mono-label">scan mode</span>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        onClick={() => setAgentMode('manual')}
                        aria-pressed={agentMode === 'manual'}
                        className={`flex items-center justify-center gap-1.5 rounded-[8px] border px-3 py-2 text-xs transition-colors ${
                          agentMode === 'manual'
                            ? 'border-amber-500/60 bg-amber-500/10 text-amber-400'
                            : 'border-line-2 text-ink-3 hover:border-line-3 hover:text-ink-1'
                        }`}
                      >
                        <Play size={12} /> Manual
                      </button>
                      <button
                        onClick={() => setAgentMode('autonomous')}
                        aria-pressed={agentMode === 'autonomous'}
                        className={`flex items-center justify-center gap-1.5 rounded-[8px] border px-3 py-2 text-xs transition-colors ${
                          agentMode === 'autonomous'
                            ? 'border-amber-500/60 bg-amber-500/10 text-amber-400'
                            : 'border-line-2 text-ink-3 hover:border-line-3 hover:text-ink-1'
                        }`}
                      >
                        <Timer size={12} /> Autonomous 24/7
                      </button>
                    </div>
                    <p className="mt-2.5 text-[11px] leading-relaxed text-ink-3">
                      Manual mode runs a single pass. Autonomous mode keeps re-scanning the repository on
                      the configured interval and records every patch it proposes.
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                    <button onClick={() => setLocalAuditOpen(true)} className="btn">
                      <FileCode2 size={14} /> Local audit
                    </button>
                    <button onClick={() => setShowPatches(true)} className="btn btn-quiet">
                      Previous patches
                    </button>
                    <button onClick={() => setShowRocketChatAnalyzer(true)} className="btn btn-quiet">
                      Large-repo mode
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-ink-3">
                    Local audit needs no key: it runs the pattern rules on files you add, scores them and
                    verifies a fix when the finding disappears.
                  </p>
                </div>
              </section>
            </div>

            <dl className="rise rise-3 mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-[12px] border border-line bg-line shadow-lg sm:grid-cols-4">
              {[
                ['100+', 'pattern rules', 'owasp-mapped'],
                ['10', 'engines', 'one snapshot'],
                ['6', 'compliance sets', 'soc2 · pci · gdpr'],
                ['0', 'keys in browser', 'server proxies'],
              ].map(([value, label, note]) => (
                <div key={label} className="bg-surface px-4 py-4">
                  <dt className="metric text-[22px] text-ink-1">{value}</dt>
                  <dd className="mt-1 text-[12px] text-ink-2">{label}</dd>
                  <dd className="mono-label mt-1.5">{note}</dd>
                </div>
              ))}
            </dl>

            <section className="mt-14">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
                <h2 className="display text-[24px] text-ink-1">What a report looks like</h2>
                <span className="mono-label">example output · pattern rules</span>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-3">
                {[
                  {
                    sev: 'critical',
                    tag: 'sql injection',
                    file: 'src/api/orders.ts:142',
                    line: 'db.query(`SELECT * FROM orders WHERE id = ${req.query.id}`)',
                    note: 'Unparameterised query. Patch rewrites it as a bound statement.',
                  },
                  {
                    sev: 'high',
                    tag: 'secret',
                    file: '.env.local:7',
                    line: 'STRIPE_SECRET=sk_live_••••••••••••••••',
                    note: 'Live key in the tree. Patch removes it and reads from the environment.',
                  },
                  {
                    sev: 'ok',
                    tag: 'dependency',
                    file: 'package.json',
                    line: 'lodash 4.17.20 → 4.17.21',
                    note: 'Known prototype-pollution advisory. Patch bumps the pin.',
                  },
                ].map((item) => (
                  <article key={item.file} className="panel panel-lift min-w-0 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`sev sev-${item.sev}`}>{item.tag}</span>
                      <span className="mono-label">{item.sev}</span>
                    </div>
                    <div className="mt-3 truncate font-mono text-[11px] text-ink-3">{item.file}</div>
                    <pre className="scrollbar-hide mt-2 overflow-x-auto rounded-[6px] border border-line bg-canvas px-3 py-2.5 font-mono text-[11px] leading-relaxed text-ink-2">
                      {item.line}
                    </pre>
                    <p className="mt-3 text-[11.5px] leading-relaxed text-ink-3">{item.note}</p>
                  </article>
                ))}
              </div>
            </section>

            <section className="mt-14 grid gap-6 border-t border-line pt-8 sm:grid-cols-3 sm:gap-10">
              {[
                ['01', 'Fetch', 'Reads the tree, the manifest and the files that carry risk, through the server-side GitHub proxy.'],
                ['02', 'Review', 'Ten engines run pattern rules, dependency checks and model-assisted reasoning over the same snapshot.'],
                ['03', 'Patch', 'Findings become reviewable edits with a dry run, a downloadable patch set and an optional pull request.'],
              ].map(([n, title, body]) => (
                <div key={n}>
                  <div className="flex items-center gap-2">
                    <span className="mono-label">{n}</span>
                    <span aria-hidden="true" className="h-px flex-1 bg-line" />
                  </div>
                  <h3 className="mt-3 text-[14px] font-semibold text-ink-1">{title}</h3>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-ink-3">{body}</p>
                </div>
              ))}
            </section>
          </div>
        </main>

        <footer className="border-t border-line bg-surface/40">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-2 px-4 py-5 sm:px-6">
            <p className="mono-label">genai hackathon mumbai 2025 · cybersecurity track</p>
            <p className="mono-label">local engine · server-side credentials · v1.0</p>
          </div>
        </footer>

        {showPatches && <PatchList onClose={() => setShowPatches(false)} />}
        {showGeminiCliHelp && <GeminiCliHelp onClose={() => setShowGeminiCliHelp(false)} />}
        {showRocketChatAnalyzer && (
          <ContextReduction repoUrl={repoUrl} onClose={() => setShowRocketChatAnalyzer(false)} />
        )}
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={paletteActions} />
        {healthOpen && <HealthPanel onClose={() => setHealthOpen(false)} />}
      </div>
    );
  }

  // 2. Analysis in progress
  if (isAnalyzing) {
    const progress = Math.min(100, Math.round(((analysisStep + 1) / Math.max(1, ANALYSIS_STEPS.length)) * 100));
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10 font-sans text-ink-2">
        <div className="w-full max-w-lg">
          <div className="flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-[8px] border border-line-2 bg-surface-2">
              <Shield size={15} className="text-amber-500" />
            </span>
            <div>
              <div className="text-sm font-semibold text-white">GuardianAI</div>
              <div className="mono-label">analysis running</div>
            </div>
          </div>

          <div className="panel mt-5 p-4 sm:p-5">
            <div className="mono-label">target</div>
            <p className="mt-1 truncate font-mono text-xs text-ink-2">{repoUrl}</p>

            <div className="mt-4 h-[3px] w-full overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full bg-amber-500 transition-[width] duration-500"
                style={{ width: `${progress}%` }}
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              />
            </div>
            <div className="mono-label mt-1.5 flex justify-between">
              <span>step {Math.min(analysisStep + 1, ANALYSIS_STEPS.length)} / {ANALYSIS_STEPS.length}</span>
              <span>{progress}%</span>
            </div>

            <ol className="mt-4 divide-y divide-line border-t border-line">
              {ANALYSIS_STEPS.map((step, index) => {
                const done = index < analysisStep;
                const active = index === analysisStep;
                return (
                  <li key={index} className="flex items-center gap-2.5 py-2">
                    <span className="w-5 shrink-0 font-mono text-[10px] text-ink-3">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    {done ? (
                      <CheckCircle2 size={13} className="shrink-0 text-green-400" />
                    ) : active ? (
                      <Loader2 size={13} className="shrink-0 animate-spin text-amber-500" />
                    ) : (
                      <span className="h-[13px] w-[13px] shrink-0 rounded-full border border-line-2" />
                    )}
                    <span
                      className={`text-xs ${
                        done ? 'text-ink-2' : active ? 'font-medium text-ink-1' : 'text-ink-3'
                      }`}
                    >
                      {step}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <p className="mono-label mt-4 text-center">large repositories can take up to a minute</p>
        </div>
      </div>
    );
  }

  // 3. Main Dashboard
  const posture = analysisData?.securityPosture;
  const postureScore = clampScore(posture?.overallScore);
  const postureCritical = Number(posture?.criticalVulnerabilities) || 0;
  const postureLevel = deriveThreatLevel(postureScore, postureCritical);

  return (
    <div className="relative flex min-h-screen bg-canvas font-sans text-ink-2">
      {/* Sidebar — desktop */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-surface/40 md:flex">
        <div className="flex items-center gap-2.5 border-b border-line px-3 py-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] border border-line-2 bg-surface-2">
            <Shield size={14} className="text-amber-500" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-ink-1">GuardianAI</div>
            <div className="mono-label truncate">security review console</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-2" aria-label="Engines">
          <NavItem engine={EngineType.DASHBOARD} icon={LayoutDashboard} label="Dashboard" />

          <div className="mx-3 my-2 border-t border-line" role="separator" />
          <div className="mono-label px-3 pb-1 pt-1">Security</div>
          <NavItem engine={EngineType.THREATHUNTER} icon={Target} label="ThreatHunter" />
          <NavItem engine={EngineType.SECUREVAULT} icon={Lock} label="SecureVault" />
          <NavItem engine={EngineType.PENTEST} icon={Shield} label="PenTest" />

          <div className="mx-3 my-2 border-t border-line" role="separator" />
          <div className="mono-label px-3 pb-1 pt-1">Analysis</div>
          <NavItem engine={EngineType.DEVDNA} icon={GitCommit} label="DevDNA" />
          <NavItem engine={EngineType.BUGPREDICTOR} icon={Bug} label="BugPredictor" />
          <NavItem engine={EngineType.ARCHGUARD} icon={ShieldAlert} label="ArchGuard" />
          <NavItem engine={EngineType.CLOUDCOST} icon={DollarSign} label="CloudCost" />
          <NavItem engine={EngineType.DATALINEAGE} icon={Network} label="DataLineage" />

          <div className="mx-3 my-2 border-t border-line" role="separator" />
          <div className="mono-label px-3 pb-1 pt-1">Tools</div>
          <NavItem engine={EngineType.LOCALAUDIT} icon={FileCode2} label="Local audit" />
          <NavItem
            icon={Cpu}
            label="Context reduction"
            onSelect={() => setShowRocketChatAnalyzer(true)}
            active={showRocketChatAnalyzer}
          />
          <NavItem engine={EngineType.AGENT} icon={Bot} label="Agent console" />
        </nav>

        <div className="space-y-2 border-t border-line p-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="mono-label">agent mode</span>
              <span className={`mono-label ${agentMode === 'autonomous' ? 'text-amber-400' : 'text-ink-3'}`}>
                {agentMode === 'autonomous' ? '24/7' : 'single pass'}
              </span>
            </div>
            <ModePill mode={agentMode} onChange={setAgentMode} />
          </div>

          {agentMode === 'autonomous' && (
            <dl className="space-y-1 border-t border-line pt-2 text-[11px] text-ink-3">
              <div className="flex justify-between">
                <dt>Scans today</dt>
                <dd className="metric text-ink-1">{totalScansToday}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Next scan</dt>
                <dd className="metric text-ink-1">{nextScanIn}m</dd>
              </div>
            </dl>
          )}

          <button
            onClick={() => setHealthOpen(true)}
            title="Model provider and system health"
            aria-label={`Model provider: ${runtimeLabel}. Open system health`}
            className="flex w-full items-center gap-1.5 rounded-[6px] px-1 py-1 text-left text-[11px] text-ink-2 transition-colors hover:text-ink-1"
          >
            <Cloud size={12} className={runtime && runtime.provider !== 'none' ? 'text-amber-500' : 'text-ink-3'} />
            <span className="truncate font-mono">{runtimeLabel}</span>
          </button>

          <button
            onClick={() => {
              setHasAnalyzed(false);
              setRepoUrl('');
              setErrorMsg(null);
            }}
            className="btn btn-quiet w-full"
          >
            Switch repository
          </button>
        </div>
      </aside>


      {/* Main Content */}
      <main className={`flex min-h-screen min-w-0 flex-1 flex-col bg-canvas ${isChatOpen ? 'xl:mr-[22rem]' : ''}`}>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-canvas/90 px-3 backdrop-blur-md sm:px-5">
          <button
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation"
            className="btn btn-quiet px-2 md:hidden"
          >
            <Menu size={16} />
          </button>

          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold tracking-tight text-ink-1">{ENGINE_LABELS[activeEngine] || activeEngine}</div>
            <div className="relative mt-0.5" ref={repoMenuRef}>
              <button
                type="button"
                onClick={() => setRepoMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={repoMenuOpen}
                aria-label={`Repository: ${repoSlug}. Open repository switcher`}
                title={repoUrl || 'No repository selected'}
                className="group -mx-1.5 inline-flex max-w-full items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-left transition-colors hover:bg-surface-2"
              >
                <span className="mono-label max-w-[38ch] truncate group-hover:text-ink-1">{repoSlug}</span>
                <ChevronDown
                  size={12}
                  aria-hidden="true"
                  className={`shrink-0 text-ink-3 transition-transform ${repoMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {repoMenuOpen && (
                <div
                  role="menu"
                  aria-label="Repository switcher"
                  className="absolute left-0 top-full z-50 mt-1.5 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-[10px] border border-line-2 bg-surface shadow-2xl"
                >
                  <div className="border-b border-line px-3 py-2.5">
                    <p className="mono-label">current repository</p>
                    <p className="mt-1 break-all font-mono text-[11.5px] text-ink-1">
                      {repoUrl || 'No repository selected'}
                    </p>
                  </div>
                  <div className="p-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={copyRepoPath}
                      disabled={!repoUrl}
                      className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-[12px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink-1 disabled:opacity-40"
                    >
                      {repoCopied ? (
                        <Check size={13} className="text-green-400" />
                      ) : (
                        <Copy size={13} />
                      )}
                      {repoCopied ? 'Copied repository path' : 'Copy repository path'}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setRepoMenuOpen(false);
                        setHasAnalyzed(false);
                        setRepoUrl('');
                        setErrorMsg(null);
                        setActiveEngine(EngineType.DASHBOARD);
                      }}
                      className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-[12px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink-1"
                    >
                      <ArrowRight size={13} /> Switch repository
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* utility tools, separated from the primary actions */}
          <div
            className="flex shrink-0 items-center gap-1"
            role="group"
            aria-label="Workspace tools"
          >
            <button
              onClick={() => setPaletteOpen(true)}
              title="Command palette (Ctrl/Cmd + K)"
              aria-label="Command palette"
              className="btn btn-quiet hidden px-2 sm:inline-flex xl:px-2.5"
            >
              <CommandIcon size={14} />
              <span className="hidden text-[11.5px] xl:inline">Palette</span>
            </button>
            <button
              onClick={() => setHealthOpen(true)}
              title="Live activity and system health"
              aria-label="Live activity"
              className="btn btn-quiet px-2 xl:px-2.5"
            >
              <Activity size={14} />
              <span className="hidden text-[11.5px] xl:inline">Activity</span>
            </button>
            <button
              onClick={() => setReportOpen(true)}
              disabled={!analysisData}
              title={analysisData ? 'Audit log and report export' : 'Run an analysis first'}
              aria-label="Audit logs and report"
              className="btn btn-quiet hidden px-2 sm:inline-flex xl:px-2.5"
            >
              <FileText size={14} />
              <span className="hidden text-[11.5px] xl:inline">Audit log</span>
            </button>
            <button
              onClick={() => setIsChatOpen(!isChatOpen)}
              aria-pressed={isChatOpen}
              aria-label="Toggle copilot"
              title="Security copilot"
              className={`btn px-2 xl:px-2.5 ${isChatOpen ? 'btn-active' : 'btn-quiet'}`}
            >
              <MessageSquare size={14} />
              <span className="hidden text-[11.5px] xl:inline">Copilot</span>
            </button>
          </div>

          <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px bg-line-2 sm:block" />

          {/* primary actions */}
          <div
            className="flex shrink-0 items-center gap-1.5"
            role="group"
            aria-label="Primary actions"
          >
            <button
              onClick={() => setShowPatches(true)}
              title="View recorded patches"
              aria-label="Patches"
              className="btn btn-quiet hidden px-2.5 sm:inline-flex"
            >
              <GitCommit size={14} />
              <span className="hidden text-[11.5px] lg:inline">Patches</span>
            </button>
            <button
              onClick={() => {
                if (!repoUrl) return alert('Please enter a repository URL first.');
                setPrTitleInput(`GuardianAI: Automated Fixes ${new Date().toISOString().split('T')[0]}`);
                setPrBodyInput('Proposed fixes generated by GuardianAI autonomous patch generator.');
                setPrBase('');
                setPrOptionsOpen(true);
              }}
              title="Create a pull request from proposed fixes"
              aria-label="Create PR"
              className="btn btn-primary"
            >
              <Rocket size={14} />
              <span className="hidden sm:inline">Create PR</span>
            </button>
          </div>
        </header>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              className="fixed inset-0 z-40 md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <div className="absolute inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
              <motion.aside
                className="absolute inset-y-0 left-0 flex w-[84%] max-w-xs flex-col overflow-y-auto border-r border-line bg-surface"
                initial={{ x: -300 }}
                animate={{ x: 0 }}
                exit={{ x: -300 }}
                transition={{ type: 'tween', duration: 0.18 }}
              >
                <div className="flex items-center justify-between border-b border-line px-3 py-3">
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-ink-1">GuardianAI</div>
                    <div className="mono-label truncate">security review console</div>
                  </div>
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation"
                    className="btn btn-quiet px-2"
                  >
                    <X size={16} />
                  </button>
                </div>

                <nav className="py-2" aria-label="Engines">
                  <NavItem engine={EngineType.DASHBOARD} icon={LayoutDashboard} label="Dashboard" />
                  <div className="mx-3 my-2 border-t border-line" role="separator" />
                  <div className="mono-label px-3 pb-1 pt-1">Security</div>
                  <NavItem engine={EngineType.THREATHUNTER} icon={Target} label="ThreatHunter" />
                  <NavItem engine={EngineType.SECUREVAULT} icon={Lock} label="SecureVault" />
                  <NavItem engine={EngineType.PENTEST} icon={Shield} label="PenTest" />
                  <div className="mx-3 my-2 border-t border-line" role="separator" />
                  <div className="mono-label px-3 pb-1 pt-1">Analysis</div>
                  <NavItem engine={EngineType.DEVDNA} icon={GitCommit} label="DevDNA" />
                  <NavItem engine={EngineType.BUGPREDICTOR} icon={Bug} label="BugPredictor" />
                  <NavItem engine={EngineType.ARCHGUARD} icon={ShieldAlert} label="ArchGuard" />
                  <NavItem engine={EngineType.CLOUDCOST} icon={DollarSign} label="CloudCost" />
                  <NavItem engine={EngineType.DATALINEAGE} icon={Network} label="DataLineage" />
                  <div className="mx-3 my-2 border-t border-line" role="separator" />
                  <div className="mono-label px-3 pb-1 pt-1">Tools</div>
                  <NavItem engine={EngineType.LOCALAUDIT} icon={FileCode2} label="Local audit" />
                  <NavItem
                    icon={Cpu}
                    label="Context reduction"
                    onSelect={() => setShowRocketChatAnalyzer(true)}
                    active={showRocketChatAnalyzer}
                  />
                  <NavItem engine={EngineType.AGENT} icon={Bot} label="Agent console" />
                </nav>

                <div className="mt-auto space-y-2 border-t border-line p-3">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="mono-label">agent mode</span>
                      <span className={`mono-label ${agentMode === 'autonomous' ? 'text-amber-400' : 'text-ink-3'}`}>
                        {agentMode === 'autonomous' ? '24/7' : 'single pass'}
                      </span>
                    </div>
                    <ModePill mode={agentMode} onChange={setAgentMode} />
                  </div>
                  <button
                    onClick={() => {
                      setHealthOpen(true);
                      setMobileMenuOpen(false);
                    }}
                    className="btn btn-quiet w-full"
                  >
                    <Cloud size={13} /> <span className="truncate font-mono text-[11px]">{runtimeLabel}</span>
                  </button>
                  <button
                    onClick={() => { setMobileMenuOpen(false); setShowPatches(true); }}
                    className="btn btn-quiet w-full"
                  >
                    <GitCommit size={13} /> Patch log
                  </button>
                  <button
                    onClick={() => {
                      setHasAnalyzed(false);
                      setRepoUrl('');
                      setErrorMsg(null);
                      setMobileMenuOpen(false);
                    }}
                    className="btn btn-quiet w-full"
                  >
                    Switch repository
                  </button>
                </div>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* View Content */}
        <div className="flex-1 px-3 py-4 sm:px-5 sm:py-5 lg:px-6">
          <div className="mx-auto w-full max-w-[1400px]">
            
            {/* Agent Dashboard - Always show when on dashboard */}
            {activeEngine === EngineType.AGENT && (
              <AgentDashboard
                agentMode={agentMode}
                isAgentActive={isAgentActive}
                runtime={runtime}
                totalScansToday={totalScansToday}
                nextScanIn={nextScanIn}
                repoUrl={repoUrl}
                onAnalyze={handleAnalyze}
                onSelectEngine={setActiveEngine}
              />
            )}

            {activeEngine === EngineType.DASHBOARD && !analysisData && (
              <AgentDashboard
                agentMode={agentMode}
                isAgentActive={isAgentActive}
                runtime={runtime}
                totalScansToday={totalScansToday}
                nextScanIn={nextScanIn}
                repoUrl={repoUrl}
                onAnalyze={handleAnalyze}
                onSelectEngine={setActiveEngine}
              />
            )}

            {showPatches && <PatchList onClose={() => setShowPatches(false)} /> }
            {showGeminiCliHelp && <GeminiCliHelp onClose={() => setShowGeminiCliHelp(false)} /> }
            
            {showRocketChatAnalyzer && (
              <ContextReduction repoUrl={repoUrl} onClose={() => setShowRocketChatAnalyzer(false)} />
            )}

            {activeEngine === EngineType.DASHBOARD && analysisData && (
              <motion.div 
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ staggerChildren: 0.1 }}
              >
                {/* Health score */}
                <div className="panel col-span-1 md:col-span-3">
                  <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
                    <div className="min-w-0">
                      <div className="mono-label">system health</div>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="metric text-3xl font-semibold text-ink-1">{analysisData.healthScore}</span>
                        <span className="text-sm text-ink-3">/ 100</span>
                      </div>
                      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-2">{analysisData.summary}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2 self-start">
                      <button onClick={() => setReportOpen(true)} className="btn">
                        <FileText size={14} /> Report
                      </button>
                      {analysisData.healthScore < 100 && (
                        <button
                          onClick={() => {
                            setPrTitleInput(`GuardianAI: Automatic Fixes for ${repoUrl.split('/').pop()}`);
                            setPrBodyInput(`Automated fixes for issues detected by GuardianAI:\n- Health Score: ${analysisData.healthScore}/100\n- Bugs: ${analysisData.bugs?.length || 0}\n- Security Threats: ${analysisData.threats?.length || 0}`);
                            setPrOptionsOpen(true);
                            // Trigger dry-run automatically to show what's being fixed
                            handleCreatePR({ dryRun: true });
                          }}
                          className="btn btn-primary"
                        >
                          <Zap size={14} /> Auto-fix &amp; create PR
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* KPI summary */}
                {[
                  {
                    label: 'security posture',
                    value: postureScore,
                    suffix: '%',
                    note: 'owasp-weighted score',
                    tag: threatLevelLabel(postureLevel),
                    tone: threatLevelSev(postureLevel),
                    engine: EngineType.THREATHUNTER,
                  },
                  {
                    label: 'exposed credentials',
                    value: (analysisData.secrets || []).length,
                    suffix: '',
                    note: 'securevault findings',
                    tag: 'secrets',
                    tone: 'sev-high',
                    engine: EngineType.SECUREVAULT,
                  },
                  {
                    label: 'critical vulnerabilities',
                    value: postureCritical,
                    suffix: '',
                    note: 'immediate action',
                    tag: 'critical',
                    tone: postureCritical > 0 ? 'sev-critical' : 'sev-ok',
                    engine: EngineType.THREATHUNTER,
                  },
                  {
                    label: 'projected savings',
                    value: '$' + ((analysisData.costs || []).reduce((a, c) => a + c.current, 0) - (analysisData.costs || []).reduce((a, c) => a + c.optimized, 0)).toLocaleString(),
                    suffix: '',
                    note: 'per month',
                    tag: 'cloudcost',
                    tone: 'sev-ok',
                    engine: EngineType.CLOUDCOST,
                  },
                  {
                    label: 'pentest findings',
                    value: (analysisData.pentestFindings || []).length,
                    suffix: '',
                    note: 'exploit checks',
                    tag: 'pentest',
                    tone: 'sev-low',
                    engine: EngineType.PENTEST,
                  },
                ].map((kpi) => (
                  <button
                    key={kpi.label}
                    onClick={() => setActiveEngine(kpi.engine)}
                    className="panel panel-lift min-w-0 p-4 text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="mono-label">{kpi.label}</span>
                      <span className={`sev ${kpi.tone}`}>{kpi.tag}</span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-0.5">
                      <span className="metric text-2xl font-semibold text-ink-1">{kpi.value}</span>
                      {kpi.suffix && <span className="metric text-sm text-ink-3">{kpi.suffix}</span>}
                    </div>
                    <div className="mt-1 text-[11px] text-ink-3">{kpi.note}</div>
                  </button>
                ))}

                {/* DevDNA snapshot */}
                <motion.div className="md:col-span-3">
                  <DevDNAView data={analysisData} />
                </motion.div>
              </motion.div>
            )}

            {activeEngine === EngineType.THREATHUNTER && analysisData && <ThreatHunterView data={analysisData} onFix={handleFixFinding} />}
            {activeEngine === EngineType.SECUREVAULT && analysisData && <SecureVaultView data={analysisData} onFix={handleFixFinding} />}
            {activeEngine === EngineType.PENTEST && analysisData && <PenTestView data={analysisData} onFix={handleFixFinding} />}
            {activeEngine === EngineType.DEVDNA && analysisData && <DevDNAView data={analysisData} />}
            {activeEngine === EngineType.BUGPREDICTOR && analysisData && <BugPredictorView data={analysisData} onFix={handleFixFinding} />}
            {activeEngine === EngineType.ARCHGUARD && analysisData && <ArchGuardView data={analysisData} />}
            {activeEngine === EngineType.CLOUDCOST && analysisData && <CloudCostView data={analysisData} />}
            {activeEngine === EngineType.DATALINEAGE && analysisData && <DataLineageView data={analysisData} />}
            {activeEngine === EngineType.LOCALAUDIT && <LocalAudit />}

          </div>
        </div>
      </main>

      {/* PR options */}
      {prOptionsOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[12px] border border-line-2 bg-surface shadow-2xl sm:rounded-[12px]">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-white">Create pull request</h2>
              <button onClick={() => setPrOptionsOpen(false)} className="btn btn-quiet">Close</button>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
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

              <p className="text-[11px] leading-relaxed text-slate-500">
                The server needs <code className="font-mono text-slate-300">AUTO_PR</code> and a configured
                <code className="font-mono text-slate-300"> GITHUB_TOKEN</code> to open pull requests. Run a dry run
                first to review every edit.
              </p>

              {prError && (
                <div className="border border-red-700/60 bg-red-950/30 p-3 text-xs">
                  <div className="font-medium text-red-200">
                    {prError.message || prError.error || 'Unknown error'}
                  </div>
                  {prError.quotaExceeded && (
                    <div className="mt-2 text-slate-300">
                      <p>
                        Model quota exceeded. Suggested retry after{' '}
                        <strong className="metric">{prError.retryAfter || 10}s</strong>.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button onClick={fetchDemoEdits} className="btn">Use demo edits</button>
                        <button onClick={() => setPrError(null)} className="btn btn-quiet">Dismiss</button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {prEdits.length > 0 && (
                <div className="overflow-hidden rounded-[8px] border border-line bg-canvas">
                  <div className="flex items-center justify-between border-b border-line px-3 py-2">
                    <span className="mono-label">proposed edits · {prEdits.length}</span>
                    <div className="flex gap-2">
                      <button onClick={downloadPrEdits} className="btn btn-quiet h-7">Download</button>
                      <button onClick={() => setPrEdits([])} className="btn btn-quiet h-7">Clear</button>
                    </div>
                  </div>
                  <div className="max-h-64 divide-y divide-line overflow-auto">
                    {prEdits.map((e, i) => (
                      <details key={i} className="px-3 py-2">
                        <summary className="cursor-pointer font-mono text-xs text-ink-2">{e.path}</summary>
                        <pre className="mt-2 overflow-auto whitespace-pre-wrap break-words rounded-[6px] border border-line bg-surface-2 p-2 text-[11px] leading-relaxed text-ink-2">
                          {e.updatedContent}
                        </pre>
                      </details>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-slate-500">
                {prEdits.length === 0 ? 'No preview yet — run a dry run.' : `${prEdits.length} ${prEdits.length === 1 ? 'file' : 'files'} staged`}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  onClick={() => { setPrOptionsOpen(false); setPrEdits([]); }}
                  className="btn btn-quiet"
                >
                  Cancel
                </button>
                <button onClick={() => handleCreatePR({ dryRun: true })} className="btn">
                  Dry run
                </button>
                <button
                  onClick={() => handleCreatePR({ dryRun: false })}
                  disabled={prEdits.length === 0 || prLoading}
                  className="btn btn-primary"
                  title={prEdits.length === 0 ? 'Run a dry run first' : 'Open the pull request'}
                >
                  {prLoading ? 'Creating…' : 'Confirm create PR'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PR created */}
      {prModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[12px] border border-line-2 bg-surface shadow-2xl sm:rounded-[12px]">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-white">Pull request created</h2>
              <button onClick={() => setPrModalOpen(false)} className="btn btn-quiet">Close</button>
            </div>
            <div className="space-y-4 p-4 sm:p-5">
              {prUrl ? (
                <>
                  <p className="text-xs text-slate-400">The patch set was pushed and a pull request opened.</p>
                  <a
                    href={prUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block break-words rounded-[6px] border border-line bg-canvas p-2 font-mono text-[11px] text-amber-500 underline underline-offset-2"
                  >
                    {prUrl}
                  </a>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => { navigator.clipboard.writeText(prUrl || ''); alert('PR URL copied'); }}
                      className="btn btn-quiet"
                    >
                      Copy link
                    </button>
                    <button onClick={() => setPrModalOpen(false)} className="btn btn-primary">Done</button>
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-400">No PR URL available.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {reportOpen && analysisData && (
        <ReportExport result={analysisData} target={repoUrl} onClose={() => setReportOpen(false)} />
      )}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={paletteActions} />
      {healthOpen && <HealthPanel onClose={() => setHealthOpen(false)} />}

      {/* Chat Sidebar */}
      <Chat isOpen={isChatOpen} analysisData={analysisData} repoUrl={repoUrl} onClose={() => setIsChatOpen(false)} />

    </div>
  );
};

export default App;
