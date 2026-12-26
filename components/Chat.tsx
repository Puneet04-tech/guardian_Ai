import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Bot, User, X, Loader2 } from 'lucide-react';
import { createChatSession, sendMessageToGemini } from '../services/geminiService';
import { ChatMessage, AnalysisResult } from '../types';

interface ChatProps {
  isOpen: boolean;
  analysisData: AnalysisResult | null;
  repoUrl: string;
  onClose?: () => void;
}

/**
 * Minimal, safe inline markdown: **bold** and `code`.
 * The previous implementation built HTML strings and injected them with
 * dangerouslySetInnerHTML, so any `<` in model output became markup.
 */
const INLINE_RE = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;

const renderInline = (text: string, keyPrefix: string): React.ReactNode[] =>
  text
    .split(INLINE_RE)
    .filter((part) => part !== '')
    .map((part, i) => {
      const key = `${keyPrefix}-${i}`;
      if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={key} className="font-semibold text-ink-1">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
        return (
          <code key={key} className="rounded-[3px] border border-line-2 bg-surface-2 px-1 py-0.5 font-mono text-[11px] text-amber-500">
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={key}>{part}</React.Fragment>;
    });

const renderMarkdown = (text: string): React.ReactNode => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const content = paragraph.join(' ');
    paragraph = [];
    blocks.push(
      <p key={`p-${blocks.length}`} className="text-[13px] leading-relaxed text-ink-2">
        {renderInline(content, `p-${blocks.length}`)}
      </p>
    );
  };

  const flushList = () => {
    if (!list || !list.items.length) {
      list = null;
      return;
    }
    const current = list;
    list = null;
    const ListTag = current.ordered ? 'ol' : 'ul';
    blocks.push(
      <ListTag
        key={`l-${blocks.length}`}
        className={`my-1 space-y-1 pl-4 text-[13px] leading-relaxed text-ink-2 ${
          current.ordered ? 'list-decimal' : 'list-disc'
        } marker:text-amber-600`}
      >
        {current.items.map((item, i) => (
          <li key={`${blocks.length}-${i}`}>{renderInline(item, `${blocks.length}-${i}`)}</li>
        ))}
      </ListTag>
    );
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push(
        <h3 key={`h-${blocks.length}`} className="mt-2 text-[13px] font-semibold tracking-tight text-ink-1">
          {renderInline(heading[1], `h-${blocks.length}`)}
        </h3>
      );
      continue;
    }

    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      if (!list || list.ordered) {
        flushList();
        list = { ordered: false, items: [] };
      }
      list.items.push(bullet[1]);
      continue;
    }

    const numbered = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (numbered) {
      flushParagraph();
      if (!list || !list.ordered) {
        flushList();
        list = { ordered: true, items: [] };
      }
      list.items.push(numbered[2]);
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  flushParagraph();
  flushList();

  return <div className="space-y-2">{blocks}</div>;
};

const initialMessage = (analysisData: AnalysisResult | null, repoUrl: string): ChatMessage => ({
  id: '1',
  role: 'model',
  text: analysisData
    ? `Connected to **${analysisData.repoName || repoUrl}**.

Current findings:

- ${analysisData.bugs?.length || 0} bugs
- ${analysisData.architectureViolations?.length || 0} architecture issues
- ${analysisData.costs?.length || 0} cost optimisation opportunities
- ${analysisData.developers?.length || 0} contributors
- ${analysisData.repositoryFiles?.length || 0} files analysed

Ask about any finding, file or fix.`
    : 'Analyse a repository first, then I can answer questions about the codebase.',
  timestamp: new Date(),
});

export const Chat: React.FC<ChatProps> = ({ isOpen, analysisData, repoUrl, onClose }) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [initialMessage(analysisData, repoUrl)]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const chatSessionRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!chatSessionRef.current) chatSessionRef.current = createChatSession();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, isLoading]);

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    const userMsg: ChatMessage = { id: `${Date.now()}`, role: 'user', text, timestamp: new Date() };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const responseText = await sendMessageToGemini(chatSessionRef.current, text, analysisData, repoUrl);
      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-m`, role: 'model', text: responseText, timestamp: new Date() },
      ]);
    } catch (error: any) {
      const raw = String(error?.message || 'Unknown error');
      const detail = raw.replace(/^(GEMINI_MISSING|RATE_LIMIT|GEMINI_ERROR):\s*/, '');
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-e`,
          role: 'model',
          text: `**Copilot unavailable.** ${detail}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [analysisData, input, isLoading, repoUrl]);

  if (!isOpen) return null;

  return (
    <aside
      className="fixed inset-y-0 right-0 z-40 flex h-full w-full max-w-sm flex-col border-l border-line bg-surface sm:w-96"
      aria-label="Security copilot"
    >
      <header className="flex items-center gap-2.5 border-b border-line px-4 py-3">
        <span className="grid h-7 w-7 place-items-center rounded-[7px] border border-line-2 bg-surface-2">
          <Bot size={14} className="text-amber-500" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[13px] font-semibold text-ink-1">Security copilot</h2>
          <p className="mono-label truncate">model proxy · read-only</p>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close copilot" className="btn btn-quiet px-2 xl:hidden">
            <X size={15} />
          </button>
        )}
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto p-4" role="log" aria-live="polite" aria-relevant="additions">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <article key={msg.id} className={`flex gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}>
              <span
                className={`mt-0.5 grid h-7 w-7 flex-none place-items-center border ${
                  isUser ? 'rounded-[7px] border-amber-500/50 bg-amber-500/10' : 'rounded-[7px] border-line-2 bg-surface-2'
                }`}
                aria-hidden="true"
              >
                {isUser ? <User size={13} className="text-amber-500" /> : <Bot size={13} className="text-ink-2" />}
              </span>
              <div
                className={`max-w-[85%] border px-3 py-2 ${
                  isUser
                    ? 'rounded-[8px] border-amber-500/35 bg-amber-500/[0.08] text-ink-1'
                    : 'rounded-[8px] border-line bg-surface-2 text-ink-2'
                }`}
                
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                    {renderInline(msg.text, msg.id)}
                  </p>
                ) : (
                  renderMarkdown(msg.text)
                )}
              </div>
            </article>
          );
        })}

        {isLoading && (
          <div className="flex items-center gap-2 rounded-[8px] border border-line bg-surface-2 px-3 py-2" role="status">
            <Loader2 size={13} className="animate-spin text-amber-500" />
            <span className="mono-label">reading repository context</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        className="border-t border-line bg-surface p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
      >
        <div className="flex items-center gap-2">
          <label htmlFor="copilot-input" className="sr-only">
            Ask the security copilot
          </label>
          <input
            id="copilot-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about a finding, file or fix"
            autoComplete="off"
            disabled={isLoading}
            className="field flex-1"
          />
          <button type="submit" disabled={isLoading || !input.trim()} className="btn btn-primary" aria-label="Send message">
            <Send size={14} />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </form>
    </aside>
  );
};
