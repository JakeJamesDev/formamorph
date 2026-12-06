import { describe, expect, it } from 'vitest';
import { createHelpLineScan, helpCapFailures, type HelpLine } from './helpLineScan';

const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

/** English text by selector path. */
const CATALOG: Record<string, string> = {
  'game.list.empty': 'No stats yet. Use the + button to add one.',
  'game.list.match': 'No {{noun}} match “{{search}}”.',
  'game.list.link': 'Open <link>the settings</link> to fix it.',
};

/** The slots of a panel, beside the modules it imports. */
const scan = (panel: string, modules: Record<string, string> = {}) => {
  const files: Record<string, string> = { 'Panel.tsx': panel, ...modules };
  return createHelpLineScan({
    read: (file) => files[file] ?? null,
    resolve: (_from, specifier) => [`${specifier.slice(2)}.ts`, `${specifier.slice(2)}.tsx`].find((file) => file in files) ?? null,
    catalog: (path) => CATALOG[path.join('.')] ?? null,
  })('Panel.tsx');
};
const counts = (panel: string, modules?: Record<string, string>) => scan(panel, modules).map((l) => l.words);

describe('the slots the scan reads', () => {
  it('reads Hint children, hint= and emptyHint=', () => {
    expect(counts(`const P = () => <><Hint>a b</Hint><F hint="a b c" /><F hint={'a'} /><L emptyHint="a b c d" /></>;`)).toEqual([2, 3, 1, 4]);
  });

  it('counts a Hint inside a hint prop once', () => {
    expect(counts('const P = () => <L emptyHint={<Hint className="p-2">a b</Hint>} />;')).toEqual([2]);
  });

  it('skips object hint keys', () => {
    expect(counts(`const OPTIONS = [{ value: 'a', hint: '${words(20)}' }]; const P = () => <S options={OPTIONS} />;`)).toEqual([]);
  });

  it.each([
    ['destructured', 'const F = ({ hint }: P) => hint && <Hint>{hint}</Hint>;'],
    ['renamed', 'function F({ hint: text, emptyHint }: P) { return <L emptyHint={emptyHint} />; }'],
    ['from props', 'const F = (props: P) => <G hint={props.hint} />;'],
    ['in one arm', 'const F = ({ hint }: P) => <Hint>{n ? hint : "a b"}</Hint>;'],
  ])('passes over a component’s own hint, %s', (_form, panel) => {
    expect(counts(panel)).not.toContain(null);
  });

  it('does not take a callback parameter, a local or another object’s hint for the component’s own', () => {
    expect(counts('const F = ({ rows }: P) => rows.map((row) => <Hint>{row.hint}</Hint>);')).toEqual([null]);
    expect(counts('const F = ({ rows }: P) => rows.map(({ hint }) => <Hint>{hint}</Hint>);')).toEqual([null]);
    expect(counts('const F = memo(({ hint }: P) => <Hint>{hint}</Hint>);')).toEqual([0]);
    expect(counts('const F = () => { const hint = useHint(); return <Hint>{hint}</Hint>; };')).toEqual([null]);
  });

  it('reads the default of a component’s own hint', () => {
    expect(counts(`const F = ({ hint = 'a b c' }: P) => <Hint>{hint}</Hint>;`)).toEqual([3]);
  });

  it('names the file, the line and the text', () => {
    expect(scan('const P = () => (\n  <Hint>\n    See <b>Slots</b>\n  </Hint>\n);')).toEqual([
      { file: 'Panel.tsx', line: 2, source: 'See <b>Slots</b>', words: 2, text: 'See Slots' },
    ]);
  });
});

describe('catalog text', () => {
  it('reads a selector call from the English catalog, a value as one word and a tag by its words', () => {
    expect(counts('const P = () => <><Hint>{t(($) => $.game.list.empty)}</Hint><Hint>{i18n.t(($) => $.game.list.match, { noun })}</Hint><Hint>{t((x) => x.game.list.link)}</Hint></>;'))
      .toEqual([9, 4, 6]);
  });

  it('leaves a missing key, a built key and another callee unreadable', () => {
    expect(counts('const P = () => <><Hint>{t(($) => $.game.list.gone)}</Hint><Hint>{t(($) => $.game.list[k])}</Hint><Hint>{tr(($) => $.game.list.empty)}</Hint></>;'))
      .toEqual([null, null, null]);
  });

  it('reads every return of a local function, a declared one and one called in place', () => {
    expect(counts(`function pick(k: K) { switch (k) { case 'a': return t(($) => $.game.list.empty); default: return 'a b'; } }
const P = ({ k }: Q) => { const text = (() => { if (k) return 'a b c'; return '${words(13)}'; })(); return <><Hint>{pick(k)}</Hint><Hint>{text}</Hint></>; };`))
      .toEqual([9, 13]);
  });

  it('leaves a call it cannot see into unreadable', () => {
    expect(counts('const P = () => <Hint>{useHint()}</Hint>;')).toEqual([null]);
  });
});

