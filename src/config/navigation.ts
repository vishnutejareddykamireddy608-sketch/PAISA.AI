import type React from 'react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  PieChart,
  WalletCards,
  Repeat,
  Target,
  SlidersHorizontal,
  CalendarDays,
  Sparkles,
  BookOpen,
  FileBarChart2,
  UserCircle2,
  Settings,
} from 'lucide-react';
import type { NavRoute } from '../types/finance';

export interface NavItemConfig {
  id: NavRoute;
  label: string;
  shortDescription: string;
  icon: React.ComponentType<{ className?: string }>;
  implemented: boolean;
  plannedHighlights?: string[];
}

export interface NavGroupConfig {
  id: string;
  label: string;
  items: NavItemConfig[];
}

export const NAVIGATION_GROUPS: NavGroupConfig[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        shortDescription: 'Cash flow summary, balances, spending breakdown, and recent activity.',
        icon: LayoutDashboard,
        implemented: true,
      },
    ],
  },
  {
    id: 'money-management',
    label: 'Money Management',
    items: [
      {
        id: 'transactions',
        label: 'Transactions',
        shortDescription: 'Search, filter, add, edit, delete, and import/export rupee transactions.',
        icon: ArrowLeftRight,
        implemented: true,
      },
      {
        id: 'spending-analytics',
        label: 'Spending Analytics',
        shortDescription: 'Deep merchant trends, weekday heatmaps, and category velocity comparisons.',
        icon: PieChart,
        implemented: false,
        plannedHighlights: [
          'Category-by-category month-over-month variance breakdown',
          'Top recurring merchants and average UPI ticket size tracking',
          'Discretionary vs essential spending ratio benchmarks',
        ],
      },
      {
        id: 'budget-planner',
        label: 'Budget Planner',
        shortDescription: 'Set monthly category caps, rollover rules, and early overspend alerts.',
        icon: WalletCards,
        implemented: false,
        plannedHighlights: [
          'Configurable 50/30/20 or custom Indian salary allocation envelopes',
          'Live progress bars linked directly to your transaction ledger',
          'Mid-month pace warnings before limits are crossed',
        ],
      },
      {
        id: 'recurring-payments',
        label: 'Recurring Payments',
        shortDescription: 'Manage PG rent, SIP mandates, OTT subscriptions, and utility bills.',
        icon: Repeat,
        implemented: false,
        plannedHighlights: [
          'Unified list of monthly UPI AutoPay mandates and due dates',
          'Annualized cost projection for streaming and SaaS subscriptions',
          'Payday cash reservation checklist before spending begins',
        ],
      },
    ],
  },
  {
    id: 'financial-planning',
    label: 'Financial Planning',
    items: [
      {
        id: 'savings-studio',
        label: 'Savings Studio',
        shortDescription: 'Create savings goals, track target amounts, deadlines, and contributions.',
        icon: Target,
        implemented: true,
      },
      {
        id: 'simulator',
        label: 'What-If Simulator',
        shortDescription: 'Exact compound projections over 3, 6, and 12 months from habit shifts.',
        icon: SlidersHorizontal,
        implemented: true,
      },
      {
        id: 'financial-calendar',
        label: 'Financial Calendar',
        shortDescription: 'Timeline view of salary credits, rent, bills, SIP dates, and goal milestones.',
        icon: CalendarDays,
        implemented: false,
        plannedHighlights: [
          'Monthly grid highlighting income inflows vs scheduled outflows',
          'Upcoming bill reminders and goal target milestone markers',
          'Projected end-of-week wallet balance snapshots',
        ],
      },
    ],
  },
  {
    id: 'intelligence',
    label: 'Intelligence',
    items: [
      {
        id: 'ai-assistant',
        label: 'PAISA AI Assistant',
        shortDescription: 'Simulated savings coach and multilingual voice interface (English, Hindi, Telugu).',
        icon: Sparkles,
        implemented: true,
      },
      {
        id: 'financial-learning',
        label: 'Financial Learning',
        shortDescription: 'Practical bite-sized modules for Indian students and young professionals.',
        icon: BookOpen,
        implemented: false,
        plannedHighlights: [
          'Tax basics (New vs Old regime) explained with simple rupee examples',
          'Emergency funds, liquid funds, and index SIP fundamentals',
          'Smart credit card utilization and UPI safety checklists',
        ],
      },
      {
        id: 'reports-insights',
        label: 'Reports & Insights',
        shortDescription: 'Downloadable monthly summaries and longitudinal savings rate reviews.',
        icon: FileBarChart2,
        implemented: false,
        plannedHighlights: [
          'Structured monthly PDF and CSV snapshot generator',
          'Quarterly income growth vs lifestyle creep comparison',
          'Goal milestone completion velocity summary',
        ],
      },
    ],
  },
  {
    id: 'preferences',
    label: 'Preferences',
    items: [
      {
        id: 'profile',
        label: 'Profile',
        shortDescription: 'Personal details, income profile, city, and primary financial objectives.',
        icon: UserCircle2,
        implemented: false,
        plannedHighlights: [
          'Display profile, city, and monthly take-home reference',
          'Primary currency formatting preferences (INR lakh/crore notation)',
          'Personal savings target defaults synced to the simulator',
        ],
      },
      {
        id: 'settings',
        label: 'Settings',
        shortDescription: 'Data storage, privacy controls, notifications, and language defaults.',
        icon: Settings,
        implemented: false,
        plannedHighlights: [
          'Local storage backup, export, and one-click demo data restore',
          'Regional language defaults for voice and assistant views',
          'Notification preferences for bill dates and budget pacing',
        ],
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItemConfig[] = NAVIGATION_GROUPS.flatMap(
  (group) => group.items
);

export function getNavItemById(id: NavRoute): NavItemConfig {
  return ALL_NAV_ITEMS.find((item) => item.id === id) ?? ALL_NAV_ITEMS[0];
}

export function getNavGroupLabelByRoute(id: NavRoute): string {
  const group = NAVIGATION_GROUPS.find((g) => g.items.some((i) => i.id === id));
  return group?.label ?? 'Overview';
}
