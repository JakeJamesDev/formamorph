import i18next, { type BackendModule, type ResourceKey, type ResourceLanguage } from 'i18next';
import { initReactI18next } from 'react-i18next';

/** The catalog namespaces. Each surface loads the ones inside its bundle. */
export const NAMESPACES = ['shared', 'game', 'site', 'landing', 'shell', 'errors'] as const;

export type Namespace = (typeof NAMESPACES)[number];

/** The language every catalog falls back to. */
export const ENGLISH = 'en';

/** Loads one namespace of one non-English language, when that pair exists. */
export type CatalogLoader = (language: string, namespace: string) => Promise<ResourceKey | undefined> | undefined;

/** One lazy catalog import, as `import.meta.glob` gives it. */
export type CatalogImport = () => Promise<ResourceKey>;

/** Catalog imports keyed by `language/namespace`, from `import.meta.glob` records keyed by file path. */
export function catalogsByKey(...globs: Record<string, CatalogImport>[]): Map<string, CatalogImport> {
  return new Map(globs.flatMap((glob) => Object.entries(glob)).map(([path, load]) => [path.split('/').slice(-2).join('/').replace(/\.json$/, ''), load]));
}

/** The languages these catalogs cover, English first. */
export function shippedLanguages(catalogs: Map<string, CatalogImport>): readonly string[] {
  return [...new Set([ENGLISH, ...[...catalogs.keys()].map((key) => key.split('/')[0])])];
}

/** The one i18next instance, for react-i18next and plain modules. It imports no catalog file. */
export const i18n = i18next.createInstance();

const onDemand = (load: CatalogLoader): BackendModule => ({
  type: 'backend',
  init: () => {},
  read: (language, namespace, done) => {
    // A missing pair reads as empty, so lookups fall back to English instead of retrying.
    Promise.resolve(load(language, namespace)).then((bundle) => done(null, bundle ?? {}), (error: unknown) => done(error instanceof Error ? error : new Error(String(error)), false));
  },
});

/** Starts the instance with English in memory; text is readable as soon as this returns. */
export function startI18n({ english, namespaces, load }: { english: ResourceLanguage; namespaces: readonly Namespace[]; load: CatalogLoader }): void {
  if (i18n.isInitialized) return;
  void i18n.use(onDemand(load)).use(initReactI18next).init({
    lng: ENGLISH,
    fallbackLng: ENGLISH,
    ns: namespaces,
    defaultNS: false,
    resources: { [ENGLISH]: english },
    partialBundledLanguages: true,
    initAsync: false,
    enableSelector: 'strict',
    // React escapes rendered text; plain-module callers get the same unescaped string.
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });
}
