import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BookOpen, Loader2, X } from 'lucide-react';
import { ALL_NOTE_FILES, loadCompanionNote } from '../../utils/noteLoader';

interface CompanionNoteDrawerProps {
  noteFile: string | null;
  sectionHint?: string;
  onClose: () => void;
  onNavigateNote: (file: string, section?: string) => void;
}

function stripFrontmatter(md: string): string {
  const trimmed = md.replace(/^\uFEFF/, '');
  const match = trimmed.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  return match ? trimmed.slice(match[0].length) : trimmed;
}

function renderInline(
  text: string,
  onNavigateNote: (file: string, section?: string) => void,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex = /(\[\[[^\]]+\]\]|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('[[') && token.endsWith(']]')) {
      const inner = token.slice(2, -2);
      const [rawTarget, alias] = inner.split('|');
      const [filePart, sectionPart] = (rawTarget ?? '').split('#');
      const file = (filePart ?? '').trim();
      const display = (alias ?? rawTarget ?? '').trim();
      nodes.push(
        <button
          key={keyIdx++}
          type="button"
          onClick={() => {
            if (file) onNavigateNote(file, sectionPart?.trim());
          }}
          className="inline font-medium underline underline-offset-2 cursor-pointer hover:opacity-80"
          style={{ color: 'var(--accent-cobalt)' }}
        >
          {display}
        </button>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={keyIdx++}
          className="rounded px-1.5 py-0.5 text-[0.88em] font-mono"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-primary)' }}
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={keyIdx++} className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
          {renderInline(token.slice(2, -2), onNavigateNote)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={keyIdx++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(line.trim());
}

function MarkdownView({
  markdown,
  onNavigateNote,
}: {
  markdown: string;
  onNavigateNote: (file: string, section?: string) => void;
}) {
  const blocks = useMemo(() => {
    const clean = stripFrontmatter(markdown);
    const lines = clean.split(/\r?\n/);
    const out: ReactNode[] = [];
    let i = 0;
    let key = 0;

    while (i < lines.length) {
      const line = lines[i] ?? '';
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Code fence
      if (trimmed.startsWith('```')) {
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
          codeLines.push(lines[i] ?? '');
          i++;
        }
        i++;
        out.push(
          <pre
            key={key++}
            className="overflow-x-auto rounded-xl border p-3.5 text-xs leading-relaxed font-mono"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            <code>{codeLines.join('\n')}</code>
          </pre>,
        );
        continue;
      }

      // Horizontal rule
      if (/^---+$/.test(trimmed)) {
        out.push(<hr key={key++} className="my-4" style={{ borderColor: 'var(--border-hairline)' }} />);
        i++;
        continue;
      }

      // Headings
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const level = headingMatch[1]!.length;
        const text = headingMatch[2]!;
        const cls =
          level === 1
            ? 'text-lg sm:text-xl font-bold pt-1'
            : level === 2
              ? 'text-base sm:text-lg font-bold pt-3 border-b pb-1.5'
              : level === 3
                ? 'text-sm sm:text-base font-bold pt-2'
                : 'text-sm font-semibold pt-1';
        out.push(
          <div
            key={key++}
            data-heading-text={text}
            className={cls}
            style={{
              color: 'var(--ink-primary)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            {renderInline(text, onNavigateNote)}
          </div>,
        );
        i++;
        continue;
      }

      // Table
      if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1] ?? '')) {
        const headers = splitTableRow(line);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && (lines[i] ?? '').trim().includes('|')) {
          rows.push(splitTableRow(lines[i]!));
          i++;
        }
        out.push(
          <div
            key={key++}
            className="overflow-x-auto rounded-xl border"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-subtle)' }}>
                  {headers.map((h, idx) => (
                    <th
                      key={idx}
                      className="border-b px-3 py-2 text-left font-semibold"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                    >
                      {renderInline(h, onNavigateNote)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="border-b last:border-b-0"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    {headers.map((_, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-3 py-2 align-top leading-relaxed"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        {renderInline(row[cIdx] ?? '', onNavigateNote)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        continue;
      }

      // Blockquote / Obsidian callout
      if (trimmed.startsWith('>')) {
        const quoteLines: string[] = [];
        while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
          quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
          i++;
        }
        const first = quoteLines[0] ?? '';
        const calloutMatch = first.match(/^\[!(\w+)\]\s*(.*)$/);
        const calloutType = calloutMatch?.[1]?.toLowerCase();
        const calloutTitle = calloutMatch?.[2];
        const bodyMd = (calloutMatch ? quoteLines.slice(1) : quoteLines).join('\n');
        const isWarn = calloutType === 'warning' || calloutType === 'caution' || calloutType === 'danger';
        out.push(
          <div
            key={key++}
            className="rounded-xl border-l-4 px-4 py-3 space-y-2 text-xs sm:text-sm"
            style={{
              backgroundColor: isWarn ? 'var(--semantic-warn-soft)' : 'var(--accent-cobalt-soft)',
              borderColor: isWarn ? 'var(--semantic-warn)' : 'var(--accent-cobalt)',
              color: 'var(--ink-primary)',
            }}
          >
            {calloutTitle && (
              <div
                className="font-semibold"
                style={{ color: isWarn ? 'var(--semantic-warn)' : 'var(--accent-cobalt)' }}
              >
                {renderInline(calloutTitle, onNavigateNote)}
              </div>
            )}
            {bodyMd.trim() && <MarkdownView markdown={bodyMd} onNavigateNote={onNavigateNote} />}
          </div>,
        );
        continue;
      }

      // Unordered / ordered list
      if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
        const isOrdered = /^\d+\.\s+/.test(trimmed);
        const items: string[] = [];
        while (i < lines.length) {
          const cur = (lines[i] ?? '').trim();
          const m = isOrdered ? cur.match(/^\d+\.\s+(.+)$/) : cur.match(/^[-*]\s+(.+)$/);
          if (!m) break;
          items.push(m[1]!);
          i++;
        }
        const ListTag = isOrdered ? 'ol' : 'ul';
        out.push(
          <ListTag
            key={key++}
            className={`${isOrdered ? 'list-decimal' : 'list-disc'} pl-5 space-y-1.5 text-sm leading-relaxed`}
            style={{ color: 'var(--ink-secondary)' }}
          >
            {items.map((item, idx) => (
              <li key={idx}>{renderInline(item, onNavigateNote)}</li>
            ))}
          </ListTag>,
        );
        continue;
      }

      // Paragraph
      const paraLines: string[] = [trimmed];
      i++;
      while (i < lines.length) {
        const next = (lines[i] ?? '').trim();
        if (
          !next ||
          next.startsWith('#') ||
          next.startsWith('>') ||
          next.startsWith('```') ||
          /^[-*]\s+/.test(next) ||
          /^\d+\.\s+/.test(next) ||
          /^---+$/.test(next)
        ) {
          break;
        }
        paraLines.push(next);
        i++;
      }
      out.push(
        <p key={key++} className="text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          {renderInline(paraLines.join(' '), onNavigateNote)}
        </p>,
      );
    }

    return out;
  }, [markdown, onNavigateNote]);

  return <div className="space-y-3">{blocks}</div>;
}

export function CompanionNoteDrawer({
  noteFile,
  sectionHint,
  onClose,
  onNavigateNote,
}: CompanionNoteDrawerProps) {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!noteFile) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setContent(null);
    void loadCompanionNote(noteFile)
      .then((text) => {
        if (!cancelled) {
          setContent(text);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '加载伴读笔记失败');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [noteFile]);

  // Scroll to matching section heading when content loads
  useEffect(() => {
    if (!content || !bodyRef.current) return;
    if (!sectionHint) {
      bodyRef.current.scrollTop = 0;
      return;
    }
    const cleanHint = sectionHint.replace(/§/g, '').replace(/[^\w\u4e00-\u9fa5.]+/g, ' ').trim();
    const firstToken = cleanHint.split(/\s+/)[0] ?? '';
    const headings = bodyRef.current.querySelectorAll<HTMLElement>('[data-heading-text]');
    let target: HTMLElement | null = null;
    for (const h of headings) {
      const text = h.dataset.headingText ?? '';
      if (
        text.includes(sectionHint) ||
        (firstToken && firstToken.length >= 1 && text.includes(firstToken))
      ) {
        target = h;
        break;
      }
    }
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      bodyRef.current.scrollTop = 0;
    }
  }, [content, sectionHint]);

  useEffect(() => {
    if (!noteFile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [noteFile, onClose]);

  if (!noteFile) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="relative z-10 flex h-full w-full max-w-[720px] flex-col border-l shadow-2xl animate-reveal"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <header
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <BookOpen className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-cobalt)' }} />
            <select
              aria-label="切换伴读笔记"
              value={ALL_NOTE_FILES.includes(noteFile) ? noteFile : ''}
              onChange={(e) => {
                if (e.target.value) onNavigateNote(e.target.value);
              }}
              className="min-w-0 flex-1 truncate rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              {!ALL_NOTE_FILES.includes(noteFile) && <option value="">{noteFile}</option>}
              {ALL_NOTE_FILES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭笔记"
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-secondary)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {sectionHint && (
          <div
            className="border-b px-4 py-2 text-xs sm:px-5"
            style={{
              backgroundColor: 'var(--accent-cobalt-soft)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--accent-cobalt)',
            }}
          >
            定位提示：{sectionHint}
          </div>
        )}

        <div ref={bodyRef} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {loading && (
            <div className="flex items-center justify-center py-16 gap-2 text-sm" style={{ color: 'var(--ink-muted)' }}>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>正在加载伴读笔记...</span>
            </div>
          )}
          {error && (
            <div
              className="rounded-xl border p-4 text-sm"
              style={{
                backgroundColor: 'var(--semantic-err-soft)',
                borderColor: 'var(--semantic-err)',
                color: 'var(--semantic-err)',
              }}
            >
              {error}
            </div>
          )}
          {content && <MarkdownView markdown={content} onNavigateNote={onNavigateNote} />}
        </div>
      </aside>
    </div>
  );
}
