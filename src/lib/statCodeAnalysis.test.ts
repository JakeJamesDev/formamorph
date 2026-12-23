import { describe, it, expect } from 'vitest';
import { codeDiagnostics, statCodeCompletions, statCodeDiagnostics, summarizeProblems } from './statCodeAnalysis';
import { BUILT_IN_TEMPLATES } from './statCodeTemplates';
import { worldToolSurface } from './tools/worldToolSurface';
import { placeholderEntryFields, SCRIPT_SURFACES, scriptSurface, STAT_CODE_SURFACE, STAT_FIELDS, TRAIT_ENTRY_FIELDS } from './statCodeSurface';
import { phValues } from '@/test/placeholderValues';
import { encodePlaceholderToken } from './placeholders';
import type { Placeholder } from '@/types';

/** Completions for a caret written as `|` in the doc, so each case reads as the thing being typed. */
function completeAt(doc: string, options?: Parameters<typeof statCodeCompletions>[2]) {
  const pos = doc.indexOf('|');
  expect(pos, 'every completion case marks its caret with |').toBeGreaterThanOrEqual(0);
  return statCodeCompletions(doc.replace('|', ''), pos, options);
}

const labels = (doc: string, options?: Parameters<typeof statCodeCompletions>[2]) =>
  (completeAt(doc, options)?.options ?? []).map(option => option.label);

const messages = (code: string, options?: Parameters<typeof statCodeDiagnostics>[1]) =>
  statCodeDiagnostics(code, options).map(diagnostic => diagnostic.message);

describe('statCodeDiagnostics', () => {
  it('says nothing about code that runs', () => {
    expect(statCodeDiagnostics(`const health = stats.Health.value;
const me = stats[self.name];
return Math.min(me.max, health + clock.deltaHours);`)).toEqual([]);
  });

  it('underlines syntax the grammar cannot read', () => {
    const [problem] = statCodeDiagnostics('return (1 + ;');
    expect(problem.severity).toBe('error');
    expect(problem.message).toMatch(/syntax error/i);
    // Pointed at the offending text rather than at the whole document.
    expect(problem.to - problem.from).toBeLessThanOrEqual(2);
  });

  it('names each script home with its article in an unknown-name message', () => {
    const named = Object.entries(SCRIPT_SURFACES).map(([home, surface]) =>
      [home, codeDiagnostics('return bogusName;', { surface }).map((d) => d.message)]);
    expect(Object.fromEntries(named)).toEqual({
      stat: ['“bogusName” isn’t available in a stat script.'],
      trait: ['“bogusName” isn’t available in a trait script.'],
      world: ['“bogusName” isn’t available in a world script.'],
      item: ['“bogusName” isn’t available in an item script.'],
      effect: ['“bogusName” isn’t available in an Effect script.'],
      skill: ['“bogusName” isn’t available in a Skill script.'],
    });
  });

  it('reports each unreadable spot once, not once per nested node', () => {
    expect(messages('return (1 + ;')).toHaveLength(1);
  });

  it('flags a name the sandbox never provides', () => {
    const [problem] = statCodeDiagnostics('return window.innerWidth;');
    expect(problem.severity).toBe('error');
    expect(problem.message).toContain('window');
  });

  it('names the variable the author probably meant', () => {
    expect(messages('return clok.day;')[0]).toContain('clock');
    expect(messages('return stat.length;')[0]).toContain('stats');
  });

  it('leaves a genuinely unrecognizable name unguessed rather than pointing somewhere wrong', () => {
    const [problem] = statCodeDiagnostics('return zqxwv;');
    expect(problem.message).toContain('zqxwv');
    expect(problem.message).not.toMatch(/did you mean/i);
  });

  it('accepts every name the author declared, including destructured and looped ones', () => {
    expect(statCodeDiagnostics(`const { min, max } = stats.Health;
let total = 0;
for (const entry of Object.values(stats)) total += entry.value;
function scale(amount) { return amount * 2; }
return scale(total) + min + max;`)).toEqual([]);
  });

  it('warns when the code neither returns nor touches its own stat', () => {
    const [problem] = statCodeDiagnostics('const doubled = stats.Health.value * 2;');
    expect(problem.severity).toBe('warning');
    expect(problem.message).toMatch(/return/i);
    expect(problem.message).toContain('self.value');
  });

  it('still warns when the code only reads its own stat', () => {
    expect(messages('const seen = self.value;')).toContainEqual(expect.stringContaining('self.value'));
  });

  it('accepts code that writes self.value and never returns', () => {
    expect(statCodeDiagnostics('self.value = self.previous.value + self.delta.ai.value / 2;')).toEqual([]);
  });

  it('accepts code that only writes its own bounds', () => {
    for (const code of ['self.min = 5;', 'self.max = Object.keys(stats).length * 10;', 'self.regen -= 1;']) {
      expect(statCodeDiagnostics(code), code).toEqual([]);
    }
  });

  it('names every writable field when a write misses them all', () => {
    const [problem] = statCodeDiagnostics('self.name = "x";');
    for (const field of ['self.value', 'self.min', 'self.max', 'self.regen']) expect(problem.message).toContain(field);
  });

  it('accepts a write through a self.id lookup, which reaches the same entry as self', () => {
    expect(statCodeDiagnostics('const me = Object.values(stats).find(s => s.id === self.id);\nme.value = 5;')).toEqual([]);
    expect(statCodeDiagnostics('Object.values(stats).find(s => self.id == s.id).value = 5;')).toEqual([]);
  });

  it('flags a write to a field self does not have, and names the one it was reaching for', () => {
    const [problem] = statCodeDiagnostics('self.vlaue = 3;');
    expect(problem.severity).toBe('error');
    expect(problem.message).toContain('vlaue');
    expect(problem.message).toContain('“value”');
    // Pointed at the field, not the whole statement.
    expect('self.vlaue = 3;'.slice(problem.from, problem.to)).toBe('vlaue');
  });

  it('flags every way of writing an unknown field, not only plain assignment', () => {
    for (const code of ['self.count += 1;', 'self.count++;', '++self.count;']) {
      expect(messages(code), code).toContainEqual(expect.stringContaining('count'));
    }
  });

  it('flags a write to a field self has but code cannot set', () => {
    for (const [code, field] of [
      ['self.name = "x";', 'name'], ['self.previous.value = 1;', 'previous'], ['self.delta.ai.value = 1;', 'delta'],
      ['self.delta.actual = null;', 'delta'],
    ] as const) {
      const [problem] = statCodeDiagnostics(code);
      expect(problem?.severity, code).toBe('error');
      expect(problem?.message, code).toContain(`self.${field}`);
      expect(problem?.message, code).toContain('self.value');
    }
  });

  it('says nothing about a write to another stat’s entry, which the host takes', () => {
    for (const code of [
      'stats[0].value = 1;\nreturn 2;',
      'stats.Health.value = 1;\nreturn 2;',
      'const hp = stats["Health"];\nhp.value -= 1;\nreturn 2;',
      'const other = Object.values(stats).find(s => s.id !== self.id);\nother.value = 1;\nreturn 2;',
      'const other = Object.values(stats).find(s => self.id != s.id);\nother.value = 1;\nreturn 2;',
    ]) {
      expect(statCodeDiagnostics(code), code).toEqual([]);
    }
  });

  it('keeps quiet about reads, which are always allowed', () => {
    expect(statCodeDiagnostics('const hp = stats.Health;\nreturn hp.value + self.delta.regen.value + hp.delta.actual.max;')).toEqual([]);
  });

  it('keeps quiet about a missing return while the code is still unreadable', () => {
    expect(messages('const a = (')).not.toContainEqual(expect.stringMatching(/never returns/i));
  });

  it('has nothing to say about empty code, which keeps the manual value', () => {
    expect(statCodeDiagnostics('   \n  ')).toEqual([]);
  });

  it('leaves template slots alone instead of covering a template in errors', () => {
    // Each template reads against the names its own timings add, as the template editor does.
    for (const template of BUILT_IN_TEMPLATES) {
      // A world script template reads the world script's surface, and a World Tool template its Tool's.
      const surfaces = template.kind === 'worldTool'
        ? template.timings.map((timing) => [timing, worldToolSurface([], timing)] as const)
        : template.timings.map((timing) => [timing, scriptSurface(template.kind === 'script' ? STAT_CODE_SURFACE : SCRIPT_SURFACES.world, timing)] as const);
      for (const [timing, surface] of surfaces) {
        expect(codeDiagnostics(template.code, { slots: true, surface }), `${template.name} at ${timing}`).toEqual([]);
      }
    }
  });

  it('still reads a slot-carrying template for names outside its slots', () => {
    expect(messages('return {{a:number=1}} + clok.day;', { slots: true })[0]).toContain('clock');
  });

  it('treats the same slot syntax as real code where slots do not exist', () => {
    expect(messages('return {{a:number=1}};')).not.toEqual([]);
  });
});

