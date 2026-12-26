import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Check, Copy, FileText, Minus, Printer, X } from 'lucide-react';
import type { AnalysisResult } from '../types';
import {
  SEVERITY_ORDER,
  affectedFileCount,
  buildCsv,
  buildJson,
  buildMarkdown,
  buildSarif,
  collectFindings,
  countBySeverity,
  downloadText,
  owaspCoverage,
  reportSlug,
} from '../lib/report';
import { compareToBaseline, loadSnapshots, type BaselineDelta } from '../lib/snapshot';
import { clampScore, deriveThreatLevel, threatLevelLabel } from '../lib/posture';
import { countLabel } from '../lib/format';

type Format = 'summary' | 'markdown' | 'sarif' | 'csv' | 'json';

const FORMATS: { id: Format; label: string; hint: string }[] = [
  { id: 'summary', label: 'Summary', hint: 'review sheet' },
  { id: 'markdown', label: 'Markdown', hint: '.md' },
  { id: 'sarif', label: 'SARIF', hint: '.sarif · code scanning' },
  { id: 'csv', label: 'CSV', hint: '.csv · triage' },
  { id: 'json', label: 'JSON', hint: '.json · full snapshot' },
];

const DeltaRow = ({ label, delta, suffix = '' }: { label: string; delta: number; suffix?: string }) => {
  const up = delta > 0;
  const flat = delta === 0;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-2 last:border-0">
      <span className="text-[11.5px] text-ink-3">{label}</span>
      <span
        className={`metric inline-flex items-center gap-1 text-[12px] ${
          flat ? 'text-ink-3' : up ? 'text-green-400' : 'text-red-300'
        }`}
      >
        {flat ? <Minus size={11} /> : up ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
        {delta > 0 ? '+' : ''}
        {delta}
        {suffix}
      </span>
    </div>
  );
};

