import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Sparkles, Star } from 'lucide-react';
import type { CardSchedule, Question, ReviewRating } from '../../types/grammar';
import { NODE_MAP } from '../../data/roadmap';
import { gradeCloze, gradeSelection } from '../../engine/grader';
import { getCorrectDisplay, TYPE_LABELS } from '../../utils/questionDisplay';
import { SingleChoiceCard } from './SingleChoiceCard';
import { ClozeCard } from './ClozeCard';
import { ErrorSpotCard } from './ErrorSpotCard';
import { DissectCard } from './DissectCard';
import { ExplanationPanel } from './ExplanationPanel';

interface PracticeSessionProps {
  title: string;
  initialQueue: Question[];
  schedules: Record<string, CardSchedule>;
  starredIds: Set<string>;
  onToggleStar: (questionId: string) => void;
  onOpenNote: (file: string, section?: string) => void;
  onRecordAnswer: (questionId: string, rating: ReviewRating, isRetry: boolean) => void;
  onExit: () => void;
}

interface SessionItem {
  question: Question;
  isRetry: boolean;
}

export function PracticeSession({
  title,
  initialQueue,
  schedules,
  starredIds,
  onToggleStar,
  onOpenNote,
  onRecordAnswer,
  onExit,
}: PracticeSessionProps) {
  const [items, setItems] = useState<SessionItem[]>(() =>
    initialQueue.map((question) => ({ question, isRetry: false })),
  );
  const [cursor, setCursor] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [clozeInput, setClozeInput] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  const [firstPassTotal, setFirstPassTotal] = useState(0);
  const [firstPassCorrect, setFirstPassCorrect] = useState(0);

  const current = items[cursor];
  const isFinished = cursor >= items.length;

  const resetCardState = () => {
    setSelectedIndex(null);
    setClozeInput('');
    setSubmitted(false);
    setIsCorrect(false);
  };

  const handleSelectOption = useCallback(
    (idx: number) => {
      if (!current || submitted) return;
      setSelectedIndex(idx);
      const ok = gradeSelection(current.question, idx);
      setIsCorrect(ok);
      setSubmitted(true);
      if (!current.isRetry) {
        setFirstPassTotal((n) => n + 1);
        if (ok) setFirstPassCorrect((n) => n + 1);
      }
    },
    [current, submitted],
  );

  const handleSubmitCloze = useCallback(() => {
    if (!current || current.question.type !== 'cloze' || submitted) return;
    const res = gradeCloze(current.question, clozeInput);
    setIsCorrect(res.isCorrect);
    setSubmitted(true);
    if (!current.isRetry) {
      setFirstPassTotal((n) => n + 1);
      if (res.isCorrect) setFirstPassCorrect((n) => n + 1);
    }
  }, [current, clozeInput, submitted]);

  const handleRateAndNext = useCallback(
    (rating: ReviewRating) => {
      if (!current) return;
      onRecordAnswer(current.question.id, rating, current.isRetry);

      if (rating === 'again' && !current.isRetry) {
        setItems((prev) => [...prev, { question: current.question, isRetry: true }]);
      }

      setCursor((c) => c + 1);
      resetCardState();
    },
    [current, onRecordAnswer],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isFinished || !current) return;
      const target = e.target as HTMLElement | null;
      const isTyping = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (!isTyping && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        onToggleStar(current.question.id);
        return;
      }

      if (!submitted && !isTyping && current.question.type !== 'cloze') {
        if (e.key >= '1' && e.key <= '4') {
          e.preventDefault();
          handleSelectOption(Number(e.key) - 1);
        }
      } else if (submitted && e.key === 'Enter') {
        e.preventDefault();
        handleRateAndNext(isCorrect ? 'good' : 'again');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFinished, current, submitted, isCorrect, handleSelectOption, handleRateAndNext, onToggleStar]);

  if (isFinished) {
    const accuracy = firstPassTotal > 0 ? Math.round((firstPassCorrect / firstPassTotal) * 100) : 100;
    return (
      <div className="mx-auto max-w-[640px] py-8 px-4 animate-reveal">
        <div className="surface-card rounded-2xl p-6 sm:p-8 text-center space-y-6">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--semantic-ok-soft)' }}
          >
            <CheckCircle2 className="h-8 w-8" style={{ color: 'var(--semantic-ok)' }} />
          </div>

          <div>
            <h2 className="text-xl font-bold" style={{ color: 'var(--ink-primary)' }}>
              本轮练习已完成
            </h2>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--ink-secondary)' }}>
              {title} · 已根据答题表现更新你的间隔复习排期
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <div className="text-2xl font-bold" style={{ color: 'var(--ink-primary)' }}>
                {firstPassTotal}
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                完成题数
              </div>
            </div>
            <div className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--semantic-ok-soft)' }}>
              <div className="text-2xl font-bold" style={{ color: 'var(--semantic-ok)' }}>
                {accuracy}%
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                首次正确率
              </div>
            </div>
            <div className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--semantic-err-soft)' }}>
              <div className="text-2xl font-bold" style={{ color: 'var(--semantic-err)' }}>
                {firstPassTotal - firstPassCorrect}
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                入错题本
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onExit}
            className="w-full rounded-xl px-5 py-3 text-sm font-semibold text-white cursor-pointer hover:opacity-95"
            style={{ backgroundColor: 'var(--accent-cobalt)' }}
          >
            返回今日复习
          </button>
        </div>
      </div>
    );
  }

  const q = current.question;
  const node = NODE_MAP[q.nodeId];
  const progressPct = Math.round(((cursor + (submitted ? 1 : 0)) / items.length) * 100);

  return (
    <div className="mx-auto max-w-[680px] pb-12">
      {/* Top sticky session bar */}
      <div
        className="sticky top-0 z-10 border-b px-4 py-3 backdrop-blur-sm"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 92%, transparent)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-sm font-medium cursor-pointer hover:opacity-80"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>退出</span>
          </button>

          <div className="text-xs font-medium truncate" style={{ color: 'var(--ink-secondary)' }}>
            {title}
          </div>

          <div className="text-xs font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
            {cursor + 1} / {items.length}
          </div>
        </div>

        <div
          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent-cobalt)' }}
          />
        </div>
      </div>

      {/* Question Card */}
      <div className="px-4 pt-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-md px-2 py-0.5 font-semibold"
              style={{
                backgroundColor: 'var(--accent-cobalt-soft)',
                color: 'var(--accent-cobalt)',
              }}
            >
              {TYPE_LABELS[q.type]}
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
                AI 加练题
              </span>
            )}
            {current.isRetry && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold"
                style={{
                  backgroundColor: 'var(--semantic-warn-soft)',
                  color: 'var(--semantic-warn)',
                }}
              >
                <RotateCcw className="h-3 w-3" />
                本轮错题巩固
              </span>
            )}
            <span style={{ color: 'var(--ink-muted)' }}>
              {node ? `${node.stepCode} · ${node.title}` : q.nodeId}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onToggleStar(q.id)}
            title="收藏本题（快捷键 S）"
            aria-label={starredIds.has(q.id) ? '取消收藏本题' : '收藏本题'}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-85"
            style={{
              borderColor: starredIds.has(q.id) ? 'var(--semantic-warn)' : 'var(--border-hairline)',
              backgroundColor: starredIds.has(q.id) ? 'var(--semantic-warn-soft)' : 'transparent',
              color: starredIds.has(q.id) ? 'var(--semantic-warn)' : 'var(--ink-muted)',
            }}
          >
            <Star className={`h-3.5 w-3.5 ${starredIds.has(q.id) ? 'fill-current' : ''}`} />
            <span>{starredIds.has(q.id) ? '已收藏' : '收藏'}</span>
          </button>
        </div>

        <div className="surface-card rounded-2xl p-5 sm:p-7">
          {q.type === 'single-choice' && (
            <SingleChoiceCard
              question={q}
              selectedIndex={selectedIndex}
              submitted={submitted}
              onSelect={handleSelectOption}
            />
          )}
          {q.type === 'cloze' && (
            <ClozeCard
              question={q}
              value={clozeInput}
              submitted={submitted}
              isCorrect={isCorrect}
              onChange={setClozeInput}
              onSubmit={handleSubmitCloze}
            />
          )}
          {q.type === 'error-spot' && (
            <ErrorSpotCard
              question={q}
              selectedIndex={selectedIndex}
              submitted={submitted}
              onSelect={handleSelectOption}
            />
          )}
          {q.type === 'dissect' && (
            <DissectCard
              question={q}
              selectedIndex={selectedIndex}
              submitted={submitted}
              onSelect={handleSelectOption}
            />
          )}
        </div>

        {submitted && (
          <ExplanationPanel
            question={q}
            isCorrect={isCorrect}
            correctDisplay={getCorrectDisplay(q)}
            prevSchedule={schedules[q.id]}
            onRateAndNext={handleRateAndNext}
            onOpenNote={onOpenNote}
          />
        )}
      </div>
    </div>
  );
}
