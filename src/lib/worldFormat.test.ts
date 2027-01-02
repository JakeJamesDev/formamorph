import { describe, expect, it } from 'vitest';
import fixtures from './__fixtures__/world-formats.json';
import { WORLD_FORMAT, WORLD_FORMATS, detectWorldFormat } from './worldFormat';
import { migrateWorld } from './version';
import { stampContent } from './contentFormat';
import { joinToken } from './promptVariables';
import { ITEM_EFFECTS_NOTE, SKILL_EFFECTS_NOTE } from './lockedChips';

const { cases } = fixtures as { cases: Array<{ format: number; signal: string; world: Record<string, unknown> }> };

describe('the world detector', () => {
  it.each(cases.map((c) => [c.format, c.signal, c.world] as const))('detects format %i from its %s', (format, _signal, world) => {
    expect(detectWorldFormat(world)).toBe(format);
  });

  it('has a fixture for every signal of every format', () => {
    const covered = new Set(cases.map((c) => `${c.format}:${c.signal}`));
    const missing = WORLD_FORMATS.flatMap((entry) => entry.signals.map((s) => `${entry.format}:${s.name}`)).filter((key) => !covered.has(key));
    expect(missing).toEqual([]);
  });

  it('numbers its formats 1 up with no gap, and every format past 1 has a signal', () => {
    expect(WORLD_FORMATS.map((entry) => entry.format)).toEqual(Array.from({ length: WORLD_FORMAT }, (_, i) => i + 1));
    expect(WORLD_FORMATS.slice(1).filter((entry) => !entry.signals.length)).toEqual([]);
  });

  it('reads content with no signal as format 1', () => {
    expect(detectWorldFormat({ worldOverview: { name: 'W' }, entities: [], stats: [] })).toBe(1);
    expect(detectWorldFormat(null)).toBe(1);
  });

  describe('on scripts that read Skills', () => {
    const formatOf = (code: string) => detectWorldFormat({ worldOverview: { name: 'W' }, scripts: [{ id: 's', timing: 'after', code }] });

    it.each([
      'const skills = 3; stats.Health.value = skills;',
      'let skills = {}; skills.Fire = 1; stats.Health.value = skills.Fire;',
      'function best(skills) { return skills.length; }',
      'const note = "Her skills. grew";',
      '// Counts the skills.',
      'const sheet = { skills: 2 }; stats.Health.value = 1;',
      'let a,\n  skills; skills = [1]; stats.Health.value = skills.length;',
      'const { skills } = persona.stats; stats.Health.value = skills.value;',
    ])('leaves an author\u2019s own word alone: %s', (code) => { expect(formatOf(code)).toBeLessThan(16); });

    it.each([
      'for (const one of owner.skills) { if (one.usable) break; }',
      'if (entities.Mira.skills.length) stats.Health.value = 1;',
      'const mend = skills["Mend"];',
      'const skills = owner.skills; if (skills.length) stats.Health.value = 1;',
      'const { skills } = persona; stats.Health.value = skills.length;',
      'for (const name of Object.keys(skills)) { stats.Health.value += 1; }',
      'if (args.targets[0].skills.length) stats.Health.value = 1;',
      'let a\nif (skills.Mend.id) a = 1',
    ])('finds the read in: %s', (code) => { expect(formatOf(code)).toBe(16); });
  });

  it('puts a custom stat prompt with either shipped note on format 16, and one without an effects chip on its lower format', () => {
    const formatOf = (statUpdatesPrompt: string) => detectWorldFormat({ worldOverview: { name: 'W', promptOverrides: { statUpdatesPrompt } } });
    for (const note of [ITEM_EFFECTS_NOTE, SKILL_EFFECTS_NOTE]) expect(formatOf(`Track.${note}`)).toBe(16);
    for (const text of ['Track.', 'Track. <STATS DESCRIPTION> <EFFECTS>', 'Skip the ITEM EFFECTS.']) expect(formatOf(text)).toBe(1);
  });

  it('puts a prompt whose chip holds a quote on format 16, and the same chip without one on its lower format', () => {
    const formatOf = (pre: string) => detectWorldFormat({
      worldOverview: { name: 'W', promptOverrides: { systemPrompt: `Tell it. ${joinToken({ base: '<PERSONA>', variantId: 'name', pre })}` } },
    });
    expect(formatOf('Known as "the Stray": ')).toBe(16);
    expect(formatOf('Known as the Stray:\n\\ ')).toBe(1);
  });

  it('ignores the macro inside embedded image data', () => {
    expect(detectWorldFormat({ worldOverview: { name: 'W', thumbnail: 'data:text/plain,{{user}}' } })).toBe(1);
  });
});

describe('the stamp a saved world carries', () => {
  // A world in 3.8's shape: a Media List link, nothing 3.9 added.
  const shapedFor38 = {
    version: '3.8.0',
    worldOverview: { name: 'Harbor', description: '', mediaList: { m: { id: 'm', name: 'Cover', kind: 'image', data: 'data:image/png;base64,AA' } }, thumbnail: { mediaId: 'm' } },
    stats: [], statUpdates: [], traits: [], dictionaries: [], locations: [],
    entities: [{ id: 'e', name: 'Wren', kind: 'unique', routines: [{ id: 'r', starts: [] }] }],
  };

  it("is 3.8's world format for a world that uses nothing newer, after this app migrates it", () => {
    const stamped = stampContent('world', migrateWorld(shapedFor38));
    const release38 = WORLD_FORMATS.find((entry) => entry.release === '3.8.0')!.format;
    expect(stamped.format).toBe(release38);
    expect(stamped.format).toBeLessThan(WORLD_FORMAT);
  });
});
