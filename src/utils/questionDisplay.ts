import type { Question, QuestionType } from '../types/grammar';

export const TYPE_LABELS: Record<QuestionType, string> = {
  'single-choice': '单选精辨',
  cloze: '语境填空',
  'error-spot': '病句挑错',
  dissect: '结构拆解',
};

export function getCorrectDisplay(q: Question): string {
  if (q.type === 'single-choice') return q.options[q.correctIndex];
  if (q.type === 'dissect') return q.options[q.correctIndex];
  if (q.type === 'cloze') return q.answer;
  return `${q.segments[q.errorIndex]} → ${q.correction}`;
}
