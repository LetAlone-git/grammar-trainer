import { useRef, useState } from 'react';
import { BookOpen, Check, CheckCheck, ChevronDown, ChevronRight, FileUp, Library, Loader2, Play, Sparkles } from 'lucide-react';
import type { BookLevel, Question, RoadmapNode, UserState } from '../types/grammar';
import { BOOK_LABELS, ROADMAP_NODES, ROADMAP_UNITS } from '../data/roadmap';
import { buildStudyQueue } from '../engine/scheduler';
import { parseObsidianRoadmapProgress } from '../utils/obsidianRoadmapSync';
import { generateAiQuestionsForNode } from '../engine/aiGenerator';

interface RoadmapPageProps {
  state: UserState;
  questions: Question[];
  onToggleNode: (nodeId: string) => void;
  onToggleUnit: (unitId: string, enable: boolean) => void;
  onMarkUpToNode: (nodeId: string) => void;
  onImportCheckedNodes: (nodeIds: string[]) => void;
  onAddAiQuestions: (newQuestions: Question[], node: RoadmapNode) => void;
  onDrillNode: (nodeId: string, title: string, queue: Question[]) => void;
  onOpenNote: (file: string, section?: string) => void;
  onOpenBank: () => void;
}

const BOOKS: BookLevel[] = ['beginner', 'intermediate', 'advanced'];

