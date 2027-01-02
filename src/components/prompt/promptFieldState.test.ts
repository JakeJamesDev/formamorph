import { describe, it, expect } from 'vitest';
import { createEditor, $getRoot, $isElementNode, $createRangeSelection, $setSelection, type ElementNode } from 'lexical';
import { VariableNode } from './VariableNode';
import { buildEditorState, createEchoLedger, serializeRoot, pointAtOffset, $applyMarkdownAction, $spliceFlatRange, $flatCaret } from './promptFieldState';
import { plainVocabulary, placeholderVocabulary, promptVocabulary } from '@/lib/chipVocabulary';
import { joinToken } from '@/lib/promptVariables';
import { defaultSystemPrompt, defaultNowLinePrompt } from '@/components/game/GamePrompts';
import { encodePlaceholderToken } from '@/lib/placeholders';
import type { Placeholder } from '@/types';

import { phValues } from '@/test/placeholderValues';
// The markdown toolbar maps a Lexical selection onto offsets in the flat token-string, runs the pure
// transform, then maps the result back. A chip is one node but many characters, so that mapping is where
// this can silently go wrong — these drive it through a real (headless) editor.

const PLACEHOLDERS: Placeholder[] = [{ id: 'p1', name: 'threat', values: phValues(['the Demon King']) }];
const TOKEN = encodePlaceholderToken({ id: 'p1', mode: 'world', placementId: 'x' });

function makeEditor() {
  return createEditor({ nodes: [VariableNode], onError: (e) => { throw e; } });
}

/** Seed the editor with `value`, select the flat-offset range, run `action`, return the new flat value. */
function runAction(value: string, start: number, end: number, action: Parameters<typeof $applyMarkdownAction>[1], withChips = false) {
  const editor = makeEditor();
  const parse = withChips ? placeholderVocabulary(PLACEHOLDERS).parse : plainVocabulary().parse;
  let result = '';
  editor.update(() => { buildEditorState(value, parse); }, { discrete: true });
  editor.update(() => {
    const para = $getRoot().getFirstChild();
    if (!$isElementNode(para)) throw new Error('no paragraph');
    const from = pointAtOffset(para as ElementNode, start);
    const to = pointAtOffset(para as ElementNode, end);
    const sel = $createRangeSelection();
    sel.anchor.set(from.key, from.offset, from.type);
    sel.focus.set(to.key, to.offset, to.type);
    $setSelection(sel);
    $applyMarkdownAction(parse, action);
  }, { discrete: true });
  editor.getEditorState().read(() => { result = serializeRoot(); });
  return result;
}

describe('promptFieldState', () => {
  describe('$spliceFlatRange', () => {
    const { parse } = placeholderVocabulary(PLACEHOLDERS);
    it.each([
      ['at the start', 0, 0],
      ['at the end', 8 + TOKEN.length, 8 + TOKEN.length],
      ['before a chip', 4, 4],
      ['after a chip', 4 + TOKEN.length, 4 + TOKEN.length],
      ['over the text before a chip', 2, 4],
    ])('writes a chip %s, keeps the other chip mounted, and puts the caret after it', (_, start, end) => {
      const value = `one ${TOKEN} two`;
      const insert = `-${TOKEN}`;
      const editor = makeEditor();
      const chipKeys = () => $getRoot().getFirstChildOrThrow<ElementNode>().getChildren().filter((n) => n instanceof VariableNode).map((n) => n.getKey());
      editor.update(() => { buildEditorState(value, parse); }, { discrete: true });
      const [mounted] = editor.getEditorState().read(chipKeys);
      editor.update(() => { $spliceFlatRange(parse, start, end, insert); }, { discrete: true });
      editor.getEditorState().read(() => {
        expect(serializeRoot()).toBe(value.slice(0, start) + insert + value.slice(end));
        expect(chipKeys()).toContain(mounted);
        expect($flatCaret()).toBe(start + insert.length);
      });
    });
  });

  describe('round-trips the flat value', () => {
    it.each([
      ['plain text', 'brave hero', false],
      ['multi-line text', 'line one\nline two', false],
      // Narration is markdown prose, where the blank line between paragraphs is what separates them: lose
      // it and the whole turn re-renders as one block.
      ['markdown paragraphs', 'The dock creaks.\n\nMarrow turns.\n\n> "You came."\n\n- one\n- two', false],
      ['a trailing blank line', 'The dock creaks.\n\n', false],
      ['text around a chip', `before ${TOKEN} after`, true],
      ['a chip alone', TOKEN, true],
      // An imported opening holds the marker as it was typed, so its spelling has to come back unchanged.
      ['the Persona Name chip in any spelling', `{{ User }} greets {{user}} by ${TOKEN}.`, true],
      ['empty', '', false],
    ])('%s', (_label, value, withChips) => {
      const editor = makeEditor();
      const parse = withChips ? placeholderVocabulary(PLACEHOLDERS).parse : plainVocabulary().parse;
      let out = '';
      editor.update(() => { buildEditorState(value as string, parse); }, { discrete: true });
      editor.getEditorState().read(() => { out = serializeRoot(); });
      expect(out).toBe(value);
    });
  });

  describe('$applyMarkdownAction', () => {
    it('wraps the selected text in bold', () => {
      expect(runAction('brave hero', 0, 5, 'bold')).toBe('**brave** hero');
    });

    it('prefixes the line for a block action', () => {
      expect(runAction('a title', 0, 0, 'h2')).toBe('## a title');
    });

    it('wraps a placeholder chip itself when it is selected', () => {
      expect(runAction(TOKEN, 0, TOKEN.length, 'bold', true)).toBe(`**${TOKEN}**`);
    });

    it('counts a chip as its whole token when text after it is selected', () => {
      // "brave" starts right after the chip + one space. If the chip were counted as a single character,
      // the markers would land inside the token and corrupt it.
      const value = `${TOKEN} brave hero`;
      const start = TOKEN.length + 1;
      expect(runAction(value, start, start + 5, 'bold', true)).toBe(`${TOKEN} **brave** hero`);
    });

    it('leaves a chip intact when prefixing the line it sits on', () => {
      expect(runAction(`${TOKEN} rises`, 0, 0, 'quote', true)).toBe(`> ${TOKEN} rises`);
    });

    it('inserts a placeholder for an empty selection', () => {
      expect(runAction('', 0, 0, 'bold')).toBe('**bold text**');
    });

    it('wraps the selected text in a highlight', () => {
      expect(runAction('mind the loose plank', 9, 20, 'highlight')).toBe('mind the ==loose plank==');
    });

    it('inserts a highlight placeholder for an empty selection', () => {
      expect(runAction('', 0, 0, 'highlight')).toBe('==highlighted text==');
    });
  });

  describe('plainVocabulary', () => {
    it('keeps a placeholder token as inert text rather than a chip', () => {
      // The world description renders before any roll exists, so a token there must never become a chip.
      expect(plainVocabulary().parse(`a ${TOKEN} b`)).toEqual([{ type: 'text', value: `a ${TOKEN} b` }]);
    });
  });
});

