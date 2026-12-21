import { describe, expect, it } from 'vitest';
import { BOLT_SVG, boltBullets, toggleBoltEdit } from './bolt';

const apply = (text: string, caret: number) => {
  const e = toggleBoltEdit(text, caret);
  return { text: text.slice(0, e.from) + e.insert + text.slice(e.to), caret: e.caret };
};

describe('bolt bullets', () => {
  it('turn list items starting with ⚡ into bolt items', () => {
    expect(boltBullets('<ul>\n<li>⚡ The sea is loud</li>\n<li>Slime</li>\n</ul>')).toBe(
      `<ul>\n<li class="bolt">${BOLT_SVG}The sea is loud</li>\n<li>Slime</li>\n</ul>`,
    );
    expect(boltBullets('<li><p>⚡️ Loud</p></li>')).toBe(`<li class="bolt">${BOLT_SVG}<p>Loud</p></li>`);
    // The editor's bullet is its own: the design system's icon.
    expect(boltBullets('<li>⚡ Loud</li>', '<svg class="icon bullet"></svg>')).toBe('<li class="bolt"><svg class="icon bullet"></svg>Loud</li>');
    expect(boltBullets('<p>⚡ not a list</p>')).toBe('<p>⚡ not a list</p>');
  });

  it('toggle on the line with the caret', () => {
    expect(apply('- Slime\n- Loud sea', 12)).toEqual({ text: '- Slime\n- ⚡ Loud sea', caret: 14 });
    expect(apply('- Slime\n- ⚡ Loud sea', 14)).toEqual({ text: '- Slime\n- Loud sea', caret: 12 });
    expect(apply('Loud sea', 0)).toEqual({ text: '- ⚡ Loud sea', caret: 4 });
    expect(apply('', 0)).toEqual({ text: '- ⚡ ', caret: 4 });
    expect(apply('* Loud', 6)).toEqual({ text: '* ⚡ Loud', caret: 8 });
  });
});
