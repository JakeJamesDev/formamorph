// Solves the pinnable quote swatches and rewrites their `--speaker-N` tokens, key list, auto size and hue order.
// Run from anywhere: `node scripts/solveQuotePalette.mjs`. It writes nothing when a rule can't be met.
// A palette that already passes keeps its tones, so a rerun changes nothing.
import { readFileSync, writeFileSync } from 'node:fs';

const CSS_URL = new URL('../src/index.css', import.meta.url);
const TS_URL = new URL('../src/lib/coref/speakerPalette.ts', import.meta.url);

const SWATCH_COUNT = 32;
/** The smallest OKLab ΔE between two swatches, and from a swatch to theme text. */
const FLOOR = 0.045;
/** Extra pair distance a moved tone aims for. */
const MARGIN = 0.01;
/** The farthest an existing swatch's tone moves, so a pinned color keeps its look. */
const MAX_MOVE = 0.04;
const CONTRAST = 4.5;
/** The gray swatch, exempt from the chroma rule. */
const NEUTRAL = 'slate';
/** OKLab lightness range and lowest non-neutral chroma of the 20 swatches released in 3.9, per mode. */
const BAND = {
  light: { lightness: [0.4578, 0.4982], chroma: 0.066 },
  dark: { lightness: [0.7291, 0.8266], chroma: 0.0676 },
};
/** How far a tone may sit outside the released lightness range. */
const WIDEN = 0.02;

const css = readFileSync(CSS_URL, 'utf8');
const source = readFileSync(TS_URL, 'utf8');

// --- theme data ---
const blocks = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
  selectors: selector.trim().split(/\s*,\s*/),
  vars: Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()])),
}));
const varsOf = (selector) => Object.assign({}, ...blocks.filter((b) => b.selectors.includes(selector)).map((b) => b.vars));
const THEMES = [...new Set(blocks.flatMap((b) => b.selectors)
  .map((s) => s.match(/^\.(?:light|dark)\[data-theme="(\w+)"\]$/)?.[1])
  .filter(Boolean))];
const MODES = ['light', 'dark'];
const BASE = { light: ':root', dark: '.dark' };

