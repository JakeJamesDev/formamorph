import { describe, it, expect } from 'vitest';
import { sentenceShapeViolation } from '@/test/copyShape';
import { FONT_LIST } from '@/contexts/settingsDefaults';
import { settingsCopy, settingsButtons, settingsConfirms, settingsNotes, settingsOptions, reasoningEffortHelp, type SettingCopy, type SettingOptionCopy } from './settingsCopy';

/**
 * The Settings modal's copy rules, asserted rather than reviewed. Their point is that consistency
 * survives the next setting somebody adds: a row without a description, a description that grew a second
 * sentence, or a sentence-case label all fail here rather than quietly landing in the modal.
 */

/** Words that stay lowercase inside a title — never at either end, where they take the capital. */
const LOWERCASE_WORDS = new Set([
  'a', 'an', 'and', 'the', 'to', 'of', 'in', 'for', 'with', 'or', 'on', 'at', 'by', 'per',
]);

/** The description column fits this many words on one line at the modal's width. Wrapping is what makes
 *  rows unequal heights, so anything longer belongs in the `ⓘ` instead. */
const MAX_DESCRIPTION_WORDS = 12;

/**
 * Title Case by shape rather than by allowlist: a word passes if its first letter is a capital, which
 * lets `AI`, `URL`, `Top-p`, `CFG` and `Qwen3` through without naming any of them. Parentheticals are
 * unit qualifiers (`(tokens)`, `(W × H)`), not title words, so they are dropped first.
 */
function titleCaseViolations(text: string): string[] {
  const words = text
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z0-9-]/g, ''))
    .filter(Boolean);
  return words.filter((word, i) => {
    const first = word.match(/[A-Za-z]/)?.[0];
    if (!first) return false;
    const isEdge = i === 0 || i === words.length - 1;
    if (!isEdge && LOWERCASE_WORDS.has(word.toLowerCase())) return false;
    return first !== first.toUpperCase();
  });
}

const entries = Object.entries(settingsCopy()) as [string, SettingCopy][];

/** Every segmented option, keyed `row.value` so a failure names the option rather than just the row. */
const options: [string, SettingOptionCopy][] = Object.entries(settingsOptions())
  .flatMap(([key, list]) => (list as readonly SettingOptionCopy[]).map((o) => [`${key}.${o.value}`, o] as [string, SettingOptionCopy]));

/** Every line that renders in the help slot beneath a segmented control. The reasoning levels join here
 *  and not in `options` because their labels live with the endpoint detection that decides which appear. */
const helps: [string, string][] = [
  ...options.map(([k, o]) => [k, o.help] as [string, string]),
  ...Object.entries(reasoningEffortHelp()).map(([v, help]) => [`nativeReasoning.${v}`, help] as [string, string]),
];

