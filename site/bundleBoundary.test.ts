import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, matchesGlob, relative, resolve } from 'node:path';
import { DIRECTORIES, FILES } from '../tailwind.site.content.cjs';

/**
 * The account pages must not pull the game in.
 *
 * A login page that imports a view, a context or a manager quietly gains three.js, Streamdown, QuickJS
 * and the rest, and every gate stays green while it happens — the bundle is simply megabytes larger.
 * So the boundary is stated here as a list, and reaching outside it fails.
 */

const SITE = resolve(__dirname);
const COMMUNITY_PAGE = resolve(SITE, 'pages', 'CommunityPage.tsx');
const FEEDBACK_PAGE = resolve(SITE, 'pages', 'FeedbackPage.tsx');
const TRANSLATE_PAGE = resolve(SITE, 'pages', 'TranslatePage.tsx');
const TRANSLATE_CREDITS_PAGE = resolve(SITE, 'pages', 'TranslateCreditsPage.tsx');
/** The two lazy corrections routes: the screens and the credits. */
const TRANSLATE_PAGES = [TRANSLATE_PAGE, TRANSLATE_CREDITS_PAGE];

/** What the lazy corrections route may name inside `src/`: the shared correction screens and the session. */
const TRANSLATE_ALLOWED = [
  '@/components/corrections/CorrectionsScreen',
  '@/components/corrections/CorrectionCredits',
  '@/services/AuthService',
];

/** What the lazy feedback route may name inside `src/`: the app's feedback components and their seams. */
const FEEDBACK_ALLOWED = [
  '@/components/menu/MyFeedbackSection',
  '@/components/menu/FeedbackThreadView',
  '@/components/menu/feedbackTabs',
  '@/components/ui/button',
  '@/contexts/userProfileStore',
  '@/lib/feedbackCapabilities',
  '@/lib/errorDetails',
  '@/lib/usernameRule',
  '@/services/AuthService',
  '@/types',
];

/** Context modules the feedback route reaches, each reviewed: none mounts a provider or pulls a store along. */
const FEEDBACK_REVIEWED_CONTEXTS = [
  // `createContext` and a hook only; the page supplies its own provider so a name opens `/u/<name>`.
  '@/contexts/userProfileStore',
  // Read by `chipVocabulary` for the prompt field; with no provider they yield an empty placeholder store.
  '@/contexts/PlaceholderStoreContext',
  '@/contexts/placeholderStoreHooks',
  // Read by `chipVocabulary` too; with no provider it yields no placement letters.
  '@/contexts/PlacementLettersContext',
  // Read by `placeholderStoreHooks`: the hooks that pick from a slice store. They hold no context and no store.
  '@/contexts/storeSlice',
];

/** What `site/` may reach for inside `src/`. Everything here is a leaf the game does not drag along. */
const ALLOWED = [
  '@/i18n/site',
  '@/services/AuthService',
  '@/services/AgeGateService',
  '@/services/HostedStateService',
  '@/services/PatreonService',
  '@/services/PolicyService',
  '@/services/UserService',
  '@/components/ui/',
  '@/components/UserAvatar',
  '@/components/EmailMarkerNotice',
  '@/lib/dev/devEmailMarkerStub',
  '@/components/theme-provider',
  '@/components/PatreonSection',
  '@/components/RoleBadge',
  '@/components/SupporterBadge',
  '@/components/SupportersWall',
  '@/lib/supporterFlair',
  '@/lib/tierNames',
  '@/lib/resetTime',
  '@/components/community/AgeGateDialog',
  '@/components/community/ProfileStats',
  '@/components/community/UserCreationsTab',
  '@/components/menu/DeleteAccountDialog',
  '@/components/menu/ProfileAvatarEditor',
  '@/lib/ageGate',
  '@/lib/apiBase',
  '@/lib/clientIdentity',
  '@/lib/communityCaches',
  '@/lib/deletionCancellation',
  '@/lib/hostedAi/unconfirmedCopy',
  '@/lib/refusalWatch',
  '@/lib/serverDate',
  '@/i18n/formatLocale',
  '@/lib/useEmailRecheck',
  '@/lib/useMountedRef',
  '@/lib/useRenameSubmit',
  '@/lib/usernameRule',
  '@/lib/utils',
  '@/types',
];

