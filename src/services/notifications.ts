import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type {
  KarbonCustomReminder,
  KarbonNotificationLog,
  KarbonSettings,
  KarbonStoreData,
  KarbonTask,
} from '../types/karbon';
import { getTodayDateStr } from './storage';

const CHANNEL_SOUND = 'karbon_reminders_sound';
const CHANNEL_SILENT = 'karbon_reminders_silent';
const SCHEDULED_IDS_KEY = 'karbon_scheduled_notification_ids';
const FIRED_WEB_KEYS_KEY = 'karbon_fired_web_notifications';

export interface NotificationPermissionStatus {
  platform: 'android' | 'ios' | 'web';
  permission: 'granted' | 'denied' | 'prompt';
  exactAlarm: 'granted' | 'denied' | 'not_applicable';
}

export function hashToIntId(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % 2000000000 + 1000;
}

export function formatTemplate(template: string, vars: Record<string, string | number>): string {
  let result = template;
  for (const [key, value] of Object.entries(vars)) {
    result = result.replaceAll(`{${key}}`, String(value));
  }
  return result;
}

export function playNotificationChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now); // D5
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.14); // A5
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.16, now + 0.03);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.38);

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Audio playback blocked or unavailable
  }
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_SOUND,
      name: 'KARBON Hatırlatıcılar (Sesli)',
      description: 'Görev zamanı ve özel hatırlatma bildirimleri',
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#2563EB',
    });

    await LocalNotifications.createChannel({
      id: CHANNEL_SILENT,
      name: 'KARBON Hatırlatıcılar (Sessiz)',
      description: 'Sessiz görev ve günlük özet hatırlatmaları',
      importance: 3,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#2563EB',
    });
  } catch {
    // Channel creation unsupported or failed
  }
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionStatus> {
  if (Capacitor.isNativePlatform()) {
    const platform = Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
    try {
      const perm = await LocalNotifications.checkPermissions();
      let exactAlarm: 'granted' | 'denied' | 'not_applicable' = 'not_applicable';
      if (platform === 'android') {
        try {
          const exact = await LocalNotifications.checkExactNotificationSetting();
          exactAlarm = exact.exact_alarm === 'granted' ? 'granted' : 'denied';
        } catch {
          exactAlarm = 'not_applicable';
        }
      }
      const mapped =
        perm.display === 'granted' ? 'granted' : perm.display === 'denied' ? 'denied' : 'prompt';
      return { platform, permission: mapped, exactAlarm };
    } catch {
      return { platform, permission: 'prompt', exactAlarm: 'not_applicable' };
    }
  }

  if (typeof Notification === 'undefined') {
    return { platform: 'web', permission: 'denied', exactAlarm: 'not_applicable' };
  }
  const webPerm =
    Notification.permission === 'granted'
      ? 'granted'
      : Notification.permission === 'denied'
        ? 'denied'
        : 'prompt';
  return { platform: 'web', permission: webPerm, exactAlarm: 'not_applicable' };
}

export async function requestAppNotificationPermissions(): Promise<NotificationPermissionStatus> {
  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAndroidNotificationChannels();
      await LocalNotifications.requestPermissions();
    } catch {
      // ignore
    }
    return getNotificationPermissionStatus();
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      // ignore
    }
  }
  return getNotificationPermissionStatus();
}

export async function openExactAlarmSettings(): Promise<void> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      await LocalNotifications.changeExactNotificationSetting();
    } catch {
      // ignore
    }
  }
}

