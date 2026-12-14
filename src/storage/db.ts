import type { Question, UserSettings, UserState } from '../types/grammar';
import { NODE_MAP } from '../data/roadmap';

const DB_NAME = 'grammar-trainer-db';
const DB_VERSION = 2;
const STORE_NAME = 'state';
const STATE_KEY = 'user_state_v2';
const LEGACY_STATE_KEY = 'user_state_v1';
const LS_FALLBACK_KEY = 'grammar_trainer_state_v2';
const LEGACY_LS_KEY = 'grammar_trainer_state_v1';

export const DEFAULT_SETTINGS: UserSettings = {
  dailyGoal: 20,
  quickTapOnly: false,
  theme: 'light',
  autoSync: true,
  supabaseUrl: import.meta.env?.VITE_SUPABASE_URL ?? '',
  supabaseAnonKey: import.meta.env?.VITE_SUPABASE_ANON_KEY ?? '',
  syncProfileId: 'my-grammar-profile',
  syncPasscode: '',
  aiProvider: 'gemini',
  aiApiKey: '',
  aiBaseUrl: 'https://api.openai.com/v1',
  aiModel: 'gemini-2.5-flash',
};

export interface ResetLearningOptions {
  clearCustomQuestions?: boolean;
}

export function createInitialState(): UserState {
  // Start cleanly at 0 / 84 with zero pre-checked steps so progress matches Obsidian 1:1
  return {
    version: 2,
    completedNodeIds: [],
    nodeUpdatedAt: {},
    schedules: {},
    dailyLogs: {},
    customQuestions: [],
    deletedCustomIds: [],
    starredQuestionIds: [],
    starUpdatedAt: {},
    settings: { ...DEFAULT_SETTINGS },
    lastSyncedAt: null,
  };
}

/**
 * Reset learning progress, SM-2 review schedules, mistake history, and daily logs
 * while preserving user settings (API keys, Supabase sync config, daily goal, theme).
 */
export function resetLearningProgress(
  state: UserState,
  options: ResetLearningOptions = {},
): UserState {
  const initial = createInitialState();
  return {
    ...initial,
    customQuestions: options.clearCustomQuestions ? [] : state.customQuestions,
    deletedCustomIds: options.clearCustomQuestions
      ? Array.from(new Set([...(state.deletedCustomIds ?? []), ...state.customQuestions.map((q) => q.id)]))
      : state.deletedCustomIds ?? [],
    settings: { ...state.settings },
    resetAt: Date.now(),
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function hydrateState(raw: Partial<UserState> | null | undefined): UserState {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;

  // Filter completedNodeIds to valid 84-step node IDs (safely drops legacy v1 U*-N* IDs)
  const validCompleted = Array.isArray(raw.completedNodeIds)
    ? raw.completedNodeIds.filter((id) => Boolean(NODE_MAP[id]))
    : [];

  const validCustom: Question[] = Array.isArray(raw.customQuestions)
    ? raw.customQuestions.filter((q) => q && typeof q.id === 'string' && Boolean(NODE_MAP[q.nodeId]))
    : [];

  const validStarred = Array.isArray(raw.starredQuestionIds)
    ? Array.from(new Set(raw.starredQuestionIds.filter((id) => typeof id === 'string')))
    : [];

  const validDeletedCustom = Array.isArray(raw.deletedCustomIds)
    ? Array.from(new Set(raw.deletedCustomIds.filter((id) => typeof id === 'string')))
    : [];

  return {
    version: 2,
    completedNodeIds: validCompleted,
    nodeUpdatedAt: raw.nodeUpdatedAt && typeof raw.nodeUpdatedAt === 'object' ? raw.nodeUpdatedAt : {},
    schedules: raw.schedules && typeof raw.schedules === 'object' ? raw.schedules : {},
    dailyLogs: raw.dailyLogs && typeof raw.dailyLogs === 'object' ? raw.dailyLogs : {},
    customQuestions: validCustom,
    deletedCustomIds: validDeletedCustom,
    starredQuestionIds: validStarred,
    starUpdatedAt: raw.starUpdatedAt && typeof raw.starUpdatedAt === 'object' ? raw.starUpdatedAt : {},
    settings: {
      ...DEFAULT_SETTINGS,
      ...(raw.settings ?? {}),
      supabaseUrl: raw.settings?.supabaseUrl || DEFAULT_SETTINGS.supabaseUrl,
      supabaseAnonKey: raw.settings?.supabaseAnonKey || DEFAULT_SETTINGS.supabaseAnonKey,
    },
    lastSyncedAt: typeof raw.lastSyncedAt === 'number' ? raw.lastSyncedAt : null,
    resetAt: typeof raw.resetAt === 'number' ? raw.resetAt : undefined,
  };
}

export async function loadUserState(): Promise<UserState> {
  if (typeof indexedDB !== 'undefined') {
    try {
      const db = await openDB();
      const getByKey = (key: string) =>
        new Promise<Partial<UserState> | undefined>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).get(key);
          req.onsuccess = () => resolve(req.result as Partial<UserState> | undefined);
          req.onerror = () => reject(req.error);
        });

      const v2 = await getByKey(STATE_KEY);
      if (v2) return hydrateState(v2);

      const v1 = await getByKey(LEGACY_STATE_KEY);
      if (v1) return hydrateState(v1);
    } catch {
      // Fallback to localStorage
    }
  }

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY) ?? localStorage.getItem(LEGACY_LS_KEY);
      if (raw) return hydrateState(JSON.parse(raw) as Partial<UserState>);
    } catch {
      // Ignore parse error
    }
  }

  return createInitialState();
}

export async function saveUserState(state: UserState): Promise<void> {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota error
    }
  }

  if (typeof indexedDB !== 'undefined') {
    try {
      const db = await openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(state, STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Already saved in localStorage
    }
  }
}
