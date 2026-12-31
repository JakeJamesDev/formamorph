import { describe, expect, it } from 'vitest';
import type { Entity, GameLocation, Script, Skill, Trait, TraitLink } from '@/types';
import { planCodeRename, type CodeRenameInput } from './statCodeRename';
import { encodePlaceholderToken } from './placeholders';

/** Renames of names a script writes as text. */

const world = (code: string): Script[] => [{ id: 'w', timing: 'after', code }];
const place = (id: string, name: string) => ({ id, name }) as GameLocation;

const planLocation = (code: string, extra: Partial<CodeRenameInput> = {}) => planCodeRename({
  root: 'locations', oldName: 'Cellar', newName: 'Attic', stats: [], otherNames: [], worldScripts: world(code),
  locations: [place('cellar', 'Attic')], ...extra,
});
const renamedLocation = (code: string, extra: Partial<CodeRenameInput> = {}) => planLocation(code, extra)?.edits[0]?.scripts.w;

describe('a location rename', () => {
  it('keeps the quotes of each name it rewrites', () => {
    const code = 'location.move("Cellar"); location.move(\'Cellar\'); location.move(`Cellar`); location?.move("Cellar", "Cellar");';
    expect(renamedLocation(code)).toBe('location.move("Attic"); location.move(\'Attic\'); location.move(`Attic`); location?.move("Attic", "Cellar");');
  });

  it('keeps the quote of a name that holds it', () => {
    expect(renamedLocation("location.move('Cellar');", { newName: "Devil's Attic" })).toBe("location.move('Devil\\'s Attic');");
  });

  it.each([
    'return "The Cellar is dark.";',
    'const place = { name: "Attic" }; return place.name === "Cellar";',
    'return location.id === "Cellar";',
    'const location = { move() {} };\nlocation.move("Cellar");',
    'other.move("Cellar"); location.name = "Cellar"; location.moved("Cellar");',
    'location.move("Cel" + "lar");',
  ])('leaves %s as written', (code) => {
    expect(planLocation(code)).toBeNull();
  });

  it('lists a name that an entity shares, in a call that takes both', () => {
    const plan = planCodeRename({
      root: 'locations', oldName: 'Vault', newName: 'Attic', stats: [], otherNames: [], worldScripts: world('items.Lantern.give("Vault");'),
      locations: [place('vault', 'Attic')], entities: [{ id: 'keeper', name: 'Vault' }],
    })!;
    expect(plan.edits).toEqual([]);
    expect(plan.pickBoxes?.flatMap((box) => box.unsure.map(({ line }) => line))).toEqual([1]);
  });
});

const brave = (id: string): Trait => ({ id, name: 'Valiant', modifiers: [] });

describe('a compared name', () => {
  it('changes for a Skill read in a callback and through a variable', () => {
    const code = 'persona.skills.some((skill) => skill.name === "Mend");\nconst held = persona.skills[0].name;\nreturn held === "Mend";';
    const plan = planCodeRename({
      root: 'skills', oldName: 'Mend', newName: 'Heal', stats: [], otherNames: [], worldScripts: world(code),
      skills: [{ id: 'mend', name: 'Heal' } as Skill],
    })!;
    expect(plan.edits[0].scripts.w).toBe(code.replaceAll('"Mend"', '"Heal"'));
  });

  it('counts a Blueprint trait and its link as one entry', () => {
    const code = 'return Object.values(traits)[0].name === "Brave";';
    const link: TraitLink = { id: 'l', originalId: 'brave', kind: 'trait', originalName: 'Valiant', groupId: null };
    const entities: Entity[] = [{ id: 'mara', name: 'Mara', traitLinks: [link] }];
    const plan = planCodeRename({
      root: 'traits', traitId: 'brave', oldName: 'Brave', newName: 'Valiant', stats: [], otherNames: [], worldScripts: world(code),
      traits: [brave('brave')], entities,
    })!;
    expect(plan.edits[0].scripts.w).toBe(code.replace('"Brave"', '"Valiant"'));
  });
});