// --- color math ---
const parse = (token) => token.split(/\s+/).map(parseFloat);
const rgbOf = ([h, s, l]) => {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
};
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (rgb) => {
  const [r, g, b] = rgb.map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const oklab = (rgb) => {
  const [r, g, b] = rgb.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const themeColors = Object.fromEntries(MODES.map((mode) => {
  const vars = THEMES.map((t) => ({ ...varsOf(BASE[mode]), ...varsOf(`.${mode}[data-theme="${t}"]`) }));
  const lab = (name) => vars.map((v) => oklab(rgbOf(parse(v[name]))));
  return [mode, {
    surfaces: vars.flatMap((v) => [v.background, v.card].map((token) => luminance(rgbOf(parse(token))))),
    text: lab('foreground'),
    quote: lab('dialogue'),
  }];
}));

const readable = (token, mode) => {
  const own = luminance(rgbOf(token));
  return themeColors[mode].surfaces.every((surface) => (Math.max(own, surface) + 0.05) / (Math.min(own, surface) + 0.05) >= CONTRAST);
};

/** A tone is one swatch's `[h, s, l]` per mode, always in whole numbers. */
const tone = (light, dark) => ({ token: { light, dark }, lab: { light: oklab(rgbOf(light)), dark: oklab(rgbOf(dark)) } });
const pairDistance = (a, b) => Math.min(...MODES.map((mode) => distance(a.lab[mode], b.lab[mode])));
const themeDistance = (c, kind) => Math.min(...MODES.flatMap((mode) => themeColors[mode][kind].map((t) => distance(c.lab[mode], t))));
const minPair = (palette) => Math.min(...palette.flatMap((a, i) => palette.slice(i + 1).map((b) => pairDistance(a, b))));

const inBand = (c, key) => MODES.every((mode) => {
  const [L, a, b] = c.lab[mode];
  const [low, high] = BAND[mode].lightness;
  return L >= low - WIDEN && L <= high + WIDEN && (key === NEUTRAL || Math.hypot(a, b) >= BAND[mode].chroma);
});
/** The rules one tone meets on its own. */
const allowed = (c, key) =>
  MODES.every((mode) => readable(c.token[mode], mode)) && themeDistance(c, 'text') >= FLOOR && inBand(c, key);

// --- candidates ---
const pool = [];
for (let h = 0; h < 360; h += 2) {
  for (const s of [20, 30, 40, 50, 60, 70, 80, 90]) {
    const lightness = (mode, from, to) => {
      const found = [];
      for (let l = from; l <= to; l++) if (readable([h, s, l], mode)) found.push(l);
      return found;
    };
    const lights = lightness('light', 15, 60);
    const darks = lightness('dark', 40, 92);
    for (const l of lights.filter((_, i) => i % 3 === 0 || i === lights.length - 1)) {
      for (const d of darks.filter((_, i) => i % 3 === 0)) pool.push(tone([h, s, l], [h, s, d]));
    }
  }
}

// --- existing swatches ---
const keys = [...source.match(/QUOTE_SWATCHES = \[([\s\S]*?)\] as const/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
const existing = keys.map((key, i) => tone(...MODES.map((mode) => parse(varsOf(BASE[mode])[`speaker-${i}`]))));
let palette = existing;
const passing = existing.every((c, i) => allowed(c, keys[i])) && minPair(existing) >= FLOOR;
if (!passing) {
  const nearby = existing.map((current, i) => [current, ...pool]
    .filter((c) => MODES.every((mode) => distance(c.lab[mode], current.lab[mode]) <= MAX_MOVE) && allowed(c, keys[i])));
  const stuck = keys.filter((_, i) => nearby[i].length === 0);
  if (stuck.length) fail(`No tone within ${MAX_MOVE} of the current one passes for: ${stuck.join(', ')}`);
  const moved = (c, i) => distance(c.lab.light, existing[i].lab.light) + distance(c.lab.dark, existing[i].lab.dark);
  palette = nearby.map((cs, i) => cs.reduce((best, c) => (moved(c, i) < moved(best, i) ? c : best)));
  // Coordinate ascent: raise each swatch's closest pair, and move as little as that allows.
  const ascend = (indices) => {
    for (let pass = 0, changed = true; changed && pass < 40; pass++) {
      changed = false;
      for (const i of indices) {
        const others = palette.filter((_, j) => j !== i);
        const score = (c) => Math.min(FLOOR + MARGIN, ...others.map((o) => pairDistance(c, o))) - 0.1 * moved(c, i);
        let best = palette[i];
        let bestScore = score(best);
        for (const c of nearby[i]) {
          const next = score(c);
          if (next > bestScore) [best, bestScore] = [c, next];
        }
        if (best !== palette[i]) [palette[i], changed] = [best, true];
      }
    }
  };
  // Only the swatches that break a rule move, unless that leaves a close pair.
  const all = existing.map((_, i) => i);
  ascend(all.filter((i) => !allowed(existing[i], keys[i])
    || existing.some((other, j) => j !== i && pairDistance(existing[i], other) < FLOOR)));
  if (minPair(palette) < FLOOR) ascend(all);
}

// --- new swatches: farthest point from the palette so far ---
// A new slot gets a placeholder key: rename it in the key list, then run again to sort the hue order.
const names = [...keys];
const newTones = pool.filter((c) => allowed(c, ''));
while (palette.length < SWATCH_COUNT) {
  let best = null;
  let bestDistance = FLOOR;
  for (const c of newTones) {
    const d = Math.min(...palette.map((other) => pairDistance(c, other)));
    if (d >= bestDistance) [best, bestDistance] = [c, d];
  }
  if (!best) fail(`Only ${palette.length} of ${SWATCH_COUNT} swatches fit at ΔE ${FLOOR}`);
  palette = [...palette, best];
  names.push(`new${names.length - keys.length + 1}`);
}

// --- auto palette: every swatch clear of every theme's quote color, farthest first ---
const byTone = (i, j) => palette[i].token.light[0] - palette[j].token.light[0] || palette[i].token.light[2] - palette[j].token.light[2]
  || palette[i].token.light[1] - palette[j].token.light[1];
// Sorted by tone, so the pick never depends on the key order a rerun starts from.
const eligible = palette.map((_, i) => i).filter((i) => themeDistance(palette[i], 'quote') >= FLOOR).sort(byTone);
if (eligible.length < 2) fail(`Only ${eligible.length} swatches clear every theme's quote color`);
let auto = eligible.slice(0, 2);
for (const i of eligible) {
  for (const j of eligible) if (byTone(i, j) < 0 && pairDistance(palette[i], palette[j]) > pairDistance(palette[auto[0]], palette[auto[1]])) auto = [i, j];
}
while (auto.length < eligible.length) {
  const apart = (i) => Math.min(...auto.map((a) => pairDistance(palette[i], palette[a])));
  auto.push(eligible.filter((i) => !auto.includes(i)).reduce((best, i) => (apart(i) > apart(best) ? i : best)));
}

// --- check, report, write ---
const report = {
  'pair': minPair(palette),
  'text': Math.min(...palette.map((c) => themeDistance(c, 'text'))),
  'quote color (auto)': Math.min(...auto.map((i) => themeDistance(palette[i], 'quote'))),
  'first 8 auto pair': minPair(auto.slice(0, 8).map((i) => palette[i])),
  'auto pair': minPair(auto.map((i) => palette[i])),
};
for (const [name, value] of Object.entries(report)) console.log(`minimum ${name} ΔE: ${value.toFixed(3)}`);
const broken = names.filter((key, i) => !allowed(palette[i], key));
if (broken.length) fail(`These swatches break a contrast, text or band rule: ${broken.join(', ')}`);
if (Object.values(report).some((value) => value < FLOOR)) fail(`A distance is under ${FLOOR}`);

const order = [...auto, ...palette.map((_, i) => i).filter((i) => !auto.includes(i))];
const hueOrder = [...order]
  .sort((i, j) => byTone(i, j) || names[i].localeCompare(names[j]))
  .map((i) => names[i]);

const rows = (list) => Array.from({ length: Math.ceil(list.length / 8) }, (_, row) =>
  `  ${list.slice(row * 8, row * 8 + 8).map((key) => `'${key}',`).join(' ')}`).join('\n');
const writeList = (text, name, list) =>
  text.replace(new RegExp(`(export const ${name}[^=]*= \\[)[\\s\\S]*?(\\n\\])`), (_, open, close) => `${open}\n${rows(list)}${close}`);
const eol = source.includes('\r\n') ? '\r\n' : '\n';
let nextSource = writeList(source.replaceAll('\r\n', '\n'), 'QUOTE_SWATCHES', order.map((i) => names[i]));
nextSource = writeList(nextSource, 'QUOTE_SWATCH_HUE_ORDER', hueOrder)
  .replace(/(export const SPEAKER_PALETTE_SIZE = )\d+/, `$1${auto.length}`);

let block = 0;
const cssEol = css.includes('\r\n') ? '\r\n' : '\n';
// The two runs of speaker tokens: the light block's, then the dark block's.
const nextCss = css.replace(/(?:[ \t]*--speaker-\d+:[^;\n]*;\r?\n)+/g, () => {
  const mode = MODES[block++];
  return order.map((i, slot) => {
    const [h, s, l] = palette[i].token[mode];
    return `  --speaker-${slot}: ${h} ${s}% ${l}%;${cssEol}`;
  }).join('');
});
if (block !== MODES.length) fail(`Expected ${MODES.length} speaker token blocks in index.css, found ${block}`);

writeFileSync(CSS_URL, nextCss);
writeFileSync(TS_URL, nextSource.replaceAll('\n', eol));
console.log(`auto: ${auto.map((i) => names[i]).join(', ')}`);
for (const [i, key] of names.entries()) {
  if (i < keys.length && palette[i] === existing[i]) continue;
  console.log(`${i < keys.length ? 'moved' : 'new'} ${key}: ${MODES.map((mode) => palette[i].token[mode].join(' ')).join(' / ')}`);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
