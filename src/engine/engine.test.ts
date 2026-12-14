import { describe, expect, it } from 'vitest';
import { buildStudyQueue, isActiveMistake, isClearedMistake, updateSchedule } from './scheduler';
import { gradeCloze, gradeSelection } from './grader';
import { isSyncConfigured, mergeStates } from '../storage/supabaseSync';
import { createInitialState, resetLearningProgress } from '../storage/db';
import { parseObsidianRoadmapProgress } from '../utils/obsidianRoadmapSync';
import { validateGeneratedQuestions } from './aiGenerator';
import { NODE_MAP } from '../data/roadmap';
import type { ClozeQuestion, Question } from '../types/grammar';

const sampleCloze: ClozeQuestion = {
  id: 'TEST-1',
  unitId: 'U0',
  nodeId: 'U0-S1',
  type: 'cloze',
  difficulty: 1,
  mobileQuickTap: false,
  tags: ['test'],
  prompt: 'Fill in',
  sentence: 'She ___ home.',
  answer: "doesn't go",
  acceptedAnswers: ['does not go'],
  explanation: { rule: 'r', analysis: 'a', pitfall: 'p' },
  grammarCard: { title: 't', formula: 'f', keyPoints: ['k'] },
  obsidianRef: { file: '01-全词类全景、术语双轨对照与词典语法读法', section: '§1' },
};

const sampleChoice: Question = {
  id: 'TEST-2',
  unitId: 'U5',
  nodeId: 'U5-S1',
  type: 'single-choice',
  difficulty: 2,
  mobileQuickTap: true,
  tags: ['test'],
  prompt: 'Choose',
  sentence: 'I wonder ___ he will come.',
  options: ['whether', 'that', 'what', 'which'],
  correctIndex: 0,
  explanation: { rule: 'r', analysis: 'a', pitfall: 'p' },
  grammarCard: { title: 't', formula: 'f', keyPoints: ['k'] },
  obsidianRef: { file: 'B2-中级教程盲区补强', section: 'Ch.2' },
};

describe('SM-2 scheduler & mistake clinic', () => {
  it('grows intervals on good/easy and resets on again', () => {
    const t0 = 1_700_000_000_000;
    const s1 = updateSchedule(undefined, 'Q1', 'good', t0);
    expect(s1.intervalDays).toBe(1);
    expect(s1.reps).toBe(1);

    const s2 = updateSchedule(s1, 'Q1', 'good', t0);
    expect(s2.intervalDays).toBe(3);

    const s3 = updateSchedule(s2, 'Q1', 'good', t0);
    expect(s3.intervalDays).toBe(7);

    const sWrong = updateSchedule(s3, 'Q1', 'again', t0);
    expect(sWrong.lapses).toBe(1);
    expect(sWrong.reps).toBe(0);
    expect(isActiveMistake(sWrong)).toBe(true);

    const sRecover1 = updateSchedule(sWrong, 'Q1', 'good', t0);
    expect(isActiveMistake(sRecover1)).toBe(true);

    const sRecover2 = updateSchedule(sRecover1, 'Q1', 'good', t0);
    expect(isActiveMistake(sRecover2)).toBe(false);
    expect(isClearedMistake(sRecover2)).toBe(true);
  });

  it('strictly gates questions to completedNodeIds and supports quickTapOnly', () => {
    const res1 = buildStudyQueue({
      questions: [sampleCloze, sampleChoice],
      completedNodeIds: ['U0-S1'],
      schedules: {},
      limit: 20,
    });
    expect(res1.queue.map((q) => q.id)).toEqual(['TEST-1']);

    const resQuick = buildStudyQueue({
      questions: [sampleCloze, sampleChoice],
      completedNodeIds: ['U0-S1', 'U5-S1'],
      schedules: {},
      limit: 20,
      quickTapOnly: true,
    });
    expect(resQuick.queue.map((q) => q.id)).toEqual(['TEST-2']);
  });
});

