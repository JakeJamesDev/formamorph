import { describe, expect, it } from 'vitest';
import summaries from 'virtual:language-summary';
import { ENGLISH_FOLDER, languageSummary } from '../../scripts/catalog/catalogTools.mjs';
import { shippedLanguageSummaries } from '../../scripts/catalog/languageSummaryPlugin.mjs';
import { GENERATED_LANGUAGE } from './generatedLanguage';
import { languageEnglishName, languageOwnName, languageSummaryOf } from './languageSummary';

describe('the build-time language summary', () => {
  it('equals the catalog tooling summary for the test catalogs', () => {
    expect(summaries).toEqual({ qaa: languageSummary(ENGLISH_FOLDER, 'src/i18n/testLocales/qaa') });
  });

  it('leaves the test languages out of a production build', () => {
    expect(shippedLanguageSummaries(process.cwd(), { withTestLanguages: false })).not.toHaveProperty('qaa');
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
