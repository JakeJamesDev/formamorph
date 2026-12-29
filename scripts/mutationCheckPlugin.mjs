// The mutation check's Stryker plugins: the ignore rules, the checker that keeps one fault per line, and the printer.
// Stryker loads this in its main and checker processes. The command hands them its state in MUTATION_CHECK_STATE.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CheckStatus } from '@stryker-mutator/api/check';
import { PluginKind, declareClassPlugin, declareValuePlugin } from '@stryker-mutator/api/plugin';
import { ignorer } from './mutationCheckFaults.mjs';
import { NOT_CHOSEN, STATUS, chooseFault, faultText, markedLine, relative } from './mutationCheckRules.mjs';

/** `{ root, files: { <file>: { lines, faults: { <line>: count } } }, wanted: { "<file>:<line>": fault|null } | null }` */
const readState = () => JSON.parse(readFileSync(process.env.MUTATION_CHECK_STATE, 'utf8'));

class OneFaultChecker {
  async init() {}

  async group(mutants) {
    return mutants.length ? [mutants.map((mutant) => mutant.id)] : [];
  }

  async check(mutants) {
    const state = readState();
    const lines = new Map();
    const results = {};
    for (const mutant of mutants) {
      const file = relative(state.root, mutant.fileName);
      const line = mutant.location.start.line + 1;
      const key = `${file}:${line}`;
      const fault = faultText(mutant, state.files[file].lines[line - 1]);
      (lines.get(key) ?? lines.set(key, { file, line, faults: new Map() }).get(key)).faults.set(fault, mutant.id);
      results[mutant.id] = { status: CheckStatus.CompileError, reason: NOT_CHOSEN };
    }
    for (const [key, { file, line, faults }] of lines) {
      const wanted = state.wanted ? state.wanted[key] : null;
      if (state.wanted && wanted === undefined) continue;
      const chosen = wanted ?? chooseFault([...faults.keys()], file, state.files[file].lines[line - 1]);
      if (faults.has(chosen)) results[faults.get(chosen)] = { status: CheckStatus.Passed };
    }
    return results;
  }
}

class PrintReporter {
  #state = readState();
  #tests = new Map();
  #static = new Map();
  #atLoad = new Set();

  onDryRunCompleted({ result }) {
    for (const test of result.tests) this.#tests.set(test.id, relative(this.#state.root, path.resolve(test.fileName)));
  }

  onMutantTested(result) {
    const file = relative(this.#state.root, path.resolve(result.fileName));
    const line = result.location.start.line;
    const info = this.#state.files[file];
    if (result.statusReason === NOT_CHOSEN) return;
    const key = `${file}:${line}`;
    const wanted = this.#state.wanted?.[key];
    if (this.#state.wanted && wanted === undefined) return;
    const zeroBased = { start: { line: line - 1, column: result.location.start.column - 1 }, end: { line: result.location.end.line - 1, column: result.location.end.column - 1 } };
    const fault = faultText({ ...result, location: zeroBased }, info.lines[line - 1]);
    if (result.status === 'Ignored') {
      if (!result.statusReason?.startsWith('Static mutant')) return;
      const seen = (this.#static.get(key) ?? 0) + 1;
      this.#static.set(key, seen);
      // A retry asks for one fault. A first run can judge the line until every one of its faults runs at load.
      if ((wanted ? fault === wanted : seen === info.faults[line]) && !this.#atLoad.has(key)) {
        this.#atLoad.add(key);
        process.stdout.write(markedLine({ type: 'skip', file, line, cause: 'load time' }));
      }
      return;
    }
    process.stdout.write(markedLine({
      type: 'fault',
      file,
      line,
      fault,
      status: STATUS[result.status],
      tests: [...new Set((result.coveredBy ?? []).map((id) => this.#tests.get(id)).filter(Boolean))].sort(),
    }));
  }
}

export const strykerPlugins = [
  declareValuePlugin(PluginKind.Ignore, 'mutation-check', ignorer),
  declareClassPlugin(PluginKind.Checker, 'mutation-check', OneFaultChecker),
  declareClassPlugin(PluginKind.Reporter, 'mutation-check', PrintReporter),
];
