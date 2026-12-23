/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeStatCode, type SandboxEntity, type StatCodeRunOptions } from './statCodeExecutor';
import type { SkillUseArgs } from './triggerArgs';

const keeper: SandboxEntity = { id: 'e-keeper', name: 'Keeper', traits: [] };
const hero: SandboxEntity = { id: 'e-hero', name: 'Hero', traits: [] };

const run = (code: string, over: Partial<StatCodeRunOptions> = {}) => executeStatCode(code, [], null, {
  entities: [keeper, hero], persona: hero,
  skills: [{ id: 'sk-mend', name: 'Mend', description: 'Closes a wound.' }, { id: 'sk-bolt', name: 'Fire Bolt', description: '' }],
  heldSkills: () => ({
    'entity:e-keeper': [{ name: 'Mend', usable: false, hoursLeft: 3 }, { name: 'Fire Bolt', usable: true, hoursLeft: null }],
    you: [{ name: 'Mend', usable: true, hoursLeft: null }],
  }),
  ...over,
});
const used = (args: Partial<SkillUseArgs> = {}): Partial<StatCodeRunOptions> => ({
  owner: hero, ownerIsPlayer: true, skillUse: { skillId: 'sk-mend', args: { by: 'story', targets: [], hit: true, ...args } },
});

describe('executeStatCode skills', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it('reads a Skill entry by name, and a blank one for an unknown name', async () => {
    const res = await run(`
      if (JSON.stringify(skills.Mend) !== '{"id":"sk-mend","category":"skill","name":"Mend","description":"Closes a wound."}') throw new Error(JSON.stringify(skills.Mend));
      if (Object.keys(skills).join() !== 'Mend,Fire Bolt' || skills["Fire Bolt"].id !== 'sk-bolt') throw new Error('names');
      if (skills.Nope.id !== '' || skills.Nope.name !== '') throw new Error('unknown');
    `);
    expect(res.error).toBeNull();
  });

  it('reads the Skills a holder holds, on the persona and on an entity', async () => {
    const res = await run(`
      const text = (who) => who.skills.map((s) => [s.name, s.usable, s.hoursLeft].join(':')).join();
      if (text(entities.Keeper) !== 'Mend:false:3,Fire Bolt:true:') throw new Error(text(entities.Keeper));
      if (entities.Keeper.skills[1].hoursLeft !== null) throw new Error('ready');
      if (text(persona) !== 'Mend:true:' || entities.Hero.skills !== persona.skills) throw new Error('persona');
      if (entities.Nobody.skills.length !== 0) throw new Error('unknown');
    `);
    expect(res.error).toBeNull();
  });

  it('drops a write to an entry and lists it, and freezes a holder\'s rows', async () => {
    const res = await run(`
      skills.Mend.description = 'x';
      if (skills.Mend.description !== 'Closes a wound.') throw new Error('entry');
      const rows = persona.skills;
      if (!Object.isFrozen(rows) || !Object.isFrozen(rows[0])) throw new Error('rows');
    `);
    expect(res.error).toBeNull();
    expect(res.readOnlyWrites).toEqual(['skills.Mend.description']);
  });

  it('gives a Skill script its Skill, its user and the use', async () => {
    const res = await run(`
      if (self.id !== 'sk-mend' || self.name !== 'Mend') throw new Error('self');
      if (owner !== persona) throw new Error('owner');
      if (args.by !== 'story' || args.hit !== false) throw new Error('args');
      if (args.targets.length !== 2 || args.targets[0] !== persona || args.targets[1] !== entities.Keeper) throw new Error('targets');
      if (!Object.isFrozen(args) || !Object.isFrozen(args.targets)) throw new Error('frozen');
    `, used({ hit: false, targets: [{ kind: 'you' }, { kind: 'entity', id: 'e-keeper' }, { kind: 'entity', id: 'gone' }] }));
    expect(res.error).toBeNull();
  });

  it('gives the persona entry as owner and target when no persona is played', async () => {
    const res = await run(`
      if (owner !== persona || args.targets[0] !== persona) throw new Error('entry');
      if (owner.skills.length !== 1) throw new Error('skills');
    `, { ...used({ targets: [{ kind: 'you' }] }), owner: undefined, persona: undefined, entities: [keeper] });
    expect(res.error).toBeNull();
  });

  it('targets a user that a later entity of its name hides', async () => {
    const guards = [{ ...keeper, id: 'g1', name: 'Guard' }, { ...keeper, id: 'g2', name: 'Guard' }];
    const res = await run(`
      if (args.targets.length !== 2 || args.targets[0].id !== 'g1' || args.targets[1] !== entities.Guard) throw new Error('targets');
    `, { ...used({ targets: [{ kind: 'entity', id: 'g1' }, { kind: 'entity', id: 'g2' }] }), entities: guards, persona: undefined, owner: guards[0], ownerIsPlayer: false });
    expect(res.error).toBeNull();
  });

  it('gives an entity user as owner', async () => {
    const res = await run('if (owner !== entities.Keeper) throw new Error("owner");', { ...used(), owner: keeper, ownerIsPlayer: false });
    expect(res.error).toBeNull();
  });

  it('reads the same in a Tool\'s read-only run', async () => {
    const res = await run(`
      const seen = [skills.Mend.name, entities.Keeper.skills[0].hoursLeft].join();
      if (seen !== 'Mend,3') throw new Error(seen);
    `, { readOnly: true });
    expect(res.error).toBeNull();
  });
});