describe('summarizeProblems', () => {
  const at = (severity: 'error' | 'warning') => ({ from: 0, to: 1, severity, message: '' });

  it('says nothing when the reader found nothing, so a clean run stays clean', () => {
    expect(summarizeProblems([])).toBeNull();
  });

  it('counts the two severities apart', () => {
    expect(summarizeProblems([at('error'), at('warning')])).toBe('1 error, 1 warning in this code');
  });

  it('names only the severity that occurred', () => {
    expect(summarizeProblems([at('warning')])).toBe('1 warning in this code');
    expect(summarizeProblems([at('error'), at('error')])).toBe('2 errors in this code');
  });

  // The line rides beside "Result: 42", where a successful run is exactly what makes it worth saying.
  it('reports on code that runs perfectly well but never returns', () => {
    expect(summarizeProblems(statCodeDiagnostics('const doubled = stats.Health.value * 2;')))
      .toBe('1 warning in this code');
  });
});

describe('statCodeCompletions', () => {
  it('offers the sandbox globals at the top level', () => {
    const offered = labels('return cl|');
    expect(offered).toContain('clock');
    expect(labels('return el|')).not.toContain('elapsedHours');
    expect(offered).toContain('stats');
    expect(offered).toContain('self');
  });

  it('replaces the word already typed rather than doubling it', () => {
    const result = completeAt('return el|');
    expect(result?.from).toBe('return '.length);
    expect(result?.to).toBe('return el'.length);
  });

  it('offers only what the sandbox has — not the page globals a browser would', () => {
    const offered = labels('return |');
    expect(offered).toContain('Math');
    expect(offered).not.toContain('window');
    expect(offered).not.toContain('fetch');
    expect(offered).not.toContain('localStorage');
  });

  it('offers self among the globals', () => {
    expect(labels('return se|')).toContain('self');
  });

  it('offers the stat fields after a dot', () => {
    const offered = labels('const me = stats[self.name];\nreturn me.|');
    expect(offered).toEqual([
      'id', 'category', 'name', 'type', 'description', 'enabled', 'min', 'max', 'value', 'regen', 'hidden', 'descriptor', 'previous', 'delta',
    ]);
  });

  it('offers the stat fields after self, and after a name that holds self', () => {
    expect(labels('return self.|')).toContain('delta');
    expect(labels('const me = self;\nreturn me.|')).toContain('previous');
  });

  it('offers the clock members after clock, and day and daypart after clock.previous', () => {
    expect(labels('return clock.|')).toEqual(['day', 'daypart', 'hour', 'minute', 'deltaHours', 'elapsedHours', 'previous', 'advance']);
    expect(labels('return clock.previous.|')).toEqual(['day', 'daypart', 'hour', 'minute']);
  });

  it('offers the four members after delta, and the four numbers after each member', () => {
    for (const doc of ['return self.delta.|', 'return stats.Health.delta.|', 'const me = self;\nreturn me.delta.|']) {
      expect(labels(doc), doc).toEqual(['ai', 'regen', 'total', 'actual']);
    }
    for (const source of ['ai', 'regen', 'total', 'actual']) {
      for (const doc of [`return self.delta.${source}.|`, `return stats["Health"].delta.${source}.|`]) {
        expect(labels(doc), doc).toEqual(['value', 'min', 'max', 'regen']);
      }
    }
  });

  it('says nothing after delta on something that is not a stat, or after a source delta lacks', () => {
    expect(labels('const other = { delta: { ai: 1 } };\nreturn other.delta.|')).toEqual([]);
    expect(labels('const other = { delta: { ai: 1 } };\nreturn other.delta.ai.|')).toEqual([]);
    expect(labels('return self.delta.trait.|')).toEqual([]);
  });

  it('offers the whole stat’s fields after previous, and none of its own turn-relative ones', () => {
    for (const doc of ['return self.previous.|', 'return stats[0].previous.|']) {
      expect(labels(doc), doc).toEqual(['id', 'category', 'name', 'type', 'description', 'min', 'max', 'value', 'regen', 'hidden', 'descriptor']);
    }
  });

  it('says nothing after previous on something that is not a stat', () => {
    expect(labels('const other = { previous: 1 };\nreturn other.previous.|')).toEqual([]);
  });

  it('offers the stat fields off a lookup itself, without a variable in between', () => {
    expect(labels('return Object.values(stats).find(s => s.id === self.id).|')).toContain('value');
    expect(labels('return Object.values(stats).find(s => s.id === self.id)?.|')).toContain('regen');
    expect(labels('return stats.Health.|')).toContain('max');
  });

  // A list offered after an expression nothing can name reads as the editor claiming `other.value` and
  // `Math.regen` exist, which is worse than offering nothing at all.
  it('says nothing after an expression it cannot type', () => {
    expect(labels('const other = 5;\nreturn other.|')).toEqual([]);
    expect(labels('const me = stats.Health;\nreturn me.name.|')).toEqual([]);
    expect(labels('return "text".|')).toEqual([]);
    // `filter` hands back another array, so the chain is not a stat.
    expect(labels('return Object.values(stats).filter(s => s.value > 0).|')).toEqual([]);
    expect(labels('return Object.values(stats).find(s => s.value > 0).name.|')).toEqual([]);
  });

  it('reads a chain written with spaces around its dots', () => {
    expect(labels('return stats . Health .|', { statNames: ['Health'] })).toEqual(STAT_FIELDS.map((field) => field.name));
  });

  it('offers nothing after a dot inside a comment', () => {
    expect(labels('// stats.|\nreturn 1;', { statNames: ['Health'] })).toEqual([]);
    expect(labels('/* self.| */ return 1;')).toEqual([]);
  });

  it('still names a stat behind the operators an expression is written with', () => {
    const doc = 'const me = stats[self.name];\nif (!me.|) return 0;';
    expect(labels(doc)).toContain('value');
  });

  it('offers each built-in’s own members, and never a stat field among them', () => {
    for (const [builtin, expected] of [
      ['Math', 'round'], ['JSON', 'stringify'], ['Object', 'keys'], ['Number', 'isFinite'],
      ['Array', 'isArray'], ['String', 'fromCharCode'], ['Date', 'now'],
    ] as const) {
      const offered = labels(`return ${builtin}.|`);
      expect(offered, builtin).toContain(expected);
      expect(offered, builtin).not.toContain('regen');
      expect(offered, builtin).not.toContain('value');
    }
    // Boolean has no static members worth offering; what matters is that silence is what it gets.
    expect(labels('return Boolean.|')).toEqual([]);
  });

  it('completes a half-typed built-in member rather than starting the list over', () => {
    const result = completeAt('return Math.ro|');
    expect(result?.options.map(option => option.label)).toContain('round');
    expect(result?.from).toBe('return Math.'.length);
    expect(result?.to).toBe('return Math.ro'.length);
  });

  // The info string is what the popup's description card reads out, and it is the only place the editor
  // gets to explain the sandbox as the author types.
  it('explains every member it offers', () => {
    for (const doc of ['return Math.|', 'return stats.|', 'return stats.Health.|', 'return self.previous.|', 'return self.delta.|', 'return self.delta.ai.|']) {
      const options = completeAt(doc, { statNames: ['Health'] })?.options ?? [];
      expect(options.length, doc).toBeGreaterThan(0);
      for (const option of options) expect(option.info, `${doc} ${option.label}`).toBeTruthy();
    }
  });

  it('offers the world’s stat names inside a string, where a typo fails silently', () => {
    const offered = labels(`return Object.values(stats).find(s => s.name === '|').value;`, {
      statNames: ['Health', 'Stamina'],
    });
    expect(offered).toEqual(['Health', 'Stamina']);
  });

  it('replaces the whole literal, so a half-typed name is not doubled inside the quotes', () => {
    const doc = `return Object.values(stats).find(s => s.name === 'Heal|th').value;`;
    const result = completeAt(doc, { statNames: ['Health'] });
    const code = doc.replace('|', '');
    expect(code.slice(result!.from, result!.to)).toBe('Health');
  });

  it('offers the author’s own declarations alongside the sandbox’s', () => {
    const offered = labels('const hungerRate = 2;\nreturn hunger|');
    expect(offered).toContain('hungerRate');
  });

  it('offers a template’s declared slots after {{, so a second reference matches the first', () => {
    const offered = labels('const rate = {{ratePerHour:number=1}};\nreturn rate * {{|', { slots: true });
    expect(offered).toEqual(['ratePerHour']);
  });

  it('does not complete sandbox names inside a slot, which is template syntax', () => {
    expect(completeAt('return {{rate:num|ber=1}};', { slots: true })).toBeNull();
  });

  it('does not offer the slot being named back to itself', () => {
    expect(labels('return {{ratePer|}};', { slots: true })).toEqual([]);
  });

  it('offers nothing for stat names the world does not have', () => {
    expect(labels(`return stats['|'];`)).toEqual([]);
  });
});

