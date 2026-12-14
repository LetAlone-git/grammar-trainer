import type { ClozeQuestion, Question } from '../types/grammar';

export function normalizeText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.?!,;]+$/g, '')
    .trim();
}

export function gradeCloze(question: ClozeQuestion, userInput: string): {
  isCorrect: boolean;
  normalizedInput: string;
} {
  const normalizedInput = normalizeText(userInput);
  if (!normalizedInput) {
    return { isCorrect: false, normalizedInput };
  }
  const accepted = new Set([
    normalizeText(question.answer),
    ...question.acceptedAnswers.map(normalizeText),
  ]);
  return {
    isCorrect: accepted.has(normalizedInput),
    normalizedInput,
  };
}

export function gradeSelection(question: Question, selectedIndex: number): boolean {
  if (question.type === 'single-choice' || question.type === 'dissect') {
    return selectedIndex === question.correctIndex;
  }
  if (question.type === 'error-spot') {
    return selectedIndex === question.errorIndex;
  }
  return false;
}
