// The editor's own CSS places design system components and lays out the editor. It writes no colour,
// type, radius or distance of its own, it restyles no element the design system styles, and it names
// no class the design system reserves: those come from the design system (designsystem/README.md,
// "The app's own stylesheet"). The visual tests check the same on every screen they open. This test
// also reads the rules no screen happens to show.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = new URL('./', import.meta.url).pathname;
// The pinned design system, or the working copy DESIGN_SYSTEM names, as vite takes it.
const DESIGN_SYSTEM = resolve(process.env.DESIGN_SYSTEM ?? new URL('../designsystem', import.meta.url).pathname);
// Stylesheets with a look of their own, which this test leaves alone.
const EXCUSED: Record<string, string> = {
  'old-ui.css': 'the old stylesheet, which styles only the regions not moved yet, and goes with the last of them',
  'print.css': 'the printed pages keep their own type and colours (owner decision 2026-12-20)',
};

const TYPE = /^(font|font-family|font-size|font-weight|line-height|letter-spacing)$/;
const DISTANCE = /^(gap|row-gap|column-gap|margin|padding|inset)(-|$)/;
const COLOUR = /#[0-9a-f]{3,8}\b|\b(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color)\(/i;
const LENGTH = /(?<![\w-])-?\d*\.?\d+(px|rem|em|pt)\b/;
// What the app may set on an element the design system styles: where it goes and how big it is. The
// design system's audit allows the same.
const PLACEMENT = /^(margin|grid-(area|column|row)|flex(-grow|-shrink|-basis)?$|align-self|justify-self|place-self|order$|(min-|max-)?(inline-size|block-size|width|height)$)/;
const OPT_OUT = /:where\(:not\(\[data-ds-off\], \[data-ds-off\] \*\)\)/g;

