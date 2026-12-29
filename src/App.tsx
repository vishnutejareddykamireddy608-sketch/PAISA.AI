/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import FintechAppCashHeaderLiberty from './components/FintechAppCashHeaderLiberty';
import type {
  CoachMessage,
  NavRoute,
  SavingsGoal,
  Transaction,
  VoiceLanguage,
} from './types/finance';
import { ALL_NAV_ITEMS, getNavItemById } from './config/navigation';
import { CURRENT_MONTH_KEY, INITIAL_COACH_MESSAGES } from './data/seedData';
import {
  computeCategoryBreakdown,
  computeMonthlySeries,
  computeSummary,
  generateInsights,
  getRecentMonthKeys,
} from './utils/finance';
import {
  loadCoachMessages,
  loadGoals,
  loadTransactions,
  resetAllDemoData,
  saveCoachMessages,
  saveGoals,
  saveTransactions,
} from './utils/storage';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader, type NotificationItem } from './components/layout/TopHeader';
import { DashboardView } from './components/views/DashboardView';
import { ExpenseManagerView } from './components/views/ExpenseManagerView';
import { GoalsView } from './components/views/GoalsView';
import { SimulatorView } from './components/views/SimulatorView';
import { AiAssistantHub } from './components/views/AiAssistantHub';
import { PlaceholderPageShell } from './components/views/PlaceholderPageShell';
import { TransactionModal } from './components/modals/TransactionModal';

const SIDEBAR_STORAGE_KEY = 'paisa_ai_sidebar_collapsed';
const LANGUAGE_STORAGE_KEY = 'paisa_ai_language';

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n-1',
    title: 'Monthly savings rate reached 48%',
    description: 'December living spend is lower than November. Review trends in Dashboard.',
    time: '2h ago',
    unread: true,
    route: 'dashboard',
  },
  {
    id: 'n-2',
    title: 'Coorg & Gokarna Trip funded',
    description: 'You hit 100% of your ₹24,000 target ahead of schedule.',
    time: '1d ago',
    unread: true,
    route: 'savings-studio',
  },
  {
    id: 'n-3',
    title: 'UPI rent mandate reminder',
    description: 'Stanza Living PG rent (₹14,500) is typically paid on the 2nd of the month.',
    time: '3d ago',
    unread: false,
    route: 'recurring-payments',
  },
];

function getInitialRoute(): NavRoute {
  try {
    const hash = window.location.hash.replace(/^#\/?/, '').trim() as NavRoute;
    if (ALL_NAV_ITEMS.some((item) => item.id === hash)) {
      return hash;
    }
  } catch {
    // ignore hash read errors
  }
  return 'dashboard';
}

function shouldSkipIntro(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return true;
  } catch {
    // ignore
  }
  return false;
}

function BootSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[116px] rounded-2xl bg-white/70 border border-[#c8dfd0]" />
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 h-[340px] rounded-2xl bg-white/70 border border-[#c8dfd0]" />
        <div className="xl:col-span-4 h-[340px] rounded-2xl bg-white/70 border border-[#c8dfd0]" />
      </div>
    </div>
  );
}