describe('chip affixes survive the editor round-trip', () => {
  /** Seed the editor from a flat string and read it straight back — the path taken every time the
   *  settings panel opens and closes. Any drift here silently rewrites a stored prompt. */
  const roundTrip = (value: string): string => {
    const editor = makeEditor();
    const parse = promptVocabulary([]).parse;
    let out = '';
    editor.update(() => { buildEditorState(value, parse); }, { discrete: true });
    editor.getEditorState().read(() => { out = serializeRoot(); });
    return out;
  };

  it('returns an affixed prompt byte-identically', () => {
    const affixed = joinToken({ base: '<ENTITIES>', variantId: 'name', pre: ' with ', post: ' present' });
    const value = `Now you are at <LOCATION|name>${affixed}; the scene is underway.`;
    expect(roundTrip(value)).toBe(value);
  });

  it('preserves affixes containing the characters the quoting protects', () => {
    for (const pre of [' > ', ' | ', ', inside ', "the player's own: "]) {
      const value = `lead ${joinToken({ base: '<NOTES>', pre })} tail`;
      expect(roundTrip(value)).toBe(value);
    }
  });

  it('returns the shipped prompts unchanged', () => {
    for (const p of [defaultSystemPrompt, defaultNowLinePrompt]) expect(roundTrip(p)).toBe(p);
  });

  it('leaves a malformed affix as literal text rather than eating it', () => {
    const value = '<LOCATION|name|pre=unquoted> tail';
    expect(roundTrip(value)).toBe(value);
  });
});

describe('createEchoLedger', () => {
  it('counts a late echo of an older edit as its own', () => {
    const echoes = createEchoLedger('');
    expect(echoes.send('L')).toBe(true);
    expect(echoes.send('Le')).toBe(true);
    expect(echoes.receive('L')).toBe(true);
    expect(echoes.receive('Le')).toBe(true);
  });

  it('sends nothing when an edit repeats the latest value', () => {
    const echoes = createEchoLedger('a');
    expect(echoes.send('a')).toBe(false);
    expect(echoes.send('ab')).toBe(true);
    expect(echoes.send('ab')).toBe(false);
  });

  it('reads a value it never sent as an outside change, and forgets older edits', () => {
    const echoes = createEchoLedger('');
    echoes.send('L');
    expect(echoes.receive('Reset')).toBe(false);
    expect(echoes.receive('L')).toBe(false);
  });

  it('reads a return to the settled value as an outside change while edits are pending', () => {
    const echoes = createEchoLedger('start');
    echoes.send('start!');
    expect(echoes.receive('start')).toBe(false);
  });
});
