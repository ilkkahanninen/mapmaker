import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useMemo } from 'react';
import { boltBullets } from '../model/bolt';

marked.use({ gfm: true, breaks: true });

export function renderMarkdown(md: string, inline = false): string {
  const html = inline ? marked.parseInline(md, { async: false }) : marked.parse(md, { async: false });
  return DOMPurify.sanitize(inline ? html : boltBullets(html));
}

/** Sanitized markdown. `inline` renders without paragraphs, e.g. for table cells. */
export function Markdown({ source, className = '', inline = false }: { source: string; className?: string; inline?: boolean }) {
  const html = useMemo(() => renderMarkdown(source, inline), [source, inline]);
  return inline ? (
    <span className={`md ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <div className={`md ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
  );
}