describe('grader, Obsidian roadmap parser, AI validator & cloud merge', () => {
  it('normalizes cloze input tolerantly', () => {
    expect(gradeCloze(sampleCloze, "  Doesn’t   go. ").isCorrect).toBe(true);
    expect(gradeCloze(sampleCloze, 'DOES NOT GO').isCorrect).toBe(true);
    expect(gradeCloze(sampleCloze, "don't go").isCorrect).toBe(false);
    expect(gradeSelection(sampleChoice, 0)).toBe(true);
    expect(gradeSelection(sampleChoice, 1)).toBe(false);
  });

  it('parses checked lines from 00-总伴读路线图.md accurately', () => {
    const md = `
- [x] **原书学习**：精读 **Chapter 2 限定词（一）：冠词（2.1–2.9）**。
- [ ] **原书学习**：精读 **Chapter 3 限定词（二）：数量限定词与个体限定词（3.1–3.10）**。
  - [x] **\`04-副词\` 初读（止步 §3 末）**：[[04-副词#1. 副词]]
`;
    const res = parseObsidianRoadmapProgress(md);
    expect(res.matchedNodeIds).toContain('U1-S1');
    expect(res.matchedNodeIds).toContain('U1-S5');
    expect(res.matchedNodeIds).not.toContain('U1-S2');
  });

  it('validates AI generated question schema and rejects malformed items', () => {
    const node = NODE_MAP['U1-S1'];
    const valid = validateGeneratedQuestions(
      [
        {
          type: 'single-choice',
          difficulty: 1,
          tags: ['冠词'],
          prompt: '选择正确冠词',
          sentence: 'She is ___ honest engineer.',
          options: ['a', 'an', 'the', '/'],
          correctIndex: 1,
          explanation: { rule: '按音素选a/an', analysis: 'honest首音为元音', pitfall: '不要看字母h' },
          grammarCard: { title: 'a/an', formula: '元音音素用an', keyPoints: ['an hour', 'an honest person'] },
        },
        {
          type: 'cloze',
          sentence: 'Missing blank sentence',
          answer: 'a',
          explanation: { rule: 'r', analysis: 'a', pitfall: 'p' },
        },
      ],
      node,
    );
    expect(valid.length).toBe(1);
    expect(valid[0].nodeId).toBe('U1-S1');
    expect(valid[0].isAiGenerated).toBe(true);
  });

  it('merges local and remote states cleanly including customQuestions', () => {
    const local = createInitialState();
    expect(local.completedNodeIds).toEqual([]);
    local.schedules['Q1'] = updateSchedule(undefined, 'Q1', 'good', 1000);
    const merged = mergeStates(local, {
      completedNodeIds: ['U0-S1', 'U1-S1'],
      nodeUpdatedAt: { 'U0-S1': 2000, 'U1-S1': 3000 },
      schedules: {
        Q1: updateSchedule(undefined, 'Q1', 'again', 5000),
      },
      dailyLogs: { '2026-12-13': { date: '2026-12-13', total: 12, correct: 10 } },
      customQuestions: [sampleChoice],
    });
    expect(merged.completedNodeIds).toContain('U1-S1');
    expect(merged.schedules['Q1'].lastResult).toBe('wrong');
    expect(merged.customQuestions.length).toBe(1);
  });

  it('resets learning progress and schedules while preserving settings', () => {
    const state = createInitialState();
    state.completedNodeIds = ['U0-S1', 'U1-S1'];
    state.nodeUpdatedAt = { 'U0-S1': 1000, 'U1-S1': 2000 };
    state.schedules['Q1'] = updateSchedule(undefined, 'Q1', 'again', 3000);
    state.dailyLogs['2026-12-14'] = { date: '2026-12-14', total: 5, correct: 4 };
    state.customQuestions = [sampleChoice];
    state.lastSyncedAt = 9999;
    state.settings = {
      ...state.settings,
      dailyGoal: 30,
      theme: 'dark',
      aiApiKey: 'secret-key',
      supabaseUrl: 'https://example.supabase.co',
    };

    const resetKeepAi = resetLearningProgress(state);
    expect(resetKeepAi.completedNodeIds).toEqual([]);
    expect(resetKeepAi.nodeUpdatedAt).toEqual({});
    expect(resetKeepAi.schedules).toEqual({});
    expect(resetKeepAi.dailyLogs).toEqual({});
    expect(resetKeepAi.lastSyncedAt).toBeNull();
    expect(resetKeepAi.customQuestions).toEqual([sampleChoice]);
    expect(resetKeepAi.settings.dailyGoal).toBe(30);
    expect(resetKeepAi.settings.theme).toBe('dark');
    expect(resetKeepAi.settings.aiApiKey).toBe('secret-key');
    expect(resetKeepAi.settings.supabaseUrl).toBe('https://example.supabase.co');

    const resetWithAi = resetLearningProgress(state, { clearCustomQuestions: true });
    expect(resetWithAi.customQuestions).toEqual([]);
    expect(resetWithAi.settings.aiApiKey).toBe('secret-key');
  });

  it('prevents stale pre-reset data from resurrecting after a remote reset', () => {
    const stalePhone = createInitialState();
    stalePhone.completedNodeIds = ['U0-S1', 'U1-S1'];
    stalePhone.nodeUpdatedAt = { 'U0-S1': 1000, 'U1-S1': 1500 };
    stalePhone.schedules['Q1'] = updateSchedule(undefined, 'Q1', 'good', 1500);
    stalePhone.dailyLogs['2026-12-14'] = { date: '2026-12-14', total: 8, correct: 7 };

    const mergedAfterReset = mergeStates(stalePhone, {
      completedNodeIds: [],
      nodeUpdatedAt: {},
      schedules: {},
      dailyLogs: {},
      resetAt: 2000,
    });
    expect(mergedAfterReset.completedNodeIds).toEqual([]);
    expect(mergedAfterReset.schedules).toEqual({});
    expect(mergedAfterReset.dailyLogs).toEqual({});
    expect(mergedAfterReset.resetAt).toBe(2000);

    // Post-reset progress strictly newer than resetAt survives
    const afterNewStudy = mergeStates(mergedAfterReset, {
      completedNodeIds: ['U0-S1'],
      nodeUpdatedAt: { 'U0-S1': 3000 },
      schedules: { Q2: updateSchedule(undefined, 'Q2', 'good', 3000) },
      dailyLogs: { '2026-12-14': { date: '2026-12-14', total: 1, correct: 1 } },
      resetAt: 2000,
    });
    expect(afterNewStudy.completedNodeIds).toEqual(['U0-S1']);
    expect(afterNewStudy.schedules['Q2']).toBeDefined();
    expect(afterNewStudy.dailyLogs['2026-12-14'].total).toBe(1);
  });

  it('detects complete Supabase sync configuration', () => {
    const s = createInitialState().settings;
    expect(isSyncConfigured(s)).toBe(false);
    expect(
      isSyncConfigured({
        ...s,
        supabaseUrl: 'https://abc.supabase.co',
        supabaseAnonKey: 'anon',
        syncProfileId: 'me',
        syncPasscode: 'long-secret-pass',
      }),
    ).toBe(true);
  });

  it('supports book-level balanced quizzes, starredOnly filter, and star/delete sync merge', () => {
    const qBookU0: Question = { ...sampleCloze, id: 'B-U0', unitId: 'U0', nodeId: 'U0-S1' };
    const qBookU1: Question = { ...sampleChoice, id: 'B-U1', unitId: 'U1', nodeId: 'U1-S1' };
    const qBookInter: Question = { ...sampleChoice, id: 'B-U5', unitId: 'U5', nodeId: 'U5-S1' };

    const bookRes = buildStudyQueue({
      questions: [qBookU0, qBookU1, qBookInter],
      completedNodeIds: [],
      schedules: {},
      limit: 10,
      book: 'beginner',
    });
    expect(bookRes.queue.map((q) => q.id)).toEqual(['B-U0', 'B-U1']);

    const starRes = buildStudyQueue({
      questions: [qBookU0, qBookU1, qBookInter],
      completedNodeIds: [],
      schedules: {},
      limit: 10,
      starredIds: new Set(['B-U5']),
      starredOnly: true,
    });
    expect(starRes.queue.map((q) => q.id)).toEqual(['B-U5']);

    const local = createInitialState();
    local.starredQuestionIds = ['B-U0'];
    local.starUpdatedAt = { 'B-U0': 2000, 'B-U1': 3000 };
    local.customQuestions = [qBookU1];
    local.deletedCustomIds = ['B-U5'];

    const merged = mergeStates(local, {
      completedNodeIds: [],
      nodeUpdatedAt: {},
      schedules: {},
      dailyLogs: {},
      customQuestions: [qBookU1, qBookInter],
      starredQuestionIds: ['B-U1'],
      starUpdatedAt: { 'B-U0': 1000, 'B-U1': 1500 },
    });
    expect(merged.starredQuestionIds).toEqual(['B-U0']);
    expect(merged.customQuestions.map((q) => q.id)).toEqual(['B-U1']);
    expect(merged.deletedCustomIds).toContain('B-U5');
  });
});
