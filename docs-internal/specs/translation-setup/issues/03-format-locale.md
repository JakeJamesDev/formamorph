# 03: Format Locale

Status: ready-for-agent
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

- [ ] For English with a region that forms a standard pair, real `Intl` output has that region's date order and number separators, with English month names.
- [ ] For a language and region that form no standard pair, the output has the language's own patterns.
- [ ] A list of three items joins with the UI Language's conjunction, checked in English and in a second real language tag.
- [ ] No date, number or list call in the game app or the account site names a locale by hand or omits one. Give the search you ran and its result.
- [ ] Tests that assert on formatted text pass with a fixed device region set by the test, not by the machine.
- [ ] The changelog fragment tells players that dates and numbers now follow their region.
- [ ] The developer guide names the module as the only way to format a date, a number or a list.