/** The parts of a selector at its top level, split where `at` matches outside brackets. */
function topLevel(selector: string, at: RegExp): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i]!;
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0 && at.test(c)) {
      parts.push(selector.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(selector.slice(from));
  return parts.map((p) => p.trim()).filter(Boolean);
}
const compounds = (selector: string) => topLevel(selector, /[\s>+~]/);
/** A selector with what is inside its brackets left out. */
const outside = (selector: string) => {
  let depth = 0;
  let out = '';
  for (const c of selector) {
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0) out += c;
  }
  return out;
};
/** The element a compound names when it names no class or id of the app's own, such as `h3` or `input[type=date]`. */
const bareElement = (compound: string) => {
  const tag = /^[a-z][a-z0-9]*/.exec(compound)?.[0];
  return tag && !/[.#]/.test(outside(compound)) ? tag : undefined;
};

/** The class names the design system reserves: its build lists them in dist/classes.json. */
export const RESERVED: Set<string> = new Set(JSON.parse(readFileSync(join(DESIGN_SYSTEM, 'dist/classes.json'), 'utf8')).reserved);

/** The elements the design system styles on their own, wherever they are: a button, a heading, small print. */
export const STYLED: Set<string> = (() => {
  const css = readFileSync(join(DESIGN_SYSTEM, 'dist/components.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  const tags = new Set<string>();
  const add = (selector: string): void => {
    const parts = compounds(selector);
    if (parts.length !== 1) return; // styled only inside something else
    const one = parts[0]!;
    const wrapped = /^:(is|where)\((.*)\)$/.exec(one);
    if (wrapped) return topLevel(wrapped[2]!, /,/).forEach(add);
    const tag = bareElement(one);
    if (tag && !one.includes(':has(')) tags.add(tag); // one styled by what it holds, such as a field's div, is not on its own
  };
  for (const [, selector] of css.matchAll(/([^{};]+)\{/g)) {
    const s = selector!.trim().replace(OPT_OUT, '');
    if (!s.startsWith('@')) topLevel(s, /,/).forEach(add);
  }
  return tags;
})();

/** What breaks the rules in a piece of CSS, one line for each fault. */
export function styleFaults(css: string): string[] {
  const faults: string[] = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selector, body] of text.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const s = selector!.trim();
    if (s.startsWith('@')) continue;
    for (const [, name] of s.matchAll(/\.([A-Za-z_][\w-]*)/g)) {
      if (RESERVED.has(name!)) faults.push(`${s}: .${name} is a class the design system reserves. Give the element a class of the app's own`);
    }
    const restyles = [...body!.matchAll(/(?:^|;)\s*([a-z-]+)\s*:/g)].map((m) => m[1]!).filter((p) => !PLACEMENT.test(p));
    for (const part of topLevel(s, /,/)) {
      const subject = compounds(part).at(-1)?.replace(/::[\w-]+$/, '');
      const tag = subject && bareElement(subject);
      if (tag && STYLED.has(tag) && restyles.length) {
        faults.push(`${part}: sets ${restyles.join(', ')} on ${tag}, an element the design system styles. Give it a class of the app's own, or change the component`);
      }
    }
  }
  for (const [, property, value] of text.matchAll(/(?:^|[{;])\s*([a-z-]+)\s*:\s*([^;{}]+)/g)) {
    const p = property!, v = value!.trim();
    const say = (why: string) => faults.push(`${p}: ${v}: ${why}`);
    for (const [, name] of v.matchAll(/var\(\s*(--[\w-]+)/g)) if (!/^--(ds-|_)/.test(name!)) say(`${name} is not a design system token`);
    if (p.startsWith('--') && !p.startsWith('--_')) say('a variable of the app’s own. Name a private one --_like-this');
    if (COLOUR.test(v)) say('a colour value, not a token');
    if (TYPE.test(p) && !/^(inherit|var\(--ds-[\w-]+\))$/.test(v)) say('type that is not a token');
    if (/radius/.test(p) && !/^(0|var\(--ds-radius-[\w-]+\))$/.test(v)) say('a radius that is not a token');
    if (DISTANCE.test(p) && LENGTH.test(v)) say('a distance that is not a spacing token');
  }
  return faults;
}

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : [],
  );
}

describe('the editor’s own styles', () => {
  it('knows what the design system reserves and styles', () => {
    expect(RESERVED.has('primary')).toBe(true);
    for (const tag of ['button', 'input', 'select', 'table', 'dialog', 'small', 'h3']) expect(STYLED.has(tag), tag).toBe(true);
    for (const tag of ['span', 'div', 'li', 'from']) expect(STYLED.has(tag), tag).toBe(false);
  });

  it('the check finds each kind of fault', () => {
    const planted = `
      .row .mine { margin: 0; }
      .toolbar > button { cursor: pointer; }
      .a { color: #c1121f; background: rgb(0 0 0 / 0.5); }
      .b { font-size: 13px; font-family: Georgia, serif; }
      .c { border-radius: 5px; padding: 7px var(--ds-space-8); gap: 0.4rem; }
      .d { color: var(--amber); --line: var(--ds-color-border-divider); }
    `;
    expect(styleFaults(planted)).toHaveLength(11);
    expect(
      styleFaults(
        '.ok { gap: var(--ds-gap-group); margin: 0 auto; inline-size: 12rem; --_w: 10rem; color: var(--ds-color-fg-muted); border-radius: var(--ds-radius-control); }' +
          '.ok > h3 { flex: 1 1 8rem; margin: 0; } .ok span::before { content: ""; position: absolute; } .ok-row > li { display: grid; }' +
          '.ok > button.mine { cursor: pointer; }',
      ),
    ).toEqual([]);
  });

  it('finds the stylesheets', () => expect(sources(SRC).map((file) => relative(SRC, file))).toContain('app.css'));

  for (const file of sources(SRC)) {
    const name = relative(SRC, file);
    if (EXCUSED[name]) continue;
    it(`${name} keeps to tokens and to its own elements`, () => expect(styleFaults(readFileSync(file, 'utf8'))).toEqual([]));
  }
});
