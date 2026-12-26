import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Code,
  DollarSign,
  FileCode,
  FileText,
  GitCommit,
  ListTree,
  Network,
  Palette,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { LineageGraph } from './LineageGraph';
import { AnalysisResult } from '../types';
import { countLabel } from '../lib/format';

interface EngineViewProps {
  data: AnalysisResult;
  onFix?: (findings: any[], title?: string) => void;
}

/* ---------- shared pieces, same language as the workbench ---------- */

const sevClass = (severity?: string) => {
  switch ((severity || '').toUpperCase()) {
    case 'CRITICAL':
      return 'sev-critical';
    case 'HIGH':
      return 'sev-high';
    case 'MEDIUM':
      return 'sev-medium';
    case 'LOW':
      return 'sev-low';
    default:
      return 'sev-low';
  }
};

const ViewHeader = ({
  eyebrow,
  title,
  meta,
}: {
  eyebrow: string;
  title: string;
  meta: string;
}) => (
  <header className="panel flex flex-wrap items-end justify-between gap-3 px-4 py-3.5 sm:px-5">
    <div className="min-w-0">
      <p className="mono-label">{eyebrow}</p>
      <h1 className="mt-1.5 text-[19px] font-semibold tracking-tight text-ink-1">{title}</h1>
    </div>
    <p className="max-w-[48ch] text-[11.5px] leading-relaxed text-ink-3">{meta}</p>
  </header>
);

const StatBand = ({
  items,
}: {
  items: { label: string; value: React.ReactNode; note?: string; tone?: string }[];
}) => (
  <dl className="panel grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-4">
    {items.map((item) => (
      <div key={item.label} className="min-w-0 bg-surface px-4 py-3.5">
        <dt className="mono-label truncate">{item.label}</dt>
        <dd className={`metric mt-1.5 text-[24px] leading-none ${item.tone || 'text-ink-1'}`}>
          {item.value}
        </dd>
        {item.note && <dd className="mt-1.5 text-[11px] text-ink-3">{item.note}</dd>}
      </div>
    ))}
  </dl>
);

const Section = ({
  icon: Icon,
  title,
  meta,
  children,
}: {
  icon?: any;
  title: string;
  meta?: string;
  children: React.ReactNode;
}) => (
  <section className="panel overflow-hidden">
    <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
      <h2 className="flex items-center gap-2 text-[13px] font-semibold text-ink-1">
        {Icon && <Icon size={14} className="shrink-0 text-amber-500" />}
        {title}
      </h2>
      {meta && <span className="mono-label shrink-0">{meta}</span>}
    </header>
    {children}
  </section>
);

const Empty = ({ icon: Icon, title, text }: { icon: any; title: string; text: string }) => (
  <div className="flex flex-col items-center px-6 py-10 text-center">
    <span className="grid h-10 w-10 place-items-center rounded-[10px] border border-line-2 bg-surface-2">
      <Icon size={17} className="text-green-400" />
    </span>
    <p className="mt-3 text-[13px] font-medium text-ink-1">{title}</p>
    <p className="mt-1 max-w-sm text-[11.5px] leading-relaxed text-ink-3">{text}</p>
  </div>
);

const FixButton = ({ onClick }: { onClick: () => void }) => (
  <button onClick={onClick} className="btn btn-fix h-7 shrink-0 px-2.5 text-[11px]">
    <Sparkles size={12} /> Fix and open PR
  </button>
);

const FileChip = ({ file }: { file: string }) => (
  <span className="inline-block max-w-full truncate rounded-[4px] border border-line bg-canvas px-2 py-0.5 font-mono text-[10.5px] text-ink-3">
    {file}
  </span>
);

/* ---------- DevDNA ---------- */

const FILE_GROUPS: {
  key: keyof NonNullable<AnalysisResult['categorizedFiles']>;
  label: string;
  icon: any;
  cap?: number;
}[] = [
  { key: 'source', label: 'Source', icon: Code },
  { key: 'styles', label: 'Styles', icon: Palette },
  { key: 'config', label: 'Configuration', icon: Settings },
  { key: 'documentation', label: 'Documentation', icon: FileText },
  { key: 'markup', label: 'Markup', icon: FileCode },
  { key: 'other', label: 'Other', icon: FileCode, cap: 30 },
];

