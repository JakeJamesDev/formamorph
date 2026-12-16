import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLAYER_QUOTE_COLOR, QUOTE_SWATCHES, QUOTE_SWATCH_HUE_ORDER, SPEAKER_PALETTE_SIZE, slotColor, speakerColors, swatchColor } from './speakerPalette';

type Vars = Record<string, string>;
type Block = { selectors: string[]; vars: Vars; body: string };

const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const blocks: Block[] = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
  selectors: selector.trim().split(/\s*,\s*/),
  vars: Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()])),
  body,
}));

const varsOf = (selector: string): Vars =>
  Object.assign({}, ...blocks.filter((block) => block.selectors.includes(selector)).map((block) => block.vars));

const THEMES = [...new Set(blocks.flatMap((block) => block.selectors)
  .map((selector) => selector.match(/^\.(?:light|dark)\[data-theme="(\w+)"\]$/)?.[1])
  .filter((theme): theme is string => Boolean(theme)))];

/** Each theme's resolved variables in a mode: the mode's base block, then the theme's overrides. */
const themes = (mode: 'light' | 'dark') => {
  const base = varsOf(mode === 'light' ? ':root' : '.dark');
  return THEMES.map((theme) => ({ name: `${mode}/${theme}`, vars: { ...base, ...varsOf(`.${mode}[data-theme="${theme}"]`) } }));
};

type Rgb = [number, number, number];

