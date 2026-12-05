/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, replayQuietly, runScriptRun, type PlaythroughRead, type ScriptRunInput, type TurnCodeState } from './scriptLanding';
import { authoredData, held, livePlaythrough, strength } from '@/test/scriptLandingFixture';
import { fakeScriptLandingPort } from './scriptLandingFakePort';
import { phValues } from '@/test/placeholderValues';
import type { RunTiming } from '@/lib/statCodeTiming';
import type { CodePins, Dictionary, Placeholder } from '@/types';

/** A live turn's text reads what the turn's earlier runs left, not the render (Q34, Q35). */

const mood: Placeholder = { id: 'mood', name: 'Mood', values: phValues(['calm', 'angry']) };
const book: Dictionary = { id: 'book', name: 'Lore', entries: [{ id: 'gate', name: 'Gate', key: ['gate'], value: 'The gate is {Mood}.' }] };
// The world rolls Mood angry; the before box pins it calm; the After script offers the entry, then pins Mood angry.
const ROLL = 'angry';
const world = authoredData(
  [
    { id: 'box', timing: 'before', code: 'placeholders.Mood.value = "calm";' },
    { id: 'after0', timing: 'after', code: 'turn.choices = [dictionaries.Lore.entries.Gate.value]; placeholders.Mood.value = "angry";' },
  ],
  { stats: [strength(0)], placeholders: { placeholders: [mood], rolls: { world: { mood: ROLL } }, dictionaries: [book] } },
);
const inputAt = (timing: RunTiming): ScriptRunInput => ({
  before: [strength(6)], afterAsks: [strength(6)], asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing,
});

const stateWith = (codePins: CodePins): TurnCodeState => ({
  globalStats: [strength(6)], codePins, loreToggles: {}, mediaOverrides: {}, globalTraits: [], disabledTraitIds: [],
  appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
});
/** The turn's start: no pin, so Mood reads its roll. */
const turnStart = stateWith({});

/**
 * A read whose render holds `livePins`. The resolvers fill one chip from the pins they are handed, else the roll: a
 * stand-in for the render's placeholder resolver, which these tests do not cover.
 */
const readWith = (livePins: CodePins, source: PlaythroughRead['source'], base: TurnCodeState | undefined): PlaythroughRead => {
  const live = livePlaythrough([strength(6)], []);
  const fill = (pins: Record<string, string>, text: string) => text.replaceAll('{Mood}', pins.mood ?? ROLL);
  const pins = Object.fromEntries(Object.entries(livePins).map(([id, value]) => [id, String(value)]));
  return {
    ...live, source, ...(base && { base }), items: held([]),
    code: { ...live.code, codePins: livePins, pins },
    resolveFor: fill, resolvePH: (text) => fill(pins, text),
  };
};

const choicesOf = async (read: PlaythroughRead, over: TurnCodeState) => {
  const run = assembleScriptRun(world, read, inputAt('after'));
  return (await replayQuietly(fakeScriptLandingPort().port, run, { over, choicesOnly: true }))?.result.choices;
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("a live run's text pins (Q34, Q35)", () => {
  it("resolves the After batch's text under the pin the before box left, while the render still holds the roll", async () => {
    // The before box runs and lands; React has not committed its pin, so the render still reads the roll.
    const box = assembleScriptRun(world, readWith({}, 'live', turnStart), inputAt('before'));
    const left = (await runScriptRun(fakeScriptLandingPort().port, box, { mode: 'live' }))?.written;
    if (!left) throw new Error('the before box left no state');
    expect(left.codePins).toEqual({ mood: 'calm' });
    expect(await choicesOf(readWith({}, 'live', left), left)).toEqual(['The gate is calm.']);
  });

  it("resolves a live run with no base under the render's pins", async () => {
    expect(await choicesOf(readWith({ mood: 'calm' }, 'live', undefined), stateWith({ mood: 'calm' }))).toEqual(['The gate is calm.']);
    expect(await choicesOf(readWith({}, 'live', undefined), turnStart)).toEqual(['The gate is angry.']);
  });

  it("resolves a between-turns run under the render's pins", async () => {
    // Its base is a copy of the live state; a base that differs shows which pins the text reads.
    const base = stateWith({ mood: 'calm' });
    expect(await choicesOf(readWith({}, 'liveBase', base), base)).toEqual(['The gate is angry.']);
  });
});