describe('what the scan resolves', () => {
  it('reads a constant, its own or imported, renamed or re-exported', () => {
    expect(counts(`const A = 'a b'; const P = () => <Hint>{A}</Hint>;`)).toEqual([2]);
    expect(counts(
      `import { COPY as TEXT } from '@/barrel'; const P = () => <Hint>{TEXT}</Hint>;`,
      { 'barrel.ts': `export { INNER as COPY } from '@/copy';`, 'copy.ts': `export const INNER = 'a b c' as const;` },
    )).toEqual([3]);
  });

  it('reads a record’s key, and every value of a computed key', () => {
    const copy = `const COPY = { one: { text: 'a' }, two: { text: 'a b c' } };`;
    expect(counts(`${copy} const P = () => <Hint>{COPY.one.text}</Hint>;`)).toEqual([1]);
    expect(counts(`${copy} const P = ({ k }) => <Hint>{COPY[k].text}</Hint>;`)).toEqual([3]);
  });

  it('reads every item of an indexed list', () => {
    expect(counts(`const LINES = ['a', 'a b c']; const P = ({ i }) => <Hint>{LINES[i]}</Hint>;`)).toEqual([3]);
  });

  it('reads the option a list draws its lines from', () => {
    expect(counts(`const MODES = [{ hint: 'a b' }, { hint: 'a b c d' }]; const P = () => MODES.map((m) => <Hint>{m.hint}</Hint>);`)).toEqual([4]);
  });

  it.each([
    ['conditional, first', `on ? 'a b c' : 'a'`],
    ['conditional, second', `on ? 'a' : 'a b c'`],
    ['nested conditional', `on ? 'a' : off ? 'a b c' : undefined`],
    ['and', `on && 'a b c'`],
    ['nullish', `A ?? 'a b c'`],
    ['or', `'a b c' || 'a'`],
    ['sum', `'a b ' + 'c'`],
  ])('takes the longest arm: %s', (_form, expression) => {
    expect(counts(`const A = 'a'; const P = ({ on, off }) => <Hint>{${expression}}</Hint>;`)).toEqual([3]);
  });

  it('ignores markup and hidden icons, and decodes entities', () => {
    expect(counts('const P = () => <Hint><Icon aria-hidden /> Pick&nbsp;one <b>bold</b>.<br />It&apos;s set</Hint>;')).toEqual([5]);
  });

  it('keeps the words of two blocks apart', () => {
    expect(counts('const P = ({ n }) => <Hint><p>Needs {n}</p><p>Or {n}</p></Hint>;')).toEqual([4]);
  });

  it('reads a case’s own constant over an outer one', () => {
    expect(counts(`const A = 'a'; function P({ k }) { switch (k) { case 1: const A = 'a b c'; return <Hint>{A}</Hint>; } }`)).toEqual([3]);
  });

  it('keeps the longest arm and an unreadable one past the arm limit', () => {
    const arms = (last: string) => Array.from({ length: 10 }, () => `{on ? 'a b ' : ${last}}`).join('');
    expect(counts(`const P = ({ on }) => <Hint>${arms(`'c '`)}</Hint>;`)).toEqual([20]);
    expect(counts(`const P = ({ on }) => <Hint>${arms('f(x)')}</Hint>;`)).toEqual([null]);
  });

  it('counts an unreadable interpolation as one word, and a readable one by its words', () => {
    expect(counts('const P = ({ n }) => <><Hint>{n} items</Hint><Hint>{`Has ${n}s now`}</Hint></>;')).toEqual([2, 3]);
    expect(counts(`const LONG = 'a b c d'; const P = ({ on }) => <Hint>Has {on ? LONG : name()}</Hint>;`)).toEqual([5]);
  });
});

