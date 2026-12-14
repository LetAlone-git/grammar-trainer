import { ROADMAP_NODES } from '../data/roadmap';

/**
 * Parses an Obsidian `00-总伴读路线图.md` file and returns the exact nodeIds
 * whose corresponding `- [x]` checkboxes are ticked.
 */
export function parseObsidianRoadmapProgress(markdownText: string): {
  matchedNodeIds: string[];
  checkedLinesCount: number;
} {
  const checkedLines = markdownText
    .split(/\r?\n/)
    .filter((line) => /^\s*-\s*\[[xX]\]\s+/.test(line));

  const matchedNodeIds: string[] = [];

  for (const node of ROADMAP_NODES) {
    const isChecked = node.roadmapMatchKeywords.some((kw) =>
      checkedLines.some((line) => line.includes(kw)),
    );
    if (isChecked) {
      matchedNodeIds.push(node.id);
    }
  }

  return {
    matchedNodeIds,
    checkedLinesCount: checkedLines.length,
  };
}
