import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { PLAYER_AFTER_QUOTE_RE, QUOTED_SPEECH_RE, wordBeforePossessive } from './entityMatch';

// Reference forms, quadratic on adversarial text. Each linear form must match exactly what its reference matches.
const REFERENCE_QUOTED_SPEECH_RE = /["“][^"”]*(?:["”]|$)/g;
// eslint-disable-next-line regexp/no-super-linear-backtracking -- reference form for the same-matches check
const REFERENCE_PLAYER_AFTER_QUOTE_RE = /^\s*,?\s*you\b(?!['’])/i;
// eslint-disable-next-line regexp/no-super-linear-move -- reference form for the same-matches check
const REFERENCE_WORD_THEN_POSSESSIVE_RE = /([A-Z][\w-]*?)(?:['’]s|['’])\s+$/;

const spans = (re: RegExp, text: string) => [...text.matchAll(re)].map((m) => [m.index, m[0]]);

// Narration as mention tagging reads it: dialogue, attributions, possessives, unclosed quotes.
const NARRATION = [
  '"Hello," you say to Mira.',
  'You say, "Where is the Captain?"',
  '“I’m Freya,” she says. “My name is Ada Vance.”',
  '"Wait" , you whisper, and Bram turns.',
  'Mira laughs. "You again?" "Yes," you reply.',
  'The Captain\'s Hall is dark.',
  'They meet at Mary\'s Tavern by the river.',
  'Old Captain Rourke’s ship drifts.',
  '"An unclosed line runs on\nacross a newline',
  '“Curly with a straight close"  and “straight open” mixed',
  'you\'re late, "Tom," you\'ll see',
  'the McGregor\'s ',
  'aBc’ \n',
  'James\'  ',
  'Bob\'\'s ',
  '',
];

// Characters and words that steer every branch of the three regexes.
const PIECES = [
  '"', '“', '”', "'", '’', 's', 'S', ',', ' ', '\t', '\n', ' ', ' ', 'y', 'o', 'u', 'Y', 'A', 'M', 'b', '-', '_', '1', '.', '!', 'é',
  'you', 'You', 'YOU', "'s", '’s', 'Mira', 'captain',
];
const text = fc.array(fc.constantFrom(...PIECES), { maxLength: 30 }).map((pieces) => pieces.join(''));
const textOrNarration = fc.oneof(text, fc.constantFrom(...NARRATION));

describe('the quoted speech regex', () => {
  it.each(NARRATION)('finds the same spans in %j', (line) => {
    expect(spans(QUOTED_SPEECH_RE, line)).toEqual(spans(REFERENCE_QUOTED_SPEECH_RE, line));
  });

  it('finds the same spans in any text', () => {
    fc.assert(fc.property(textOrNarration, (line) => {
      expect(spans(QUOTED_SPEECH_RE, line)).toEqual(spans(REFERENCE_QUOTED_SPEECH_RE, line));
    }), { numRuns: 5000 });
  });
});

describe('the player-after-quote regex', () => {
  it.each(['," you say', ' you nod', ' , you', ',you', '\n,\n you', ", you're", 'you', ' your', ' ,, you', ' yOU'])(
    'reads %j the same way',
    (after) => expect(PLAYER_AFTER_QUOTE_RE.test(after)).toBe(REFERENCE_PLAYER_AFTER_QUOTE_RE.test(after)),
  );

  it('reads any text the same way', () => {
    fc.assert(fc.property(textOrNarration, (after) => {
      expect(PLAYER_AFTER_QUOTE_RE.test(after)).toBe(REFERENCE_PLAYER_AFTER_QUOTE_RE.test(after));
    }), { numRuns: 5000 });
  });
});

describe('the word before a closing possessive', () => {
  it.each([
    ['the Captain\'s ', 'Captain'],
    ['at Mary’s  ', 'Mary'],
    ['the McGregor\'s ', 'McGregor'],
    ['aBc’ \n', 'Bc'],
    ['James\'  ', 'James'],
    ['Rourke-Smith\'s ', 'Rourke-Smith'],
    ['Bob\'\'s ', undefined],
    ['the captain\'s ', undefined],
    ['the Captain\'s', undefined],
    ['the Captain ', undefined],
  ])('reads %j as %j', (before, word) => {
    expect(wordBeforePossessive(before)).toBe(word);
    expect(REFERENCE_WORD_THEN_POSSESSIVE_RE.exec(before)?.[1]).toBe(word);
  });

  it('reads any text the same way', () => {
    fc.assert(fc.property(textOrNarration, (before) => {
      expect(wordBeforePossessive(before)).toBe(REFERENCE_WORD_THEN_POSSESSIVE_RE.exec(before)?.[1]);
    }), { numRuns: 5000 });
  });
});
