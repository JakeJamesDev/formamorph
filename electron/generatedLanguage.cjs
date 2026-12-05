'use strict';

// Pure on purpose, so the Electron main process and every web bundle can load it without a bundler.

/** The generated test language ("reserved for local use" in ISO 639). Tests and dev builds build it from English. */
const GENERATED_LANGUAGE = 'qps';

const ACCENTED = {
  A: 'Á', B: 'Ɓ', C: 'Ç', D: 'Ð', E: 'Ë', F: 'Ƒ', G: 'Ĝ', H: 'Ĥ', I: 'Í', J: 'Ĵ', K: 'Ķ', L: 'Ļ', M: 'Ḿ',
  N: 'Ñ', O: 'Ö', P: 'Þ', Q: 'Ǫ', R: 'Ŕ', S: 'Š', T: 'Ţ', U: 'Û', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž',
  a: 'á', b: 'ƀ', c: 'ç', d: 'ð', e: 'é', f: 'ƒ', g: 'ĝ', h: 'ĥ', i: 'í', j: 'ĵ', k: 'ķ', l: 'ļ', m: 'ḿ',
  n: 'ñ', o: 'ö', p: 'þ', q: 'ǫ', r: 'ŕ', s: 'š', t: 'ţ', u: 'û', v: 'ṽ', w: 'ŵ', x: 'ẋ', y: 'ý', z: 'ž',
};

// Placeholders, nested keys and named tags stay as written: one capture group, so split puts them at odd indexes.
const KEPT = /(\{\{[^}]*\}\}|\$t\([^)]*\)|<\/?[A-Za-z][\w-]*\s*\/?>)/;

/** One text with every letter accented, its placeholders, nested keys and tags intact. */
function accentText(text) {
  return text.split(KEPT).map((part, index) => (index % 2 ? part : Array.from(part, (char) => ACCENTED[char] ?? char).join(''))).join('');
}

/** The generated language's catalog for one English catalog: the same keys, each text accented. */
function generatedCatalog(english) {
  if (typeof english === 'string') return accentText(english);
  if (english === null || typeof english !== 'object' || Array.isArray(english)) return english;
  return Object.fromEntries(Object.entries(english).map(([key, value]) => [key, generatedCatalog(value)]));
}

module.exports = { GENERATED_LANGUAGE, accentText, generatedCatalog };
