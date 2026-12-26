import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import { countLabel } from '../lib/format';

export interface PaletteAction {
  id: string;
  label: string;
  hint?: string;
  group: string;
  keywords?: string;
  run: () => void;
}

export default function CommandPalette({
  open,
  onClose,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  actions: PaletteAction[];
}) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) =>
      `${a.label} ${a.hint || ''} ${a.group} ${a.keywords || ''}`.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [index, open]);

  if (!open) return null;

  const grouped: { group: string; items: PaletteAction[] }[] = [];
  results.forEach((action) => {
    const bucket = grouped.find((g) => g.group === action.group);
    if (bucket) bucket.items.push(action);
    else grouped.push({ group: action.group, items: [action] });
  });

  let flatIndex = -1;

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIndex((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = results[index];
      if (chosen) {
        onClose();
        chosen.run();
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 px-3 pt-[12vh] sm:px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden border border-line-2 bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search size={15} className="shrink-0 text-ink-3" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search engines, tools and actions…"
            aria-label="Search commands"
            className="h-11 min-w-0 flex-1 bg-transparent text-[13px] text-ink-1 outline-none placeholder:text-ink-3"
          />
          <kbd className="kbd hidden sm:inline-flex">esc</kbd>
        </div>

        <div ref={listRef} className="max-h-[56vh] overflow-y-auto py-1.5">
          {results.length === 0 && (
            <p className="px-4 py-8 text-center text-[12px] text-ink-3">No match for “{query}”.</p>
          )}

          {grouped.map((group) => (
            <div key={group.group}>
              <div className="mono-label px-3 pb-1 pt-2">{group.group}</div>
              {group.items.map((action) => {
                flatIndex += 1;
                const current = flatIndex;
                const active = current === index;
                return (
                  <button
                    key={action.id}
                    data-index={current}
                    onMouseEnter={() => setIndex(current)}
                    onClick={() => {
                      onClose();
                      action.run();
                    }}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-left ${
                      active ? 'bg-surface-3' : 'hover:bg-surface-2'
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-1">{action.label}</span>
                    {action.hint && (
                      <span className="hidden shrink-0 font-mono text-[10px] text-ink-3 sm:block">{action.hint}</span>
                    )}
                    {active && <CornerDownLeft size={12} className="shrink-0 text-amber-500" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-1.5">
          <span className="mono-label">{countLabel(results.length, 'command')}</span>
          <span className="mono-label hidden sm:inline">↑↓ move · enter run</span>
        </div>
      </div>
    </div>
  );
}
