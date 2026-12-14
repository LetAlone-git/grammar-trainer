import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_QUESTIONS } from './questions';
import { NODE_MAP, ROADMAP_NODES, UNIT_MAP } from './roadmap';

const VAULT_DIR = 'D:\\vault\\我\\语法伴读';

describe('Question Bank 84-step 1:1 full integrity verification', () => {
  it('contains 84 atomic steps and >= 1,100 unique questions hitting every step target', () => {
    expect(ROADMAP_NODES.length).toBe(84);
    expect(ALL_QUESTIONS.length).toBeGreaterThanOrEqual(1100);

    const idSet = new Set<string>();
    const nodeCounts: Record<string, number> = {};

    for (const q of ALL_QUESTIONS) {
      expect(idSet.has(q.id), `Duplicate question ID: ${q.id}`).toBe(false);
      idSet.add(q.id);

      expect(UNIT_MAP[q.unitId], `Invalid unitId on ${q.id}: ${q.unitId}`).toBeDefined();
      expect(NODE_MAP[q.nodeId], `Invalid nodeId on ${q.id}: ${q.nodeId}`).toBeDefined();
      expect(NODE_MAP[q.nodeId].unitId, `Mismatched unitId/nodeId on ${q.id}`).toBe(q.unitId);

      nodeCounts[q.nodeId] = (nodeCounts[q.nodeId] ?? 0) + 1;
    }

    for (const node of ROADMAP_NODES) {
      expect(
        nodeCounts[node.id] ?? 0,
        `Step ${node.stepCode} (${node.id} ${node.title}) has ${nodeCounts[node.id] ?? 0}, expected >= ${node.targetQuestions}`,
      ).toBeGreaterThanOrEqual(node.targetQuestions);
    }
  });

  it('validates every question type fields, explanations, grammarCards, and Companion references', () => {
    const vaultExists = fs.existsSync(VAULT_DIR);

    for (const q of ALL_QUESTIONS) {
      expect(q.prompt.trim().length, `Empty prompt on ${q.id}`).toBeGreaterThan(0);
      expect(q.sentence.trim().length, `Empty sentence on ${q.id}`).toBeGreaterThan(0);
      expect(q.explanation.rule.trim().length, `Empty rule on ${q.id}`).toBeGreaterThan(0);
      expect(q.explanation.analysis.trim().length, `Empty analysis on ${q.id}`).toBeGreaterThan(0);
      expect(q.explanation.pitfall.trim().length, `Empty pitfall on ${q.id}`).toBeGreaterThan(0);
      expect(q.grammarCard.title.trim().length, `Empty grammarCard.title on ${q.id}`).toBeGreaterThan(0);
      expect(q.grammarCard.keyPoints.length, `Empty keyPoints on ${q.id}`).toBeGreaterThan(0);

      if (q.type === 'single-choice') {
        expect(q.options.length, `Options length != 4 on ${q.id}`).toBe(4);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThan(4);
        expect(q.mobileQuickTap, `single-choice should be mobileQuickTap on ${q.id}`).toBe(true);
      } else if (q.type === 'cloze') {
        expect(q.sentence.includes('___'), `Cloze missing ___ on ${q.id}`).toBe(true);
        expect(q.answer.trim().length, `Empty cloze answer on ${q.id}`).toBeGreaterThan(0);
        expect(q.mobileQuickTap, `cloze should have mobileQuickTap=false on ${q.id}`).toBe(false);
      } else if (q.type === 'error-spot') {
        expect(q.segments.length, `Segments length != 4 on ${q.id}`).toBe(4);
        expect(q.errorIndex).toBeGreaterThanOrEqual(0);
        expect(q.errorIndex).toBeLessThan(4);
        expect(q.correction.trim().length, `Empty correction on ${q.id}`).toBeGreaterThan(0);
        expect(q.mobileQuickTap).toBe(true);
      } else if (q.type === 'dissect') {
        expect(q.options.length, `Dissect options != 4 on ${q.id}`).toBe(4);
        expect(q.sentence.includes(q.focusText), `focusText "${q.focusText}" not found in sentence on ${q.id}`).toBe(true);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThan(4);
        expect(q.mobileQuickTap).toBe(true);
      }

      if (vaultExists) {
        const mdPath = path.join(VAULT_DIR, `${q.obsidianRef.file}.md`);
        expect(fs.existsSync(mdPath), `Missing companion file for ${q.id}: ${q.obsidianRef.file}.md`).toBe(true);
      }
    }
  });
});
