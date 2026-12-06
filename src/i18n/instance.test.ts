import { describe, expect, it } from 'vitest';
import { groupNameTakenMessage } from '@/lib/libraryOrganization';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { setDeviceRegionForTests } from './formatLocale';
import { ENGLISH, i18n } from './instance';

describe('the shared instance', () => {
  it('gives a plain module the text of the current language', async () => {
    expect(groupNameTakenMessage()).toBe('A group already has this name.');
    await i18n.changeLanguage(TEST_LANGUAGE);
    expect(groupNameTakenMessage()).toBe('Á ĝŕöûþ áļŕéáðý ĥáš ţĥíš ñáḿé.');
    await i18n.changeLanguage(ENGLISH);
    expect(groupNameTakenMessage()).toBe('A group already has this name.');
  });

  it('shows a count in a sentence in the region format, and picks the plural from the raw count', () => {
    const saves = (count: number) => i18n.t(($) => $.game.loadGame.folderSaves, { count });
    expect([saves(1), saves(2), saves(1000)]).toEqual(['1 save', '2 saves', '1,000 saves']);
  });

  it('shows every decimal of a number in a sentence', () => {
    expect(i18n.t(($) => $.game.loadGame.folderSaves, { count: 0.12345 })).toBe('0.12345 saves');
  });

  it('takes the grouping of a device region that differs from the UI Language', () => {
    setDeviceRegionForTests('de-DE');
    expect(i18n.t(($) => $.game.loadGame.folderSaves, { count: 1000 })).toBe('1.000 saves');
    setDeviceRegionForTests('en-IN');
    expect(i18n.t(($) => $.game.loadGame.folderSaves, { count: 100000 })).toBe('1,00,000 saves');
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
