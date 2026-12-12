import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type {
  KarbonNotificationLog,
  KarbonSettings,
  KarbonStoreData,
  KarbonTask,
} from '../types/karbon';
import { getTodayDateStr } from './storage';

const CHANNEL_SOUND = 'karbon_reminders_sound_v2';
const CHANNEL_SILENT = 'karbon_reminders_silent_v2';
const SCHEDULED_IDS_KEY = 'karbon_scheduled_notification_ids';
const FIRED_WEB_KEYS_KEY = 'karbon_fired_web_notifications';

export interface NotificationPermissionStatus {
  platform: 'android' | 'ios' | 'web';
  permission: 'granted' | 'denied' | 'prompt';
  exactAlarm: 'granted' | 'denied' | 'not_applicable';
}

export interface NativeSyncStatus {
  ok: boolean;
  scheduledCount: number;
  pendingCount: number;
  reason?: 'web' | 'disabled' | 'permission_denied' | 'error';
  errorMessage?: string;
  syncedAt: number;
}

let lastSyncStatus: NativeSyncStatus = {
  ok: true,
  scheduledCount: 0,
  pendingCount: 0,
  syncedAt: Date.now(),
};

let syncMutex: Promise<NativeSyncStatus> = Promise.resolve(lastSyncStatus);

export function getLastNativeSyncStatus(): NativeSyncStatus {
  return lastSyncStatus;
}

export function hashToIntId(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return (Math.abs(hash) % 2000000000) + 1000;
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
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now);
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.14);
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
      importance: 4, // IMPORTANCE_HIGH -> heads-up banner + sound
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#2563EB',
    });

    await LocalNotifications.createChannel({
      id: CHANNEL_SILENT,
      name: 'KARBON Hatırlatıcılar (Sessiz)',
      description: 'Sessiz görev ve günlük özet hatırlatmaları',
      importance: 2, // IMPORTANCE_LOW -> silent notification in shade
      visibility: 1,
      vibration: false,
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
          on: { hour: h, minute: m, second: 0 },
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
          on: { weekday, hour: h, minute: m, second: 0 },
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
    } else if (triggerDate.getTime() > now.getTime() - 59000) {
      // Allow tasks created for the current minute to fire in 4 seconds instead of dropping
      const effectiveAt =
        triggerDate.getTime() <= now.getTime()
          ? new Date(now.getTime() + 4000)
          : triggerDate;
      nativePayload.push({
        id,
        title,
        body,
        channelId,
        schedule: {
          at: effectiveAt,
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
          on: { hour: baseDate.getHours(), minute: baseDate.getMinutes(), second: 0 },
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
            second: 0,
          },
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
    } else if (baseDate.getTime() > now.getTime() - 59000) {
      const effectiveAt =
        baseDate.getTime() <= now.getTime()
          ? new Date(now.getTime() + 4000)
          : baseDate;
      nativePayload.push({
        id,
        title: rem.title,
        body: rem.body,
        channelId,
        schedule: {
          at: effectiveAt,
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
          on: { hour: hh, minute: mm, second: 0 },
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
          on: { hour: hh, minute: mm, second: 0 },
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

async function runNativeSyncInternal(data: KarbonStoreData): Promise<NativeSyncStatus> {
  if (!Capacitor.isNativePlatform()) {
    const status: NativeSyncStatus = {
      ok: true,
      scheduledCount: 0,
      pendingCount: 0,
      reason: 'web',
      syncedAt: Date.now(),
    };
    lastSyncStatus = status;
    return status;
  }

  try {
    await ensureAndroidNotificationChannels();

    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const status: NativeSyncStatus = {
        ok: false,
        scheduledCount: 0,
        pendingCount: 0,
        reason: 'permission_denied',
        errorMessage: 'Android bildirim izni henüz verilmedi.',
        syncedAt: Date.now(),
      };
      lastSyncStatus = status;
      return status;
    }

    // Cancel previously scheduled KARBON notifications
    let previousIds: number[] = [];
    try {
      const raw = localStorage.getItem(SCHEDULED_IDS_KEY);
      if (raw) previousIds = JSON.parse(raw);
    } catch {
      previousIds = [];
    }

    const pendingBefore = await LocalNotifications.getPending();
    const pendingIds = pendingBefore.notifications.map((n) => n.id);
    const allToCancel = Array.from(new Set([...previousIds, ...pendingIds]));
    if (allToCancel.length > 0) {
      await LocalNotifications.cancel({
        notifications: allToCancel.map((id) => ({ id })),
      });
    }

    if (!data.settings.notifications.enabled) {
      localStorage.setItem(SCHEDULED_IDS_KEY, JSON.stringify([]));
      const status: NativeSyncStatus = {
        ok: true,
        scheduledCount: 0,
        pendingCount: 0,
        reason: 'disabled',
        syncedAt: Date.now(),
      };
      lastSyncStatus = status;
      return status;
    }

    const { nativePayload } = computeDesiredSchedule(data);
    let scheduledIds: number[] = [];

    if (nativePayload.length > 0) {
      try {
        await LocalNotifications.schedule({ notifications: nativePayload });
        scheduledIds = nativePayload.map((n) => n.id);
      } catch {
        // Fallback: schedule each item individually so one bad entry never blocks all alarms
        for (const item of nativePayload) {
          try {
            await LocalNotifications.schedule({ notifications: [item] });
            scheduledIds.push(item.id);
          } catch {
            // Try without allowWhileIdle if OEM/exact alarm restriction blocked it
            try {
              const relaxedItem: LocalNotificationSchema = {
                ...item,
                schedule: item.schedule
                  ? { ...item.schedule, allowWhileIdle: false }
                  : undefined,
              };
              await LocalNotifications.schedule({ notifications: [relaxedItem] });
              scheduledIds.push(item.id);
            } catch {
              // ignore individual item failure
            }
          }
        }
      }
      localStorage.setItem(SCHEDULED_IDS_KEY, JSON.stringify(scheduledIds));
    } else {
      localStorage.setItem(SCHEDULED_IDS_KEY, JSON.stringify([]));
    }

    const pendingAfter = await LocalNotifications.getPending();
    const status: NativeSyncStatus = {
      ok: true,
      scheduledCount: scheduledIds.length,
      pendingCount: pendingAfter.notifications.length,
      syncedAt: Date.now(),
    };
    lastSyncStatus = status;
    return status;
  } catch (err) {
    const status: NativeSyncStatus = {
      ok: false,
      scheduledCount: 0,
      pendingCount: 0,
      reason: 'error',
      errorMessage: err instanceof Error ? err.message : 'Yerel zamanlama hatası',
      syncedAt: Date.now(),
    };
    lastSyncStatus = status;
    return status;
  }
}

export function syncNativeNotifications(data: KarbonStoreData): Promise<NativeSyncStatus> {
  syncMutex = syncMutex.then(
    () => runNativeSyncInternal(data),
    () => runNativeSyncInternal(data)
  );
  return syncMutex;
}

async function getReadyServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    const ready = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
    return ready;
  } catch {
    return null;
  }
}

async function showWebOsNotification(
  title: string,
  body: string,
  soundEnabled: boolean,
  id: number
): Promise<boolean> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return false;
  }
  try {
    const reg = await getReadyServiceWorkerRegistration();
    if (reg) {
      await reg.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        silent: !soundEnabled,
        tag: `karbon-${id}`,
      });
      return true;
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      silent: !soundEnabled,
    });
    return true;
  } catch {
    return false;
  }
}

