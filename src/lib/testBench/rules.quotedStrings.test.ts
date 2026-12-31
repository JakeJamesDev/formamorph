import { describe, it, expect } from 'vitest';
import type { Stat, WorldOverview } from '@/types';
import { boxScripts } from '@/test/scriptFixtures';
import { runRules, type RuleWorld } from './rules';

const backslashRun = (pairs: number) => '\\\\'.repeat(pairs);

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
