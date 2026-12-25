import { Linter } from 'eslint';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import config, { TEST_BENCH_REGEX_FILES } from '../eslint.config.js';

const RULES = ['regexp/no-super-linear-backtracking', 'regexp/no-super-linear-move'];
// Untyped, so no file needs a TypeScript project load; the repo's one type-aware rule goes off with it.
const UNTYPED: Linter.Config = {
  languageOptions: { parserOptions: { projectService: false, project: false, disallowAutomaticSingleRunInference: true } },
  rules: { 'formamorph/no-raw-entity-places': 'off' },
};

/** The severity of each backtracking finding for `code` at `filename`, through the repo config. */
const severities = (code: string, filename: string) => new Linter({ configType: 'flat' })
  .verify(code, [...(config as Linter.Config[]), UNTYPED], { filename })
  .filter((message) => message.ruleId && RULES.includes(message.ruleId))
  .map((message) => `${message.ruleId}:${message.severity === 2 ? 'error' : 'warn'}`);

const BACKTRACKING = 'export const nested = (s: string) => /^(a+)+$/.test(s);\n';
const QUADRATIC_MOVE = 'export const tail = (s: string) => /a+b/.test(s);\n';
const HELPERS = TEST_BENCH_REGEX_FILES.filter((file) => !file.includes('*'));

describe('the regex backtracking guard', () => {
  it.each([
    'src/lib/testBench/rules.ts',
    'src/lib/testBench/rules.test.ts',
    ...HELPERS,
  ])('fails lint in %s', (filename) => {
    expect(severities(BACKTRACKING, filename)).toContain('regexp/no-super-linear-backtracking:error');
    expect(severities(QUADRATIC_MOVE, filename)).toContain('regexp/no-super-linear-move:error');
  });

  it.each(HELPERS)('names a helper that exists: %s', (file) => {
    expect(existsSync(file)).toBe(true);
  });

  it('warns elsewhere in the app', () => {
    expect(severities(BACKTRACKING, 'src/lib/dictionaryUtils.ts')).toContain('regexp/no-super-linear-backtracking:warn');
    expect(severities(QUADRATIC_MOVE, 'src/components/game/GamePanels.tsx')).toContain('regexp/no-super-linear-move:warn');
  });

  it('passes a linear regex in the Test Bench', () => {
    expect(severities('export const word = (s: string) => /^\\w+$/.test(s);\n', 'src/lib/testBench/rules.ts')).toEqual([]);
  });
});