function parseDateTime(dateStr: string, timeStr: string): Date | null {
  if (!dateStr || !timeStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if ([y, m, d, hh, mm].some((n) => Number.isNaN(n))) return null;
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

function isTaskDoneForToday(task: KarbonTask, today: string): boolean {
  if (task.frequency === 'once') return task.completed;
  return task.completedDates.includes(today);
}

export interface UpcomingScheduledItem {
  id: number;
  title: string;
  body: string;
  triggerLabel: string;
  source: 'task' | 'daily' | 'incomplete' | 'custom';
  targetId?: string;
}

export function computeDesiredSchedule(data: KarbonStoreData): {
  nativePayload: LocalNotificationSchema[];
  upcomingSummary: UpcomingScheduledItem[];
} {
  const { settings, tasks, customReminders } = data;
  const notifCfg = settings.notifications;
  if (!notifCfg.enabled) {
    return { nativePayload: [], upcomingSummary: [] };
  }

  const today = getTodayDateStr();
  const now = new Date();
  const channelId = notifCfg.soundEnabled ? CHANNEL_SOUND : CHANNEL_SILENT;
  const nativePayload: LocalNotificationSchema[] = [];
  const upcomingSummary: UpcomingScheduledItem[] = [];

  // 1. Task reminders
  for (const task of tasks) {
    if (!task.reminderEnabled) continue;
    if (task.frequency === 'once' && task.completed) continue;

    const title = formatTemplate(
      task.customNotificationTitle?.trim() || notifCfg.defaultTaskTitleTemplate,
      { gorev: task.title, saat: task.time }
    );
    const body = formatTemplate(
      task.customNotificationBody?.trim() || notifCfg.defaultTaskBodyTemplate,
      { gorev: task.title, saat: task.time }
    );

    const id = hashToIntId(`task-${task.id}`);
    const baseDate = parseDateTime(task.date, task.time);
    if (!baseDate) continue;

    const triggerDate = new Date(baseDate.getTime() - (task.reminderMinutesBefore || 0) * 60000);

    if (task.frequency === 'daily') {
      const h = triggerDate.getHours();
      const m = triggerDate.getMinutes();
      nativePayload.push({
        id,
        title,
        body,
        channelId,
        schedule: {
          on: { hour: h, minute: m },
          repeats: true,
          allowWhileIdle: true,
        },
        extra: { source: 'task', targetId: task.id, title, body },
      });
      upcomingSummary.push({
        id,
        title,
        body,
        triggerLabel: `Her gün · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
        source: 'task',
        targetId: task.id,
      });
    } else if (task.frequency === 'weekly') {
      const h = triggerDate.getHours();
      const m = triggerDate.getMinutes();
      const weekday = triggerDate.getDay() + 1; // Capacitor 1=Sun..7=Sat
      nativePayload.push({
        id,
        title,
        body,
        channelId,
        schedule: {
          on: { weekday, hour: h, minute: m },
          repeats: true,
          allowWhileIdle: true,
        },
        extra: { source: 'task', targetId: task.id, title, body },
      });
      const daysTr = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
      upcomingSummary.push({
        id,
        title,
        body,
        triggerLabel: `Her ${daysTr[triggerDate.getDay()]} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
        source: 'task',
        targetId: task.id,
      });
    } else if (triggerDate.getTime() > now.getTime()) {
      nativePayload.push({
        id,
        title,
        body,
        channelId,
        schedule: {
          at: triggerDate,
          allowWhileIdle: true,
        },
        extra: { source: 'task', targetId: task.id, title, body },
      });
      upcomingSummary.push({
        id,
        title,
        body,
        triggerLabel: `${triggerDate.toLocaleDateString('tr-TR')} · ${String(triggerDate.getHours()).padStart(2, '0')}:${String(triggerDate.getMinutes()).padStart(2, '0')}`,
        source: 'task',
        targetId: task.id,
      });
    }
  }

  // 2. Custom user reminders
  for (const rem of customReminders) {
    if (!rem.enabled) continue;
    const baseDate = parseDateTime(rem.date, rem.time);
    if (!baseDate) continue;
    const id = hashToIntId(`custom-${rem.id}`);

    if (rem.repeat === 'daily') {
      nativePayload.push({
        id,
        title: rem.title,
        body: rem.body,
        channelId,
        schedule: {
          on: { hour: baseDate.getHours(), minute: baseDate.getMinutes() },
          repeats: true,
          allowWhileIdle: true,
        },
        extra: { source: 'custom', targetId: rem.id, title: rem.title, body: rem.body },
      });
      upcomingSummary.push({
        id,
        title: rem.title,
        body: rem.body,
        triggerLabel: `Her gün · ${rem.time}`,
        source: 'custom',
        targetId: rem.id,
      });
    } else if (rem.repeat === 'weekly') {
      const daysTr = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
      nativePayload.push({
        id,
        title: rem.title,
        body: rem.body,
        channelId,
        schedule: {
          on: {
            weekday: baseDate.getDay() + 1,
            hour: baseDate.getHours(),
            minute: baseDate.getMinutes(),
          },
          repeats: true,
          allowWhileIdle: true,
        },
        extra: { source: 'custom', targetId: rem.id, title: rem.title, body: rem.body },
      });
      upcomingSummary.push({
        id,
        title: rem.title,
        body: rem.body,
        triggerLabel: `Her ${daysTr[baseDate.getDay()]} · ${rem.time}`,
        source: 'custom',
        targetId: rem.id,
      });
    } else if (baseDate.getTime() > now.getTime()) {
      nativePayload.push({
        id,
        title: rem.title,
        body: rem.body,
        channelId,
        schedule: {
          at: baseDate,
          allowWhileIdle: true,
        },
        extra: { source: 'custom', targetId: rem.id, title: rem.title, body: rem.body },
      });
      upcomingSummary.push({
        id,
        title: rem.title,
        body: rem.body,
        triggerLabel: `${baseDate.toLocaleDateString('tr-TR')} · ${rem.time}`,
        source: 'custom',
        targetId: rem.id,
      });
    }
  }

  // 3. Daily tasks summary reminder
  const activeCount = tasks.filter((t) => !isTaskDoneForToday(t, today)).length;
  if (notifCfg.dailySummaryEnabled) {
    const [hh, mm] = notifCfg.dailySummaryTime.split(':').map(Number);
    if (!Number.isNaN(hh) && !Number.isNaN(mm)) {
      const id = hashToIntId('karbon-daily-summary');
      const title = formatTemplate(notifCfg.dailySummaryTitle, { sayi: activeCount });
      const body = formatTemplate(notifCfg.dailySummaryBody, { sayi: activeCount });
      nativePayload.push({
        id,
        title,
        body,
        channelId,
        schedule: {
          on: { hour: hh, minute: mm },
          repeats: true,
          allowWhileIdle: true,
        },
        extra: { source: 'daily', title, body },
      });
      upcomingSummary.push({
        id,
        title,
        body,
        triggerLabel: `Günlük Özet · Her gün ${notifCfg.dailySummaryTime}`,
        source: 'daily',
      });
    }
  }

  // 4. Incomplete tasks evening reminder
  if (notifCfg.incompleteReminderEnabled && activeCount > 0) {
    const [hh, mm] = notifCfg.incompleteReminderTime.split(':').map(Number);
    if (!Number.isNaN(hh) && !Number.isNaN(mm)) {
      const id = hashToIntId('karbon-incomplete-reminder');
      const title = formatTemplate(notifCfg.incompleteReminderTitle, { sayi: activeCount });
      const body = formatTemplate(notifCfg.incompleteReminderBody, { sayi: activeCount });
      nativePayload.push({
        id,
        title,
        body,
        channelId,
        schedule: {
          on: { hour: hh, minute: mm },
          repeats: true,
          allowWhileIdle: true,
        },
        extra: { source: 'incomplete', title, body },
      });
      upcomingSummary.push({
        id,
        title,
        body,
        triggerLabel: `Tamamlanmamış Görev Kontrolü · Her gün ${notifCfg.incompleteReminderTime}`,
        source: 'incomplete',
      });
    }
  }

  return { nativePayload, upcomingSummary };
}

export async function syncNativeNotifications(data: KarbonStoreData): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await ensureAndroidNotificationChannels();

    // Cancel previously scheduled KARBON notifications
    let previousIds: number[] = [];
    try {
      const raw = localStorage.getItem(SCHEDULED_IDS_KEY);
      if (raw) previousIds = JSON.parse(raw);
    } catch {
      previousIds = [];
    }

    const pending = await LocalNotifications.getPending();
    const pendingIds = pending.notifications.map((n) => n.id);
    const allToCancel = Array.from(new Set([...previousIds, ...pendingIds]));
    if (allToCancel.length > 0) {
      await LocalNotifications.cancel({
        notifications: allToCancel.map((id) => ({ id })),
      });
    }

    const { nativePayload } = computeDesiredSchedule(data);
    if (nativePayload.length > 0) {
      await LocalNotifications.schedule({ notifications: nativePayload });
      localStorage.setItem(
        SCHEDULED_IDS_KEY,
        JSON.stringify(nativePayload.map((n) => n.id))
      );
    } else {
      localStorage.setItem(SCHEDULED_IDS_KEY, JSON.stringify([]));
    }
  } catch {
    // Native scheduling failed silently without crashing UI
  }
}

