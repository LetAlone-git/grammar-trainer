export type BookLevel = 'beginner' | 'intermediate' | 'advanced';

export type QuestionType = 'single-choice' | 'cloze' | 'error-spot' | 'dissect';

export type Difficulty = 1 | 2 | 3;

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface CompanionRef {
  /** Companion note basename without .md, e.g. "12-句子成分全景、基本句型、主补宾补与状语落点" */
  file: string;
  /** Concise section label for display */
  section: string;
}

export interface GrammarCard {
  title: string;
  formula: string;
  keyPoints: string[];
}

export interface QuestionExplanation {
  /** One-sentence core grammar rule */
  rule: string;
  /** Detailed breakdown of options / transformation */
  analysis: string;
  /** Common Chinese-English pitfall or exam trap */
  pitfall: string;
}

interface BaseQuestion {
  id: string;
  unitId: string;
  nodeId: string;
  type: QuestionType;
  difficulty: Difficulty;
  /** True if answerable by tapping without typing (used by Mobile Quick-Tap mode) */
  mobileQuickTap: boolean;
  /** True if dynamically generated via AI drill */
  isAiGenerated?: boolean;
  tags: string[];
  prompt: string;
  sentence: string;
  explanation: QuestionExplanation;
  grammarCard: GrammarCard;
  obsidianRef: CompanionRef;
}

export interface SingleChoiceQuestion extends BaseQuestion {
  type: 'single-choice';
  options: [string, string, string, string];
  correctIndex: number;
}

export interface ClozeQuestion extends BaseQuestion {
  type: 'cloze';
  blankHint?: string;
  answer: string;
  acceptedAnswers: string[];
}

export interface ErrorSpotQuestion extends BaseQuestion {
  type: 'error-spot';
  segments: [string, string, string, string];
  errorIndex: number;
  correction: string;
}

export interface DissectQuestion extends BaseQuestion {
  type: 'dissect';
  focusText: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export type Question =
  | SingleChoiceQuestion
  | ClozeQuestion
  | ErrorSpotQuestion
  | DissectQuestion;

export interface RoadmapNode {
  id: string;
  /** Display code matching unit & step, e.g. "1.1", "1.2" */
  stepCode: string;
  unitId: string;
  book: BookLevel;
  order: number;
  /** Exact step title aligned 1:1 to 00-总伴读路线图.md */
  title: string;
  bookRef: string;
  companionSummary: string;
  stageTag: '原书+盲区' | '初读' | '二刷' | '三刷' | '全篇';
  /** Target static question count for this atomic step */
  targetQuestions: number;
  /** Substrings used to match checked lines (`- [x]`) in 00-总伴读路线图.md */
  roadmapMatchKeywords: string[];
  obsidianRef: CompanionRef;
}

export interface RoadmapUnit {
  id: string;
  book: BookLevel;
  order: number;
  title: string;
  subtitle: string;
  estimatedWeek: string;
}

export interface CardSchedule {
  questionId: string;
  status: 'learning' | 'review' | 'mastered';
  dueAt: number;
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
  consecutiveCorrect: number;
  lastResult: 'correct' | 'wrong';
  updatedAt: number;
}

export interface DailyActivity {
  date: string;
  total: number;
  correct: number;
}

export interface UserSettings {
  dailyGoal: number;
  quickTapOnly: boolean;
  theme: 'light' | 'dark' | 'system';
  autoSync: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
  syncProfileId: string;
  syncPasscode: string;
  aiProvider: 'gemini' | 'openai-compatible';
  aiApiKey: string;
  aiBaseUrl: string;
  aiModel: string;
}

export interface UserState {
  version: number;
  completedNodeIds: string[];
  nodeUpdatedAt: Record<string, number>;
  schedules: Record<string, CardSchedule>;
  dailyLogs: Record<string, DailyActivity>;
  customQuestions: Question[];
  deletedCustomIds?: string[];
  starredQuestionIds: string[];
  starUpdatedAt: Record<string, number>;
  settings: UserSettings;
  lastSyncedAt: number | null;
  resetAt?: number;
}
