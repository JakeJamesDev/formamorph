import type { ResourceKey } from 'i18next';
import { GENERATED_LANGUAGE, generatedCatalog } from '../../electron/generatedLanguage.cjs';
import type { CatalogLoader } from './instance';

export { GENERATED_LANGUAGE };

/** Reads one English namespace, from memory or its lazy chunk. */
export type EnglishLoader = (namespace: string) => Promise<ResourceKey | undefined> | ResourceKey | undefined;

/** A loader that also builds the generated test language, each namespace from its English catalog. */
export function withGeneratedLanguage(load: CatalogLoader, english: EnglishLoader): CatalogLoader {
  return (language, namespace) => (language === GENERATED_LANGUAGE
    ? Promise.resolve(english(namespace)).then((bundle) => bundle && generatedCatalog(bundle))
    : load(language, namespace));
}
