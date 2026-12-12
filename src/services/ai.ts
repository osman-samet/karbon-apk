import type {
  KarbonAiMessage,
  KarbonAiProposedActions,
  KarbonStoreData,
} from '../types/karbon';
import { getTodayDateStr } from './storage';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export interface AssistantApiResponse {
  reply: string;
  proposedActions: KarbonAiProposedActions;
}

export async function askKarbonAssistant(params: {
  prompt: string;
  data: KarbonStoreData;
  history: KarbonAiMessage[];
}): Promise<AssistantApiResponse> {
  const { prompt, data, history } = params;
  const today = getTodayDateStr();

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
    throw new Error(
      'Yapay zeka sunucusuna bağlanılamadı. Çevrimdışı moddaysanız internet bağlantınızı kontrol edin.'
    );
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || `Sunucu hatası (${res.status})`);
  }

  return {
    reply: body.reply || 'Yanıt alındı.',
    proposedActions: {
      tasks: body.proposedActions?.tasks || [],
      notes: body.proposedActions?.notes || [],
      transactions: body.proposedActions?.transactions || [],
    },
  };
}
