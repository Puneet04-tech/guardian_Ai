import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Copy,
  Download,
  FileCode2,
  Flame,
  KeyRound,
  Layers,
  ListTree,
  Map as MapIcon,
  Network,
  Route,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  buildCodeMap,
  searchCode,
  type CodeSymbol,
  type SymbolKind,
} from '../engine/codemap';
import {
  LAYER_INFO,
  analyzeArchitecture,
  buildBrief,
  buildTour,
  changeImpact,
} from '../engine/atlas';
import { downloadText } from '../lib/report';
import { countLabel } from '../lib/format';

interface MapFile {
  id: string;
  name: string;
  content: string;
}

type Tab = 'overview' | 'tour' | 'architecture' | 'symbols' | 'routes' | 'deps' | 'impact' | 'brief' | 'search';

const KIND_LABEL: Record<SymbolKind, string> = {
  function: 'fn',
  component: 'ui',
  class: 'class',
  method: 'method',
  interface: 'iface',
  type: 'type',
  variable: 'var',
};

const KIND_CLASS: Record<SymbolKind, string> = {
  function: 'text-amber-400 border-amber-500/40',
  component: 'text-green-400 border-green-500/40',
  class: 'text-blue-300 border-blue-400/40',
  method: 'text-ink-2 border-line-2',
  interface: 'text-ink-2 border-line-2',
  type: 'text-ink-2 border-line-2',
  variable: 'text-ink-3 border-line-2',
};

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'tour', label: 'Tour' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'symbols', label: 'Symbols' },
  { id: 'routes', label: 'Routes' },
  { id: 'deps', label: 'Dependencies' },
  { id: 'impact', label: 'Impact' },
  { id: 'brief', label: 'Brief' },
  { id: 'search', label: 'Search' },
];

const RISK_CLASS: Record<'low' | 'medium' | 'high', string> = {
  low: 'sev-ok',
  medium: 'sev-high',
  high: 'sev-critical',
};

const RISK_LABEL: Record<'low' | 'medium' | 'high', string> = {
  low: 'low impact',
  medium: 'medium impact',
  high: 'high impact',
};

const MethodBadge = ({ method }: { method: string }) => (
  <span className="inline-flex min-w-[46px] justify-center rounded-[4px] border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-amber-400">
    {method}
  </span>
);

