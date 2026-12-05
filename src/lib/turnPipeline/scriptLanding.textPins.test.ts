/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, replayQuietly, withReplayView, type PlaythroughRead, type ScriptRunInput, type TurnCodeState } from './scriptLanding';
import { authoredData, held, livePlaythrough, strength } from '@/test/scriptLandingFixture';
import { fakeScriptLandingPort } from './scriptLandingFakePort';
import { phValues } from '@/test/placeholderValues';
import type { CodePins, Dictionary, Placeholder } from '@/types';

const mood: Placeholder = { id: 'mood', name: 'Mood', values: phValues(['calm', 'angry']) };
const book: Dictionary = { id: 'book', name: 'Lore', entries: [{ id: 'gate', name: 'Gate', key: ['gate'], value: 'The gate is {Mood}.' }] };
const world = authoredData(
  [{ id: 'after0', timing: 'after', code: 'turn.choices = [dictionaries.Lore.entries.Gate.value]; placeholders.Mood.value = "angry";' }],
  { stats: [strength(0)], placeholders: { placeholders: [mood], rolls: { world: { mood: 'calm' } }, dictionaries: [book] } },
);
const input: ScriptRunInput = {
  before: [strength(6)], afterAsks: [strength(6)], asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing: 'after',
};

/** The turn's base: the pins it started with, Mood calm. */
const base: TurnCodeState = {
  globalStats: [strength(6)], codePins: { mood: 'calm' }, loreToggles: {}, mediaOverrides: {}, globalTraits: [], disabledTraitIds: [],
  appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
};

/**
 * A read whose render holds `livePins`. The resolvers fill one chip from the pins they are handed, a stand-in for the
 * render's placeholder resolver, which these tests do not cover.
 */
const readWith = (livePins: CodePins, source: PlaythroughRead['source']): PlaythroughRead => {
  const live = livePlaythrough([strength(6)], []);
  const fill = (pins: Record<string, string>, text: string) => text.replaceAll('{Mood}', pins.mood ?? '');
  const pins = { mood: String(livePins.mood) };
  return {
    ...live, source, base, items: held([]),
    code: { ...live.code, codePins: livePins, pins },
    resolveFor: fill, resolvePH: (text) => fill(pins, text),
  };
};

const choicesOf = async (read: PlaythroughRead) => {
  const run = assembleScriptRun(world, read, input);
  return (await replayQuietly(fakeScriptLandingPort().port, run, { over: base, choicesOnly: true }))?.result.choices;
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("a replayed script's text pins (Q28)", () => {
  it("resolves a replay's text under the base's pins, not the pins the render holds", async () => {
    // The render holds the value the script set later in the turn.
    const read = withReplayView(readWith({ mood: 'angry' }, 'preTurn'), { textAtBase: true });
    expect(await choicesOf(read)).toEqual(['The gate is calm.']);
  });

  it("leaves a live run's text on the render's pins, even where its base differs", async () => {
    expect(await choicesOf(readWith({ mood: 'angry' }, 'live'))).toEqual(['The gate is angry.']);
  });});
