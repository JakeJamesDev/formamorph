import { describe, it, expect } from 'vitest';
import {
  REHYDRATE_SIM_THRESHOLD,
  REHYDRATE_DUP_THRESHOLD,
  REHYDRATE_MAX,
  REHYDRATE_COOLDOWN_TURNS,
  REHYDRATE_MARGIN,
  REHYDRATE_MARGIN_MIN_BAND,
  selectSemanticRehydrations,
  rehydrationCooldownBlocked,
} from './semanticRehydration';
import { vectorKey } from './memoryRelevance';
import type { BandTurn } from './turnBanding';
import type { ChatMessage } from '@/types';

const turn = (i: number, summary?: string): BandTurn => ({
  index: i * 2 + 1,
  turnId: `t${i}`,
  userMsg: { role: 'user', content: `a${i}` } as ChatMessage,
  gameText: `g${i}`,
  summary,
});

// 3-dim unit-ish vectors are enough: cosine of pre-normalized vectors is the dot product.
const vec = (...vals: number[]) => new Float32Array(vals);
const vectors = (entries: Array<[string, Float32Array]>) =>
  new Map(entries.map(([text, v]) => [vectorKey(text), v] as const));

describe('selectSemanticRehydrations', () => {
  const query = vec(1, 0, 0);

  it('ranks by similarity, drops sub-threshold turns, and caps the count', () => {
    const band = [turn(0, 'far'), turn(1, 'best'), turn(2, 'good'), turn(3, 'ok')];
    const v = vectors([
      ['far', vec(0.1, 0.99, 0)],   // below threshold
      ['best', vec(0.9, 0, 0.44)],
      ['good', vec(0.7, 0.71, 0)],
      ['ok', vec(0.6, 0, 0.8)],
    ]);
    const out = selectSemanticRehydrations(band, [], query, v);
    expect(out).toEqual(['t1', 't2']); // best-first, capped at REHYDRATE_MAX
    expect(REHYDRATE_MAX).toBe(2);
  });

  it('skips a near-duplicate of an already-chosen turn — the freeze guard', () => {
    const band = [turn(0, 'charged one'), turn(1, 'charged two'), turn(2, 'distinct')];
    const v = vectors([
      ['charged one', vec(0.9, 0.44, 0)],
      ['charged two', vec(0.89, 0.46, 0)], // ~0.99 similar to the first
      ['distinct', vec(0.6, -0.55, 0.58)],
    ]);
    const out = selectSemanticRehydrations(band, [], query, v);
    expect(out).toEqual(['t0', 't2']); // the twin is skipped, the distinct scene takes the slot
  });

  it('keeps two scenes that share a subject but are no near-duplicates', () => {
    const band = [turn(0, 'first visit'), turn(1, 'second visit')];
    const v = vectors([['first visit', vec(0.9, 0.436, 0)], ['second visit', vec(0.9, -0.1, 0.424)]]); // ~0.77 alike
    expect(selectSemanticRehydrations(band, [], query, v)).toEqual(['t0', 't1']);
  });

  it('skips a near-duplicate of a floor turn — the scene already rides verbatim', () => {
    const band = [turn(0, 'old charged')];
    const floor = [turn(9, 'recent charged')];
    const v = vectors([
      ['old charged', vec(0.9, 0.44, 0)],
      ['recent charged', vec(0.9, 0.43, 0)],
    ]);
    expect(selectSemanticRehydrations(band, floor, query, v)).toEqual([]);
  });

  it('ignores turns without a cached vector or digest instead of failing', () => {
    const band = [turn(0, 'unembedded'), turn(1, undefined), turn(2, 'ready')];
    const v = vectors([['ready', vec(0.9, 0, 0.44)]]);
    expect(selectSemanticRehydrations(band, [], query, v)).toEqual(['t2']);
  });

  it('excludes blocked (cooling-down) turns and lets the runner-up take the slot', () => {
    const band = [turn(0, 'best'), turn(1, 'good'), turn(2, 'ok')];
    const v = vectors([
      ['best', vec(0.9, 0, 0.44)],
      ['good', vec(0.7, 0.71, 0)],
      ['ok', vec(0.6, 0, 0.8)],
    ]);
    const out = selectSemanticRehydrations(band, [], query, v, new Set(['t0']));
    expect(out).toEqual(['t1', 't2']);
  });

  it('gives the place of a scene that does not fit to the next one, also to its near-duplicate', () => {
    const band = [turn(0, 'huge'), turn(1, 'huge twin'), turn(2, 'good'), turn(3, 'ok')];
    const v = vectors([
      ['huge', vec(0.9, 0.44, 0)],
      ['huge twin', vec(0.89, 0.46, 0)],
      ['good', vec(0.7, -0.71, 0)],
      ['ok', vec(0.6, 0, 0.8)],
    ]);
    const offered: string[] = [];
    const take = (id: string) => { offered.push(id); return id !== 't0'; };
    expect(selectSemanticRehydrations(band, [], query, v, null, take)).toEqual(['t1', 't2']);
    expect(offered).toEqual(['t0', 't1', 't2']);
  });

  it('keeps the bar of the whole band after a scene that does not fit', () => {
    const simsIn = [0.58, 0.6, 0.62, 0.64, 0.66, 0.84];
    const band = simsIn.map((_s, i) => turn(i, `c${i}`));
    const v = vectors(simsIn.map((s, i) => [`c${i}`, vec(s, Math.sqrt(1 - s * s), 0)] as [string, Float32Array]));
    expect(selectSemanticRehydrations(band, [], query, v, null, (id) => id !== 't5')).toEqual([]);
  });

  it('fires nothing in a flat same-cast band even when everything clears the floor — the margin', () => {
    // Five candidates all above the 0.55 floor but within 0.08 of each other: no scene stands out
    // from the world's baseline relatedness, so no recall (the repeat.json failure shape).
    const simsIn = [0.58, 0.6, 0.62, 0.64, 0.66];
    const band = simsIn.map((_s, i) => turn(i, `flat${i}`));
    const v = vectors(simsIn.map((s, i) => [`flat${i}`, vec(s, Math.sqrt(1 - s * s), 0)] as [string, Float32Array]));
    expect(selectSemanticRehydrations(band, [], query, v)).toEqual([]);
    expect(REHYDRATE_MARGIN_MIN_BAND).toBe(5);
  });

  it('fires only the standout that beats the band median by the margin', () => {
    const simsIn = [0.58, 0.6, 0.62, 0.64, 0.66, 0.84]; // median 0.63, bar 0.78 → only 0.84
    const band = simsIn.map((_s, i) => turn(i, `c${i}`));
    const v = vectors(simsIn.map((s, i) => [`c${i}`, vec(s, Math.sqrt(1 - s * s), 0)] as [string, Float32Array]));
    expect(selectSemanticRehydrations(band, [], query, v)).toEqual(['t5']);
    expect(REHYDRATE_MARGIN).toBe(0.15);
  });

  it('keeps the floor-only rule below the minimum band size', () => {
    // Four flat candidates — margin would kill them all, but the band is too small for a median bar.
    const simsIn = [0.58, 0.6, 0.62, 0.64];
    const band = simsIn.map((_s, i) => turn(i, `s${i}`));
    const v = vectors(simsIn.map((s, i) => [`s${i}`, vec(s, i % 2 ? Math.sqrt(1 - s * s) : -Math.sqrt(1 - s * s), 0)] as [string, Float32Array]));
    expect(selectSemanticRehydrations(band, [], query, v)).toEqual(['t3', 't2']);
  });

  it('ships with sane guards', () => {
    expect(REHYDRATE_SIM_THRESHOLD).toBeGreaterThan(0);
    expect(REHYDRATE_DUP_THRESHOLD).toBeGreaterThan(REHYDRATE_SIM_THRESHOLD);
    expect(REHYDRATE_DUP_THRESHOLD).toBeLessThan(1);
  });
});

describe('rehydrationCooldownBlocked', () => {
  it('blocks a scene for the cooldown window, then releases it — no consecutive-turn repeat', () => {
    const fired = new Map([['t0', 29]]);
    // Fired on turn 29 with N=3: blocked on 30 and 31, eligible again on 32.
    expect(rehydrationCooldownBlocked(fired, 30).has('t0')).toBe(true);
    expect(rehydrationCooldownBlocked(fired, 31).has('t0')).toBe(true);
    expect(rehydrationCooldownBlocked(fired, 32).has('t0')).toBe(false);
    expect(REHYDRATE_COOLDOWN_TURNS).toBe(3);
  });

  it('does not block a same-turn re-roll or a rolled-back save', () => {
    const fired = new Map([['t0', 29]]);
    expect(rehydrationCooldownBlocked(fired, 29).size).toBe(0); // re-roll of the firing turn
    expect(rehydrationCooldownBlocked(fired, 20).size).toBe(0); // load of an earlier save
  });
});
