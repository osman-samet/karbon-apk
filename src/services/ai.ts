import { Capacitor } from '@capacitor/core';
import type {
  KarbonAiMessage,
  KarbonAiProposedActions,
  KarbonStoreData,
} from '../types/karbon';
import { getTodayDateStr } from './storage';
import { runLocalKarbonAssistant } from './localAssistant';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export interface AssistantApiResponse {
  reply: string;
  proposedActions: KarbonAiProposedActions;
  engine: 'gemini' | 'local';
}

export async function askKarbonAssistant(params: {
  prompt: string;
  data: KarbonStoreData;
  history: KarbonAiMessage[];
}): Promise<AssistantApiResponse> {
  const { prompt, data, history } = params;
  const today = getTodayDateStr();

  // If running inside native Android APK without a configured remote API server, or offline,
  // immediately use the on-device local assistant engine so the phone app works seamlessly.
  const isNativeWithoutRemoteApi = Capacitor.isNativePlatform() && !API_BASE;
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (isNativeWithoutRemoteApi || isOffline) {
    const localRes = runLocalKarbonAssistant(prompt, data);
    return { ...localRes, engine: 'local' };
  }

  const totalIncome = data.transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = data.transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const payload = {
    prompt,
    history: history.slice(-6).map((m) => ({ role: m.role, text: m.text })),
    context: {
      today,
      userName: data.settings.userName,
      currency: data.settings.currency,
      tasks: data.tasks.map((t) => ({
        title: t.title,
        date: t.date,
        time: t.time,
        frequency: t.frequency,
        completed: t.completed,
      })),
      notes: data.notes.map((n) => ({
        title: n.title,
        category: n.category,
        content: n.content.slice(0, 240),
      })),
      financeSummary: {
        totalIncome,
        totalExpense,
        balance: totalIncome - totalExpense,
      },
      recentTransactions: data.transactions.slice(0, 20).map((t) => ({
        type: t.type,
        amount: t.amount,
        title: t.title,
        category: t.category,
        date: t.date,
      })),
      savingsGoals: data.savingsGoals.map((g) => ({
        title: g.title,
        currentAmount: g.currentAmount,
        targetAmount: g.targetAmount,
      })),
    },
  };

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/ai/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Network unreachable (e.g., offline PWA or unreachable remote server): use local assistant
    const localRes = runLocalKarbonAssistant(prompt, data);
    return { ...localRes, engine: 'local' };
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    // Static SPA host / Capacitor WebView returned HTML instead of API JSON: use local assistant
    const localRes = runLocalKarbonAssistant(prompt, data);
    return { ...localRes, engine: 'local' };
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(body?.error || `Sunucu hatası (${res.status})`);
  }

  if (!body || typeof body.reply !== 'string' || !body.reply.trim()) {
    throw new Error('Yapay zeka sunucusundan geçerli bir yanıt alınamadı.');
  }

  return {
    reply: body.reply,
    proposedActions: {
      tasks: Array.isArray(body.proposedActions?.tasks) ? body.proposedActions.tasks : [],
      notes: Array.isArray(body.proposedActions?.notes) ? body.proposedActions.notes : [],
      transactions: Array.isArray(body.proposedActions?.transactions)
        ? body.proposedActions.transactions
        : [],
    },
    engine: 'gemini',
  };
}
