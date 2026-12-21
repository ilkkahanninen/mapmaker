/** The lightning-bolt bullet of a room's first impression, e.g. "⚡ The sea batters the coral". */
export const BOLT = '⚡';

/** A filled lightning bolt, drawn in the text colour. */
export const BOLT_SVG =
  '<svg class="bolt-icon" viewBox="0 0 10 16" aria-hidden="true"><path d="M6.4 0 0.6 9.2h3.9L3 16l6.4-9.8H5.6L7.6 0z"/></svg>';

/**
 * In rendered markdown, list items that start with ⚡ get the bolt as their bullet instead
 * of a dot (the ⚡ itself is taken out of the text).
 */
export function boltBullets(html: string, bullet = BOLT_SVG): string {
  return html.replace(/<li>(\s*<p>)?\s*⚡️?\s*/g, (_, p = '') => `<li class="bolt">${bullet}${p}`);
}

/**
 * Toggle the bolt bullet on the line with the caret: a list item gets or loses its ⚡, any
 * other line becomes a ⚡ list item. Returns the replacement to make and where the caret goes.
 */
export function toggleBoltEdit(text: string, caret: number): { from: number; to: number; insert: string; caret: number } {
  const lineStart = text.lastIndexOf('\n', caret - 1) + 1;
  const nl = text.indexOf('\n', caret);
  const lineEnd = nl === -1 ? text.length : nl;
  const line = text.slice(lineStart, lineEnd);
  const m = line.match(/^(\s*[-*+]\s+)(⚡️?\s*)?/);
  let from: number;
  let to: number;
  let insert: string;
  if (m?.[2]) {
    from = lineStart + m[1].length;
    to = from + m[2].length;
    insert = '';
  } else if (m) {
    from = to = lineStart + m[1].length;
    insert = `${BOLT} `;
  } else {
    from = to = lineStart;
    insert = `- ${BOLT} `;
  }
  const after = caret >= to ? caret + insert.length - (to - from) : from + insert.length;
  return { from, to, insert, caret: Math.max(after, from + insert.length) };
}
