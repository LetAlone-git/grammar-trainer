const NOTE_MODULES = import.meta.glob('/notes/*.md', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;

const NOTE_BY_NAME: Record<string, () => Promise<string>> = {};
for (const [path, loader] of Object.entries(NOTE_MODULES)) {
  const filename = path.split('/').pop() ?? path;
  const basename = filename.replace(/\.md$/i, '');
  NOTE_BY_NAME[basename] = loader;
}

export const ALL_NOTE_FILES = Object.keys(NOTE_BY_NAME).sort((a, b) => a.localeCompare(b, 'zh-CN'));

export async function loadCompanionNote(fileBasename: string): Promise<string> {
  const normalized = fileBasename.replace(/\.md$/i, '').trim();
  const loader = NOTE_BY_NAME[normalized];
  if (!loader) {
    throw new Error(`未找到配套笔记：${normalized}.md`);
  }
  return loader();
}
