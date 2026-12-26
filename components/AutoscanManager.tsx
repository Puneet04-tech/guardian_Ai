import React, { useEffect, useState } from 'react';
import { countLabel } from '../lib/format';

const AutoscanManager: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const [repos, setRepos] = useState<string[]>([]);
  const [newRepo, setNewRepo] = useState('');
  const [proposals, setProposals] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetchRepos();
    fetchProposals();
  }, [open]);

  async function fetchRepos() {
    try {
      const res = await fetch('/api/autoscan/repos');
      const data = await res.json();
      setRepos(data.repos || []);
    } catch (e) { console.error(e); }
  }

  async function saveRepos(list: string[]) {
    setLoading(true);
    try {
      await fetch('/api/autoscan/repos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repos: list }) });
      setRepos(list);
    } catch (e) { console.error(e); }
    setLoading(false);
  }

  async function fetchProposals() {
    try {
      const res = await fetch('/api/proposals');
      const data = await res.json();
      setProposals(data.proposals || []);
    } catch (e) { console.error(e); }
  }

  async function approve(id: string) {
    setLoading(true);
    try {
      const res = await fetch(`/api/proposals/${id}/approve`, { method: 'POST' });
      if (!res.ok) throw new Error(await res.text());
      await fetchProposals();
      alert('Proposal approved and PR created.');
    } catch (e: any) {
      console.error(e);
      alert('Approve failed: ' + (e.message || e));
    }
    setLoading(false);
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-[12px] border border-line-2 bg-surface p-4 shadow-2xl sm:rounded-[12px] sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-white">Autoscan manager</h4>
          <button onClick={onClose} className="btn btn-quiet">Close</button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <h5 className="mono-label mb-2">managed repositories</h5>
            <div className="space-y-2 mb-3">
              {repos.map((r, i) => (
                <div key={i} className="flex items-center justify-between gap-2 rounded-[6px] border border-line bg-canvas px-2 py-1.5">
                  <div className="truncate font-mono text-[11px] text-slate-300">{r}</div>
                  <button onClick={() => { const next = repos.filter(x => x !== r); saveRepos(next); }} className="btn btn-quiet h-7 shrink-0">Remove</button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input value={newRepo} onChange={e => setNewRepo(e.target.value)} placeholder="https://github.com/owner/repo" className="field flex-1 font-mono text-xs" />
              <button onClick={() => { if (!newRepo) return; const next = [...repos, newRepo]; saveRepos(next); setNewRepo(''); }} className="btn shrink-0">Add</button>
            </div>
          </div>
          <div>
            <h5 className="mono-label mb-2">pending proposals</h5>
            <div className="space-y-2 max-h-64 overflow-auto">
              {proposals.length === 0 && <div className="text-xs text-ink-3">No proposals</div>}
              {proposals.map(p => (
                <div key={p.id} className="rounded-[8px] border border-line bg-canvas p-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="text-sm font-semibold text-ink-1">{p.repoUrl}</div>
                      <div className="text-xs text-slate-400">{new Date(p.createdAt).toLocaleString()}</div>
                      <div className="mt-2 text-xs text-ink-2">{countLabel(p.patches?.length || 0, 'file')} proposed</div>
                    </div>
                    <div className="flex flex-col gap-2">
                      <button onClick={() => approve(p.id)} disabled={loading} className="btn btn-primary h-7">Approve</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AutoscanManager;
