export type AppTab =
  | 'home'
  | 'tasks'
  | 'assistant'
  | 'notes'
  | 'finance'
  | 'notifications'
  | 'stats'
  | 'settings';

export type TaskFrequency = 'once' | 'daily' | 'weekly';

export interface KarbonTask {
  id: string;
  title: string;
  description?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  frequency: TaskFrequency;
  completed: boolean;
  completedDates: string[];
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  customNotificationTitle?: string;
  customNotificationBody?: string;
  createdAt: number;
  updatedAt: number;
}

export interface KarbonNote {
  id: string;
  title: string;
  content: string;
  category: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type TransactionType = 'income' | 'expense';

export interface KarbonTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  title: string;
  category: string;
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: number;
}

export interface KarbonSavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string;
  createdAt: number;
  updatedAt: number;
}

export type ReminderRepeat = 'none' | 'daily' | 'weekly';

export interface KarbonCustomReminder {
  id: string;
  title: string;
  body: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  repeat: ReminderRepeat;
  enabled: boolean;
  createdAt: number;
}

export interface KarbonNotificationLog {
  id: string;
  notificationId: number;
  title: string;
  body: string;
  source: 'task' | 'daily' | 'incomplete' | 'custom' | 'test';
  targetId?: string;
  triggeredAt: number;
  read: boolean;
}

export interface KarbonNotificationSettings {
  enabled: boolean;
  soundEnabled: boolean;
  dailySummaryEnabled: boolean;
  dailySummaryTime: string;
  dailySummaryTitle: string;
  dailySummaryBody: string;
  incompleteReminderEnabled: boolean;
  incompleteReminderTime: string;
  incompleteReminderTitle: string;
  incompleteReminderBody: string;
  defaultTaskTitleTemplate: string;
  defaultTaskBodyTemplate: string;
}

export type KarbonAccent = 'blue' | 'cyan' | 'indigo' | 'emerald';

export interface KarbonSettings {
  userName: string;
  userBio: string;
  userAvatarDataUrl?: string;
  accentColor: KarbonAccent;
  theme: 'dark' | 'light';
  currency: 'TRY' | 'USD' | 'EUR';
  notifications: KarbonNotificationSettings;
}

export interface KarbonAiProposedTask {
  title: string;
  date: string;
  time: string;
  frequency: TaskFrequency;
  description?: string;
}

export interface KarbonAiProposedNote {
  title: string;
  content: string;
  category: string;
}

export interface KarbonAiProposedTransaction {
  type: TransactionType;
  amount: number;
  title: string;
  category: string;
  date: string;
}

export interface KarbonAiProposedActions {
  tasks: KarbonAiProposedTask[];
  notes: KarbonAiProposedNote[];
  transactions: KarbonAiProposedTransaction[];
}

export interface KarbonAiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  engine?: 'gemini' | 'local';
  proposedActions?: KarbonAiProposedActions;
  actionsApplied?: boolean;
}

export interface KarbonStoreData {
  version: number;
  initialized: boolean;
  tasks: KarbonTask[];
  notes: KarbonNote[];
  transactions: KarbonTransaction[];
  savingsGoals: KarbonSavingsGoal[];
  customReminders: KarbonCustomReminder[];
  notificationLogs: KarbonNotificationLog[];
  aiMessages: KarbonAiMessage[];
  settings: KarbonSettings;
}
