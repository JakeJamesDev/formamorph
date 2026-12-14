import { describe, expect, it } from 'vitest';
import { SECTION_CUT_MARKER, sectionParts, WORLD_CUT_MARKER } from './sectionParts';

const LIMIT = 300;
const sentences = (count: number) => Array.from({ length: count }, (_, i) => `Sentence ${i} ends here.`).join(' ');
const words = (text: string) => text.split(/\s+/).filter(Boolean);
/** The parts without their heading line, as one text. */
const bodies = (parts: string[]) => parts.map((part) => part.replace(/^## Wall\n\n/, '')).join(' ');
const split = (body: string, limit = LIMIT) => sectionParts(`## Wall\n\n${body}`, true, limit);
const expectWhole = (parts: string[], body: string) => {
  for (const part of parts) {
    expect(part.length).toBeLessThanOrEqual(LIMIT);
    expect(part.startsWith('## Wall\n\n')).toBe(true);
    expect(part).not.toContain(SECTION_CUT_MARKER);
  }
  expect(words(bodies(parts))).toEqual(words(body));
};

describe('a paragraph over the limit', () => {
  it('splits into parts that together hold every word', () => {
    const body = sentences(40);
    const parts = split(body);
    expect(parts.length).toBeGreaterThan(1);
    expectWhole(parts, body);
    for (const part of parts) expect(part.endsWith('here.')).toBe(true);
  });

  it('splits at the last space when it has no sentence end', () => {
    const body = Array.from({ length: 200 }, (_, i) => `word${i}`).join(' ');
    expectWhole(split(body), body);
  });

  it('splits at the limit when it has no space, and keeps a surrogate pair whole', () => {
    const body = '𝔸'.repeat(500);
    const parts = split(body);
    for (const part of parts) {
      expect(part.length).toBeLessThanOrEqual(LIMIT);
      expect(part).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    }
    expect(bodies(parts).replace(/ /g, '')).toBe(body);
  });

  it('keeps a tab heading with the text under it, not alone in a part', () => {
    const run = Array.from({ length: 200 }, (_, i) => `word${i}`).join(' ');
    const parts = split(`### Details\n${run}`);
    expect(parts[0].startsWith('## Wall\n\n### Details\nword0 word1')).toBe(true);
    expect(words(bodies(parts))).toEqual(words(`### Details\n${run}`));
  });

  it('prefers a line break over an earlier sentence end', () => {
    const first = `${sentences(1)} ${'alpha '.repeat(20)}`.trim();
    const second = 'beta '.repeat(50).trim();
    expect(split(`${first}\n${second}`)[0]).toBe(`## Wall\n\n${first}`);
  });

  it('starts in the room left under the blocks before it', () => {
    const parts = split(`**Rarity:** common\n\n${sentences(40)}`);
    expect(parts[0].startsWith('## Wall\n\n**Rarity:** common\n\nSentence 0 ends here.')).toBe(true);
  });
});

describe('a list item with one long line', () => {
  it('splits into parts that together hold every word', () => {
    const body = `- ${sentences(40)}\n- Short.`;
    const parts = split(body);
    expect(parts.length).toBeGreaterThan(1);
    expectWhole(parts, body);
  });

  it('splits a long first line that has nested items under it', () => {
    const body = `- ${sentences(40)}\n  - child one\n  - child two`;
    const parts = split(body);
    expectWhole(parts, body);
  });

  it('keeps the marker with the text when the line has no space', () => {
    const parts = split(`- ${'x'.repeat(600)}`);
    expect(parts[0].startsWith('## Wall\n\n- xxx')).toBe(true);
  });
});

describe('a block that is cut', () => {
  const cut = (body: string) => {
    const [part, ...rest] = split(body);
    expect(rest).toEqual([]);
    expect(part.length).toBeLessThanOrEqual(LIMIT);
    expect(part.endsWith(SECTION_CUT_MARKER)).toBe(true);
    return part;
  };

  it('keeps the start of a code block that is one long line', () => {
    const part = cut(`\`\`\`js\n${'x'.repeat(600)}\n\`\`\``);
    expect(part).toMatch(/^## Wall\n\n```js\nx{100,}\n```\n\n/);
  });

  it('keeps a code block under a line of text, and closes it', () => {
    const lines = Array.from({ length: 60 }, (_, i) => `const a${i} = ${i};`).join('\n');
    const parts = split(`### Code\n\`\`\`js\n${lines}\n\`\`\``);
    expect(parts).toHaveLength(1);
    expect(parts[0]).toContain('### Code\n```js\nconst a0 = 0;');
    expect(parts[0].endsWith(`\n\`\`\`\n\n${SECTION_CUT_MARKER}`)).toBe(true);
  });

  it('keeps the start of a long table row', () => {
    const part = cut(`| Name | Text |\n|---|---|\n| a | ${'word '.repeat(200)}|`);
    expect(part).toContain('|---|---|\n| a | word word');
  });

  it('ends on a heading that leaves no room for the text under it', () => {
    const parts = sectionParts(`## ${'h'.repeat(290)}\n\n${sentences(40)}`, true, LIMIT);
    expect(parts).toHaveLength(1);
    expect(parts[0].endsWith(SECTION_CUT_MARKER)).toBe(true);
  });

  it('names no wiki page under the world marker', () => {
    const [part] = sectionParts(`\`\`\`\n${'x'.repeat(600)}\n\`\`\``, false, LIMIT, WORLD_CUT_MARKER);
    expect(part.endsWith(WORLD_CUT_MARKER)).toBe(true);
    expect(part).not.toContain('wiki');
  });
});
