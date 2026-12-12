import React from 'react';
import {
  Bell,
  BarChart3,
  Bot,
  CheckCircle2,
  Circle,
  ListTodo,
  NotebookPen,
  Plus,
  Sparkles,
  TrendingUp,
  Wallet,
  ChevronRight,
  Clock,
  UserCog,
} from 'lucide-react';
import type { AppTab, KarbonStoreData } from '../types/karbon';
import {
  formatCurrency,
  formatTurkishDateFull,
  getGreetingTr,
  isTaskCompletedToday,
  isTaskScheduledForToday,
} from '../utils/formatters';
import { getTodayDateStr } from '../services/storage';
import {
  computeDesiredSchedule,
  type NotificationPermissionStatus,
} from '../services/notifications';
import karbonEmblem from '../assets/images/karbon_emblem_1797029363973.jpg';

interface HomeViewProps {
  data: KarbonStoreData;
  permissionStatus: NotificationPermissionStatus;
  onRequestPermissions: () => void;
  onNavigate: (tab: AppTab) => void;
  onQuickAdd: (target: 'task' | 'note' | 'transaction') => void;
  onToggleTaskToday: (taskId: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  data,
  permissionStatus,
  onRequestPermissions,
  onNavigate,
  onQuickAdd,
  onToggleTaskToday,
}) => {
  const today = getTodayDateStr();
  const todayFormatted = formatTurkishDateFull(new Date());

  const activeTasksCount = data.tasks.filter((t) => !isTaskCompletedToday(t, today)).length;
  const completedTasksCount = data.tasks.filter((t) => isTaskCompletedToday(t, today)).length;
  const notesCount = data.notes.length;

  const totalIncome = data.transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = data.transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const currentBalance = totalIncome - totalExpense;

  const todayTasks = data.tasks
    .filter((t) => isTaskScheduledForToday(t, today))
    .sort((a, b) => {
      const doneA = isTaskCompletedToday(a, today) ? 1 : 0;
      const doneB = isTaskCompletedToday(b, today) ? 1 : 0;
      if (doneA !== doneB) return doneA - doneB;
      return a.time.localeCompare(b.time);
    });

  const { upcomingSummary } = computeDesiredSchedule(data);
  const unreadNotifs = data.notificationLogs.filter((l) => !l.read).length;
  const avatarSrc = data.settings.userAvatarDataUrl || karbonEmblem;

  return (
    <div className="space-y-6">
      {data.settings.notifications.enabled && permissionStatus.permission === 'prompt' && (
        <section className="karbon-glass flex flex-col gap-3 rounded-2xl border-blue-500/30 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600/15 text-blue-600 dark:text-sky-400">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Görev hatırlatmaları için bildirim izni gerekli
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Zamanlanmış görev bildirimlerini cihazında almak için izin ver.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRequestPermissions}
            className="karbon-btn-primary min-h-[40px] rounded-xl px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0"
          >
            Bildirimlere İzin Ver
          </button>
        </section>
      )}

      {/* Elevated Hero Greeting & Personalization Card */}
      <section className="karbon-glass-hero relative overflow-hidden rounded-3xl p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-blue-500/20 blur-3xl dark:bg-sky-500/20" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-40 w-72 rounded-full bg-indigo-500/10 blur-3xl" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              title="Profili özelleştir"
              className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-sky-400/35 shadow-lg shadow-blue-950/30 transition hover:scale-[1.03]"
            >
              <img
                src={avatarSrc}
                alt={data.settings.userName || 'KARBON'}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wide text-blue-600 dark:text-sky-300/90">
                {todayFormatted}
              </p>
              <h2 className="mt-0.5 font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-2xl text-balance">
                {getGreetingTr(data.settings.userName)}
              </h2>
              {data.settings.userBio?.trim() && (
                <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-300/80">
                  {data.settings.userBio}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-500/40 hover:text-blue-600 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:text-sky-300 whitespace-nowrap shrink-0"
            >
              <UserCog className="h-4 w-4 text-blue-500 dark:text-sky-400" />
              Profili Düzenle
            </button>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-500/40 hover:text-blue-600 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:text-sky-300 whitespace-nowrap shrink-0"
            >
              <Bell className="h-4 w-4 text-blue-500 dark:text-sky-400" />
              Bildirimler
              {unreadNotifs > 0 && (
                <span className="font-mono-num text-blue-600 dark:text-sky-400">
                  ({unreadNotifs})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('stats')}
              className="karbon-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <BarChart3 className="h-4 w-4" />
              İstatistikler
            </button>
          </div>
        </div>
      </section>

      {/* Key Metrics Grid */}
      <section aria-label="Özet Göstergeler" className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="karbon-glass group flex flex-col justify-between rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-blue-500/40 active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Aktif Görev</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/12 text-blue-600 dark:text-sky-400">
              <ListTodo className="h-4 w-4" />
            </div>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            {activeTasksCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="karbon-glass group flex flex-col justify-between rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-blue-500/40 active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Tamamlanan</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            {completedTasksCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('notes')}
          className="karbon-glass group flex flex-col justify-between rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-blue-500/40 active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Not Sayısı</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400">
              <NotebookPen className="h-4 w-4" />
            </div>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            {notesCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="karbon-glass group flex flex-col justify-between rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-blue-500/40 active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">KARBON AI</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
              <Bot className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-sm font-bold text-blue-600 dark:text-sky-300">
            Asistana Sor
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="karbon-glass col-span-2 flex flex-col justify-between rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-blue-500/40 active:scale-[0.99] sm:col-span-1"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Güncel Bakiye</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/12 text-blue-600 dark:text-sky-400">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`font-mono-num mt-3 text-xl font-bold truncate ${
              currentBalance >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(currentBalance, data.settings.currency)}
          </p>
        </button>
      </section>

      {/* Quick Actions */}
      <section className="karbon-glass rounded-3xl p-5">
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          Hızlı İşlemler
        </h3>
        <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onQuickAdd('task')}
            className="karbon-btn-primary flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 active:scale-[0.98] whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0" />
            Görev Ekle
          </button>
          <button
            type="button"
            onClick={() => onQuickAdd('transaction')}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-blue-500/50 hover:text-blue-600 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:text-sky-300 whitespace-nowrap"
          >
            <TrendingUp className="h-4 w-4 shrink-0 text-blue-500 dark:text-sky-400" />
            Gelir / Gider
          </button>
          <button
            type="button"
            onClick={() => onQuickAdd('note')}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-blue-500/50 hover:text-blue-600 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:text-sky-300 whitespace-nowrap"
          >
            <NotebookPen className="h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-400" />
            Yeni Not
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-sm font-semibold text-blue-600 transition hover:bg-blue-600 hover:text-white dark:text-sky-300 whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            AI Asistan
          </button>
        </div>
      </section>

      {/* Today's Tasks & Reminders / Finance Snapshot */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="karbon-glass rounded-3xl p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Günlük Görev Listesi
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Bugün için planlanan görevlerin
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex min-h-[40px] items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400 whitespace-nowrap shrink-0"
            >
              Tümünü Gör
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-200/70 dark:divide-slate-800/80">
            {todayTasks.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Bugün için henüz görev eklemedin.
                </p>
                <button
                  type="button"
                  onClick={() => onQuickAdd('task')}
                  className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Plus className="h-4 w-4" />
                  İlk Görevini Ekle
                </button>
              </div>
            ) : (
              todayTasks.map((task) => {
                const done = isTaskCompletedToday(task, today);
                const freqLabel =
                  task.frequency === 'daily'
                    ? 'Günlük'
                    : task.frequency === 'weekly'
                      ? 'Haftalık'
                      : 'Tek Seferlik';
                return (
                  <div
                    key={task.id}
                    className="flex min-h-[60px] items-center justify-between gap-3 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTaskToday(task.id)}
                      className="flex min-h-[44px] flex-1 items-center gap-3 text-left"
                    >
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                      ) : (
                        <Circle className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`truncate text-sm font-semibold ${
                            done
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono-num inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {task.time}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{freqLabel}</span>
                          {task.reminderEnabled && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-blue-600 dark:text-sky-400">Hatırlatıcı Açık</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* AI Assistant & Finance Snapshot */}
        <section className="karbon-glass flex flex-col justify-between rounded-3xl p-5">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Yaklaşan Bildirimler
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400 whitespace-nowrap"
              >
                Tümü
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {upcomingSummary.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aktif zamanlanmış bildirim bulunmuyor.
                </p>
              ) : (
                upcomingSummary.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="border-b border-slate-200/60 pb-2.5 last:border-b-0 last:pb-0 dark:border-slate-800/80"
                  >
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    <p className="font-mono-num mt-0.5 text-[11px] text-blue-600 dark:text-sky-400">
                      {item.triggerLabel}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6 border-t border-slate-200/70 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Toplam Gelir / Gider</span>
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="font-semibold text-blue-600 hover:underline dark:text-sky-400"
              >
                Finans Detay
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-sm">
              <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                +{formatCurrency(totalIncome, data.settings.currency)}
              </span>
              <span className="font-mono-num font-semibold text-rose-600 dark:text-rose-400">
                -{formatCurrency(totalExpense, data.settings.currency)}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
