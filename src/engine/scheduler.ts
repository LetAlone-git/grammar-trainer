import type { BookLevel, CardSchedule, Question, QuestionType, ReviewRating } from '../types/grammar';
import { NODE_MAP } from '../data/roadmap';

const DAY_MS = 24 * 60 * 60 * 1000;

export function getLocalDateKey(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * SM-2 inspired spaced-repetition scheduler tuned for grammar retention.
 * - 'again' (wrong): resets reps, records a lapse, schedules next review in 1 day (and caller can re-queue in session).
 * - 'hard': modest interval growth (1.2x or 1 day on first pass), slight ease decrease.
 * - 'good': standard growth 1d -> 3d -> 7d -> round(interval * ease).
 * - 'easy': fast-track growth 4d -> round(interval * ease * 1.35) with ease boost.
 */
export function updateSchedule(
  prev: CardSchedule | undefined,
  questionId: string,
  rating: ReviewRating,
  now = Date.now(),
): CardSchedule {
  const baseEase = prev?.ease ?? 2.5;
  const prevReps = prev?.reps ?? 0;
  const prevInterval = prev?.intervalDays ?? 0;
  const prevLapses = prev?.lapses ?? 0;
  const prevConsecutive = prev?.consecutiveCorrect ?? 0;

  if (rating === 'again') {
    const ease = Math.max(1.3, Number((baseEase - 0.2).toFixed(2)));
    return {
      questionId,
      status: 'learning',
      dueAt: now + DAY_MS,
      intervalDays: 1,
      ease,
      reps: 0,
      lapses: prevLapses + 1,
      consecutiveCorrect: 0,
      lastResult: 'wrong',
      updatedAt: now,
    };
  }

  let intervalDays: number;
  let ease = baseEase;
  const reps = prevReps + 1;

  if (rating === 'hard') {
    ease = Math.max(1.3, Number((baseEase - 0.12).toFixed(2)));
    intervalDays = prevReps === 0 ? 1 : Math.max(2, Math.round(prevInterval * 1.25));
  } else if (rating === 'good') {
    if (reps === 1) intervalDays = 1;
    else if (reps === 2) intervalDays = 3;
    else if (reps === 3) intervalDays = 7;
    else intervalDays = Math.min(90, Math.round(prevInterval * ease));
  } else {
    // easy
    ease = Math.min(3.0, Number((baseEase + 0.15).toFixed(2)));
    if (reps === 1) intervalDays = 4;
    else if (reps === 2) intervalDays = 9;
    else intervalDays = Math.min(120, Math.round(prevInterval * ease * 1.3));
  }

  const consecutiveCorrect = prevConsecutive + 1;
  const status: CardSchedule['status'] =
    intervalDays >= 14 && consecutiveCorrect >= 3 ? 'mastered' : 'review';

  return {
    questionId,
    status,
    dueAt: now + intervalDays * DAY_MS,
    intervalDays,
    ease,
    reps,
    lapses: prevLapses,
    consecutiveCorrect,
    lastResult: 'correct',
    updatedAt: now,
  };
}

/** True if a question belongs in the Active Mistake Clinic (wrong before, not yet cleared twice in a row). */
export function isActiveMistake(schedule: CardSchedule | undefined): boolean {
  if (!schedule) return false;
  return schedule.lapses > 0 && schedule.consecutiveCorrect < 2;
}

/** True if a previously missed question has now been cleared (2+ consecutive correct). */
export function isClearedMistake(schedule: CardSchedule | undefined): boolean {
  if (!schedule) return false;
  return schedule.lapses > 0 && schedule.consecutiveCorrect >= 2;
}

export interface QueueOptions {
  questions: Question[];
  completedNodeIds: string[];
  schedules: Record<string, CardSchedule>;
  limit: number;
  quickTapOnly?: boolean;
  unitId?: string;
  book?: BookLevel;
  nodeId?: string;
  questionTypes?: QuestionType[];
  starredIds?: Set<string>;
  starredOnly?: boolean;
  mistakesOnly?: boolean;
  now?: number;
}

export interface StudyQueueResult {
  queue: Question[];
  dueMistakesCount: number;
  dueReviewCount: number;
  newUnlockedCount: number;
  totalUnlockedCount: number;
}

/**
 * Builds a progress-gated study queue:
 * - Strictly excludes questions whose nodeId is not in completedNodeIds (unless unitId/nodeId explicitly requested).
 * - Orders: 1) Due active mistakes -> 2) Due normal reviews -> 3) Unseen newly unlocked questions.
 */
export function buildStudyQueue(opts: QueueOptions): StudyQueueResult {
  const now = opts.now ?? Date.now();
  const completedSet = new Set(opts.completedNodeIds);

  let pool = opts.questions.filter((q) => {
    if (opts.nodeId) return q.nodeId === opts.nodeId;
    if (opts.unitId) return q.unitId === opts.unitId;
    if (opts.book) return NODE_MAP[q.nodeId]?.book === opts.book;
    if (opts.starredOnly) return opts.starredIds?.has(q.id) ?? false;
    if (opts.mistakesOnly) return isActiveMistake(opts.schedules[q.id]);
    return completedSet.has(q.nodeId);
  });

  if (opts.questionTypes && opts.questionTypes.length > 0) {
    const typeSet = new Set(opts.questionTypes);
    pool = pool.filter((q) => typeSet.has(q.type));
  }

  if (opts.quickTapOnly) {
    pool = pool.filter((q) => q.mobileQuickTap);
  }

  if (opts.mistakesOnly) {
    // Sort active mistakes: highest lapses first, then oldest dueAt
    const sorted = [...pool].sort((a, b) => {
      const sa = opts.schedules[a.id];
      const sb = opts.schedules[b.id];
      const lapseDiff = (sb?.lapses ?? 0) - (sa?.lapses ?? 0);
      if (lapseDiff !== 0) return lapseDiff;
      return (sa?.dueAt ?? 0) - (sb?.dueAt ?? 0);
    });
    return {
      queue: sorted.slice(0, opts.limit),
      dueMistakesCount: sorted.length,
      dueReviewCount: 0,
      newUnlockedCount: 0,
      totalUnlockedCount: sorted.length,
    };
  }

  const dueMistakes: Question[] = [];
  const dueReviews: Question[] = [];
  const unseen: Question[] = [];
  const upcoming: Question[] = [];

  for (const q of pool) {
    const s = opts.schedules[q.id];
    if (!s) {
      unseen.push(q);
    } else if (s.dueAt <= now) {
      if (isActiveMistake(s)) dueMistakes.push(q);
      else dueReviews.push(q);
    } else {
      upcoming.push(q);
    }
  }

  dueMistakes.sort((a, b) => {
    const sa = opts.schedules[a.id]!;
    const sb = opts.schedules[b.id]!;
    return sb.lapses - sa.lapses || sa.dueAt - sb.dueAt;
  });

  dueReviews.sort((a, b) => opts.schedules[a.id]!.dueAt - opts.schedules[b.id]!.dueAt);

  // For explicit node/unit/book/starred drills, allow upcoming items and balance across units when drilling a book
  let combined: Question[];
  if (opts.book) {
    const prioritized = [
      ...dueMistakes,
      ...unseen,
      ...dueReviews,
      ...upcoming.sort((a, b) => opts.schedules[a.id]!.dueAt - opts.schedules[b.id]!.dueAt),
    ];
    // Interleave across units in the book so a book mock exam covers every unit fairly
    const byUnit = new Map<string, Question[]>();
    for (const q of prioritized) {
      const list = byUnit.get(q.unitId) ?? [];
      list.push(q);
      byUnit.set(q.unitId, list);
    }
    const unitQueues = Array.from(byUnit.values());
    const interleaved: Question[] = [];
    let round = 0;
    while (interleaved.length < opts.limit) {
      let pushed = false;
      for (const uq of unitQueues) {
        if (round < uq.length) {
          interleaved.push(uq[round]!);
          pushed = true;
          if (interleaved.length >= opts.limit) break;
        }
      }
      if (!pushed) break;
      round++;
    }
    combined = interleaved;
  } else if (opts.nodeId || opts.unitId || opts.starredOnly) {
    combined = [
      ...dueMistakes,
      ...unseen,
      ...dueReviews,
      ...upcoming.sort((a, b) => opts.schedules[a.id]!.dueAt - opts.schedules[b.id]!.dueAt),
    ];
  } else {
    combined = [...dueMistakes, ...dueReviews, ...unseen];
  }

  return {
    queue: combined.slice(0, opts.limit),
    dueMistakesCount: dueMistakes.length,
    dueReviewCount: dueReviews.length,
    newUnlockedCount: unseen.length,
    totalUnlockedCount: pool.length,
  };
}
