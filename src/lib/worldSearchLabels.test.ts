import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The find bar tells two fields apart by their caption, matching a target's `fieldLabel` against the
 * `data-find-field` a `PromptField` renders from its `label`. Nothing at runtime notices when the two
 * drift — navigation just quietly falls back to guessing by text, which is wrong precisely where it
 * matters: an AI description seeded from the player-facing one holds identical text.
 *
 * So every caption search relies on has to still exist in a manager panel.
 */

const MANAGERS = join(process.cwd(), 'src', 'managers');

/** Captions `collectSearchTargets` assigns to fields that render as a captioned `PromptField`. */
const RELIED_ON = [
  'Player-Facing Description',
  'AI-Facing Description',
  'AI-Facing Summary',
  'Readme',
  'Value',
];

/** Captions on the chip and plain-input fields, which caption with a sibling `<Label>` instead. */
const RELIED_ON_PLAIN = [
  'Name',
  'Aliases',
  'Trigger Keywords',
  'Secondary Keywords',
  'World Name',
  'Group Name',
  'Tags',
];

const EDITOR = JSON.parse(readFileSync(join(process.cwd(), 'src', 'i18n', 'locales', 'en', 'editor.json'), 'utf8')) as Record<string, unknown>;

/** The English text of an `editor` selector path such as `editor.a.b`; null for another namespace or a missing key. */
const editorText = (path: string): string | null => {
  const [namespace, ...keys] = path.split('.');
  if (namespace !== 'editor') return null;
  const value = keys.reduce<unknown>((at, key) => (at && typeof at === 'object' ? (at as Record<string, unknown>)[key] : undefined), EDITOR);
  return typeof value === 'string' ? value : null;
};

/** A caption written inline, or read from the catalog through `t(($) => $.editor.…)`. */
const SELECTOR = String.raw`\{t\(\(\$\) => \$\.([\w.]+)\)\}`;

const captions = () => {
  const found = new Set<string>();
  const add = (text: string | null | undefined) => { if (text) found.add(text.trim()); };
  for (const file of readdirSync(MANAGERS).filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))) {
    const source = readFileSync(join(MANAGERS, file), 'utf8');
    for (const m of source.matchAll(/\blabel="([^"]+)"/g)) add(m[1]);
    for (const m of source.matchAll(/<Label[^>]*>([^<{]+)<\/Label>/g)) add(m[1]);
    for (const m of source.matchAll(/<InfoLabel[^>]*\bfield="([^"]+)"/g)) add(m[1]);
    for (const m of source.matchAll(new RegExp(String.raw`\blabel=` + SELECTOR, 'g'))) add(editorText(m[1]));
    for (const m of source.matchAll(new RegExp(String.raw`<Label[^>]*>` + SELECTOR + String.raw`</Label>`, 'g'))) add(editorText(m[1]));
    for (const m of source.matchAll(new RegExp(String.raw`<InfoLabel[^>]*\bfield=` + SELECTOR, 'g'))) add(editorText(m[1]));
  }
  return [...found];
};

describe('find-bar field captions', () => {
  it('finds captions to check', () => {
    // Guards the guard: a regex that stopped matching would pass every case below forever.
    expect(captions().length).toBeGreaterThan(8);
  });

  it.each([...RELIED_ON, ...RELIED_ON_PLAIN])('a manager still captions a field "%s"', (label) => {
    // A prefix, so a caption may carry a parenthetical the search readout leaves off.
    expect(captions().filter((c) => c.startsWith(label))).not.toEqual([]);
  });
});