export default function ReportExport({
  result,
  target,
  onClose,
}: {
  result: AnalysisResult;
  target?: string;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<Format>('summary');
  const [copied, setCopied] = useState(false);

  const findings = useMemo(() => collectFindings(result), [result]);
  const counts = useMemo(() => countBySeverity(findings), [findings]);
  const coverage = useMemo(() => owaspCoverage(result), [result]);
  const delta: BaselineDelta | null = useMemo(
    () => compareToBaseline(result, target || ''),
    [result, target]
  );
  const history = useMemo(() => loadSnapshots(result.repoName || target || '').slice(-5).reverse(), [
    result,
    target,
  ]);

  const slug = reportSlug(result, target);
  const stamp = new Date().toISOString().slice(0, 10);

  const text = useMemo(() => {
    if (format === 'markdown') return buildMarkdown(result, target);
    if (format === 'csv') return buildCsv(result);
    if (format === 'json') return buildJson(result, target);
    if (format === 'sarif') return JSON.stringify(buildSarif(result), null, 2);
    return '';
  }, [format, result, target]);

  const fileFor = () => {
    if (format === 'markdown') return `guardianai-${slug}-${stamp}.md`;
    if (format === 'csv') return `guardianai-${slug}-${stamp}.csv`;
    if (format === 'json') return `guardianai-${slug}-${stamp}.json`;
    return `guardianai-${slug}-${stamp}.sarif`;
  };

  const mimeFor = () => {
    if (format === 'csv') return 'text/csv;charset=utf-8';
    if (format === 'json' || format === 'sarif') return 'application/json;charset=utf-8';
    return 'text/markdown;charset=utf-8';
  };

  const copy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const download = () => {
    if (!text) return;
    downloadText(fileFor(), text, mimeFor());
  };

  const print = () => window.print();

  return (
    <>
      {createPortal(
        <div className="print-doc" aria-hidden="true">
          <h1 style={{ fontFamily: '"Instrument Serif", Georgia, serif', fontSize: 26, margin: 0 }}>
            GuardianAI security report
          </h1>
          <p style={{ margin: '4px 0 14px', fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
            {result.repoName || target || 'repository'} · generated {new Date().toLocaleString()}
          </p>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginBottom: 14 }}>
            <tbody>
              <tr>
                <td style={cell}>Health score</td>
                <td style={cellValue}>{result.healthScore ?? '—'}/100</td>
                <td style={cell}>Posture</td>
                <td style={cellValue}>
                  {result.securityPosture ? `${result.securityPosture.overallScore}%` : '—'}
                </td>
                <td style={cell}>Findings</td>
                <td style={cellValue}>
                  {findings.length} in {countLabel(affectedFileCount(findings), 'file')}
                </td>
              </tr>
              <tr>
                {SEVERITY_ORDER.map((s) => (
                  <React.Fragment key={s}>
                    <td style={cell}>{s}</td>
                    <td style={cellValue}>{counts[s]}</td>
                  </React.Fragment>
                ))}
                <td style={cell} />
                <td style={cellValue} />
              </tr>
            </tbody>
          </table>

          {result.summary && <p style={{ fontSize: 11, lineHeight: 1.5, marginBottom: 14 }}>{result.summary}</p>}

          <h2 style={heading}>Findings</h2>
          <table className="print-table">
            <thead>
              <tr>
                <th>Severity</th>
                <th>Source</th>
                <th>Title</th>
                <th>Location</th>
                <th>Fix</th>
              </tr>
            </thead>
            <tbody>
              {findings.map((f) => (
                <tr key={f.key}>
                  <td>{f.severity}</td>
                  <td>{f.source}</td>
                  <td>{f.title}</td>
                  <td>{f.line ? `${f.file}:${f.line}` : f.file}</td>
                  <td>{f.remediation || '—'}</td>
                </tr>
              ))}
              {findings.length === 0 && (
                <tr>
                  <td colSpan={5}>No findings were produced by the enabled engines.</td>
                </tr>
              )}
            </tbody>
          </table>

          <h2 style={heading}>OWASP Top 10 coverage</h2>
          <table className="print-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Findings</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {coverage.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.id} {c.name}
                  </td>
                  <td>{c.findings}</td>
                  <td>{c.status}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p style={{ marginTop: 16, fontSize: 9, color: '#555' }}>
            GuardianAI v1.0 — pattern rules run locally; model-assisted reasoning runs through the server proxy.
          </p>
        </div>,
        document.body
      )}

      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Security report"
      >
        <div className="flex max-h-[94vh] w-full max-w-5xl flex-col border border-line-2 bg-surface shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-ink-1">Report &amp; export</h2>
              <p className="mono-label mt-0.5 truncate">
                {result.repoName || target || 'repository'} · {findings.length} findings
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button onClick={print} className="btn btn-quiet">
                <Printer size={14} /> Print / PDF
              </button>
              <button onClick={onClose} className="btn btn-quiet px-2" aria-label="Close report">
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 border-b border-line px-3 py-2">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFormat(f.id)}
                aria-pressed={format === f.id}
                className={`rounded-[6px] px-2.5 py-1.5 text-[12px] transition-colors ${
                  format === f.id
                    ? 'bg-surface-3 text-ink-1 shadow-sm'
                    : 'text-ink-3 hover:bg-surface-2 hover:text-ink-1'
                }`}
              >
                {f.label}
                <span className="mono-label ml-1.5 hidden sm:inline">{f.hint}</span>
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {format === 'summary' ? (
              <div className="grid gap-4 p-4 lg:grid-cols-2">
                <section className="panel-2 p-4">
                  <h3 className="mono-label">verdict</h3>
                  <div className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1">
                    <span className="metric text-[26px] text-ink-1">
                      {result.healthScore ?? '—'}
                      <span className="text-[13px] text-ink-3"> / 100</span>
                    </span>
                    {result.securityPosture && (
                      <span className="metric text-[13px] text-ink-2">
                        posture {clampScore(result.securityPosture.overallScore)}% ·{' '}
                        {threatLevelLabel(
                          deriveThreatLevel(
                            clampScore(result.securityPosture.overallScore),
                            Number(result.securityPosture.criticalVulnerabilities) || 0
                          )
                        )}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-[12px] leading-relaxed text-ink-2">
                    {result.summary || 'No summary was returned for this run.'}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-px border border-line bg-line">
                    {[
                      ['findings', String(findings.length)],
                      ['files', String(affectedFileCount(findings))],
                      ['critical', String(counts.CRITICAL)],
                      ['high', String(counts.HIGH)],
                    ].map(([label, value]) => (
                      <div key={label} className="bg-canvas px-3 py-2">
                        <div className="mono-label">{label}</div>
                        <div className="metric mt-0.5 text-[15px] text-ink-1">{value}</div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="panel-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="mono-label">against previous run</h3>
                    {delta && <span className="mono-label">{new Date(delta.previous.savedAt).toLocaleString()}</span>}
                  </div>
                  {delta ? (
                    <>
                      <div className="mt-2">
                        <DeltaRow label="health score" delta={delta.scoreDelta} />
                        <DeltaRow label="posture" delta={delta.postureDelta} suffix="%" />
                        <div className="flex items-center justify-between gap-3 py-2">
                          <span className="text-[11.5px] text-ink-3">new findings</span>
                          <span className={`sev ${delta.newFindings.length ? 'sev-high' : 'sev-ok'}`}>
                            {delta.newFindings.length}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-2">
                          <span className="text-[11.5px] text-ink-3">fixed since last run</span>
                          <span className={`sev ${delta.fixedCount ? 'sev-ok' : 'sev-low'}`}>{delta.fixedCount}</span>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-2">
                          <span className="text-[11.5px] text-ink-3">still open</span>
                          <span className="metric text-[12px] text-ink-2">{delta.persistingCount}</span>
                        </div>
                      </div>
                      {delta.newFindings.length > 0 && (
                        <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto border-t border-line pt-2">
                          {delta.newFindings.slice(0, 8).map((f) => (
                            <li key={f.key} className="flex items-start gap-2 text-[11px] text-ink-3">
                              <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                              <span className="min-w-0 truncate">
                                <span className="text-ink-2">{f.title}</span> · {f.file}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  ) : (
                    <p className="mt-2 text-[11.5px] leading-relaxed text-ink-3">
                      This is the first saved run for this repository. The next analysis compares against it
                      automatically and shows new and fixed findings.
                    </p>
                  )}

                  {history.length > 0 && (
                    <div className="mt-3 border-t border-line pt-2">
                      <div className="mono-label">recent runs</div>
                      <ul className="mt-1 space-y-0.5">
                        {history.map((s) => (
                          <li key={s.id} className="flex items-center justify-between gap-2 text-[11px] text-ink-3">
                            <span className="truncate">{new Date(s.savedAt).toLocaleString()}</span>
                            <span className="metric text-ink-2">
                              {s.healthScore} · {s.total}f
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>

                <section className="panel-2 p-4 lg:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="mono-label">owasp top 10 coverage</h3>
                    <span className="mono-label">{coverage.filter((c) => c.status === 'FAIL').length} failing</span>
                  </div>
                  <div className="mt-2 grid gap-x-6 gap-y-0 sm:grid-cols-2">
                    {coverage.map((c) => (
                      <div key={c.id} className="flex items-center gap-2 border-b border-line py-1.5 last:border-0">
                        <span className="w-16 shrink-0 font-mono text-[10px] text-ink-3">{c.id}</span>
                        <span className="min-w-0 flex-1 truncate text-[11.5px] text-ink-2">{c.name}</span>
                        <span className={`sev ${c.status === 'FAIL' ? 'sev-high' : 'sev-ok'}`}>
                          {c.status === 'FAIL' ? `${c.findings} found` : 'clear'}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            ) : (
              <pre className="min-h-[280px] overflow-auto bg-canvas p-4 font-mono text-[11px] leading-relaxed text-ink-2">
                {text}
              </pre>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
            <p className="mono-label">
              {format === 'summary' ? 'choose a format to copy or download' : fileFor()}
            </p>
            <div className="flex items-center gap-1.5">
              {format !== 'summary' && (
                <>
                  <button onClick={copy} className="btn btn-quiet">
                    {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button onClick={download} className="btn">
                    <FileText size={14} /> Download
                  </button>
                </>
              )}
              <button onClick={print} className="btn btn-primary">
                <Printer size={14} /> Save as PDF
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

const cell: React.CSSProperties = {
  borderBottom: '1px solid #ddd',
  padding: '4px 6px',
  color: '#555',
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  fontSize: 9,
};
const cellValue: React.CSSProperties = {
  borderBottom: '1px solid #ddd',
  padding: '4px 6px',
  color: '#111',
  fontWeight: 600,
};
const heading: React.CSSProperties = {
  fontSize: 12,
  textTransform: 'uppercase',
  letterSpacing: '0.1em',
  margin: '14px 0 6px',
};