export function RoadmapPage({
  state,
  questions,
  onToggleNode,
  onToggleUnit,
  onMarkUpToNode,
  onImportCheckedNodes,
  onAddAiQuestions,
  onDrillNode,
  onOpenNote,
  onOpenBank,
}: RoadmapPageProps) {
  const [activeBook, setActiveBook] = useState<BookLevel>('beginner');
  const [onlyUnchecked, setOnlyUnchecked] = useState(false);
  const [openUnits, setOpenUnits] = useState<Record<string, boolean>>({});
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [generatingNodeId, setGeneratingNodeId] = useState<string | null>(null);
  const roadmapFileRef = useRef<HTMLInputElement>(null);

  const completedSet = new Set(state.completedNodeIds);
  const unitsInBook = ROADMAP_UNITS.filter((u) => u.book === activeBook);

  const toggleUnitFold = (unitId: string) => {
    setOpenUnits((prev) => ({ ...prev, [unitId]: !(prev[unitId] ?? true) }));
  };

  const handleImportMarkdown = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { matchedNodeIds, checkedLinesCount } = parseObsidianRoadmapProgress(text);
      if (checkedLinesCount === 0) {
        setBanner({ type: 'err', text: '文件里暂未检测到已勾选的 - [x] 进度行' });
      } else {
        onImportCheckedNodes(matchedNodeIds);
        setBanner({
          type: 'ok',
          text: `已从 ${file.name} 同步 ${matchedNodeIds.length} 个已学步骤（检测到 ${checkedLinesCount} 条勾选）`,
        });
      }
    } catch {
      setBanner({ type: 'err', text: '读取路线图 Markdown 失败，请选择 00-总伴读路线图.md' });
    } finally {
      e.target.value = '';
    }
  };

  const handleAiExpand = async (node: RoadmapNode) => {
    setGeneratingNodeId(node.id);
    setBanner(null);
    try {
      const generated = await generateAiQuestionsForNode(node, state.settings, 5);
      onAddAiQuestions(generated, node);
      setBanner({
        type: 'ok',
        text: `已为「${node.stepCode} ${node.title}」生成 ${generated.length} 道新题并加入题库`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'AI 出题失败，请检查设置中的 API Key',
      });
    } finally {
      setGeneratingNodeId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[880px] px-4 py-6 sm:py-8 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
            伴读路线进度树（84 步 1:1 对齐）
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--ink-secondary)' }}>
            与 Obsidian《00-总伴读路线图》逐行同名对应。学完哪一步就勾哪一步，也可直接导入路线图文件同步打卡。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenBank}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            <Library className="h-3.5 w-3.5" style={{ color: 'var(--accent-cobalt)' }} />
            <span>查看全部题库</span>
          </button>

          <button
            type="button"
            onClick={() => setOnlyUnchecked((v) => !v)}
            className="rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: onlyUnchecked ? 'var(--accent-cobalt-soft)' : 'var(--bg-surface)',
              borderColor: onlyUnchecked ? 'var(--accent-cobalt)' : 'var(--border-strong)',
              color: onlyUnchecked ? 'var(--accent-cobalt)' : 'var(--ink-secondary)',
            }}
          >
            {onlyUnchecked ? '仅看未学步骤' : '显示全部步骤'}
          </button>

          <button
            type="button"
            onClick={() => roadmapFileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
            title="选择你本地的 00-总伴读路线图.md，自动同步里面所有已勾选的 [x]"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>导入 00 路线图同步进度</span>
          </button>
          <input
            ref={roadmapFileRef}
            type="file"
            accept=".md,text/markdown,text/plain"
            onChange={handleImportMarkdown}
            className="hidden"
          />
        </div>
      </div>

      {banner && (
        <div
          className="rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-medium"
          style={{
            backgroundColor: banner.type === 'ok' ? 'var(--semantic-ok-soft)' : 'var(--semantic-err-soft)',
            borderColor: banner.type === 'ok' ? 'var(--semantic-ok)' : 'var(--semantic-err)',
            color: banner.type === 'ok' ? 'var(--semantic-ok)' : 'var(--semantic-err)',
          }}
        >
          {banner.text}
        </div>
      )}

      {/* Book tabs */}
      <div
        role="tablist"
        aria-label="三册教程切换"
        className="grid grid-cols-3 gap-1.5 rounded-xl p-1"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      >
        {BOOKS.map((book) => {
          const nodes = ROADMAP_NODES.filter((n) => n.book === book);
          const done = nodes.filter((n) => completedSet.has(n.id)).length;
          const active = activeBook === book;
          return (
            <button
              key={book}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setActiveBook(book)}
              className="rounded-lg px-3 py-2.5 text-center transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                boxShadow: active ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
              }}
            >
              <div className="text-sm font-semibold">{BOOK_LABELS[book].name}</div>
              <div className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                {done} / {nodes.length} 步 · {BOOK_LABELS[book].weeks}
              </div>
            </button>
          );
        })}
      </div>

      {/* Book Mock Exam Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
          <strong style={{ color: 'var(--ink-primary)' }}>{BOOK_LABELS[activeBook].full}</strong>
          <span className="ml-2" style={{ color: 'var(--ink-muted)' }}>
            按本册全部单元均衡抽题，检验阶段掌握情况
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            const res = buildStudyQueue({
              questions,
              completedNodeIds: state.completedNodeIds,
              schedules: state.schedules,
              limit: 30,
              quickTapOnly: state.settings.quickTapOnly,
              book: activeBook,
            });
            if (res.queue.length > 0) {
              onDrillNode(activeBook, `${BOOK_LABELS[activeBook].name}综合自检 (${res.queue.length} 题)`, res.queue);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white cursor-pointer hover:opacity-90 shrink-0"
          style={{ backgroundColor: 'var(--accent-cobalt)' }}
        >
          <Play className="h-3 w-3 fill-current" />
          <span>{BOOK_LABELS[activeBook].name}综合自检 (30 题)</span>
        </button>
      </div>

      {/* Units list */}
      <div className="space-y-4">
        {unitsInBook.map((unit) => {
          const allNodesInUnit = ROADMAP_NODES.filter((n) => n.unitId === unit.id);
          const visibleNodes = onlyUnchecked
            ? allNodesInUnit.filter((n) => !completedSet.has(n.id))
            : allNodesInUnit;
          const doneCount = allNodesInUnit.filter((n) => completedSet.has(n.id)).length;
          const allDone = doneCount === allNodesInUnit.length;
          const isOpen = openUnits[unit.id] ?? true;

          return (
            <div key={unit.id} className="surface-card rounded-2xl overflow-hidden">
              <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
                <button
                  type="button"
                  onClick={() => toggleUnitFold(unit.id)}
                  className="flex items-start gap-2.5 text-left flex-1 cursor-pointer"
                >
                  {isOpen ? (
                    <ChevronDown className="mt-1 h-4 w-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
                  ) : (
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold" style={{ color: 'var(--ink-primary)' }}>
                        {unit.title}
                      </h2>
                      <span
                        className="rounded px-2 py-0.5 text-[11px] font-medium"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-secondary)' }}
                      >
                        {unit.estimatedWeek}
                      </span>
                    </div>
                    <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {unit.subtitle}
                    </p>
                  </div>
                </button>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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
                        onDrillNode(unit.id, `单元自测 · ${unit.title}`, res.queue);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-85"
                    style={{
                      borderColor: 'var(--accent-cobalt-border)',
                      backgroundColor: 'var(--accent-cobalt-soft)',
                      color: 'var(--accent-cobalt)',
                    }}
                    title="从本单元抽取最多 20 题进行综合自测"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    <span>单元自测</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleUnit(unit.id, !allDone)}
                    className="shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors"
                    style={{
                      borderColor: allDone ? 'var(--semantic-ok)' : 'var(--border-strong)',
                      backgroundColor: allDone ? 'var(--semantic-ok-soft)' : 'var(--bg-surface)',
                      color: allDone ? 'var(--semantic-ok)' : 'var(--ink-secondary)',
                    }}
                  >
                    {allDone ? '已全选' : `全选 (${doneCount}/${allNodesInUnit.length})`}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="border-t divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                  {visibleNodes.length === 0 ? (
                    <div className="px-5 py-4 text-xs" style={{ color: 'var(--semantic-ok)' }}>
                      本单元全部步骤均已勾选完成
                    </div>
                  ) : (
                    visibleNodes.map((node) => {
                      const checked = completedSet.has(node.id);
                      const nodeQuestions = questions.filter((q) => q.nodeId === node.id);
                      const practiced = nodeQuestions.filter((q) => Boolean(state.schedules[q.id])).length;
                      const isGenerating = generatingNodeId === node.id;

                      return (
                        <div
                          key={node.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <button
                              type="button"
                              onClick={() => onToggleNode(node.id)}
                              aria-label={`切换完成状态：${node.stepCode} ${node.title}`}
                              className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer"
                              style={{
                                backgroundColor: checked ? 'var(--accent-cobalt)' : 'var(--bg-surface)',
                                borderColor: checked ? 'var(--accent-cobalt)' : 'var(--border-strong)',
                                color: '#FFFFFF',
                              }}
                            >
                              {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className="rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums"
                                  style={{
                                    backgroundColor: 'var(--bg-subtle)',
                                    color: 'var(--ink-secondary)',
                                  }}
                                >
                                  {node.stepCode}
                                </span>
                                <span
                                  className="text-sm font-semibold"
                                  style={{ color: 'var(--ink-primary)' }}
                                >
                                  {node.title}
                                </span>
                                <span
                                  className="rounded px-1.5 py-0.5 text-[11px] font-medium"
                                  style={{
                                    backgroundColor: 'var(--accent-cobalt-soft)',
                                    color: 'var(--accent-cobalt)',
                                  }}
                                >
                                  {node.stageTag}
                                </span>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                                {node.companionSummary}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pl-8 sm:pl-0 shrink-0">
                            {!checked && (
                              <button
                                type="button"
                                onClick={() => onMarkUpToNode(node.id)}
                                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
                                style={{
                                  borderColor: 'var(--border-hairline)',
                                  color: 'var(--ink-muted)',
                                }}
                                title="一键把从 0.1 到本步骤为止的全部进度都标记为已学"
                              >
                                <CheckCheck className="h-3 w-3" />
                                <span>学到这里</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onOpenNote(node.obsidianRef.file, node.obsidianRef.section)}
                              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-85"
                              style={{
                                borderColor: 'var(--border-strong)',
                                color: 'var(--ink-secondary)',
                              }}
                              title={`查看伴读笔记：${node.obsidianRef.file}`}
                            >
                              <BookOpen className="h-3 w-3" />
                              <span>笔记</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleAiExpand(node)}
                              disabled={isGenerating}
                              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-85 disabled:opacity-50"
                              style={{
                                borderColor: 'var(--border-strong)',
                                color: 'var(--ink-secondary)',
                              }}
                              title="用你自己的 AI Key 针对本步考点实时加出 5 道新题"
                            >
                              {isGenerating ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Sparkles className="h-3 w-3" style={{ color: 'var(--accent-cobalt)' }} />
                              )}
                              <span>{isGenerating ? '出题中' : 'AI +5'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const res = buildStudyQueue({
                                  questions,
                                  completedNodeIds: state.completedNodeIds,
                                  schedules: state.schedules,
                                  limit: nodeQuestions.length,
                                  quickTapOnly: state.settings.quickTapOnly,
                                  nodeId: node.id,
                                });
                                if (res.queue.length > 0) {
                                  onDrillNode(node.id, `${node.stepCode} · ${node.title}`, res.queue);
                                }
                              }}
                              disabled={nodeQuestions.length === 0}
                              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white cursor-pointer hover:opacity-90 disabled:opacity-40"
                              style={{ backgroundColor: 'var(--accent-cobalt)' }}
                            >
                              <Play className="h-3 w-3 fill-current" />
                              <span>
                                单刷 ({practiced}/{nodeQuestions.length})
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
