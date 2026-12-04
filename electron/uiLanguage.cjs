'use strict';

// Pure on purpose, so the Electron main process and every web bundle can load it without a bundler.

const ENGLISH = 'en';

// Scripts written right to left, for engines without Intl.Locale text info.
const RTL_LANGUAGES = ['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ks', 'ps', 'sd', 'syr', 'ug', 'ur', 'yi'];

/** A tag in BCP 47 form: underscores to hyphens, trimmed. Empty for anything that is not a string. */
function normalizeTag(tag) {
  return typeof tag === 'string' ? tag.trim().replace(/_/g, '-') : '';
}

/** The shipped language one tag matches: the exact tag, then its language without the region. */
function matchShipped(tag, shipped) {
  const wanted = normalizeTag(tag).toLowerCase();
  if (!wanted) return undefined;
  const exact = shipped.find((s) => s.toLowerCase() === wanted);
  if (exact) return exact;
  const base = wanted.split('-')[0];
  return shipped.find((s) => s.toLowerCase() === base);
}

/** The UI Language: the saved choice, then the platform value, then each device entry in order, then English. */
function pickUiLanguage({ saved, platform, device, shipped }) {
  const candidates = [saved, platform, ...(device ?? [])];
  for (const tag of candidates) {
    const match = matchShipped(tag, shipped);
    if (match) return match;
  }
  return ENGLISH;
}

/** Which way a language's script runs. */
function textDirection(tag) {
  const normalized = normalizeTag(tag);
  try {
    const locale = new Intl.Locale(normalized);
    // getTextInfo() is the standard name; some engines shipped it as a `textInfo` getter.
    const info = typeof locale.getTextInfo === 'function' ? locale.getTextInfo() : locale.textInfo;
    if (info && (info.direction === 'rtl' || info.direction === 'ltr')) return info.direction;
  } catch {
    // An invalid tag falls through to the list.
  }
  return RTL_LANGUAGES.includes(normalized.toLowerCase().split('-')[0]) ? 'rtl' : 'ltr';
}

module.exports = { pickUiLanguage, textDirection };
