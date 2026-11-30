import { describe, it, expect } from 'vitest';
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { chipValues } from './chipValues/chipValues';
import { sampleChipScene } from './chipValues/sampleScene';
import { buildNarrationPrompt } from './turnPipeline/narrationPrompt';
import { buildEffectsContext, timeLeftText, type EffectsScene } from './effectsContext';
import type { Effect, Item, ModifierCopy } from '@/types';

const poisoned: Effect = { id: 'poisoned', name: 'Poisoned', description: 'Venom works through the blood.', duration: { kind: 'time', hours: 1 }, statRows: [], traitRows: [] };
const tonic: Item = { id: 'tonic', name: 'Fire Tonic', aiSummary: 'Warms the blood.', aiDescription: 'A long brew note.', modifiers: [], equipRequires: [] };
const salve: Item = { id: 'salve', name: 'Bone Salve', aiDescription: 'Knits cracked bone.', modifiers: [], equipRequires: [] };

const row = (copyId: string, itemId: string, rowId: string, endsAt: number, over: Partial<ModifierCopy> = {}): ModifierCopy =>
  ({ copyId, origin: { kind: 'row', itemId, rowId }, startedAt: 0, endsAt, values: { health: 7 }, itemId, ...over });
const named = (copyId: string, endsAt: number): ModifierCopy =>
  ({ copyId, origin: { kind: 'effect', effectId: 'poisoned' }, startedAt: 0, endsAt, values: {} });

const base: EffectsScene = {
  effects: [poisoned], items: [tonic, salve], ledger: {}, now: 10, player: { name: 'You', holderIds: ['me'] }, holders: [{ id: 'wren', name: 'Wren' }],
};
const text = (copies: ModifierCopy[], holder = 'me') => buildEffectsContext({ ...base, ledger: { [holder]: copies } }, 'simple');

describe('timed plain Modifiers in the Effects block', () => {
  it('names the source with its short AI description, else the full one, and the time left, with no amounts', () => {
    expect(text([row('1', 'tonic', 'a', 13)])).toBe('You\n  Fire Tonic (3 hours left): Warms the blood.\n');
    expect(text([row('1', 'salve', 'a', 10.5)])).toBe('You\n  Bone Salve (under an hour left): Knits cracked bone.\n');
  });

  it('drops a copy whose time ran out before the ledger removed it', () => {
    expect(text([row('1', 'tonic', 'a', 10)])).toBe('N/A');
    expect(text([row('1', 'tonic', 'a', 9), row('2', 'salve', 'a', 12)])).toBe('You\n  Bone Salve (2 hours left): Knits cracked bone.\n');
  });

  it('counts applications, not rows, and sorts with named Effects by soonest end', () => {
    const copies = [row('1', 'tonic', 'a', 16), row('2', 'tonic', 'b', 14), row('3', 'tonic', 'a', 20), named('4', 12)];
    expect(text(copies)).toBe('You\n  Poisoned (2 hours left): Venom works through the blood.\n  Fire Tonic (×2, 4 hours left): Warms the blood.\n');
    expect(text([row('1', 'tonic', 'a', 16), row('2', 'tonic', 'b', 14)])).toBe('You\n  Fire Tonic (4 hours left): Warms the blood.\n');
  });

  it('leaves out while-held sources: owned, equipped and trait copies, and Effects held by an item', () => {
    const held: ModifierCopy[] = [
      { copyId: 'h1', origin: { kind: 'held', itemId: 'tonic', when: 'owned' }, startedAt: 0, values: { health: 2 }, itemId: 'tonic' },
      { copyId: 'h2', origin: { kind: 'held', itemId: 'salve', when: 'equipped', instanceId: 'i1' }, startedAt: 0, values: {}, itemId: 'salve' },
      { copyId: 'h3', origin: { kind: 'trait', ownerId: null, traitId: 't' }, startedAt: 0, values: { health: 1 } },
      { copyId: 'h4', origin: { kind: 'effect', effectId: 'poisoned', held: { itemId: 'tonic', when: 'owned', rowId: 'r' } }, startedAt: 0, values: {} },
    ];
    expect(text(held)).toBe('N/A');
  });

  it('marks a source unknown when every copy goes by a hidden or unidentified face, still under its real name', () => {
    expect(text([row('1', 'tonic', 'a', 13, { hidden: true })], 'wren')).toBe('Wren\n  Fire Tonic (unknown to the player, 3 hours left): Warms the blood.\n');
    expect(text([row('1', 'tonic', 'a', 13, { unidentified: true }), row('2', 'tonic', 'a', 15)], 'wren')).toBe('Wren\n  Fire Tonic (×2, 3 hours left): Warms the blood.\n');
  });

  it('skips a row whose item is gone', () => {
    expect(text([row('1', 'gone', 'a', 13)])).toBe('N/A');
  });

  it('reaches the narration prompt at the scene’s game time', () => {
    const scene = { ...sampleChipScene(), items: [tonic], effects: [], modifierLedger: { traveler: [row('1', 'tonic', 'a', 66)] }, gameTime: 58 };
    const prompt = buildNarrationPrompt({
      template: defaultSystemPrompt, ctx: chipValues(scene), action: 'look around', history: [], dictionary: [], actionVec: null, semanticLore: false,
      embedVectors: new Map(), language: 'English', paragraphLimit: 'none', maxTokens: 512, markdownOutput: true,
      sectionStyle: 'markdown', resolvePH: (value) => value,
    }).prompt;
    expect(prompt).toContain('- **Traveler**\n  - Fire Tonic (8 hours left): Warms the blood.\n');
  });
});

describe('timeLeftText', () => {
  it('reads whole hours under two days, then whole days', () => {
    expect([0.2, 1, 1.4, 2.6, 47, 47.6, 48, 80].map(timeLeftText)).toEqual([
      'under an hour left', '1 hour left', '1 hour left', '3 hours left', '47 hours left', '2 days left', '2 days left', '3 days left',
    ]);
  });
});