function toRgb(hsl: string): Rgb {
  const [h, s, l] = hsl.split(/\s+/).map(parseFloat);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** A color's place in OKLab, where equal distances look about equally different. */
function toOklab(rgb: Rgb): Rgb {
  const [r, g, b] = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const difference = (a: string, b: string) => {
  const [x, y] = [toOklab(toRgb(a)), toOklab(toRgb(b))];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

/** The smallest difference two speakers can be told apart by. */
const APART = 0.045;

/** Each pair of named tokens closer than {@link APART}. */
const closePairs = (tokens: Vars) => Object.entries(tokens).flatMap(([name, token], i, all) =>
  all.slice(i + 1)
    .filter(([, other]) => difference(token, other) < APART)
    .map(([otherName]) => `${name}/${otherName}`));

/** Each named token closer than {@link APART} to any theme's `variable`. */
const closeToThemes = (tokens: Vars, list: { name: string; vars: Vars }[], variable: string) => list.flatMap(({ name, vars }) =>
  Object.entries(tokens)
    .filter(([, token]) => difference(token, vars[variable]) < APART)
    .map(([swatch]) => `${name}/${swatch}`));

/** A mode's swatch tokens by key, for the first `count` swatches. */
const swatches = (mode: 'light' | 'dark', count: number = QUOTE_SWATCHES.length): Vars => {
  const palette = varsOf(mode === 'light' ? ':root' : '.dark');
  return Object.fromEntries(QUOTE_SWATCHES.slice(0, count).map((key, i) => [key, palette[`speaker-${i}`]]));
};

/** Narration sits on the turn card; the page background shows around it. */
const SURFACES = ['background', 'card'];
const TEXT_CONTRAST = 4.5;
/** Every token, the auto palette and the pin-only rest. */
const SLOTS = QUOTE_SWATCHES.map((_, i) => i);

describe('the speaker palette', () => {
  it.each(['light', 'dark'] as const)('reads as text on every %s theme surface', (mode) => {
    const palette = varsOf(mode === 'light' ? ':root' : '.dark');
    const failures: string[] = [];
    for (const { name, vars } of themes(mode)) {
      for (const slot of SLOTS) {
        for (const surface of SURFACES) {
          const ratio = contrast(toRgb(palette[`speaker-${slot}`]), toRgb(vars[surface]));
          if (ratio < TEXT_CONTRAST) failures.push(`${name}/${surface}/speaker-${slot}: ${ratio.toFixed(2)}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it.each(['light', 'dark'] as const)('leaves the quote color readable and apart from the text color in every %s theme', (mode) => {
    const failures: string[] = [];
    for (const { name, vars } of themes(mode)) {
      const [quote, text] = [toRgb(vars.dialogue), toRgb(vars.foreground)];
      for (const surface of SURFACES) {
        const ratio = contrast(quote, toRgb(vars[surface]));
        if (ratio < TEXT_CONTRAST) failures.push(`${name}/${surface}: ${ratio.toFixed(2)}`);
      }
      // The two sides of a divided slider take these colors.
      const apart = Math.hypot(...quote.map((channel, i) => channel - text[i]));
      if (apart < 0.25) failures.push(`${name}: ${apart.toFixed(2)} from the text color`);
    }
    expect(failures).toEqual([]);
  });

  it('defines one token per swatch in each mode, and no more', () => {
    for (const selector of [':root', '.dark']) {
      const tokens = Object.keys(varsOf(selector)).filter((name) => /^speaker-\d+$/.test(name)).sort();
      expect(tokens).toEqual(SLOTS.map((slot) => `speaker-${slot}`).sort());
    }
  });

  it('holds 32 swatches', () => {
    expect(QUOTE_SWATCHES).toHaveLength(32);
    expect(new Set(QUOTE_SWATCHES).size).toBe(32);
  });

  it.each(['light', 'dark'] as const)('keeps every two swatches apart in %s mode', (mode) => {
    expect(closePairs(swatches(mode))).toEqual([]);
  });

  it.each(['light', 'dark'] as const)('keeps every swatch apart from every %s theme text color', (mode) => {
    expect(closeToThemes(swatches(mode), themes(mode), 'foreground')).toEqual([]);
  });

  it.each(['light', 'dark'] as const)('keeps every auto swatch apart from every %s theme quote color', (mode) => {
    expect(closeToThemes(swatches(mode, SPEAKER_PALETTE_SIZE), themes(mode), 'dialogue')).toEqual([]);
  });

  it('puts every swatch that clears the theme quote colors in the auto palette', () => {
    const nearQuote = (['light', 'dark'] as const)
      .flatMap((mode) => closeToThemes(swatches(mode), themes(mode), 'dialogue'))
      .map((failure) => failure.split('/')[2]);
    expect(QUOTE_SWATCHES.slice(SPEAKER_PALETTE_SIZE).filter((key) => !nearQuote.includes(key))).toEqual([]);
  });

  it('lists every swatch once in hue order', () => {
    expect([...QUOTE_SWATCH_HUE_ORDER].sort()).toEqual([...QUOTE_SWATCHES].sort());
    const light = swatches('light');
    const hues = QUOTE_SWATCH_HUE_ORDER.map((key) => parseFloat(light[key]));
    expect(hues).toEqual([...hues].sort((a, b) => a - b));
  });

  it("puts a speaker's color ahead of the player's own quote color, then the palette's", () => {
    const rule = blocks.find((block) => block.selectors.includes(':root[data-quote-color] .dialogue-quote'));
    expect(rule?.body).toMatch(/color:\s*var\(--quote-speaker,\s*var\(--dialogue-custom,\s*hsl\(var\(--dialogue\)\)\)\)/);
  });

  it('paints speaker colors only while Quote Color is on', () => {
    const readers = blocks.filter((block) => block.body.includes('var(--quote-speaker'));
    expect(readers.length).toBeGreaterThan(0);
    expect(readers.flatMap((block) => block.selectors).every((selector) => selector.includes('[data-quote-color]'))).toBe(true);
  });
});

describe('speaker colors', () => {
  const cast = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `entity-${i}` }));

  it('gives the first 21 cast members 21 different colors', () => {
    expect(new Set(speakerColors(cast(21)).values()).size).toBe(21);
  });

  it('keeps an entity on its color when a runtime character joins after the world cast', () => {
    const before = speakerColors(cast(3));
    const after = speakerColors([...cast(3), { id: 'runtime-1' }]);
    expect(cast(3).map(({ id }) => after.get(id))).toEqual(cast(3).map(({ id }) => before.get(id)));
    expect(after.get('runtime-1')).toBe(slotColor(3));
  });

  it("gives the persona no slot, so the cast after them keeps the first colors, and the player's Quote Color on Auto", () => {
    const colors = speakerColors([{ id: 'player' }, ...cast(2)], { id: 'player' });
    expect(colors.get('player')).toBe(PLAYER_QUOTE_COLOR);
    expect(colors.get('entity-0')).toBe(slotColor(0));
    expect(speakerColors(cast(1), { id: 'player', quoteColor: 'slate' }).get('player')).toBe(swatchColor('slate'));
  });

  it('still resolves the 20 keys released worlds store', () => {
    const released = ['amber', 'green', 'violet', 'rose', 'ocean', 'gold', 'lime', 'indigo', 'red', 'coral',
      'brown', 'olive', 'emerald', 'teal', 'sky', 'blue', 'plum', 'magenta', 'pink', 'slate'];
    expect(released.filter((key) => !swatchColor(key))).toEqual([]);
  });

  it('gives a pinned entity its swatch and keeps the auto slots of the rest', () => {
    const colors = speakerColors([{ id: 'a' }, { id: 'b', quoteColor: 'slate' }, { id: 'c' }]);
    expect(colors.get('b')).toBe(`hsl(var(--speaker-${QUOTE_SWATCHES.indexOf('slate')}))`);
    expect(colors.get('c')).toBe(slotColor(2));
  });

  it('falls back to the auto slot for an unknown swatch key', () => {
    expect(speakerColors([{ id: 'a', quoteColor: 'chartreuse' }]).get('a')).toBe(slotColor(0));
    expect(swatchColor(undefined)).toBeUndefined();
  });

  it('wraps the 22nd cast member to the first color', () => {
    expect(speakerColors(cast(22)).get('entity-21')).toBe(slotColor(0));
    expect(slotColor(0)).toBe('hsl(var(--speaker-0))');
  });
});

describe('the palette checks themselves', () => {
  it('fails a color too faint for the surface', () => {
    expect(contrast(toRgb('45 85% 60%'), toRgb('0 0% 100%'))).toBeLessThan(TEXT_CONTRAST);
  });

  it('fails two swatches too close to tell apart', () => {
    expect(closePairs({ red: '0 70% 41%', brick: '0 70% 42%', blue: '228 70% 50%' })).toEqual(['red/brick']);
  });

  it('fails a swatch too close to a theme color', () => {
    const theme = [{ name: 'light/test', vars: { dialogue: '212 72% 40%' } }];
    expect(closeToThemes({ sky: '212 72% 41%', red: '0 70% 41%' }, theme, 'dialogue')).toEqual(['light/test/sky']);
  });

  it('reads every theme in both modes', () => {
    expect(THEMES.length).toBeGreaterThanOrEqual(8);
    expect(themes('dark')[0].vars.card).toBeTruthy();
  });
});
