import { describe, expect, it } from 'vitest';
import { codeOnly, dietProgram, keptGroups } from './preludeDiet';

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

describe('dietProgram', () => {
  it('leaves a dropped group’s stub and the lines it held, so later lines keep their numbers', () => {
    const segments = [{ name: 'head', source: 'a' }, { name: 'traits', source: 't1\nt2\nt3' }, { name: 'wrapper', source: 'w' }];
    expect(dietProgram(segments, null, {})).toBe('a\nt1\nt2\nt3\nw');
    expect(dietProgram(segments, new Set(), { traits: 'stub' })).toBe('a\nstub\n\n\nw');
    expect(dietProgram(segments, new Set(['traits']), { traits: 'stub' })).toBe('a\nt1\nt2\nt3\nw');
  });
});
