import type {
  KarbonAiProposedActions,
  KarbonAiProposedNote,
  KarbonAiProposedTask,
  KarbonAiProposedTransaction,
  KarbonStoreData,
  TaskFrequency,
} from '../types/karbon';
import { getTodayDateStr } from './storage';
import { formatCurrency, isTaskCompletedToday, isTaskScheduledForToday } from '../utils/formatters';

function addDaysToDateStr(baseStr: string, days: number): string {
  const [y, m, d] = baseStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function extractTime(text: string): string {
  const match = text.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }
  const hourOnly = text.match(/saat\s+([01]?\d|2[0-3])\b/i);
  if (hourOnly) {
    return `${hourOnly[1].padStart(2, '0')}:00`;
  }
  return '09:00';
}

function extractDate(text: string, today: string): string {
  const lower = text.toLocaleLowerCase('tr-TR');
  if (lower.includes('yarın') || lower.includes('yarin')) {
    return addDaysToDateStr(today, 1);
  }
  if (lower.includes('öbür gün')) {
    return addDaysToDateStr(today, 2);
  }
  const isoMatch = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) return isoMatch[0];
  const trMatch = text.match(/\b(\d{1,2})\.(\d{1,2})\.(20\d{2})\b/);
  if (trMatch) {
    return `${trMatch[3]}-${trMatch[2].padStart(2, '0')}-${trMatch[1].padStart(2, '0')}`;
  }
  return today;
}

function guessExpenseCategory(text: string): string {
  const lower = text.toLocaleLowerCase('tr-TR');
  if (lower.includes('market') || lower.includes('alışveriş') || lower.includes('gıda')) return 'Market';
  if (lower.includes('fatura') || lower.includes('elektrik') || lower.includes('su') || lower.includes('internet')) return 'Fatura';
  if (lower.includes('ulaşım') || lower.includes('otobüs') || lower.includes('benzin') || lower.includes('taksi') || lower.includes('metro')) return 'Ulaşım';
  if (lower.includes('yemek') || lower.includes('kahve') || lower.includes('restoran')) return 'Yemek';
  if (lower.includes('kira')) return 'Kira';
  if (lower.includes('sağlık') || lower.includes('eczane')) return 'Sağlık';
  return 'Diğer';
}

