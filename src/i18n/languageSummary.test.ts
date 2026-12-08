import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import summaries from 'virtual:language-summary';
import { ENGLISH_FOLDER, languageSummary } from '../../scripts/catalog/catalogTools.mjs';
import { shippedLanguageSummaries } from '../../scripts/catalog/languageSummaryPlugin.mjs';
import { GENERATED_LANGUAGE } from './generatedLanguage';
import { languageEnglishName, languageOwnName, languageSummaryOf } from './languageSummary';

describe('the build-time language summary', () => {
  it('equals the catalog tooling summary for each shipped catalog and the test catalogs', () => {
    const shipped = readdirSync('src/i18n/locales', { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== 'en').map((entry) => entry.name);
    expect(summaries).toEqual({
      ...Object.fromEntries(shipped.map((language) => [language, languageSummary(ENGLISH_FOLDER, `src/i18n/locales/${language}`)])),
      qaa: languageSummary(ENGLISH_FOLDER, 'src/i18n/testLocales/qaa'),
    });
  });

  it('gives Russian a summary with a draft flag and a reviewed share', () => {
    expect(summaries.ru).toEqual({ draft: expect.any(Boolean), reviewedShare: expect.any(Number) });
  });

  it('gives Spanish a summary with a draft flag and a reviewed share', () => {
    expect(summaries.es).toEqual({ draft: expect.any(Boolean), reviewedShare: expect.any(Number) });
  });

  it('gives German a summary with a draft flag and a reviewed share', () => {
    expect(summaries.de).toEqual({ draft: expect.any(Boolean), reviewedShare: expect.any(Number) });
  });

  it('leaves the test languages out of a production build, and keeps the shipped ones', () => {
    const production = shippedLanguageSummaries(process.cwd(), { withTestLanguages: false });
    expect(production).not.toHaveProperty('qaa');
    expect(production).toHaveProperty('ru');
    expect(production).toHaveProperty('es');
    expect(production).toHaveProperty('de');
  });

  it('gives English no summary and the generated language a draft with no reviewed share', () => {
    expect(languageSummaryOf('en')).toBeNull();
    expect(languageSummaryOf(GENERATED_LANGUAGE)).toEqual({ draft: true, reviewedShare: 0 });
    expect(languageSummaryOf('qaa')).toEqual(summaries.qaa);
  });
});

describe('languageOwnName', () => {
  it('names a language in itself, first letter uppercased', () => {
    expect(languageOwnName('ru')).toBe('Русский');
    expect(languageOwnName('es')).toBe('Español');
    expect(languageOwnName('de')).toBe('Deutsch');
    expect(languageOwnName('en')).toBe('English');
  });

  it('falls back to the tag for a language with no name', () => {
    expect(languageOwnName('qaa')).toBe('qaa');
  });

  it('names a language in English without its region, as the AI Language suggestions do', () => {
    expect(languageEnglishName('ru')).toBe('Russian');
    expect(languageEnglishName('pt-BR')).toBe('Portuguese');
    expect(languageEnglishName('zh-Hans-CN')).toBe('Chinese');
    expect(languageEnglishName('qaa')).toBeNull();
  });
});