/**
 * What the allowed leaves may reach in turn, checked one hop deeper.
 *
 * The list above only says what `site/` names. A leaf that itself imports a manager is how the game gets
 * in without a single site file mentioning it — which is what `UserAvatar` did, by reaching into
 * `WorldStorageService` for one URL and dragging the world store and its migrations behind it.
 */
const FORBIDDEN_DOWNSTREAM = [
  '@/services/WorldStorageService',
  '@/contexts/',
  '@/views/',
  '@/managers/',
];

/**
 * Modules the site loads only through a dynamic `import()`, so what they reach stays out of the account
 * chunk. The walk records them and goes no further; a static import of one fails the test below.
 */
const LAZY = ['@/lib/communityCaches'];

/** Every specifier a module names: static, side-effect and dynamic imports alike. */
const allImports = (source: string): string[] =>
  [...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((hit) => hit[1]);

/** Every `@/...` specifier in a file. */
const appImports = (source: string): string[] => allImports(source).filter((specifier) => specifier.startsWith('@/'));

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });

/** The community, feedback and corrections pages are lazy by design; this boundary protects the account entry chunk, not their route chunks. */
const LAZY_PAGES = [COMMUNITY_PAGE, FEEDBACK_PAGE, ...TRANSLATE_PAGES];
const accountSourceFiles = () => sourceFiles(SITE).filter((path) => !LAZY_PAGES.includes(path));

/** A relative or `@/` specifier's file, or null for a package or nothing readable. */
const resolveSpecifier = (specifier: string, from: string): string | null => {
  const base = specifier.startsWith('@/') ? resolve(SITE, '..', 'src', specifier.slice(2))
    : specifier.startsWith('.') ? resolve(dirname(from), specifier)
      : null;
  if (!base) return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch { /* the next candidate */ }
  }

  return null;
};

/** Where an `@/...` specifier's file actually is, or null when it resolves to nothing readable. */
const resolveApp = (specifier: string): string | null => resolveSpecifier(specifier, SITE);

/** Every `@/...` specifier reachable from the site files, following each one into the next. */
const reachableFrom = (roots = accountSourceFiles()): Map<string, string> => {
  // The specifier, and the site file or app module that first named it — so a failure says the route in.
  const seen = new Map<string, string>();
  const queue: { specifier: string; via: string }[] = [];

  for (const path of roots) {
    const from = path.slice(SITE.length + 1);
    for (const specifier of appImports(readFileSync(path, 'utf-8'))) queue.push({ specifier, via: from });
  }

  while (queue.length > 0) {
    const { specifier, via } = queue.shift()!;
    if (seen.has(specifier)) continue;
    seen.set(specifier, via);
    if (LAZY.includes(specifier)) continue;

    const file = resolveApp(specifier);
    if (!file) continue;
    for (const next of appImports(readFileSync(file, 'utf-8'))) {
      queue.push({ specifier: next, via: `${via} → ${specifier}` });
    }
  }

  return seen;
};

const reachableFromSite = () => reachableFrom();

