import { describe, it, expect } from 'vitest';
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { experimentalSystemPrompt } from '@/components/game/ExperimentalPrompts';
import { chipValues } from './chipValues/chipValues';
import { sampleChipScene } from './chipValues/sampleScene';
import type { ChipScene } from './chipValues/chipScene';
import { buildNarrationPrompt } from './turnPipeline/narrationPrompt';
import { buildEffectsContext, buildPlayerEffectLines, type EffectsScene } from './effectsContext';
import type { Effect, ModifierCopy, ModifierLedger } from '@/types';

const effect = (id: string, name: string, description: string, over: Partial<Effect> = {}): Effect => ({
  id, name, description, duration: { kind: 'time', hours: 1 }, statRows: [], traitRows: [], ...over,
});
const copy = (copyId: string, effectId: string, endsAt?: number): ModifierCopy =>
  ({ copyId, origin: { kind: 'effect' as const, effectId }, startedAt: 0, ...(endsAt !== undefined && { endsAt }), values: {} });

const poisoned = effect('poisoned', 'Poisoned', 'Venom works through the blood.');
const cursed = effect('cursed', 'Cursed', 'Bad luck follows every step.', { hidden: true });
const untold = effect('marked', 'Quest Marker', 'Tracks the errand.', { tellNarrator: false });
const blessed = effect('blessed', 'Blessed', 'A warm light rests on the shoulders.');
const EFFECTS = [poisoned, cursed, untold, blessed];

/** The sample scene with `ledger` on it: Wren is In Scene, the gull is here but not In Scene. */
const scene = (ledger: ModifierLedger): ChipScene => ({ ...sampleChipScene(), effects: EFFECTS, modifierLedger: ledger });

/** The default narration prompt as the narrator receives it over `chips`. */
const narration = (chips: ChipScene, template = defaultSystemPrompt) => buildNarrationPrompt({
  template, ctx: chipValues(chips), action: 'look around', history: [], dictionary: [], actionVec: null, semanticLore: false,
  embedVectors: new Map(), language: 'English', paragraphLimit: 'none', maxTokens: 512, markdownOutput: true,
  sectionStyle: 'markdown', resolvePH: (text) => text,
}).prompt;

describe('the narration prompt’s Effects', () => {
  const ledger: ModifierLedger = {
    traveler: [copy('a', 'blessed', 63)],
    wren: [copy('b', 'poisoned', 61), copy('c', 'cursed'), copy('d', 'marked', 60)],
    gull: [copy('e', 'poisoned', 62)],
  };

  it('tells the narrator the player’s and each In Scene entity’s told Effects with time left, a Hidden one marked', () => {
    const prompt = narration(scene(ledger));
    expect(prompt).toContain('## Effects');
    expect(prompt).toContain('- **Traveler**\n  - Blessed (5 hours left): A warm light rests on the shoulders.\n');
    expect(prompt).toContain('- **Wren**\n  - Poisoned (3 hours left): Venom works through the blood.\n  - Cursed (unknown to the player): Bad luck follows every step.\n');
  });

  it('leaves out an Effect with Tell the AI off, and an entity here but not In Scene', () => {
    const prompt = narration(scene(ledger));
    expect(prompt).not.toContain('Quest Marker');
    expect(prompt).not.toContain('a gull**\n  - Poisoned');
    expect(prompt.match(/Poisoned/g)).toHaveLength(1);
  });

  it('sends no Effects section when nobody is under a told Effect', () => {
    expect(narration(scene({ wren: [copy('d', 'marked')], gull: [copy('e', 'poisoned')] }))).not.toContain('## Effects');
  });

  it('rides in the experimental narration prompt too', () => {
    expect(narration(scene(ledger), experimentalSystemPrompt)).toContain('Cursed (unknown to the player)');
  });
});

