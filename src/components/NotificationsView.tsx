import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Clock,
  Plus,
  Send,
  ShieldCheck,
  Sliders,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  KarbonCustomReminder,
  KarbonNotificationSettings,
  KarbonStoreData,
  ReminderRepeat,
} from '../types/karbon';
import {
  computeDesiredSchedule,
  openExactAlarmSettings,
  playNotificationChime,
  type NotificationPermissionStatus,
} from '../services/notifications';
import { getTodayDateStr } from '../services/storage';
import { generateId } from '../utils/formatters';

interface NotificationsViewProps {
  data: KarbonStoreData;
  permissionStatus: NotificationPermissionStatus;
  onRequestPermissions: () => void;
  onUpdateNotificationSettings: (next: KarbonNotificationSettings) => void;
  onSaveCustomReminder: (rem: KarbonCustomReminder) => void;
  onDeleteCustomReminder: (id: string) => void;
  onSendTestNotification: () => void;
  onMarkAllRead: () => void;
  onClearLogs: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  data,
  permissionStatus,
  onRequestPermissions,
  onUpdateNotificationSettings,
  onSaveCustomReminder,
  onDeleteCustomReminder,
  onSendTestNotification,
  onMarkAllRead,
  onClearLogs,
}) => {
  const [subTab, setSubTab] = useState<'center' | 'scheduled' | 'settings'>('center');
  const [remModalOpen, setRemModalOpen] = useState(false);

  // Custom reminder form
  const [remTitle, setRemTitle] = useState('');
  const [remBody, setRemBody] = useState('');
  const [remDate, setRemDate] = useState(getTodayDateStr());
  const [remTime, setRemTime] = useState('14:00');
  const [remRepeat, setRemRepeat] = useState<ReminderRepeat>('none');

  const cfg = data.settings.notifications;
  const { upcomingSummary } = useMemo(() => computeDesiredSchedule(data), [data]);

  const handleCreateCustomReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    onSaveCustomReminder({
      id: generateId('rem'),
      title: remTitle.trim(),
      body: remBody.trim() || 'KARBON zamanlanmış hatırlatman geldi.',
      date: remDate || getTodayDateStr(),
      time: remTime || '12:00',
      repeat: remRepeat,
      enabled: true,
      createdAt: Date.now(),
    });
    setRemTitle('');
    setRemBody('');
    setRemModalOpen(false);
  };

  const unreadCount = data.notificationLogs.filter((l) => !l.read).length;

  const platformName =
    permissionStatus.platform === 'android'
      ? 'Android Yerel Bildirim Motoru'
      : permissionStatus.platform === 'ios'
        ? 'iOS Yerel Bildirim Motoru'
        : 'Web / PWA Bildirim Motoru';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Bildirim Merkezi
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {platformName} · {upcomingSummary.length} aktif zamanlama
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRemModalOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3.5 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-500/20 dark:text-sky-300 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Özel Hatırlatma
          </button>
          <button
            type="button"
            onClick={onSendTestNotification}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/30 hover:bg-blue-500 whitespace-nowrap"
          >
            <Send className="h-4 w-4" />
            Test Bildirimi Gönder
          </button>
        </div>
      </div>

      {/* Android 13+ / System Permission Status Card */}
      <div className="karbon-glass flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600/15 text-blue-600 dark:text-sky-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Sistem Bildirim İzni:{' '}
              <span
                className={
                  permissionStatus.permission === 'granted'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }
              >
                {permissionStatus.permission === 'granted'
                  ? 'Etkin'
                  : permissionStatus.permission === 'denied'
                    ? 'Reddedildi'
                    : 'İzin Bekleniyor'}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {permissionStatus.platform === 'android'
                ? 'Android 13+ bildirimleri uygulama kapalıyken bile çalışacak şekilde yerel kanallara zamanlanır.'
                : 'Android APK kurulumunda Capacitor Local Notifications ile uygulama kapalıyken de yerel alarm tetiklenir.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {permissionStatus.permission !== 'granted' && (
            <button
              type="button"
              onClick={onRequestPermissions}
              className="min-h-[42px] rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
            >
              İzin İste
            </button>
          )}
          {permissionStatus.platform === 'android' &&
            permissionStatus.exactAlarm === 'denied' && (
              <button
                type="button"
                onClick={openExactAlarmSettings}
                className="min-h-[42px] rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 text-xs font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap"
              >
                Tam Zamanlı Alarm İzni Aç
              </button>
            )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl bg-slate-200/70 p-1.5 dark:bg-slate-900/80">
        <button
          type="button"
          onClick={() => setSubTab('center')}
          className={`min-h-[40px] flex-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap ${
            subTab === 'center'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Bildirim Geçmişi {unreadCount > 0 ? `(${unreadCount})` : ''}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('scheduled')}
          className={`min-h-[40px] flex-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap ${
            subTab === 'scheduled'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Zamanlanmış ({upcomingSummary.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('settings')}
          className={`min-h-[40px] flex-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap ${
            subTab === 'settings'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Bildirim Ayarları
        </button>
      </div>

      {/* SUBTAB 1: Notification Center Logs */}
      {subTab === 'center' && (
        <section className="karbon-glass rounded-3xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Gelen Bildirimler
            </h3>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-xs font-semibold text-blue-600 hover:bg-blue-500/10 dark:text-sky-400"
                >
                  <CheckCheck className="h-4 w-4" />
                  Okundu İşaretle
                </button>
              )}
              {data.notificationLogs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-xs font-semibold text-slate-500 hover:text-rose-500"
                >
                  Temizle
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 divide-y divide-slate-200/70 dark:divide-slate-800/80">
            {data.notificationLogs.length === 0 ? (
              <div className="py-10 text-center">
                <Bell className="mx-auto h-9 w-9 text-slate-400" />
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                  Henüz tetiklenen bildirim kaydı yok. Yukarıdan test bildirimi gönderebilirsiniz.
                </p>
              </div>
            ) : (
              data.notificationLogs.map((log) => (
                <div key={log.id} className="flex items-start justify-between gap-3 py-3.5">
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        log.read
                          ? 'bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          : 'bg-blue-600/15 text-blue-600 dark:text-sky-400'
                      }`}
                    >
                      <BellRing className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {log.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                        {log.body}
                      </p>
                      <p className="font-mono-num mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {new Date(log.triggeredAt).toLocaleString('tr-TR')}
                        {!log.read ? ' · Okunmadı' : ''}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* SUBTAB 2: Scheduled Reminders */}
      {subTab === 'scheduled' && (
        <div className="space-y-5">
          {data.customReminders.length > 0 && (
            <section className="karbon-glass rounded-3xl p-5">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Özel Hatırlatıcıların
              </h3>
              <div className="mt-3 divide-y divide-slate-200/70 dark:divide-slate-800/80">
                {data.customReminders.map((rem) => (
                  <div key={rem.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {rem.title}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {rem.body}
                      </p>
                      <p className="font-mono-num mt-1 text-[11px] text-blue-600 dark:text-sky-400">
                        {rem.date} · {rem.time} ·{' '}
                        {rem.repeat === 'daily'
                          ? 'Her Gün'
                          : rem.repeat === 'weekly'
                            ? 'Her Hafta'
                            : 'Tek Sefer'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={rem.enabled}
                        onClick={() =>
                          onSaveCustomReminder({ ...rem, enabled: !rem.enabled })
                        }
                        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                          rem.enabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                            rem.enabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomReminder(rem.id)}
                        aria-label="Hatırlatıcıyı sil"
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="karbon-glass rounded-3xl p-5">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Cihazda Aktif Zamanlanmış Bildirimler
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Uygulama kapatılsa veya telefon yeniden başlatılsa bile yerel olarak saklanır
            </p>
            <div className="mt-4 divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {upcomingSummary.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  Şu an bekleyen zamanlanmış bildirim yok.
                </p>
              ) : (
                upcomingSummary.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 py-3">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-blue-500 dark:text-sky-400" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{item.body}</p>
                      <p className="font-mono-num mt-1 text-[11px] font-medium text-blue-600 dark:text-sky-400">
                        {item.triggerLabel}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* SUBTAB 3: Notification Settings Screen */}
      {subTab === 'settings' && (
        <section className="karbon-glass space-y-6 rounded-3xl p-5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-blue-500 dark:text-sky-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Bildirim Ayarları ve Şablonlar
            </h3>
          </div>

          {/* Master Switch & Sound Switch */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white/50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Tüm Bildirimler
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Etkinleştir veya devre dışı bırak
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cfg.enabled}
                onClick={() =>
                  onUpdateNotificationSettings({ ...cfg, enabled: !cfg.enabled })
                }
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  cfg.enabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    cfg.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white/50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-center gap-2.5">
                {cfg.soundEnabled ? (
                  <Volume2 className="h-5 w-5 text-blue-500 dark:text-sky-400" />
                ) : (
                  <VolumeX className="h-5 w-5 text-slate-400" />
                )}
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Bildirim Sesi
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {cfg.soundEnabled ? 'Ses açık' : 'Sessiz mod'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cfg.soundEnabled}
                onClick={() => {
                  const nextSound = !cfg.soundEnabled;
                  onUpdateNotificationSettings({ ...cfg, soundEnabled: nextSound });
                  if (nextSound) playNotificationChime();
                }}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  cfg.soundEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    cfg.soundEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Daily Task Reminder Settings */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/40 p-4 dark:border-slate-800 dark:bg-slate-900/40">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Günlük Görev Hatırlatması
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Her gün belirlenen saatte aktif görev sayını bildirir
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cfg.dailySummaryEnabled}
                onClick={() =>
                  onUpdateNotificationSettings({
                    ...cfg,
                    dailySummaryEnabled: !cfg.dailySummaryEnabled,
                  })
                }
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  cfg.dailySummaryEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    cfg.dailySummaryEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Saat
                </label>
                <input
                  type="time"
                  value={cfg.dailySummaryTime}
                  onChange={(e) =>
                    onUpdateNotificationSettings({
                      ...cfg,
                      dailySummaryTime: e.target.value,
                    })
                  }
                  className="font-mono-num mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Başlık
                </label>
                <input
                  type="text"
                  value={cfg.dailySummaryTitle}
                  onChange={(e) =>
                    onUpdateNotificationSettings({
                      ...cfg,
                      dailySummaryTitle: e.target.value,
                    })
                  }
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Açıklama ({'{sayi}'})
                </label>
                <input
                  type="text"
                  value={cfg.dailySummaryBody}
                  onChange={(e) =>
                    onUpdateNotificationSettings({
                      ...cfg,
                      dailySummaryBody: e.target.value,
                    })
                  }
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Incomplete Tasks Reminder */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/40 p-4 dark:border-slate-800 dark:bg-slate-900/40">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Tamamlanmamış Görev Hatırlatması
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tamamlanmamış görev kaldığında akşam hatırlatma gönderir
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cfg.incompleteReminderEnabled}
                onClick={() =>
                  onUpdateNotificationSettings({
                    ...cfg,
                    incompleteReminderEnabled: !cfg.incompleteReminderEnabled,
                  })
                }
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  cfg.incompleteReminderEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    cfg.incompleteReminderEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Saat
                </label>
                <input
                  type="time"
                  value={cfg.incompleteReminderTime}
                  onChange={(e) =>
                    onUpdateNotificationSettings({
                      ...cfg,
                      incompleteReminderTime: e.target.value,
                    })
                  }
                  className="font-mono-num mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Başlık
                </label>
                <input
                  type="text"
                  value={cfg.incompleteReminderTitle}
                  onChange={(e) =>
                    onUpdateNotificationSettings({
                      ...cfg,
                      incompleteReminderTitle: e.target.value,
                    })
                  }
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Açıklama ({'{sayi}'})
                </label>
                <input
                  type="text"
                  value={cfg.incompleteReminderBody}
                  onChange={(e) =>
                    onUpdateNotificationSettings({
                      ...cfg,
                      incompleteReminderBody: e.target.value,
                    })
                  }
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Default Task Template */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/40 p-4 dark:border-slate-800 dark:bg-slate-900/40">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Varsayılan Görev Bildirim Şablonu
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Kullanılabilir değişkenler: <span className="font-mono-num">{'{gorev}'}</span>,{' '}
              <span className="font-mono-num">{'{saat}'}</span>
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Başlık Şablonu
                </label>
                <input
                  type="text"
                  value={cfg.defaultTaskTitleTemplate}
                  onChange={(e) =>
                    onUpdateNotificationSettings({
                      ...cfg,
                      defaultTaskTitleTemplate: e.target.value,
                    })
                  }
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Açıklama Şablonu
                </label>
                <input
                  type="text"
                  value={cfg.defaultTaskBodyTemplate}
                  onChange={(e) =>
                    onUpdateNotificationSettings({
                      ...cfg,
                      defaultTaskBodyTemplate: e.target.value,
                    })
                  }
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Custom Reminder Modal */}
      {remModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="karbon-glass max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl sm:p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Özel Hatırlatma Oluştur
              </h3>
              <button
                type="button"
                onClick={() => setRemModalOpen(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomReminder} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Bildirim Başlığı
                </label>
                <input
                  type="text"
                  required
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="Örn: Su içme molası"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Bildirim Açıklaması
                </label>
                <textarea
                  rows={2}
                  value={remBody}
                  onChange={(e) => setRemBody(e.target.value)}
                  placeholder="Kısa hatırlatma mesajı..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tarih
                  </label>
                  <input
                    type="date"
                    value={remDate}
                    onChange={(e) => setRemDate(e.target.value)}
                    className="font-mono-num mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Saat
                  </label>
                  <input
                    type="time"
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                    className="font-mono-num mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Tekrar
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'none', label: 'Tek Sefer' },
                      { id: 'daily', label: 'Günlük' },
                      { id: 'weekly', label: 'Haftalık' },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRemRepeat(r.id)}
                      className={`min-h-[42px] rounded-xl border text-xs font-semibold transition ${
                        remRepeat === r.id
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRemModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500"
                >
                  Zamanla
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