export interface DispatchNotificationResult {
  log: KarbonNotificationLog;
  systemDelivered: boolean;
  errorMessage?: string;
}

export async function dispatchImmediateNotification(params: {
  title: string;
  body: string;
  soundEnabled: boolean;
  source: KarbonNotificationLog['source'];
  targetId?: string;
  delaySeconds?: number;
}): Promise<DispatchNotificationResult> {
  const id = Math.floor(Date.now() % 1000000000) + Math.floor(Math.random() * 100);
  const channelId = params.soundEnabled ? CHANNEL_SOUND : CHANNEL_SILENT;
  const delaySec = params.delaySeconds && params.delaySeconds > 0 ? params.delaySeconds : 0;
  let systemDelivered = false;
  let errorMessage: string | undefined;

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAndroidNotificationChannels();
      let perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        perm = await LocalNotifications.requestPermissions();
      }
      if (perm.display !== 'granted') {
        errorMessage = 'Android bildirim izni verilmediği için sistem bildirimi gösterilemedi.';
      } else {
        const schema: LocalNotificationSchema = {
          id,
          title: params.title,
          body: params.body,
          channelId,
          extra: {
            source: params.source,
            targetId: params.targetId,
            title: params.title,
            body: params.body,
          },
        };
        if (delaySec > 0) {
          // Delayed test uses AlarmManager so user can minimize/close app and verify background alarm
          schema.schedule = {
            at: new Date(Date.now() + delaySec * 1000),
            allowWhileIdle: true,
          };
        }
        // When delaySec === 0, omitting `schedule` fires NotificationManager.notify() immediately
        // without risking AlarmManager's past-timestamp drop.
        await LocalNotifications.schedule({ notifications: [schema] });
        systemDelivered = true;
      }
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Bildirim gönderilemedi.';
    }
  } else {
    if (delaySec > 0) {
      systemDelivered =
        typeof Notification !== 'undefined' && Notification.permission === 'granted';
      setTimeout(async () => {
        if (params.soundEnabled) playNotificationChime();
        await showWebOsNotification(params.title, params.body, params.soundEnabled, id);
      }, delaySec * 1000);
      if (!systemDelivered) {
        errorMessage =
          typeof Notification === 'undefined'
            ? 'Bu tarayıcı masaüstü/mobil bildirim API desteklemiyor.'
            : 'Tarayıcı bildirim izni kapalı olduğu için yalnızca uygulama içi uyarı gösterilir.';
      }
    } else {
      if (params.soundEnabled) {
        playNotificationChime();
      }
      systemDelivered = await showWebOsNotification(
        params.title,
        params.body,
        params.soundEnabled,
        id
      );
      if (!systemDelivered && typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
        errorMessage = 'Tarayıcı/PWA bildirim izni verilmedi.';
      }
    }
  }

  return {
    log: {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      notificationId: id,
      title: params.title,
      body: params.body,
      source: params.source,
      targetId: params.targetId,
      triggeredAt: Date.now() + delaySec * 1000,
      read: false,
    },
    systemDelivered,
    errorMessage,
  };
}

