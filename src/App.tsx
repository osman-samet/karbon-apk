import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  Home,
  ListTodo,
  Moon,
  NotebookPen,
  Settings,
  Sparkles,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppTab,
  KarbonAiMessage,
  KarbonAiProposedActions,
  KarbonCustomReminder,
  KarbonNote,
  KarbonNotificationLog,
  KarbonNotificationSettings,
  KarbonSavingsGoal,
  KarbonSettings,
  KarbonStoreData,
  KarbonTask,
  KarbonTransaction,
} from './types/karbon';
import {
  createEmptyData,
  getTodayDateStr,
  loadFromLocalCacheSync,
  loadStoreData,
  saveStoreData,
} from './services/storage';
import {
  checkDueWebReminders,
  dispatchImmediateNotification,
  getNotificationPermissionStatus,
  requestAppNotificationPermissions,
  syncNativeNotifications,
  type NotificationPermissionStatus,
} from './services/notifications';
import { generateId } from './utils/formatters';
import { SplashScreen } from './components/SplashScreen';
import { HomeView } from './components/HomeView';
import { TasksView } from './components/TasksView';
import { AssistantView } from './components/AssistantView';
import { NotesView } from './components/NotesView';
import { FinanceView } from './components/FinanceView';
import { StatsView } from './components/StatsView';
import { NotificationsView } from './components/NotificationsView';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const [data, setData] = useState<KarbonStoreData>(() => loadFromLocalCacheSync());
  const [hydrated, setHydrated] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermissionStatus>({
    platform: Capacitor.isNativePlatform()
      ? Capacitor.getPlatform() === 'ios'
        ? 'ios'
        : 'android'
      : 'web',
    permission: 'prompt',
    exactAlarm: 'not_applicable',
  });
  const [inAppToast, setInAppToast] = useState<{ title: string; body: string } | null>(null);

  // Quick-add signals for modals
  const [createTaskSignal, setCreateTaskSignal] = useState(0);
  const [createNoteSignal, setCreateNoteSignal] = useState(0);
  const [createTxSignal, setCreateTxSignal] = useState(0);

  const dataRef = useRef(data);
  dataRef.current = data;

  // Hydrate from IndexedDB on mount
  useEffect(() => {
    let mounted = true;
    loadStoreData().then((loaded) => {
      if (!mounted) return;
      setData(loaded);
      setHydrated(true);
      syncNativeNotifications(loaded);
    });
    getNotificationPermissionStatus().then((status) => {
      if (mounted) setPermissionStatus(status);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Sync theme and accent color with <html>
  useEffect(() => {
    const isDark = data.settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.setAttribute('data-accent', data.settings.accentColor || 'blue');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#03060f' : '#f2f5fb');
    }
  }, [data.settings.theme, data.settings.accentColor]);

  // Persist to IndexedDB + localStorage & reschedule native alarms whenever data updates
  useEffect(() => {
    if (!hydrated) return;
    saveStoreData(data);
    syncNativeNotifications(data);
  }, [data, hydrated]);

  const triggerToast = useCallback((title: string, body: string) => {
    setInAppToast({ title, body });
  }, []);

  useEffect(() => {
    if (!inAppToast) return;
    const t = setTimeout(() => setInAppToast(null), 5000);
    return () => clearTimeout(t);
  }, [inAppToast]);

  const appendNotificationLog = useCallback((log: KarbonNotificationLog) => {
    setData((prev) => ({
      ...prev,
      notificationLogs: [log, ...prev.notificationLogs].slice(0, 60),
    }));
  }, []);

  // Native Capacitor listeners
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const receivedSub = LocalNotifications.addListener('localNotificationReceived', (notif) => {
      const log: KarbonNotificationLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        notificationId: notif.id,
        title: notif.title || 'KARBON',
        body: notif.body || '',
        source: (notif.extra?.source as KarbonNotificationLog['source']) || 'task',
        targetId: notif.extra?.targetId,
        triggeredAt: Date.now(),
        read: false,
      };
      appendNotificationLog(log);
      triggerToast(log.title, log.body);
    });

    const actionSub = LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      const notif = event.notification;
      const source = notif.extra?.source as KarbonNotificationLog['source'] | undefined;
      const log: KarbonNotificationLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        notificationId: notif.id,
        title: notif.title || 'KARBON',
        body: notif.body || '',
        source: source || 'task',
        targetId: notif.extra?.targetId,
        triggeredAt: Date.now(),
        read: true,
      };
      appendNotificationLog(log);
      if (source === 'task' || source === 'daily' || source === 'incomplete') {
        setActiveTab('tasks');
      } else {
        setActiveTab('notifications');
      }
    });

    const appSub = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        getNotificationPermissionStatus().then(setPermissionStatus);
        syncNativeNotifications(dataRef.current);
      }
    });

    return () => {
      receivedSub.then((h) => h.remove());
      actionSub.then((h) => h.remove());
      appSub.then((h) => h.remove());
    };
  }, [appendNotificationLog, triggerToast]);

  // Web/PWA due-reminder polling loop
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    const runCheck = async () => {
      const current = dataRef.current;
      const dueItems = checkDueWebReminders(current, current.settings);
      for (const item of dueItems) {
        const log = await dispatchImmediateNotification({
          title: item.title,
          body: item.body,
          soundEnabled: current.settings.notifications.soundEnabled,
          source: item.source,
          targetId: item.targetId,
        });
        appendNotificationLog(log);
        triggerToast(log.title, log.body);
      }
    };
    const interval = setInterval(runCheck, 15000);
    runCheck();
    return () => clearInterval(interval);
  }, [appendNotificationLog, triggerToast]);

  // CRUD Handlers
  const handleSaveTask = (task: KarbonTask) => {
    setData((prev) => {
      const exists = prev.tasks.some((t) => t.id === task.id);
      return {
        ...prev,
        tasks: exists ? prev.tasks.map((t) => (t.id === task.id ? task : t)) : [task, ...prev.tasks],
      };
    });
  };

  const handleDeleteTask = (taskId: string) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const handleToggleTask = (taskId: string) => {
    const today = getTodayDateStr();
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        if (t.frequency === 'once') {
          return { ...t, completed: !t.completed, updatedAt: Date.now() };
        }
        const already = t.completedDates.includes(today);
        const nextDates = already
          ? t.completedDates.filter((d) => d !== today)
          : [...t.completedDates, today];
        return { ...t, completedDates: nextDates, updatedAt: Date.now() };
      }),
    }));
  };

  const handleSaveNote = (note: KarbonNote) => {
    setData((prev) => {
      const exists = prev.notes.some((n) => n.id === note.id);
      return {
        ...prev,
        notes: exists ? prev.notes.map((n) => (n.id === note.id ? note : n)) : [note, ...prev.notes],
      };
    });
  };

  const handleDeleteNote = (noteId: string) => {
    setData((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== noteId),
    }));
  };

  const handleSaveTransaction = (tx: KarbonTransaction) => {
    setData((prev) => {
      const exists = prev.transactions.some((item) => item.id === tx.id);
      return {
        ...prev,
        transactions: exists
          ? prev.transactions.map((item) => (item.id === tx.id ? tx : item))
          : [tx, ...prev.transactions],
      };
    });
  };

  const handleDeleteTransaction = (id: string) => {
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((item) => item.id !== id),
    }));
  };

  const handleSaveGoal = (goal: KarbonSavingsGoal) => {
    setData((prev) => {
      const exists = prev.savingsGoals.some((g) => g.id === goal.id);
      return {
        ...prev,
        savingsGoals: exists
          ? prev.savingsGoals.map((g) => (g.id === goal.id ? goal : g))
          : [goal, ...prev.savingsGoals],
      };
    });
  };

  const handleDeleteGoal = (id: string) => {
    setData((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.filter((g) => g.id !== id),
    }));
  };

  const handleSaveCustomReminder = (rem: KarbonCustomReminder) => {
    setData((prev) => {
      const exists = prev.customReminders.some((r) => r.id === rem.id);
      return {
        ...prev,
        customReminders: exists
          ? prev.customReminders.map((r) => (r.id === rem.id ? rem : r))
          : [rem, ...prev.customReminders],
      };
    });
  };

  const handleDeleteCustomReminder = (id: string) => {
    setData((prev) => ({
      ...prev,
      customReminders: prev.customReminders.filter((r) => r.id !== id),
    }));
  };

  const handleAddAiMessage = (msg: KarbonAiMessage) => {
    setData((prev) => ({
      ...prev,
      aiMessages: [...prev.aiMessages, msg].slice(-40),
    }));
  };

  const handleApplyAiActions = (messageId: string, actions: KarbonAiProposedActions) => {
    const now = Date.now();
    const today = getTodayDateStr();

    const newTasks: KarbonTask[] = (actions.tasks || []).map((t) => ({
      id: generateId('task'),
      title: t.title,
      description: t.description || undefined,
      date: t.date || today,
      time: t.time || '09:00',
      frequency:
        t.frequency === 'daily' || t.frequency === 'weekly' ? t.frequency : 'once',
      completed: false,
      completedDates: [],
      reminderEnabled: true,
      reminderMinutesBefore: 0,
      createdAt: now,
      updatedAt: now,
    }));

    const newNotes: KarbonNote[] = (actions.notes || []).map((n) => ({
      id: generateId('note'),
      title: n.title,
      content: n.content,
      category: n.category || 'Kişisel',
      pinned: false,
      createdAt: now,
      updatedAt: now,
    }));

    const newTransactions: KarbonTransaction[] = (actions.transactions || []).map((tx) => ({
      id: generateId('tx'),
      type: tx.type === 'income' ? 'income' : 'expense',
      amount: Math.max(0.01, Number(tx.amount) || 0),
      title: tx.title,
      category: tx.category || 'Diğer',
      date: tx.date || today,
      createdAt: now,
    }));

    setData((prev) => ({
      ...prev,
      tasks: [...newTasks, ...prev.tasks],
      notes: [...newNotes, ...prev.notes],
      transactions: [...newTransactions, ...prev.transactions],
      aiMessages: prev.aiMessages.map((m) =>
        m.id === messageId ? { ...m, actionsApplied: true } : m
      ),
    }));

    triggerToast(
      'KARBON Asistan',
      `${newTasks.length} görev, ${newNotes.length} not ve ${newTransactions.length} finans kaydı eklendi.`
    );
  };

  const handleUpdateNotificationSettings = (next: KarbonNotificationSettings) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        notifications: next,
      },
    }));
  };

  const handleUpdateSettings = (next: KarbonSettings) => {
    setData((prev) => ({
      ...prev,
      settings: next,
    }));
  };

  const handleRequestPermissions = async () => {
    const status = await requestAppNotificationPermissions();
    setPermissionStatus(status);
  };

  const handleSendTestNotification = async () => {
    if (permissionStatus.permission !== 'granted') {
      const nextPerm = await requestAppNotificationPermissions();
      setPermissionStatus(nextPerm);
    }
    const log = await dispatchImmediateNotification({
      title: 'KARBON · Test Bildirimi',
      body: data.settings.notifications.soundEnabled
        ? 'Yerel bildirim sistemi ve ses aktif durumda.'
        : 'Yerel bildirim sistemi sessiz modda çalışıyor.',
      soundEnabled: data.settings.notifications.soundEnabled,
      source: 'test',
    });
    appendNotificationLog(log);
    triggerToast(log.title, log.body);
  };

  const handleQuickAdd = (target: 'task' | 'note' | 'transaction') => {
    if (target === 'task') {
      setActiveTab('tasks');
      setCreateTaskSignal((n) => n + 1);
    } else if (target === 'note') {
      setActiveTab('notes');
      setCreateNoteSignal((n) => n + 1);
    } else if (target === 'transaction') {
      setActiveTab('finance');
      setCreateTxSignal((n) => n + 1);
    }
  };

  const unreadNotifs = data.notificationLogs.filter((l) => !l.read).length;

  const primaryTabs: Array<{
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: 'Ana Ekran', icon: Home },
    { id: 'tasks', label: 'Görevler', icon: ListTodo },
    { id: 'assistant', label: 'Asistan', icon: Sparkles },
    { id: 'notes', label: 'Notlar', icon: NotebookPen },
    { id: 'finance', label: 'Finans', icon: Wallet },
  ];

  const desktopExtraLinks: Array<{ id: AppTab; label: string }> = [
    { id: 'stats', label: 'İstatistik' },
    { id: 'notifications', label: unreadNotifs > 0 ? `Bildirim (${unreadNotifs})` : 'Bildirimler' },
  ];

  return (
    <div className="karbon-canvas min-h-screen text-slate-900 dark:text-slate-100">
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#060a14]/80 pt-safe">
        <div className="mx-auto flex h-[52px] max-w-7xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6 lg:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-lg font-extrabold tracking-[0.16em] text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            KARBON
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            {primaryTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === t.id
                    ? 'font-semibold text-blue-600 dark:text-sky-400'
                    : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
            {desktopExtraLinks.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'font-semibold text-blue-600 dark:text-sky-400'
                    : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label="Bildirim Merkezi"
              className={`relative flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl transition lg:hidden ${
                activeTab === 'notifications'
                  ? 'bg-blue-600/15 text-blue-600 dark:text-sky-400'
                  : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Bell className="h-5 w-5" />
              {unreadNotifs > 0 && (
                <span className="font-mono-num absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
                  {unreadNotifs}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('stats')}
              aria-label="İstatistikler"
              className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl transition lg:hidden ${
                activeTab === 'stats'
                  ? 'bg-blue-600/15 text-blue-600 dark:text-sky-400'
                  : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <BarChart3 className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({
                  ...data.settings,
                  theme: data.settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label="Tema değiştir"
              className="hidden sm:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {data.settings.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500'
              }`}
            >
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">Ayarlar</span>
            </button>
          </div>
        </div>
      </header>

      {/* In-App Notification Toast */}
      <AnimatePresence>
        {inAppToast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.18 }}
            className="fixed left-4 right-4 top-16 z-50 mx-auto max-w-md sm:top-20"
          >
            <div className="karbon-glass karbon-neon-ring flex items-start justify-between gap-3 rounded-2xl p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                  <Bell className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {inAppToast.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {inAppToast.body}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInAppToast(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Container */}
      <main className="mx-auto max-w-7xl px-4 pb-24 pt-5 sm:px-6 lg:pb-12 lg:pt-7">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'home' && (
              <HomeView
                data={data}
                permissionStatus={permissionStatus}
                onRequestPermissions={handleRequestPermissions}
                onNavigate={setActiveTab}
                onQuickAdd={handleQuickAdd}
                onToggleTaskToday={handleToggleTask}
              />
            )}

            {activeTab === 'tasks' && (
              <TasksView
                tasks={data.tasks}
                openCreateSignal={createTaskSignal}
                onSaveTask={handleSaveTask}
                onDeleteTask={handleDeleteTask}
                onToggleTask={handleToggleTask}
              />
            )}

            {activeTab === 'assistant' && (
              <AssistantView
                data={data}
                onAddMessage={handleAddAiMessage}
                onApplyActions={handleApplyAiActions}
                onClearHistory={() =>
                  setData((prev) => ({ ...prev, aiMessages: [] }))
                }
              />
            )}

            {activeTab === 'notes' && (
              <NotesView
                notes={data.notes}
                openCreateSignal={createNoteSignal}
                onSaveNote={handleSaveNote}
                onDeleteNote={handleDeleteNote}
              />
            )}

            {activeTab === 'finance' && (
              <FinanceView
                transactions={data.transactions}
                savingsGoals={data.savingsGoals}
                currency={data.settings.currency}
                openCreateSignal={createTxSignal}
                onSaveTransaction={handleSaveTransaction}
                onDeleteTransaction={handleDeleteTransaction}
                onSaveGoal={handleSaveGoal}
                onDeleteGoal={handleDeleteGoal}
              />
            )}

            {activeTab === 'stats' && <StatsView data={data} />}

            {activeTab === 'notifications' && (
              <NotificationsView
                data={data}
                permissionStatus={permissionStatus}
                onRequestPermissions={handleRequestPermissions}
                onUpdateNotificationSettings={handleUpdateNotificationSettings}
                onSaveCustomReminder={handleSaveCustomReminder}
                onDeleteCustomReminder={handleDeleteCustomReminder}
                onSendTestNotification={handleSendTestNotification}
                onMarkAllRead={() =>
                  setData((prev) => ({
                    ...prev,
                    notificationLogs: prev.notificationLogs.map((l) => ({
                      ...l,
                      read: true,
                    })),
                  }))
                }
                onClearLogs={() =>
                  setData((prev) => ({ ...prev, notificationLogs: [] }))
                }
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                data={data}
                onUpdateSettings={handleUpdateSettings}
                onRestoreBackup={(restored) => setData(restored)}
                onResetAllData={() => setData(createEmptyData())}
                onNavigate={setActiveTab}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation */}
      <nav
        aria-label="Alt Menü"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/80 bg-white/90 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#060a14]/90 lg:hidden pb-safe"
      >
        <div className="grid h-16 grid-cols-5 items-center">
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-blue-600 dark:text-sky-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="h-[21px] w-[21px]" />
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