export const DevDNAView: React.FC<EngineViewProps> = ({ data }) => {
  const hotSpots = data.hotSpots || [];
  const developers = data.developers || [];
  const complexity = data.complexity;
  const categories = data.categorizedFiles;

  return (
    <div className="space-y-4">
      <ViewHeader
        eyebrow="devdna · repository history"
        title="How this codebase evolves"
        meta="Change frequency, ownership and complexity come from the commit history and the files that were read. Hot spots are files that change often and carry more than one owner."
      />

      <StatBand
        items={[
          {
            label: 'code complexity',
            value: `${complexity?.average || 0}/10`,
            note: countLabel(complexity?.high || 0, 'complex file'),
          },
          {
            label: 'maintainability',
            value: `${complexity?.maintainabilityIndex || 0}%`,
            note: 'overall health',
          },
          {
            label: 'hot spots',
            value: hotSpots.length,
            note: 'frequently changed',
            tone: hotSpots.some((s) => s.riskLevel === 'High') ? 'text-amber-400' : undefined,
          },
          {
            label: 'files mapped',
            value: data.repositoryFiles?.length || 0,
            note: countLabel(developers.length, 'contributor'),
          },
        ]}
      />

      <Section icon={ListTree} title="Repository files" meta={`${data.repositoryFiles?.length || 0} total`}>
        {categories ? (
          <div className="grid border-l border-t border-line sm:grid-cols-2 lg:grid-cols-3">
            {FILE_GROUPS.filter((group) => (categories[group.key] || []).length > 0).map((group) => {
              const files = categories[group.key] || [];
              const shown = group.cap ? files.slice(0, group.cap) : files;
              const Icon = group.icon;
              return (
                <div key={group.key} className="min-w-0 border-b border-r border-line bg-surface p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-[12px] font-medium text-ink-1">
                      <Icon size={13} className="text-amber-500" />
                      {group.label}
                    </h3>
                    <span className="mono-label">{files.length}</span>
                  </div>
                  <div className="mt-2.5 max-h-56 space-y-1 overflow-y-auto pr-1">
                    {shown.map((file, idx) => (
                      <div
                        key={idx}
                        className="truncate rounded-[4px] bg-canvas px-2 py-1 font-mono text-[10.5px] text-ink-2"
                        title={file}
                      >
                        {file}
                      </div>
                    ))}
                    {files.length > shown.length && (
                      <p className="mono-label px-2 pt-1">
                        +{files.length - shown.length} more
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <Empty
            icon={FileCode}
            title="No repository files found"
            text="Files appear here after an analysis reads the tree."
          />
        )}
      </Section>

      {developers.length > 0 && (
        <Section icon={GitCommit} title="Developer contributions" meta={countLabel(developers.length, 'contributor')}>
          <div className="grid border-l border-t border-line sm:grid-cols-2">
            {developers.map((dev, idx) => (
              <div key={idx} className="min-w-0 border-b border-r border-line bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="truncate text-[13px] font-medium text-ink-1">{dev.name}</h3>
                  <span className="mono-label">{dev.commits} commits</span>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2">
                  <div>
                    <dt className="mono-label">files</dt>
                    <dd className="metric mt-0.5 text-[14px] text-ink-1">{dev.filesChanged}</dd>
                  </div>
                  <div>
                    <dt className="mono-label">added</dt>
                    <dd className="metric mt-0.5 text-[14px] text-green-400">+{dev.linesAdded}</dd>
                  </div>
                  <div>
                    <dt className="mono-label">removed</dt>
                    <dd className="metric mt-0.5 text-[14px] text-red-300">-{dev.linesDeleted}</dd>
                  </div>
                </dl>
                {dev.expertise.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {dev.expertise.map((ext, i) => (
                      <span key={i} className="chip">
                        {ext}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}

      {hotSpots.length > 0 && (
        <Section icon={AlertTriangle} title="Code hot spots" meta={countLabel(hotSpots.length, 'file')}>
          <ul className="divide-y divide-line">
            {hotSpots.map((spot, idx) => (
              <li
                key={idx}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[12px] text-ink-1">{spot.file}</p>
                  <p className="mono-label mt-1">
                    {spot.changeFrequency} changes · {spot.contributors} contributors · last{' '}
                    {spot.lastChanged}
                  </p>
                </div>
                <span
                  className={`sev ${
                    spot.riskLevel === 'High'
                      ? 'sev-critical'
                      : spot.riskLevel === 'Medium'
                      ? 'sev-high'
                      : 'sev-low'
                  }`}
                >
                  {spot.riskLevel} risk
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section icon={GitCommit} title="Architectural timeline" meta={countLabel((data.decisions || []).length, 'decision')}>
        {(data.decisions || []).length === 0 ? (
          <p className="px-4 py-6 text-[12px] text-ink-3">No architectural decisions were found.</p>
        ) : (
          <ol className="relative ml-6 border-l border-line px-4 py-4 sm:ml-8">
            {(data.decisions || []).map((decision, idx) => (
              <li key={decision.id} className={idx === 0 ? '' : 'mt-5'}>
                <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-amber-500" />
                <div className="ml-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[13px] font-medium text-ink-1">{decision.title}</h3>
                    {decision.impact && (
                      <span
                        className={`sev ${
                          decision.impact === 'High'
                            ? 'sev-critical'
                            : decision.impact === 'Medium'
                            ? 'sev-high'
                            : 'sev-ok'
                        }`}
                      >
                        {decision.impact} impact
                      </span>
                    )}
                    <span className="chip">{decision.type}</span>
                  </div>
                  <p className="mono-label mt-1.5">
                    {decision.author} · {decision.date}
                    {decision.filesAffected ? ` · ${decision.filesAffected} files affected` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </div>
  );
};

/* ---------- BugPredictor ---------- */

export const BugPredictorView: React.FC<EngineViewProps> = ({ data, onFix }) => {
  const bugs = data.bugs || [];
  const security = data.security;
  const criticalCount = bugs.filter((b) => b.severity === 'CRITICAL').length;
  const highCount = bugs.filter((b) => b.severity === 'HIGH').length;
  // Never show 0% when the model omitted security.score: fall back to health, then a count-based estimate.
  const securityScore =
    typeof security?.score === 'number'
      ? security.score
      : typeof data.healthScore === 'number'
        ? data.healthScore
        : Math.max(0, Math.min(100, 100 - criticalCount * 25 - highCount * 10 - bugs.length * 2));

  return (
    <div className="space-y-4">
      <ViewHeader
        eyebrow="bugpredictor · defect risk"
        title="Predicted bugs and weaknesses"
        meta="Each finding pairs a risky pattern with the line that uses it. Confidence is the strength of the match; impact is what the defect can do if it runs."
      />

      <StatBand
        items={[
          {
            label: 'security score',
            value: `${securityScore}%`,
            note: 'overall security health',
            tone:
              securityScore >= 80
                ? 'text-green-400'
                : securityScore >= 60
                ? 'text-amber-400'
                : 'text-red-300',
          },
          {
            label: 'critical issues',
            value: criticalCount,
            note: 'immediate attention',
            tone: criticalCount > 0 ? 'text-red-300' : undefined,
          },
          {
            label: 'high priority',
            value: highCount,
            note: 'fix soon',
            tone: highCount > 0 ? 'text-amber-400' : undefined,
          },
          {
            label: 'total vulnerabilities',
            value: security?.vulnerabilities || bugs.length,
            note: 'detected patterns',
          },
        ]}
      />

      {security && security.criticalIssues.length > 0 && (
        <section className="panel overflow-hidden border-red-500/30">
          <header className="flex items-center gap-2 border-b border-red-500/20 bg-red-500/[0.05] px-4 py-2.5">
            <ShieldAlert size={14} className="text-red-300" />
            <h2 className="text-[13px] font-semibold text-red-200">Critical security issues</h2>
          </header>
          <ul className="divide-y divide-line">
            {security.criticalIssues.map((issue, idx) => (
              <li key={idx} className="flex items-start gap-2.5 px-4 py-2.5 text-[12px] text-ink-2">
                <AlertTriangle size={13} className="mt-0.5 shrink-0 text-red-300" />
                <span className="leading-relaxed">{issue}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Section icon={Bug} title="Predicted bugs and vulnerabilities" meta={`${bugs.length} found`}>
        {bugs.length === 0 ? (
          <Empty
            icon={CheckCircle2}
            title="No bugs detected"
            text="No risky pattern matched in the files that were read."
          />
        ) : (
          <ul className="divide-y divide-line">
            {bugs.map((bug) => (
              <li key={bug.id} className="px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`sev ${sevClass(bug.severity)}`}>{bug.severity}</span>
                      {bug.confidence && <span className="chip">{bug.confidence}% confidence</span>}
                      {bug.estimatedImpact && <span className="chip">{bug.estimatedImpact} impact</span>}
                    </div>
                    <h3 className="mt-2 text-[13px] font-medium leading-snug text-ink-1">
                      {bug.message}
                    </h3>
                    <p className="mt-1 truncate font-mono text-[11px] text-ink-3">
                      {bug.file}:{bug.line}
                    </p>
                  </div>
                  {onFix && (
                    <FixButton
                      onClick={() => onFix([bug], `GuardianAI: Fix bug in ${bug.file}`)}
                    />
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="chip">pattern · {bug.pattern}</span>
                  {bug.similarBugs && bug.similarBugs > 1 && (
                    <span className="sev sev-high">{bug.similarBugs} similar</span>
                  )}
                </div>

                {bug.fixSuggestion && (
                  <div className="mt-2.5 border-l-2 border-green-400/50 pl-3">
                    <span className="mono-label">fix suggestion</span>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-2">
                      {bug.fixSuggestion}
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
};

/* ---------- ArchGuard ---------- */

export const ArchGuardView: React.FC<EngineViewProps> = ({ data }) => {
  const violations = data.architectureViolations || [];
  const techDebt = data.techDebt;
  const complexity = data.complexity;
  const criticalCount = violations.filter((v) => v.severity === 'CRITICAL').length;
  const highCount = violations.filter((v) => v.severity === 'HIGH').length;

  return (
    <div className="space-y-4">
      <ViewHeader
        eyebrow="archguard · design review"
        title="Architecture and technical debt"
        meta="Rules check imports against layer boundaries and flag files where one module reaches across the design. Each violation shows the rule, the line and a safer way to wire it."
      />

      <StatBand
        items={[
          {
            label: 'critical violations',
            value: criticalCount,
            note: 'architecture issues',
            tone: criticalCount > 0 ? 'text-red-300' : undefined,
          },
          {
            label: 'high priority',
            value: highCount,
            note: 'needs review',
            tone: highCount > 0 ? 'text-amber-400' : undefined,
          },
          {
            label: 'tech debt',
            value: `${techDebt?.score || 0}%`,
            note: `${techDebt?.estimatedHours || 0}h to fix`,
          },
          {
            label: 'maintainability',
            value: `${complexity?.maintainabilityIndex || 0}%`,
            note: 'code health',
          },
        ]}
      />

      {techDebt && techDebt.topIssues.length > 0 && (
        <Section icon={Wrench} title="Technical debt summary" meta={`${techDebt.score}/100`}>
          <div className="grid border-l border-t border-line sm:grid-cols-2">
            <div className="border-b border-r border-line bg-surface px-4 py-3">
              <span className="mono-label">debt score</span>
              <p className="metric mt-1 text-[22px] text-ink-1">{techDebt.score}/100</p>
            </div>
            <div className="border-b border-r border-line bg-surface px-4 py-3">
              <span className="mono-label">estimated effort</span>
              <p className="metric mt-1 text-[22px] text-ink-1">{techDebt.estimatedHours} hours</p>
            </div>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {techDebt.topIssues.map((issue, idx) => (
              <li key={idx} className="flex items-start gap-2.5 px-4 py-2.5 text-[12px] text-ink-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                <span className="leading-relaxed">{issue}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section
        icon={ShieldAlert}
        title="Architecture violations"
        meta={`${violations.length} found`}
      >
        {violations.length === 0 ? (
          <Empty
            icon={ShieldCheck}
            title="Clean architecture"
            text="No layer or dependency rule was broken in the files that were read."
          />
        ) : (
          <ul className="divide-y divide-line">
            {violations.map((violation) => (
              <li key={violation.id} className="px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`sev ${sevClass(violation.severity)}`}>{violation.severity}</span>
                  <span className="truncate font-mono text-[11px] text-ink-3">
                    {violation.file}:{violation.line}
                  </span>
                </div>

                <pre className="mt-2.5 overflow-x-auto rounded-[8px] border border-line bg-canvas px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-ink-2">
                  <span className="text-ink-3">// {violation.file}</span>
                  {'\n'}
                  {violation.violation}
                </pre>

                <dl className="mt-2.5 space-y-1.5">
                  <div className="flex flex-wrap gap-2">
                    <dt className="mono-label">rule</dt>
                    <dd className="text-[12px] text-ink-1">{violation.rule}</dd>
                  </div>
                  <div>
                    <p className="text-[12px] leading-relaxed text-ink-2">{violation.message}</p>
                  </div>
                  <div className="border-l-2 border-amber-500/50 pl-3">
                    <span className="mono-label">suggestion</span>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-2">
                      {violation.suggestion}
                    </p>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
};

/* ---------- CloudCost ---------- */

export const CloudCostView: React.FC<EngineViewProps> = ({ data }) => {
  const costs = data.costs || [];
  const totalCurrent = costs.reduce((acc, curr) => acc + curr.current, 0);
  const totalOptimized = costs.reduce((acc, curr) => acc + curr.optimized, 0);
  const savings = totalCurrent - totalOptimized;
  const savingsPercentage = totalCurrent > 0 ? Math.round((savings / totalCurrent) * 100) : 0;

  const categories = new Map<string, { current: number; optimized: number; count: number }>();
  costs.forEach((cost) => {
    const cat = cost.category || 'Other';
    const existing = categories.get(cat) || { current: 0, optimized: 0, count: 0 };
    existing.current += cost.current;
    existing.optimized += cost.optimized;
    existing.count++;
    categories.set(cat, existing);
  });

  return (
    <div className="space-y-4">
      <ViewHeader
        eyebrow="cloudcost · infrastructure spend"
        title="Monthly cost and savings"
        meta="Spend is grouped by category from the manifest and infrastructure files. The target cost assumes the listed changes are applied."
      />

      <StatBand
        items={[
          { label: 'current spend', value: `$${totalCurrent.toLocaleString()}`, note: 'per month' },
          {
            label: 'optimized',
            value: `$${totalOptimized.toLocaleString()}`,
            note: 'target cost',
            tone: 'text-green-400',
          },
          {
            label: 'possible savings',
            value: `$${savings.toLocaleString()}`,
            note: `${savingsPercentage}% reduction`,
            tone: 'text-amber-400',
          },
          { label: 'services', value: costs.length, note: 'tracked resources' },
        ]}
      />

      {categories.size > 1 && (
        <Section icon={DollarSign} title="Cost by category" meta={countLabel(categories.size, 'group')}>
          <div className="grid border-l border-t border-line sm:grid-cols-2 lg:grid-cols-4">
            {Array.from(categories.entries()).map(([category, item]) => (
              <div key={category} className="min-w-0 border-b border-r border-line bg-surface px-4 py-3">
                <span className="mono-label">{category}</span>
                <p className="metric mt-1 text-[20px] text-ink-1">${item.current}</p>
                <p className="mt-1 text-[11px] text-green-400">
                  Save ${(item.current - item.optimized).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section icon={DollarSign} title="Cost comparison" meta="current vs optimized">
        <div className="h-[320px] w-full px-2 py-4 sm:px-4">
          {costs.length === 0 ? (
            <div className="flex h-full items-center justify-center text-[12px] text-ink-3">
              No cost items in this snapshot.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={costs} margin={{ top: 8, right: 16, left: 8, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#332e28" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="#a89f91"
                  tick={{ fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                  tickLine={false}
                  axisLine={{ stroke: '#332e28' }}
                />
                <YAxis
                  stroke="#a89f91"
                  tick={{ fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                  tickLine={false}
                  axisLine={{ stroke: '#332e28' }}
                  width={48}
                />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#211e1a',
                    borderColor: '#332e28',
                    borderRadius: 8,
                    color: '#f2ece1',
                    fontSize: 11,
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                  cursor={{ fill: '#292520', opacity: 0.6 }}
                />
                <Legend
                  wrapperStyle={{
                    fontSize: 11,
                    color: '#c8beb0',
                    paddingTop: 8,
                  }}
                />
                <Bar dataKey="current" name="Current cost ($)" fill="#e2686f" radius={[3, 3, 0, 0]} maxBarSize={36} />
                <Bar dataKey="optimized" name="Optimized cost ($)" fill="#7cc69d" radius={[3, 3, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Section>

      <Section
        icon={Wrench}
        title="Optimization recommendations"
        meta={countLabel(costs.filter((c) => c.optimizationTips && c.optimizationTips.length > 0).length, 'item')}
      >
        {costs.filter((c) => c.optimizationTips && c.optimizationTips.length > 0).length === 0 ? (
          <p className="px-4 py-6 text-[12px] text-ink-3">No optimization tips for this snapshot.</p>
        ) : (
          <ul className="divide-y divide-line">
            {costs
              .filter((c) => c.optimizationTips && c.optimizationTips.length > 0)
              .map((cost, idx) => (
                <li key={idx} className="px-4 py-3.5 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[13px] font-medium text-ink-1">{cost.name}</h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cost.trend && (
                        <span
                          className={`sev ${
                            cost.trend === 'increasing'
                              ? 'sev-critical'
                              : cost.trend === 'decreasing'
                              ? 'sev-ok'
                              : 'sev-low'
                          }`}
                        >
                          {cost.trend}
                        </span>
                      )}
                      {cost.category && <span className="chip">{cost.category}</span>}
                    </div>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-ink-3">
                    current ${cost.current} <span className="text-amber-500">→</span> target $
                    {cost.optimized}{' '}
                    <span className="text-green-400">· save ${cost.current - cost.optimized}</span>
                  </p>
                  <ul className="mt-2 space-y-1">
                    {cost.optimizationTips.slice(0, 3).map((tip, tipIdx) => (
                      <li key={tipIdx} className="flex items-start gap-2 text-[12px] text-ink-2">
                        <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-amber-500" />
                        <span className="leading-relaxed">{tip}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
          </ul>
        )}
      </Section>

      <section className="panel flex flex-wrap items-center justify-between gap-4 border-amber-500/25 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <p className="mono-label">total potential savings</p>
          <p className="mt-1 text-[13px] text-ink-2">
            Apply these changes to cut spend by {savingsPercentage}%.
          </p>
        </div>
        <div className="text-right">
          <p className="metric text-[26px] leading-none text-amber-400">${savings.toLocaleString()}</p>
          <p className="mono-label mt-1.5">
            per month · ${(savings * 12).toLocaleString()}/year
          </p>
        </div>
      </section>
    </div>
  );
};

/* ---------- DataLineage ---------- */

export const DataLineageView: React.FC<EngineViewProps> = ({ data }) => {
  const performance = data.performance;
  const nodes = data.lineageNodes || [];
  const links = data.lineageLinks || [];
  const coupling =
    nodes.length > 0 ? Math.min(10, Math.round((links.length / nodes.length) * 2)) : 0;

  return (
    <div className="space-y-4">
      <ViewHeader
        eyebrow="datalineage · module flow"
        title="How data and modules connect"
        meta="Nodes are modules or data stores, links are imports and calls found in the source. Drag a node to pull apart a dense cluster."
      />

      <StatBand
        items={[
          {
            label: 'bottlenecks',
            value: performance?.bottlenecks.length || 0,
            note: 'performance concerns',
            tone: performance && performance.bottlenecks.length > 0 ? 'text-amber-400' : undefined,
          },
          {
            label: 'quick wins',
            value: performance?.optimizationOpportunities || 0,
            note: 'optimization options',
          },
          { label: 'modules', value: nodes.length, note: 'nodes mapped' },
          {
            label: 'coupling',
            value: `${coupling}/10`,
            note: countLabel(links.length, 'dependency', 'dependencies'),
          },
        ]}
      />

      {performance && performance.bottlenecks.length > 0 && (
        <Section
          icon={AlertTriangle}
          title="Performance bottlenecks"
          meta={countLabel(performance.bottlenecks.length, 'bottleneck')}
        >
          <ul className="divide-y divide-line">
            {performance.bottlenecks.map((bottleneck, idx) => (
              <li
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5"
              >
                <span className="min-w-0 break-all font-mono text-[12px] text-ink-1">
                  {bottleneck}
                </span>
                <span className="sev sev-medium shrink-0">needs optimization</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section
        icon={Network}
        title="Data flow graph"
        meta={`${countLabel(nodes.length, 'node')} · ${countLabel(links.length, 'link')}`}
      >
        <div className="h-[360px] overflow-hidden bg-canvas sm:h-[460px] lg:h-[540px]">
          <LineageGraph nodes={nodes} links={links} />
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-4 py-3">
          {[
            ['Database', 'bg-amber-500'],
            ['API', 'bg-green-400'],
            ['Service', 'bg-[#a3c2a8]'],
            ['UI', 'bg-red-400'],
          ].map(([label, tone]) => (
            <span key={label} className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${tone}`} />
              <span className="mono-label">{label}</span>
            </span>
          ))}
          <span className="mono-label ml-auto">drag nodes · hover for details</span>
        </div>
      </Section>
    </div>
  );
};
