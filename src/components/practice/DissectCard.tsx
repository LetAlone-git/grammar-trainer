import type { DissectQuestion } from '../../types/grammar';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

interface DissectCardProps {
  question: DissectQuestion;
  selectedIndex: number | null;
  submitted: boolean;
  onSelect: (index: number) => void;
}

export function DissectCard({
  question,
  selectedIndex,
  submitted,
  onSelect,
}: DissectCardProps) {
  const focusIdx = question.sentence.indexOf(question.focusText);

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
          {focusIdx >= 0 ? (
            <>
              {question.sentence.slice(0, focusIdx)}
              <mark
                className="rounded px-1.5 py-0.5 font-medium"
                style={{
                  backgroundColor: 'var(--accent-cobalt-soft)',
                  color: 'var(--accent-cobalt)',
                  borderBottom: '2px solid var(--accent-cobalt)',
                }}
              >
                {question.focusText}
              </mark>
              {question.sentence.slice(focusIdx + question.focusText.length)}
            </>
          ) : (
            question.sentence
          )}
        </p>
      </div>

      <div className="space-y-2.5">
        {question.options.map((opt, idx) => {
          const isSelected = selectedIndex === idx;
          const isCorrectOpt = idx === question.correctIndex;

          let bg = 'var(--bg-surface)';
          let border = 'var(--border-hairline)';
          let badgeBg = 'var(--bg-subtle)';
          let badgeColor = 'var(--ink-secondary)';

          if (submitted) {
            if (isCorrectOpt) {
              bg = 'var(--semantic-ok-soft)';
              border = 'var(--semantic-ok)';
              badgeBg = 'var(--semantic-ok)';
              badgeColor = '#FFFFFF';
            } else if (isSelected && !isCorrectOpt) {
              bg = 'var(--semantic-err-soft)';
              border = 'var(--semantic-err)';
              badgeBg = 'var(--semantic-err)';
              badgeColor = '#FFFFFF';
            }
          } else if (isSelected) {
            bg = 'var(--accent-cobalt-soft)';
            border = 'var(--accent-cobalt)';
            badgeBg = 'var(--accent-cobalt)';
            badgeColor = '#FFFFFF';
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={submitted}
              onClick={() => onSelect(idx)}
              className="w-full rounded-xl border px-4 py-3 text-left transition-colors flex items-center gap-3.5 cursor-pointer disabled:cursor-default"
              style={{ backgroundColor: bg, borderColor: border }}
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold"
                style={{ backgroundColor: badgeBg, color: badgeColor }}
              >
                {LETTERS[idx]}
              </span>
              <span className="text-sm sm:text-base" style={{ color: 'var(--ink-primary)' }}>
                {opt}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
