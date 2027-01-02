import { namesAsStored } from '@/lib/turnParticipants';
import { describe, it, expect } from 'vitest';
import {
  selectRegenFallback,
  collectAppearances,
  findTurnNarration,
  capChronological,
  selectSemanticAppearances,
  buildRegenContext,
  REGEN_MAX_PASSAGES,
  REGEN_MAX_CHARS,
  type AppearanceTurn,
} from './discoveredRegen';
import { cleanDiscoveredDescription, DISCOVER_LATER_LABEL, DISCOVER_PASSAGE_LABEL } from './runtimeCharacters';
import { vectorKey } from './memoryRelevance';
import { withMemoryDeleted, withMemoryText } from './turnTextEdits';
import type { ChatMessage } from '@/types';

/** Build an assistant turn message with the given fields. */
function turn(fields: { turnId?: string; narration?: string; entities?: string[]; summary?: string }): ChatMessage {
  return { role: 'assistant', content: JSON.stringify({ narration: 'n', choices: [], stat_changes: [], ...fields }) };
}

/** A unit vector in 2D lifted to the length the cosine helper compares — direction is all that matters. */
function vec(x: number, y: number): Float32Array {
  const length = Math.hypot(x, y);
  return new Float32Array([x / length, y / length]);
}

describe('selectRegenFallback', () => {
  it('prefers diary, then digests, then prose', () => {
    expect(selectRegenFallback({ characterDiaries: true, memoryDigests: true })).toBe('diary');
    expect(selectRegenFallback({ characterDiaries: false, memoryDigests: true })).toBe('digests');
    expect(selectRegenFallback({ characterDiaries: false, memoryDigests: false })).toBe('prose');
  });
});

describe('findTurnNarration', () => {
  const history = [turn({ turnId: 't1', narration: 'She stepped from the reeds.' }), turn({ turnId: 't2', narration: 'Later.' })];

  it('returns the narration of the matching turn', () => {
    expect(findTurnNarration(history, 't1')).toBe('She stepped from the reeds.');
  });

  it('returns empty for a rolled-back or absent turn id', () => {
    expect(findTurnNarration(history, 'gone')).toBe('');
    expect(findTurnNarration(history, undefined)).toBe('');
  });
});

describe('collectAppearances', () => {
  const history = [
    turn({ turnId: 't1', narration: 'Intro passage.', entities: ['Grey Mouse'] }),
    turn({ turnId: 't2', narration: 'Second.', entities: ['Sarah'] }),
    turn({ turnId: 't3', narration: 'Third.', entities: ['grey mouse'], summary: 'The mouse fled.' }),
    turn({ turnId: 't4', narration: 'Fourth.', entities: [] }),
  ];

  it('collects only the turns this character took part in, chronological', () => {
    expect(collectAppearances(history, 'Grey Mouse', namesAsStored).map((a) => a.turnId)).toEqual(['t1', 't3']);
  });

  it('excludes the introducing turn, which rides the message separately', () => {
    expect(collectAppearances(history, 'Grey Mouse', namesAsStored, 't1').map((a) => a.turnId)).toEqual(['t3']);
  });

  it('leaves out the turns of a character who had the name before', () => {
    const nameNow = (name: string, turnId: string | undefined) => (turnId === 't1' && name === 'Grey Mouse' ? 'Old Mouse' : name);
    expect(collectAppearances(history, 'Grey Mouse', { ...namesAsStored, nameNow: nameNow }).map((a) => a.turnId)).toEqual(['t3']);
    expect(collectAppearances(history, 'Old Mouse', { ...namesAsStored, nameNow: nameNow }).map((a) => a.turnId)).toEqual(['t1']);
  });

  it('goes by the id where both have one, and leaves out the turns of a deleted character', () => {
    const named = { ...namesAsStored, idOf: (_name: string, turnId: string | undefined) => (turnId === 't1' ? 'mouse' : 'other') };
    expect(collectAppearances(history, { id: 'mouse', name: 'Sarah' }, named).map((a) => a.turnId)).toEqual(['t1']);
    const gone = { ...namesAsStored, isDeleted: (_name: string, turnId: string | undefined) => turnId === 't1' };
    expect(collectAppearances(history, 'Grey Mouse', gone).map((a) => a.turnId)).toEqual(['t3']);
  });

  it('goes by the name on a turn that has no id for it', () => {
    const named = { ...namesAsStored, idOf: (_name: string, turnId: string | undefined) => (turnId === 't1' ? 'mouse' : undefined) };
    expect(collectAppearances(history, { id: 'mouse', name: 'Grey Mouse' }, named).map((a) => a.turnId)).toEqual(['t1', 't3']);
  });

  it('carries the digest when the turn has one, and leaves it undefined otherwise', () => {
    const [first, third] = collectAppearances(history, 'Grey Mouse', namesAsStored);
    expect(first.summary).toBeUndefined();
    expect(third.summary).toBe('The mouse fled.');
  });

  it('reads a memory the player rewrote as rewritten, and drops one the player deleted', () => {
    const rewritten = withMemoryText({}, 't3', 'The mouse hid in the mill.', 'player');
    expect(collectAppearances(history, 'Grey Mouse', namesAsStored, 't1', rewritten).map((a) => a.summary)).toEqual(['The mouse hid in the mill.']);
    expect(collectAppearances(history, 'Grey Mouse', namesAsStored, 't1', withMemoryDeleted({}, 't3', true)).map((a) => a.summary)).toEqual([undefined]);
  });

  it('matches a name variant, so a coined name and its short form are one character', () => {
    const variant = [turn({ turnId: 'x', narration: 'n', entities: ['Sergeant Aldric'] })];
    expect(collectAppearances(variant, 'Aldric', namesAsStored).map((a) => a.turnId)).toEqual(['x']);
  });
});

