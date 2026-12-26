import React, { useEffect, useState } from 'react';
import { Check, FlaskConical, Plus, Trash2, X } from 'lucide-react';
import {
  deleteCustomRule,
  loadCustomRules,
  saveCustomRule,
  setCustomRuleEnabled,
  testCustomRule,
  validateCustomRule,
  type CustomRule,
} from '../engine/customRules';
import type { Severity } from '../lib/report';

const SEVERITIES: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

const EMPTY_FORM = {
  title: '',
  pattern: '',
  flags: '',
  severity: 'HIGH' as Severity,
  cwe: '',
  remediation: '',
};

export default function RuleStudio({
  open,
  onClose,
  sample,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  sample: string;
  onChanged: () => void;
}) {
  const [rules, setRules] = useState<CustomRule[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<{ matches: number; lines: number[] } | null>(null);

  const refresh = () => setRules(loadCustomRules());

  useEffect(() => {
    if (!open) return;
    refresh();
    setForm(EMPTY_FORM);
    setError(null);
    setTest(null);
  }, [open]);

  if (!open) return null;

  const runTest = () => {
    const invalid = validateCustomRule(form);
    if (invalid) {
      setError(invalid);
      setTest(null);
      return;
    }
    setError(null);
    const result = testCustomRule(form, sample || '');
    setTest({ matches: result.matches, lines: result.lines });
  };

  const save = () => {
    const result = saveCustomRule(form);
    if (!result.ok) {
      setError(result.error || 'Could not save the rule.');
      return;
    }
    setForm(EMPTY_FORM);
    setTest(null);
    setError(null);
    refresh();
    onChanged();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Rule studio"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col border border-line-2 bg-surface shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink-1">Rule studio</h2>
            <p className="mono-label mt-0.5">your rules · stored in this browser · run with every scan</p>
          </div>
          <button onClick={onClose} className="btn btn-quiet px-2" aria-label="Close rule studio">
            <X size={15} />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1fr_1.15fr]">
          <section className="border-b border-line p-4 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between">
              <h3 className="mono-label">saved rules</h3>
              <span className="mono-label">{rules.length}</span>
            </div>

            {rules.length === 0 ? (
              <p className="mt-3 text-[12px] leading-relaxed text-ink-3">
                No custom rule yet. A rule is a regular expression with a severity. Use it for checks that are
                specific to this codebase, such as a banned import or an internal header name.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-line border-t border-line">
                {rules.map((rule) => (
                  <li key={rule.id} className="flex items-start gap-2 py-2">
                    <button
                      onClick={() => {
                        setCustomRuleEnabled(rule.id, !rule.enabled);
                        refresh();
                        onChanged();
                      }}
                      aria-pressed={rule.enabled}
                      aria-label={`Toggle ${rule.title}`}
                      className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border ${
                        rule.enabled ? 'border-amber-500 bg-amber-500/20 text-amber-400' : 'border-line-3 text-transparent'
                      }`}
                    >
                      <Check size={10} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[12.5px] text-ink-1">{rule.title}</span>
                        <span className={`sev sev-${rule.severity.toLowerCase()} shrink-0`}>{rule.severity}</span>
                      </div>
                      <code className="mt-0.5 block truncate font-mono text-[10.5px] text-ink-3">
                        /{rule.pattern}/{rule.flags}
                      </code>
                    </div>
                    <button
                      onClick={() => {
                        deleteCustomRule(rule.id);
                        refresh();
                        onChanged();
                      }}
                      aria-label={`Delete ${rule.title}`}
                      className="shrink-0 text-ink-3 hover:text-red-300"
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="p-4">
            <h3 className="mono-label">new rule</h3>

            <div className="mt-2 space-y-3">
              <div>
                <label className="mono-label" htmlFor="rule-title">
                  title
                </label>
                <input
                  id="rule-title"
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  placeholder="Internal auth header missing"
                  className="field mt-1"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-[1fr_90px]">
                <div className="min-w-0">
                  <label className="mono-label" htmlFor="rule-pattern">
                    pattern (regular expression)
                  </label>
                  <input
                    id="rule-pattern"
                    value={form.pattern}
                    onChange={(event) => setForm({ ...form, pattern: event.target.value })}
                    placeholder="require child_process"
                    className="field mt-1 font-mono text-[12px]"
                    spellCheck={false}
                  />
                </div>
                <div>
                  <label className="mono-label" htmlFor="rule-flags">
                    flags
                  </label>
                  <input
                    id="rule-flags"
                    value={form.flags}
                    onChange={(event) => setForm({ ...form, flags: event.target.value })}
                    placeholder="i"
                    className="field mt-1 font-mono text-[12px]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
                <div>
                  <label className="mono-label" htmlFor="rule-severity">
                    severity
                  </label>
                  <select
                    id="rule-severity"
                    value={form.severity}
                    onChange={(event) => setForm({ ...form, severity: event.target.value as Severity })}
                    className="field mt-1"
                  >
                    {SEVERITIES.map((severity) => (
                      <option key={severity} value={severity}>
                        {severity}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="mono-label" htmlFor="rule-cwe">
                    cwe (optional)
                  </label>
                  <input
                    id="rule-cwe"
                    value={form.cwe}
                    onChange={(event) => setForm({ ...form, cwe: event.target.value })}
                    placeholder="CWE-78"
                    className="field mt-1 font-mono text-[12px]"
                  />
                </div>
              </div>

              <div>
                <label className="mono-label" htmlFor="rule-fix">
                  fix note
                </label>
                <textarea
                  id="rule-fix"
                  value={form.remediation}
                  onChange={(event) => setForm({ ...form, remediation: event.target.value })}
                  rows={2}
                  placeholder="Call the database through the service layer."
                  className="field mt-1"
                />
              </div>

              {error && (
                <p role="alert" className="border border-red-700/60 bg-red-950/30 px-2.5 py-1.5 text-[11px] text-red-200">
                  {error}
                </p>
              )}

              {test && (
                <p className="border border-line-2 bg-canvas px-2.5 py-1.5 text-[11px] text-ink-2">
                  {test.matches === 0
                    ? 'No match in the open file.'
                    : `${test.matches} ${test.matches === 1 ? 'match' : 'matches'} on line ${test.lines.slice(0, 8).join(', ')}`}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                <button onClick={runTest} className="btn btn-quiet">
                  <FlaskConical size={14} /> Test on open file
                </button>
                <button onClick={save} className="btn btn-primary">
                  <Plus size={14} /> Save rule
                </button>
              </div>
            </div>
          </section>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5">
          <span className="mono-label">{rules.filter((rule) => rule.enabled).length} enabled</span>
          <button onClick={onClose} className="btn btn-quiet">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