export async function dispatchImmediateNotification(params: {
  title: string;
  body: string;
  soundEnabled: boolean;
  source: KarbonNotificationLog['source'];
  targetId?: string;
}): Promise<KarbonNotificationLog> {
  const id = Math.floor(Date.now() % 1000000000);
  const channelId = params.soundEnabled ? CHANNEL_SOUND : CHANNEL_SILENT;

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAndroidNotificationChannels();
      await LocalNotifications.schedule({
        notifications: [
          {
            id,
            title: params.title,
            body: params.body,
            channelId,
            schedule: { at: new Date(Date.now() + 250), allowWhileIdle: true },
            extra: {
              source: params.source,
              targetId: params.targetId,
              title: params.title,
              body: params.body,
            },
          },
        ],
      });
    } catch {
      // ignore
    }
  } else {
    if (params.soundEnabled) {
      playNotificationChime();
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.showNotification(params.title, {
              body: params.body,
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              silent: !params.soundEnabled,
              tag: `karbon-${id}`,
            });
          } else {
            new Notification(params.title, {
              body: params.body,
              icon: '/pwa-192x192.png',
              silent: !params.soundEnabled,
            });
          }
        } else {
          new Notification(params.title, {
            body: params.body,
            icon: '/pwa-192x192.png',
            silent: !params.soundEnabled,
          });
        }
      } catch {
        // Fallback when Notification constructor restricted in iframe
      }
    }
  }

  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    notificationId: id,
    title: params.title,
    body: params.body,
    source: params.source,
    targetId: params.targetId,
    triggeredAt: Date.now(),
    read: false,
  };
}

