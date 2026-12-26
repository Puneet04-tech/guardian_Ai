import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  FileCode2,
  FilePlus2,
  FolderOpen,
  FolderTree,
  Gauge,
  Github,
  Map as MapIcon,
  Play,
  Route,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import CodeMap from './CodeMap';
import ReportExport from './ReportExport';
import RuleStudio from './RuleStudio';
import { EXAMPLE_FILE, scanFiles, toAnalysisResult, type AuditFile, type AuditReport, type LocalFinding } from '../engine/scan';
import { applySafeFix, safeFixFor } from '../engine/fixes';
import { loadCustomRules } from '../engine/customRules';
import { loadSuppressions, restoreSuppression, suppressFinding } from '../engine/suppressions';
import type { Pack } from '../engine/rules';
import type { Severity } from '../lib/report';
import { countLabel } from '../lib/format';

const PACKS: { id: Pack; label: string }[] = [
  { id: 'injection', label: 'Injection' },
  { id: 'secrets', label: 'Secrets' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'config', label: 'Config' },
];

const SEVERITIES: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const SEV_CLASS: Record<Severity, string> = {
  CRITICAL: 'sev-critical',
  HIGH: 'sev-high',
  MEDIUM: 'sev-medium',
  LOW: 'sev-low',
};

const sampleFile = (): AuditFile => ({
  id: `example-${Date.now()}`,
  name: EXAMPLE_FILE.name,
  content: EXAMPLE_FILE.content,
});

const JUNK_DIR_NAMES = new Set([
  'node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', 'coverage', '.next', '.nuxt', '.svelte-kit',
  'vendor', 'target', '__pycache__', '.venv', 'venv', '.idea', '.vscode', '.cache', '.turbo', '.parcel-cache',
  'bower_components', 'jspm_packages',
]);
const JUNK_FILE = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|npm-shrinkwrap\.json|composer\.lock|cargo\.lock|poetry\.lock|gemfile\.lock|thumbs\.db)$/i;
const ENV_EXAMPLE_FILE = /(^|\/)\.env\.(example|sample|template|dist)$/i;
const SECRET_FILE = /(^|\/)(\.env(\.(local|development|production|test|staging|preview))?|[^/]*\.(pem|key|p12|pfx)|id_rsa|id_ed25519)$/i;
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|bmp|tiff?|pdf|zip|gz|tgz|tar|rar|7z|woff2?|ttf|otf|eot|mp[34]|wav|ogg|webm|mov|avi|exe|dll|so|dylib|class|jar|war|wasm|bin|dat|psd|ai|sketch|db|sqlite3?|pyc|o|a)$/i;

const MAX_FILES = 240;
const MAX_ADD_BYTES = 300_000;
const MAX_TOTAL_BYTES = 6_000_000;
const MAX_DROP_ENTRIES = 400;

const normalizePath = (value: string) => value.replace(/\\/g, '/');

const isJunkFile = (name: string) => {
  const path = normalizePath(name);
  if (!path) return true;
  if (ENV_EXAMPLE_FILE.test(path)) return false;
  if (SECRET_FILE.test(path)) return true;
  if (JUNK_FILE.test(path)) return true;
  if (BINARY_EXT.test(path)) return true;
  return path.split('/').some((part) => JUNK_DIR_NAMES.has(part.toLowerCase()));
};

/** Remove the one top folder that a folder pick or drop adds to every path. */
const stripCommonRoot = (files: AuditFile[]): AuditFile[] => {
  if (files.length === 0 || files.some((file) => !file.name.includes('/'))) return files;
  const root = files[0].name.split('/')[0];
  if (!root || files.some((file) => file.name.split('/')[0] !== root)) return files;
  return files.map((file) => ({ ...file, name: file.name.slice(root.length + 1) }));
};