describe('the site entry stays out of the game bundle', () => {
  it('imports only the leaves it is allowed to', () => {
    const strays = accountSourceFiles().flatMap((path) =>
      appImports(readFileSync(path, 'utf-8'))
        .filter((specifier) => !ALLOWED.some((prefix) => specifier.startsWith(prefix)))
        .map((specifier) => `${path.slice(SITE.length + 1)} → ${specifier}`));

    expect(strays).toEqual([]);
  });

  it('does not reach the game through one of the leaves it is allowed', () => {
    const reached = reachableFromSite();

    const strays = [...reached]
      .filter(([specifier]) => FORBIDDEN_DOWNSTREAM.some((prefix) => specifier.startsWith(prefix)))
      .map(([specifier, via]) => `${via} → ${specifier}`);

    expect(strays).toEqual([]);
  });

  it('loads its lazy modules only through a dynamic import', () => {
    const statics = accountSourceFiles().filter((path) =>
      LAZY.some((specifier) => new RegExp(`from\\s*['"]${specifier}['"]`).test(readFileSync(path, 'utf-8'))));

    expect(statics.map((path) => path.slice(SITE.length + 1))).toEqual([]);
    expect(readFileSync(resolve(SITE, 'components', 'SiteAgeGate.tsx'), 'utf-8'))
      .toContain("import('@/lib/communityCaches')");
  });

  it('reaches a countable number of app modules, not an open-ended set', () => {
    // The list above is a denylist, so it only catches the ways in that somebody has already thought
    // of. This is the backstop: a leaf that starts dragging a subsystem along shows up as a jump here
    // even when nothing it pulls is named. Raise the ceiling deliberately, having looked at what moved.
    // 57: the Patreon section and the leaves it reads (its service, `supporterFlair`, `useMountedRef`, the checkbox).
    // 58: the Supporter badge on the profile page.
    // 59: `elementIcons`, a lucide-only leaf that `catalogKinds` reads for its kind icons.
    // 60: `gesture-group`, the leaf the slider and color picker read to group a drag into one undo Step.
    // 61: `authRequest`, the one auth header and error helper the age gate, user and Patreon services read.
    // 62: `uuid`, the one ID helper, which the age gate flow now reads.
    // 63: `filesFrom`, the file-input reset the profile image picker reads; a type-only leaf, no toast.
    // 64: `responseBody`, the string-only leaf `responseError` reads to cut an HTML error page to its title.
    // 66: `listingModeration` and the `quarantine` date helpers it reads, for the review badges in the creations list.
    // 67: `usernameRule`, the one username check the register page and `AuthService` share; a pure leaf.
    // 69: `refusalWatch` and the `fetchTarget` leaf it reads, so the rename page can watch for the rename refusal.
    // 70: `useRenameSubmit`, the rename flow the game dialog and the rename page share; it reads only the service and the rule.
    // 71: `HostedStateService`, the read-only hosted-state call the allowance section makes; it reads only the auth leaves.
    // 72: `tierNames`, the one place a tier's name comes from; it reads only `apiBase` and `supporterFlair`.
    // 73: `typography`, the text roles the age gate, creations list, Patreon section and delete-account dialog read; it reads only `utils`.
    // 74: `resetTime`, the pure leaf that formats the local reset weekday and time for the allowance section.
    // 75: `SupportersWall`, the wall the page and the game's Credits dialog share; it reads only leaves already listed.
    // 76: `unconfirmedCopy`, the one sentence for an unconfirmed pledge, which the app and the allowance section share.
    // 78: `EmailMarkerNotice`, the marked-address notice the game and the site share, and `devEmailMarkerStub`, its DEV-only fixture; both read only `AuthService`.
    // 79: `useEmailRecheck`, the account re-read both email sections run after a send; it reads only `AuthService`.
    // 83: `clientIdentity`, the request headers the whole site sends, with `appVersion`, `buildInfo` and `contentFormat`, the formats they name. All pure.
    // 84: `i18n/site`, the site's catalog start; it reads its own siblings by relative path.
    // 85: `formatLocale`, the one way dates and numbers are formatted; it reads only the shared i18n instance.
    // 86: `i18n/instance`, which `responseError` reads to show a coded error's catalog sentence; it imports no catalog.
    // 88: `i18n/siteStart`, the catalog start both entries share, and `i18n/siteHeader`, the header entry's page-language start.
    // 89: `fixedEnglish`, the identity marker for text that stays English; it imports nothing.
    // 90: `ui/dialog-focus`, where the dialog wrappers return focus to their opener; it reads only `shielded-layer`.
    // 91: `i18n/siteLanguage`, the header language menu's names and pick; it reads its own siblings by relative path.
    // 92: `featureFlags`, which `tierNames` reads; it imports nothing.
    expect(reachableFromSite().size).toBeLessThanOrEqual(92);
  });

  it('reaches the gesture group helper through the slider and color picker, and nothing behind it', () => {
    // The site provides no groups, so it must stay a leaf: the world's history belongs to the game.
    expect(reachableFromSite().has('@/components/ui/gesture-group')).toBe(true);
    expect(appImports(readFileSync(resolveApp('@/components/ui/gesture-group')!, 'utf-8'))).toEqual([]);
  });

  it('reaches the shielded layer helper through the dialog wrappers, and nothing behind it', () => {
    // The dialog, alert dialog and drawer wrappers read this leaf, so the site bundles it. It must stay a leaf.
    expect(reachableFromSite().has('@/components/ui/shielded-layer')).toBe(true);
    expect(appImports(readFileSync(resolveApp('@/components/ui/shielded-layer')!, 'utf-8'))).toEqual([]);
  });

  it('reaches the surface report helper through the dialog wrappers, and nothing behind it', () => {
    // The dialog and alert dialog wrappers read this leaf to report what is open. The site provides no
    // reporter, so it must stay a leaf: the surface registry and the surface map belong to the game.
    expect(reachableFromSite().has('@/components/ui/surface')).toBe(true);
    expect(appImports(readFileSync(resolveApp('@/components/ui/surface')!, 'utf-8'))).toEqual([]);
  });

  it('really does walk past the first hop', () => {
    // Without this, a walk that quietly stopped at the site's own imports would pass the test above
    // while the leaves underneath dragged in whatever they liked.
    const reached = reachableFromSite();

    // Nothing under `site/` names this one; it is reached only through a leaf that does.
    const named = accountSourceFiles().flatMap((path) => appImports(readFileSync(path, 'utf-8')));
    expect(named).not.toContain('@/lib/catalogKinds');

    expect(reached.has('@/lib/catalogKinds')).toBe(true);
    expect(reached.get('@/lib/catalogKinds')).toContain('→');
  });

  it('has every file it reaches in the stylesheet’s scan, so nothing reused comes out unstyled', () => {
    // The quietest failure on this boundary. A reused control whose file Tailwind never scanned still
    // renders, still type-checks and still passes its tests — it is simply missing the classes it
    // asked for, so an avatar's `h-16 w-16` circle comes out a `w-16` oval. Nothing else catches it.
    const root = resolve(SITE, '..');
    const scanned = (path: string) =>
      FILES.includes(path) || DIRECTORIES.some((directory) => path.startsWith(directory));

    const unscanned = [...reachableFromSite().keys()]
      .filter((specifier) => !LAZY.includes(specifier))
      .map((specifier) => resolveApp(specifier))
      .filter((file): file is string => !!file)
      // Forward slashes, because the lists are written the way the Tailwind globs are.
      .map((file) => file.slice(root.length + 1).replace(/\\/g, '/'))
      .filter((path) => !scanned(path));

    expect(unscanned).toEqual([]);
  });

  it('scans every shared component the lazy community route reaches', () => {
    const root = resolve(SITE, '..');
    const scanned = (path: string) =>
      FILES.includes(path) || DIRECTORIES.some((directory) => path.startsWith(directory));

    const unscanned = [...reachableFrom([COMMUNITY_PAGE]).keys()]
      .map((specifier) => resolveApp(specifier))
      .filter((file): file is string => !!file)
      // A behavior-only dependency does not add CSS. Scan every component that declares utility classes;
      // the rest remain in the route chunk without inflating the site stylesheet.
      .filter((file) => /(?:className|class)\s*[:=]/.test(readFileSync(file, 'utf-8')))
      .map((file) => file.slice(root.length + 1).replace(/\\/g, '/'))
      .filter((path) => !scanned(path));

    expect(unscanned).toEqual([]);
  });

  it('keeps the feedback route to its own allow list', () => {
    const strays = appImports(readFileSync(FEEDBACK_PAGE, 'utf-8'))
      .filter((specifier) => !FEEDBACK_ALLOWED.some((prefix) => specifier.startsWith(prefix)));

    expect(strays).toEqual([]);
  });

  it('does not reach the game through the feedback route, past its reviewed contexts', () => {
    const strays = [...reachableFrom([FEEDBACK_PAGE])]
      .filter(([specifier]) => FORBIDDEN_DOWNSTREAM.some((prefix) => specifier.startsWith(prefix)))
      .filter(([specifier]) => !FEEDBACK_REVIEWED_CONTEXTS.includes(specifier))
      .map(([specifier, via]) => `${via} → ${specifier}`);

    expect(strays).toEqual([]);
  });

  it('reaches a countable number of app modules from the feedback route', () => {
    // Raise the ceiling deliberately, having looked at what moved.
    // 93: the feedback components, the markdown renderer, the prompt field and the username rule, plus the
    // link layer (its markdown, grammar and remark plugin).
    // 95: the listing chip's kind labels and icons (`catalogKinds` and the element icons it wears).
    // 101: the editors' @ and # suggestions (the plugin, its query rule, the shared suggestion list and its
    // wheel hook, the caret anchor).
    // 102: `tierNames`, read by the Supporter badge on the profile cards.
    // 103: `FeedbackPreview`, the comment boxes' Preview.
    // 105: the staff Copy button's thread text and the clipboard helper.
    // 106: `pressOpen`, the popovers' open-on-press and pick-on-release.
    // 107: `formatLocale`, which the server dates read.
    // 108: `i18n/instance` by its `@/` path, which the feedback toasts read; `formatLocale` already bundled it.
    // 109: `fixedEnglish`, the identity marker the Error Details lines read; it imports nothing.
    // 110: `i18n/uiLanguage` by its `@/` path, which `AuthService` awaits before a language report; `i18n/site` already bundled it.
    // 112: `feedbackLists` and `playerStart`, the leaves that hold the feedback lists and the Start id.
    // 113: `ui/dialog-focus`, the dialog wrappers' focus return.
    // 114: `chipFields`, the field list `entityTexts` reads.
    // 117: `placeholderStoreHooks`, `storeSlice` and the `sliceStore` type it names, for the placeholder store's narrow reads.
    // 118: `featureFlags`, which the report and hosted surfaces read; it imports nothing.
    expect(reachableFrom([FEEDBACK_PAGE]).size).toBeLessThanOrEqual(118);
  });

  it('scans every shared component the lazy feedback route reaches', () => {
    const root = resolve(SITE, '..');
    const scanned = (path: string) =>
      FILES.includes(path) || DIRECTORIES.some((directory) => path.startsWith(directory));

    const unscanned = [...reachableFrom([FEEDBACK_PAGE]).keys()]
      .map((specifier) => resolveApp(specifier))
      .filter((file): file is string => !!file)
      // A class prop, or a class table in a lib file such as the status badges.
      .filter((file) => /(?:className|class)\s*[:=]|['"`](?:[a-z-]+:)*(?:bg|text|border|grid-cols)-[a-z0-9]/.test(readFileSync(file, 'utf-8')))
      .map((file) => file.slice(root.length + 1).replace(/\\/g, '/'))
      .filter((path) => !scanned(path));

    expect(unscanned).toEqual([]);
  });

  it('keeps the feedback route behind a lazy import', () => {
    const app = readFileSync(resolve(SITE, 'App.tsx'), 'utf-8');

    expect(app).toContain("import('./pages/FeedbackPage')");
    expect(app).not.toMatch(/from ['"]\.\/pages\/FeedbackPage['"]/);
  });

  it('keeps the corrections route to its own allow list', () => {
    const strays = TRANSLATE_PAGES.flatMap((page) => appImports(readFileSync(page, 'utf-8')))
      .filter((specifier) => !TRANSLATE_ALLOWED.some((prefix) => specifier.startsWith(prefix)));

    expect(strays).toEqual([]);
  });

  it('does not reach the game through the corrections route', () => {
    const strays = [...reachableFrom(TRANSLATE_PAGES)]
      .filter(([specifier]) => FORBIDDEN_DOWNSTREAM.some((prefix) => specifier.startsWith(prefix)))
      .map(([specifier, via]) => `${via} → ${specifier}`);

    expect(strays).toEqual([]);
  });

  it('reaches a countable number of app modules from the corrections route', () => {
    // Raise the ceiling deliberately, having looked at what moved.
    // 46: the correction screens, their service and the policy service, the list-detail and dialog
    // wrappers, the confirm dialog, and the markdown renderer. 48: the send hook and outcome line the
    // in-app correction dialog shares. 53: the review queue with its radio group. 56: the flag dialog, the
    // credit choice's checkbox, and the credits list the second route draws. 57: the format module, which
    // `listNames` in utils joins its list through. 58: `i18n/uiLanguage` by its `@/` path, which `AuthService` awaits.
    // 59: `ui/dialog-focus`, the dialog wrappers' focus return.
    expect(reachableFrom(TRANSLATE_PAGES).size).toBeLessThanOrEqual(59);
  });

  it('scans every shared component the lazy corrections route reaches', () => {
    const root = resolve(SITE, '..');
    const scanned = (path: string) =>
      FILES.includes(path) || DIRECTORIES.some((directory) => path.startsWith(directory));

    const unscanned = [...reachableFrom(TRANSLATE_PAGES).keys()]
      .map((specifier) => resolveApp(specifier))
      .filter((file): file is string => !!file)
      .filter((file) => /(?:className|class)\s*[:=]/.test(readFileSync(file, 'utf-8')))
      .map((file) => file.slice(root.length + 1).replace(/\\/g, '/'))
      .filter((path) => !scanned(path));

    expect(unscanned).toEqual([]);
  });

  it('keeps the corrections route behind a lazy import', () => {
    const app = readFileSync(resolve(SITE, 'App.tsx'), 'utf-8');

    expect(app).toContain("import('./pages/TranslatePage')");
    expect(app).not.toMatch(/from ['"]\.\/pages\/TranslatePage['"]/);
    expect(app).toContain("import('./pages/TranslateCreditsPage')");
    expect(app).not.toMatch(/from ['"]\.\/pages\/TranslateCreditsPage['"]/);
  });

  it('bundles no world file through any route, lazy ones included', () => {
    // A bundled world runs to tens of MB; one in the site output breaks the Cloudflare Pages per-file cap.
    const reached = reachableFrom(sourceFiles(SITE));
    expect(reached.has('@/services/WorldStorageService')).toBe(true);

    // An import, a dynamic import or a glob whose path names the worlds folder; a comment does not count.
    const WORLDS_IMPORT = /(?:from\s*|import\s*\(\s*|import\.meta\.glob\s*\(\s*)['"`][^'"`]*defaultworlds/;
    const namesWorlds = (specifier: string) => {
      const file = resolveApp(specifier);
      return /defaultworlds|bundledWorldText/.test(specifier) || (!!file && WORLDS_IMPORT.test(readFileSync(file, 'utf-8')));
    };
    const strays = [...reached].filter(([specifier]) => namesWorlds(specifier)).map(([specifier, via]) => `${via} → ${specifier}`);

    expect(strays).toEqual([]);
  });

  it('has an allow list that really is a list, not everything under src', () => {
    // A guard that allowed '@/' would pass forever. This is what stops the list being widened to
    // nothing by a later edit.
    expect(ALLOWED).not.toContain('@/');
    expect(ALLOWED.every((prefix) => prefix.length > '@/x'.length)).toBe(true);
  });

  it('keeps the community route behind a lazy import', () => {
    const app = readFileSync(resolve(SITE, 'App.tsx'), 'utf-8');

    expect(app).toContain("import('./pages/CommunityPage')");
    expect(app).not.toMatch(/from ['"]\.\/pages\/CommunityPage['"]/);
  });
});

/** The catalog namespaces the site may bundle. */
const SITE_NAMESPACES = ['shared', 'site', 'errors'];

/** Files outside `src/` and `site/` the site may bundle, repo-relative: shared CommonJS that `scripts/sharedCjs.mjs` wraps. */
const OUTSIDE_ALLOWED = [
  // The UI Language pick, read by the site start.
  'electron/uiLanguage.cjs',
  // The generated test language, built by the catalog start in dev builds.
  'electron/generatedLanguage.cjs',
  // The format rule, which the format module shares with the desktop shell.
  'electron/formatLocaleRule.cjs',
  // The lazy community route reaches it through the settings context.
  'electron/engineDevice.cjs',
  // The lazy community route reaches it through the library storage services.
  'electron/playerStores.cjs',
];

/** The shared CommonJS the catalog start reads: the pick, the generated test language and the format rule. */
const CATALOG_START_CJS = ['electron/uiLanguage.cjs', 'electron/generatedLanguage.cjs', 'electron/formatLocaleRule.cjs'];

const REPO = resolve(SITE, '..');
const I18N = resolve(REPO, 'src', 'i18n');
const posix = (path: string) => path.replace(/\\/g, '/');
const repoPath = (file: string) => posix(relative(REPO, file));

/** Every pattern an `import.meta.glob(...)` call names, negations included. */
const globPatterns = (source: string): string[] =>
  [...source.matchAll(/import\.meta\.glob(?:<[^>]*>)?\s*\(\s*(\[[^\]]*\]|['"`][^'"`]+['"`])/g)]
    .flatMap((hit) => [...hit[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map((pattern) => pattern[1]));

/** The namespace a catalog file holds, or null when the file is no catalog. */
const catalogNamespace = (file: string): string | null =>
  /^(?:locales|testLocales)\/[^/]+\/([^/]+)\.json$/.exec(posix(relative(I18N, file)))?.[1] ?? null;

/** Catalog paths a glob may match: every catalog on disk, plus each namespace in a language not shipped yet. */
const catalogCandidates = (): string[] => {
  const onDisk = ['locales', 'testLocales'].flatMap((folder) =>
    readdirSync(join(I18N, folder)).flatMap((language) =>
      readdirSync(join(I18N, folder, language)).map((name) => join(I18N, folder, language, name))));
  const namespaces = readdirSync(join(I18N, 'locales', 'en')).map((name) => name.replace(/\.json$/, ''));
  return [...onDisk, ...namespaces.map((namespace) => join(I18N, 'locales', 'zz', `${namespace}.json`))];
};

/** Every file the roots reach through any import or catalog glob, each with the route that first reached it. */
const reachAll = (roots: string[]): Map<string, string> => {
  const candidates = catalogCandidates();
  const reached = new Map<string, string>();
  const queue = roots.map((file) => ({ file, via: repoPath(file) }));

  while (queue.length > 0) {
    const { file, via } = queue.shift()!;
    if (reached.has(file)) continue;
    reached.set(file, via);
    if (catalogNamespace(file) !== null || !/\.(?:tsx?|m?js|cjs)$/.test(file)) continue;

    const source = readFileSync(file, 'utf-8');
    const patterns = globPatterns(source);
    const absolute = (pattern: string) => posix(resolve(dirname(file), pattern));
    const included = patterns.filter((p) => !p.startsWith('!')).map(absolute);
    const excluded = patterns.filter((p) => p.startsWith('!')).map((p) => absolute(p.slice(1)));
    for (const candidate of candidates) {
      const target = posix(candidate);
      if (included.some((glob) => matchesGlob(target, glob)) && !excluded.some((glob) => matchesGlob(target, glob))) {
        queue.push({ file: candidate, via: `${via} → glob ${repoPath(candidate)}` });
      }
    }

    for (const specifier of allImports(source)) {
      const next = resolveSpecifier(specifier, file);
      if (next) queue.push({ file: next, via: `${via} → ${specifier}` });
    }
  }

  return reached;
};

/** Each route by which the roots reach a catalog of another namespace, or a file outside the allowed roots. */
const catalogStrays = (roots: string[]): string[] =>
  [...reachAll(roots)].filter(([file]) => {
    const path = repoPath(file);
    const namespace = catalogNamespace(file);
    const outside = !path.startsWith('src/') && !path.startsWith('site/') && !OUTSIDE_ALLOWED.includes(path);
    return outside || (namespace !== null && !SITE_NAMESPACES.includes(namespace));
  }).map(([, via]) => via);

describe('the site bundles only its own catalog namespaces', () => {
  it('reaches no game, landing or shell catalog through any route, lazy ones included, by any import path', () => {
    expect(catalogStrays(sourceFiles(SITE))).toEqual([]);
  });

  it('keeps the site start to the i18n folder and the pick, which the `@/` walk above cannot see into', () => {
    // `site.ts` reads its siblings by relative path, so a context or a view behind them would pass that walk.
    const strays = [...reachAll([resolve(I18N, 'site.ts'), resolve(I18N, 'siteHeader.ts')])]
      .filter(([file]) => !repoPath(file).startsWith('src/i18n/') && !CATALOG_START_CJS.includes(repoPath(file)))
      .map(([, via]) => via);

    expect(strays).toEqual([]);
  });

  it('really does follow relative imports and globs into the catalogs', () => {
    // Without this, a walk that stopped at `@/` specifiers or skipped globs would pass whatever `site.ts` loaded.
    const strays = catalogStrays([resolve(I18N, 'app.ts')]);
    expect(strays).toContain('src/i18n/app.ts → ./locales/en/game.json');
    expect(strays).toContain('src/i18n/app.ts → glob src/i18n/testLocales/qaa/game.json');
    expect(strays).toContain('src/i18n/app.ts → glob src/i18n/locales/zz/game.json');
  });
});