describe('capChronological', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ text: `passage ${i}` }));

  it('keeps the newest items up to the count cap, returned chronological', () => {
    const kept = capChronological(items, (i) => i.text);
    expect(kept).toHaveLength(REGEN_MAX_PASSAGES);
    expect(kept[0].text).toBe(`passage ${12 - REGEN_MAX_PASSAGES}`);
    expect(kept[kept.length - 1].text).toBe('passage 11');
  });

  it('stops at the character budget before reaching the count cap', () => {
    const long = Array.from({ length: 6 }, (_, i) => ({ text: `${i}`.padEnd(5000, 'x') }));
    const kept = capChronological(long, (i) => i.text);
    expect(kept).toHaveLength(2); // 5000 + 5000 fits; a third would exceed REGEN_MAX_CHARS
    expect(kept.map((k) => k.text[0])).toEqual(['4', '5']);
  });

  it('keeps one oversized item rather than returning nothing', () => {
    const huge = [{ text: 'x'.repeat(REGEN_MAX_CHARS * 2) }];
    expect(capChronological(huge, (i) => i.text)).toHaveLength(1);
  });

  it('returns empty for no items', () => {
    expect(capChronological([], (i: { text: string }) => i.text)).toEqual([]);
  });
});

describe('selectSemanticAppearances', () => {
  const near: AppearanceTurn = { turnId: 'a', narration: 'n', summary: 'near digest' };
  const far: AppearanceTurn = { turnId: 'b', narration: 'n', summary: 'far digest' };
  const middling: AppearanceTurn = { turnId: 'c', narration: 'n', summary: 'middling digest' };
  const query = vec(1, 0);
  const vectors = new Map([
    [vectorKey('near digest'), vec(1, 0.02)],
    [vectorKey('far digest'), vec(0, 1)],
    [vectorKey('middling digest'), vec(1, 1)],
  ]);

  it('keeps the closest matches and restores chronological order', () => {
    const picked = selectSemanticAppearances([near, far, middling], query, vectors, 2);
    expect(picked?.map((p) => p.turnId)).toEqual(['a', 'c']); // 'far' loses; a-before-c is input order
  });

  it('skips an appearance with no digest or no cached vector', () => {
    const undigested: AppearanceTurn = { turnId: 'd', narration: 'n' };
    const unembedded: AppearanceTurn = { turnId: 'e', narration: 'n', summary: 'never embedded' };
    const picked = selectSemanticAppearances([near, undigested, unembedded], query, vectors, 5);
    expect(picked?.map((p) => p.turnId)).toEqual(['a']);
  });

  it('returns null when nothing is rankable, so the caller can fall to the next source', () => {
    expect(selectSemanticAppearances([{ turnId: 'd', narration: 'n' }], query, vectors)).toBeNull();
    expect(selectSemanticAppearances([], query, vectors)).toBeNull();
  });
});