describe('buildEffectsContext', () => {
  const base: EffectsScene = {
    effects: EFFECTS, items: [], ledger: {}, now: 0, player: { name: 'You', holderIds: ['me', 'body'] }, holders: [{ id: 'wren', name: 'Wren' }],
  };

  it('lists a Stack Effect once with its copy count and its soonest copy’s time left, soonest end first, Permanent last', () => {
    const text = buildEffectsContext({ ...base, ledger: { wren: [copy('1', 'cursed'), copy('2', 'poisoned', 9), copy('3', 'poisoned', 4), copy('4', 'blessed', 6)] } }, 'simple');
    expect(text).toBe('Wren\n  Poisoned (×2, 4 hours left): Venom works through the blood.\n  Blessed (6 hours left): A warm light rests on the shoulders.\n  Cursed (unknown to the player): Bad luck follows every step.\n');
    // A Permanent copy beside a timed one: the timed copy ends first, as the Effects tab shows it.
    expect(buildEffectsContext({ ...base, ledger: { wren: [copy('1', 'poisoned'), copy('2', 'poisoned', 30)] } }, 'simple'))
      .toBe('Wren\n  Poisoned (×2, 30 hours left): Venom works through the blood.\n');
  });

  it('marks an Effect unknown when every copy goes by a hidden or unidentified item face, and names its real name', () => {
    const faced = (id: string, face: 'hidden' | 'unidentified') => ({ ...copy(id, 'poisoned', 3), [face]: true });
    const text = (copies: ModifierCopy[]) => buildEffectsContext({ ...base, ledger: { wren: copies } }, 'simple');
    expect(text([faced('1', 'hidden')])).toBe('Wren\n  Poisoned (unknown to the player, 3 hours left): Venom works through the blood.\n');
    expect(text([faced('1', 'unidentified'), faced('2', 'hidden')])).toBe('Wren\n  Poisoned (×2, unknown to the player, 3 hours left): Venom works through the blood.\n');
    // One copy the player sees by name makes the Effect known.
    expect(text([faced('1', 'hidden'), copy('2', 'poisoned', 5)])).toBe('Wren\n  Poisoned (×2, 3 hours left): Venom works through the blood.\n');
  });

  it('gives the player’s own Effects as lines, worded as the block words them, and nothing for others', () => {
    const scene = { ...base, ledger: { me: [copy('1', 'blessed')], body: [copy('2', 'poisoned', 1)], wren: [copy('3', 'cursed')] } };
    expect(buildPlayerEffectLines(scene)).toBe('- Poisoned (1 hour left): Venom works through the blood.\n- Blessed: A warm light rests on the shoulders.');
    expect(buildPlayerEffectLines({ ...base, ledger: { me: [{ ...copy('1', 'poisoned', 3), hidden: true }] } }))
      .toBe('- Poisoned (unknown to the player, 3 hours left): Venom works through the blood.');
    expect(buildPlayerEffectLines({ ...base, ledger: { wren: [copy('1', 'poisoned', 3)] } })).toBe('');
  });

  it('gathers the player’s Effects from every played holder into one block', () => {
    const text = buildEffectsContext({ ...base, ledger: { me: [copy('1', 'blessed')], body: [copy('2', 'poisoned', 1)] } }, 'simple');
    expect(text).toBe('You\n  Poisoned (1 hour left): Venom works through the blood.\n  Blessed: A warm light rests on the shoulders.\n');
  });

  it('reads an Effect with no description by name, and escapes XML', () => {
    const plain = effect('plain', 'Wet & Cold', '');
    const text = buildEffectsContext({ ...base, effects: [plain], ledger: { wren: [copy('1', 'plain')] } }, 'xml');
    expect(text).toBe('<holder>\n  <name>Wren</name>\n  <effect>Wet &amp; Cold</effect>\n</holder>\n');
  });

  it('reads N/A when no copy names an authored, told Effect', () => {
    expect(buildEffectsContext({ ...base, ledger: { wren: [copy('1', 'gone'), copy('2', 'marked')] } }, 'markdown')).toBe('N/A');
  });
});