export function runLocalKarbonAssistant(
  prompt: string,
  data: KarbonStoreData
): { reply: string; proposedActions: KarbonAiProposedActions } {
  const today = getTodayDateStr();
  const lower = prompt.toLocaleLowerCase('tr-TR').trim();

  const tasks: KarbonAiProposedTask[] = [];
  const notes: KarbonAiProposedNote[] = [];
  const transactions: KarbonAiProposedTransaction[] = [];

  // Split compound user requests by " ve " or newlines
  const segments = prompt
    .split(/\s+ve\s+|\n+/i)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    const segLower = seg.toLocaleLowerCase('tr-TR');

    // 1. Finance transaction detection (e.g. "350 TL market harcaması ekle" or "25000 tl maaş geliri")
    const amountMatch = seg.match(/(\d+(?:[.,]\d+)?)\s*(?:tl|₺|lira|usd|\$|eur|€)/i);
    const isTxKeyword =
      segLower.includes('gider') ||
      segLower.includes('harcama') ||
      segLower.includes('harca') ||
      segLower.includes('gelir') ||
      segLower.includes('maaş') ||
      segLower.includes('kazanç') ||
      segLower.includes('öde');

    if (amountMatch && (isTxKeyword || segLower.includes('ekle') || segLower.includes('kaydet') || segLower.includes('yaz'))) {
      const amount = Number(amountMatch[1].replace(',', '.'));
      if (!Number.isNaN(amount) && amount > 0) {
        const isIncome =
          segLower.includes('gelir') || segLower.includes('maaş') || segLower.includes('kazanç');
        const cleanedTitle = seg
          .replace(amountMatch[0], '')
          .replace(/\b(ekle|kaydet|yaz|gideri|gider|harcaması|harcama|geliri|gelir)\b/gi, '')
          .trim();

        transactions.push({
          type: isIncome ? 'income' : 'expense',
          amount,
          title: cleanedTitle || (isIncome ? 'Gelir Kaydı' : 'Harcama'),
          category: isIncome ? 'Maaş' : guessExpenseCategory(seg),
          date: extractDate(seg, today),
        });
        continue;
      }
    }

    // 2. Note creation detection
    if (
      segLower.startsWith('not ') ||
      segLower.includes('not al') ||
      segLower.includes('not ekle') ||
      segLower.includes('not oluştur')
    ) {
      const cleaned = seg
        .replace(/^(not\s*(al|ekle|oluştur)?[:\-\s]*)/i, '')
        .replace(/\b(not\s*(al|ekle|oluştur))\b/gi, '')
        .trim();
      if (cleaned) {
        notes.push({
          title: cleaned.slice(0, 42),
          content: cleaned,
          category: 'Kişisel',
        });
        continue;
      }
    }

    // 3. Task creation detection
    const isTaskCmd =
      segLower.includes('görev') ||
      segLower.includes('hatırlat') ||
      segLower.includes('randevu') ||
      segLower.includes('toplantı') ||
      segLower.includes('ekle') ||
      segLower.includes('oluştur') ||
      /\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/.test(seg);

    if (isTaskCmd && !segLower.includes('nasıl') && !segLower.includes('analiz') && !segLower.includes('özet')) {
      let frequency: TaskFrequency = 'once';
      if (segLower.includes('her gün') || segLower.includes('günlük')) frequency = 'daily';
      else if (segLower.includes('her hafta') || segLower.includes('haftalık')) frequency = 'weekly';

      const cleanedTask = seg
        .replace(/\b(bugün|yarın|yarin|öbür gün|her gün|günlük|her hafta|haftalık)\b/gi, '')
        .replace(/\b(saat\s+)?([01]?\d|2[0-3])[:.]([0-5]\d)\b/gi, '')
        .replace(/\bsaat\s+([01]?\d|2[0-3])\b/gi, '')
        .replace(/\b(görevi|görev|ekle|oluştur|hatırlat|kaydet|için|saate|saatine|'e|'a|e|a)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (cleanedTask.length >= 2) {
        tasks.push({
          title: cleanedTask.charAt(0).toUpperCase() + cleanedTask.slice(1),
          date: extractDate(seg, today),
          time: extractTime(seg),
          frequency,
        });
      }
    }
  }

  if (tasks.length > 0 || notes.length > 0 || transactions.length > 0) {
    return {
      reply:
        'İsteğini cihazındaki yerel asistanla çözümledim. Aşağıdaki kayıtları tek dokunuşla KARBON hafızasına ekleyebilirsin.',
      proposedActions: { tasks, notes, transactions },
    };
  }

  // 4. Local Analytics & Q&A when user asks for summary/advice
  const totalIncome = data.transactions
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);
  const totalExpense = data.transactions
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);
  const balance = totalIncome - totalExpense;
  const currency = data.settings.currency;

  const todayTasks = data.tasks.filter((t) => isTaskScheduledForToday(t, today));
  const pendingToday = todayTasks.filter((t) => !isTaskCompletedToday(t, today));

  if (lower.includes('finans') || lower.includes('harcama') || lower.includes('bakiye') || lower.includes('para') || lower.includes('birikim')) {
    const goalLines = data.savingsGoals.map((g) => {
      const rem = Math.max(0, g.targetAmount - g.currentAmount);
      return `• ${g.title}: ${formatCurrency(g.currentAmount, currency)} / ${formatCurrency(g.targetAmount, currency)} (Kalan: ${formatCurrency(rem, currency)})`;
    });

    return {
      reply: [
        `Finansal Durum Özeti:`,
        `• Güncel Bakiye: ${formatCurrency(balance, currency)}`,
        `• Toplam Gelir: ${formatCurrency(totalIncome, currency)}`,
        `• Toplam Gider: ${formatCurrency(totalExpense, currency)}`,
        goalLines.length > 0 ? `\nBirikim Hedeflerin:\n${goalLines.join('\n')}` : '\nHenüz birikim hedefi eklemedin.',
      ].join('\n'),
      proposedActions: { tasks: [], notes: [], transactions: [] },
    };
  }

  if (lower.includes('görev') || lower.includes('plan') || lower.includes('odak') || lower.includes('bugün')) {
    if (pendingToday.length === 0) {
      return {
        reply:
          'Bugün için bekleyen aktif görevin görünmüyor. İstersen "Bugün saat 16:00 için spor görevi ekle" yazarak hızlıca yeni bir görev oluşturabilirsin.',
        proposedActions: { tasks: [], notes: [], transactions: [] },
      };
    }
    const lines = pendingToday
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((t) => `• ${t.time} — ${t.title}`);
    return {
      reply: `Bugün tamamlanmayı bekleyen ${pendingToday.length} görevin var:\n${lines.join('\n')}\n\nEn yakın saatli görevden başlayıp sırayla ilerlemeni öneririm.`,
      proposedActions: { tasks: [], notes: [], transactions: [] },
    };
  }

  return {
    reply: [
      `Merhaba ${data.settings.userName || 'Kullanıcı'}! Şu an cihaz içi çevrimdışı asistan modu aktif.`,
      `Mevcut durumun: ${pendingToday.length} aktif günlük görev, ${data.notes.length} not, güncel bakiye ${formatCurrency(balance, currency)}.`,
      `Örnek komutlar:\n• "Yarın 14:30'a dişçi randevusu ekle"\n• "350 TL market gideri ekle"\n• "Not al: Haftalık toplantı notları"\n• "Harcamalarımı ve bakiyemi analiz et"`,
    ].join('\n\n'),
    proposedActions: { tasks: [], notes: [], transactions: [] },
  };
}
