import type { ErrorSpotQuestion } from '../../types/grammar';

const LABELS = ['①', '②', '③', '④'] as const;

interface ErrorSpotCardProps {
  question: ErrorSpotQuestion;
  selectedIndex: number | null;
  submitted: boolean;
  onSelect: (index: number) => void;
}

export function ErrorSpotCard({
  question,
  selectedIndex,
  submitted,
  onSelect,
}: ErrorSpotCardProps) {
  return (
    <div className="space-y-5">
      <div className="space-y-2.5">
        <p className="text-sm font-medium" style={{ color: 'var(--ink-secondary)' }}>
          {question.prompt}
        </p>
        <p
          className="font-editorial text-lg sm:text-xl leading-relaxed rounded-xl border p-4"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          {question.sentence}
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
          点击下方包含语法错误的片段：
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {question.segments.map((seg, idx) => {
            const isSelected = selectedIndex === idx;
            const isErrorSeg = idx === question.errorIndex;

            let bg = 'var(--bg-surface)';
            let border = 'var(--border-hairline)';

            if (submitted) {
              if (isErrorSeg) {
                bg = 'var(--semantic-ok-soft)';
                border = 'var(--semantic-ok)';
              } else if (isSelected && !isErrorSeg) {
                bg = 'var(--semantic-err-soft)';
                border = 'var(--semantic-err)';
              }
            } else if (isSelected) {
              bg = 'var(--accent-cobalt-soft)';
              border = 'var(--accent-cobalt)';
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={submitted}
                onClick={() => onSelect(idx)}
                className="rounded-xl border px-4 py-3.5 text-left transition-colors cursor-pointer disabled:cursor-default"
                style={{ backgroundColor: bg, borderColor: border }}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className="text-xs font-semibold mt-1"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {LABELS[idx]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span
                      className={`font-editorial text-base ${
                        submitted && isErrorSeg ? 'line-through opacity-70' : ''
                      }`}
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      {seg}
                    </span>
                    {submitted && isErrorSeg && (
                      <div
                        className="mt-1 font-editorial text-sm font-semibold"
                        style={{ color: 'var(--semantic-ok)' }}
                      >
                        修正：{question.correction}
                      </div>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
