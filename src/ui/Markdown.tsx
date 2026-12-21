import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useMemo } from 'react';
import { boltBullets } from '../model/bolt';
import { refsToMarkdown } from '../model/roomRefs';
import type { MapDoc } from '../model/types';

marked.use({ gfm: true, breaks: true });

export function renderMarkdown(md: string, inline = false, bullet?: string): string {
  const html = inline ? marked.parseInline(md, { async: false }) : marked.parse(md, { async: false });
  // A bullet of the page's own, such as the design system's icon from its sprite, goes in after the text is
  // made safe, since the sanitiser takes out a reference to a sprite.
  if (bullet !== undefined && !inline) return boltBullets(DOMPurify.sanitize(html), bullet);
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
  links = false,
  bullet,
}: {
  source: string;
  className?: string;
  inline?: boolean;
  doc?: MapDoc;
  /** Mentions as links to the rooms, for the editor. */
  links?: boolean;
  /** The markup of the ⚡ items' bullet, in place of the print's own bolt. */
  bullet?: string;
}) {
  const html = useMemo(
    () => renderMarkdown(doc ? refsToMarkdown(source, doc, links) : source, inline, bullet),
    [source, inline, doc, links, bullet],
  );
  return inline ? (
    <span className={`md ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <div className={`md ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
  );
}
