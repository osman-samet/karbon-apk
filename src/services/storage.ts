import type { KarbonStoreData } from '../types/karbon';

const DB_NAME = 'karbon_offline_db';
const DB_VERSION = 2;
const STORE_NAME = 'karbon_state';
const STATE_KEY = 'primary_store_v2';
const LS_CACHE_KEY = 'karbon_app_state_v2';

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultSettings(): KarbonStoreData['settings'] {
  return {
    userName: 'Kullanıcı',
    userBio: 'Kişisel Yaşam ve Odak Merkezi',
    userAvatarDataUrl: undefined,
    accentColor: 'blue',
    theme: 'dark',
    currency: 'TRY',
    notifications: {
      enabled: true,
      soundEnabled: true,
      dailySummaryEnabled: true,
      dailySummaryTime: '09:00',
      dailySummaryTitle: 'KARBON · Günlük Planın Hazır',
      dailySummaryBody: 'Bugün tamamlanmayı bekleyen {sayi} aktif görevin var.',
      incompleteReminderEnabled: true,
      incompleteReminderTime: '20:30',
      incompleteReminderTitle: 'KARBON · Tamamlanmamış Görevler',
      incompleteReminderBody: 'Günü kapatmadan önce kalan {sayi} görevini kontrol et.',
      defaultTaskTitleTemplate: 'Görev Zamanı: {gorev}',
      defaultTaskBodyTemplate: 'Saat {saat} için planlanan görevin zamanı geldi.',
    },
  };
}

export function createEmptyData(): KarbonStoreData {
  return {
    version: 3,
    initialized: true,
    tasks: [],
    notes: [],
    transactions: [],
    savingsGoals: [],
    customReminders: [],
    notificationLogs: [],
    aiMessages: [],
    settings: getDefaultSettings(),
  };
}

function openDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function normalizeStoreData(raw: Partial<KarbonStoreData> | null | undefined): KarbonStoreData {
  const defaults = getDefaultSettings();
  if (!raw || typeof raw !== 'object') {
    return createEmptyData();
  }
  return {
    version: 3,
    initialized: true,
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    notes: Array.isArray(raw.notes) ? raw.notes : [],
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
    savingsGoals: Array.isArray(raw.savingsGoals) ? raw.savingsGoals : [],
    customReminders: Array.isArray(raw.customReminders) ? raw.customReminders : [],
    notificationLogs: Array.isArray(raw.notificationLogs) ? raw.notificationLogs : [],
    aiMessages: Array.isArray(raw.aiMessages) ? raw.aiMessages : [],
    settings: {
      ...defaults,
      ...(raw.settings || {}),
      notifications: {
        ...defaults.notifications,
        ...(raw.settings?.notifications || {}),
      },
    },
  };
}

export function loadFromLocalCacheSync(): KarbonStoreData {
  try {
    const cached = localStorage.getItem(LS_CACHE_KEY);
    if (cached) {
      return normalizeStoreData(JSON.parse(cached));
    }
  } catch {
    // ignore corrupted cache
  }
  const empty = createEmptyData();
  try {
    localStorage.setItem(LS_CACHE_KEY, JSON.stringify(empty));
  } catch {
    // ignore storage quota errors
  }
  return empty;
}

export async function loadStoreData(): Promise<KarbonStoreData> {
  const db = await openDB();
  if (db) {
    try {
      const result = await new Promise<KarbonStoreData | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => {
          if (req.result) {
            resolve(normalizeStoreData(req.result));
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      });
      db.close();
      if (result) {
        try {
          localStorage.setItem(LS_CACHE_KEY, JSON.stringify(result));
        } catch {
          // ignore
        }
        return result;
      }
    } catch {
      db.close();
    }
  }

  const syncData = loadFromLocalCacheSync();
  await saveStoreData(syncData);
  return syncData;
}

export async function saveStoreData(data: KarbonStoreData): Promise<void> {
  try {
    localStorage.setItem(LS_CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota error
  }

  const db = await openDB();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(data, STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  }
}

export function exportBackupJson(data: KarbonStoreData): string {
  return JSON.stringify(
    {
      app: 'KARBON',
      exportedAt: new Date().toISOString(),
      payload: data,
    },
    null,
    2
  );
}

export function parseBackupJson(jsonText: string): KarbonStoreData {
  const parsed = JSON.parse(jsonText);
  const candidate = parsed?.payload && typeof parsed.payload === 'object' ? parsed.payload : parsed;
  if (!candidate || (!Array.isArray(candidate.tasks) && !Array.isArray(candidate.notes) && !Array.isArray(candidate.transactions))) {
    throw new Error('Geçersiz KARBON yedek dosyası.');
  }
  return normalizeStoreData(candidate);
}
