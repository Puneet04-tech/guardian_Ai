import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { AnalysisResult } from '../types';
import { clampScore, deriveThreatLevel, threatLevelLabel, threatLevelTone } from '../lib/posture';
import { countLabel } from '../lib/format';

/** Drop the trailing "- OWASP A08:2021" from a threat title; the chip already shows it. */
const cleanThreatTitle = (title: string) =>
  (title || '').replace(/\s*[-–—|·]?\s*OWASP\s+A\d{2}:\d{2,4}\s*$/i, '').trim() || title;

const extractOwaspId = (threat: { owaspId?: string; title?: string }) =>
  threat.owaspId || (threat.title || '').match(/A\d{2}:\d{2,4}/)?.[0] || 'OWASP';

const scoreBandLabel = (value: number) => {
  if (value >= 9) return 'Critical';
  if (value >= 7) return 'High';
  if (value >= 4) return 'Medium';
  return 'Low';
};

interface EngineViewProps {
  data: AnalysisResult;
  onFix?: (findings: any[], title?: string) => void;
}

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

const Empty = ({
  icon: Icon,
  title,
  text,
}: {
  icon: any;
  title: string;
  text: string;
}) => (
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

const Meter = ({
  value,
  tone = 'bg-amber-500',
  label,
}: {
  value: number;
  tone?: string;
  label?: string;
}) => {
  // Width is the exact percentage: 40 fills 40% of the track, 85 fills 85%.
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
    >
      <div
        className={`h-full rounded-full ${tone}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};

const ScoreRow = ({
  label,
  note,
  value,
  tone,
}: {
  label: string;
  note: string;
  value: number;
  tone: string;
}) => (
  <div className="px-4 py-3">
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[12px] text-ink-2">{label}</span>
      <span className="metric text-[12px] text-ink-1">{Math.round(value || 0)}%</span>
    </div>
    <div className="mt-2">
      <Meter value={value} tone={tone} label={`${label} score`} />
    </div>
    <p className="mono-label mt-1.5">{note}</p>
  </div>
);

export const ThreatHunterView: React.FC<EngineViewProps> = ({ data, onFix }) => {
  const threats = data.threats || [];
  const securityPosture = data.securityPosture;
  const score = clampScore(securityPosture?.overallScore);
  const criticalCount = Number(securityPosture?.criticalVulnerabilities) || 0;
  // Level is derived from the score and critical count, so 80% with 0 critical is MODERATE.
  const threatLevel = deriveThreatLevel(score, criticalCount);

  return (
    <div className="space-y-4">
      <ViewHeader
        eyebrow="threathunter · owasp top 10"
        title="Threat model and posture"
        meta="Findings are mapped to OWASP categories. Exploitability and impact are scored from the pattern match and where the sink is called."
      />

      <StatBand
        items={[
          {
            label: 'security score',
            value: `${score}%`,
            note: 'owasp-weighted overall posture',
            tone: score >= 85 ? 'text-green-400' : score >= 60 ? 'text-amber-400' : 'text-red-300',
          },
          {
            label: 'threat level',
            value: threatLevelLabel(threatLevel),
            note: 'from score and critical count',
            tone: threatLevelTone(threatLevel),
          },
          { label: 'owasp threats', value: threats.length, note: 'categories identified' },
          {
            label: 'critical',
            value: criticalCount,
            note: 'immediate action',
            tone: criticalCount > 0 ? 'text-red-300' : undefined,
          },
        ]}
      />

      <section className="panel overflow-hidden">
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold text-ink-1">
            <ShieldCheck size={14} className="text-amber-500" /> Posture breakdown
          </h2>
          <span className="mono-label">three axes</span>
        </header>
        <div className="grid gap-px bg-line sm:grid-cols-3">
          <div className="bg-surface">
            <ScoreRow
              label="Encryption"
              note="data at rest and in transit"
              value={securityPosture?.encryptionScore || 0}
              tone="bg-amber-500"
            />
          </div>
          <div className="bg-surface">
            <ScoreRow
              label="Authentication"
              note="identity and session checks"
              value={securityPosture?.authenticationScore || 0}
              tone="bg-amber-500"
            />
          </div>
          <div className="bg-surface">
            <ScoreRow
              label="Data protection"
              note="privacy and input handling"
              value={securityPosture?.dataProtectionScore || 0}
              tone="bg-amber-500"
            />
          </div>
        </div>
      </section>

      <Section icon={ShieldAlert} title="OWASP top 10 threats" meta={`${threats.length} found`}>
        {threats.length === 0 ? (
          <Empty
            icon={ShieldCheck}
            title="No OWASP threats detected"
            text="The rule set matched no known threat pattern in the files it read."
          />
        ) : (
          <ul className="divide-y divide-line">
            {threats.map((threat) => {
              const title = cleanThreatTitle(threat.title);
              const owaspId = extractOwaspId(threat);
              const exploitability = Math.max(0, Math.min(10, Number(threat.exploitability) || 0));
              const impact = Math.max(0, Math.min(10, Number(threat.impact) || 0));
              return (
              <li key={threat.id} className="px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className={`sev ${sevClass(threat.severity)}`}>{threat.severity}</span>
                    <span className="chip">{owaspId}</span>
                    <h3 className="w-full text-[13.5px] font-medium text-ink-1 sm:mt-0.5">
                      {title}
                    </h3>
                  </div>
                  {onFix && (
                    <FixButton onClick={() => onFix([threat], `GuardianAI: Fix ${title}`)} />
                  )}
                </div>

                <p className="mt-2 text-[12px] leading-relaxed text-ink-2">{threat.description}</p>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="mono-label">exploitability</span>
                      <span className="metric text-[11px] text-ink-1">
                        {exploitability}/10 · {scoreBandLabel(exploitability)}
                      </span>
                    </div>
                    <div
                      className="mt-1.5 flex gap-1"
                      role="meter"
                      aria-label={`Exploitability ${exploitability} out of 10, ${scoreBandLabel(exploitability)}`}
                      aria-valuemin={0}
                      aria-valuemax={10}
                      aria-valuenow={exploitability}
                    >
                      {Array.from({ length: 10 }).map((_, i) => (
                        <span
                          key={i}
                          aria-hidden="true"
                          className={`h-1.5 flex-1 rounded-[2px] ${
                            i < exploitability ? 'bg-amber-500' : 'bg-surface-3'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="mono-label">impact</span>
                      <span className="metric text-[11px] text-ink-1">
                        {impact}/10 · {scoreBandLabel(impact)}
                      </span>
                    </div>
                    <div
                      className="mt-1.5 flex gap-1"
                      role="meter"
                      aria-label={`Impact ${impact} out of 10, ${scoreBandLabel(impact)}`}
                      aria-valuemin={0}
                      aria-valuemax={10}
                      aria-valuenow={impact}
                    >
                      {Array.from({ length: 10 }).map((_, i) => (
                        <span
                          key={i}
                          aria-hidden="true"
                          className={`h-1.5 flex-1 rounded-[2px] ${
                            i < impact ? 'bg-red-400' : 'bg-surface-3'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-3 rounded-[8px] border border-line bg-surface-2 px-3 py-2.5">
                  <span className="mono-label">mitigation</span>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-2">{threat.mitigation}</p>
                </div>

                {threat.affectedFiles && threat.affectedFiles.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {threat.affectedFiles.slice(0, 4).map((file, idx) => (
                      <span
                        key={idx}
                        className="truncate rounded-[4px] border border-line bg-canvas px-2 py-0.5 font-mono text-[10.5px] text-ink-3"
                      >
                        {file}
                      </span>
                    ))}
                  </div>
                )}
              </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
};

export const SecureVaultView: React.FC<EngineViewProps> = ({ data, onFix }) => {
  const secrets = data.secrets || [];
  const criticalSecrets = secrets.filter((s) => s.severity === 'CRITICAL').length;

  return (
    <div className="space-y-4">
      <ViewHeader
        eyebrow="securevault · secrets and keys"
        title="Exposed credentials"
        meta="Hardcoded keys, tokens and passwords in the tree. Rotate any live value before you remove it from the code."
      />

      <StatBand
        items={[
          {
            label: 'secrets exposed',
            value: secrets.length,
            note: 'total leaks',
            tone: secrets.length > 0 ? 'text-red-300' : undefined,
          },
          {
            label: 'critical leaks',
            value: criticalSecrets,
            note: 'revoke now',
            tone: criticalSecrets > 0 ? 'text-red-300' : undefined,
          },
          {
            label: 'api keys',
            value: secrets.filter((s) => s.type === 'API_KEY').length,
            note: 'hardcoded keys',
          },
          {
            label: 'passwords',
            value: secrets.filter((s) => s.type === 'PASSWORD').length,
            note: 'plaintext passwords',
          },
        ]}
      />

      <Section icon={KeyRound} title="Detected secret leaks" meta={`${secrets.length} found`}>
        {secrets.length === 0 ? (
          <Empty
            icon={Lock}
            title="No secrets detected"
            text="No key, token or password pattern matched in the files that were read."
          />
        ) : (
          <ul className="divide-y divide-line">
            {secrets.map((secret) => (
              <li key={secret.id} className="px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`sev ${sevClass(secret.severity)}`}>{secret.severity}</span>
                      <span className="chip">{secret.type.replace('_', ' ')}</span>
                      <span className="truncate font-mono text-[11px] text-ink-3">
                        {secret.file}:{secret.line}
                      </span>
                    </div>
                  </div>
                  {onFix && (
                    <FixButton
                      onClick={() =>
                        onFix([secret], `GuardianAI: Remove Exposed Secret in ${secret.file}`)
                      }
                    />
                  )}
                </div>

                <div className="mt-3 overflow-hidden rounded-[8px] border border-red-500/25 bg-red-500/[0.06]">
                  <div className="border-b border-red-500/20 px-3 py-1.5">
                    <span className="mono-label text-red-300/80">exposed value</span>
                  </div>
                  <code className="block overflow-x-auto px-3 py-2.5 font-mono text-[12px] text-red-200">
                    {secret.value}
                  </code>
                </div>

                <div className="mt-2.5 rounded-[8px] border border-line bg-surface-2 px-3 py-2.5">
                  <span className="mono-label">secure storage</span>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-2">
                    {secret.recommendation}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section icon={ShieldCheck} title="Secret management practices">
        <ul className="divide-y divide-line">
          {[
            'Keep secrets in environment variables and ignore the env file in git.',
            'Use a secret manager (AWS Secrets Manager, Azure Key Vault, HashiCorp Vault) where possible.',
            'Rotate credentials on a schedule, at most every 90 days.',
            'Prefer OAuth 2.0 or OpenID Connect over long-lived API keys.',
            'Run git-secrets or TruffleHog in the CI pipeline to catch leaks before merge.',
          ].map((tip, idx) => (
            <li key={idx} className="flex items-start gap-3 px-4 py-2.5 text-[12px] text-ink-2">
              <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-green-400" />
              <span className="leading-relaxed">{tip}</span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
};

export const PenTestView: React.FC<EngineViewProps> = ({ data, onFix }) => {
  const findings = data.pentestFindings || [];
  const compliance = data.compliance || [];

  return (
    <div className="space-y-4">
      <ViewHeader
        eyebrow="pentest · exploit checks"
        title="Penetration test findings"
        meta="Each check pairs a payload with a proof. A confirmed result means the pattern shows the input can reach the sink."
      />

      <StatBand
        items={[
          { label: 'total findings', value: findings.length, note: 'vulnerabilities' },
          {
            label: 'critical',
            value: findings.filter((f) => f.severity === 'CRITICAL').length,
            note: 'high priority',
            tone: findings.some((f) => f.severity === 'CRITICAL') ? 'text-red-300' : undefined,
          },
          {
            label: 'confirmed',
            value: findings.filter((f) => f.vulnerable).length,
            note: 'exploitable',
            tone: findings.some((f) => f.vulnerable) ? 'text-amber-400' : undefined,
          },
          { label: 'compliance sets', value: compliance.length, note: 'standards checked' },
        ]}
      />

      <Section icon={Target} title="Exploit checks" meta={countLabel(findings.length, 'result')}>
        {findings.length === 0 ? (
          <Empty
            icon={ShieldCheck}
            title="No vulnerabilities found"
            text="No exploit check matched an entry point in the files that were read."
          />
        ) : (
          <ul className="divide-y divide-line">
            {findings.map((finding) => (
              <li key={finding.id} className="px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className={`sev ${sevClass(finding.severity)}`}>{finding.severity}</span>
                    <span className="chip">{finding.testType.replace('_', ' ')}</span>
                    {finding.vulnerable && (
                      <span className="sev sev-critical">exploitable</span>
                    )}
                  </div>
                  {onFix && (
                    <FixButton
                      onClick={() =>
                        onFix(
                          [finding],
                          `GuardianAI: Pentest Remediation for ${finding.endpoint}`
                        )
                      }
                    />
                  )}
                </div>

                <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[8px] border border-line bg-canvas px-3 py-2">
                    <dt className="mono-label">endpoint</dt>
                    <dd className="mt-1 truncate font-mono text-[12px] text-ink-1">
                      {finding.endpoint}
                    </dd>
                  </div>
                  <div className="rounded-[8px] border border-line bg-canvas px-3 py-2">
                    <dt className="mono-label">method</dt>
                    <dd className="mt-1 font-mono text-[12px] text-ink-1">{finding.method}</dd>
                  </div>
                </dl>

                {finding.payload && (
                  <div className="mt-2.5 overflow-hidden rounded-[8px] border border-amber-500/25 bg-amber-500/[0.06]">
                    <div className="border-b border-amber-500/20 px-3 py-1.5">
                      <span className="mono-label text-amber-300/80">payload</span>
                    </div>
                    <code className="block overflow-x-auto px-3 py-2.5 font-mono text-[12px] text-amber-200">
                      {finding.payload}
                    </code>
                  </div>
                )}

                <div className="mt-2.5 rounded-[8px] border border-line bg-surface-2 px-3 py-2.5">
                  <span className="mono-label">proof</span>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-2">{finding.proof}</p>
                </div>

                <div className="mt-2.5 border-l-2 border-green-400/50 pl-3">
                  <span className="mono-label">remediation</span>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-2">
                    {finding.remediation}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section icon={FileWarning} title="Compliance status" meta={countLabel(compliance.length, 'check')}>
        {compliance.length === 0 ? (
          <p className="px-4 py-6 text-[12px] text-ink-3">No compliance checks were run.</p>
        ) : (
          <ul className="divide-y divide-line">
            {compliance.map((item, idx) => (
              <li key={idx} className="flex flex-wrap items-start gap-3 px-4 py-3 sm:px-5">
                <span
                  className={`sev ${
                    item.status === 'PASS'
                      ? 'sev-ok'
                      : item.status === 'WARNING'
                      ? 'sev-high'
                      : 'sev-critical'
                  }`}
                >
                  {item.status}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="chip">{item.standard}</span>
                    <h3 className="text-[12.5px] font-medium text-ink-1">{item.requirement}</h3>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-2">{item.description}</p>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-3">
                    <span className="mono-label mr-1.5">remediation</span>
                    {item.remediation}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {findings.length > 0 && (
        <p className="flex items-center gap-1.5 px-1 text-[11px] text-ink-3">
          <AlertTriangle size={12} className="text-amber-500" />
          A confirmed check is a strong signal, not a full exploit. Verify each one against the running
          app before you close it.
        </p>
      )}
    </div>
  );
};
