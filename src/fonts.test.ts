import { existsSync, readdirSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import fontsSource from './fonts.ts?raw';
import { FONT_LIST, INTER_STACK } from '@/contexts/settingsDefaults';

/** The Fontsource package of an entry: its first quoted family, kebab-cased. */
const pkg = (stack: string) => {
  const family = /'([^']+)'/.exec(stack)?.[1] ?? '';
  return family.replace(/ Variable$/, '').toLowerCase().replace(/ /g, '-');
};

describe('Cyrillic font coverage', () => {
  it('flags Cyrillic coverage the way each installed Fontsource package ships it', () => {
    for (const f of FONT_LIST) {
      const name = pkg(f.stack);
      const scope = existsSync(`node_modules/@fontsource-variable/${name}/files`) ? '@fontsource-variable' : '@fontsource';
      const shipsCyrillic = readdirSync(`node_modules/${scope}/${name}/files`).some((file) => file.includes('-cyrillic-'));
      expect(f.cyrillic, f.value).toBe(shipsCyrillic);
    }
  });

  it('ends the stack of every font with no Cyrillic in Inter', () => {
    for (const f of FONT_LIST.filter((entry) => !entry.cyrillic)) {
      expect(f.stack.endsWith(INTER_STACK), f.value).toBe(true);
    }
  });

  it('imports a Cyrillic subset for every font that has Cyrillic', () => {
    for (const f of FONT_LIST.filter((entry) => entry.cyrillic)) {
      const name = pkg(f.stack);
      const variable = f.stack.includes('Variable');
      // A variable face's index.css carries every subset; a static face needs its own cyrillic file.
      const wanted = variable
        ? `@fontsource-variable/${name}/index.css`
        : `@fontsource/${name}/cyrillic-400.css`;
      expect(fontsSource, f.value).toContain(`import '${wanted}'`);
    }
  });

  it('imports Cyrillic for every weight and style a static Cyrillic font loads in Latin', () => {
    const missing: string[] = [];
    for (const f of FONT_LIST.filter((entry) => entry.cyrillic && !entry.stack.includes('Variable'))) {
      const name = pkg(f.stack);
      const faces = [...fontsSource.matchAll(new RegExp(`'@fontsource/${name}/latin-([\\w-]+)\\.css'`, 'g'))].map((m) => m[1]);
      expect(faces.length, f.value).toBeGreaterThan(0);
      for (const face of faces) {
        if (!fontsSource.includes(`'@fontsource/${name}/cyrillic-${face}.css'`)) missing.push(`${name} ${face}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
