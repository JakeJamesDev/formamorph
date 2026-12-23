import { describe, expect, it } from 'vitest';
import { codeOnly } from './codeOnly';
import { dietProgram, dietSettings, keepsOwnerStats, keptGroups, ownerOnlyReach, statReach, type DroppableGroup } from './preludeDiet';
import { MEDIA_NAME_MEMBERS } from './mediaOverrides';

describe('codeOnly', () => {
  it('blanks comments, strings and regular expressions, and keeps a template’s code', () => {
    const code = [
      "// this turn's value",
      "const a = 'this one'; /* and this */ const b = \"this\";",
      'const c = `this ${this.x} and ${`nested ${this.y}`} done`;',
      'const d = /this\\/[/]/.test(a) ? a / 2 / 3 : 0;',
      'i++ / this.n / 2;',
      'return /this/.test(b);',
    ].join('\n');
    const kept = codeOnly(code);
    expect(kept.match(/\bthis\b/g)).toEqual(['this', 'this', 'this']);
    expect(kept).toContain('a / 2 / 3');
    expect(kept).toContain('return  "" ');
  });
});

describe('keptGroups', () => {
  it('keeps what the code names, with every group those call', () => {
    expect(keptGroups('return stats.Health.value;', [])).toEqual(new Set());
    expect(keptGroups('return dictionaries.Lore.enabled;', [])).toEqual(new Set(['dictionaries', 'placeholders']));
  });

  it('keeps what the run’s other groups and its forced groups need', () => {
    expect(keptGroups('return 1;', ['player', 'stats'])).toEqual(new Set(['media', 'world']));
    expect(keptGroups('return 1;', [], ['items'])).toContain('items');
  });

  it('keeps the full program for a dynamic reach, and reads `this` only as code', () => {
    for (const code of ["eval('x')", "Function('x')", 'x.constructor', 'globalThis.x', '__formamorphRead(0)', 'return this;', 'f(`${this}`)']) {
      expect(keptGroups(code, []), code).toBeNull();
    }
    expect(keptGroups("// this turn\nplayer.tell('this');\nreturn 1;", [])).toEqual(new Set());
  });
});

/** The entities group's reach for `code`: the owner's entry alone, the whole cast, or none. */
const entityReach = (code: string, present: readonly string[] = [], forced: readonly DroppableGroup[] = []) =>
  (ownerOnlyReach(code, present, forced) ? 'owner-only' : keptGroups(code, present, forced)?.has('entities') === false ? 'dropped' : 'full');

describe('ownerOnlyReach', () => {
  it.each([
    // Taking cases.
    ['return owner.location;', 'owner-only'],
    ['return owner?.stats.Mood.value;', 'owner-only'],
    ['return `${owner.name} waits`;', 'owner-only'],
    ["owner.move('Dock'); return owner . traits.Brave.enabled;", 'owner-only'],
    ['return owner.placeholders.Hair.text + placeholders.Mood.text;', 'owner-only'],
    ['return 100 / owner.stats.Max.value;', 'owner-only'],
    // Fallback cases.
    ['return owner[key];', 'full'],
    ['return owner["stats"];', 'full'],
    ['return owner?.["stats"];', 'full'],
    ['const { stats } = owner; return stats;', 'full'],
    ['return { ...owner };', 'full'],
    ['return f(owner);', 'full'],
    ['return Object.keys(owner).length;', 'full'],
    ['return JSON.stringify(owner);', 'full'],
    ['return owner;', 'full'],
    ['return owner.name + entities.Rook.name;', 'full'],
    ['return owner.name + persona.name;', 'full'],
    ['return owner.location + locations.Dock.name;', 'full'],
    ['return owner.name + items.Rope.name;', 'full'],
    ["return owner.name + '\\u0041';", 'full'],
    ['return this.x + owner.name;', 'full'],
    ["eval('1'); return owner.name;", 'full'],
    ['return trait.owner.name;', 'full'],
    ['const owner = 1; return owner.name;', 'full'],
    ['return { owner }.owner.name;', 'full'],
    ["// the owner's name\nreturn owner.name;", 'full'],
    ["return 'owner: ' + owner.name;", 'full'],
    ['// owner.name\nreturn owner.name;', 'full'],
    ["return 'owner.name';", 'full'],
    ['return owner./* x */name;', 'full'],
    ['return x./* x */owner.name;', 'full'],
    ['return x.// x\nowner.name;', 'full'],
    ['return owner.nameless;', 'full'],
    // No reach.
    ['return stats.Mood.value;', 'dropped'],
  ])('%s → %s', (code, expected) => {
    expect(entityReach(code)).toBe(expected);
  });

  it('falls back for every member that reaches past the owner', () => {
    for (const member of ['items', 'effects', 'removeEffects', 'skills', 'body', ...MEDIA_NAME_MEMBERS.entity, 'layers', 'instances']) {
      expect(entityReach(`return owner.${member};`), member).toBe('full');
    }
  });

  it('falls back when the run’s other groups or its forced groups call the entities group', () => {
    expect(entityReach('return owner.name;', ['selfEffect'])).toBe('full');
    expect(entityReach('return owner.name;', ['selfSkill'])).toBe('full');
    expect(entityReach('return owner.name;', [], ['items'])).toBe('full');
    expect(entityReach('return owner.name;', ['player'])).toBe('owner-only');
  });

  it('reads a word right after `owner.` as a member name, and keeps only what the members need', () => {
    expect(ownerOnlyReach('return owner.location + owner.traits.Brave.enabled;', [])).toEqual({
      kept: new Set(['entities', 'placeholders']), ownerPlaceholders: false, topPlaceholders: false,
    });
    expect(ownerOnlyReach("owner.meet(); return owner.placeholders.Hair.text + dictionaries.Lore.enabled;", [])).toEqual({
      kept: new Set(['entities', 'placeholders', 'world', 'dictionaries']), ownerPlaceholders: true, topPlaceholders: false,
    });
    expect(ownerOnlyReach('return owner.name + placeholders.Mood.text;', [])?.topPlaceholders).toBe(true);
  });

  it('keeps today’s reach with the switch off', () => {
    dietSettings.ownerOnly = false;
    try {
      expect(entityReach('return owner.name;')).toBe('full');
    } finally {
      dietSettings.ownerOnly = true;
    }
  });
});

