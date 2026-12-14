import type { Question } from '../../types/grammar';
import { UNIT00_QUESTIONS } from './unit00';
import { UNIT01_QUESTIONS } from './unit01';
import { UNIT02_QUESTIONS } from './unit02';
import { UNIT03_QUESTIONS } from './unit03';
import { UNIT04_QUESTIONS } from './unit04';
import { UNIT05A_QUESTIONS } from './unit05a';
import { UNIT05B_QUESTIONS } from './unit05b';
import { UNIT06_QUESTIONS } from './unit06';
import { UNIT07_QUESTIONS } from './unit07';
import { UNIT08_QUESTIONS } from './unit08';
import { UNIT09_QUESTIONS } from './unit09';

export const ALL_QUESTIONS: Question[] = [
  ...UNIT00_QUESTIONS,
  ...UNIT01_QUESTIONS,
  ...UNIT02_QUESTIONS,
  ...UNIT03_QUESTIONS,
  ...UNIT04_QUESTIONS,
  ...UNIT05A_QUESTIONS,
  ...UNIT05B_QUESTIONS,
  ...UNIT06_QUESTIONS,
  ...UNIT07_QUESTIONS,
  ...UNIT08_QUESTIONS,
  ...UNIT09_QUESTIONS,
];

export const QUESTION_MAP: Record<string, Question> = Object.fromEntries(
  ALL_QUESTIONS.map((q) => [q.id, q]),
);
