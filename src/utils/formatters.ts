import type { KarbonSettings, KarbonTask } from '../types/karbon';
import { getTodayDateStr } from '../services/storage';

export function formatCurrency(amount: number, currency: KarbonSettings['currency'] = 'TRY'): string {
  const locale = currency === 'TRY' ? 'tr-TR' : currency === 'EUR' ? 'de-DE' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatTurkishDateFull(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(date);
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(y, m - 1, d));
}

export function getGreetingTr(userName: string): string {
  const hour = new Date().getHours();
  let prefix = 'İyi akşamlar';
  if (hour >= 5 && hour < 12) prefix = 'Günaydın';
  else if (hour >= 12 && hour < 18) prefix = 'İyi günler';
  else if (hour >= 18 && hour < 23) prefix = 'İyi akşamlar';
  else prefix = 'İyi geceler';
  const cleanName = userName.trim() || 'Kullanıcı';
  return `${prefix}, ${cleanName}`;
}

export function isTaskCompletedToday(task: KarbonTask, today: string = getTodayDateStr()): boolean {
  if (task.frequency === 'once') return task.completed;
  return task.completedDates.includes(today);
}

export function isTaskScheduledForToday(task: KarbonTask, today: string = getTodayDateStr()): boolean {
  if (task.frequency === 'daily') return true;
  if (task.frequency === 'weekly') {
    const [y1, m1, d1] = task.date.split('-').map(Number);
    const [y2, m2, d2] = today.split('-').map(Number);
    if (!y1 || !y2) return false;
    const orig = new Date(y1, m1 - 1, d1);
    const curr = new Date(y2, m2 - 1, d2);
    return orig.getDay() === curr.getDay();
  }
  return task.date === today;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
