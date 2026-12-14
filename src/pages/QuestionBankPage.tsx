import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Library,
  Play,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import type { Question, QuestionType, UserState } from '../types/grammar';
import { NODE_MAP, ROADMAP_UNITS } from '../data/roadmap';
import { isActiveMistake } from '../engine/scheduler';
import { getCorrectDisplay, TYPE_LABELS } from '../utils/questionDisplay';

export type BankStatusFilter = 'all' | 'starred' | 'mistake' | 'unlocked' | 'unseen' | 'ai';

interface QuestionBankPageProps {
  state: UserState;
  questions: Question[];
  initialStatusFilter?: BankStatusFilter;
  onBack: () => void;
  onStartQueue: (title: string, queue: Question[]) => void;
  onToggleStar: (questionId: string) => void;
  onOpenNote: (file: string, section?: string) => void;
}

const PAGE_SIZE = 30;
const TYPES: Array<'ALL' | QuestionType> = ['ALL', 'single-choice', 'cloze', 'error-spot', 'dissect'];

export function QuestionBankPage({
  state,
  questions,
  initialStatusFilter = 'all',
  onBack,
  onStartQueue,
  onToggleStar,
  onOpenNote,
}: QuestionBankPageProps) {
  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | QuestionType>('ALL');
  const [statusFilter, setStatusFilter] = useState<BankStatusFilter>(initialStatusFilter);
  const [page, setPage] = useState(1);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
    setPage(1);
  }, [initialStatusFilter]);

  const completedSet = useMemo(() => new Set(state.completedNodeIds), [state.completedNodeIds]);
  const starredSet = useMemo(() => new Set(state.starredQuestionIds), [state.starredQuestionIds]);

  const filtered = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return questions.filter((q) => {
      if (unitFilter !== 'ALL' && q.unitId !== unitFilter) return false;
      if (typeFilter !== 'ALL' && q.type !== typeFilter) return false;

      if (statusFilter === 'starred' && !starredSet.has(q.id)) return false;
      if (statusFilter === 'mistake' && !isActiveMistake(state.schedules[q.id])) return false;
      if (statusFilter === 'unlocked' && !completedSet.has(q.nodeId)) return false;
      if (statusFilter === 'unseen' && Boolean(state.schedules[q.id])) return false;
      if (statusFilter === 'ai' && !q.isAiGenerated) return false;

      if (kw) {
        const node = NODE_MAP[q.nodeId];
        const hay = [
          q.id,
          q.sentence,
          q.prompt,
          q.explanation.rule,
          ...q.tags,
          node?.stepCode ?? '',
          node?.title ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [questions, unitFilter, typeFilter, statusFilter, search, starredSet, state.schedules, completedSet]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleStartFiltered = () => {
    const pool = state.settings.quickTapOnly
      ? filtered.filter((q) => q.mobileQuickTap)
      : filtered;
    if (pool.length === 0) return;
    onStartQueue(`题库筛选专项（${Math.min(30, pool.length)} 题）`, pool.slice(0, 30));
  };

  return (
    <div className="mx-auto max-w-[880px] px-4 py-6 sm:py-8 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Library className="h-5 w-5" style={{ color: 'var(--accent-cobalt)' }} />
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
                全部题库浏览
              </h1>
            </div>
            <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
              共收录 {questions.length} 道全解析互动题（含 {state.customQuestions.length} 道 AI 加练题），支持按考点搜索与随时开练。
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleStartFiltered}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold text-white cursor-pointer hover:opacity-95 disabled:opacity-40"
          style={{ backgroundColor: 'var(--accent-cobalt)' }}
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>按当前筛选开刷 ({Math.min(30, filtered.length)})</span>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--ink-muted)' }}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="搜索句子、考点规则、标签或步骤号（如 whether / 倒装 / 2.3）"
            className="w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm outline-none"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            aria-label="按单元筛选"
            value={unitFilter}
            onChange={(e) => {
              setUnitFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border px-3 py-2 text-xs font-medium outline-none"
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

          <select
            aria-label="按题型筛选"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as 'ALL' | QuestionType);
              setPage(1);
            }}
            className="rounded-lg border px-3 py-2 text-xs font-medium outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t === 'ALL' ? '全部 4 种题型' : TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <select
            aria-label="按状态筛选"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as BankStatusFilter);
              setPage(1);
            }}
            className="rounded-lg border px-3 py-2 text-xs font-medium outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            <option value="all">全部状态</option>
            <option value="starred">我的收藏 ({state.starredQuestionIds.length})</option>
            <option value="mistake">活跃错题</option>
            <option value="unlocked">仅已解锁步骤</option>
            <option value="unseen">尚未刷过的新题</option>
            <option value="ai">AI 加练题 ({state.customQuestions.length})</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
          <span>
            匹配结果：<strong style={{ color: 'var(--ink-primary)' }}>{filtered.length}</strong> / {questions.length} 题
          </span>
          <span>第 {safePage} / {totalPages} 页</span>
        </div>
      </div>

      {/* Question List */}
      {pageItems.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
            没有符合当前筛选条件的题目
          </p>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            试着清空搜索词或切换筛选条件。
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {pageItems.map((q) => {
            const node = NODE_MAP[q.nodeId];
            const sched = state.schedules[q.id];
            const starred = starredSet.has(q.id);
            const mistake = isActiveMistake(sched);
            const expanded = Boolean(expandedIds[q.id]);

            return (
              <div key={q.id} className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span
                      className="rounded-md px-2 py-0.5 font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-cobalt-soft)',
                        color: 'var(--accent-cobalt)',
                      }}
                    >
                      {TYPE_LABELS[q.type]}
                    </span>
                    <span
                      className="rounded-md px-2 py-0.5 font-semibold tabular-nums"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {node ? `${node.stepCode} · ${node.title}` : q.nodeId}
                    </span>
                    {q.isAiGenerated && (
                      <span
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold"
                        style={{
                          backgroundColor: 'var(--semantic-ok-soft)',
                          color: 'var(--semantic-ok)',
                        }}
                      >
                        <Sparkles className="h-3 w-3" />
                        AI
                      </span>
                    )}
                    {mistake && (
                      <span
                        className="rounded-md px-2 py-0.5 font-semibold"
                        style={{
                          backgroundColor: 'var(--semantic-err-soft)',
                          color: 'var(--semantic-err)',
                        }}
                      >
                        活跃错题
                      </span>
                    )}
                    {!mistake && sched?.status === 'mastered' && (
                      <span
                        className="rounded-md px-2 py-0.5 font-semibold"
                        style={{
                          backgroundColor: 'var(--semantic-ok-soft)',
                          color: 'var(--semantic-ok)',
                        }}
                      >
                        已掌握
                      </span>
                    )}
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
                      onClick={() =>
                        onStartQueue(`单题精练 · ${node?.stepCode ?? q.nodeId}`, [q])
                      }
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: 'var(--accent-cobalt)' }}
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>单刷</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {q.prompt}
                  </p>
                  <p className="font-editorial text-base sm:text-lg" style={{ color: 'var(--ink-primary)' }}>
                    {q.sentence}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => toggleExpand(q.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                    style={{ color: 'var(--accent-cobalt)' }}
                  >
                    <span>{expanded ? '收起答案与解析' : '查看答案与解析'}</span>
                    {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenNote(q.obsidianRef.file, q.obsidianRef.section)}
                    className="inline-flex items-center gap-1 text-xs cursor-pointer hover:underline"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    <BookOpen className="h-3 w-3" />
                    <span>{q.obsidianRef.file}</span>
                  </button>
                </div>

                {expanded && (
                  <div
                    className="rounded-xl border p-3.5 space-y-2.5 text-xs sm:text-sm animate-reveal"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    {(q.type === 'single-choice' || q.type === 'dissect') && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                        {q.options.map((opt, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border px-2.5 py-1.5"
                            style={{
                              backgroundColor:
                                idx === q.correctIndex ? 'var(--semantic-ok-soft)' : 'var(--bg-surface)',
                              borderColor:
                                idx === q.correctIndex ? 'var(--semantic-ok)' : 'var(--border-hairline)',
                              color: 'var(--ink-primary)',
                            }}
                          >
                            {String.fromCharCode(65 + idx)}. {opt}
                          </div>
                        ))}
                      </div>
                    )}

                    {q.type === 'error-spot' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                        {q.segments.map((seg, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border px-2.5 py-1.5"
                            style={{
                              backgroundColor:
                                idx === q.errorIndex ? 'var(--semantic-err-soft)' : 'var(--bg-surface)',
                              borderColor:
                                idx === q.errorIndex ? 'var(--semantic-err)' : 'var(--border-hairline)',
                              color: 'var(--ink-primary)',
                            }}
                          >
                            {idx + 1}. {seg}
                          </div>
                        ))}
                      </div>
                    )}

                    <p style={{ color: 'var(--semantic-ok)' }}>
                      <strong>正确答案：</strong>
                      <span className="font-editorial">{getCorrectDisplay(q)}</span>
                    </p>
                    <p style={{ color: 'var(--ink-primary)' }}>
                      <strong>核心规则：</strong>
                      {q.explanation.rule}
                    </p>
                    <p className="leading-relaxed whitespace-pre-line" style={{ color: 'var(--ink-secondary)' }}>
                      <strong>逐项解析：</strong>
                      {q.explanation.analysis}
                    </p>
                    <p style={{ color: 'var(--semantic-warn)' }}>
                      <strong>避坑提示：</strong>
                      {q.explanation.pitfall}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-40"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>上一页</span>
          </button>
          <span className="text-xs tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => {
              setPage((p) => Math.min(totalPages, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-40"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
          >
            <span>下一页</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
