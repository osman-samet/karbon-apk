import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  ListTodo,
  Loader2,
  NotebookPen,
  Send,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import type {
  KarbonAiMessage,
  KarbonAiProposedActions,
  KarbonStoreData,
} from '../types/karbon';
import { askKarbonAssistant } from '../services/ai';
import { formatCurrency, generateId } from '../utils/formatters';

interface AssistantViewProps {
  data: KarbonStoreData;
  onAddMessage: (msg: KarbonAiMessage) => void;
  onApplyActions: (messageId: string, actions: KarbonAiProposedActions) => void;
  onClearHistory: () => void;
}

const QUICK_PROMPTS = [
  'Bugün için odaklanmam gereken görev planını öner',
  'Harcamalarımı ve güncel bakiyemi analiz et',
  'Yarın 10:00 için haftalık planlama görevi oluştur',
  'Birikim hedeflerime daha hızlı ulaşmam için öneri ver',
];

export const AssistantView: React.FC<AssistantViewProps> = ({
  data,
  onAddMessage,
  onApplyActions,
  onClearHistory,
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [data.aiMessages.length, loading]);

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    setError(null);
    const userMsg: KarbonAiMessage = {
      id: generateId('ai-u'),
      role: 'user',
      text: clean,
      createdAt: Date.now(),
    };
    onAddMessage(userMsg);
    setInput('');
    setLoading(true);

    try {
      const result = await askKarbonAssistant({
        prompt: clean,
        data,
        history: [...data.aiMessages, userMsg],
      });

      const assistantMsg: KarbonAiMessage = {
        id: generateId('ai-a'),
        role: 'assistant',
        text: result.reply,
        createdAt: Date.now(),
        proposedActions: result.proposedActions,
        actionsApplied: false,
      };
      onAddMessage(assistantMsg);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Yapay zeka yanıtı alınırken bir hata oluştu.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const hasActions = (actions?: KarbonAiProposedActions) => {
    if (!actions) return false;
    return (
      actions.tasks.length > 0 ||
      actions.notes.length > 0 ||
      actions.transactions.length > 0
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            KARBON Asistan
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Görev planla, harcamalarını analiz et, doğal dille kayıt ekle
          </p>
        </div>

        {data.aiMessages.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white/70 px-3.5 text-xs font-semibold text-slate-700 hover:text-rose-500 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-4 w-4" />
            Sohbeti Temizle
          </button>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => sendPrompt(q)}
            className="karbon-glass flex min-h-[46px] items-center gap-2.5 rounded-2xl px-4 py-2.5 text-left text-xs font-semibold text-slate-700 transition hover:border-blue-500/50 hover:text-blue-600 disabled:opacity-50 dark:text-slate-200 dark:hover:text-sky-300"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-blue-500 dark:text-sky-400" />
            <span className="line-clamp-2">{q}</span>
          </button>
        ))}
      </div>

      {/* Chat Container */}
      <section className="karbon-glass flex min-h-[380px] flex-col justify-between rounded-3xl p-4 sm:p-5">
        <div className="max-h-[52vh] space-y-4 overflow-y-auto pr-1">
          {data.aiMessages.length === 0 ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600/15 text-blue-600 dark:text-sky-400">
                <Bot className="h-7 w-7" />
              </div>
              <h3 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
                Yapay Zeka Asistanın Hazır
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                &ldquo;Yarın saat 14:00&apos;e dişçi randevusu ekle ve 350 TL ulaşım gideri yaz&rdquo; gibi doğal cümlelerle görev, not veya finans işlemi oluşturabilirsin.
              </p>
            </div>
          ) : (
            data.aiMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const actionAvailable = hasActions(msg.proposedActions);

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[78%] ${
                      isUser
                        ? 'karbon-btn-primary text-white'
                        : 'border border-slate-200/80 bg-white/75 text-slate-800 dark:border-slate-800 dark:bg-slate-900/75 dark:text-slate-100'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                    {!isUser && msg.engine && (
                      <p className="mt-1.5 text-[10px] font-medium text-slate-400 dark:text-slate-500">
                        {msg.engine === 'gemini' ? 'Gemini AI' : 'Çevrimdışı Yerel Motor'}
                      </p>
                    )}

                    {/* Structured Proposed Actions Card */}
                    {!isUser && actionAvailable && msg.proposedActions && (
                      <div className="mt-3 space-y-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                        <p className="text-[11px] font-bold text-blue-600 dark:text-sky-400">
                          Uygulanabilir Kayıt Önerileri
                        </p>

                        {msg.proposedActions.tasks.map((t, idx) => (
                          <div
                            key={`t-${idx}`}
                            className="flex items-center gap-2 rounded-xl bg-slate-100/80 px-3 py-2 text-xs dark:bg-slate-800/80"
                          >
                            <ListTodo className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                            <span className="truncate font-medium">
                              Görev: {t.title} ({t.date} · {t.time})
                            </span>
                          </div>
                        ))}

                        {msg.proposedActions.notes.map((n, idx) => (
                          <div
                            key={`n-${idx}`}
                            className="flex items-center gap-2 rounded-xl bg-slate-100/80 px-3 py-2 text-xs dark:bg-slate-800/80"
                          >
                            <NotebookPen className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                            <span className="truncate font-medium">
                              Not: {n.title} ({n.category})
                            </span>
                          </div>
                        ))}

                        {msg.proposedActions.transactions.map((tx, idx) => (
                          <div
                            key={`tx-${idx}`}
                            className="flex items-center gap-2 rounded-xl bg-slate-100/80 px-3 py-2 text-xs dark:bg-slate-800/80"
                          >
                            <Wallet className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                            <span className="truncate font-medium">
                              {tx.type === 'income' ? 'Gelir' : 'Gider'}: {tx.title} ·{' '}
                              <span className="font-mono-num">
                                {formatCurrency(tx.amount, data.settings.currency)}
                              </span>
                            </span>
                          </div>
                        ))}

                        <button
                          type="button"
                          disabled={msg.actionsApplied}
                          onClick={() => onApplyActions(msg.id, msg.proposedActions!)}
                          className={`mt-1 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition ${
                            msg.actionsApplied
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-blue-600 text-white hover:bg-blue-500'
                          }`}
                        >
                          <Check className="h-4 w-4" />
                          {msg.actionsApplied ? 'Kayıtlar Eklendi' : 'Tüm Önerileri Ekle'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-sky-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              KARBON Asistan düşünüyor...
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="mt-4 flex items-center gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Bir soru sor veya görev/not/harcama yaz..."
            disabled={loading}
            className="min-h-[46px] flex-1 rounded-2xl border border-slate-300 bg-white/90 px-4 text-sm text-slate-900 outline-none focus:border-blue-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900/90 dark:text-white"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Gönder"
            className="karbon-btn-primary flex min-h-[46px] min-w-[46px] items-center justify-center rounded-2xl px-4 text-white transition hover:brightness-110 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </section>
    </div>
  );
};