// Web/PWA active-session scheduler check (runs every 20s in browser so web users also receive due reminders)
export function checkDueWebReminders(
  data: KarbonStoreData,
  settings: KarbonSettings
): Array<{ title: string; body: string; source: KarbonNotificationLog['source']; targetId?: string }> {
  if (Capacitor.isNativePlatform()) return [];
  if (!settings.notifications.enabled) return [];

  const now = new Date();
  const today = getTodayDateStr();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  let firedMap: Record<string, boolean> = {};
  try {
    firedMap = JSON.parse(localStorage.getItem(FIRED_WEB_KEYS_KEY) || '{}');
  } catch {
    firedMap = {};
  }

  const due: Array<{
    title: string;
    body: string;
    source: KarbonNotificationLog['source'];
    targetId?: string;
  }> = [];

  const markFired = (key: string) => {
    firedMap[key] = true;
    // Prune old keys if map grows large
    const keys = Object.keys(firedMap);
    if (keys.length > 200) {
      for (const oldKey of keys.slice(0, 100)) {
        delete firedMap[oldKey];
      }
    }
    localStorage.setItem(FIRED_WEB_KEYS_KEY, JSON.stringify(firedMap));
  };

  // Tasks due at current minute
  for (const task of data.tasks) {
    if (!task.reminderEnabled) continue;
    if (task.frequency === 'once' && task.completed) continue;
    if (task.frequency !== 'once' && task.completedDates.includes(today)) continue;

    const baseDate = parseDateTime(
      task.frequency === 'daily' ? today : task.date,
      task.time
    );
    if (!baseDate) continue;

    if (task.frequency === 'weekly') {
      const originalDate = parseDateTime(task.date, task.time);
      if (originalDate && originalDate.getDay() !== now.getDay()) continue;
    }

    const triggerDate = new Date(baseDate.getTime() - (task.reminderMinutesBefore || 0) * 60000);
    const triggerHHMM = `${String(triggerDate.getHours()).padStart(2, '0')}:${String(triggerDate.getMinutes()).padStart(2, '0')}`;

    const fireKey = `task-${task.id}-${today}-${triggerHHMM}`;
    if (triggerHHMM === hhmm && !firedMap[fireKey]) {
      markFired(fireKey);
      due.push({
        title: formatTemplate(
          task.customNotificationTitle?.trim() || settings.notifications.defaultTaskTitleTemplate,
          { gorev: task.title, saat: task.time }
        ),
        body: formatTemplate(
          task.customNotificationBody?.trim() || settings.notifications.defaultTaskBodyTemplate,
          { gorev: task.title, saat: task.time }
        ),
        source: 'task',
        targetId: task.id,
      });
    }
  }

  // Custom reminders
  for (const rem of data.customReminders) {
    if (!rem.enabled) continue;
    if (rem.repeat === 'none' && rem.date !== today) continue;
    if (rem.repeat === 'weekly') {
      const orig = parseDateTime(rem.date, rem.time);
      if (orig && orig.getDay() !== now.getDay()) continue;
    }
    const fireKey = `custom-${rem.id}-${today}-${rem.time}`;
    if (rem.time === hhmm && !firedMap[fireKey]) {
      markFired(fireKey);
      due.push({
        title: rem.title,
        body: rem.body,
        source: 'custom',
        targetId: rem.id,
      });
    }
  }

  const activeCount = data.tasks.filter((t) => !isTaskDoneForToday(t, today)).length;

  // Daily summary
  if (settings.notifications.dailySummaryEnabled) {
    const fireKey = `daily-${today}-${settings.notifications.dailySummaryTime}`;
    if (settings.notifications.dailySummaryTime === hhmm && !firedMap[fireKey]) {
      markFired(fireKey);
      due.push({
        title: formatTemplate(settings.notifications.dailySummaryTitle, { sayi: activeCount }),
        body: formatTemplate(settings.notifications.dailySummaryBody, { sayi: activeCount }),
        source: 'daily',
      });
    }
  }

  // Incomplete tasks reminder
  if (settings.notifications.incompleteReminderEnabled && activeCount > 0) {
    const fireKey = `incomplete-${today}-${settings.notifications.incompleteReminderTime}`;
    if (settings.notifications.incompleteReminderTime === hhmm && !firedMap[fireKey]) {
      markFired(fireKey);
      due.push({
        title: formatTemplate(settings.notifications.incompleteReminderTitle, { sayi: activeCount }),
        body: formatTemplate(settings.notifications.incompleteReminderBody, { sayi: activeCount }),
        source: 'incomplete',
      });
    }
  }

  return due;
}
