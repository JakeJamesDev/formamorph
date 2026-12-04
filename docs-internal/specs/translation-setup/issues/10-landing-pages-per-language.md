# 10: Landing Pages Per Language

Status: ready-for-agent
Blocked by: 04, 09
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Clear scope on ticket 08's generator, checked by tests on generated output. The header's language rule crosses the site bundle, so it is not a low ticket.

## What to build

Each shipped language gets its own landing page at its own address (Q9, Q23).

- The generator writes one page per shipped language. English is at the root. Another language is under a path prefix named by its tag.
- When more than one language exists, each page links to every version, and names the English page as the default.
- With English only, the output holds no such links and no prefixed page.
- On a landing page the header follows the page's language, not the device's pick.
- The root never redirects by browser language.
- The account pages keep one address.

**From ticket 08's landing.**

- The template's static fallback header and the React site header hold the same English in two places: the landing namespace and the header's own source. This ticket makes them one source, so the fallback and the loaded header never differ in a language.
- The page title and the social titles keep the product name and its separator in the template, ahead of the catalog's title. Move the whole title into the catalog with the name as a named value, so a language can place it.

**From ticket 09's landing.** Build the test-only language with `markedCatalog` from the landing tests' helper, and run a generated page's scripts with `runLandingScripts` from the same file. No test-language file exists for the landing namespace.

## Acceptance criteria

- [ ] The fallback header and the loaded header read their text from one source, shown by a test that changes one key and sees both change.
- [ ] The page title comes from one catalog key with the product name as a value, and the English title is unchanged.

- [ ] With English only, the generated output is the same as after ticket 09.
- [ ] With the test-only language added in a test, the output holds a prefixed page in that language.
- [ ] In that test, each page links to both versions and names the English page as the default.
- [ ] The header on the prefixed page shows the page's language while the saved choice names another language, shown by a test.
- [ ] The header on an account page follows the saved choice, as after ticket 04.
- [ ] No redirect rule or function reads the browser's language. Name what you read to confirm it.
- [ ] The developer guide says how a new language gets its landing page.