describe('an Opening or Layer rename', () => {
  const plan = (code: string, extra: Partial<CodeRenameInput> & Pick<CodeRenameInput, 'root' | 'oldName' | 'newName'>) =>
    planCodeRename({ stats: [], otherNames: [], worldScripts: world(code), ...extra })?.edits[0]?.scripts.w;

  it('rewrites backtick Opening names and leaves text with a value in it', () => {
    const code = 'opening.name === `Arrival`; opening.name === `Arrival${1}`;';
    expect(plan(code, { root: 'openings', oldName: 'Arrival', newName: 'Return', opening: { ownerNames: null, shared: false } }))
      .toBe('opening.name === `Return`; opening.name === `Arrival${1}`;');
  });

  it('rewrites a backtick Layer key', () => {
    expect(plan('persona.layers[`Hat`].opacity = 1;', { root: 'layers', oldName: 'Hat', newName: 'Cap' }))
      .toBe('persona.layers[`Cap`].opacity = 1;');
  });
});

describe('a compared placeholder name', () => {
  it('changes where only a Blueprint and its Copy have it', () => {
    const code = 'return Object.values(owner.placeholders)[0].name === "Mood";';
    const plan = planCodeRename({
      root: 'placeholders', oldName: 'Mood', newName: 'Zed', stats: [], otherNames: [], worldScripts: world(code),
      subject: { kind: 'placeholder', id: 'bp' }, copyNames: { copy: 'Mood' },
      placeholders: {
        list: [{ id: 'bp', name: 'Zed', values: [] }, { id: 'copy', name: 'Zed', values: [], blueprintId: 'bp' }],
        owners: new Map([['copy', { kind: 'entity', id: 'mara', name: 'Mara' }]]),
      },
      entities: [{ id: 'mara', name: 'Mara' }],
    })!;
    expect(plan.edits[0]?.scripts.w).toBe(code.replace('"Mood"', '"Zed"'));
  });
});

describe('compared text and the entries it does not name', () => {
  it('changes for an entity’s own trait and leaves another trait’s name', () => {
    const code = 'return Object.values(traits)[0].name === "Brave" || Object.values(traits)[0].name === "Calm";';
    const plan = planCodeRename({
      root: 'traits', traitId: 'brave', oldName: 'Brave', newName: 'Valiant', stats: [], otherNames: [], worldScripts: world(code),
      traits: [], entities: [{ id: 'mara', name: 'Mara', traits: [brave('brave'), { id: 'calm', name: 'Calm', modifiers: [] }] }],
    })!;
    expect(plan.edits[0].scripts.w).toBe(code.replace('"Brave"', '"Valiant"'));
  });

  it('rewrites a Layer name before in, in code order with the keys', () => {
    const code = 'persona.layers.Hat = true;\nreturn "Hat" in persona.layers && persona.layers.Hat;';
    const plan = planCodeRename({ root: 'layers', oldName: 'Hat', newName: 'Cap', stats: [], otherNames: [], worldScripts: world(code) });
    expect(plan?.edits[0]?.scripts.w).toBe(code.replaceAll('Hat', 'Cap'));
  });
});

describe('an item rename', () => {
  it('lists every reference and changes none where another item has the name', () => {
    const code = 'items.Torch.give(persona);\nreturn persona.items[0].item === "Torch";';
    const plan = planCodeRename({
      root: 'items', oldName: 'Torch', newName: 'Lantern', stats: [], otherNames: ['Torch'], worldScripts: world(code),
      items: [{ name: 'Lantern' }, { name: 'Torch' }],
    })!;
    expect(plan.edits).toEqual([]);
    expect(plan.pickBoxes?.flatMap((box) => box.unsure.map(({ line }) => line))).toEqual([1, 2]);
  });
});

describe('a placeholder rename', () => {
  const chip = encodePlaceholderToken({ id: 'metal', mode: 'world', placementId: 'p' });

  it.each([
    ['slots', 'persona.items[0].equip("Iron Hook");'],
    ['bodies', 'persona.body = "Iron Hook";'],
  ] as const)('updates a name of one of the %s that holds its chip', (list, code) => {
    const plan = planCodeRename({
      root: 'placeholders', oldName: 'Iron', newName: 'Alloy', stats: [], otherNames: [], worldScripts: world(code),
      subject: { kind: 'placeholder', id: 'metal' },
      placeholders: { list: [{ id: 'metal', name: 'Alloy', values: [] }] },
      [list]: [{ name: `${chip} Hook` }],
    });
    expect(plan?.edits[0]?.scripts.w).toBe(code.replace('Iron', 'Alloy'));
  });
});