describe('placeholders in stat code', () => {
  const ph = (id: string, name: string, over: Partial<Placeholder> = {}): Placeholder => ({
    id, name, values: phValues(['a', 'b']), ...over,
  });
  const world = [ph('mood', 'Mood'), ph('eyes', 'Eye Color')];

  it('says nothing about names the world has, by dot or by bracket', () => {
    expect(messages('return placeholders.Mood.value.length + placeholders["Eye Color"].values.length;', { placeholders: { list: world } }))
      .toEqual([]);
  });

  it('flags a name no placeholder has, and names the one it was reaching for', () => {
    const [problem] = statCodeDiagnostics('return placeholders.Mod.value.length;', { placeholders: { list: world } });
    expect(problem.severity).toBe('error');
    expect(problem.message).toBe('Unknown placeholder name “Mod”. Did you mean “Mood”?');
  });

  it('flags a name no placeholder has, reached through pin()', () => {
    const [problem] = statCodeDiagnostics('placeholders.Nope.pin("x");', { placeholders: { list: world } });
    expect(problem).toMatchObject({ severity: 'error', message: 'Unknown placeholder name “Nope”.' });
  });

  it('warns on a shared name reached through pin(), and names the placeholder that wins', () => {
    const shared = [ph('m1', 'Mood'), ph('m2', 'Mood')];
    expect(messages('placeholders.Mood.pin("x");', { placeholders: { list: shared } }))
      .toEqual(['2 placeholders are named “Mood”. This reads the last one authored.']);
  });

  it('flags an unknown name in bracket syntax', () => {
    expect(messages('return placeholders["Eye Colour"].value.length;', { placeholders: { list: world } }))
      .toEqual(['Unknown placeholder name “Eye Colour”. Did you mean “Eye Color”?']);
  });

  it('flags every name when the world has no placeholders', () => {
    expect(messages('return placeholders.Mood.value.length;', { placeholders: { list: [] } }))
      .toEqual(['Unknown placeholder name “Mood”.']);
  });

  it('keeps quiet without a world to check against, and about a name computed at run time', () => {
    expect(messages('return placeholders.Mood.value.length;')).toEqual([]);
    expect(messages('const key = "Mood";\nreturn placeholders[key].value.length;', { placeholders: { list: [] } })).toEqual([]);
  });

  it('keys no owned placeholder by its bare name, so a name only an owner holds is unknown', () => {
    const list = [ph('m1', 'Mood'), ph('m2', 'Mood'), ph('m3', 'Calm')];
    const owners = new Map([
      ['m2', { kind: 'entity' as const, id: 'ent-bo', name: 'Bo' }],
      ['m3', { kind: 'entity' as const, id: 'ent-bo', name: 'Bo' }],
    ]);
    // Bo's Mood shares no key with the world's, so there is no shared name to warn about.
    expect(messages('return placeholders.Mood.value.length;', { placeholders: { list, owners } })).toEqual([]);
    expect(messages('return placeholders.Calm.value.length;', { placeholders: { list, owners } }))
      .toEqual(['Unknown placeholder name “Calm”.']);
    expect(messages('return placeholders.Bo.Calm.value.length;', { placeholders: { list, owners } }))
      .toEqual(['Unknown placeholder name “Bo”.']);
  });

  it('offers the names after placeholders., leaving out any a dot cannot reach', () => {
    expect(labels('return placeholders.|', { placeholders: { list: world } })).toEqual(['Mood']);
  });

  it('offers every name inside placeholders[""], and no stat name', () => {
    expect(labels('return placeholders["|"];', { placeholders: { list: world }, statNames: ['Health'] })).toEqual(['Mood', 'Eye Color']);
  });

  it('offers the entry members after a placeholder, by dot or by bracket', () => {
    const members = placeholderEntryFields('Wildcard').map(entry => entry.name);
    expect(labels('return placeholders.Mood.|', { placeholders: { list: world } })).toEqual(members);
    expect(labels('return placeholders["Eye Color"].|', { placeholders: { list: world } })).toEqual(members);
  });

  // The kind is authored, so the popup can say which type `value` reads and `pin` takes before a run.
  it('types value and pin by the entry’s kind', () => {
    const object = ph('hair', 'Hair', { roll: false });
    const list = { placeholders: { list: [...world, object] } };
    const detailOf = (doc: string, name: string) =>
      completeAt(doc, list)?.options.find((option) => option.label === name)?.detail;
    expect(detailOf('return placeholders.Mood.|', 'value')).toBe('string');
    expect(detailOf('return placeholders.Mood.|', 'pin')).toBe('(text) => void');
    expect(detailOf('return placeholders.Hair.|', 'value')).toBe('string[]');
    expect(detailOf('return placeholders.Hair.|', 'pin')).toBe('(list) => void');
    expect(detailOf('return placeholders["Hair"].|', 'value')).toBe('string[]');
  });

  it('types an entry by the last authored of two sharing a name, as the map keys it', () => {
    const list = { placeholders: { list: [ph('m1', 'Mood'), ph('m2', 'Mood', { roll: false })] } };
    expect(completeAt('return placeholders.Mood.|', list)?.options.find((o) => o.label === 'value')?.detail)
      .toBe('string[]');
  });

  it('offers placeholders among the globals', () => {
    expect(labels('return pla|')).toContain('placeholders');
  });

  it('suggests .value on a string assigned to the entry itself, by dot or by bracket', () => {
    const [problem] = statCodeDiagnostics('placeholders.Mood = "angry";', { placeholders: { list: world } });
    expect(problem).toMatchObject({ severity: 'warning', message: 'Write to placeholders.Mood.value instead.' });
    expect(messages('placeholders["Eye Color"] = "green";', { placeholders: { list: world } }))
      .toEqual(['Write to placeholders["Eye Color"].value instead.']);
  });

  it('says nothing about a write to .value, a pin(), or an unpin(), and takes any of them as the code doing something', () => {
    expect(messages('placeholders.Mood.value = "angry";', { placeholders: { list: world } })).toEqual([]);
    expect(messages('placeholders.Mood.pin("angry");', { placeholders: { list: world } })).toEqual([]);
    expect(messages('placeholders["Eye Color"].unpin();', { placeholders: { list: world } })).toEqual([]);
  });

  it('still warns when code only reads placeholders', () => {
    expect(messages('const mood = placeholders.Mood.value;', { placeholders: { list: world } }))
      .toEqual(['This script never returns a number or sets self.value. The stat keeps its value.']);
  });

  // `placeholders` is a tree: a placeholder that holds others carries them as members. The editor completes
  // and checks the same paths. Owner routes have their own suite.
  describe('paths', () => {
    /** Hair holds Shade, and Shade holds Tone. An owned placeholder is always a chip value of its parent. */
    const chip = (id: string) => ({ id: `v:${id}`, text: encodePlaceholderToken({ id, mode: 'world', placementId: `p-${id}` }) });
    const hair = ph('hair', 'Hair', { values: [chip('shade')] });
    const shade = ph('shade', 'Shade', { ownerId: 'hair', values: [chip('tone')] });
    const tone = ph('tone', 'Tone', { ownerId: 'shade' });
    const list = [hair, shade, tone, ph('eye', 'Eye Color'), ph('molly-hair', 'Hair')];
    const owners = new Map([['molly-hair', { kind: 'entity' as const, id: 'e-molly', name: 'Molly' }]]);
    const scoped = { placeholders: { list, owners } };

    it('says nothing about a path every segment of which exists, at any depth', () => {
      expect(messages('placeholders.Hair.Shade.Tone.pin("ash");', scoped)).toEqual([]);
      expect(messages('placeholders["Hair"]["Shade"].pin("ash");', scoped)).toEqual([]);
    });

    it('flags a held row reached by its bare name, which only its path reaches', () => {
      expect(messages('placeholders.Shade.pin("x");', scoped)).toEqual(['Unknown placeholder name “Shade”.']);
    });

    it('flags an owner name under placeholders, since an owner’s rows are on its entry', () => {
      expect(messages('placeholders.Molly.Hair.pin("x");', scoped)).toEqual(['Unknown placeholder name “Molly”.']);
    });

    it('underlines a segment no entry has, and names the nearest under its parent', () => {
      const [problem] = statCodeDiagnostics('placeholders.Hair.Shdae.pin("x");', scoped);
      expect(problem).toMatchObject({
        severity: 'error',
        message: 'Unknown placeholder name “Shdae” under “Hair”. Did you mean “Shade”?',
      });
      // Pointed at the bad segment, not at the whole chain.
      expect('placeholders.Hair.Shdae.pin("x");'.slice(problem.from, problem.to)).toBe('Shdae');
    });

    it('reports a bad segment once for a chain, not once per nesting', () => {
      expect(messages('placeholders.Hair.Shdae.Tone.pin("x");', scoped))
        .toEqual(['Unknown placeholder name “Shdae” under “Hair”. Did you mean “Shade”?']);
    });

    it('warns on a child whose name loses to a member every placeholder has', () => {
      const parent = ph('parent', 'Parent', { values: [chip('child')] });
      const shadowed = { placeholders: { list: [parent, ph('child', 'value', { ownerId: 'parent' })] } };
      expect(messages('placeholders.Parent.value = "x";', shadowed)).toEqual([
        'Every placeholder has a value member, which shadows the placeholder named “value” '
        + 'under “Parent”. Code can’t read that placeholder.',
      ]);
    });

    it('says nothing about a member read off an entry reached by a path', () => {
      expect(messages('placeholders.Hair.Shade.value = "gray";', scoped)).toEqual([]);
      expect(messages('return placeholders.Hair.Shade.Tone.text.length;', scoped)).toEqual([]);
    });

    it('offers a parent’s own members first, then what it holds', () => {
      const members = placeholderEntryFields('Wildcard').map((entry) => entry.name);
      expect(labels('return placeholders.Hair.|', scoped)).toEqual([...members, 'Shade']);
    });

    it('offers only the world’s own rows at the top level, by dot and by bracket', () => {
      expect(labels('return placeholders.|', scoped)).toEqual(['Hair']);
      // Keys, not paths: one bracket holds one key.
      expect(labels('return placeholders["|"];', scoped)).toEqual(['Hair', 'Eye Color']);
      expect(labels('return placeholders.Hair["|"];', scoped)).toEqual(['Shade']);
    });

    it('suggests .value on a whole entry reached by a path', () => {
      expect(messages('placeholders.Hair.Shade = "ash";', scoped))
        .toEqual(['Write to placeholders.Hair.Shade.value instead.']);
    });

    it('keeps quiet about a segment only a run could name', () => {
      expect(messages('const key = "Shade";\nplaceholders.Hair[key].pin("x");', scoped)).toEqual([]);
    });
  });
});