describe('statReach', () => {
  it('keeps a stat whose name the code holds anywhere, and no other', () => {
    const reach = statReach("stats.Health.value += stats['Max Mana']?.value ?? 0; // Gold\nreturn stats?.['Rage'];");
    expect(['Health', 'Max Mana', 'Gold', 'Rage', 'Stock'].filter((name) => reach?.(name))).toEqual(['Health', 'Max Mana', 'Gold', 'Rage']);
  });

  it('keeps every stat when the code reaches the map other than by a literal name', () => {
    for (const code of [
      'for (const n in stats) x(n);', 'Object.keys(stats);', 'const s = stats;', 'x({ ...stats });', "'Gold' in stats;",
      "stats['Go' + 'ld'];", 'stats[`${n}`];', 'stats[name];', "stats['\\u0047old'];", 'const { Gold } = stats;', "eval('stats');", 'this.x;',
    ]) {
      expect(statReach(code), code).toBeNull();
    }
    // A `stats` word outside code may be code the code-only pass misread, so it keeps every stat too.
    for (const code of ["tell('your stats'); return stats.Gold.value;", "return [1].filter((n) => /'/.test(n)).length + Object.keys(stats).length;"]) {
      expect(statReach(code), code).toBeNull();
    }
  });
});

describe('keepsOwnerStats', () => {
  it('keeps every owner stat unless the run drops the entities group', () => {
    expect(keepsOwnerStats(null)).toBe(true);
    expect(keepsOwnerStats(new Set(['entities']))).toBe(true);
    expect(keepsOwnerStats(new Set(['placeholders']))).toBe(false);
    dietSettings.statDiet = false;
    try {
      expect(keepsOwnerStats(new Set(['placeholders']))).toBe(true);
      expect(statReach('return stats.Gold.value;')).toBeNull();
    } finally {
      dietSettings.statDiet = true;
    }
  });
});

describe('dietProgram', () => {
  it('leaves a dropped group’s stub and the lines it held, so later lines keep their numbers', () => {
    const segments = [{ name: 'head', source: 'a' }, { name: 'traits', source: 't1\nt2\nt3' }, { name: 'wrapper', source: 'w' }];
    expect(dietProgram(segments, null, {})).toBe('a\nt1\nt2\nt3\nw');
    expect(dietProgram(segments, new Set(), { traits: 'stub' })).toBe('a\nstub\n\n\nw');
    expect(dietProgram(segments, new Set(['traits']), { traits: 'stub' })).toBe('a\nt1\nt2\nt3\nw');
  });
});
