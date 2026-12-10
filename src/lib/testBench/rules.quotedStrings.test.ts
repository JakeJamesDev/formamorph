import { describe, it, expect } from 'vitest';
import type { Stat, WorldOverview } from '@/types';
import { boxScripts } from '@/test/scriptFixtures';
import { assignedBodyNames, comparedStatNames, runRules, type RuleWorld } from './rules';

describe('the quoted-string scans keep their matches', () => {
  it.each([
    ['name first', 's.name === "Mana"', ['Mana']],
    ['literal first', 'if ("Mana" == s.name) return 1;', ['Mana']],
    ['a negated comparison', "s.name !== 'Mana'", ['Mana']],
    ['escaped quotes', 's.name === "Say \\"hi\\""', ['Say "hi"']],
    ['an escaped backslash before the close', 's.name === "C:\\\\"', ['C:\\']],
    ['a template literal', 's.name === `Mana`', ['Mana']],
    ['a template literal with a placeholder', 's.name === `${n}na`; s.name === `Vigor`', ['Vigor']],
    ['optional chaining', '"Mana" === me?.stat?.name', ['Mana']],
    ['an unrelated string first', 'log("hi", "Mana" === s.name); const t = "x"; s.name === "Vigor";', ['Vigor', 'Mana']],
    ['a multi-line template literal', 's.name === `Ma\nna`; `Ma\nna` === s.name; s.name === `Vigor`', ['Vigor']],
    ['an apostrophe in a comment', "// don't rename it\nif (s.name === \"Mana\") return 1;", ['Mana']],
    ['a regex literal with an apostrophe', 'const re = /it\'s/; "Mana" === s.name', ['Mana']],
  ])('%s', (_, code, names) => {
    expect(comparedStatNames(code)).toEqual(names);
  });

  it.each([
    ['the persona', 'persona.body = "Wolf";', ['Wolf']],
    ['an entity by key, escaped quotes', "entities[\"Rex\"].body = 'Two \\'Words\\'';", ["Two 'Words'"]],
    ['the owner, optional, a template literal', 'owner?.body = `Wolf`;', ['Wolf']],
    ['a multi-line template literal', 'persona.body = `Wo\nlf`; owner.body = `Wolf`;', ['Wolf']],
    ['an apostrophe in a comment', "// owner's form\nentities.Rex.body = \"Wolf\";", ['Wolf']],
  ])('a body write on %s', (_, code, names) => {
    expect(assignedBodyNames(code)).toEqual(names);
  });

  // The one recorded difference: a backslash right before the last quote of a line no longer closes the string.
  it('reads a backslash before the closing quote as an escape', () => {
    expect(comparedStatNames('s.name === "Ma\\"')).toEqual([]);
    expect(assignedBodyNames('persona.body = "Wolf\\"')).toEqual([]);
  });
});

const backslashRun = (pairs: number) => '\\\\'.repeat(pairs);

// One worst case per regex, so a revert of any one of them fails on its own.
describe('each quoted-string scan on its worst case', () => {
  const within = (scan: () => unknown) => {
    const started = performance.now();
    scan();
    return performance.now() - started;
  };

  it.each([
    ['a comparison with an unclosed backslash run', () => comparedStatNames(`if (s.name === "${backslashRun(18)}`)],
    ['a regex literal with an apostrophe', () => comparedStatNames(`const re = /it's/; const p = "${'\\\\w+'.repeat(17)}";`)],
    ['a body write with an unclosed backslash run', () => assignedBodyNames(`persona.body = "${backslashRun(18)}`)],
  ])('%s', (_, scan) => {
    expect(within(scan)).toBeLessThan(50);
  });
});

describe('the rule pass on adversarial scripts', () => {
  const stat = (id: string, after: string): Stat => ({
    id, name: id, type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], scripts: boxScripts({ after }),
  });

  // Backslash runs after `.name ===`, after `.body =` and after an apostrophe in a regex literal, plus many
  // normal scripts. Guards the whole pass against any slow rule.
  const world: RuleWorld = {
    worldOverview: {
      name: 'Sedge Landing', description: backslashRun(40), systemPrompt: `Narrate the fen. "${backslashRun(40)}`, readme: 'A fen primer.',
    } as WorldOverview,
    stats: [
      stat('unclosed', `if (s.name === "${backslashRun(19)}`),
      stat('body', `persona.body = "${backslashRun(19)}`),
      stat('apostrophe', `const re = /it's/; const p = "${'\\\\w+'.repeat(15)}";`),
      ...Array.from({ length: 300 }, (_, k) => stat(`normal${k}`, `const v = stats.find(s => s.name === "normal${k}")?.value ?? 0;\nreturn v;`)),
    ],
    locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, description: `"${backslashRun(40)}` }],
    entities: [{ id: 'resident', name: 'Odd Wick', playerDescription: `'${backslashRun(40)}`, aiDescription: 'Keeps the lamps lit.', locations: ['harbor'] }],
    traits: [], statUpdates: [], dictionaries: [], placeholders: [],
  };

  it('finishes under its budget', () => {
    const started = performance.now();
    runRules(world);
    expect(performance.now() - started).toBeLessThan(1500);
  });
});
