/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import game from '@/i18n/locales/en/game.json';
import { i18n } from '@/i18n/instance';
import { testScript } from '@/lib/formaquestion/helpCodeTestRun';
import { codeDiagnostics } from '@/lib/statCodeAnalysis';
import { scriptSurface, SCRIPT_SURFACES } from '@/lib/statCodeSurface';
import type { StatCodeWorld } from '@/lib/statCodeTestRun';
import { emptyCodeWorld } from '@/test/helpFixtures';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import type { Stat } from '@/types';

const stat = (name: string, value: number): Stat => ({ id: name.toLowerCase(), name, type: 'number', description: '', min: 0, max: 100, value, regen: 0, descriptors: [] });

const world = (): StatCodeWorld => ({
  ...emptyCodeWorld(),
  stats: [stat('Courage', 40), stat('Courage', 10)],
  traits: [{ id: 'brave', name: 'Brave', modifiers: [] }],
});

/** Code that draws findings (a typo, a shared name, a read-only write) and run lines (a bound, a switch, a dropped write). */
const CODE = [
  'self.max = 90;',
  'traits.Brave.enabled = true;',
  'stats.Couraje.value = 3;',
  'stats.Courage.min = 1;',
  'stats.Nobody.value = 2;',
  'return stats.Courage.value;',
].join('\n');

/** Code with no return and no write, which draws the missing-return finding. */
const NO_RETURN = 'const unused = 1;';

/** Code naming a global the script cannot reach, which draws the script kind's sentence. An error stops the run. */
const UNKNOWN_NAME = 'return Mth.max(1, 2);';

const toolResult = async (code = CODE) => JSON.stringify(await testScript(code, 'before', { kind: 'stat', name: 'Courage' }, world()));

describe('the help AI code test result', () => {
  it('holds findings and run lines', async () => {
    const result = JSON.parse(await toolResult()) as { errors: unknown[]; warnings: unknown[]; run: { writes: string[]; dropped: string[] } };
    expect(result.errors.length + result.warnings.length).toBeGreaterThan(0);
    expect(result.run.writes.length).toBeGreaterThan(0);
  });

  it.each([['findings and run lines', CODE], ['a missing return', NO_RETURN], ['an unknown name', UNKNOWN_NAME]])('is byte-equal under the test language with %s, so a UI Language never reaches the model', async (_case, code) => {
    const english = await toolResult(code);
    await i18n.changeLanguage(TEST_LANGUAGE);
    expect(await toolResult(code)).toBe(english);
  });

  it('reads the UI Language on the editor path', async () => {
    const surface = scriptSurface(SCRIPT_SURFACES.stat, 'before');
    const messages = () => codeDiagnostics(CODE, { surface, statNames: ['Courage', 'Courage'] }).map((d) => d.message).join('\n');
    const english = messages();
    await i18n.changeLanguage(TEST_LANGUAGE);
    expect(messages()).not.toBe(english);
  });
});

describe('the model input in game.codeReport', () => {
  // Red means an edit changed what the help AI reads in a code test result. Make that change on purpose, then
  // set the new hash here. The copy fault sweep must not reword these keys by accident.
  it('keeps its English text', () => {
    const hash = createHash('sha256').update(JSON.stringify(game.codeReport)).digest('hex');
    expect(hash).toBe('ced07414427f4e1bd52a8f296341b3b278d4bfcc9a9dc071ff3bb24a578e8472');
  });
});