describe('traits in stat code', () => {
  const world = ['Brave', 'Night Owl'];

  it('says nothing about names the world has, by dot or by bracket, or about a switch', () => {
    expect(messages('traits["Night Owl"].enabled = traits.Brave.acquired;', { traits: world })).toEqual([]);
  });

  it('flags a name no trait has, and names the one it was reaching for', () => {
    const [problem] = statCodeDiagnostics('return traits.Brav.enabled ? 1 : 0;', { traits: world });
    expect(problem).toMatchObject({ severity: 'error', message: 'No trait is named “Brav”. Did you mean “Brave”?' });
    expect(messages('traits["Night Owel"].enabled = true;', { traits: world }))
      .toEqual(['No trait is named “Night Owel”. Did you mean “Night Owl”?']);
  });

  it('keeps quiet without a world to check against', () => {
    expect(messages('return traits.Brav.enabled ? 1 : 0;')).toEqual([]);
  });

  it('warns on a shared name, which reaches the last one authored', () => {
    expect(messages('return traits.Brave.enabled ? 1 : 0;', { traits: ['Brave', 'Brave'] }))
      .toEqual(['2 traits are named “Brave”. This reads the last one authored.']);
  });

  it('flags a write to acquired', () => {
    const [problem] = statCodeDiagnostics('traits.Brave.acquired = true;', { traits: world });
    expect(problem).toMatchObject({ severity: 'error', message: 'traits.Brave.acquired can’t be written. Only traits.Brave.enabled can.' });
  });

  it('flags a write to a field a trait does not have', () => {
    expect(messages('traits.Brave.enable = true;', { traits: world }))
      .toEqual(['A trait has no field “enable”. Did you mean “enabled”?']);
  });

  it('suggests .enabled on a value assigned to the entry itself', () => {
    expect(messages('traits["Night Owl"] = true;', { traits: world })).toEqual(['Write to traits["Night Owl"].enabled instead.']);
  });

  it('takes a switch as the code doing something', () => {
    expect(messages('if (self.value > 50) traits.Brave.enabled = true;', { traits: world })).toEqual([]);
  });

  it('offers the names after traits. and inside traits[""], and the entry members after a trait', () => {
    expect(labels('return traits.|', { traits: world })).toEqual(['Brave']);
    expect(labels('return traits["|"];', { traits: world, statNames: ['Health'] })).toEqual(world);
    const members = TRAIT_ENTRY_FIELDS.map(entry => entry.name);
    expect(labels('return traits.Brave.|', { traits: world })).toEqual(members);
    expect(labels('return traits["Night Owl"].|', { traits: world })).toEqual(members);
  });
});

