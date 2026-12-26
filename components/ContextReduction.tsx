import React, { useState } from "react";
import { Cpu, Loader2, X } from "lucide-react";

type Comparison = {
  savings?: { tokenReduction?: number; costSavings?: number; timeSavings?: number };
  withoutReduction?: { tokens?: number; cost?: number };
  withReduction?: { tokens?: number; cost?: number; filesFiltered?: number; filesRetained?: number };
  effectiveness?: { relevanceScore?: number };
};

export default function ContextReduction({ repoUrl, onClose }: { repoUrl: string; onClose: () => void }) {
  const [target, setTarget] = useState(repoUrl || "");
  const [query, setQuery] = useState("security vulnerabilities and authentication flows");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Comparison | null>(null);

  const run = async () => {
    if (!target.trim()) return;
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const res = await fetch("/api/compare-context-reduction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl: target.trim(), query }),
      });
      const text = await res.text();
      let payload: any = {};
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { error: text };
      }
      if (!res.ok || payload.success === false) {
        throw new Error(payload.error || `request failed (${res.status})`);
      }
      setData(payload.data || {});
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const pct = (v?: number) => (typeof v === "number" ? `${Math.round(v)}%` : "—");
  const money = (v?: number) => (typeof v === "number" ? `$${v.toFixed(4)}` : "—");

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Context reduction"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col border border-line-2 bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Cpu size={15} className="shrink-0 text-amber-500" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-ink-1">Context reduction</h2>
              <p className="mono-label truncate">agentic inference · token budget</p>
            </div>
          </div>
          <button onClick={onClose} className="btn btn-quiet px-2" aria-label="Close context reduction">
            <X size={15} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <p className="text-[11px] leading-relaxed text-ink-3">
            Runs the same query twice — once over the full repository context and once with retrieval filtering — and
            reports the difference in tokens, cost and time. Takes up to a minute on large repositories.
          </p>

          <div className="mt-4">
            <label htmlFor="cr-repo" className="mono-label block">
              repository url
            </label>
            <input
              id="cr-repo"
              className="field mt-1.5 font-mono"
              placeholder="https://github.com/owner/repo"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && run()}
            />
          </div>

          <div className="mt-3">
            <label htmlFor="cr-query" className="mono-label block">
              query
            </label>
            <input
              id="cr-query"
              className="field mt-1.5"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button onClick={run} disabled={!target.trim() || loading} className="btn btn-primary h-9">
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Cpu size={14} />}
              {loading ? "Comparing…" : "Run comparison"}
            </button>
            <button onClick={() => setTarget("https://github.com/RocketChat/Rocket.Chat")} className="btn btn-quiet">
              Use Rocket.Chat
            </button>
          </div>

          {error && (
            <div className="mt-4 border border-red-700/60 bg-red-950/30 px-3 py-2 text-xs leading-relaxed break-words text-red-200">
              {error}
            </div>
          )}

          {data && (
            <div className="mt-4">
              <div className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
                {[
                  ["token cut", pct(data.savings?.tokenReduction)],
                  ["cost saved", money(data.savings?.costSavings)],
                  ["files kept", String(data.withReduction?.filesRetained ?? "—")],
                  ["relevance", pct(data.effectiveness?.relevanceScore)],
                ].map(([label, value]) => (
                  <div key={label} className="bg-canvas px-3 py-3">
                    <div className="metric text-lg text-ink-1">{value}</div>
                    <div className="mono-label mt-0.5">{label}</div>
                  </div>
                ))}
              </div>

              <table className="data-table mt-3">
                <thead>
                  <tr>
                    <th>pass</th>
                    <th>tokens</th>
                    <th>cost</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>full context</td>
                    <td className="metric">{data.withoutReduction?.tokens ?? "—"}</td>
                    <td className="metric">{money(data.withoutReduction?.cost)}</td>
                  </tr>
                  <tr>
                    <td>reduced context</td>
                    <td className="metric">{data.withReduction?.tokens ?? "—"}</td>
                    <td className="metric">{money(data.withReduction?.cost)}</td>
                  </tr>
                </tbody>
              </table>

              <p className="mono-label mt-3">
                filtered {data.withReduction?.filesFiltered ?? 0} · retained {data.withReduction?.filesRetained ?? 0}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
