import { useState } from 'react';
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, Play, ShieldAlert, Star } from 'lucide-react';
import type { Question, UserState } from '../types/grammar';
import { NODE_MAP, ROADMAP_UNITS } from '../data/roadmap';
import { buildStudyQueue, isActiveMistake, isClearedMistake } from '../engine/scheduler';
import { getCorrectDisplay } from '../utils/questionDisplay';

interface MistakesPageProps {
  state: UserState;
  questions: Question[];
  starredIds: Set<string>;
  onToggleStar: (questionId: string) => void;
  onStartMistakes: (queue: Question[]) => void;
  onDrillSingle: (question: Question) => void;
  onOpenNote: (file: string, section?: string) => void;
}

export function MistakesPage({
  state,
  questions,
  starredIds,
  onToggleStar,
  onStartMistakes,
  onDrillSingle,
  onOpenNote,
}: MistakesPageProps) {
  const [tab, setTab] = useState<'active' | 'cleared'>('active');
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const activeMistakes = questions.filter((q) => isActiveMistake(state.schedules[q.id]));
  const clearedMistakes = questions.filter((q) => isClearedMistake(state.schedules[q.id]));

  const list = (tab === 'active' ? activeMistakes : clearedMistakes)
    .filter((q) => unitFilter === 'ALL' || q.unitId === unitFilter)
    .sort((a, b) => (state.schedules[b.id]?.lapses ?? 0) - (state.schedules[a.id]?.lapses ?? 0));

  const startClinic = () => {
    const res = buildStudyQueue({
      questions,
      completedNodeIds: state.completedNodeIds,
      schedules: state.schedules,
      limit: Math.max(15, state.settings.dailyGoal),
      quickTapOnly: state.settings.quickTapOnly,
      mistakesOnly: true,
    });
    const filtered =
      unitFilter === 'ALL' ? res.queue : res.queue.filter((q) => q.unitId === unitFilter);
    if (filtered.length > 0) {
      onStartMistakes(filtered);
    }
  };

  return (
    <div className="mx-auto max-w-[820px] px-4 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
            错题诊所
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--ink-secondary)' }}>
            所有做错的题自动沉淀于此；只有连续 2 次独立做对，才会移入「已脱坑」。
          </p>
        </div>

        {activeMistakes.length > 0 && (
          <button
            type="button"
            onClick={startClinic}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white cursor-pointer hover:opacity-95"
            style={{ backgroundColor: 'var(--semantic-err)' }}
          >
            <Play className="h-4 w-4 fill-current" />
            <span>开启错题清零专场 ({activeMistakes.length})</span>
          </button>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-xl p-1"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setTab('active')}
            className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: tab === 'active' ? 'var(--bg-surface)' : 'transparent',
              color: tab === 'active' ? 'var(--semantic-err)' : 'var(--ink-secondary)',
            }}
          >
            活跃顽固错题 ({activeMistakes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('cleared')}
            className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: tab === 'cleared' ? 'var(--bg-surface)' : 'transparent',
              color: tab === 'cleared' ? 'var(--semantic-ok)' : 'var(--ink-secondary)',
            }}
          >
            已脱坑档案 ({clearedMistakes.length})
          </button>
        </div>

        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          className="rounded-lg border px-3 py-1.5 text-xs font-medium outline-none"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            color: 'var(--ink-primary)',
          }}
        >
          <option value="ALL">全部 10 个单元</option>
          {ROADMAP_UNITS.map((u) => (
            <option key={u.id} value={u.id}>
              {u.title}
            </option>
          ))}
        </select>
      </div>

      {/* Mistake list */}
      {list.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center space-y-2">
          <CheckCircle2 className="mx-auto h-9 w-9" style={{ color: 'var(--semantic-ok)' }} />
          <p className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
            {tab === 'active' ? '当前没有活跃错题' : '还没有已脱坑的错题记录'}
          </p>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {tab === 'active'
              ? '继续推进每日刷题，踩到薄弱点会自动出现在这里。'
              : '错题连续两次独立答对后会自动归档到这里。'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((q) => {
            const sched = state.schedules[q.id];
            const node = NODE_MAP[q.nodeId];
            const starred = starredIds.has(q.id);
            const expanded = Boolean(expandedIds[q.id]);
            return (
              <div key={q.id} className="surface-card rounded-2xl p-4 sm:p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold"
                      style={{
                        backgroundColor:
                          tab === 'active' ? 'var(--semantic-err-soft)' : 'var(--semantic-ok-soft)',
                        color: tab === 'active' ? 'var(--semantic-err)' : 'var(--semantic-ok)',
                      }}
                    >
                      <ShieldAlert className="h-3 w-3" />
                      累计错 {sched?.lapses ?? 1} 次 · 脱坑进度 {Math.min(2, sched?.consecutiveCorrect ?? 0)}/2
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenNote(q.obsidianRef.file, q.obsidianRef.section)}
                      className="inline-flex items-center gap-1 cursor-pointer hover:underline"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      <BookOpen className="h-3 w-3" />
                      <span>
                        {node?.stepCode ?? q.nodeId} · {q.obsidianRef.file}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleStar(q.id)}
                      aria-label={starred ? '取消收藏' : '收藏题目'}
                      className="rounded-lg border p-1.5 cursor-pointer hover:opacity-85"
                      style={{
                        borderColor: starred ? 'var(--semantic-warn)' : 'var(--border-hairline)',
                        backgroundColor: starred ? 'var(--semantic-warn-soft)' : 'transparent',
                        color: starred ? 'var(--semantic-warn)' : 'var(--ink-muted)',
                      }}
                    >
                      <Star className={`h-3.5 w-3.5 ${starred ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDrillSingle(q)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: 'var(--accent-cobalt)' }}
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>重练此题</span>
                    </button>
                  </div>
                </div>

                <p className="font-editorial text-base sm:text-lg" style={{ color: 'var(--ink-primary)' }}>
                  {q.sentence}
                </p>

                <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  <strong style={{ color: 'var(--ink-primary)' }}>核心规则：</strong>
                  {q.explanation.rule}
                </p>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--semantic-warn)' }}>
                  避坑：{q.explanation.pitfall}
                </p>

                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                    style={{ color: 'var(--accent-cobalt)' }}
                  >
                    <span>{expanded ? '收起答案与逐项解析' : '展开答案与逐项解析'}</span>
                    {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {expanded && (
                  <div
                    className="rounded-xl border p-3.5 space-y-2 text-xs sm:text-sm animate-reveal"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <p style={{ color: 'var(--semantic-ok)' }}>
                      <strong>正确答案：</strong>
                      <span className="font-editorial">{getCorrectDisplay(q)}</span>
                    </p>
                    <p className="leading-relaxed whitespace-pre-line" style={{ color: 'var(--ink-secondary)' }}>
                      <strong>逐项解析：</strong>
                      {q.explanation.analysis}
                    </p>
                    <div className="border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
                      <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                        {q.grammarCard.title}：{q.grammarCard.formula}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