describe('settings copy', () => {
  it('covers every setting with a description', () => {
    // R1 — a bare row leaves the reader to infer the setting from its label alone.
    expect(entries.filter(([, c]) => !c.description.trim()).map(([k]) => k)).toEqual([]);
  });

  it('drops the period on a one-sentence description and keeps it on a longer one', () => {
    // R2 — the line beside a control reads like a label's caption, so a lone sentence carries no period.
    const bad = entries.flatMap(([k, c]) => {
      const why = sentenceShapeViolation(c.description);
      return why ? [`${k}: ${c.description} (${why})`] : [];
    });
    expect(bad).toEqual([]);
  });

  it('gives every note the sentence shape: a lone sentence has no period, a longer note ends with one', () => {
    const bad = Object.entries(settingsNotes()).flatMap(([k, note]) => {
      const why = sentenceShapeViolation(note);
      return why ? [`${k}: ${note} (${why})`] : [];
    });
    expect(bad).toEqual([]);
  });

  it('names both language values in the Daily Check-In list, and says typed text stays unsent', () => {
    const info = settingsCopy().dailySendEnabled.info;
    expect(info).toContain('device language');
    expect(info).toContain(`**${settingsCopy().aiLanguage.label}**`);
    expect(info).toContain('never the text you type');
  });

  it('quotes the Enable Image Generation label exactly in its off note', () => {
    expect(settingsNotes().imageGenerationOff).toContain(`“${settingsCopy().enableImageGeneration.label}”`);
  });

  it('names the Workflow control in bold where a note sends the reader to it', () => {
    const bold = `**${settingsCopy().imageWorkflow.label}**`;
    expect(settingsNotes().imageModelFromWorkflow).toContain(bold);
    expect(settingsNotes().imageModelFromWorkflow).toContain('**Advanced**');
    expect(settingsNotes().imageFileNameNoPrefix).toContain(bold);
  });

  it('keeps every description within one line of the description column', () => {
    // R2 — the ceiling that stops rows growing unequal heights.
    const bad = entries.filter(([, c]) => c.description.trim().split(/\s+/).length > MAX_DESCRIPTION_WORDS);
    expect(bad.map(([k, c]) => `${k}: ${c.description.trim().split(/\s+/).length} words`)).toEqual([]);
  });

  it('titles every setting label', () => {
    // R4 — a casing split between neighboring rows is the most visible inconsistency a reader meets.
    const bad = entries.flatMap(([k, c]) => {
      const v = titleCaseViolations(c.label);
      return v.length ? [`${k}: ${c.label} → ${v.join(', ')}`] : [];
    });
    expect(bad).toEqual([]);
  });

  it('titles every button label and confirmation title', () => {
    // R4 — buttons sit beside each other, so one in sentence case is read against its neighbor.
    const bad = [
      ...Object.entries(settingsButtons()).map(([k, label]) => [k, label] as const),
      ...Object.entries(settingsConfirms()).map(([k, c]) => [k, c.title] as const),
    ].flatMap(([k, label]) => {
      const v = titleCaseViolations(label);
      return v.length ? [`${k}: ${label} → ${v.join(', ')}`] : [];
    });
    expect(bad).toEqual([]);
  });

  it('says when every narration message is sent, in one line', () => {
    // The message fields are runtime-conditional riders, so visibility alone can't say when one is sent —
    // each carries a `sentWhen`, held to the same period rule and one-line ceiling as a description.
    const messages = entries.filter(([k]) => k.endsWith('Message'));
    expect(messages.filter(([, c]) => !c.sentWhen?.trim()).map(([k]) => k)).toEqual([]);
    const bad = messages.filter(([, c]) =>
      sentenceShapeViolation(c.sentWhen!)
      || c.sentWhen!.trim().split(/\s+/).length > MAX_DESCRIPTION_WORDS);
    expect(bad.map(([k, c]) => `${k}: ${c.sentWhen}`)).toEqual([]);
  });

  it('carries experimental as a flag rather than a word in the copy', () => {
    // R6 — the badge carries this, so the description spends all twelve words on what the setting does.
    const bad = entries.filter(([, c]) => /experimental/i.test(c.description));
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  it('holds every option help to the description rules', () => {
    // R2 again — an option's help replaces the row description on these rows, so it is read in the same
    // slot and must survive the same period rule and one-line ceiling.
    const bad = helps.filter(([, help]) =>
      sentenceShapeViolation(help)
      || help.trim().split(/\s+/).length > MAX_DESCRIPTION_WORDS);
    expect(bad.map(([k, help]) => `${k}: ${help}`)).toEqual([]);
  });

  it('titles every option label', () => {
    // R4 — the option labels sit in one row, where a casing split is unmissable.
    const bad = options.flatMap(([k, o]) => {
      const v = titleCaseViolations(o.label);
      return v.length ? [`${k}: ${o.label} → ${v.join(', ')}`] : [];
    });
    expect(bad).toEqual([]);
  });

  it('carries recommended as a flag rather than a word in the option help', () => {
    // R6's shape applied to option copy — the marker on the item says it, and says it before you select.
    const bad = helps.filter(([, help]) => /recommended/i.test(help));
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  it('breaks every ⓘ body into paragraphs of at most three sentences', () => {
    // One paragraph that runs on reads as a wall. The shape is a lead line, then bullets or short paragraphs;
    // the sweep script's `popover-block` rule says the same, and this pins it for the table.
    const bodies: [string, string][] = [
      ...entries.flatMap(([k, c]) => (c.info ? [[k, c.info] as [string, string]] : [])),
      ...options.flatMap(([k, o]) => (o.detail ? [[k, o.detail] as [string, string]] : [])),
    ];
    const bad = bodies.flatMap(([k, body]) => body.split(/\n\s*\n|\n(?=\s*- )/).flatMap((para) => {
      const n = para.trim().split(/(?<=[.!?])\s+/).filter(Boolean).length;
      return n > 3 ? [`${k}: ${n} sentences in one paragraph`] : [];
    }));
    expect(bad).toEqual([]);
  });

  it('keeps every option detail beyond a restatement of its help', () => {
    // The `ⓘ` is worth opening only if it says something the line under the control didn't — a detail that
    // opens with its own help is the padding this table exists to keep out.
    const bad = options.filter(([, o]) => o.detail && o.detail.startsWith(o.help));
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  it('recommends at most one option per row', () => {
    const bad = Object.entries(settingsOptions())
      .filter(([, list]) => list.filter((o: SettingOptionCopy) => o.recommended).length > 1);
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  it('names every accessibility font in both font ⓘ bodies, since the options show bare names', () => {
    const a11y = FONT_LIST.filter((f) => f.a11y).map((f) => f.label);
    expect(a11y.length).toBeGreaterThan(0);
    for (const key of ['font', 'narrationFont'] as const) {
      expect(a11y.filter((name) => !settingsCopy()[key].info.includes(`**${name}**`)), key).toEqual([]);
    }
  });

  it('gives every confirmation a body that reads as a sentence', () => {
    // Bodies are exempt from the length rule — a destructive action earns its explanation — but not from
    // being a finished sentence.
    const bad = Object.entries(settingsConfirms()).filter(([, c]) => !/[.?]$/.test(c.description));
    expect(bad.map(([k]) => k)).toEqual([]);
  });
});
