import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { countLabel } from '../lib/format';

export default function PatchList({ onClose }: { onClose: () => void }) {
  const [patches, setPatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<any | null>(null);

  useEffect(() => { fetchPatches(); }, []);

  const fetchPatches = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/patches');
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setPatches(data.patches || []);
    } catch (e: any) {
      console.error('Failed to fetch patches', e);
      alert('Failed to fetch patches: ' + (e.message || e));
    } finally { setLoading(false); }
  };

  const downloadJson = (id: string, filename?: string) => {
    const url = `/api/patches/${encodeURIComponent(id)}/download`;
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || `patch-${id}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const downloadZipAll = () => {
    const url = `/api/patches/download-zip`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `guardianai-patches.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const downloadZipSelected = (id?: string) => {
    const url = id ? `/api/patches/download-zip?ids=${encodeURIComponent(id)}` : `/api/patches/download-zip`;
    const a = document.createElement('a');
    a.href = url;
    a.download = id ? `patch-${id}.zip` : `guardianai-patches.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const stamp = (value: string) => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Patch log"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-t-[12px] border border-line-2 bg-surface shadow-2xl sm:rounded-[12px]">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white">Patch log</h2>
            <p className="mono-label truncate">
              {loading ? 'loading' : `${patches.length} recorded`} · server/patches.json
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={() => downloadZipAll()} className="btn btn-quiet">Download ZIP</button>
            <button onClick={onClose} aria-label="Close patch log" className="btn btn-quiet px-2">
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {loading ? (
            <p className="mono-label py-6 text-center">reading patch store…</p>
          ) : patches.length === 0 ? (
            <div className="border border-dashed border-line-2 px-4 py-10 text-center">
              <p className="text-xs text-ink-2">No patches recorded yet.</p>
              <p className="mono-label mt-1">run an analysis or a dry run to populate the log</p>
            </div>
          ) : (
            <ul className="divide-y divide-line border border-line">
              {patches.map((p) => (
                <li key={p.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs text-slate-200">{p.repoUrl}</div>
                    <div className="mono-label mt-0.5 truncate">
                      {stamp(p.createdAt)} · {p.source || 'scan'}
                      {p.demoFallback ? ' · demo' : ''} · {countLabel(p.patches?.length ?? 0, 'file')}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button onClick={() => setSelected(p)} className="btn btn-quiet h-7">View</button>
                    <button onClick={() => downloadJson(p.id)} className="btn btn-quiet h-7">JSON</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {selected && (
          <div className="max-h-[55%] shrink-0 overflow-y-auto border-t border-line bg-canvas/60">
            <div className="sticky top-0 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5">
              <div className="min-w-0">
                <div className="truncate font-mono text-xs text-slate-200">{selected.repoUrl}</div>
                <div className="mono-label mt-0.5">
                  {stamp(selected.createdAt)} · {selected.source || 'scan'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => downloadJson(selected.id)} className="btn btn-quiet h-7">JSON</button>
                <button onClick={() => downloadZipSelected(selected.id)} className="btn btn-quiet h-7">ZIP</button>
                <button onClick={() => setSelected(null)} className="btn btn-quiet h-7">Close</button>
              </div>
            </div>

            <div className="space-y-3 p-3 sm:p-4">
              {(selected.patches || []).map((f: any) => (
                <div key={f.path} className="overflow-hidden rounded-[8px] border border-line">
                  <div className="flex flex-col gap-1 border-b border-line bg-surface-2 px-3 py-2 sm:flex-row sm:items-baseline sm:justify-between">
                    <span className="break-all font-mono text-xs text-slate-200">{f.path}</span>
                    <span className="text-[11px] text-slate-500">{f.summary || ''}</span>
                  </div>
                  <pre className="max-h-64 overflow-auto bg-canvas p-3 text-[11px] leading-relaxed text-ink-2">
                    {f.updatedContent}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