describe('the stats map in stat code', () => {
  const statNames = ['Health', 'Night Vision', 'Mood'];
  const fields = STAT_FIELDS.map(entry => entry.name);

  it('says nothing about names the world has, by dot or by bracket', () => {
    expect(messages('return stats.Health.value + stats["Night Vision"].max;', { statNames })).toEqual([]);
  });

  it('flags a name no stat has, and names the one it was reaching for', () => {
    const [problem] = statCodeDiagnostics('return stats.Helth.value;', { statNames });
    expect(problem).toMatchObject({ severity: 'error', message: 'No stat is named “Helth”. Did you mean “Health”?' });
    expect('return stats.Helth.value;'.slice(problem.from, problem.to)).toBe('Helth');
    expect(messages('return stats["Night Vison"].value;', { statNames }))
      .toEqual(['No stat is named “Night Vison”. Did you mean “Night Vision”?']);
  });

  // A find lookup reads a blank entry named "find" and throws when called, so the name check is what catches it.
  it('flags an array lookup as a stat the world does not have', () => {
    expect(messages('return stats.find(s => s.name === "Health").value;', { statNames })).toEqual(['No stat is named “find”.']);
  });

  it('keeps quiet without a world to check against, and about a name computed at run time', () => {
    expect(messages('return stats.Helth.value;')).toEqual([]);
    expect(messages('return stats[self.name].value;', { statNames })).toEqual([]);
  });

  it('warns on a shared name, which a live stat wins and otherwise the last one authored', () => {
    expect(messages('return stats.Health.value;', { statNames: ['Health', 'Mood', 'Health'] }))
      .toEqual(['2 stats are named “Health”. A stat that’s on shadows a switched-off one. Otherwise this reads the last one authored.']);
  });

  it('raises no warning for a write to another stat through the map, by dot, by bracket, or by a name holding it', () => {
    for (const field of ['value', 'min', 'max', 'regen']) {
      for (const code of [
        `stats.Health.${field} = 1;\nreturn 2;`,
        `stats["Night Vision"].${field} += 1;\nreturn 2;`,
        `stats.Health.${field}++;\nreturn 2;`,
        `const hp = stats.Health;\nhp.${field} -= 1;\nreturn 2;`,
        `const hub = Object.values(stats).find(s => s.id !== self.id);\nhub.${field} = 1;\nreturn 2;`,
      ]) {
        expect(statCodeDiagnostics(code, { statNames, selfName: 'Mood' }), code).toEqual([]);
      }
    }
  });

  it('counts a write to another stat as the code doing something, as a write to self is', () => {
    expect(statCodeDiagnostics('stats.Health.value -= 1;', { statNames, selfName: 'Mood' })).toEqual([]);
  });

  it('underlines an unknown stat name on the write side as it does on the read side, and a known name not', () => {
    const options = { statNames, selfName: 'Mood' };
    const code = 'stats.Helth.value = 1;\nreturn 2;';
    const [problem] = statCodeDiagnostics(code, options);
    expect(problem).toMatchObject({ severity: 'error', message: 'No stat is named “Helth”. Did you mean “Health”?' });
    expect(code.slice(problem.from, problem.to)).toBe('Helth');
    expect(statCodeDiagnostics(code, options)).toHaveLength(1);
    // The read of the same name carries the same complaint.
    expect(messages('return stats.Helth.value;', options)).toEqual([problem.message]);
    for (const known of ['stats.Health.max += 1;', 'stats["Night Vision"].regen = 2;', 'stats.Health.value++;']) {
      expect(statCodeDiagnostics(`${known}\nreturn 2;`, options), known).toEqual([]);
    }
    expect(messages('stats["Night Vison"].min = 0;\nreturn 2;', options))
      .toEqual(['No stat is named “Night Vison”. Did you mean “Night Vision”?']);
  });

  it('warns about replacing a whole entry, which the host drops, for any stat', () => {
    const options = { statNames, selfName: 'Mood' };
    expect(messages('stats.Health = 5;\nreturn 2;', options)).toEqual(['Write to stats.Health.value instead.']);
    expect(messages('stats.Mood = 5;\nreturn 2;', options)).toEqual(['Write to self.value instead.']);
  });

  it('takes a write to its own entry through the map as a write to self', () => {
    for (const code of ['stats.Mood.value = 5;', 'stats[self.name].value = 5;', 'const me = stats["Mood"];\nme.max = 50;']) {
      expect(statCodeDiagnostics(code, { statNames, selfName: 'Mood' }), code).toEqual([]);
    }
  });

  it('offers the names after stats., leaving out any a dot cannot reach', () => {
    expect(labels('return stats.|', { statNames })).toEqual(['Health', 'Mood']);
    expect(labels('return stats.|')).toEqual([]);
  });

  it('offers every name inside stats[""], and quoted names right after stats[', () => {
    expect(labels('return stats["|"];', { statNames, traits: ['Brave'] })).toEqual(statNames);
    const quoted = labels('return stats[|', { statNames });
    expect(quoted.slice(0, 3)).toEqual(['"Health"', '"Night Vision"', '"Mood"']);
    // self still completes there, for stats[self.name].
    expect(quoted).toContain('self');
  });

  it('replaces the whole literal inside stats[""], so a half-typed name is not doubled', () => {
    const doc = `return stats['Heal|th'].value;`;
    const result = completeAt(doc, { statNames });
    expect(doc.replace('|', '').slice(result!.from, result!.to)).toBe('Health');
  });

  it('offers the stat fields after an entry, by dot or by bracket, and after an iterated lookup', () => {
    for (const doc of [
      'return stats.Health.|',
      'return stats["Night Vision"]?.|',
      'return stats[self.name].|',
      'return Object.values(stats).find(s => s.id === self.id).|',
    ]) {
      expect(labels(doc, { statNames }), doc).toEqual(fields);
    }
  });

  it('explains every name it offers', () => {
    for (const option of completeAt('return stats.|', { statNames })?.options ?? []) expect(option.info).toBeTruthy();
  });

  it('offers the four writable fields after an entry’s dot, with the documentation they carry on self', () => {
    const writable = ['value', 'min', 'max', 'regen'];
    const onSelf = (completeAt('return self.|', { statNames })?.options ?? []).filter((option) => writable.includes(option.label));
    expect(onSelf.map((option) => option.label).sort()).toEqual([...writable].sort());
    for (const doc of ['stats.Health.|', 'stats["Night Vision"].|', "stats['Night Vision'].|", 'stats[self.name]?.|']) {
      const offered = (completeAt(`return ${doc}`, { statNames })?.options ?? []).filter((option) => writable.includes(option.label));
      expect(offered, doc).toEqual(onSelf);
      // Every entry takes these writes, so no line sends the author back to self.
      for (const option of offered) expect(option.info, `${doc} ${option.label}`).not.toMatch(/self/);
    }
  });

  it('checks a write to its own entry through the map exactly as it checks self', () => {
    const options = { statNames, selfName: 'Mood' };
    expect(messages('stats.Mood.valeu = 5;', options)).toEqual(['stats.Mood has no field “valeu”. Did you mean “value”?']);
    expect(messages('stats["Mood"].name = "x";', options))
      .toEqual(['stats["Mood"].name can’t be written. Only self.value, self.min, self.max, self.regen, self.hidden can.']);
    expect(messages('const me = self;\nme.delta.ai.value = 1;', options)[0]).toMatch(/^me\.delta can’t be written/);
  });

  it('checks a write to another stat’s entry for the field it names, as it does for self', () => {
    const options = { statNames, selfName: 'Mood' };
    expect(messages('stats.Health.valeu = 5;\nreturn 2;', options)).toEqual(['stats.Health has no field “valeu”. Did you mean “value”?']);
    expect(messages('stats.Health.previous.value = 1;\nreturn 2;', options))
      .toEqual(['stats.Health.previous can’t be written. Only stats.Health.value, stats.Health.min, stats.Health.max, stats.Health.regen, stats.Health.hidden can.']);
    expect(messages('const hp = stats.Health;\nhp.delta.ai.value = 1;\nreturn 2;', options))
      .toEqual(['hp.delta can’t be written. Only hp.value, hp.min, hp.max, hp.regen, hp.hidden can.']);
  });

  it('says nothing after a chain that continues past the one lookup', () => {
    expect(labels('return Object.values(stats).find(f).filter(g).|', { statNames })).toEqual([]);
  });

  it('reads the empty key as the unnamed stat it reaches, not an unknown name', () => {
    expect(messages('return stats[""].value;', { statNames })).toEqual([]);
  });

  it('flags currentStatId and the flat clock names as unknown', () => {
    for (const name of ['currentStatId', 'deltaHours', 'startDaypart']) {
      expect(messages(`return ${name} ? 1 : 0;`), name).toContainEqual(expect.stringContaining(name));
    }
    expect(labels('return cur|')).not.toContain('currentStatId');
  });

  describe('clock fields', () => {
    it('accepts every real clock field', () => {
      for (const field of ['day', 'daypart', 'deltaHours', 'elapsedHours', 'previous', 'previous.day', 'previous.daypart']) {
        expect(statCodeDiagnostics(`return clock.${field};`), field).toEqual([]);
      }
    });

    it('flags an unknown field on clock as an error and suggests the closest one', () => {
      const [problem] = statCodeDiagnostics('return clock.deltaHour;');
      expect(problem.severity).toBe('error');
      expect(problem.message).toBe('clock has no field “deltaHour”. Did you mean “deltaHours”?');
    });

    it('flags an unknown field on clock.previous as an error and suggests the closest one', () => {
      const [problem] = statCodeDiagnostics('return clock.previous.dayparts;');
      expect(problem.severity).toBe('error');
      expect(problem.message).toBe('clock.previous has no field “dayparts”. Did you mean “daypart”?');
    });

    it('flags time and previous.week, which the clock does not carry', () => {
      expect(messages('return clock.time;')).toEqual(['clock has no field “time”.']);
      expect(messages('return clock.previous.week;')).toEqual(['clock.previous has no field “week”.']);
    });

    it('accepts hour and minute on clock and clock.previous', () => {
      expect(statCodeDiagnostics('return clock.hour + clock.minute + clock.previous.hour + clock.previous.minute;')).toEqual([]);
    });

    it('reads the same clock through optional chaining and spacing', () => {
      expect(messages('return clock?.previous?.week;')).toEqual(['clock.previous has no field “week”.']);
      expect(messages('return clock . previous . week;')).toEqual(['clock.previous has no field “week”.']);
      expect(statCodeDiagnostics('return clock?.previous?.day;')).toEqual([]);
    });

    it('underlines the field name', () => {
      const code = 'return clock.time;';
      const [problem] = statCodeDiagnostics(code);
      expect(code.slice(problem.from, problem.to)).toBe('time');
    });

    it('leaves a clock the code declared itself alone', () => {
      expect(statCodeDiagnostics('const clock = { time: 1 }; return clock.time;')).toEqual([]);
    });

    it('does not read a field off another object that ends in clock', () => {
      expect(messages('const o = { clock: { time: 1 } }; return o.clock.time;')).toEqual([]);
    });
  });

  describe('whole stats used as numbers', () => {
    /** The text each diagnostic underlines, beside its message. */
    const flagged = (code: string, options?: Parameters<typeof statCodeDiagnostics>[1]) =>
      statCodeDiagnostics(code, options).map((problem) => [code.slice(problem.from, problem.to), problem.severity, problem.message]);
    const wholeStat = (text: string) => [text, 'error', `${text} is a whole stat, not a number. Use ${text}.value.`];

    it('flags a stat compared to a number and suggests .value', () => {
      expect(flagged('return stats.Courage >= 50;')).toEqual([wholeStat('stats.Courage')]);
    });

    it('flags self in arithmetic', () => {
      expect(flagged('return self + 1;')).toEqual([wholeStat('self')]);
    });

    it('flags a bracketed stat inside an if condition', () => {
      expect(flagged('if (stats["Hit Points"] > 0) return 1;\nreturn 0;')).toEqual([wholeStat('stats["Hit Points"]')]);
    });

    it('flags a stat reached by a computed key or through ?.', () => {
      expect(flagged('return stats[self.name] * 2;')).toEqual([wholeStat('stats[self.name]')]);
      expect(flagged('return stats?.Courage < 5;')).toEqual([wholeStat('stats?.Courage')]);
    });

    it('flags each comparison and arithmetic operator, on either side', () => {
      for (const op of ['<', '>', '<=', '>=', '+', '-', '*', '/', '%', '**']) {
        expect(flagged(`return self ${op} 2;`), op).toEqual([wholeStat('self')]);
        expect(flagged(`return 2 ${op} stats.Int;`), op).toEqual([wholeStat('stats.Int')]);
      }
    });

    it('flags both operands when both are whole stats', () => {
      expect(flagged('return stats.A - stats.B;')).toEqual([wholeStat('stats.A'), wholeStat('stats.B')]);
    });

    it('looks through parentheses', () => {
      expect(flagged('return ((self)) * 2;')).toEqual([wholeStat('self')]);
    });

    it('looks past comments around the operator', () => {
      expect(flagged('return self /* hp */ + 1;')).toEqual([wholeStat('self')]);
      expect(flagged('return - /* hp */ self;')).toEqual([wholeStat('self')]);
      expect(flagged('return self === /* n */ 3;')).toEqual([wholeStat('self')]);
    });

    it('flags unary minus and plus', () => {
      expect(flagged('return -self;')).toEqual([wholeStat('self')]);
      expect(flagged('return +stats.Int;')).toEqual([wholeStat('stats.Int')]);
    });

    it('flags equality only against a number literal', () => {
      expect(flagged('return stats.Level === 3;')).toEqual([wholeStat('stats.Level')]);
      expect(flagged('return 3 != self;')).toEqual([wholeStat('self')]);
      expect(flagged('return self == -1;')).toEqual([wholeStat('self')]);
      expect(flagged('return (stats.Level) !== (3);')).toEqual([wholeStat('stats.Level')]);
      expect(flagged('return self === -(3);')).toEqual([wholeStat('self')]);
    });

    it('accepts identity checks between entries and against null', () => {
      for (const code of [
        'return Object.values(stats).find((s) => s !== self);',
        'return stats.A === stats.B;',
        'if (self == null) return 0;\nreturn 1;',
        'return stats.Mood === "happy";',
      ]) {
        expect(statCodeDiagnostics(code), code).toEqual([]);
      }
    });

    it('accepts .value forms, member reads and entries passed to functions', () => {
      for (const code of [
        'return stats.Courage.value >= 50;',
        'return self.value + 1;',
        'return stats["Hit Points"].value > 0 ? 1 : 0;',
        'return self.max - self.value;',
        'return -self.value;',
        'return Math.min(stats.Int.max, 1) + JSON.stringify(self).length;',
      ]) {
        expect(statCodeDiagnostics(code), code).toEqual([]);
      }
    });

    it('leaves logical operators, negation and compound assignment alone', () => {
      for (const code of ['return self && 1;', 'return stats.A ?? 0;', 'return !self;', 'let x = 1;\nx += self;\nreturn x;']) {
        expect(statCodeDiagnostics(code), code).toEqual([]);
      }
    });

    it('leaves a self or stats the code declared itself alone', () => {
      expect(statCodeDiagnostics('const self = 3;\nreturn self + 1;')).toEqual([]);
      expect(statCodeDiagnostics('const stats = { A: 1 };\nreturn stats.A + 1;')).toEqual([]);
    });

    it('does not read an entry off another object that ends in stats', () => {
      expect(statCodeDiagnostics('const o = { stats: { A: 1 } };\nreturn o.stats.A + 1;')).toEqual([]);
    });

    it('flags a stat named by a slot in the template editor', () => {
      expect(flagged('return stats[{{who:stat}}] > {{n:number=1}};', { slots: true })).toEqual([wholeStat('stats[{{who:stat}}]')]);
      expect(statCodeDiagnostics('return stats[{{who:stat}}].value > {{n:number=1}};', { slots: true })).toEqual([]);
    });

    it('leaves an operator a slot holds alone in the template editor', () => {
      expect(statCodeDiagnostics('return self.value {{op:choice(>=|<=)}} {{n:number=1}};', { slots: true })).toEqual([]);
      expect(statCodeDiagnostics('return {{x:choice(self+1|2)}};', { slots: true })).toEqual([]);
    });
  });
});
