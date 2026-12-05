// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { accentText, generatedCatalog } from './generatedLanguage.cjs';

describe('the generated test language', () => {
  it('accents every letter and keeps placeholders, nested keys and named tags as written', () => {
    expect(accentText('Load {{count}} saves')).toBe('Ļöáð {{count}} šáṽéš');
    expect(accentText('See $t(shared.close) <guide>how to install it</guide>')).toBe('Šéé $t(shared.close) <guide>ĥöŵ ţö íñšţáļļ íţ</guide>');
    expect(accentText('A line<br/>break')).toBe('Á ļíñé<br/>ƀŕéáķ');
  });

  it('keeps every key of a catalog and accents each text', () => {
    expect(generatedCatalog({ a: { b: 'Back', n_one: '{{count}} save' } })).toEqual({ a: { b: 'Ɓáçķ', n_one: '{{count}} šáṽé' } });
  });
});
