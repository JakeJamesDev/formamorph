'use strict';

// Pure on purpose, so the Electron main process, the engine host and every web bundle share one format rule.

const ENGLISH = 'en';

/** The locale for text a model, a save, a world file or the server reads: it never follows the player's device. */
const FIXED_FORMAT_LOCALE = 'en-US';

/** `Intl` rounds a plain number to 3 decimals; a stored value shows every one. */
const EVERY_DECIMAL = { maximumFractionDigits: 20 };

/** The region subtag of a language tag, or undefined when it names none or does not parse. */
function regionOf(tag) {
  if (!tag) return undefined;
  try {
    return new Intl.Locale(tag).region;
  } catch {
    return undefined;
  }
}

const resolved = new Map();

/**
 * The format locale for a language and a region: the pair where the platform knows it as a locale, else the
 * language alone, else English.
 */
function formatLocaleOf(language, region) {
  const key = `${language}|${region ?? ''}`;
  let locale = resolved.get(key);
  if (locale === undefined) {
    const candidates = [language, ENGLISH];
    try {
      if (region) candidates.unshift(new Intl.Locale(language, { region }).toString());
      locale = new Intl.DateTimeFormat(candidates).resolvedOptions().locale;
    } catch {
      locale = ENGLISH;
    }
    resolved.set(key, locale);
  }
  return locale;
}

module.exports = { FIXED_FORMAT_LOCALE, EVERY_DECIMAL, regionOf, formatLocaleOf };