/** Read dropped files and dropped folders through the browser entry API. */
const readDroppedFiles = async (dataTransfer: DataTransfer): Promise<File[]> => {
  const items = Array.from(dataTransfer.items || []);
  const entries = items
    .map((item) => (typeof (item as any).webkitGetAsEntry === 'function' ? (item as any).webkitGetAsEntry() : null))
    .filter(Boolean);
  if (entries.length === 0) return Array.from(dataTransfer.files || []);

  const out: File[] = [];
  const walk = async (entry: any, parent: string, depth: number): Promise<void> => {
    if (out.length >= MAX_DROP_ENTRIES || depth > 12) return;
    if (entry.isFile) {
      try {
        const file: File = await new Promise((resolve, reject) => entry.file(resolve, reject));
        const relative = parent ? `${parent}/${file.name}` : file.name;
        Object.defineProperty(file, 'webkitRelativePath', { value: relative, configurable: true });
        out.push(file);
      } catch {
        /* unreadable entry: skip */
      }
      return;
    }
    if (!entry.isDirectory) return;
    if (JUNK_DIR_NAMES.has(String(entry.name).toLowerCase())) return;
    const dirPath = parent ? `${parent}/${entry.name}` : entry.name;
    const reader = entry.createReader();
    let batch: any[] = [];
    do {
      batch = await new Promise<any[]>((resolve) => reader.readEntries(resolve, () => resolve([])));
      for (const child of batch) {
        if (out.length >= MAX_DROP_ENTRIES) break;
        await walk(child, dirPath, depth + 1);
      }
    } while (batch.length > 0 && out.length < MAX_DROP_ENTRIES);
  };

  for (const entry of entries) {
    if (out.length >= MAX_DROP_ENTRIES) break;
    await walk(entry, '', 0);
  }
  return out;
};

