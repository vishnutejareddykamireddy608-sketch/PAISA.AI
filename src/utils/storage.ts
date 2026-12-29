import type { CoachMessage, SavingsGoal, Transaction } from '../types/finance';
import {
  INITIAL_COACH_MESSAGES,
  SEED_GOALS,
  SEED_TRANSACTIONS,
} from '../data/seedData';

const STORAGE_KEYS = {
  transactions: 'paisa_ai_v1_transactions',
  goals: 'paisa_ai_v1_goals',
  coach: 'paisa_ai_v1_coach_messages',
};

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJSON<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadTransactions(): Transaction[] {
  const loaded = readJSON<Transaction[]>(STORAGE_KEYS.transactions, SEED_TRANSACTIONS);
  if (!Array.isArray(loaded) || loaded.length === 0) {
    return SEED_TRANSACTIONS;
  }
  return loaded;
}

export function saveTransactions(transactions: Transaction[]): boolean {
  return writeJSON(STORAGE_KEYS.transactions, transactions);
}

export function loadGoals(): SavingsGoal[] {
  const loaded = readJSON<SavingsGoal[]>(STORAGE_KEYS.goals, SEED_GOALS);
  if (!Array.isArray(loaded)) {
    return SEED_GOALS;
  }
  return loaded;
}

export function saveGoals(goals: SavingsGoal[]): boolean {
  return writeJSON(STORAGE_KEYS.goals, goals);
}

export function loadCoachMessages(): CoachMessage[] {
  const loaded = readJSON<CoachMessage[]>(STORAGE_KEYS.coach, INITIAL_COACH_MESSAGES);
  if (!Array.isArray(loaded) || loaded.length === 0) {
    return INITIAL_COACH_MESSAGES;
  }
  return loaded;
}

export function saveCoachMessages(messages: CoachMessage[]): boolean {
  return writeJSON(STORAGE_KEYS.coach, messages);
}

export function resetAllDemoData(): {
  transactions: Transaction[];
  goals: SavingsGoal[];
  coachMessages: CoachMessage[];
} {
  writeJSON(STORAGE_KEYS.transactions, SEED_TRANSACTIONS);
  writeJSON(STORAGE_KEYS.goals, SEED_GOALS);
  writeJSON(STORAGE_KEYS.coach, INITIAL_COACH_MESSAGES);
  return {
    transactions: SEED_TRANSACTIONS,
    goals: SEED_GOALS,
    coachMessages: INITIAL_COACH_MESSAGES,
  };
}
