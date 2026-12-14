import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenCheck, CalendarCheck2, Cloud, CloudOff, Map, Moon, RefreshCw, Settings, ShieldAlert, Sun } from 'lucide-react';
import type { Question, ReviewRating, RoadmapNode, UserSettings, UserState } from './types/grammar';
import { ALL_QUESTIONS } from './data/questions';
import { ROADMAP_NODES } from './data/roadmap';
import { getLocalDateKey, isActiveMistake, updateSchedule } from './engine/scheduler';
import { createInitialState, loadUserState, saveUserState } from './storage/db';
import { isSyncConfigured, mergeStates, syncWithSupabase } from './storage/supabaseSync';
import { TodayPage } from './pages/TodayPage';
import { RoadmapPage } from './pages/RoadmapPage';
import { MistakesPage } from './pages/MistakesPage';
import { SettingsPage } from './pages/SettingsPage';
import { QuestionBankPage, type BankStatusFilter } from './pages/QuestionBankPage';
import { PracticeSession } from './components/practice/PracticeSession';
import { CompanionNoteDrawer } from './components/common/CompanionNoteDrawer';

type NavTab = 'today' | 'roadmap' | 'mistakes' | 'settings';

interface ActiveSession {
  title: string;
  queue: Question[];
}

export function App() {
  const [state, setState] = useState<UserState>(createInitialState);
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<NavTab>('today');
  const [bankFilter, setBankFilter] = useState<BankStatusFilter | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [noteViewer, setNoteViewer] = useState<{ file: string; section?: string } | null>(null);
  const [dirtySeq, setDirtySeq] = useState(0);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'ok' | 'err'>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);

  const latestStateRef = useRef(state);
  latestStateRef.current = state;
  const syncInFlightRef = useRef(false);
  const pendingSyncRef = useRef(false);
  const didStartupSyncRef = useRef(false);

  const runAutoSync = useCallback(async () => {
    const snapshot = latestStateRef.current;
    if (!snapshot.settings.autoSync || !isSyncConfigured(snapshot.settings)) return;
    if (syncInFlightRef.current) {
      pendingSyncRef.current = true;
      return;
    }
    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const res = await syncWithSupabase(snapshot);
      if (res.ok) {
        setState((latest) =>
          res.remotePayload
            ? mergeStates(latest, res.remotePayload)
            : { ...latest, lastSyncedAt: Date.now() },
        );
        setSyncStatus('ok');
      } else {
        setSyncStatus('err');
        setSyncError(res.message);
      }
    } finally {
      syncInFlightRef.current = false;
      if (pendingSyncRef.current) {
        pendingSyncRef.current = false;
        void runAutoSync();
      }
    }
  }, []);

  useEffect(() => {
    void loadUserState().then((loaded) => {
      setState(loaded);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void saveUserState(state);
  }, [state, hydrated]);

  // Auto-pull & merge once after initial hydration
  useEffect(() => {
    if (!hydrated || didStartupSyncRef.current) return;
    didStartupSyncRef.current = true;
    void runAutoSync();
  }, [hydrated, runAutoSync]);

  // Debounced auto-push/merge after local learning changes
  useEffect(() => {
    if (!hydrated || dirtySeq === 0) return;
    const timer = window.setTimeout(() => {
      void runAutoSync();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [hydrated, dirtySeq, runAutoSync]);

  // Auto-sync when returning to the browser tab/app
  useEffect(() => {
    if (!hydrated) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const last = latestStateRef.current.lastSyncedAt ?? 0;
      if (Date.now() - last > 15_000) {
        void runAutoSync();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [hydrated, runAutoSync]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  const combinedQuestions = useMemo(
    () => [...ALL_QUESTIONS, ...state.customQuestions],
    [state.customQuestions],
  );

  const handleUpdateSettings = useCallback((patch: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleToggleNode = useCallback((nodeId: string) => {
    setState((prev) => {
      const exists = prev.completedNodeIds.includes(nodeId);
      const nextIds = exists
        ? prev.completedNodeIds.filter((id) => id !== nodeId)
        : [...prev.completedNodeIds, nodeId];
      return {
        ...prev,
        completedNodeIds: nextIds,
        nodeUpdatedAt: { ...prev.nodeUpdatedAt, [nodeId]: Date.now() },
      };
    });
    setDirtySeq((n) => n + 1);
  }, []);

  const handleToggleUnit = useCallback((unitId: string, enable: boolean) => {
    const unitNodeIds = ROADMAP_NODES.filter((n) => n.unitId === unitId).map((n) => n.id);
    const now = Date.now();
    setState((prev) => {
      const set = new Set(prev.completedNodeIds);
      const nextTimes = { ...prev.nodeUpdatedAt };
      for (const nid of unitNodeIds) {
        if (enable) set.add(nid);
        else set.delete(nid);
        nextTimes[nid] = now;
      }
      return {
        ...prev,
        completedNodeIds: Array.from(set),
        nodeUpdatedAt: nextTimes,
      };
    });
    setDirtySeq((n) => n + 1);
  }, []);

  const handleMarkUpToNode = useCallback((targetNodeId: string) => {
    const targetNode = ROADMAP_NODES.find((n) => n.id === targetNodeId);
    if (!targetNode) return;
    const now = Date.now();
    const upToIds = ROADMAP_NODES.filter((n) => n.order <= targetNode.order).map((n) => n.id);
    setState((prev) => {
      const set = new Set(prev.completedNodeIds);
      const nextTimes = { ...prev.nodeUpdatedAt };
      for (const nid of upToIds) {
        if (!set.has(nid)) {
          set.add(nid);
          nextTimes[nid] = now;
        }
      }
      return {
        ...prev,
        completedNodeIds: Array.from(set),
        nodeUpdatedAt: nextTimes,
      };
    });
    setDirtySeq((n) => n + 1);
  }, []);

  const handleImportCheckedNodes = useCallback((nodeIds: string[]) => {
    const now = Date.now();
    setState((prev) => {
      // Additive merge so importing an older markdown file never erases newer web progress.
      const set = new Set(prev.completedNodeIds);
      const nextTimes = { ...prev.nodeUpdatedAt };
      for (const nid of nodeIds) {
        if (!set.has(nid)) {
          set.add(nid);
          nextTimes[nid] = now;
        }
      }
      return {
        ...prev,
        completedNodeIds: Array.from(set),
        nodeUpdatedAt: nextTimes,
      };
    });
    setDirtySeq((n) => n + 1);
  }, []);

  const handleAddAiQuestions = useCallback((newQuestions: Question[], _node: RoadmapNode) => {
    setState((prev) => ({
      ...prev,
      customQuestions: [...prev.customQuestions, ...newQuestions],
    }));
    setDirtySeq((n) => n + 1);
  }, []);

  const handleDeleteCustomQuestion = useCallback((questionId: string) => {
    setState((prev) => ({
      ...prev,
      customQuestions: prev.customQuestions.filter((q) => q.id !== questionId),
      deletedCustomIds: Array.from(new Set([...(prev.deletedCustomIds ?? []), questionId])),
      starredQuestionIds: prev.starredQuestionIds.filter((id) => id !== questionId),
    }));
    setDirtySeq((n) => n + 1);
  }, []);

  const handleToggleStar = useCallback((questionId: string) => {
    const now = Date.now();
    setState((prev) => {
      const exists = prev.starredQuestionIds.includes(questionId);
      const nextStarred = exists
        ? prev.starredQuestionIds.filter((id) => id !== questionId)
        : [...prev.starredQuestionIds, questionId];
      return {
        ...prev,
        starredQuestionIds: nextStarred,
        starUpdatedAt: { ...prev.starUpdatedAt, [questionId]: now },
      };
    });
    setDirtySeq((n) => n + 1);
  }, []);

  const handleRecordAnswer = useCallback(
    (questionId: string, rating: ReviewRating, isRetry: boolean) => {
      if (isRetry) return;
      const now = Date.now();
      const dateKey = getLocalDateKey(now);
      setState((prev) => {
        const nextCard = updateSchedule(prev.schedules[questionId], questionId, rating, now);
        const oldLog = prev.dailyLogs[dateKey] ?? { date: dateKey, total: 0, correct: 0 };
        const nextLog = {
          date: dateKey,
          total: oldLog.total + 1,
          correct: oldLog.correct + (rating !== 'again' ? 1 : 0),
        };
        return {
          ...prev,
          schedules: { ...prev.schedules, [questionId]: nextCard },
          dailyLogs: { ...prev.dailyLogs, [dateKey]: nextLog },
        };
      });
      setDirtySeq((n) => n + 1);
    },
    [],
  );

  const syncConfigured = isSyncConfigured(state.settings);
  const syncLabel =
    syncStatus === 'syncing'
      ? '云端同步中...'
      : syncStatus === 'err'
        ? '同步失败'
        : state.lastSyncedAt
          ? `已同步 ${new Date(state.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          : '点击云同步';

  const starredSet = useMemo(
    () => new Set(state.starredQuestionIds),
    [state.starredQuestionIds],
  );

  const openNote = useCallback((file: string, section?: string) => {
    setNoteViewer({ file, section });
  }, []);

  const activeMistakesCount = combinedQuestions.filter((q) =>
    isActiveMistake(state.schedules[q.id]),
  ).length;

  const navItems: { id: NavTab; label: string; icon: typeof CalendarCheck2; badge?: number }[] = [
    { id: 'today', label: '今日复习', icon: CalendarCheck2 },
    { id: 'roadmap', label: '伴读路线', icon: Map },
    { id: 'mistakes', label: '错题诊所', icon: ShieldAlert, badge: activeMistakesCount },
    { id: 'settings', label: '同步设置', icon: Settings },
  ];

  if (session) {
    return (
      <div className="min-h-dvh" style={{ backgroundColor: 'var(--bg-canvas)' }}>
        <PracticeSession
          title={session.title}
          initialQueue={session.queue}
          schedules={state.schedules}
          starredIds={starredSet}
          onToggleStar={handleToggleStar}
          onOpenNote={openNote}
          onRecordAnswer={handleRecordAnswer}
          onExit={() => setSession(null)}
        />
        <CompanionNoteDrawer
          noteFile={noteViewer?.file ?? null}
          sectionHint={noteViewer?.section}
          onClose={() => setNoteViewer(null)}
          onNavigateNote={(file, section) => setNoteViewer({ file, section })}
        />
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col md:flex-row" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Desktop Sidebar */}
      <aside
        className="hidden md:flex md:w-60 md:shrink-0 md:flex-col border-r p-4 justify-between sticky top-0 h-dvh"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: 'var(--accent-cobalt)' }}
            >
              <BookOpenCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight" style={{ color: 'var(--ink-primary)' }}>
                语法伴读刷题室
              </div>
              <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                84 步 1:1 · 智能复习
              </div>
            </div>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = !bankFilter && tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setBankFilter(null);
                  }}
                  className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-cobalt-soft)' : 'transparent',
                    color: active ? 'var(--accent-cobalt)' : 'var(--ink-secondary)',
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-white"
                      style={{ backgroundColor: 'var(--semantic-err)' }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="px-2 space-y-1.5">
            <div className="flex justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
              <span>主线进度</span>
              <span className="tabular-nums font-semibold" style={{ color: 'var(--ink-primary)' }}>
                {state.completedNodeIds.length} / {ROADMAP_NODES.length}
              </span>
            </div>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.round((state.completedNodeIds.length / ROADMAP_NODES.length) * 100)}%`,
                  backgroundColor: 'var(--accent-cobalt)',
                }}
              />
            </div>
          </div>

          {syncConfigured && (
            <button
              type="button"
              onClick={() => {
                if (syncStatus === 'err') setTab('settings');
                else void runAutoSync();
              }}
              title={syncError ?? '点击立即双向同步'}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
              style={{
                borderColor: syncStatus === 'err' ? 'var(--semantic-err)' : 'var(--border-hairline)',
                color:
                  syncStatus === 'err'
                    ? 'var(--semantic-err)'
                    : syncStatus === 'ok' || state.lastSyncedAt
                      ? 'var(--semantic-ok)'
                      : 'var(--ink-secondary)',
              }}
            >
              {syncStatus === 'syncing' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : syncStatus === 'err' ? (
                <CloudOff className="h-3.5 w-3.5" />
              ) : (
                <Cloud className="h-3.5 w-3.5" />
              )}
              <span>{syncLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              handleUpdateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })
            }
            className="w-full flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}
          >
            {state.settings.theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{state.settings.theme === 'dark' ? '浅色纸感' : '深色护眼'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header
        className="md:hidden sticky top-0 z-10 flex items-center justify-between border-b px-4 py-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-2">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
            style={{ backgroundColor: 'var(--accent-cobalt)' }}
          >
            <BookOpenCheck className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
            语法伴读刷题室
          </span>
        </div>
        <div className="flex items-center gap-2">
          {syncConfigured && (
            <button
              type="button"
              onClick={() => {
                if (syncStatus === 'err') setTab('settings');
                else void runAutoSync();
              }}
              aria-label={syncLabel}
              title={syncError ?? syncLabel}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium"
              style={{
                borderColor: syncStatus === 'err' ? 'var(--semantic-err)' : 'var(--border-hairline)',
                color:
                  syncStatus === 'err'
                    ? 'var(--semantic-err)'
                    : syncStatus === 'ok' || state.lastSyncedAt
                      ? 'var(--semantic-ok)'
                      : 'var(--ink-secondary)',
              }}
            >
              {syncStatus === 'syncing' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : syncStatus === 'err' ? (
                <CloudOff className="h-3.5 w-3.5" />
              ) : (
                <Cloud className="h-3.5 w-3.5" />
              )}
              <span>{syncStatus === 'syncing' ? '同步中' : syncStatus === 'err' ? '失败' : '已同步'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              handleUpdateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })
            }
            aria-label="切换主题"
            className="rounded-lg border p-1.5"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}
          >
            {state.settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-8">
        {bankFilter !== null ? (
          <QuestionBankPage
            state={state}
            questions={combinedQuestions}
            initialStatusFilter={bankFilter}
            onBack={() => setBankFilter(null)}
            onStartQueue={(title, queue) => setSession({ title, queue })}
            onToggleStar={handleToggleStar}
            onOpenNote={openNote}
          />
        ) : (
          <>
            {tab === 'today' && (
              <TodayPage
                state={state}
                questions={combinedQuestions}
                onStartQueue={(title, queue) => setSession({ title, queue })}
                onToggleQuickTap={() =>
                  handleUpdateSettings({ quickTapOnly: !state.settings.quickTapOnly })
                }
                onGoRoadmap={() => setTab('roadmap')}
                onGoMistakes={() => setTab('mistakes')}
                onOpenBank={(filter = 'all') => setBankFilter(filter)}
              />
            )}
            {tab === 'roadmap' && (
              <RoadmapPage
                state={state}
                questions={combinedQuestions}
                onToggleNode={handleToggleNode}
                onToggleUnit={handleToggleUnit}
                onMarkUpToNode={handleMarkUpToNode}
                onImportCheckedNodes={handleImportCheckedNodes}
                onAddAiQuestions={handleAddAiQuestions}
                onDrillNode={(_nid, title, queue) => setSession({ title, queue })}
                onOpenNote={openNote}
                onOpenBank={() => setBankFilter('all')}
              />
            )}
            {tab === 'mistakes' && (
              <MistakesPage
                state={state}
                questions={combinedQuestions}
                starredIds={starredSet}
                onToggleStar={handleToggleStar}
                onStartMistakes={(queue) => setSession({ title: '错题诊所清零专场', queue })}
                onDrillSingle={(q) => setSession({ title: '错题单题精练', queue: [q] })}
                onOpenNote={openNote}
              />
            )}
            {tab === 'settings' && (
              <SettingsPage
                state={state}
                onUpdateSettings={handleUpdateSettings}
                onReplaceState={(next) => setState(next)}
                onDeleteCustomQuestion={handleDeleteCustomQuestion}
                onDrillQuestion={(q) => setSession({ title: 'AI 加练题精练', queue: [q] })}
              />
            )}
          </>
        )}
      </main>

      <CompanionNoteDrawer
        noteFile={noteViewer?.file ?? null}
        sectionHint={noteViewer?.section}
        onClose={() => setNoteViewer(null)}
        onNavigateNote={(file, section) => setNoteViewer({ file, section })}
      />

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-20 border-t grid grid-cols-4 safe-bottom"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = !bankFilter && tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setBankFilter(null);
              }}
              className="relative flex flex-col items-center justify-center py-2.5 text-[11px] font-medium cursor-pointer"
              style={{ color: active ? 'var(--accent-cobalt)' : 'var(--ink-muted)' }}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className="absolute -top-1 -right-2.5 rounded-full px-1 text-[10px] font-bold text-white"
                    style={{ backgroundColor: 'var(--semantic-err)' }}
                  >
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="mt-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
export default App;