// Web/PWA active-session scheduler check with a 15-minute grace window so throttled mobile timers don't miss reminders
export function checkDueWebReminders(
  data: KarbonStoreData,
  settings: KarbonSettings
): Array<{ title: string; body: string; source: KarbonNotificationLog['source']; targetId?: string }> {
  if (Capacitor.isNativePlatform()) return [];
  if (!settings.notifications.enabled) return [];

  const now = new Date();
  const today = getTodayDateStr();
  const graceWindowMs = 15 * 60 * 1000;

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
    const keys = Object.keys(firedMap);
    if (keys.length > 200) {
      for (const oldKey of keys.slice(0, 100)) {
        delete firedMap[oldKey];
      }
    }
    localStorage.setItem(FIRED_WEB_KEYS_KEY, JSON.stringify(firedMap));
  };

  const isDueNow = (targetDate: Date | null): boolean => {
    if (!targetDate) return false;
    const diff = now.getTime() - targetDate.getTime();
    return diff >= 0 && diff <= graceWindowMs;
  };

  // 1. Tasks due within grace window
  for (const task of data.tasks) {
    if (!task.reminderEnabled) continue;
    if (task.frequency === 'once' && task.completed) continue;
    if (task.frequency !== 'once' && task.completedDates.includes(today)) continue;

    if (task.frequency === 'weekly') {
      const originalDate = parseDateTime(task.date, task.time);
      if (originalDate && originalDate.getDay() !== now.getDay()) continue;
    }

    const baseDate = parseDateTime(
      task.frequency === 'once' ? task.date : today,
      task.time
    );
    if (!baseDate) continue;

    const triggerDate = new Date(baseDate.getTime() - (task.reminderMinutesBefore || 0) * 60000);
    const triggerHHMM = `${String(triggerDate.getHours()).padStart(2, '0')}:${String(triggerDate.getMinutes()).padStart(2, '0')}`;
    const fireKey = `task-${task.id}-${today}-${triggerHHMM}`;

    if (!firedMap[fireKey] && isDueNow(triggerDate)) {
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

  // 2. Custom reminders
  for (const rem of data.customReminders) {
    if (!rem.enabled) continue;
    if (rem.repeat === 'none' && rem.date !== today) continue;
    if (rem.repeat === 'weekly') {
      const orig = parseDateTime(rem.date, rem.time);
      if (orig && orig.getDay() !== now.getDay()) continue;
    }

    const triggerDate = parseDateTime(rem.repeat === 'none' ? rem.date : today, rem.time);
    const fireKey = `custom-${rem.id}-${today}-${rem.time}`;
    if (!firedMap[fireKey] && isDueNow(triggerDate)) {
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

  // 3. Daily summary
  if (settings.notifications.dailySummaryEnabled) {
    const triggerDate = parseDateTime(today, settings.notifications.dailySummaryTime);
    const fireKey = `daily-${today}-${settings.notifications.dailySummaryTime}`;
    if (!firedMap[fireKey] && isDueNow(triggerDate)) {
      markFired(fireKey);
      due.push({
        title: formatTemplate(settings.notifications.dailySummaryTitle, { sayi: activeCount }),
        body: formatTemplate(settings.notifications.dailySummaryBody, { sayi: activeCount }),
        source: 'daily',
      });
    }
  }

  // 4. Incomplete tasks reminder
  if (settings.notifications.incompleteReminderEnabled && activeCount > 0) {
    const triggerDate = parseDateTime(today, settings.notifications.incompleteReminderTime);
    const fireKey = `incomplete-${today}-${settings.notifications.incompleteReminderTime}`;
    if (!firedMap[fireKey] && isDueNow(triggerDate)) {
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
