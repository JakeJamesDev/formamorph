# 10: Landing Pages Per Language

Status: ready-for-human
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

- [x] The fallback header and the loaded header read their text from one source, shown by a test that changes one key and sees both change. `site/headerLanguage.test.tsx` "comes from one key for the fallback header and the loaded header"; a hardcoded `Community` in `SiteHeader` turns it red.
- [x] The page title comes from one catalog key with the product name as a value, and the English title is unchanged. `landing.meta.title` holds `{{name}}`, the template passes `name=Formamorph`; `landing/generate.test.ts` "takes the whole title …" checks the English title, both social titles, and a title that places the name elsewhere.

- [x] With English only, the generated output is the same as after ticket 09. Rendered the base template and catalog (3d6fce77a) with the base generator and compared with the new English page: byte-equal, rechecked after the review fold-in. The test "is the only page while English is the only language …" pins one page and no `hreflang`.
- [x] With the test-only language added in a test, the output holds a prefixed page in that language. `landing/generate.test.ts` "writes English at the root and the other language under its tag" and "writes every page to the output folder".
- [x] In that test, each page links to both versions and names the English page as the default. "links each page to every version …": both pages carry `en`, `qaa` and `x-default` → `/`; alternates on the English page only turns it red.
- [x] The header on the prefixed page shows the page's language while the saved choice names another language, shown by a test. `site/headerLanguage.test.tsx` runs the real header entry on a `qaa` page with `en` saved, and the reverse; it also checks the header never shows English before the page language. Reading the saved choice in `siteHeader.ts` turns both red; rendering before the language is ready turns the first red.
- [x] The header on an account page follows the saved choice, as after ticket 04. "the header on an account page follows the saved choice" in `site/headerLanguage.test.tsx`; `site/sharedUiLanguage.test.tsx` still green.
- [x] No redirect rule or function reads the browser's language. Name what you read to confirm it. Read `hosting/_redirects` (no language rule, no splat over `/<tag>/`); no `functions/`, `hosting/functions/` or `_worker.js` exists; no `Accept-Language` or `navigator.language` in `hosting/`, `landing/` or `.github/actions/deploy-site/`.
- [x] The developer guide says how a new language gets its landing page. `src/i18n/README.md`, "A page per language".

## Landed

**Strings moved to `site.header.*`** (the accepted exception, header only): `mainNavigation` (Main navigation), `community` (Community), `feedback` (Feedback), `signIn` (Sign In), `accountMenu` (Account menu), `account` (Account: the account menu's labels and the avatar's name fallback), `profile` (Profile), `accountSettings` (Account Settings), `appearance` (Appearance), `colorTheme` (Color theme), `light` (Light), `dark` (Dark), `system` (System), `signOut` (Sign Out). `landing.header` is gone. Text is unchanged; the three sentence-case aria labels were moved word for word.

**Decisions inside the rulings.** `safeNextPath` is unchanged; the shipped-prefix rule lives in `site/landingRoot.ts`. A key a language lacks falls back to English per key. A translated title that drops `{{name}}` fails the generation, like any other bad marker. The header entry keeps the static fallback until the page's catalog is ready.

**Not verified**
- The header and a prefixed page in a real browser: no real second language exists, and the dev preview serves only languages with catalog files, so `/landing/qaa/` is not served. Covered in jsdom through the real header entry.

**For you**
- Nothing a player can judge yet: English visitors see the same page. Check a real language's page at `/landing/<tag>/` in `npm run dev:site` when the first one ships.
