# 03: Format Locale

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Clear scope that tests can check on real `Intl` output. It is long pattern work across about 40 call sites, so it stays medium.

## What to build

Dates, numbers and lists follow one rule (Q14): words from the UI Language, patterns from the device region where that pair is a standard locale.

- One module gives the format locale. It builds the tag from the UI Language and the device region and lets the platform resolve it.
- The device region comes from the device's first language tag. On desktop it comes from the shell's regional-format locale, `window.formamorphDesktop.regionLocale`, which ticket 05 landed: a tag string, empty when unknown. An empty value falls back to the first language tag.
- Every date, number and list call in the game app and the account site uses the module. That covers the calls fixed to US English and the calls that pass no locale.
- Sorting calls stay as they are.
- This changes what some players see today: an English UI on a device with another region gets that region's date and number patterns.

## Acceptance criteria

- [x] For English with a region that forms a standard pair, real `Intl` output has that region's date order and number separators, with English month names. `formatLocale.test.ts`: English UI + `de-DE` region gives `en-DE`, `4 Dec 2026`, `04/12/2026`, `1.234,5`; a US control gives `Dec 4, 2026`, `1,234.5`. Mutating the pairing out turns it red.
- [x] For a language and region that form no standard pair, the output has the language's own patterns. `formatLocale.test.ts`: French UI + `ja-JP` region resolves to `fr` (`4 déc. 2026`, `1 234,5`), not Japanese order.
- [x] A list of three items joins with the UI Language's conjunction, checked in English and in a second real language tag. `formatLocale.test.ts`: `red, green, and blue` in `en`; `rot, grün und blau` after `i18n.changeLanguage('de')`.
- [x] No date, number or list call in the game app or the account site names a locale by hand or omits one. Give the search you ran and its result. `grep -rnE "toLocale(Date|Time)?String\(|\.toLocaleString\(|Intl\.(DateTimeFormat|NumberFormat|ListFormat|RelativeTimeFormat)" src site --include=*.ts --include=*.tsx`, excluding tests: hits only `src/i18n/formatLocale.ts`. Sanctioned fixed-locale exception (spec-session ruling): the equip refusal in `src/lib/inventory/settle.ts` passes `FIXED_FORMAT_LOCALE`; its sink is the model and the game log. Request-body and parity suites (turnPipeline, aiRequest, helpSession parity, statCode parity, inventory) pass unchanged with the test region set to `de-DE`: 57 files, 1713 tests.
- [x] Tests that assert on formatted text pass with a fixed device region set by the test, not by the machine. `src/test/i18nSetup.ts` pins `en-US` and resets it after each test; tests that need another region call `setDeviceRegionForTests`. Gates green.
- [x] The changelog fragment tells players that dates and numbers now follow their region. `docs-internal/changelog.d/translation-setup-03.md`, 👤 Added.
- [x] The developer guide names the module as the only way to format a date, a number or a list. `src/i18n/README.md`, section "Format a date, a number or a list".

## Landed

**Not verified**

- None. Every criterion is ticked above.

**For you**

- An English UI on a device set to another region now shows that region's dates and numbers: check a server date (Community profile "Member since") and a token count (AI Context instrument) on such a device.
- The Test Bench worker formats in the locale the page sends (`pinFormatLocale`); a Bench finding with a list re-reads as new once if the device region changes.
- Left as they are, by ruling or as out of scope: `Intl.DisplayNames('en-US')` on the staff Mail tab (words, not a pattern); `money()` in `src/lib/usageReport.ts` (`$` + `toFixed`); `budgetReadout` in `src/lib/reasoningEffort.ts` (raw token count, no format call); `electron/contextOverflow.cjs` (`toLocaleString('en-US')` in the shell, outside `src/` and `site/`); `ruleText`'s hand-written `", or "` join (English text, moves with the catalog work); sorting calls.
