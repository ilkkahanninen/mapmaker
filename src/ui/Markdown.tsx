import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useMemo } from 'react';
import { boltBullets } from '../model/bolt';
import { refsToMarkdown } from '../model/roomRefs';
import type { MapDoc } from '../model/types';

marked.use({ gfm: true, breaks: true });

export function renderMarkdown(md: string, inline = false): string {
  const html = inline ? marked.parseInline(md, { async: false }) : marked.parse(md, { async: false });
  return DOMPurify.sanitize(inline ? html : boltBullets(html));
}

/**
 * Sanitized markdown. `inline` renders without paragraphs, e.g. for table cells. With `doc`,
 * mentions of rooms (`[[#id]]`) show the rooms' current titles.
 */
export function Markdown({
  source,
  className = '',
  inline = false,
  doc,
}: {
  source: string;
  className?: string;
  inline?: boolean;
  doc?: MapDoc;
}) {
  const html = useMemo(() => renderMarkdown(doc ? refsToMarkdown(source, doc) : source, inline), [source, inline, doc]);
  return inline ? (
    <span className={`md ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <div className={`md ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
  );
}
