import { useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, ChevronDown, ChevronUp, XCircle } from 'lucide-react';
import type { CardSchedule, Question, ReviewRating } from '../../types/grammar';
import { updateSchedule } from '../../engine/scheduler';

interface ExplanationPanelProps {
  question: Question;
  isCorrect: boolean;
  correctDisplay: string;
  prevSchedule?: CardSchedule;
  onRateAndNext: (rating: ReviewRating) => void;
  onOpenNote: (file: string, section?: string) => void;
}

export function ExplanationPanel({
  question,
  isCorrect,
  correctDisplay,
  prevSchedule,
  onRateAndNext,
  onOpenNote,
}: ExplanationPanelProps) {
  const [showCard, setShowCard] = useState(false);

  const hardPreview = updateSchedule(prevSchedule, question.id, 'hard').intervalDays;
  const goodPreview = updateSchedule(prevSchedule, question.id, 'good').intervalDays;
  const easyPreview = updateSchedule(prevSchedule, question.id, 'easy').intervalDays;

  return (
    <div className="mt-5 animate-reveal space-y-4">
      {/* Verdict header */}
      <div
        className="rounded-xl border px-4 py-3.5"
        style={{
          backgroundColor: isCorrect ? 'var(--semantic-ok-soft)' : 'var(--semantic-err-soft)',
          borderColor: isCorrect ? 'var(--semantic-ok)' : 'var(--semantic-err)',
        }}
      >
        <div className="flex items-start gap-2.5">
          {isCorrect ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--semantic-ok)' }} />
          ) : (
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--semantic-err)' }} />
          )}
          <div className="min-w-0 flex-1">
            <p
              className="text-sm font-semibold"
              style={{ color: isCorrect ? 'var(--semantic-ok)' : 'var(--semantic-err)' }}
            >
              {isCorrect ? '回答正确' : '这道题踩坑了 · 已加入错题诊所'}
            </p>
            <p className="mt-1 text-sm" style={{ color: 'var(--ink-primary)' }}>
              正确答案：<span className="font-editorial font-semibold">{correctDisplay}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Explanation breakdown */}
      <div className="surface-card rounded-xl p-4 sm:p-5 space-y-3.5">
        <div>
          <p className="text-xs font-semibold" style={{ color: 'var(--accent-cobalt)' }}>
            核心规则
          </p>
          <p className="mt-1 text-sm font-medium leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
            {question.explanation.rule}
          </p>
        </div>

        <div className="border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <p className="text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
            逐项解析
          </p>
          <p className="mt-1 text-sm leading-relaxed whitespace-pre-line" style={{ color: 'var(--ink-secondary)' }}>
            {question.explanation.analysis}
          </p>
        </div>

        <div
          className="rounded-lg border px-3.5 py-2.5 flex items-start gap-2"
          style={{
            backgroundColor: 'var(--semantic-warn-soft)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--semantic-warn)' }} />
          <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
            <span className="font-semibold" style={{ color: 'var(--semantic-warn)' }}>避坑提示：</span>
            {question.explanation.pitfall}
          </p>
        </div>

        {/* Collapsible built-in grammar card + plain companion text reference */}
        <div className="border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <button
            type="button"
            onClick={() => setShowCard((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            style={{ color: 'var(--accent-cobalt)' }}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{showCard ? '收起规则速览卡' : `展开规则速览卡：${question.grammarCard.title}`}</span>
            {showCard ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          <div className="mt-1.5">
            <button
              type="button"
              onClick={() => onOpenNote(question.obsidianRef.file, question.obsidianRef.section)}
              className="inline-flex items-center gap-1 text-xs font-medium underline underline-offset-2 cursor-pointer hover:opacity-80"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <span>
                查看伴读笔记：{question.obsidianRef.file} · {question.obsidianRef.section}
              </span>
            </button>
          </div>

          {showCard && (
            <div
              className="mt-3 rounded-lg border p-3.5 space-y-2 animate-reveal"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                {question.grammarCard.title}
              </p>
              <p className="font-editorial text-sm font-medium" style={{ color: 'var(--accent-cobalt)' }}>
                {question.grammarCard.formula}
              </p>
              <ul className="space-y-1 text-xs leading-relaxed list-disc pl-4" style={{ color: 'var(--ink-secondary)' }}>
                {question.grammarCard.keyPoints.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Spaced-repetition action buttons */}
      <div className="pt-1">
        {isCorrect ? (
          <div className="space-y-2">
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              按掌握程度安排下次复习（按 Enter 默认「掌握良好」）：
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onRateAndNext('hard')}
                className="rounded-xl border px-3 py-2.5 text-center transition-colors cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              >
                <div className="text-sm font-semibold">有点悬</div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                  {hardPreview} 天后
                </div>
              </button>

              <button
                type="button"
                onClick={() => onRateAndNext('good')}
                className="rounded-xl px-3 py-2.5 text-center text-white transition-opacity cursor-pointer hover:opacity-95"
                style={{ backgroundColor: 'var(--accent-cobalt)' }}
              >
                <div className="text-sm font-semibold">掌握良好</div>
                <div className="text-xs mt-0.5 opacity-90">{goodPreview} 天后</div>
              </button>

              <button
                type="button"
                onClick={() => onRateAndNext('easy')}
                className="rounded-xl border px-3 py-2.5 text-center transition-colors cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--semantic-ok-soft)',
                  borderColor: 'var(--semantic-ok)',
                  color: 'var(--semantic-ok)',
                }}
              >
                <div className="text-sm font-semibold">太简单</div>
                <div className="text-xs mt-0.5 opacity-85">{easyPreview} 天后</div>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onRateAndNext('again')}
            className="w-full rounded-xl px-4 py-3 text-sm font-semibold text-white transition-opacity cursor-pointer hover:opacity-95"
            style={{ backgroundColor: 'var(--accent-cobalt)' }}
          >
            记下解析，继续下一题（明天自动推回复习 · Enter）
          </button>
        )}
      </div>
    </div>
  );
}