const OpenRow = ({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button
    onClick={onClick}
    className="group flex w-full items-start gap-2 px-4 py-2 text-left transition-colors hover:bg-surface-2"
  >
    <span className="min-w-0 flex-1">{children}</span>
    <ChevronRight size={12} className="mt-1 shrink-0 text-transparent group-hover:text-amber-500" />
  </button>
);

const EmptyLine = ({ text }: { text: string }) => (
  <p className="px-4 py-5 text-[11.5px] leading-relaxed text-ink-3">{text}</p>
);

const SectionTitle = ({ children, count }: { children: React.ReactNode; count?: string }) => (
  <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
    <h3 className="mono-label">{children}</h3>
    {count && <span className="mono-label">{count}</span>}
  </div>
);

export default function CodeMap({
  files,
  activeFileName,
  onOpen,
}: {
  files: MapFile[];
  activeFileName?: string | null;
  onOpen: (fileName: string, line: number) => void;
}) {
  const [tab, setTab] = useState<Tab>('overview');
  const [query, setQuery] = useState('');
  const [regexMode, setRegexMode] = useState(false);
  const [symbolFilter, setSymbolFilter] = useState('');
  const [depFile, setDepFile] = useState<string | null>(activeFileName || null);
  const [impactFile, setImpactFile] = useState<string | null>(activeFileName || null);
  const [copied, setCopied] = useState<'idle' | 'done' | 'fail'>('idle');

  const deferredFiles = useDeferredValue(files);
  const sources = useMemo(
    () => deferredFiles.map((file) => ({ name: file.name, content: file.content })),
    [deferredFiles]
  );
  const map = useMemo(() => buildCodeMap(sources), [sources]);

  const deferredQuery = useDeferredValue(query);
  const searchResult = useMemo(
    () =>
      tab === 'search'
        ? searchCode(sources, deferredQuery, regexMode)
        : { hits: [], truncated: false, error: undefined as string | undefined },
    [tab, sources, deferredQuery, regexMode]
  );

  const architecture = useMemo(
    () => (tab === 'architecture' ? analyzeArchitecture(sources, map) : null),
    [tab, sources, map]
  );
  const tour = useMemo(() => (tab === 'tour' ? buildTour(sources, map) : []), [tab, sources, map]);
  const impactTarget = useMemo(() => {
    if (impactFile && files.some((file) => file.name === impactFile)) return impactFile;
    if (activeFileName && files.some((file) => file.name === activeFileName)) return activeFileName;
    return files[0]?.name || null;
  }, [impactFile, activeFileName, files]);
  const impact = useMemo(
    () => (tab === 'impact' && impactTarget ? changeImpact(sources, impactTarget, map) : null),
    [tab, impactTarget, sources, map]
  );
  const brief = useMemo(() => (tab === 'brief' ? buildBrief(sources, map) : ''), [tab, sources, map]);

  const tabsWithCount: Record<Tab, string> = {
    overview: '',
    tour: '',
    architecture: architecture && architecture.violations.length > 0 ? String(architecture.violations.length) : '',
    symbols: String(map.totals.symbols),
    routes: String(map.totals.routes),
    deps: String(map.totals.edges),
    impact: '',
    brief: '',
    search: '',
  };

  const copyBrief = async () => {
    try {
      await navigator.clipboard.writeText(brief);
      setCopied('done');
    } catch {
      setCopied('fail');
    }
    window.setTimeout(() => setCopied('idle'), 1800);
  };

  const maxLangLines = Math.max(1, ...map.languages.map((row) => row.lines));
  const maxHub = Math.max(1, ...map.hubs.map((row) => row.count));

  const filteredSymbols = useMemo(() => {
    const needle = symbolFilter.trim().toLowerCase();
    const rows: CodeSymbol[] = needle
      ? map.symbols.filter(
          (symbol) =>
            symbol.name.toLowerCase().includes(needle) || symbol.file.toLowerCase().includes(needle)
        )
      : map.symbols;
    return rows.slice(0, 200);
  }, [map.symbols, symbolFilter]);

  const dependencyFile = depFile && files.some((f) => f.name === depFile) ? depFile : activeFileName || files[0]?.name || null;
  const outgoing = dependencyFile ? map.edges.filter((edge) => edge.from === dependencyFile) : [];
  const incoming = dependencyFile ? map.edges.filter((edge) => edge.to === dependencyFile) : [];

  const open = (fileName: string, line: number) => onOpen(fileName, line);

  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-wrap items-center gap-1 border-b border-line px-2 py-1.5 sm:px-3">
        {TABS.map((item) => {
          const on = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              aria-pressed={on}
              className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[11.5px] transition-colors ${
                on
                  ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                  : 'border-transparent text-ink-3 hover:text-ink-1'
              }`}
            >
              {item.label}
              {tabsWithCount[item.id] && <span className="mono-label">{tabsWithCount[item.id]}</span>}
            </button>
          );
        })}
        <span className="mono-label ml-auto hidden pr-1 md:inline">map of {countLabel(deferredFiles.length, 'loaded file')}</span>
      </div>

      {tab === 'overview' && (
        <div>
          {map.totals.files === 0 ? (
            <EmptyLine text="No file loaded. Add files or read a repository to see its map." />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: 'files', value: map.totals.files },
                  { label: 'lines', value: map.totals.lines, hint: `${map.totals.codeLines} code` },
                  { label: 'functions', value: map.totals.functions },
                  { label: 'components', value: map.totals.components },
                  { label: 'routes', value: map.totals.routes },
                  { label: 'todos', value: map.totals.todos },
                ].map((tile) => (
                  <div key={tile.label} className="bg-surface px-4 py-3">
                    <div className="mono-label">{tile.label}</div>
                    <div className="metric mt-0.5 text-[20px] text-ink-1">{tile.value}</div>
                    {tile.hint && <div className="mono-label mt-0.5">{tile.hint}</div>}
                  </div>
                ))}
              </div>

              <div className="grid gap-px bg-line lg:grid-cols-2">
                <div className="bg-surface">
                  <SectionTitle>languages</SectionTitle>
                  {map.languages.length === 0 ? (
                    <EmptyLine text="No source file with a known extension." />
                  ) : (
                    <ul className="space-y-2 px-4 py-3">
                      {map.languages.map((row) => (
                        <li key={row.name}>
                          <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                            <span className="text-ink-1">{row.name}</span>
                            <span className="mono-label">
                              {countLabel(row.files, 'file')} · {row.lines} lines
                            </span>
                          </div>
                          <div
                            className="mt-1 h-1 overflow-hidden rounded-full bg-canvas"
                            role="progressbar"
                            aria-label={`${row.name} share of lines`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round((row.lines / maxLangLines) * 100)}
                          >
                            <div
                              className="h-full rounded-full bg-amber-500/70"
                              style={{
                                width: `${Math.max(0, Math.min(100, Math.round((row.lines / maxLangLines) * 100)))}%`,
                              }}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="bg-surface">
                  <SectionTitle count={countLabel(map.files.length, 'file')}>largest files</SectionTitle>
                  <ul className="max-h-56 divide-y divide-line overflow-y-auto">
                    {map.files.slice(0, 10).map((file) => (
                      <li key={file.name}>
                        <OpenRow onClick={() => open(file.name, 1)}>
                          <div className="flex items-center gap-2">
                            <FileCode2 size={12} className="shrink-0 text-ink-3" />
                            <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-2">{file.name}</span>
                            <span className="mono-label shrink-0">{file.lines} lines</span>
                          </div>
                        </OpenRow>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-surface">
                  <SectionTitle count={`${map.hotspots.length} listed`}>hardest functions</SectionTitle>
                  {map.hotspots.length === 0 ? (
                    <EmptyLine text="No function is longer than 20 lines or nested deeper than 4 levels in the loaded files." />
                  ) : (
                    <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                      {map.hotspots.slice(0, 10).map((spot) => (
                        <li key={`${spot.file}:${spot.name}:${spot.line}`}>
                          <OpenRow onClick={() => open(spot.file, spot.line)}>
                            <div className="flex flex-wrap items-center gap-2">
                              <Flame size={12} className="shrink-0 text-amber-500" />
                              <span className="font-mono text-[11.5px] text-ink-1">{spot.name}</span>
                              <span className="mono-label">
                                {spot.length} lines · depth {spot.nesting}
                              </span>
                            </div>
                            <p className="mono-label mt-1 truncate">
                              {spot.file}:{spot.line}
                            </p>
                          </OpenRow>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="bg-surface">
                  <SectionTitle count={`${map.todos.length} found`}>todo / fixme</SectionTitle>
                  {map.todos.length === 0 ? (
                    <EmptyLine text="No TODO, FIXME, HACK or XXX marker in the loaded files." />
                  ) : (
                    <ul className="max-h-56 divide-y divide-line overflow-y-auto">
                      {map.todos.slice(0, 10).map((todo) => (
                        <li key={`${todo.file}:${todo.line}:${todo.tag}`}>
                          <OpenRow onClick={() => open(todo.file, todo.line)}>
                            <div className="flex items-center gap-2">
                              <span className="chip shrink-0">{todo.tag}</span>
                              <span className="min-w-0 flex-1 truncate text-[11.5px] text-ink-2">
                                {todo.text || '(no text)'}
                              </span>
                            </div>
                            <p className="mono-label mt-1 truncate">
                              {todo.file}:{todo.line}
                            </p>
                          </OpenRow>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'tour' && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-[11.5px] text-ink-2">
              <Compass size={13} className="text-amber-500" /> A reading order built from imports, routes and file roles
            </span>
            <span className="mono-label">{countLabel(tour.length, 'step')}</span>
          </div>
          {tour.length === 0 ? (
            <EmptyLine text="Load a few files to build a reading order." />
          ) : (
            <ol className="max-h-[460px] divide-y divide-line overflow-y-auto">
              {tour.map((step) => (
                <li key={`${step.index}:${step.file}:${step.line}`}>
                  <OpenRow onClick={() => open(step.file, step.line)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-amber-500/50 bg-amber-500/10 font-mono text-[10px] text-amber-400">
                        {step.index}
                      </span>
                      <span className="min-w-0 flex-1 text-[12.5px] font-medium text-ink-1">{step.title}</span>
                      <span className="chip shrink-0">{step.tag}</span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-2">{step.why}</p>
                    <p className="mono-label mt-1.5 truncate">
                      {step.file}:{step.line} · {step.meta}
                    </p>
                  </OpenRow>
                </li>
              ))}
            </ol>
          )}
          <p className="mono-label border-t border-line px-4 py-2 leading-relaxed">
            the order follows static imports and route calls · use it as a guide, not a rule
          </p>
        </div>
      )}

      {tab === 'architecture' && (
        <div>
          {!architecture || architecture.layers.length === 0 ? (
            <EmptyLine text="No file loaded. Add files or read a repository to see its layers." />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <span className="flex items-center gap-1.5 text-[11.5px] text-ink-2">
                  <Layers size={13} className="text-amber-500" /> Files grouped by role, with the imports that cross a layer
                </span>
                <span className="mono-label">{countLabel(architecture.layers.length, 'layer')}</span>
              </div>

              <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
                {architecture.layers.map((layer) => (
                  <div key={layer.id} className="bg-surface px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="mono-label">{layer.short}</span>
                      <span className="mono-label">{countLabel(layer.files, 'file')}</span>
                    </div>
                    <div className="mt-1 text-[13px] font-medium text-ink-1">{layer.label}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-3">{layer.hint}</p>
                    <div className="mono-label mt-2 flex flex-wrap gap-x-3">
                      <span>{layer.lines} lines</span>
                      <span>{layer.outbound} out</span>
                      <span>{layer.inbound} in</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-px bg-line lg:grid-cols-2">
                <div className="min-w-0 bg-surface">
                  <SectionTitle count={countLabel(architecture.links.length, 'cross-layer link')}>how layers link</SectionTitle>
                  {architecture.links.length === 0 ? (
                    <EmptyLine text="No import link connects two loaded files. Load a full repository to see how the layers depend on each other." />
                  ) : (
                    <ul className="max-h-64 divide-y divide-line overflow-y-auto">
                      {architecture.links.map((link) => (
                        <li key={`${link.from}->${link.to}`} className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                            <span className="text-ink-1">{LAYER_INFO[link.from].label}</span>
                            <span className="text-amber-500">→</span>
                            <span className="text-ink-1">{LAYER_INFO[link.to].label}</span>
                            <span className="mono-label ml-auto">{countLabel(link.count, 'import')}</span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {link.sample.slice(0, 2).map((edge, index) => (
                              <button
                                key={`${edge.from}->${edge.to}-${index}`}
                                onClick={() => open(edge.from, 1)}
                                className="max-w-full truncate rounded-[4px] border border-line-2 px-1.5 py-0.5 font-mono text-[10.5px] text-ink-2 hover:border-amber-500/50 hover:text-amber-400"
                                title={`${edge.from} → ${edge.to}`}
                              >
                                {edge.from.split('/').pop()} → {edge.to.split('/').pop()}
                              </button>
                            ))}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {architecture.sameLayer > 0 && (
                    <p className="mono-label border-t border-line px-4 py-2">
                      {countLabel(architecture.sameLayer, 'import link')} stay inside one layer
                    </p>
                  )}
                </div>

                <div className="min-w-0 bg-surface">
                  <SectionTitle count={countLabel(architecture.violations.length, 'group')}>layer warnings</SectionTitle>
                  {architecture.violations.length === 0 ? (
                    <div className="flex items-start gap-2 px-4 py-4">
                      <Check size={13} className="mt-0.5 shrink-0 text-green-400" />
                      <p className="text-[11.5px] leading-relaxed text-ink-2">
                        No upward dependency found. Data and logic do not import screens or request handlers.
                      </p>
                    </div>
                  ) : (
                    <ul className="max-h-64 divide-y divide-line overflow-y-auto">
                      {architecture.violations.map((group) => (
                        <li key={`${group.from}->${group.to}`} className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <ShieldAlert size={12} className="shrink-0 text-amber-500" />
                            <span className="text-[11.5px] font-medium text-ink-1">
                              {LAYER_INFO[group.from].label} → {LAYER_INFO[group.to].label}
                            </span>
                            <span className="mono-label ml-auto">{countLabel(group.count, 'link')}</span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-ink-3">{group.reason}</p>
                          <div className="mt-1.5 space-y-1">
                            {group.edges.map((edge, index) => (
                              <button
                                key={`${edge.from}->${edge.to}-${index}`}
                                onClick={() => open(edge.from, 1)}
                                className="block w-full truncate text-left font-mono text-[10.5px] text-ink-2 hover:text-amber-400"
                              >
                                {edge.from} → {edge.to}
                              </button>
                            ))}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="min-w-0 bg-surface lg:col-span-2">
                  <SectionTitle count={countLabel(architecture.env.vars.length, 'variable')}>environment variables</SectionTitle>
                  {architecture.env.vars.length === 0 ? (
                    <EmptyLine text="No process.env, import.meta.env, os.environ or similar read found in the loaded files." />
                  ) : (
                    <>
                      {architecture.env.exampleFile ? (
                        <p className="border-b border-line px-4 py-2 text-[11px] leading-relaxed text-ink-3">
                          Checked against <span className="font-mono text-ink-2">{architecture.env.exampleFile}</span>:{' '}
                          {architecture.env.documentedCount} listed, {architecture.env.undocumentedCount} not listed.
                        </p>
                      ) : (
                        <p className="border-b border-line px-4 py-2 text-[11px] leading-relaxed text-ink-3">
                          Load a <span className="font-mono text-ink-2">.env.example</span> file to check which variables
                          are missing from the template.
                        </p>
                      )}
                      <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                        {architecture.env.vars.slice(0, 80).map((entry) => (
                          <li key={entry.name}>
                            <OpenRow onClick={() => open(entry.first.file, entry.first.line)}>
                              <div className="flex flex-wrap items-center gap-2">
                                <KeyRound size={11} className="shrink-0 text-ink-3" />
                                <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-ink-1">{entry.name}</span>
                                {entry.secretLike && <span className="sev sev-high shrink-0">secret-like</span>}
                                {entry.documented === false && <span className="sev sev-critical shrink-0">not in template</span>}
                                {entry.documented === true && <span className="sev sev-ok shrink-0">listed</span>}
                              </div>
                              <p className="mono-label mt-1 truncate">
                                {countLabel(entry.usages, 'use')} in {countLabel(entry.files.length, 'file')} · {entry.first.file}:{entry.first.line}
                              </p>
                            </OpenRow>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'symbols' && (
        <div>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
            <ListTree size={13} className="text-amber-500" />
            <input
              value={symbolFilter}
              onChange={(event) => setSymbolFilter(event.target.value)}
              placeholder="Filter by name or file"
              aria-label="Filter symbols"
              className="field h-7 max-w-xs flex-1 font-mono text-[11.5px]"
            />
            <span className="mono-label">
              {filteredSymbols.length} of {map.symbols.length} shown
            </span>
          </div>
          {filteredSymbols.length === 0 ? (
            <EmptyLine
              text={
                map.symbols.length === 0
                  ? 'No function, class or component found. Symbols come from JavaScript, TypeScript, Python, Go, Java, C#, Kotlin, PHP and Ruby files.'
                  : 'No symbol matches this filter.'
              }
            />
          ) : (
            <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
              {filteredSymbols.map((symbol, index) => (
                <li key={`${symbol.file}:${symbol.line}:${symbol.name}:${index}`}>
                  <OpenRow onClick={() => open(symbol.file, symbol.line)}>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex min-w-[46px] shrink-0 justify-center rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] ${KIND_CLASS[symbol.kind]}`}
                      >
                        {KIND_LABEL[symbol.kind]}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-ink-1">{symbol.name}</span>
                      {symbol.exported && <span className="mono-label shrink-0">exported</span>}
                      <span className="mono-label hidden shrink-0 truncate sm:inline">
                        {symbol.file}:{symbol.line}
                      </span>
                    </div>
                  </OpenRow>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'routes' && (
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-[11.5px] text-ink-2">
              <Route size={13} className="text-amber-500" /> HTTP paths found in the loaded files
            </span>
            <span className="mono-label">{countLabel(map.routes.length, 'route')}</span>
          </div>
          {map.routes.length === 0 ? (
            <EmptyLine text="No route found. The map reads app.get('/path') style calls, FastAPI and Flask decorators, Next.js pages/api and app/api files, Gin handlers, Spring mappings and Laravel routes." />
          ) : (
            <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
              {map.routes.map((route, index) => (
                <li key={`${route.file}:${route.line}:${route.path}:${index}`}>
                  <OpenRow onClick={() => open(route.file, route.line)}>
                    <div className="flex items-center gap-2.5">
                      <MethodBadge method={route.method} />
                      <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-ink-1">{route.path}</span>
                      <span className="mono-label hidden shrink-0 truncate sm:inline">
                        {route.file}:{route.line}
                      </span>
                    </div>
                  </OpenRow>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'deps' && (
        <div>
          {map.totals.files === 0 ? (
            <EmptyLine text="No file loaded." />
          ) : (
            <>
              <div className="grid gap-px bg-line lg:grid-cols-2">
                <div className="bg-surface">
                  <SectionTitle count={countLabel(map.edges.length, 'import link')}>most imported files</SectionTitle>
                  {map.hubs.length === 0 ? (
                    <EmptyLine text="No file imports another loaded file. Read a full repository to see the import graph; single pasted files have no links." />
                  ) : (
                    <ul className="space-y-2 px-4 py-3">
                      {map.hubs.map((hub) => (
                        <li key={hub.file}>
                          <button onClick={() => open(hub.file, 1)} className="block w-full text-left">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-2">{hub.file}</span>
                              <span className="mono-label shrink-0">used by {hub.count}</span>
                            </div>
                            <div
                              className="mt-1 h-1 overflow-hidden rounded-full bg-canvas"
                              role="progressbar"
                              aria-label={`${hub.file} import count share`}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={Math.round((hub.count / maxHub) * 100)}
                            >
                              <div
                                className="h-full rounded-full bg-amber-500/70"
                                style={{
                                  width: `${Math.max(0, Math.min(100, Math.round((hub.count / maxHub) * 100)))}%`,
                                }}
                              />
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="bg-surface">
                  <SectionTitle count={`${map.cycles.length} found`}>import cycles</SectionTitle>
                  {map.cycles.length === 0 ? (
                    <EmptyLine text="No circular import in the loaded files. Each file can load without waiting for another." />
                  ) : (
                    <ul className="max-h-64 divide-y divide-line overflow-y-auto">
                      {map.cycles.map((cycle, index) => (
                        <li key={index} className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {cycle.map((file, i) => (
                              <React.Fragment key={`${file}:${i}`}>
                                <button
                                  onClick={() => open(file, 1)}
                                  className="max-w-full truncate rounded-[4px] border border-line-2 px-1.5 py-0.5 font-mono text-[10.5px] text-ink-2 hover:border-amber-500/50 hover:text-amber-400"
                                >
                                  {file.split('/').pop()}
                                </button>
                                {i < cycle.length - 1 && <span className="text-[10px] text-amber-500">→</span>}
                              </React.Fragment>
                            ))}
                          </div>
                          <p className="mono-label mt-1">circular: these files import each other</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="bg-surface">
                  <SectionTitle count={`${dependencyFile ? `${incoming.length} in · ${outgoing.length} out` : ''}`}>
                    links of one file
                  </SectionTitle>
                  {!dependencyFile ? (
                    <EmptyLine text="Select a file to see its links." />
                  ) : (
                    <div className="px-4 py-3">
                      <label className="mono-label block" htmlFor="codemap-dep-file">
                        file
                      </label>
                      <select
                        id="codemap-dep-file"
                        value={dependencyFile}
                        onChange={(event) => setDepFile(event.target.value)}
                        className="field mt-1.5 h-7 w-full font-mono text-[11px]"
                      >
                        {files.map((file) => (
                          <option key={file.id} value={file.name}>
                            {file.name}
                          </option>
                        ))}
                      </select>

                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div>
                          <div className="mono-label">imports ({outgoing.length})</div>
                          {outgoing.length === 0 ? (
                            <p className="mt-1 text-[11px] text-ink-3">No local import.</p>
                          ) : (
                            <ul className="mt-1 space-y-1">
                              {outgoing.map((edge) => (
                                <li key={edge.to}>
                                  <button
                                    onClick={() => open(edge.to, 1)}
                                    className="block w-full truncate text-left font-mono text-[11px] text-ink-2 hover:text-amber-400"
                                    title={`import '${edge.specifier}'`}
                                  >
                                    → {edge.to}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div>
                          <div className="mono-label">imported by ({incoming.length})</div>
                          {incoming.length === 0 ? (
                            <p className="mt-1 text-[11px] text-ink-3">No loaded file imports this one.</p>
                          ) : (
                            <ul className="mt-1 space-y-1">
                              {incoming.map((edge) => (
                                <li key={edge.from}>
                                  <button
                                    onClick={() => open(edge.from, 1)}
                                    className="block w-full truncate text-left font-mono text-[11px] text-ink-2 hover:text-amber-400"
                                  >
                                    ← {edge.from}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-surface">
                  <SectionTitle count={countLabel(map.external.length, 'package')}>external packages</SectionTitle>
                  {map.external.length === 0 ? (
                    <EmptyLine text="No third-party package imported in the loaded files." />
                  ) : (
                    <ul className="max-h-56 divide-y divide-line overflow-y-auto">
                      {map.external.map((pkg) => (
                        <li key={pkg.name} className="flex items-center gap-2 px-4 py-2">
                          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-1">{pkg.name}</span>
                          <span className="mono-label shrink-0">
                            {countLabel(pkg.count, 'import')} in {countLabel(pkg.files, 'file')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {map.isolated.length > 0 && (
                    <div className="border-t border-line px-4 py-3">
                      <div className="mono-label">not linked to any other loaded file ({map.isolated.length})</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {map.isolated.slice(0, 20).map((name) => (
                          <button
                            key={name}
                            onClick={() => open(name, 1)}
                            className="max-w-full truncate rounded-[4px] border border-line-2 px-1.5 py-0.5 font-mono text-[10.5px] text-ink-2 hover:border-amber-500/50 hover:text-amber-400"
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                      <p className="mono-label mt-2 leading-relaxed">
                        entry files such as index, main, server, app and pages/api are not listed here
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'impact' && (
        <div>
          {!impact ? (
            <EmptyLine text="Load files and choose one to see what a change can touch." />
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-2 border-b border-line px-4 py-2.5">
                <div className="min-w-[180px] flex-1">
                  <label className="mono-label block" htmlFor="codemap-impact-file">
                    file to change
                  </label>
                  <select
                    id="codemap-impact-file"
                    value={impact.file}
                    onChange={(event) => setImpactFile(event.target.value)}
                    className="field mt-1.5 h-7 w-full font-mono text-[11px]"
                  >
                    {files.map((file) => (
                      <option key={file.id} value={file.name}>
                        {file.name}
                      </option>
                    ))}
                  </select>
                </div>
                <span className={`sev ${RISK_CLASS[impact.risk]} shrink-0`}>
                  {RISK_LABEL[impact.risk]} · {impact.riskScore}/100
                </span>
                <button onClick={() => open(impact.file, 1)} className="btn btn-quiet h-7 px-2 text-[10.5px]">
                  Open file
                </button>
              </div>

              <p className="border-b border-line px-4 py-2.5 text-[11.5px] leading-relaxed text-ink-2">{impact.summary}</p>

              <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-5">
                {[
                  { label: 'direct importers', value: impact.direct.length },
                  { label: 'all dependents', value: impact.dependents.length },
                  { label: 'imports', value: impact.imports.length },
                  { label: 'routes touched', value: impact.routes.length },
                  { label: 'tests touched', value: impact.tests.length },
                ].map((tile) => (
                  <div key={tile.label} className="bg-surface px-4 py-3">
                    <div className="mono-label">{tile.label}</div>
                    <div className="metric mt-0.5 text-[20px] text-ink-1">{tile.value}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-px bg-line lg:grid-cols-2">
                <div className="min-w-0 bg-surface">
                  <SectionTitle count={countLabel(impact.dependents.length, 'file')}>files that depend on it</SectionTitle>
                  {impact.dependents.length === 0 ? (
                    <EmptyLine text="No loaded file imports this file. In the loaded set, the change stays in one file." />
                  ) : (
                    <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                      {impact.dependents.map((item) => (
                        <li key={item.file}>
                          <OpenRow onClick={() => open(item.file, 1)}>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-ink-1">{item.file}</span>
                              <span className="mono-label shrink-0">{LAYER_INFO[item.layer].short}</span>
                              <span className="mono-label shrink-0">
                                {item.depth === 1 ? 'direct' : `${countLabel(item.depth - 1, 'hop')} away`}
                              </span>
                            </div>
                          </OpenRow>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="min-w-0 bg-surface">
                  <SectionTitle count={countLabel(impact.routes.length, 'route')}>routes in the change</SectionTitle>
                  {impact.routes.length === 0 ? (
                    <EmptyLine text="No HTTP route lives in this file or in a file that imports it." />
                  ) : (
                    <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                      {impact.routes.map((route, index) => (
                        <li key={`${route.file}:${route.line}:${route.method}:${route.path}:${index}`}>
                          <OpenRow onClick={() => open(route.file, route.line)}>
                            <div className="flex items-center gap-2.5">
                              <MethodBadge method={route.method} />
                              <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-ink-1">{route.path}</span>
                              <span className="mono-label hidden shrink-0 truncate sm:inline">
                                {route.file}:{route.line}
                              </span>
                            </div>
                          </OpenRow>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="min-w-0 bg-surface">
                  <SectionTitle count={countLabel(impact.imports.length, 'file')}>this file imports</SectionTitle>
                  {impact.imports.length === 0 ? (
                    <EmptyLine text="No loaded file is imported by this one." />
                  ) : (
                    <ul className="max-h-56 divide-y divide-line overflow-y-auto">
                      {impact.imports.map((name) => (
                        <li key={name}>
                          <OpenRow onClick={() => open(name, 1)}>
                            <span className="block truncate font-mono text-[11.5px] text-ink-1">{name}</span>
                          </OpenRow>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="min-w-0 bg-surface">
                  <SectionTitle count={countLabel(impact.tests.length, 'test')}>tests to run</SectionTitle>
                  {impact.tests.length === 0 ? (
                    <EmptyLine text="No loaded test file imports this file. Add a test, or check the test folder by hand." />
                  ) : (
                    <ul className="max-h-56 divide-y divide-line overflow-y-auto">
                      {impact.tests.map((name) => (
                        <li key={name}>
                          <OpenRow onClick={() => open(name, 1)}>
                            <span className="block truncate font-mono text-[11.5px] text-ink-1">{name}</span>
                          </OpenRow>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          )}
          <p className="mono-label border-t border-line px-4 py-2 leading-relaxed">
            impact follows static import links in the loaded files · dynamic imports and framework wiring can add more
          </p>
        </div>
      )}

      {tab === 'brief' && (
        <div>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
            <BookOpen size={13} className="shrink-0 text-amber-500" />
            <span className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-ink-2">
              Markdown summary of the loaded files: stack, layers, routes, reading order and config. No model call.
            </span>
            <button onClick={copyBrief} disabled={!brief} className="btn btn-quiet h-7 px-2 text-[10.5px]">
              {copied === 'done' ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
              {copied === 'done' ? 'Copied' : copied === 'fail' ? 'Copy failed' : 'Copy'}
            </button>
            <button
              onClick={() => downloadText('codebase-brief.md', brief, 'text/markdown;charset=utf-8')}
              disabled={!brief}
              className="btn h-7 px-2 text-[10.5px]"
            >
              <Download size={12} /> Download .md
            </button>
          </div>
          {files.length === 0 ? (
            <EmptyLine text="Load files to build a brief." />
          ) : (
            <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap px-4 py-3 font-mono text-[11px] leading-relaxed text-ink-2">
              {brief}
            </pre>
          )}
        </div>
      )}

      {tab === 'search' && (
        <div>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
            <Search size={13} className="text-amber-500" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={regexMode ? 'Regular expression, e.g. req\\.(body|query)' : 'Text to find in every file'}
              aria-label="Search all files"
              className="field h-7 max-w-sm flex-1 font-mono text-[11.5px]"
            />
            <button
              onClick={() => setRegexMode((value) => !value)}
              aria-pressed={regexMode}
              className="btn btn-quiet h-7 px-2 text-[10.5px]"
              title="Treat the query as a regular expression"
            >
              .* regex
            </button>
            <span className="mono-label">
              {searchResult.error ? 'check the pattern' : `${countLabel(searchResult.hits.length, 'hit')}${searchResult.truncated ? '+' : ''}`}
            </span>
          </div>

          {searchResult.error ? (
            <div className="flex items-start gap-2 px-4 py-4">
              <AlertTriangle size={13} className="mt-0.5 shrink-0 text-amber-500" />
              <p className="text-[11.5px] text-ink-2">{searchResult.error}</p>
            </div>
          ) : deferredQuery.trim() === '' ? (
            <EmptyLine text="Type a word, a function name, a header name or a regex. The search covers every loaded file, including files that are not open in the editor." />
          ) : searchResult.hits.length === 0 ? (
            <EmptyLine text={`No match for "${deferredQuery.trim()}" in ${countLabel(deferredFiles.length, 'file')}.`} />
          ) : (
            <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
              {searchResult.hits.map((hit, index) => (
                <li key={`${hit.file}:${hit.line}:${hit.column}:${index}`}>
                  <OpenRow onClick={() => open(hit.file, hit.line)}>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="mono-label shrink-0">
                        {hit.file}:{hit.line}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-2">{hit.text}</span>
                    </div>
                  </OpenRow>
                </li>
              ))}
            </ul>
          )}
          {searchResult.truncated && !searchResult.error && (
            <p className="mono-label border-t border-line px-4 py-2">
              only the first {searchResult.hits.length} hits are shown · make the query narrower
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2">
        <span className="mono-label flex items-center gap-1.5">
          <MapIcon size={11} /> local map · no key needed
        </span>
        <span className="mono-label flex items-center gap-1.5">
          <Network size={11} /> click any row to open the line in the editor
        </span>
      </div>
    </div>
  );
}
