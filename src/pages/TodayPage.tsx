import { BarChart3, BookMarked, Flame, Library, Play, Smartphone, Sparkles, Star, Target } from 'lucide-react';
import type { Question, UserState } from '../types/grammar';
import { ROADMAP_NODES, ROADMAP_UNITS } from '../data/roadmap';
import { buildStudyQueue, getLocalDateKey, isActiveMistake } from '../engine/scheduler';

interface TodayPageProps {
  state: UserState;
  questions: Question[];
  onStartQueue: (title: string, queue: Question[]) => void;
  onToggleQuickTap: () => void;
  onGoRoadmap: () => void;
  onGoMistakes: () => void;
  onOpenBank: (filter?: 'all' | 'starred') => void;
}

export function TodayPage({
  state,
  questions,
  onStartQueue,
  onToggleQuickTap,
  onGoRoadmap,
  onGoMistakes,
  onOpenBank,
}: TodayPageProps) {
  const todayKey = getLocalDateKey();
  const todayLog = state.dailyLogs[todayKey] ?? { date: todayKey, total: 0, correct: 0 };
  const goalPct = Math.min(100, Math.round((todayLog.total / Math.max(1, state.settings.dailyGoal)) * 100));

  const study = buildStudyQueue({
    questions,
    completedNodeIds: state.completedNodeIds,
    schedules: state.schedules,
    limit: state.settings.dailyGoal,
    quickTapOnly: state.settings.quickTapOnly,
  });

  const activeMistakesCount = questions.filter((q) => isActiveMistake(state.schedules[q.id])).length;
  const masteredCount = Object.values(state.schedules).filter((s) => s.status === 'mastered').length;
  const hasUnlockedAny = state.completedNodeIds.length > 0;
  const starredSet = new Set(state.starredQuestionIds);
  const starredCount = questions.filter((q) => starredSet.has(q.id)).length;

  const unitDiagnostics = ROADMAP_UNITS.map((unit) => {
    const unitQs = questions.filter((q) => q.unitId === unit.id);
    const practiced = unitQs.filter((q) => Boolean(state.schedules[q.id])).length;
    const mastered = unitQs.filter((q) => state.schedules[q.id]?.status === 'mastered').length;
    const mistakes = unitQs.filter((q) => isActiveMistake(state.schedules[q.id])).length;
    return {
      unit,
      total: unitQs.length,
      practiced,
      mastered,
      mistakes,
    };
  });

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 24 * 60 * 60 * 1000);
    const key = getLocalDateKey(d.getTime());
    const log = state.dailyLogs[key];
    return {
      key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      total: log?.total ?? 0,
      correct: log?.correct ?? 0,
    };
  });

  return (
    <div className="mx-auto max-w-[760px] px-4 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
            今日复习
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--ink-secondary)' }}>
            严格按你在 84 步路线图中勾选的进度解锁题目，绝不超纲。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenBank('all')}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            <Library className="h-3.5 w-3.5" style={{ color: 'var(--accent-cobalt)' }} />
            <span>查看全部题库 ({questions.length})</span>
          </button>

          {starredCount > 0 && (
            <button
              type="button"
              onClick={() => {
                const res = buildStudyQueue({
                  questions,
                  completedNodeIds: state.completedNodeIds,
                  schedules: state.schedules,
                  limit: Math.max(20, starredCount),
                  quickTapOnly: state.settings.quickTapOnly,
                  starredIds: starredSet,
                  starredOnly: true,
                });
                if (res.queue.length > 0) {
                  onStartQueue(`我的收藏专项 (${res.queue.length} 题)`, res.queue);
                } else {
                  onOpenBank('starred');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: 'var(--semantic-warn-soft)',
                borderColor: 'var(--semantic-warn)',
                color: 'var(--semantic-warn)',
              }}
            >
              <Star className="h-3.5 w-3.5 fill-current" />
              <span>刷收藏 ({starredCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleQuickTap}
            className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: state.settings.quickTapOnly ? 'var(--accent-cobalt-soft)' : 'var(--bg-surface)',
              borderColor: state.settings.quickTapOnly ? 'var(--accent-cobalt)' : 'var(--border-strong)',
              color: state.settings.quickTapOnly ? 'var(--accent-cobalt)' : 'var(--ink-secondary)',
            }}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>极速纯选：{state.settings.quickTapOnly ? '已开启' : '关闭'}</span>
          </button>
        </div>
      </div>

      {/* Primary Hero Action Card */}
      <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--accent-cobalt)' }}>
              <Target className="h-4 w-4" />
              <span>今日目标进度 · {todayLog.total} / {state.settings.dailyGoal} 题</span>
            </div>
            <p className="text-lg sm:text-xl font-bold" style={{ color: 'var(--ink-primary)' }}>
              {!hasUnlockedAny
                ? '尚未勾选已学进度，先去标记你学到哪一步'
                : study.queue.length > 0
                  ? `已为你编排 ${study.queue.length} 道待练题`
                  : '当前已解锁步骤全部复习完毕'}
            </p>
            <p className="text-xs sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
              {!hasUnlockedAny
                ? '去「伴读路线」点一下你当前学到的步骤（支持导入 Obsidian 00 路线图一键同步）'
                : `到期错题 ${study.dueMistakesCount} · 到期复习 ${study.dueReviewCount} · 已解锁新题 ${study.newUnlockedCount}`}
            </p>
          </div>

          {study.queue.length > 0 ? (
            <button
              type="button"
              onClick={() => onStartQueue('今日智能复习队列', study.queue)}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-white shadow-sm cursor-pointer transition-opacity hover:opacity-95 shrink-0"
              style={{ backgroundColor: 'var(--accent-cobalt)' }}
            >
              <Play className="h-4 w-4 fill-current" />
              <span>开始今日刷题</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoRoadmap}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white cursor-pointer hover:opacity-95 shrink-0"
              style={{ backgroundColor: 'var(--accent-cobalt)' }}
            >
              <BookMarked className="h-4 w-4" />
              <span>{hasUnlockedAny ? '去路线图解锁下一步' : '去伴读路线标记进度'}</span>
            </button>
          )}
        </div>

        {/* Daily goal progress bar */}
        <div className="space-y-1.5">
          <div
            className="h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${goalPct}%`,
                backgroundColor: goalPct >= 100 ? 'var(--semantic-ok)' : 'var(--accent-cobalt)',
              }}
            />
          </div>
          <div className="flex justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>
              今日正确率：
              {todayLog.total > 0 ? `${Math.round((todayLog.correct / todayLog.total) * 100)}%` : '尚未开练'}
            </span>
            <span>{goalPct}%</span>
          </div>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={onGoRoadmap}
          className="surface-card rounded-xl p-4 text-left transition-colors hover:border-[var(--accent-cobalt)] cursor-pointer"
        >
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>路线图进度</div>
          <div className="mt-1 text-xl font-bold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
            {state.completedNodeIds.length}
            <span className="text-xs font-normal" style={{ color: 'var(--ink-muted)' }}>
              {' '}/ {ROADMAP_NODES.length}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenBank('all')}
          className="surface-card rounded-xl p-4 text-left transition-colors hover:border-[var(--accent-cobalt)] cursor-pointer"
        >
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>已解锁 / 全部题库</div>
          <div className="mt-1 text-xl font-bold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
            {study.totalUnlockedCount}
            <span className="text-xs font-normal" style={{ color: 'var(--ink-muted)' }}>
              {' '}/ {questions.length}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onGoMistakes}
          className="surface-card rounded-xl p-4 text-left transition-colors hover:border-[var(--semantic-err)] cursor-pointer"
        >
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>活跃错题</div>
          <div
            className="mt-1 text-xl font-bold tabular-nums"
            style={{ color: activeMistakesCount > 0 ? 'var(--semantic-err)' : 'var(--semantic-ok)' }}
          >
            {activeMistakesCount}
          </div>
        </button>

        <div className="surface-card rounded-xl p-4">
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>长效掌握</div>
          <div className="mt-1 text-xl font-bold tabular-nums" style={{ color: 'var(--semantic-ok)' }}>
            {masteredCount}
          </div>
        </div>
      </div>

      {/* 7-day activity rhythm */}
      <div className="surface-card rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
            <Flame className="h-4 w-4" style={{ color: 'var(--accent-cobalt)' }} />
            <span>近 7 天复习节拍</span>
          </div>
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            全库共 {questions.length} 道全解析互动题
            {state.customQuestions.length > 0 ? `（含 ${state.customQuestions.length} 道 AI 加练）` : ''}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-2">
          {last7Days.map((day) => {
            const ratio = Math.min(1, day.total / Math.max(1, state.settings.dailyGoal));
            return (
              <div key={day.key} className="flex flex-col items-center gap-1.5">
                <div
                  className="flex h-16 w-full items-end justify-center rounded-lg p-1"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                  title={`${day.key}：完成 ${day.total} 题`}
                >
                  <div
                    className="w-full rounded-md transition-all"
                    style={{
                      height: `${Math.max(day.total > 0 ? 18 : 0, Math.round(ratio * 100))}%`,
                      backgroundColor:
                        day.total >= state.settings.dailyGoal
                          ? 'var(--semantic-ok)'
                          : 'var(--accent-cobalt)',
                    }}
                  />
                </div>
                <span className="text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 10-Unit Mastery Diagnostic */}
      <div className="surface-card rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
            <BarChart3 className="h-4 w-4" style={{ color: 'var(--accent-cobalt)' }} />
            <span>10 大单元掌握度诊断</span>
          </div>
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            浅蓝=已练 · 蓝绿=长效掌握 · 点击单元可巩固抽测
          </span>
        </div>

        <div className="space-y-2.5">
          {unitDiagnostics.map(({ unit, total, practiced, mastered, mistakes }) => {
            const practicedPct = total > 0 ? Math.round((practiced / total) * 100) : 0;
            const masteredPct = total > 0 ? Math.round((mastered / total) * 100) : 0;
            return (
              <div key={unit.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium" style={{ color: 'var(--ink-primary)' }}>
                    {unit.title}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {mistakes > 0 && (
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--semantic-err-soft)',
                          color: 'var(--semantic-err)',
                        }}
                      >
                        {mistakes} 错题
                      </span>
                    )}
                    <span className="tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                      {practiced}/{total}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const res = buildStudyQueue({
                          questions,
                          completedNodeIds: state.completedNodeIds,
                          schedules: state.schedules,
                          limit: 20,
                          quickTapOnly: state.settings.quickTapOnly,
                          unitId: unit.id,
                        });
                        if (res.queue.length > 0) {
                          onStartQueue(`单元巩固 · ${unit.title}`, res.queue);
                        }
                      }}
                      disabled={total === 0}
                      className="rounded border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-85 disabled:opacity-40"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-cobalt)' }}
                    >
                      巩固
                    </button>
                  </div>
                </div>
                <div
                  className="relative h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ width: `${practicedPct}%`, backgroundColor: 'var(--accent-cobalt-border)' }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ width: `${masteredPct}%`, backgroundColor: 'var(--semantic-ok)' }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Helpful workflow tip */}
      <div
        className="rounded-xl border px-4 py-3.5 flex items-start gap-3"
        style={{
          backgroundColor: 'var(--accent-cobalt-soft)',
          borderColor: 'var(--accent-cobalt-border)',
        }}
      >
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-cobalt)' }} />
        <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
          <strong>推荐每日节奏：</strong>先读原书与 Obsidian 伴读 → 在「伴读路线」勾选对应步骤（或点「学到这里」）→ 回到这里点「开始今日刷题」；某节想多练时随时点「AI +5」无限扩题。
        </p>
      </div>
    </div>
  );
}
