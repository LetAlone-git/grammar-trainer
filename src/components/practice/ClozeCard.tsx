import { useEffect, useRef } from 'react';
import type { ClozeQuestion } from '../../types/grammar';

interface ClozeCardProps {
  question: ClozeQuestion;
  value: string;
  submitted: boolean;
  isCorrect: boolean;
  onChange: (val: string) => void;
  onSubmit: () => void;
}

export function ClozeCard({
  question,
  value,
  submitted,
  isCorrect,
  onChange,
  onSubmit,
}: ClozeCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!submitted) {
      inputRef.current?.focus();
    }
  }, [question.id, submitted]);

  const parts = question.sentence.split('___');

  return (
    <div className="space-y-5">
      <div className="space-y-2.5">
        <p className="text-sm font-medium" style={{ color: 'var(--ink-secondary)' }}>
          {question.prompt}
        </p>
        <p
          className="font-editorial text-xl sm:text-[22px] leading-relaxed"
          style={{ color: 'var(--ink-primary)' }}
        >
          {parts.length > 1 ? (
            <>
              {parts[0]}
              <span
                className="mx-1 inline-block min-w-[5rem] border-b-2 px-2 text-center font-semibold"
                style={{
                  borderColor: submitted
                    ? isCorrect
                      ? 'var(--semantic-ok)'
                      : 'var(--semantic-err)'
                    : 'var(--accent-cobalt)',
                  color: submitted
                    ? isCorrect
                      ? 'var(--semantic-ok)'
                      : 'var(--semantic-err)'
                    : 'var(--accent-cobalt)',
                }}
              >
                {value.trim() || '______'}
              </span>
              {parts.slice(1).join('___')}
            </>
          ) : (
            question.sentence
          )}
        </p>
        {question.blankHint && (
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            填空提示：{question.blankHint}
          </p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!submitted && value.trim()) onSubmit();
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          ref={inputRef}
          type="text"
          disabled={submitted}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="在此输入英文答案（自动容错大小写与空格）"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="font-editorial flex-1 rounded-xl border px-4 py-3 text-base outline-none transition-colors"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: submitted
              ? isCorrect
                ? 'var(--semantic-ok)'
                : 'var(--semantic-err)'
              : 'var(--border-strong)',
            color: 'var(--ink-primary)',
          }}
        />
        {!submitted && (
          <button
            type="submit"
            disabled={!value.trim()}
            className="rounded-xl px-6 py-3 text-sm font-semibold text-white transition-opacity cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{ backgroundColor: 'var(--accent-cobalt)' }}
          >
            核对答案
          </button>
        )}
      </form>
    </div>
  );
}