export default function LocalAudit({
  standalone = false,
  onClose,
}: {
  standalone?: boolean;
  onClose?: () => void;
}) {
  const [files, setFiles] = useState<AuditFile[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [packs, setPacks] = useState<Pack[]>(['injection', 'secrets', 'crypto', 'config']);
  const [minSeverity, setMinSeverity] = useState<Severity>('LOW');
  const [scope, setScope] = useState<'file' | 'all'>('file');
  const [panelTab, setPanelTab] = useState<'findings' | 'map'>('findings');
  const [pendingJump, setPendingJump] = useState<{ fileName: string; line: number } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [repoFormOpen, setRepoFormOpen] = useState(false);
  const [repoUrl, setRepoUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [readingFiles, setReadingFiles] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [initialKeys, setInitialKeys] = useState<Set<string> | null>(null);
  const [dataVersion, setDataVersion] = useState(0);

  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);

  const deferredFiles = useDeferredValue(files);
  const customRules = useMemo(() => loadCustomRules(), [dataVersion]);
  const suppressions = useMemo(() => loadSuppressions(), [dataVersion]);
  const report: AuditReport = useMemo(
    () => scanFiles(deferredFiles, packs, { customRules, suppressions }),
    [deferredFiles, packs, customRules, suppressions]
  );

  const activeFile = files.find((f) => f.id === activeId) || files[0] || null;

  useEffect(() => {
    if (!activeId && files.length > 0) setActiveId(files[0].id);
  }, [activeId, files]);

  useEffect(() => {
    if (initialKeys || report.findings.length === 0) return;
    // Accepted findings count in the baseline too, so accepting risk does not
    // look like a fix.
    setInitialKeys(new Set([...report.findings, ...report.suppressed].map((f) => f.key)));
  }, [initialKeys, report]);

  const packFindings = useMemo(
    () =>
      report.findings.filter((f) => {
        if (SEVERITIES.indexOf(f.severity) > SEVERITIES.indexOf(minSeverity)) return false;
        if (scope === 'file' && activeFile && f.file !== activeFile.name) return false;
        return true;
      }),
    [report, minSeverity, scope, activeFile]
  );

  const fileCounts = useMemo(() => {
    const map = new Map<string, number>();
    report.findings.forEach((f) => map.set(f.file, (map.get(f.file) || 0) + 1));
    return map;
  }, [report]);

  const currentKeys = useMemo(
    () => new Set([...report.findings, ...report.suppressed].map((f) => f.key)),
    [report]
  );
  const resolved = initialKeys ? Array.from(initialKeys).filter((key) => !currentKeys.has(key)).length : 0;
  const introduced = initialKeys ? Array.from(currentKeys).filter((key) => !initialKeys.has(key)).length : 0;

  const addFiles = useCallback(async (list: FileList | File[]) => {
    const incoming = Array.from(list);
    if (incoming.length === 0) return;
    setReadingFiles(true);
    let skippedJunk = 0;
    let skippedRead = 0;
    let skippedSize = 0;
    let skippedCount = 0;
    let total = 0;
    const accepted: File[] = [];

    for (const file of incoming) {
      const name = normalizePath((file as any).webkitRelativePath || file.name || '');
      if (!name || isJunkFile(name)) {
        skippedJunk += 1;
        continue;
      }
      if (accepted.length >= MAX_FILES) {
        skippedCount += 1;
        continue;
      }
      if (file.size > MAX_ADD_BYTES) {
        skippedSize += 1;
        continue;
      }
      if (total + file.size > MAX_TOTAL_BYTES) {
        skippedSize += 1;
        continue;
      }
      total += file.size;
      accepted.push(file);
    }

    const next: AuditFile[] = [];
    for (const file of accepted) {
      try {
        const content = await file.text();
        const name = normalizePath((file as any).webkitRelativePath || file.name || '');
        next.push({ id: `${name}-${Date.now()}-${next.length}`, name, content });
      } catch {
        skippedRead += 1;
      }
    }

    const stripped = stripCommonRoot(next);
    setReadingFiles(false);

    if (stripped.length === 0) {
      setNotice(
        skippedJunk + skippedRead + skippedSize + skippedCount > 0
          ? `No source file added. ${countLabel(skippedJunk + skippedRead + skippedSize + skippedCount, 'file')} skipped (build folders, binary files, large files or secret files).`
          : 'No file could be read.'
      );
      return;
    }

    const seenNames = new Set<string>();
    const fresh = stripped.filter((file) => {
      if (seenNames.has(file.name)) return false;
      seenNames.add(file.name);
      return true;
    });
    setFiles((prev) => [...prev, ...fresh.filter((n) => !prev.some((p) => p.name === n.name))]);

    const notes: string[] = [];
    if (skippedJunk > 0) notes.push(`${skippedJunk} build/binary/secret`);
    if (skippedRead > 0) notes.push(`${skippedRead} unreadable`);
    if (skippedSize > 0) notes.push(`${skippedSize} over 300 KB or over the 6 MB cap`);
    if (skippedCount > 0) notes.push(`${skippedCount} over the ${MAX_FILES}-file cap`);
    setNotice(
      `${countLabel(fresh.length, 'file')} added${notes.length > 0 ? ` · skipped ${notes.join(', ')}` : ''}. Rules ran in this tab.`
    );
  }, []);

  const newFile = () => {
    const index = files.length + 1;
    const file: AuditFile = { id: `new-${Date.now()}`, name: `untitled-${index}.ts`, content: '' };
    setFiles((prev) => [...prev, file]);
    setActiveId(file.id);
    window.setTimeout(() => editor.current?.focus(), 40);
  };

  const loadExample = () => {
    const example = sampleFile();
    setFiles((prev) => (prev.some((f) => f.name === example.name) ? prev : [...prev, example]));
    setActiveId(example.id);
    setInitialKeys(null);
    setNotice('Example file loaded. It is deliberately vulnerable.');
  };

  /** Read source files from a repository through the server token. */
  const importRepo = async () => {
    const url = repoUrl.trim();
    if (!url) return;
    setImporting(true);
    try {
      const response = await fetch('/api/repo-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoUrl: url }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || `The API answered with ${response.status}.`);

      const incoming: AuditFile[] = (data.files || []).map((file: any, index: number) => ({
        id: `repo-${Date.now()}-${index}`,
        name: file.path,
        content: file.content,
      }));

      if (incoming.length === 0) {
        setNotice('The repository returned no source file. Check the URL and GITHUB_TOKEN.');
        return;
      }

      setFiles(incoming);
      setActiveId(incoming[0].id);
      setInitialKeys(null);
      setRepoFormOpen(false);
      setNotice(
        `${countLabel(incoming.length, 'file')} read from ${data.repo}${data.truncated ? ' (list truncated)' : ''}. Rules ran here.`
      );
    } catch (err: any) {
      setNotice(err?.message || 'Could not read the repository.');
    } finally {
      setImporting(false);
    }
  };

  const clearAll = () => {
    setFiles([]);
    setActiveId(null);
    setInitialKeys(null);
    setNotice(null);
  };

  const updateContent = (value: string) => {
    if (!activeFile) return;
    setFiles((prev) => prev.map((f) => (f.id === activeFile.id ? { ...f, content: value } : f)));
  };

  const focusLine = (fileName: string, line: number) => {
    const target = files.find((f) => f.name === fileName);
    if (target) setActiveId(target.id);
    const area = editor.current;
    if (!area) return;
    const lines = Math.max(0, line - 1);
    const lineHeight = 20;
    area.focus();
    // Select the whole line, so the finding is visible after any re-render.
    const start = area.value.split('\n').slice(0, lines).join('\n').length + (lines > 0 ? 1 : 0);
    const end = start + (area.value.split('\n')[lines] || '').length;
    area.setSelectionRange(start, end);
    area.scrollTop = Math.max(0, lines * lineHeight - 120);
    if (gutter.current) gutter.current.scrollTop = area.scrollTop;
  };

  const jumpTo = (finding: LocalFinding) => focusLine(finding.file, finding.line);

  // Run the jump after the editor shows the target file, so the line select
  // lands on the right text and not on the file that was open before.
  useEffect(() => {
    if (!pendingJump || panelTab !== 'findings') return;
    const target = files.find((f) => f.name === pendingJump.fileName);
    if (!target || activeFile?.id !== target.id || !editor.current) return;
    focusLine(pendingJump.fileName, pendingJump.line);
    editor.current.scrollIntoView({ block: 'nearest' });
    setPendingJump(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingJump, panelTab, files, activeFile]);

  /** Open a line from the code map: switch to the editor and select that line. */
  const openInEditor = (fileName: string, line: number) => {
    const target = files.find((f) => f.name === fileName);
    if (target) setActiveId(target.id);
    setPanelTab('findings');
    setPendingJump({ fileName, line });
  };

  /** Apply a deterministic rewrite, then the live rescan proves the finding is gone. */
  const applyFix = (finding: LocalFinding) => {
    if (!activeFile || finding.file !== activeFile.name) return;
    const fix = safeFixFor(finding, activeFile.content);
    if (!fix) return;
    setFiles((prev) =>
      prev.map((file) => (file.id === activeFile.id ? { ...file, content: applySafeFix(file.content, fix) } : file))
    );
    setNotice(`Fixed line ${fix.line}. ${fix.after.trim().slice(0, 80)}`);
  };

  const acceptRisk = (finding: LocalFinding) => {
    suppressFinding(finding, 'Accepted in the workbench.');
    setDataVersion((version) => version + 1);
    setNotice(`Accepted: ${finding.title}. It leaves the score and stays in the accepted list.`);
  };

  const restoreRisk = (key: string) => {
    restoreSuppression(key);
    setDataVersion((version) => version + 1);
    setNotice('Finding restored to the score.');
  };

  const lineCount = activeFile ? activeFile.content.split(/\r?\n/).length : 0;
  const analysis = useMemo(() => toAnalysisResult(report, activeFile?.name), [report, activeFile]);

  return (
    <div
      className={standalone ? 'min-h-screen bg-canvas p-3 font-sans text-ink-1 sm:p-6' : 'space-y-4'}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void (async () => {
          const dropped = await readDroppedFiles(event.dataTransfer);
          if (dropped.length > 0) await addFiles(dropped);
        })();
      }}
    >
      <div className={standalone ? 'mx-auto w-full max-w-[1320px]' : ''}>
        {/* header */}
        <section className="panel">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {standalone && (
                  <button onClick={onClose} className="btn btn-quiet mr-1 px-2" aria-label="Back to workspace">
                    <ArrowLeft size={14} />
                  </button>
                )}
                <h1 className="display text-[26px] leading-none text-ink-1">Local audit</h1>
                <span className="chip hidden sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-green-400" /> no key needed
                </span>
              </div>
              <p className="mt-1.5 text-[12px] text-ink-3">
                Deterministic rules run in this tab. Edit the code and the findings update as you type. Drop
                files or a folder to map the project too.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={fileInput}
                type="file"
                multiple
                className="hidden"
                onChange={(event) => {
                  if (event.target.files) void addFiles(event.target.files);
                  event.target.value = '';
                }}
              />
              <input
                ref={folderInput}
                type="file"
                multiple
                className="hidden"
                {...({ webkitdirectory: '' } as any)}
                onChange={(event) => {
                  if (event.target.files) void addFiles(event.target.files);
                  event.target.value = '';
                }}
              />
              <button onClick={() => fileInput.current?.click()} disabled={readingFiles} className="btn">
                <FolderOpen size={14} /> {readingFiles ? 'Reading…' : 'Add files'}
              </button>
              <button
                onClick={() => folderInput.current?.click()}
                disabled={readingFiles}
                className="btn btn-quiet"
                aria-label="Add folder"
                title="Add a whole folder. Build folders, binary files, lock files and real .env files are skipped."
              >
                <FolderTree size={14} /> <span className="hidden sm:inline">Add folder</span>
              </button>
              <button onClick={newFile} className="btn btn-quiet">
                <FilePlus2 size={14} /> New file
              </button>
              <button
                onClick={() => setRepoFormOpen((open) => !open)}
                aria-pressed={repoFormOpen}
                className="btn btn-quiet"
              >
                <Github size={14} /> <span className="hidden sm:inline">From GitHub</span>
              </button>
              <button onClick={loadExample} className="btn btn-quiet">
                <Sparkles size={14} /> Example
              </button>
              <button onClick={() => setStudioOpen(true)} className="btn btn-quiet">
                <SlidersHorizontal size={14} /> <span className="hidden sm:inline">Rules</span>
                {report.customRuleCount > 0 && <span className="mono-label">{report.customRuleCount}</span>}
              </button>
              <button
                onClick={() => setReportOpen(true)}
                disabled={report.findings.length === 0}
                title={report.findings.length === 0 ? 'Run a scan first' : 'Open the report'}
                className="btn btn-primary"
              >
                <FileCode2 size={14} /> Report
              </button>
              <button onClick={clearAll} disabled={files.length === 0} className="btn btn-quiet px-2" aria-label="Clear files">
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          {repoFormOpen && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5">
              <input
                value={repoUrl}
                onChange={(event) => setRepoUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void importRepo();
                }}
                placeholder="https://github.com/owner/repo"
                aria-label="Repository to read"
                className="field font-mono text-[12px] sm:max-w-sm sm:flex-1"
              />
              <button onClick={importRepo} disabled={importing || !repoUrl} className="btn btn-primary">
                {importing ? 'Reading…' : 'Read repository'}
              </button>
              <button onClick={() => setRepoFormOpen(false)} className="btn btn-quiet">
                Cancel
              </button>
              <span className="mono-label">up to 100 prioritized source files · server token</span>
            </div>
          )}

          {/* score band */}
          <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3 lg:grid-cols-6">
            <div className="bg-surface px-4 py-3">
              <div className="mono-label">grade</div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span
                  className={`metric text-[26px] ${
                    report.grade === 'A' ? 'text-green-400' : report.grade === 'F' ? 'text-red-300' : 'text-amber-500'
                  }`}
                >
                  {report.grade}
                </span>
                <span className="metric text-[12px] text-ink-3">{report.score}/100</span>
              </div>
            </div>
            {SEVERITIES.map((severity) => (
              <div key={severity} className="bg-surface px-4 py-3">
                <div className="mono-label">{severity.toLowerCase()}</div>
                <div className={`metric mt-0.5 text-[22px] ${report.counts[severity] ? 'text-ink-1' : 'text-ink-3'}`}>
                  {report.counts[severity]}
                </div>
              </div>
            ))}
            <div className="bg-surface px-4 py-3">
              <div className="mono-label">engine</div>
              <div className="metric mt-1 text-[12px] text-ink-2">
                {report.rulesRun} rules · {report.elapsedMs} ms
              </div>
              <div className="mono-label mt-1">
                {countLabel(report.files, 'file')} · {report.lines} lines
              </div>
            </div>
          </div>

          {(resolved > 0 || introduced > 0) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2">
              <span className="mono-label">this session</span>
              {resolved > 0 && (
                <span className="sev sev-ok">
                  <Check size={10} className="mr-1" /> {resolved} resolved
                </span>
              )}
              {introduced > 0 && <span className="sev sev-high">{introduced} new</span>}
              <span className="mono-label">
                baseline: {countLabel(initialKeys?.size ?? 0, 'finding')} at first scan
              </span>
            </div>
          )}
        </section>

        {/* rule packs + filters */}
        <section className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 panel px-4 py-2.5">
          <div
            className="flex items-center gap-0.5 rounded-[7px] border border-line-2 p-0.5"
            role="tablist"
            aria-label="Workbench view"
          >
            {([['findings', 'Findings'], ['map', 'Code map']] as const).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={panelTab === id}
                onClick={() => setPanelTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[11px] transition-colors ${
                  panelTab === id ? 'bg-amber-500/15 text-amber-400' : 'text-ink-3 hover:text-ink-1'
                }`}
              >
                {id === 'map' ? <MapIcon size={12} /> : <ShieldCheck size={12} />}
                {label}
              </button>
            ))}
          </div>

          {panelTab === 'findings' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mono-label mr-1">rule packs</span>
            {PACKS.map((pack) => {
              const on = packs.includes(pack.id);
              return (
                <button
                  key={pack.id}
                  aria-pressed={on}
                  onClick={() =>
                    setPacks((prev) =>
                      prev.includes(pack.id) ? (prev.length === 1 ? prev : prev.filter((p) => p !== pack.id)) : [...prev, pack.id]
                    )
                  }
                  className={`rounded-[6px] border px-2 py-1 text-[11px] transition-colors ${
                    on
                      ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                      : 'border-line-2 text-ink-3 hover:text-ink-1'
                  }`}
                >
                  {pack.label}
                </button>
              );
            })}
          </div>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {notice && (
              <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                <Check size={12} className="text-green-400" /> {notice}
                <button onClick={() => setNotice(null)} aria-label="Dismiss notice" className="text-ink-3 hover:text-ink-1">
                  <X size={11} />
                </button>
              </span>
            )}
            {panelTab === 'findings' && (
            <>
            <label className="mono-label flex items-center gap-1.5">
              min
              <select
                value={minSeverity}
                onChange={(event) => setMinSeverity(event.target.value as Severity)}
                className="rounded-[4px] border border-line-2 bg-canvas px-1.5 py-1 font-mono text-[10px] text-ink-1"
              >
                {[...SEVERITIES].reverse().map((severity) => (
                  <option key={severity} value={severity}>
                    {severity}
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() => setScope(scope === 'file' ? 'all' : 'file')}
              className="btn btn-quiet h-7"
              aria-pressed={scope === 'all'}
            >
              {scope === 'file' ? 'This file' : 'All files'}
            </button>
            </>
            )}
          </div>
        </section>

        {files.length === 0 ? (
          <section className="mt-3 panel">
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-[10px] border border-line-2 bg-surface-2">
                <ShieldCheck size={18} className="text-amber-500" />
              </span>
              <h2 className="mt-3 text-[15px] font-semibold text-ink-1">Drop files or a folder here</h2>
              <p className="mt-1.5 max-w-md text-[12px] leading-relaxed text-ink-3">
                Add source files or a whole folder, start an empty file, or load the example. For a folder,
                build folders, lock files, binary files and real .env files are skipped. Nothing leaves this
                tab: the rules are plain patterns, and the score comes from the matches you can see.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button onClick={() => fileInput.current?.click()} className="btn btn-primary">
                  <FilePlus2 size={14} /> Choose files
                </button>
                <button onClick={() => folderInput.current?.click()} className="btn btn-quiet">
                  <FolderTree size={14} /> Choose folder
                </button>
                <button onClick={newFile} className="btn">
                  <FileCode2 size={14} /> New file
                </button>
                <button onClick={loadExample} className="btn btn-quiet">
                  <Play size={14} /> Load example
                </button>
              </div>
              <div className="mono-label mt-6">rules, score and remediation are computed here</div>
            </div>
          </section>
        ) : panelTab === 'map' ? (
          <div className="mt-3">
            <CodeMap files={deferredFiles} activeFileName={activeFile?.name} onOpen={openInEditor} />
          </div>
        ) : (
          <div className="mt-3 grid gap-3 lg:grid-cols-[200px_minmax(0,1fr)_330px]">
            {/* files */}
            <aside className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-3 py-2">
                <span className="mono-label">files</span>
                <span className="mono-label">{files.length}</span>
              </div>
              <ul className="max-h-64 divide-y divide-line overflow-y-auto lg:max-h-none">
                {files.map((file) => {
                  const active = activeFile?.id === file.id;
                  const count = fileCounts.get(file.name) || 0;
                  return (
                    <li key={file.id}>
                      <button
                        onClick={() => setActiveId(file.id)}
                        aria-current={active ? 'true' : undefined}
                        className={`flex w-full items-center gap-2 px-3 py-2 text-left ${
                          active ? 'bg-surface-3' : 'hover:bg-surface-2'
                        }`}
                      >
                        <FileCode2 size={13} className={active ? 'shrink-0 text-amber-500' : 'shrink-0 text-ink-3'} />
                        <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-2">{file.name}</span>
                        {count > 0 && <span className="sev sev-high shrink-0">{count}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </aside>

            {/* editor */}
            <section className="panel flex min-h-[340px] flex-col overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
                <span className="min-w-0 truncate font-mono text-[11px] text-ink-2">{activeFile?.name}</span>
                <span className="mono-label shrink-0">{lineCount} lines · editable</span>
              </div>
              <div className="flex min-h-0 flex-1">
                <div
                  ref={gutter}
                  aria-hidden="true"
                  className="scrollbar-hide h-[340px] w-10 shrink-0 overflow-hidden border-r border-line bg-canvas px-1.5 py-3 text-right font-mono text-[11px] leading-5 text-ink-3 lg:h-[520px]"
                >
                  {Array.from({ length: lineCount }, (_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
                <textarea
                  ref={editor}
                  value={activeFile?.content || ''}
                  onChange={(event) => updateContent(event.target.value)}
                  onScroll={(event) => {
                    if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop;
                  }}
                  spellCheck={false}
                  aria-label={`Source of ${activeFile?.name}`}
                  className="scrollbar-hide h-[340px] min-w-0 flex-1 resize-none bg-canvas px-3 py-3 font-mono text-[12px] leading-5 text-ink-1 outline-none lg:h-[520px]"
                />
              </div>
            </section>

            {/* findings */}
            <aside className="panel flex flex-col overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
                <span className="mono-label">findings</span>
                <span className="mono-label">
                  {packFindings.length} / {report.findings.length}
                </span>
              </div>

              {packFindings.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <Check size={16} className="mx-auto text-green-400" />
                  <p className="mt-2 text-[12px] text-ink-2">
                    {report.findings.length === 0 ? 'No rule matched this code.' : 'No finding at this filter.'}
                  </p>
                  <p className="mono-label mt-1">edit the code to re-run the rules</p>
                </div>
              ) : (
                <ul className="max-h-[420px] divide-y divide-line overflow-y-auto lg:max-h-[520px]">
                  {packFindings.map((finding) => {
                    const fixable =
                      activeFile && finding.file === activeFile.name ? safeFixFor(finding, activeFile.content) : null;
                    return (
                      <li key={finding.key} className="px-3 py-2.5">
                        <button onClick={() => jumpTo(finding)} className="group block w-full text-left">
                          <div className="flex items-center gap-2">
                            <span className={`sev ${SEV_CLASS[finding.severity]}`}>{finding.severity}</span>
                            <span className="mono-label truncate">{finding.cwe}</span>
                            <ChevronRight
                              size={12}
                              className="ml-auto shrink-0 text-transparent group-hover:text-amber-500"
                            />
                          </div>
                          <p className="mt-1.5 text-[12.5px] font-medium leading-snug text-ink-1">{finding.title}</p>
                          <p className="mono-label mt-1 truncate">
                            {finding.file}:{finding.line} · {finding.confidence}% confidence
                          </p>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-3">{finding.message}</p>
                          <p className="mt-1.5 border-l border-amber-500/50 pl-2 text-[11px] leading-relaxed text-ink-2">
                            {finding.remediation}
                          </p>
                        </button>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {fixable && (
                            <button
                              onClick={() => applyFix(finding)}
                              className="btn btn-quiet h-6 px-2 text-[10.5px]"
                              title={`${fixable.before.trim()} → ${fixable.after.trim()}`}
                            >
                              <Wrench size={11} /> Apply fix
                            </button>
                          )}
                          <button
                            onClick={() => acceptRisk(finding)}
                            className="btn btn-quiet h-6 px-2 text-[10.5px]"
                            title="Remove this finding from the score and keep it in the accepted list"
                          >
                            <ShieldOff size={11} /> Accept
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="mt-auto border-t border-line px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="mono-label flex items-center gap-1">
                    <Gauge size={11} /> risk index
                  </span>
                  <span className="metric text-[12px] text-ink-2">
                    {Math.round(report.findings.reduce((sum, f) => sum + f.weight, 0) * 10) / 10}
                  </span>
                </div>
                <p className="mono-label mt-1">severity × confidence × exposure</p>
              </div>
            </aside>
          </div>
        )}

        {files.length > 0 && (
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <section className="panel overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-1">
                  <Route size={14} className="text-amber-500" /> Attack paths
                </h2>
                <span className="mono-label">{report.paths.length} reached</span>
              </div>

              {report.paths.length === 0 ? (
                <p className="px-4 py-6 text-[11.5px] leading-relaxed text-ink-3">
                  No request data reaches a dangerous call in this snapshot. Paths appear when a finding sits
                  near a source such as req.query or req.body.
                </p>
              ) : (
                <ul className="max-h-64 divide-y divide-line overflow-y-auto">
                  {report.paths.map((path) => (
                    <li key={path.id}>
                      <button
                        onClick={() => focusLine(path.file, path.line)}
                        className="w-full px-4 py-2.5 text-left hover:bg-surface-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`sev ${SEV_CLASS[path.severity]}`}>{path.severity}</span>
                          {path.handler ? (
                            <span className="chip">{path.handler}</span>
                          ) : (
                            <span className="mono-label">no route handler</span>
                          )}
                          <span className="mono-label ml-auto truncate">
                            {path.file}:{path.line}
                          </span>
                        </div>
                        <p className="mt-1.5 font-mono text-[11px] text-ink-2">
                          {path.source} <span className="text-amber-500">→</span> {path.sink}
                        </p>
                        <p className="mt-1 truncate font-mono text-[10.5px] text-ink-3">{path.excerpt}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-1">
                  <ShieldOff size={14} className="text-ink-2" /> Accepted risk
                </h2>
                <span className="mono-label">{suppressions.length} accepted</span>
              </div>

              {suppressions.length === 0 ? (
                <p className="px-4 py-6 text-[11.5px] leading-relaxed text-ink-3">
                  Nothing accepted yet. Use Accept on a finding after a review. Accepted findings leave the
                  score and stay listed here with their reason.
                </p>
              ) : (
                <ul className="max-h-64 divide-y divide-line overflow-y-auto">
                  {suppressions.map((entry) => (
                    <li key={entry.key} className="flex items-start gap-3 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] text-ink-1">{entry.title}</p>
                        <p className="mono-label mt-0.5 truncate">
                          {entry.file}:{entry.line} · {new Date(entry.at).toLocaleDateString()}
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-ink-3">{entry.reason}</p>
                      </div>
                      <button onClick={() => restoreRisk(entry.key)} className="btn btn-quiet h-6 shrink-0 px-2 text-[10.5px]">
                        <Undo2 size={11} /> Restore
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>

      <RuleStudio
        open={studioOpen}
        onClose={() => setStudioOpen(false)}
        sample={activeFile?.content || ''}
        onChanged={() => setDataVersion((version) => version + 1)}
      />

      {reportOpen && (
        <ReportExport
          result={analysis}
          target={activeFile?.name || 'local audit'}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}
