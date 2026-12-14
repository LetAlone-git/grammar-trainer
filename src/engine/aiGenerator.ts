import type { Question, RoadmapNode, UserSettings } from '../types/grammar';

export function validateGeneratedQuestions(
  raw: unknown,
  node: RoadmapNode,
): Question[] {
  if (!Array.isArray(raw)) {
    throw new Error('AI 返回格式不是 JSON 数组');
  }
  const now = Date.now();
  const valid: Question[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') continue;
    const type = item.type;
    if (
      type !== 'single-choice' &&
      type !== 'cloze' &&
      type !== 'error-spot' &&
      type !== 'dissect'
    ) {
      continue;
    }

    const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : '';
    const sentence = typeof item.sentence === 'string' ? item.sentence.trim() : '';
    const exp = item.explanation as Record<string, unknown> | undefined;
    const card = item.grammarCard as Record<string, unknown> | undefined;

    if (
      !prompt ||
      !sentence ||
      !exp ||
      typeof exp.rule !== 'string' ||
      typeof exp.analysis !== 'string' ||
      typeof exp.pitfall !== 'string'
    ) {
      continue;
    }

    const base = {
      id: `${node.id}-AI-${now}-${i + 1}`,
      unitId: node.unitId,
      nodeId: node.id,
      difficulty: (item.difficulty === 1 || item.difficulty === 2 || item.difficulty === 3
        ? item.difficulty
        : 2) as 1 | 2 | 3,
      isAiGenerated: true,
      tags: Array.isArray(item.tags)
        ? item.tags.filter((t): t is string => typeof t === 'string').slice(0, 4)
        : [node.stepCode],
      prompt,
      sentence,
      explanation: {
        rule: exp.rule.trim(),
        analysis: exp.analysis.trim(),
        pitfall: exp.pitfall.trim(),
      },
      grammarCard: {
        title:
          card && typeof card.title === 'string' && card.title.trim()
            ? card.title.trim()
            : node.title,
        formula:
          card && typeof card.formula === 'string' && card.formula.trim()
            ? card.formula.trim()
            : node.companionSummary,
        keyPoints:
          card && Array.isArray(card.keyPoints) && card.keyPoints.length > 0
            ? card.keyPoints.filter((k): k is string => typeof k === 'string')
            : [exp.rule.trim()],
      },
      obsidianRef: { ...node.obsidianRef },
    };

    if (type === 'single-choice') {
      const opts = item.options;
      const idx = item.correctIndex;
      if (
        Array.isArray(opts) &&
        opts.length === 4 &&
        opts.every((o) => typeof o === 'string') &&
        typeof idx === 'number' &&
        idx >= 0 &&
        idx <= 3
      ) {
        valid.push({
          ...base,
          type: 'single-choice',
          mobileQuickTap: true,
          options: opts as [string, string, string, string],
          correctIndex: idx,
        });
      }
    } else if (type === 'cloze') {
      const answer = typeof item.answer === 'string' ? item.answer.trim() : '';
      const accepted = Array.isArray(item.acceptedAnswers)
        ? item.acceptedAnswers.filter((a): a is string => typeof a === 'string')
        : [];
      if (answer && sentence.includes('___')) {
        valid.push({
          ...base,
          type: 'cloze',
          mobileQuickTap: false,
          blankHint: typeof item.blankHint === 'string' ? item.blankHint : undefined,
          answer,
          acceptedAnswers: accepted.length > 0 ? accepted : [answer],
        });
      }
    } else if (type === 'error-spot') {
      const segs = item.segments;
      const eIdx = item.errorIndex;
      const corr = typeof item.correction === 'string' ? item.correction.trim() : '';
      if (
        Array.isArray(segs) &&
        segs.length === 4 &&
        segs.every((s) => typeof s === 'string') &&
        typeof eIdx === 'number' &&
        eIdx >= 0 &&
        eIdx <= 3 &&
        corr
      ) {
        valid.push({
          ...base,
          type: 'error-spot',
          mobileQuickTap: true,
          segments: segs as [string, string, string, string],
          errorIndex: eIdx,
          correction: corr,
        });
      }
    } else if (type === 'dissect') {
      const opts = item.options;
      const idx = item.correctIndex;
      const focusText = typeof item.focusText === 'string' ? item.focusText.trim() : '';
      if (
        focusText &&
        sentence.includes(focusText) &&
        Array.isArray(opts) &&
        opts.length === 4 &&
        opts.every((o) => typeof o === 'string') &&
        typeof idx === 'number' &&
        idx >= 0 &&
        idx <= 3
      ) {
        valid.push({
          ...base,
          type: 'dissect',
          mobileQuickTap: true,
          focusText,
          options: opts as [string, string, string, string],
          correctIndex: idx,
        });
      }
    }
  }

  if (valid.length === 0) {
    throw new Error('未能从 AI 响应中解析出有效题目，请检查模型设置后重试');
  }
  return valid;
}

function extractJsonArray(text: string): unknown {
  const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI 响应中未找到有效 JSON 数组');
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

export async function generateAiQuestionsForNode(
  node: RoadmapNode,
  settings: UserSettings,
  count = 5,
): Promise<Question[]> {
  if (!settings.aiApiKey.trim()) {
    throw new Error('请先在「同步设置」中填写你的 AI API Key 后再使用同考点无限加练');
  }

  const systemPrompt = `You are a senior English grammar curriculum author. Generate EXACTLY ${count} original, natural modern American English grammar questions strictly scoped to the given topic (ZERO unlearned grammar spoilers).
Return ONLY a raw JSON array (no markdown fences, no commentary) mixing:
- 2 "single-choice" (options: string[4], correctIndex: 0..3)
- 1 "cloze" (sentence MUST contain "___", blankHint, answer, acceptedAnswers: string[])
- 1 "error-spot" (segments: string[4] joining to sentence, exactly 1 wrong segment, errorIndex: 0..3, correction)
- 1 "dissect" (focusText MUST appear verbatim in sentence, options: string[4], correctIndex: 0..3)
Every item MUST include: type, difficulty (1|2|3), tags (string[]), prompt (Chinese), sentence (English), explanation: { rule, analysis, pitfall } (all in crisp Chinese), grammarCard: { title, formula, keyPoints: string[] }.`;

  const userPrompt = `Topic: ${node.stepCode} ${node.title}
Book stage: ${node.bookRef} (${node.stageTag})
Key points to test: ${node.companionSummary}
Generate ${count} fresh, non-trivial workplace/tech/journalism English questions with detailed Chinese explanations.`;

  let rawText = '';

  if (settings.aiProvider === 'gemini') {
    const model = settings.aiModel.trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.aiApiKey.trim())}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini API 请求失败 (${res.status})，请检查 API Key 与模型名`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  } else {
    const base = (settings.aiBaseUrl.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = settings.aiModel.trim() || 'gpt-4o-mini';
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.aiApiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.7,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`AI API 请求失败 (${res.status})，请检查 Base URL、API Key 与模型名`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    rawText = data.choices?.[0]?.message?.content ?? '';
  }

  const parsed = extractJsonArray(rawText);
  return validateGeneratedQuestions(parsed, node);
}
