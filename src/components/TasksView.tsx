import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import type { KarbonTask, TaskFrequency } from '../types/karbon';
import { getTodayDateStr } from '../services/storage';
import { formatShortDate, generateId, isTaskCompletedToday } from '../utils/formatters';

interface TasksViewProps {
  tasks: KarbonTask[];
  openCreateSignal?: number;
  onSaveTask: (task: KarbonTask) => void;
  onDeleteTask: (taskId: string) => void;
  onToggleTask: (taskId: string) => void;
}

type TaskFilter = 'all' | 'today' | 'daily' | 'weekly' | 'completed';

export const TasksView: React.FC<TasksViewProps> = ({
  tasks,
  openCreateSignal,
  onSaveTask,
  onDeleteTask,
  onToggleTask,
}) => {
  const today = getTodayDateStr();
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<KarbonTask | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('10:00');
  const [frequency, setFrequency] = useState<TaskFrequency>('once');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState(0);
  const [customNotificationTitle, setCustomNotificationTitle] = useState('');
  const [customNotificationBody, setCustomNotificationBody] = useState('');

  const openNewModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setDate(getTodayDateStr());
    setTime('10:00');
    setFrequency('once');
    setReminderEnabled(true);
    setReminderMinutesBefore(0);
    setCustomNotificationTitle('');
    setCustomNotificationBody('');
    setModalOpen(true);
  };

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0) {
      openNewModal();
    }
  }, [openCreateSignal]);

  const openEditModal = (task: KarbonTask) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description || '');
    setDate(task.date);
    setTime(task.time);
    setFrequency(task.frequency);
    setReminderEnabled(task.reminderEnabled);
    setReminderMinutesBefore(task.reminderMinutesBefore || 0);
    setCustomNotificationTitle(task.customNotificationTitle || '');
    setCustomNotificationBody(task.customNotificationBody || '');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = Date.now();
    const record: KarbonTask = {
      id: editingTask ? editingTask.id : generateId('task'),
      title: title.trim(),
      description: description.trim() || undefined,
      date: date || today,
      time: time || '09:00',
      frequency,
      completed: editingTask ? editingTask.completed : false,
      completedDates: editingTask ? editingTask.completedDates : [],
      reminderEnabled,
      reminderMinutesBefore,
      customNotificationTitle: customNotificationTitle.trim() || undefined,
      customNotificationBody: customNotificationBody.trim() || undefined,
      createdAt: editingTask ? editingTask.createdAt : now,
      updatedAt: now,
    };
    onSaveTask(record);
    setModalOpen(false);
  };

  const filteredTasks = tasks
    .filter((t) => {
      const done = isTaskCompletedToday(t, today);
      if (filter === 'completed') return done;
      if (filter === 'daily') return t.frequency === 'daily';
      if (filter === 'weekly') return t.frequency === 'weekly';
      if (filter === 'today') return t.frequency === 'daily' || t.date === today;
      return true;
    })
    .sort((a, b) => {
      const doneA = isTaskCompletedToday(a, today) ? 1 : 0;
      const doneB = isTaskCompletedToday(b, today) ? 1 : 0;
      if (doneA !== doneB) return doneA - doneB;
      return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
    });

  const filterTabs: Array<{ id: TaskFilter; label: string }> = [
    { id: 'all', label: 'Tümü' },
    { id: 'today', label: 'Bugün' },
    { id: 'daily', label: 'Günlük' },
    { id: 'weekly', label: 'Haftalık' },
    { id: 'completed', label: 'Tamamlanan' },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Action */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Görev Yönetimi
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Günlük, haftalık ve zamanlanmış yerel bildirimli görevlerin
          </p>
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/30 transition hover:bg-blue-500 active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Yeni Görev
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl bg-slate-200/70 p-1.5 dark:bg-slate-900/80">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              filter === tab.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Task List */}
      <div className="karbon-glass rounded-3xl p-2 sm:p-4">
        {filteredTasks.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Bu görünümde henüz görev bulunmuyor.
            </p>
            <button
              type="button"
              onClick={openNewModal}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" />
              Görev Oluştur
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
            {filteredTasks.map((task) => {
              const done = isTaskCompletedToday(task, today);
              const freqLabel =
                task.frequency === 'daily'
                  ? 'Günlük'
                  : task.frequency === 'weekly'
                    ? 'Haftalık'
                    : formatShortDate(task.date);

              return (
                <div
                  key={task.id}
                  className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="flex min-h-[44px] flex-1 items-start gap-3 text-left"
                  >
                    <span className="mt-0.5 shrink-0">
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                      ) : (
                        <Circle className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold ${
                          done
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                          {task.description}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono-num inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {freqLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {task.time}
                        </span>
                        {task.frequency !== 'once' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-blue-600 dark:text-sky-400">
                              <Repeat className="h-3.5 w-3.5" />
                              Tekrarlı
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        {task.reminderEnabled ? (
                          <span className="inline-flex items-center gap-1 text-blue-600 dark:text-sky-400">
                            <Bell className="h-3.5 w-3.5" />
                            {task.reminderMinutesBefore > 0
                              ? `${task.reminderMinutesBefore} dk önce`
                              : 'Tam saatinde'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <BellOff className="h-3.5 w-3.5" />
                            Sessiz
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center justify-end gap-1.5 pl-8 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(task)}
                      aria-label="Görevi düzenle"
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label="Görevi sil"
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add/Edit Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="karbon-glass max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl sm:p-6">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingTask ? 'Görevi Düzenle' : 'Yeni Görev Oluştur'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Görev Başlığı
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Örn: Spor antrenmanı veya fatura ödemesi"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900/90 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Açıklama (İsteğe bağlı)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Kısa not veya detay..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900/90 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tarih
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="font-mono-num mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900/90 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Saat
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="font-mono-num mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900/90 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Sıklık
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'once', label: 'Tek Sefer' },
                      { id: 'daily', label: 'Günlük' },
                      { id: 'weekly', label: 'Haftalık' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFrequency(item.id)}
                      className={`min-h-[44px] rounded-xl border text-xs font-semibold transition ${
                        frequency === item.id
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reminder Section */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-100/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Hatırlatma Bildirimi
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Uygulama kapalıyken bile zamanlanmış yerel bildirim gönderir
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={reminderEnabled}
                    onClick={() => setReminderEnabled((v) => !v)}
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                      reminderEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 translate-y-0 rounded-full bg-white shadow transition-transform ${
                        reminderEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {reminderEnabled && (
                  <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Bildirim Zamanı
                      </label>
                      <select
                        value={reminderMinutesBefore}
                        onChange={(e) => setReminderMinutesBefore(Number(e.target.value))}
                        className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        <option value={0}>Tam görev saatinde</option>
                        <option value={5}>5 dakika önce</option>
                        <option value={10}>10 dakika önce</option>
                        <option value={30}>30 dakika önce</option>
                        <option value={60}>1 saat önce</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Özel Bildirim Başlığı (Opsiyonel)
                      </label>
                      <input
                        type="text"
                        value={customNotificationTitle}
                        onChange={(e) => setCustomNotificationTitle(e.target.value)}
                        placeholder="Varsayılan şablon kullanılır"
                        className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Özel Bildirim Açıklaması (Opsiyonel)
                      </label>
                      <input
                        type="text"
                        value={customNotificationBody}
                        onChange={(e) => setCustomNotificationBody(e.target.value)}
                        placeholder="Varsayılan şablon kullanılır"
                        className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm shadow-blue-600/30 hover:bg-blue-500"
                >
                  Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
