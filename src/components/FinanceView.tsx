import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Minus,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  KarbonSavingsGoal,
  KarbonSettings,
  KarbonTransaction,
  TransactionType,
} from '../types/karbon';
import { getTodayDateStr } from '../services/storage';
import { formatCurrency, formatShortDate, generateId } from '../utils/formatters';

interface FinanceViewProps {
  transactions: KarbonTransaction[];
  savingsGoals: KarbonSavingsGoal[];
  currency: KarbonSettings['currency'];
  openCreateSignal?: number;
  onSaveTransaction: (tx: KarbonTransaction) => void;
  onDeleteTransaction: (id: string) => void;
  onSaveGoal: (goal: KarbonSavingsGoal) => void;
  onDeleteGoal: (id: string) => void;
}

const INCOME_CATEGORIES = ['Maaş', 'Serbest Çalışma', 'Yatırım', 'Prim', 'Satış', 'Diğer'];
const EXPENSE_CATEGORIES = ['Market', 'Fatura', 'Ulaşım', 'Eğlence', 'Kira', 'Sağlık', 'Giyim', 'Diğer'];

export const FinanceView: React.FC<FinanceViewProps> = ({
  transactions,
  savingsGoals,
  currency,
  openCreateSignal,
  onSaveTransaction,
  onDeleteTransaction,
  onSaveGoal,
  onDeleteGoal,
}) => {
  const today = getTodayDateStr();
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<KarbonTransaction | null>(null);

  // Transaction form
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Market');
  const [txCustomCategory, setTxCustomCategory] = useState('');
  const [txDate, setTxDate] = useState(today);

  // Goal modal
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<KarbonSavingsGoal | null>(null);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalDate, setGoalDate] = useState('');

  // Custom per-goal input map so user can type any amount
  const [goalInputs, setGoalInputs] = useState<Record<string, string>>({});

  const openNewTx = (presetType: TransactionType = 'expense') => {
    setEditingTx(null);
    setTxType(presetType);
    setTxTitle('');
    setTxAmount('');
    setTxCategory(presetType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
    setTxCustomCategory('');
    setTxDate(getTodayDateStr());
    setTxModalOpen(true);
  };

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0) {
      openNewTx('expense');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateSignal]);

  const openEditTx = (tx: KarbonTransaction) => {
    setEditingTx(tx);
    setTxType(tx.type);
    setTxTitle(tx.title);
    setTxAmount(String(tx.amount));
    const list = tx.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (list.includes(tx.category)) {
      setTxCategory(tx.category);
      setTxCustomCategory('');
    } else {
      setTxCategory('__custom');
      setTxCustomCategory(tx.category);
    }
    setTxDate(tx.date);
    setTxModalOpen(true);
  };

  const handleTxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(txAmount.replace(',', '.'));
    if (!txTitle.trim() || Number.isNaN(amount) || amount <= 0) return;
    const resolvedCategory =
      txCategory === '__custom' ? txCustomCategory.trim() || 'Diğer' : txCategory;

    onSaveTransaction({
      id: editingTx ? editingTx.id : generateId('tx'),
      type: txType,
      title: txTitle.trim(),
      amount,
      category: resolvedCategory,
      date: txDate || today,
      createdAt: editingTx ? editingTx.createdAt : Date.now(),
    });
    setTxModalOpen(false);
  };

  const openNewGoal = () => {
    setEditingGoal(null);
    setGoalTitle('');
    setGoalTarget('');
    setGoalCurrent('0');
    setGoalDate('');
    setGoalModalOpen(true);
  };

  const openEditGoal = (g: KarbonSavingsGoal) => {
    setEditingGoal(g);
    setGoalTitle(g.title);
    setGoalTarget(String(g.targetAmount));
    setGoalCurrent(String(g.currentAmount));
    setGoalDate(g.targetDate || '');
    setGoalModalOpen(true);
  };

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(goalTarget.replace(',', '.'));
    const current = Number(goalCurrent.replace(',', '.')) || 0;
    if (!goalTitle.trim() || Number.isNaN(target) || target <= 0) return;
    const now = Date.now();
    onSaveGoal({
      id: editingGoal ? editingGoal.id : generateId('goal'),
      title: goalTitle.trim(),
      targetAmount: target,
      currentAmount: Math.max(0, current),
      targetDate: goalDate || undefined,
      createdAt: editingGoal ? editingGoal.createdAt : now,
      updatedAt: now,
    });
    setGoalModalOpen(false);
  };

  const handleCustomGoalAdjust = (goal: KarbonSavingsGoal, sign: 1 | -1) => {
    const raw = (goalInputs[goal.id] || '').replace(',', '.').trim();
    const amount = Number(raw);
    if (!raw || Number.isNaN(amount) || amount <= 0) return;
    onSaveGoal({
      ...goal,
      currentAmount: Math.max(0, goal.currentAmount + sign * amount),
      updatedAt: Date.now(),
    });
    setGoalInputs((prev) => ({ ...prev, [goal.id]: '' }));
  };

  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const balance = totalIncome - totalExpense;

  const monthlyStats = useMemo(() => {
    const months: Array<{ key: string; label: string; income: number; expense: number }> = [];
    const base = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat('tr-TR', { month: 'short' }).format(d);
      months.push({ key, label, income: 0, expense: 0 });
    }

    for (const tx of transactions) {
      const mKey = tx.date.slice(0, 7);
      const target = months.find((m) => m.key === mKey);
      if (target) {
        if (tx.type === 'income') target.income += tx.amount;
        else target.expense += tx.amount;
      }
    }
    return months;
  }, [transactions]);

  const maxMonthlyValue = Math.max(
    1,
    ...monthlyStats.flatMap((m) => [m.income, m.expense])
  );

  const expenseByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of transactions) {
      if (tx.type === 'expense') {
        map[tx.category] = (map[tx.category] || 0) + tx.amount;
      }
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [transactions]);

  const filteredTx = transactions
    .filter((t) => (typeFilter === 'all' ? true : t.type === typeFilter))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Finans & Birikim
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gelir, gider, aylık analiz ve esnek birikim hedeflerin
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openNewTx('income')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Gelir Ekle
          </button>
          <button
            type="button"
            onClick={() => openNewTx('expense')}
            className="karbon-btn-primary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110 active:scale-[0.98] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Gider Ekle
          </button>
        </div>
      </div>

      {/* Balance Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="karbon-glass-hero rounded-3xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Güncel Bakiye</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-sky-400">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`font-mono-num mt-3 text-2xl font-bold ${
              balance >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-500'
            }`}
          >
            {formatCurrency(balance, currency)}
          </p>
        </div>

        <div className="karbon-glass rounded-3xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Toplam Gelir</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft className="h-4 w-4" />
            </div>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(totalIncome, currency)}
          </p>
        </div>

        <div className="karbon-glass rounded-3xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Toplam Gider</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {formatCurrency(totalExpense, currency)}
          </p>
        </div>
      </div>

      {/* Charts + Savings Goals */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Monthly Statistics Chart */}
        <section className="karbon-glass rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Aylık İstatistikler
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Son 6 ay gelir ve gider karşılaştırması
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Gelir
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
                Gider
              </span>
            </div>
          </div>

          <div className="mt-6 flex h-44 items-end justify-between gap-2">
            {monthlyStats.map((m) => {
              const incH = Math.round((m.income / maxMonthlyValue) * 100);
              const expH = Math.round((m.expense / maxMonthlyValue) * 100);
              return (
                <div key={m.key} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-36 w-full items-end justify-center gap-1.5">
                    <div
                      title={`Gelir: ${formatCurrency(m.income, currency)}`}
                      style={{ height: `${Math.max(incH, m.income > 0 ? 8 : 3)}%` }}
                      className="w-3 rounded-t-md bg-emerald-500/85 transition-all sm:w-4"
                    />
                    <div
                      title={`Gider: ${formatCurrency(m.expense, currency)}`}
                      style={{ height: `${Math.max(expH, m.expense > 0 ? 8 : 3)}%` }}
                      className="w-3 rounded-t-md bg-blue-500/90 transition-all sm:w-4"
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {m.label}
                  </span>
                </div>
              );
            })}
          </div>

          {expenseByCategory.length > 0 && (
            <div className="mt-6 space-y-2.5 border-t border-slate-200/70 pt-4 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Kategori Bazlı Harcamalar
              </p>
              {expenseByCategory.slice(0, 5).map(([cat, amt]) => {
                const pct = totalExpense > 0 ? Math.round((amt / totalExpense) * 100) : 0;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-300">{cat}</span>
                      <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(amt, currency)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Savings Goals with Free Custom Amount Input */}
        <section className="karbon-glass flex flex-col justify-between rounded-3xl p-5">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Birikim Hedefleri
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  İstediğin tutarı yazarak ekle veya çıkar
                </p>
              </div>
              <button
                type="button"
                onClick={openNewGoal}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 text-xs font-semibold text-blue-600 hover:bg-blue-500/20 dark:text-sky-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Hedef Ekle
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              {savingsGoals.length === 0 ? (
                <div className="py-10 text-center">
                  <PiggyBank className="mx-auto h-9 w-9 text-slate-400" />
                  <p className="mt-2.5 text-sm text-slate-500 dark:text-slate-400">
                    Henüz birikim hedefi eklemedin.
                  </p>
                  <button
                    type="button"
                    onClick={openNewGoal}
                    className="mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Plus className="h-4 w-4" />
                    İlk Hedefini Oluştur
                  </button>
                </div>
              ) : (
                savingsGoals.map((goal) => {
                  const pct = Math.min(
                    100,
                    Math.round((goal.currentAmount / Math.max(1, goal.targetAmount)) * 100)
                  );
                  const customVal = goalInputs[goal.id] || '';
                  return (
                    <div
                      key={goal.id}
                      className="rounded-2xl border border-slate-200/80 bg-white/50 p-4 dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {goal.title}
                          </p>
                          <p className="font-mono-num mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {formatCurrency(goal.currentAmount, currency)} /{' '}
                            {formatCurrency(goal.targetAmount, currency)} (%{pct})
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditGoal(goal)}
                            aria-label="Hedefi düzenle"
                            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteGoal(goal.id)}
                            aria-label="Hedefi sil"
                            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all"
                        />
                      </div>

                      {/* Unlimited Custom Amount Input */}
                      <div className="mt-3.5 flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={customVal}
                          onChange={(e) =>
                            setGoalInputs((prev) => ({ ...prev, [goal.id]: e.target.value }))
                          }
                          placeholder="Tutar yaz..."
                          className="font-mono-num min-h-[42px] w-full flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleCustomGoalAdjust(goal, 1)}
                          title="Birikime ekle"
                          className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Ekle
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCustomGoalAdjust(goal, -1)}
                          title="Birikimden çıkar"
                          className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-rose-400 hover:text-rose-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 whitespace-nowrap shrink-0"
                        >
                          <Minus className="h-3.5 w-3.5" />
                          Çıkar
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Transaction History */}
      <section className="karbon-glass rounded-3xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Harcama ve Gelir Geçmişi
          </h3>
          <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-900/80">
            {(
              [
                { id: 'all', label: 'Tümü' },
                { id: 'income', label: 'Gelirler' },
                { id: 'expense', label: 'Giderler' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                  typeFilter === f.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 divide-y divide-slate-200/70 dark:divide-slate-800/80">
          {filteredTx.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Henüz kayıtlı gelir veya gider işlemin yok.
              </p>
              <button
                type="button"
                onClick={() => openNewTx('expense')}
                className="mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
                İlk İşlemini Ekle
              </button>
            </div>
          ) : (
            filteredTx.map((tx) => (
              <div
                key={tx.id}
                className="flex min-h-[60px] items-center justify-between gap-3 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      tx.type === 'income'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {tx.type === 'income' ? (
                      <ArrowDownLeft className="h-4 w-4" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {tx.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tx.category} ·{' '}
                      <span className="font-mono-num">{formatShortDate(tx.date)}</span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`font-mono-num text-sm font-bold ${
                      tx.type === 'income'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatCurrency(tx.amount, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditTx(tx)}
                    aria-label="İşlemi düzenle"
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTransaction(tx.id)}
                    aria-label="İşlemi sil"
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Transaction Modal */}
      {txModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="karbon-glass max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl sm:p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingTx ? 'İşlemi Düzenle' : 'Gelir / Gider Ekle'}
              </h3>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleTxSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'expense', label: 'Gider' },
                    { id: 'income', label: 'Gelir' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTxType(item.id);
                      setTxCategory(
                        item.id === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]
                      );
                      setTxCustomCategory('');
                    }}
                    className={`min-h-[44px] rounded-xl border text-xs font-semibold transition ${
                      txType === item.id
                        ? item.id === 'income'
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-rose-600 bg-rose-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Açıklama
                </label>
                <input
                  type="text"
                  required
                  value={txTitle}
                  onChange={(e) => setTxTitle(e.target.value)}
                  placeholder="Örn: Market alışverişi"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tutar
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="any"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="İstediğin tutar"
                    className="font-mono-num mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Kategori
                  </label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    {(txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__custom">Özel Kategori...</option>
                  </select>
                </div>
              </div>

              {txCategory === '__custom' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Özel Kategori Adı
                  </label>
                  <input
                    type="text"
                    required
                    value={txCustomCategory}
                    onChange={(e) => setTxCustomCategory(e.target.value)}
                    placeholder="Kategori yaz..."
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Tarih
                </label>
                <input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="font-mono-num mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTxModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500"
                >
                  Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Savings Goal Modal */}
      {goalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="karbon-glass max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl sm:p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingGoal ? 'Hedefi Düzenle' : 'Yeni Birikim Hedefi'}
              </h3>
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleGoalSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Hedef Adı
                </label>
                <input
                  type="text"
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Örn: Yeni Laptop veya Tatil"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Hedef Tutar
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(e.target.value)}
                    className="font-mono-num mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Mevcut Birikim
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={goalCurrent}
                    onChange={(e) => setGoalCurrent(e.target.value)}
                    className="font-mono-num mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Hedef Tarihi (Opsiyonel)
                </label>
                <input
                  type="date"
                  value={goalDate}
                  onChange={(e) => setGoalDate(e.target.value)}
                  className="font-mono-num mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setGoalModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500"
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