describe('what the scan can’t read', () => {
  it.each([
    ['a call', 'f(x)'],
    ['a parameter', 'text'],
    ['a let', 'later'],
    ['one arm', `on ? 'a b' : f(x)`],
    ['an unknown key', 'COPY.missing'],
    ['a spread', 'SPREAD.a'],
    ['itself', 'LOOP'],
    ['a component', '<Other />'],
    ['a bare template', '`${f(x)}`'],
  ])('reports %s', (_form, expression) => {
    expect(counts(`let later = 'a'; const COPY = { a: 'a' }; const SPREAD = { a: 'a', ...COPY }; const LOOP = LOOP;
      const P = ({ text, on }) => <Hint>{${expression}}</Hint>;`)).toEqual([null]);
  });
});

describe('catalog text', () => {
  const catalog: Record<string, string> = {
    'game.p.short': 'a b {{name}}',
    'game.p.long': words(14),
    'game.p.tagged': 'a <strong>b c</strong> d',
    'game.p.items_one': '{{count, number}} item',
    'game.p.items_other': `{{count, number}} items ${words(12)}`,
  };
  const read = (panel: string) => createHelpLineScan({
    read: (file) => (file === 'Panel.tsx' ? panel : null),
    resolve: () => null,
    catalog: (path) => catalog[path.join('.')] ?? null,
  })('Panel.tsx').map((l) => l.words);

  it('reads a t() key with a value as a word, and an i18n.t() key', () => {
    expect(read('const P = () => <><Hint>{t(($) => $.game.p.short)}</Hint><F hint={i18n.t(($) => $.game.p.long)} /></>;')).toEqual([3, 14]);
  });

  it('reads a Trans key as its text without the tags', () => {
    expect(read('const P = () => <Hint><Trans t={t} i18nKey={($) => $.game.p.tagged} components={{ strong: <strong /> }} /></Hint>;')).toEqual([4]);
  });

  it('judges the longest plural form', () => {
    expect(read('const P = () => <Hint>{t(($) => $.game.p.items, { count })}</Hint>;')).toEqual([14]);
  });

  it('leaves a missing key or a key built at runtime unreadable', () => {
    expect(read('const P = () => <><Hint>{t(($) => $.game.p.gone)}</Hint><Hint>{t(key)}</Hint></>;')).toEqual([null, null]);
  });

  it('reads the getter a list of options returns its line from, and leaves a getter with a body unreadable', () => {
    const modes = (hint: string) => `const MODES = [{ get hint() { ${hint} } }, { hint: 'a' }]; const P = () => MODES.map((m) => <Hint>{m.hint}</Hint>);`;
    expect(read(modes('return i18n.t(($) => $.game.p.long);'))).toEqual([14]);
    expect(read(modes('const x = 1; return i18n.t(($) => $.game.p.long);'))).toEqual([null]);
  });
});

describe('the cap', () => {
  const line = (over: Partial<HelpLine>): HelpLine => ({ file: 'A.tsx', line: 7, source: 'S', words: 13, text: 'T', ...over });
  const exemption = { file: 'A.tsx', source: 'S', reason: 'status' };

  it('passes 12 words and names the file, line and count past it', () => {
    expect(helpCapFailures([line({ words: 12 })], [], 12)).toEqual([]);
    expect(helpCapFailures([line({})], [], 12)).toEqual(['A.tsx:7 has 13 words: T']);
  });

  it('excuses an over-cap line and an unreadable one by exemption only', () => {
    expect(helpCapFailures([line({})], [exemption], 12)).toEqual([]);
    expect(helpCapFailures([line({ words: null })], [exemption], 12)).toEqual([]);
    expect(helpCapFailures([line({ words: null, source: 'U' })], [exemption], 12)).toContain("A.tsx:7 can't be read: U");
  });

  it('fails an exemption whose line is gone, short or copied', () => {
    expect(helpCapFailures([], [exemption], 12)).toEqual(['A.tsx exemption matches 0 lines: S']);
    expect(helpCapFailures([line({ words: 5 })], [exemption], 12)).toEqual(['A.tsx exemption matches 0 lines: S']);
    expect(helpCapFailures([line({}), line({})], [exemption], 12)).toEqual(['A.tsx exemption matches 2 lines: S']);
  });
});
