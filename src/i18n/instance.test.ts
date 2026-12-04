import { describe, expect, it } from 'vitest';
import { groupNameTakenMessage } from '@/lib/libraryOrganization';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { ENGLISH, i18n } from './instance';

describe('the shared instance', () => {
  it('gives a plain module the text of the current language', async () => {
    expect(groupNameTakenMessage()).toBe('A group already has this name.');
    await i18n.changeLanguage(TEST_LANGUAGE);
    expect(groupNameTakenMessage()).toBe('Á ĝŕöûþ áļŕéáðý ĥáš ţĥíš ñáḿé.');
    await i18n.changeLanguage(ENGLISH);
    expect(groupNameTakenMessage()).toBe('A group already has this name.');
  });

  it('shows the English text for a key the language lacks, never the key', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    const full = i18n.getResourceBundle(TEST_LANGUAGE, 'game') as { library: Record<string, string> };
    // The test language holds every key; this one is taken out to make it lack one.
    const { groupNameTaken: _lacking, ...rest } = full.library;
    i18n.addResourceBundle(TEST_LANGUAGE, 'game', { library: rest }, false, true);
    try {
      expect(groupNameTakenMessage()).toBe('A group already has this name.');
    } finally {
      i18n.addResourceBundle(TEST_LANGUAGE, 'game', full, false, true);
    }
  });
});
