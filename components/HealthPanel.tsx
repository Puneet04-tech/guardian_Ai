import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, RefreshCw, X } from 'lucide-react';
import { countLabel } from '../lib/format';

interface Check {
  ok: boolean;
  status: number | null;
  message: string;
}

interface Health {
  model: {
    provider: 'groq' | 'gemini' | 'vertex' | 'none';
    model: string;
    models: string[];
    tokensPerMinute: number;
    keys: { groq: boolean; gemini: boolean };
    vertex: { configured: boolean; project: string; location: string };
    check: Check;
  };
  github: { configured: boolean; check: Check };
  engine: { rules: number; serverTime: string };
  checkedAt: string;
}

const Dot = ({ ok, warn }: { ok: boolean; warn?: boolean }) => (
  <span
    aria-hidden="true"
    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${ok ? 'bg-green-400' : warn ? 'bg-amber-500' : 'bg-red-400'}`}
  />
);

const Row = ({
  title,
  meta,
  note,
  check,
  warn,
}: {
  title: string;
  meta: string;
  note?: string;
  check: Check;
  warn?: boolean;
}) => (
  <li className="flex items-start gap-3 border-b border-line px-4 py-3 last:border-0">
    <Dot ok={check.ok} warn={warn} />
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-[12.5px] font-medium text-ink-1">{title}</span>
        <span className="mono-label">{meta}</span>
      </div>
      <p className={`mt-0.5 text-[11.5px] leading-relaxed ${check.ok ? 'text-ink-2' : 'text-red-200'}`}>
        {check.message}
      </p>
      {note && <p className="mono-label mt-1">{note}</p>}
    </div>
    {check.ok ? (
      <Check size={13} className="mt-0.5 shrink-0 text-green-400" />
    ) : (
      <AlertTriangle size={13} className="mt-0.5 shrink-0 text-amber-500" />
    )}
  </li>
);

export default function HealthPanel({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async (fresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/health${fresh ? '?fresh=1' : ''}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.error || `The API answered with ${response.status}.`);
      setData(body as Health);
    } catch (err: any) {
      setError(err?.message || 'Could not reach the API server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="System health"
    >
      <div className="w-full max-w-lg border border-line-2 bg-surface shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink-1">System health</h2>
            <p className="mono-label mt-0.5">
              {data ? `checked ${new Date(data.checkedAt).toLocaleTimeString()}` : 'checking the API server'}
            </p>
          </div>
          <button onClick={onClose} className="btn btn-quiet px-2" aria-label="Close health panel">
            <X size={15} />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto">
          {error && (
            <div className="px-4 py-6 text-center">
              <AlertTriangle size={16} className="mx-auto text-amber-500" />
              <p className="mt-2 text-[12px] text-ink-2">{error}</p>
              <p className="mono-label mt-1">start the API with npm run dev:server</p>
            </div>
          )}

          {loading && !data && !error && <p className="mono-label px-4 py-8 text-center">probing the services…</p>}

          {data && (
            <ul>
              <Row
                title="Model"
                meta={data.model.provider === 'none' ? 'no key' : `${data.model.provider} · ${data.model.model}`}
                note={
                  data.model.provider === 'groq'
                    ? `${countLabel(data.model.models.length, 'model')} in the pool · ${data.model.tokensPerMinute.toLocaleString()} tokens/min each`
                    : data.model.provider === 'vertex'
                      ? `project ${data.model.vertex.project} · ${data.model.vertex.location} · Application Default Credentials`
                      : undefined
                }
                check={data.model.check}
              />
              <Row
                title="GitHub"
                meta={data.github.configured ? 'token present' : 'no token'}
                check={data.github.check}
              />
              <Row
                title="Local engine"
                meta={`${data.engine.rules} rules`}
                check={{ ok: true, status: null, message: 'Runs in the browser and on the API. No key needed.' }}
              />
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
          <p className="mono-label max-w-[60%] leading-relaxed">
            keys are read by the API only · .env.local
          </p>
          <div className="flex items-center gap-1.5">
            <button onClick={() => load(true)} disabled={loading} className="btn btn-quiet">
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Check again
            </button>
            <button onClick={onClose} className="btn btn-primary">
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