describe('buildRegenContext', () => {
  /** The mouse, whom turn `t1` introduced. */
  const mouseIn = (history: ChatMessage[]) => ({ history, sourceTurnId: 't1', appearances: collectAppearances(history, 'Grey Mouse', namesAsStored, 't1') });
  const history = [
    turn({ turnId: 't1', narration: 'She stepped from the reeds.', entities: ['Grey Mouse'] }),
    turn({ turnId: 't2', narration: 'She stole the ration tin.', entities: ['Grey Mouse'], summary: 'The mouse stole food.' }),
  ];

  it('pairs the introducing passage with prose appearances when no memory feature is on', () => {
    const ctx = buildRegenContext({ ...mouseIn(history), fallback: 'prose' });
    expect(ctx).toEqual({ source: 'prose', firstPassage: 'She stepped from the reeds.', supplemental: ['She stole the ration tin.'] });
  });

  it('uses digests when that is the chosen source', () => {
    const ctx = buildRegenContext({ ...mouseIn(history), fallback: 'digests' });
    expect(ctx.source).toBe('digests');
    expect(ctx.supplemental).toEqual(['The mouse stole food.']);
  });

  it('uses the supplied diary entries when that is the chosen source', () => {
    const ctx = buildRegenContext({
      ...mouseIn(history), fallback: 'diary',
      diaryEntries: ['I was hungry.', 'They did not see me.'],
    });
    expect(ctx.source).toBe('diary');
    expect(ctx.supplemental).toEqual(['I was hungry.', 'They did not see me.']);
  });

  it('uses exactly one source: the diary tier never also carries digests or prose', () => {
    const ctx = buildRegenContext({
      ...mouseIn(history), fallback: 'diary', diaryEntries: ['I was hungry.'],
    });
    expect(ctx.supplemental).toEqual(['I was hungry.']);
    expect(ctx.supplemental.join('\n')).not.toContain('ration tin');
    expect(ctx.supplemental.join('\n')).not.toContain('stole food');
  });

  it('puts the closest memories before the fallback', () => {
    const vectors = new Map([[vectorKey('The mouse stole food.'), vec(1, 0)]]);
    const ctx = buildRegenContext({
      ...mouseIn(history), fallback: 'diary', diaryEntries: ['I was hungry.'],
      semantic: { queryVec: vec(1, 0), vectorsByKey: vectors },
    });
    expect(ctx.source).toBe('semantic');
    expect(ctx.supplemental).toEqual(['The mouse stole food.']);
  });

  it('goes to the fallback when no memory of the character can be ranked', () => {
    const input = { ...mouseIn(history), diaryEntries: ['I was hungry.'] };
    const unranked = { queryVec: vec(1, 0), vectorsByKey: new Map<string, Float32Array>() };
    expect(buildRegenContext({ ...input, fallback: 'diary', semantic: unranked }).supplemental).toEqual(['I was hungry.']);
    expect(buildRegenContext({ ...input, fallback: 'diary', semantic: null }).supplemental).toEqual(['I was hungry.']);
    // Summaries off: the stored one stays out of the fallback.
    expect(buildRegenContext({ ...input, fallback: 'prose', semantic: unranked }).supplemental).toEqual(['She stole the ration tin.']);
  });

  it('falls through diary and digests together when both are empty', () => {
    const bare = [
      turn({ turnId: 't1', narration: 'Intro.', entities: ['Grey Mouse'] }),
      turn({ turnId: 't2', narration: 'Undigested later turn.', entities: ['Grey Mouse'] }),
    ];
    const ctx = buildRegenContext({ ...mouseIn(bare), fallback: 'diary', diaryEntries: [] });
    expect(ctx.source).toBe('prose');
    expect(ctx.supplemental).toEqual(['Undigested later turn.']);
  });

  it('yields an empty supplemental when the character has never appeared since', () => {
    const only = [turn({ turnId: 't1', narration: 'Intro.', entities: ['Grey Mouse'] })];
    const ctx = buildRegenContext({ ...mouseIn(only), fallback: 'prose' });
    expect(ctx.supplemental).toEqual([]);
    expect(ctx.firstPassage).toBe('Intro.');
  });
});

describe('cleanDiscoveredDescription with the rewrite labels', () => {
  it('cuts a parroted regen label and everything after it', () => {
    const raw = `A wiry scavenger who trusts nobody.\n\n${DISCOVER_LATER_LABEL}\nShe stole the tin and ran.`;
    expect(cleanDiscoveredDescription(raw, 'Grey Mouse')).toBe('A wiry scavenger who trusts nobody.');
  });

  it('cuts the first-passage label too', () => {
    const raw = `A wiry scavenger.\n${DISCOVER_PASSAGE_LABEL}\nShe stepped from the reeds.`;
    expect(cleanDiscoveredDescription(raw, 'Grey Mouse')).toBe('A wiry scavenger.');
  });

  it('leaves a clean description untouched', () => {
    expect(cleanDiscoveredDescription('A wiry scavenger.', 'Grey Mouse')).toBe('A wiry scavenger.');
  });

  it('strips a leading bare "Name:" echo', () => {
    expect(cleanDiscoveredDescription('Grey Mouse: A wiry scavenger.', 'Grey Mouse')).toBe('A wiry scavenger.');
  });
});
