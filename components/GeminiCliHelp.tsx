import React from 'react';
import { X } from 'lucide-react';

export default function GeminiCliHelp({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Model setup">
      <div className="absolute inset-0 bg-black/60" onClick={onClose}></div>
      <div className="relative m-4 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[12px] border border-line-2 bg-surface p-5 text-ink-1 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">Model setup</h3>
            <p className="mono-label mt-1">groq recommended · google optional</p>
          </div>
          <button onClick={onClose} className="btn btn-quiet px-2" aria-label="Close setup help">
            <X size={15} />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-[12.5px] leading-relaxed text-ink-2">
          <p>
            GuardianAI runs its pattern engine locally with no key. A model adds deeper review and patch
            generation. Groq is the recommended provider: it is fast and its limits are easy to plan. Keys stay
            on the server and never reach the browser.
          </p>

          <div className="rounded-[8px] border border-line bg-surface-2 p-3">
            <div className="font-medium text-ink-1">Groq (recommended)</div>
            <pre className="mt-2 overflow-auto rounded-[6px] border border-line bg-canvas p-3 font-mono text-[11px] text-ink-2">{`# .env.local
GROQ_API_KEY=your_groq_key
# key: https://console.groq.com/keys

# optional tuning
GROQ_MODEL=openai/gpt-oss-120b
GROQ_TPM=8000        # 8000 on the free plan, 250000 on Developer
GROQ_MODELS=         # optional comma-separated failover pool`}</pre>
          </div>

          <div className="rounded-[8px] border border-line bg-surface-2 p-3">
            <div className="font-medium text-ink-1">Check the setup</div>
            <pre className="mt-2 overflow-auto rounded-[6px] border border-line bg-canvas p-3 font-mono text-[11px] text-ink-2">{`npm run dev
# then open System health from the sidebar or header`}</pre>
          </div>

          <p className="text-[11px] text-ink-3">
            Restart the API server after changing .env.local. If the model fails or no key is set, the local
            pattern engine still runs. Google models (Gemini API or Vertex AI) can be enabled later with
            LLM_PROVIDER; see README.md. They are not required.
          </p>
        </div>
      </div>
    </div>
  );
}