export default function App() {
  const appSectionRef = useRef<HTMLDivElement>(null);
  const [booting, setBooting] = useState(true);
  const [activeRoute, setActiveRoute] = useState<NavRoute>(() => getInitialRoute());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [language, setLanguage] = useState<VoiceLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY) as VoiceLanguage | null;
      if (saved === 'en-IN' || saved === 'hi-IN' || saved === 'te-IN') return saved;
    } catch {
      // ignore storage errors
    }
    return 'en-IN';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);

  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    loadTransactions()
  );
  const [goals, setGoals] = useState<SavingsGoal[]>(() => loadGoals());
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>(() =>
    loadCoachMessages()
  );

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setBooting(false), 160);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (shouldSkipIntro() && appSectionRef.current) {
      appSectionRef.current.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }, []);

  useEffect(() => {
    const navMeta = getNavItemById(activeRoute);
    document.title = `${navMeta.label} · PAISA.AI`;
    try {
      const nextHash = `#/${activeRoute}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
    } catch {
      // ignore history errors in sandboxed iframes
    }
  }, [activeRoute]);

  useEffect(() => {
    const onHashChange = () => setActiveRoute(getInitialRoute());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarCollapsed));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    saveTransactions(transactions);
  }, [transactions]);

  useEffect(() => {
    saveGoals(goals);
  }, [goals]);

  useEffect(() => {
    saveCoachMessages(coachMessages);
  }, [coachMessages]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  };

  const summary = useMemo(
    () => computeSummary(transactions, CURRENT_MONTH_KEY),
    [transactions]
  );

  const monthKeys = useMemo(
    () => getRecentMonthKeys(CURRENT_MONTH_KEY, 6),
    []
  );

  const monthlySeries = useMemo(
    () => computeMonthlySeries(transactions, monthKeys),
    [transactions, monthKeys]
  );

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(transactions, CURRENT_MONTH_KEY),
    [transactions]
  );

  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.id.localeCompare(a.id)
        )
        .slice(0, 6),
    [transactions]
  );

  const insights = useMemo(
    () => generateInsights(transactions, goals, CURRENT_MONTH_KEY),
    [transactions, goals]
  );

  const handleSaveTransaction = (
    payload: Omit<Transaction, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      setTransactions((prev) =>
        prev.map((tx) => (tx.id === existingId ? { ...payload, id: existingId } : tx))
      );
      showToast(`Updated "${payload.merchant}"`);
    } else {
      const next: Transaction = {
        ...payload,
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setTransactions((prev) => [next, ...prev]);
      showToast(`Added "${payload.merchant}"`);
    }
  };

  const handleDeleteTransaction = (id: string) => {
    const target = transactions.find((t) => t.id === id);
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    if (target) showToast(`Deleted "${target.merchant}"`);
  };

  const handleImportCSV = (rows: Omit<Transaction, 'id'>[]) => {
    const stamped: Transaction[] = rows.map((row, idx) => ({
      ...row,
      id: `tx-csv-${Date.now()}-${idx}`,
    }));
    setTransactions((prev) => [...stamped, ...prev]);
    showToast(`Imported ${stamped.length} transaction${stamped.length === 1 ? '' : 's'}`);
  };

  const handleSaveGoal = (
    payload: Omit<SavingsGoal, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      setGoals((prev) =>
        prev.map((g) => (g.id === existingId ? { ...payload, id: existingId } : g))
      );
      showToast(`Updated goal "${payload.name}"`);
    } else {
      const created: SavingsGoal = {
        ...payload,
        id: `goal-${Date.now()}`,
      };
      setGoals((prev) => [created, ...prev]);
      showToast(`Created goal "${payload.name}"`);
    }
  };

  const handleDeleteGoal = (id: string) => {
    const target = goals.find((g) => g.id === id);
    setGoals((prev) => prev.filter((g) => g.id !== id));
    if (target) showToast(`Removed goal "${target.name}"`);
  };

  const handleContributeGoal = (id: string, amount: number) => {
    setGoals((prev) =>
      prev.map((g) =>
        g.id === id ? { ...g, currentAmount: g.currentAmount + amount } : g
      )
    );
    showToast(`Added ₹${amount.toLocaleString('en-IN')} toward goal`);
  };

  const handleResetDemo = () => {
    const fresh = resetAllDemoData();
    setTransactions(fresh.transactions);
    setGoals(fresh.goals);
    setCoachMessages(fresh.coachMessages);
    setNotifications(INITIAL_NOTIFICATIONS);
    showToast('Demo data restored');
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  const openNewTransactionModal = () => {
    setEditingTx(null);
    setTxModalOpen(true);
  };

  const handleSelectRoute = (route: NavRoute) => {
    setActiveRoute(route);
    if (appSectionRef.current) {
      const top = appSectionRef.current.getBoundingClientRect().top + window.scrollY;
      if (window.scrollY < top - 16) {
        window.scrollTo({ top, behavior: 'smooth' });
      } else if (window.scrollY > top) {
        window.scrollTo({ top, behavior: 'auto' });
      }
    }
  };

  const handleScrollToIntro = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderActiveRoute = () => {
    switch (activeRoute) {
      case 'dashboard':
        return (
          <DashboardView
            transactions={transactions}
            monthKey={CURRENT_MONTH_KEY}
            summary={summary}
            monthlySeries={monthlySeries}
            categoryBreakdown={categoryBreakdown}
            recentTransactions={recentTransactions}
            insights={insights}
            goals={goals}
            defaultLanguage={language}
            onNavigate={setActiveRoute}
            onQuickAdd={openNewTransactionModal}
          />
        );
      case 'transactions':
        return (
          <ExpenseManagerView
            transactions={transactions}
            onAddClick={openNewTransactionModal}
            onEditClick={(tx) => {
              setEditingTx(tx);
              setTxModalOpen(true);
            }}
            onDelete={handleDeleteTransaction}
            onImportCSV={handleImportCSV}
          />
        );
      case 'savings-studio':
        return (
          <GoalsView
            goals={goals}
            onSaveGoal={handleSaveGoal}
            onDeleteGoal={handleDeleteGoal}
            onContributeGoal={handleContributeGoal}
          />
        );
      case 'simulator':
        return (
          <SimulatorView
            summary={summary}
            categoryBreakdown={categoryBreakdown}
          />
        );
      case 'ai-assistant':
        return (
          <AiAssistantHub
            messages={coachMessages}
            onAppendMessages={(msgs) =>
              setCoachMessages((prev) => [...prev, ...msgs])
            }
            onClearMessages={() => setCoachMessages(INITIAL_COACH_MESSAGES)}
            transactions={transactions}
            goals={goals}
            summary={summary}
            categoryBreakdown={categoryBreakdown}
            monthKey={CURRENT_MONTH_KEY}
            onNavigate={setActiveRoute}
          />
        );
      default:
        return (
          <PlaceholderPageShell
            route={activeRoute}
            onNavigate={setActiveRoute}
            onQuickAdd={openNewTransactionModal}
          />
        );
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="bg-[#eaf4ec] text-[#0f3a20]">
        {/* Transparent floating header blended over both hero and dashboard */}
        <TopHeader
          activeRoute={activeRoute}
          transactions={transactions}
          language={language}
          onChangeLanguage={(lang) => {
            setLanguage(lang);
            const label =
              lang === 'hi-IN'
                ? 'हिन्दी (Hindi)'
                : lang === 'te-IN'
                ? 'తెలుగు (Telugu)'
                : 'English';
            showToast(`Language preference set to ${label}`);
          }}
          onSelectRoute={handleSelectRoute}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickAddExpense={openNewTransactionModal}
          onResetDemo={handleResetDemo}
          notifications={notifications}
          onMarkAllRead={handleMarkAllRead}
          onOpenIntro={handleScrollToIntro}
        />

        {/* Animated Liberty WebGL hero — pulls up seamlessly on scroll */}
        <FintechAppCashHeaderLiberty />

        {/* PAISA.AI app shell — slides directly underneath and merges cleanly */}
        <div
          ref={appSectionRef}
          className="relative z-10 min-h-screen bg-[#eaf4ec] text-[#0f3a20] flex rounded-t-[28px] border-t border-[#c8dfd0] shadow-[0_-22px_56px_rgba(15,58,32,0.09)]"
        >
          <Sidebar
            activeRoute={activeRoute}
            onSelectRoute={handleSelectRoute}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
            onResetDemo={handleResetDemo}
            onOpenIntro={handleScrollToIntro}
          />

          <div className="flex-1 flex flex-col min-w-0">
            <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-[88px] pb-8 max-w-[1600px] w-full mx-auto">
              {booting ? (
                <BootSkeleton />
              ) : (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeRoute}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {renderActiveRoute()}
                  </motion.div>
                </AnimatePresence>
              )}
            </main>
          </div>
        </div>

        <TransactionModal
          open={txModalOpen}
          onClose={() => setTxModalOpen(false)}
          editing={editingTx}
          onSave={handleSaveTransaction}
        />

        <AnimatePresence>
          {toast && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.16 }}
              className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#0f3a20] text-[#eaf4ec] text-sm font-medium shadow-xl shadow-[#0f3a20]/25"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
