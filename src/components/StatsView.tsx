import React from 'react';
import {
  Bell,
  Bot,
  CheckCircle2,
  NotebookPen,
  PiggyBank,
  TrendingUp,
} from 'lucide-react';
import type { KarbonStoreData } from '../types/karbon';
import { getTodayDateStr } from '../services/storage';
import { computeDesiredSchedule } from '../services/notifications';
import { formatCurrency, isTaskCompletedToday } from '../utils/formatters';

interface StatsViewProps {
  data: KarbonStoreData;
}

export const StatsView: React.FC<StatsViewProps> = ({ data }) => {
  const today = getTodayDateStr();
  const totalTasks = data.tasks.length;
  const completedToday = data.tasks.filter((t) => isTaskCompletedToday(t, today)).length;
  const taskRate = totalTasks > 0 ? Math.round((completedToday / totalTasks) * 100) : 0;

  const totalIncome = data.transactions
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);
  const totalExpense = data.transactions
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);
  const savingsRate =
    totalIncome > 0 ? Math.max(0, Math.round(((totalIncome - totalExpense) / totalIncome) * 100)) : 0;

  const goalTotalTarget = data.savingsGoals.reduce((s, g) => s + g.targetAmount, 0);
  const goalTotalCurrent = data.savingsGoals.reduce((s, g) => s + g.currentAmount, 0);
  const goalPct =
    goalTotalTarget > 0 ? Math.min(100, Math.round((goalTotalCurrent / goalTotalTarget) * 100)) : 0;

  const { upcomingSummary } = computeDesiredSchedule(data);

  // Note category distribution
  const noteCatMap: Record<string, number> = {};
  for (const n of data.notes) {
    noteCatMap[n.category] = (noteCatMap[n.category] || 0) + 1;
  }
  const topNoteCategories = Object.entries(noteCatMap).sort((a, b) => b[1] - a[1]);

  const circumference = 2 * Math.PI * 36;
  const dashOffset = circumference - (taskRate / 100) * circumference;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          İstatistik Ekranı
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Tüm modüllerden derlenen kişisel verimlilik ve finans özeti
        </p>
      </div>

      {/* Top Analytic Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="karbon-glass flex items-center justify-between rounded-3xl p-5">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Görev Tamamlama
            </p>
            <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              %{taskRate}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono-num">
                {completedToday}/{totalTasks}
              </span>{' '}
              görev
            </p>
          </div>
          <svg className="h-20 w-20 -rotate-90" viewBox="0 0 84 84">
            <circle
              cx="42"
              cy="42"
              r="36"
              fill="none"
              stroke="currentColor"
              strokeWidth="7"
              className="text-slate-200 dark:text-slate-800"
            />
            <circle
              cx="42"
              cy="42"
              r="36"
              fill="none"
              stroke="#2563EB"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
        </div>

        <div className="karbon-glass rounded-3xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Zamanlanmış Alarmlar</span>
            <Bell className="h-4 w-4 text-sky-500" />
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            {upcomingSummary.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.notificationLogs.length} bildirim geçmişi
          </p>
        </div>

        <div className="karbon-glass rounded-3xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Tasarruf Oranı</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            %{savingsRate}
          </p>
          <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
            Net: {formatCurrency(totalIncome - totalExpense, data.settings.currency)}
          </p>
        </div>

        <div className="karbon-glass rounded-3xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Birikim İlerlemesi</span>
            <PiggyBank className="h-4 w-4 text-blue-500 dark:text-sky-400" />
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            %{goalPct}
          </p>
          <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
            {formatCurrency(goalTotalCurrent, data.settings.currency)}
          </p>
        </div>
      </div>

      {/* Breakdown Panels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="karbon-glass rounded-3xl p-5">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-blue-500 dark:text-sky-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Asistan & Görev Alışkanlıkları
            </h3>
          </div>

          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between rounded-2xl bg-slate-100/80 p-3.5 dark:bg-slate-900/70">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Günlük Tekrarlayan Görevler
                </span>
              </div>
              <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                {data.tasks.filter((t) => t.frequency === 'daily').length}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-slate-100/80 p-3.5 dark:bg-slate-900/70">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-blue-500" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Haftalık Tekrarlayan Görevler
                </span>
              </div>
              <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                {data.tasks.filter((t) => t.frequency === 'weekly').length}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-slate-100/80 p-3.5 dark:bg-slate-900/70">
              <div className="flex items-center gap-2.5">
                <Bot className="h-4 w-4 text-sky-500" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  AI Asistan Mesajları
                </span>
              </div>
              <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                {data.aiMessages.length}
              </span>
            </div>
          </div>
        </section>

        <section className="karbon-glass rounded-3xl p-5">
          <div className="flex items-center gap-2">
            <NotebookPen className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Kategoriye Göre Notlar ({data.notes.length} toplam)
            </h3>
          </div>

          <div className="mt-4 space-y-2.5">
            {topNoteCategories.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Henüz not yok.</p>
            ) : (
              topNoteCategories.map(([cat, count]) => (
                <div
                  key={cat}
                  className="flex items-center justify-between border-b border-slate-200/70 py-2 text-xs last:border-b-0 dark:border-slate-800"
                >
                  <span className="text-slate-700 dark:text-slate-300">{cat}</span>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {count}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
