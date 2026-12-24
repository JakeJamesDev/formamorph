// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LAZY_NAMESPACES as SCREEN_GROUPS } from '../src/i18n/instance';
import { ALWAYS_RUN, GRAPH_COVERED, NEVER_SKIP, PATH_TRIGGERS, TYPE_MANIFESTS, TYPE_SNAPSHOTS, catalogReach, changedCatalogKeys, changedSince, cjsRequires, gateOptions, gitFiles, importersOfGone, relatedFiles, requirersOf, touchedSince, typeManifestsOnDisk } from './testSelection.mjs';

// Tracked and new files; a tracked file deleted in the working tree is gone.
const FILES = gitFiles('ls-files', '--cached', '--others', '--exclude-standard').filter((file) => existsSync(file));
const read = (file) => readFileSync(file, 'utf8');

const TESTS = FILES.filter((file) => /\.test\.(ts|tsx|mjs)$/.test(file) && !file.startsWith('e2e/'));
// testing/ holds probe scripts that only its own opt-in test loads.
const SOURCES = FILES.filter((file) => /\.(ts|tsx|js|jsx|mjs)$/.test(file) && !/^(e2e|testing)\//.test(file));
const CJS = FILES.filter((file) => file.endsWith('.cjs'));

const DISK_READ = /\bnode:(fs|fs\/promises|child_process)\b|['"](fs|fs\/promises|child_process)['"]|process\.cwd\(\)/;
const QUERY_IMPORTS = [
  /(?:from\s*|import\(\s*)['"]([^'"?]+)\?[\w-]+['"]/g,
  /import\.meta\.glob[^(]*\(\s*['"]([^'"]+)['"]\s*,\s*\{[^}]*\bquery:/g,
];

/** The repo path or glob a `?query` import names, or null for a package import. */
const importTarget = (file, specifier) => {
  if (specifier.startsWith('@/')) return `src/${specifier.slice(2)}`;
  if (specifier.startsWith('.')) return path.posix.join(path.posix.dirname(file), specifier);
  return null;
};

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*)['"]([^'"?]+)['"]/g;
const EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '/index.ts', '/index.tsx'];
const FILE_SET = new Set(FILES);

/** The repo files `file` imports or requires by path. */
const importsOf = (file) =>
  [...read(file).matchAll(IMPORT)].flatMap(([, specifier]) => {
    const target = importTarget(file, specifier);
    const found = target && EXTENSIONS.map((ext) => target + ext).find((candidate) => FILE_SET.has(candidate));
    return found ? [found] : [];
  });

/** Every test file and every module a test reaches through its imports. */
const testReach = () => {
  const seen = new Set();
  const queue = [...TESTS];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    queue.push(...importsOf(file));
  }
  return [...seen];
};

const triggered = (file, target) =>
  Object.entries(PATH_TRIGGERS).some(
    ([glob, files]) => files.includes(file) && (glob === target || path.posix.matchesGlob(target, glob)),
  );
const require = createRequire(import.meta.url);
const picomatch = require(require.resolve('picomatch', { paths: [path.dirname(require.resolve('vitest/package.json'))] }));

/** The tests that run the catalog tooling, which reads the catalogs by path. */
const CATALOG_TOOLING_TESTS = TESTS.filter((file) => importsOf(file).includes('scripts/catalog/catalogTools.mjs') && file !== 'src/i18n/languageSummary.test.ts');
const triggerTargets = new Set(Object.values(PATH_TRIGGERS).flat());

describe('the test selection lists', () => {
  it('classify every test file, and every module a test imports, that reads from disk', () => {
    const reach = testReach();
    expect(reach).toContain('src/lib/turnPipeline/parityTestInputs.ts');
    const readers = reach.filter((file) => DISK_READ.test(read(file)));
    const unclassified = readers.filter((file) => !(file in ALWAYS_RUN || file in GRAPH_COVERED || triggerTargets.has(file)));
    expect(unclassified).toEqual([]);
  });

  it('list only existing disk readers, each with a reason, on one list', () => {
    const problems = [];
    for (const [list, entries] of [['ALWAYS_RUN', ALWAYS_RUN], ['GRAPH_COVERED', GRAPH_COVERED]]) {
      for (const [file, reason] of Object.entries(entries)) {
        if (!existsSync(file)) problems.push(`${list}: ${file} does not exist`);
        else if (!DISK_READ.test(read(file))) problems.push(`${list}: ${file} no longer reads from disk`);
        if (!reason.trim()) problems.push(`${list}: ${file} has no reason`);
      }
    }
    for (const file of Object.keys(ALWAYS_RUN)) if (file in GRAPH_COVERED) problems.push(`${file} is on both lists`);
    expect(problems).toEqual([]);
  });

  it('list as never skipped only existing tests, each with a reason, and every test that runs a Vite build without a trigger', () => {
    const problems = Object.entries(NEVER_SKIP).flatMap(([file, reason]) => [
      ...(TESTS.includes(file) ? [] : [`${file} is no existing test`]),
      ...(reason.trim() ? [] : [`${file} has no reason`]),
      ...(file in ALWAYS_RUN ? [`${file} is on ALWAYS_RUN too`] : []),
    ]);
    const VITE_BUILD = /import \{[^}]*\bbuild\b[^}]*\} from 'vite'/;
    const builders = TESTS.filter((file) => VITE_BUILD.test(read(file)));
    expect(builders).toEqual(expect.arrayContaining(Object.keys(NEVER_SKIP)));
    const unlisted = builders.filter((file) => !(file in NEVER_SKIP || file in ALWAYS_RUN || triggerTargets.has(file)));
    expect([...problems, ...unlisted]).toEqual([]);
  });

  it('give every ?query import a path trigger', () => {
    const missing = [];
    for (const file of SOURCES) {
      const source = read(file);
      for (const pattern of QUERY_IMPORTS) {
        for (const [, specifier] of source.matchAll(pattern)) {
          const target = importTarget(file, specifier);
          if (target && !(file in ALWAYS_RUN) && !triggered(file, target)) missing.push(`${file} -> ${target}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('point every path trigger at existing files', () => {
    const problems = [];
    for (const [glob, files] of Object.entries(PATH_TRIGGERS)) {
      // `matchesGlob` compiles its glob on every call, so a matcher compiled once picks the files it judges.
      const candidate = picomatch(glob);
      if (!FILES.some((file) => candidate(file) && path.posix.matchesGlob(file, glob))) problems.push(`${glob} matches no file`);
      for (const file of files) if (!existsSync(file)) problems.push(`${glob}: ${file} does not exist`);
    }
    expect(problems).toEqual([]);
  });

  it('name every type snapshot on disk, and a readable manifest for each', () => {
    const onDisk = FILES.filter((file) => file.endsWith('.types.txt')).sort();
    const named = Object.entries(TYPE_SNAPSHOTS).flatMap(([test, kinds]) => kinds.map((kind) => `${path.posix.dirname(test)}/__snapshots__/${kind}.types.txt`)).sort();
    expect(named).toEqual(onDisk);
    expect(Object.keys(TYPE_SNAPSHOTS).filter((test) => !TESTS.includes(test))).toEqual([]);
    expect([...typeManifestsOnDisk()].filter(([, listed]) => !listed).map(([manifest]) => manifest)).toEqual([]);
  });

  it('can follow every CommonJS require', () => {
    const dynamic = CJS.flatMap((file) => cjsRequires(file, read(file)).dynamic.map((call) => `${file}: ${call}`));
    expect(dynamic).toEqual([]);
  });

  /** Whether a repo path runs the full suite: the matcher vitest itself applies to absolute forward-slash paths. */
  const fullSuiteMatcher = async () => {
    const { default: config } = await import('../vite.config.js');
    const matches = picomatch(config.test.forceRerunTriggers);
    const root = process.cwd().replace(/\\/g, '/');
    return (file) => matches(`${root}/${file}`);
  };

  it('name no file that runs the full suite, so a path trigger stays narrow', async () => {
    const fullSuite = await fullSuiteMatcher();
    expect([...triggerTargets].filter(fullSuite)).toEqual([]);
  });

  it('leave package.json out of every test\'s imports, since a script-only edit to it selects nothing', () => {
    expect(testReach()).not.toContain('package.json');
  });

  it('rerun the full suite when the vite config, a file it imports, or the install setup changes', async () => {
    const fullSuite = await fullSuiteMatcher();
    const imports = [...read('vite.config.js').matchAll(/from '\.\/([^']+)'/g)].map(([, specifier]) =>
      ['', '.ts', '.js', '.mjs'].map((ext) => specifier + ext).find((file) => existsSync(file)),
    );
    expect(imports.length).toBeGreaterThan(0);
    const triggers = ['vite.config.js', ...imports, 'package.json', 'package-lock.json', 'tsconfig.json', '.env', '.env.local'];
    expect(triggers.filter((file) => !fullSuite(file))).toEqual([]);
    expect(fullSuite('src/components/FontTuneDialog.tsx')).toBe(false);
  });
});

describe('relatedFiles', () => {
  const requirers = requirersOf(Object.fromEntries(CJS.map((file) => [file, read(file)])));

  it('adds the module that imports a docs page with a query', () => {
    expect(relatedFiles(['docs/Settings.md'], requirers)).toContain('src/lib/docs/bundledDocsIndex.ts');
  });

  it('adds every CommonJS file that requires a changed one, transitively', () => {
    const related = relatedFiles(['electron/streamDownload.cjs'], requirers);
    expect(related).toEqual(expect.arrayContaining(['electron/modelDownload.cjs', 'electron/winUpdate.cjs', 'electron/updater.cjs']));
  });

  it('follows a require into a path trigger, so an engine change reaches the proxy that forks its host', () => {
    expect(relatedFiles(['electron/llmEngine.cjs'], requirers)).toContain('electron/llmEngineProxy.cjs');
  });

  it('adds the test that owns a changed snapshot', () => {
    expect(relatedFiles(['src/a/__snapshots__/B.test.tsx.snap'], new Map())).toContain('src/a/B.test.tsx');
  });

  it('reaches the llama-server module from the pin, and its test from the recorded asset list', () => {
    expect(relatedFiles(['scripts/llamaServerPin.json'], new Map())).toContain('scripts/fetchLlamaServer.mjs');
    expect(relatedFiles(['scripts/fixtures/llamaServerAssets.b12199.json'], new Map())).toContain('scripts/fetchLlamaServer.test.mjs');
  });

  it.each(['public/default-avatar.vrm', 'build-assets/alternate-avatar.vrm', 'build-assets/praline-avatar.vrm', 'vite.site.config.js', 'legal/notices-map.json'])(
    'selects the notices test when %s changes',
    (file) => {
      expect(relatedFiles([file], new Map())).toContain('scripts/shipNotices.test.ts');
    },
  );

  it.each(['src/i18n/locales/en/game.json', 'src/i18n/testLocales/qaa/status.json', 'src/i18n/locales/en/terms.json', 'scripts/fixtures/catalog/pl/game.json'])(
    'selects the catalog tooling tests when %s changes',
    (file) => {
      expect(relatedFiles([file], new Map())).toEqual(expect.arrayContaining(CATALOG_TOOLING_TESTS));
    },
  );

  it.each(['src/i18n/app.ts', 'src/i18n/siteStart.ts', 'src/test/i18nSetup.ts'])('selects the non-UI file test when the loader %s changes', (file) => {
    expect(relatedFiles([file], new Map())).toContain('src/i18n/nonUiCatalogFiles.test.ts');
  });

  it('always adds the always-run tests', () => {
    expect(relatedFiles([], new Map())).toEqual(Object.keys(ALWAYS_RUN).sort());
  });

  describe('for the type snapshots', () => {
    const WORLD = 'src/lib/worldTypeSnapshot.test.ts';
    const SAVE = 'src/lib/saveTypeSnapshot.test.ts';
    const SNAPSHOT_TESTS = Object.keys(TYPE_SNAPSHOTS);
    /** Every manifest lists the shared file, the world one also its own; the `missing` one can't be read. */
    const manifests = (missing) => {
      const map = new Map(Object.keys(TYPE_MANIFESTS).map((manifest) => [manifest, new Set(['src/types/shared.ts'])]));
      map.set('src/lib/__snapshots__/world.files.txt', new Set(['src/types/shared.ts', 'src/types/world.ts']));
      if (missing) map.set(missing, null);
      return map;
    };
    const selected = (changed, map = manifests(), reached = []) => relatedFiles(changed, new Map(), { manifests: map, reached }).filter((file) => SNAPSHOT_TESTS.includes(file));

    it('adds the test whose manifest lists a changed file, and only that one', () => {
      expect(selected(['src/types/world.ts'])).toEqual([WORLD]);
      expect(selected(['src/types/shared.ts'])).toEqual([...SNAPSHOT_TESTS].sort());
    });

    it('adds no snapshot test for a file no manifest lists', () => {
      expect(selected(['src/lib/unlisted.ts'])).toEqual([]);
    });

    it('adds no snapshot test for a listed file that is only reached, not changed', () => {
      expect(selected([], manifests(), ['src/types/world.ts'])).toEqual([]);
    });

    it('adds the test of a missing manifest whatever changed', () => {
      expect(selected([], manifests('src/lib/__snapshots__/save.files.txt'))).toEqual([SAVE]);
    });

    it.each(Object.entries(TYPE_SNAPSHOTS).flatMap(([test, kinds]) => kinds.flatMap((kind) => ['types', 'files'].map((part) => [`src/lib/__snapshots__/${kind}.${part}.txt`, test]))))(
      'adds the test that owns an edited %s',
      (file, test) => {
        expect(selected([file], new Map())).toEqual([test]);
      },
    );

    it.each(['package.json', 'package-lock.json'])('adds every type snapshot test when %s changes', (file) => {
      expect(selected([file], new Map())).toEqual([...SNAPSHOT_TESTS].sort());
    });
  });
});

describe('gitFiles', () => {
  it('splits the list of a command that ends in a pathspec', () => {
    expect(gitFiles('ls-files', '--', '*.cjs')).toContain('electron/main.cjs');
  });
});

describe('a @<path> change source', () => {
  const withList = (text, check) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'gate-list-'));
    try {
      const list = path.join(dir, 'files');
      writeFileSync(list, text);
      check(`@${list}`);
    } finally {
      rmSync(dir, { recursive: true });
    }
  };

  it('reads its paths and ignores what git says changed', () => {
    withList('package.json\r\n\r\neslint.config.js\n', (source) => {
      expect(changedSince(source)).toEqual(['package.json', 'eslint.config.js']);
      expect(touchedSince(source)).toEqual(['package.json', 'eslint.config.js']);
    });
  });

  it('keeps a deleted path for the test and build gates and drops it for lint', () => {
    withList('package.json\nsrc/no-such-file.ts\n', (source) => {
      expect(changedSince(source)).toEqual(['package.json']);
      expect(touchedSince(source)).toEqual(['package.json', 'src/no-such-file.ts']);
    });
  });
});

describe('the affected-test listing', () => {
  const SCRIPT = path.resolve('scripts/affectedTests.mjs');
  const FIXTURE = {
    'package.json': JSON.stringify({ type: 'module', scripts: { dev: 'vite' }, dependencies: { react: '18.3.0' } }),
    'docs/Settings.md': 'page',
    'src/defaultworlds/slime.json': '{}',
    'electron/llmEngineHost.cjs': '',
    'electron/stream.cjs': '',
    'electron/download.cjs': "require('./stream.cjs');",
    'src/lib/vocab.json': '{}',
    'src/lib/g2p.ts': "import vocab from './vocab.json';",
    'src/worlds/forest.json': '{}',
    'src/lib/worlds.test.ts': "const worlds = import.meta.glob('../worlds/*.json');",
    'src/i18n/locales/en/game.json': JSON.stringify({ menu: { open: 'Open', items_one: '{{count}} item', items_other: '{{count}} items' }, map: { title: 'Map' } }),
    'src/components/Menu.tsx': 'export const Menu = ({ t }) => t(($) => $.game.menu.open) + t(($) => $.game.menu.items, { count: 2 });',
    'src/components/MapTitle.tsx': 'export const MapTitle = ({ t }) => t(($) => $.game.map.title);',
    // Two type snapshot tests: one with a readable manifest, one with none. The others are absent with their manifests.
    'src/lib/worldTypeSnapshot.test.ts': '',
    'src/lib/saveTypeSnapshot.test.ts': '',
    'src/lib/shapes.ts': 'export type Shape = string;',
    'src/lib/__snapshots__/world.files.txt': 'src/components/Menu.tsx\nsrc/lib/shapes.ts\n',
    // One catalog and one reader per screen-group namespace.
    ...Object.fromEntries(SCREEN_GROUPS.flatMap((namespace) => [
      [`src/i18n/locales/en/${namespace}.json`, JSON.stringify({ panel: { title: 'Title', close: 'Close' } })],
      [`src/components/${namespace}/PanelTitle.tsx`, `export const PanelTitle = ({ t }) => t(($) => $.${namespace}.panel.title);`],
    ])),
  };

  /** The listing and the stderr notes of a real git repo holding FIXTURE, after `change` runs in it. */
  const listed = (change, base = 'HEAD') => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'gate-listing-'));
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, stdio: 'ignore' });
    try {
      git('init');
      for (const [file, text] of Object.entries(FIXTURE)) {
        mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        writeFileSync(path.join(dir, file), text);
      }
      git('add', '.');
      git('commit', '-m', 'start');
      change({ dir, git });
      const result = spawnSync(process.execPath, [SCRIPT, base, '--list'], { cwd: dir, encoding: 'utf8' });
      if (result.status !== 0) throw new Error(result.stderr);
      return { paths: result.stdout.split(/\r?\n/), notes: result.stderr };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const listing = (change, base) => listed(change, base).paths;
  const gone = (file) => ({ dir }) => rmSync(path.join(dir, file));

  it('fires the path triggers of a doc deleted in the working tree', () => {
    expect(listing(gone('docs/Settings.md'))).toEqual(expect.arrayContaining(PATH_TRIGGERS['docs/*.md']));
  });

  it('fires the shared and own triggers of a world deleted in a commit', () => {
    const related = listing(({ git }) => {
      git('rm', 'src/defaultworlds/slime.json');
      git('commit', '-m', 'drop');
    }, 'HEAD~1');
    expect(related).toEqual(expect.arrayContaining([...PATH_TRIGGERS['src/defaultworlds/*.json'], ...PATH_TRIGGERS['src/defaultworlds/slime.json']]));
  });

  it('fires the triggers of the old path of a renamed file', () => {
    const related = listing(({ git }) => {
      git('mv', 'docs/Settings.md', 'Settings.md');
      git('commit', '-m', 'move');
    }, 'HEAD~1');
    expect(related).toEqual(expect.arrayContaining(PATH_TRIGGERS['docs/*.md']));
  });

  it('reaches the proxy from a deleted forked file', () => {
    expect(listing(gone('electron/llmEngineHost.cjs'))).toContain('electron/llmEngineProxy.cjs');
  });

  it('lists the requirers of a CommonJS file deleted in the working tree', () => {
    expect(listing(gone('electron/stream.cjs'))).toContain('electron/download.cjs');
  });

  it('lists the importer of a data file deleted in the working tree, since vitest cannot walk to it', () => {
    expect(listing(gone('src/lib/vocab.json'))).toContain('src/lib/g2p.ts');
  });

  it('lists the file whose import.meta.glob matched a file deleted in a commit', () => {
    const related = listing(({ git }) => {
      git('rm', 'src/worlds/forest.json');
      git('commit', '-m', 'drop');
    }, 'HEAD~1');
    expect(related).toContain('src/lib/worlds.test.ts');
  });

  it('lists no importer of a file that still exists', () => {
    const related = listing(({ dir }) => writeFileSync(path.join(dir, 'src/lib/vocab.json'), '{"a":1}'));
    expect(related).not.toContain('src/lib/g2p.ts');
  });

  it('fires no trigger when nothing changed', () => {
    const onlyTriggered = PATH_TRIGGERS['docs/*.md'].filter((file) => !(file in ALWAYS_RUN));
    expect(onlyTriggered.length).toBeGreaterThan(0);
    expect(listing(() => {}).filter((file) => onlyTriggered.includes(file))).toEqual([]);
  });

  it('lists a type snapshot test when a file its manifest on disk lists changes', () => {
    expect(listing(({ dir }) => writeFileSync(path.join(dir, 'src/lib/shapes.ts'), 'export type Shape = number;'))).toContain('src/lib/worldTypeSnapshot.test.ts');
  });

  it('lists the test of a missing manifest, and no test whose manifest lists nothing that changed or that does not exist', () => {
    const idle = listing(() => {});
    expect(idle).toContain('src/lib/saveTypeSnapshot.test.ts');
    expect(idle).not.toContain('src/lib/worldTypeSnapshot.test.ts');
    expect(idle).not.toContain('src/lib/componentTypeSnapshot.test.ts');
  });

  it.each(SCREEN_GROUPS)('lists the reader of a changed key in the %s namespace, and no reader of another group', (namespace) => {
    const related = listing(({ dir }) => writeFileSync(path.join(dir, `src/i18n/locales/en/${namespace}.json`), JSON.stringify({ panel: { title: 'New Title', close: 'Close' } })));
    expect(related.filter((file) => file.endsWith('/PanelTitle.tsx'))).toEqual([`src/components/${namespace}/PanelTitle.tsx`]);
  });

  describe('for a package.json edit', () => {
    const PACKAGE = { type: 'module', scripts: { dev: 'vite' }, dependencies: { react: '18.3.0' } };
    const edit = (text) => ({ dir }) => writeFileSync(path.join(dir, 'package.json'), typeof text === 'string' ? text : JSON.stringify(text));

    it('lists nothing extra when only its npm scripts change', () => {
      const related = listing(edit({ ...PACKAGE, scripts: { dev: 'vite', probe: 'node probe.mjs' } }));
      expect(related).toEqual(listing(() => {}));
    });

    it.each([
      ['a dependency changes beside a script', edit({ ...PACKAGE, scripts: {}, dependencies: { react: '19.0.0' } })],
      ['its module type changes', edit({ ...PACKAGE, type: 'commonjs' })],
      ['it is not valid JSON', edit('{ "type": ')],
      ['it is deleted', gone('package.json')],
    ])('lists the file, which runs the full suite, when %s', (_case, change) => {
      expect(listing(change)).toContain('package.json');
    });

    it('lists the file for a change source that has no base to compare', () => {
      const related = listing(({ dir }) => {
        edit({ ...PACKAGE, scripts: {} })({ dir });
        writeFileSync(path.join(dir, 'changed.txt'), 'package.json\n');
      }, '@changed.txt');
      expect(related).toContain('package.json');
    });
  });

  describe('for a catalog edit', () => {
    const CATALOG = 'src/i18n/locales/en/game.json';
    const edit = (catalog) => ({ dir }) => writeFileSync(path.join(dir, CATALOG), typeof catalog === 'string' ? catalog : JSON.stringify(catalog));

    it('lists the source that names the changed key, and not the source of an unchanged one or the type snapshot whose manifest lists it', () => {
      const related = listing(edit({ menu: { open: 'Open Now', items_one: '{{count}} item', items_other: '{{count}} items' }, map: { title: 'Map' } }));
      expect(related).toContain('src/components/Menu.tsx');
      expect(related).not.toContain('src/components/MapTitle.tsx');
      // The reader's text is unchanged, so its type closure is too.
      expect(related).not.toContain('src/lib/worldTypeSnapshot.test.ts');
    });

    it('lists the source of a plural key when one of its forms changes', () => {
      const related = listing(edit({ menu: { open: 'Open', items_one: '{{count}} entry', items_other: '{{count}} items' }, map: { title: 'Map' } }));
      expect(related).toContain('src/components/Menu.tsx');
      expect(related).not.toContain('src/components/MapTitle.tsx');
    });

    it('lists no extra source for a new key nothing names yet', () => {
      const related = listing(edit({ menu: { open: 'Open', items_one: '{{count}} item', items_other: '{{count}} items', close: 'Close' }, map: { title: 'Map' } }));
      expect(related).not.toContain('src/components/Menu.tsx');
      expect(related).not.toContain('src/components/MapTitle.tsx');
    });

    it.each([
      ['deleted', gone(CATALOG), 'it was deleted or renamed'],
      ['not valid JSON', edit('{ "menu": '), 'it is not valid JSON'],
    ])('lists every source of the namespace when the file is %s, and says why', (_case, change, reason) => {
      const { paths, notes } = listed(change);
      expect(paths).toEqual(expect.arrayContaining(['src/components/Menu.tsx', 'src/components/MapTitle.tsx']));
      expect(notes).toContain(`every source of the "game" namespace is related, because ${reason}.`);
    });

    it.each(['status', 'terms'])('reads a new %s file as no namespace, and lists the catalog tooling', (name) => {
      const { paths, notes } = listed(({ dir }) => {
        mkdirSync(path.join(dir, 'src/i18n/testLocales/qaa'), { recursive: true });
        writeFileSync(path.join(dir, `src/i18n/testLocales/qaa/${name}.json`), '{}');
      });
      expect(notes).not.toContain(`"${name}" namespace`);
      expect(paths).toEqual(expect.arrayContaining(CATALOG_TOOLING_TESTS));
      expect(paths).not.toContain('src/components/Menu.tsx');
    });
  });
});

describe('changedCatalogKeys', () => {
  it('names the changed, added and removed keys, plural forms folded into their key', () => {
    const before = { a: { b: 'B', gone: 'G' }, n_one: 'one', n_other: 'many', same: 'S' };
    const after = { a: { b: 'B2', added: 'A' }, n_one: 'one', n_other: 'lots', same: 'S' };
    expect(changedCatalogKeys(before, after)).toEqual(['a.added', 'a.b', 'a.gone', 'n']);
  });
});

describe('catalogReach', () => {
  const sources = {
    'a.tsx': 't(($) => $.game.library.title)',
    'b.tsx': 't(($) => $.game.library.titleShort)',
    'c.tsx': 't(($) => $.shared.library.title)',
  };

  it('matches the whole key in its namespace only', () => {
    expect(catalogReach([{ namespace: 'game', keys: ['library.title'] }], sources)).toEqual(['a.tsx']);
  });

  it('matches every key under a changed key', () => {
    expect(catalogReach([{ namespace: 'game', keys: ['library'] }], sources)).toEqual(['a.tsx', 'b.tsx']);
  });

  it('matches the whole namespace when the keys are unknown', () => {
    expect(catalogReach([{ namespace: 'shared', keys: null }], sources)).toEqual(['c.tsx']);
  });

  it('matches any selector argument name and a path split across lines', () => {
    const split = { 'd.tsx': 't((p) => p.game\n  .library\n  .title)' };
    expect(catalogReach([{ namespace: 'game', keys: ['library.title'] }], split)).toEqual(['d.tsx']);
  });

  it('matches a parent key read whole', () => {
    const whole = { 'e.tsx': 't(($) => $.game.library, { returnObjects: true })' };
    expect(catalogReach([{ namespace: 'game', keys: ['library.title'] }], whole)).toEqual(['e.tsx']);
  });

  it('matches the landing template markers by key and by namespace', () => {
    const template = { 'landing/template.html': '<h2>{{$.landing.tour.heading <accent>=<span>}}</h2><script>const N = {{json $.landing.downloads.note}};</script>' };
    expect(catalogReach([{ namespace: 'landing', keys: ['tour.heading'] }], template)).toEqual(['landing/template.html']);
    expect(catalogReach([{ namespace: 'landing', keys: ['downloads.note'] }], template)).toEqual(['landing/template.html']);
    expect(catalogReach([{ namespace: 'landing', keys: ['tour.label'] }], template)).toEqual([]);
    expect(catalogReach([{ namespace: 'landing', keys: null }], template)).toEqual(['landing/template.html']);
  });
});

describe('importersOfGone', () => {
  const sources = {
    'src/lib/a.ts': "import data from './data.json';",
    'src/lib/b.ts': "import { x } from '@/lib/mod';",
    'src/lib/c.ts': "const raw = await import('../docs/page.md?raw');",
    'src/lib/d.ts': "const all = import.meta.glob(['../worlds/*.json', '!../worlds/skip.json']);",
    'src/lib/e.ts': "const one = import.meta.glob('/src/maps/*.json', { eager: true });",
    'src/lib/f.ts': "import react from 'react';\nimport data from './other.json';",
    'src/lib/g.ts': "const worker = new Worker(new URL('./work.worker.ts', import.meta.url), { type: 'module' });",
    'src/lib/h.test.ts': "vi.mock('@/lib/vectors.json', () => ({ default: [] }));",
    'src/lib/i.ts': "import table from './table';",
    'src/lib/j.ts': "const sets = import.meta.glob(['./sets/[ab].json']);",
  };

  it('finds direct, alias, query and extensionless imports of a deleted file', () => {
    expect(importersOfGone(['src/lib/data.json'], sources)).toEqual(['src/lib/a.ts']);
    expect(importersOfGone(['src/lib/mod.ts'], sources)).toEqual(['src/lib/b.ts']);
    expect(importersOfGone(['src/docs/page.md'], sources)).toEqual(['src/lib/c.ts']);
    expect(importersOfGone(['src/lib/table.json'], sources)).toEqual(['src/lib/i.ts']);
  });

  it('finds a worker named through new URL and a test that mocks a deleted file', () => {
    expect(importersOfGone(['src/lib/work.worker.ts'], sources)).toEqual(['src/lib/g.ts']);
    expect(importersOfGone(['src/lib/vectors.json'], sources)).toEqual(['src/lib/h.test.ts']);
  });

  it('reads a glob array whose pattern holds a character class', () => {
    expect(importersOfGone(['src/lib/sets/a.json'], sources)).toEqual(['src/lib/j.ts']);
  });

  it('finds relative and root-relative import.meta.glob patterns that matched a deleted file', () => {
    expect(importersOfGone(['src/worlds/forest.json'], sources)).toEqual(['src/lib/d.ts']);
    expect(importersOfGone(['src/maps/town.json'], sources)).toEqual(['src/lib/e.ts']);
  });

  it('finds nothing for a deleted file no source names', () => {
    expect(importersOfGone(['src/lib/unused.json', 'react'], sources)).toEqual([]);
  });
});

describe('cjsRequires', () => {
  it('resolves literal relative requires and flags the rest', () => {
    const source = "const a = require('./a.cjs');\nconst fs = require('node:fs');\nconst b = require(name);";
    expect(cjsRequires('electron/x.cjs', source)).toEqual({ targets: ['electron/a.cjs'], dynamic: ['require(name)'] });
  });
});

describe('gateOptions', () => {
  it('reads no option, --list, --plan, or --project with a name', () => {
    expect(gateOptions([])).toEqual({ list: false, plan: false, vitest: [], also: [] });
    expect(gateOptions(['--list'])).toEqual({ list: true, plan: false, vitest: [], also: [] });
    expect(gateOptions(['--plan'])).toEqual({ list: false, plan: true, vitest: [], also: [] });
    expect(gateOptions(['--project', 'node'])).toEqual({ list: false, plan: false, vitest: ['--project', 'node', '--passWithNoTests'], also: [] });
  });

  it('reads each --also file, before or after the other options', () => {
    expect(gateOptions(['--project', 'node', '--also', 'a.test.mjs', '--also', 'b\\c.test.mjs'])).toEqual({
      list: false, plan: false, vitest: ['--project', 'node', '--passWithNoTests'], also: ['a.test.mjs', 'b\\c.test.mjs'],
    });
    expect(gateOptions(['--also', 'a.test.mjs', '--plan'])).toEqual({ list: false, plan: true, vitest: [], also: ['a.test.mjs'] });
  });

  it('refuses a project without a name, a stray word, or extra options', () => {
    for (const args of [['--project'], ['--project', '--list'], ['--lst'], ['--list', 'node'], ['--project', 'node', '--list'], ['--also'], ['--also', '--plan'], ['--list', '--also', 'a.test.mjs']]) {
      expect(gateOptions(args), args.join(' ')).toBeNull();
    }
  });
});
