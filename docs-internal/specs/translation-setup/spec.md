# Spec: Translation Setup

Status: done
Status note: Closed 2026-12-04. Tickets 01 to 11, last landing c3d3a3f80. Review: one crash in the overwrite picker fixed in fd434f108, two guide lines fixed in 51c045350, five spec lines corrected; 5 gaps deferred to the backlog. Gates green on 2026-12-04.
Spec session: translation-setup — spec

## Problem Statement

Formamorph shows English only, and nothing in the code can show another language.

- No translation library exists in the app, the account site, the landing page, the Electron shell or the server.
- About 470 of 840 app components hold English text inline. About 1,650 test files assert on English text.
- The server sends about 345 English error sentences. Fewer than 40 distinct codes exist, in two styles. The client shows the server's sentence as it arrives, from three different response fields.
- Dates, numbers and lists use a mix: some calls are fixed to US English, and some follow the device.
- The landing page is hand-written HTML. Its text is spread across the page, two script files and a React header.

A first translated language cannot start until each surface has a place for translated text and a rule for which language to show.

## Solution

This effort builds the mechanism on every surface and translates nothing.

1. **A UI Language on each device.** The app picks it from a saved choice, then the platform, then the device's language list, then English. The setting stays hidden while English is the only language.
2. **An English catalog.** Text is looked up by key. English is one catalog like any later language. One proof string per surface goes through it.
3. **One format rule.** Dates, numbers and lists take their words from the UI Language and their patterns from the device region where the pair is standard.
4. **Server errors that a client can translate.** An error carries a stable code, its dynamic values and an English message. The client catalog holds the sentence.
5. **A generated landing page.** One template and a catalog give one page per language, each at its own URL. The English page equals the page of today.
6. **A check for hardcoded strings,** off at first, turned on per area when that area's text moves.

Existing English text does not move, except on the landing page and in the proof cases.

## Rulings

- **Q1. The library is i18next** with its React binding and its command-line tool. Code uses keys; English lives in a JSON catalog.
- **Q2. Later, translations are AI drafts corrected by community submissions.** English goes through the same path as every other language, with no exemption.
- **Q3. Four surfaces are in this effort:** the game app, the account site, the landing page and the Electron shell.
- **Q4. Setup only.** Existing English strings do not move to the catalog. The exceptions are the landing page (Q22), the site header that the landing page shows, and the proof cases.
- **Q5. The submission system is a separate effort.** This effort keeps the catalog shape ready for it.
- **Q6. Catalogs ship in the build.** A correction reaches players in the next release.
- **Q7. UI Language and AI Language stay separate.** Neither sets the other.
- **Q8. The UI Language setting is hidden** while English is the only language.
- **Q9. The landing page gets one URL per language. The account pages keep one URL** and follow the UI Language.
- **Q10. Steam's game language gets a slot in the pick order only.** No Steamworks binding is added.
- **Q11. The server is in scope.**
- **Q12. The hardcoded-string check turns on per moved area,** as an error. It is off elsewhere.
- **Q13. The page direction follows the language. Layouts are not mirrored.** No right-to-left language turns on before a mirroring effort.
- **Q14. Formats use the UI Language plus the device region.** When that pair is a standard locale, the region's patterns apply. Otherwise the language's own patterns apply. No custom formatter.
- **Q15. These stay English-only:** the bundled guide and help topics, the changelog and What's New, the bundled worlds, and the AI prompts.
- **Q16. A server error carries a stable code, its dynamic values and an English message.** The client catalog holds the translated sentence. A client that does not know the code shows the English message.
- **Q17. The server stores a language tag on each account, set by the client.** Mail and notices use the stored value, then the request language, then English.
- **Q18. The server gets the mechanism and one proof case.** The existing error strings convert in later efforts.
- **Q19. Staff-written text stays as written:** event titles, event bodies and admin messages.
- **Q20. The device controls its UI Language.** The client reports it to the account. The account value serves mail and notices only.
- **Q21. The account language field ships with the first translated language.** This spec defines it and does not build it. Its privacy policy paragraph is written now, in conditional wording, so that it goes out with the next policy publish and needs no second re-accept.
- **Q25. Staff can read the language of an account.** Other people never see it.
- **Q22. The landing page generator is built in this effort.** It covers the page and the script text. Screenshots stay English.
- **Q23. The site root stays English for everyone.** No redirect by browser language.
- **Q24. The Privacy Policy and Terms stay English-only.**

## User Stories

1. As a player, I want the app to start in my device's language when a translation exists, so that I do not search for a setting first.
2. As a player, I want a language I chose to win over the detected one, so that my choice holds on every start.
3. As a player, I want English when my language has no translation, so that I never see a missing text or a key.
4. As a player with a regional language tag, I want the plain language to match when my exact region has no translation, so that I still get my language.
5. As a player, I want the next language in my device's list tried before English, so that my second language is used when my first has no translation.
6. As a player, I want no language control in Settings while English is the only language, so that Settings holds no dead control.
7. As a player, I want my narration language to stay as I set it when the UI Language changes, so that the two settings do not surprise me.
8. As a player, I want dates and numbers in the patterns of my region, so that a date is not ambiguous to me.
9. As a player, I want month names and list words in the language of the screen, so that one screen never mixes two languages.
10. As a player on desktop, I want the app's native dialogs in the same language as the app, so that the app reads as one product.
11. As a player on desktop, I want a dialog that opens before the window exists to follow my saved choice, so that the launcher prompt does not differ from the app.
12. As a player on Android, I want the app to follow my system language, so that it behaves like my other apps.
13. As a player on an old app version, I want server errors to keep their English sentence, so that an update on the server does not blank my error messages.
14. As a player, I want a server error in my language when my app knows its code, so that I understand what went wrong.
15. As a player, I want a server error my app does not know to show in English, so that I always get a readable message.
16. As a player, I want a validation error on a form field translated like any other error, so that sign-up does not fall back to English.
17. As a visitor, I want the landing page at the same address as today in English, so that links and bookmarks keep working.
18. As a visitor, I want each language of the landing page at its own address, so that I can share a page in my language.
19. As a visitor on a translated landing page, I want the header in that page's language, so that the page does not mix languages.
20. As a visitor, I want no automatic redirect by browser language, so that a link always opens what it names.
21. As a search engine, I want each language version linked to the others, so that I index each one for the right readers.
22. As an account site user, I want the account pages to follow the language my device uses in the app, so that the site and the app agree.
23. As a developer, I want a wrong translation key to fail typecheck, so that a missing text never reaches a player.
24. As a developer, I want one helper for dates, numbers and lists, so that I never pick a locale by hand.
25. As a developer, I want a check that names hardcoded strings in an area that has moved, so that new English does not leak back in.
26. As a developer, I want that check silent in areas that have not moved, so that my gate output stays readable.
27. As a developer, I want text in plain modules, toasts and workers to reach the catalog without a React hook, so that every kind of string has a path.
28. As a test author, I want existing English assertions to pass unchanged, so that the setup does not cost a test rewrite.
29. As a ticket session, I want a catalog edit to select only the tests it can affect, so that one string change does not run the whole suite.
30. As a developer on the account site, I want the login page to load only its own strings, so that the game catalog stays out of the site bundle.
31. As a server developer, I want one helper to send a coded error, so that the code, the values and the English message always travel together.
32. As a server developer, I want one code style, so that I do not choose between two.
33. As a later translator, I want each dynamic value passed as a named value, so that I can move it within the sentence.
34. As a later translator, I want plural forms handled by the catalog, so that my language's plural rules work.
35. As the submission system's builder, I want English stored like every other language, so that an English correction uses the same path.
36. As the user, I want the English landing page proven equal to the hand-written one, so that the conversion changes nothing a visitor sees.
37. As the user, I want every deferred part named in the spec, so that the first-language effort starts from a known list.

## Implementation Decisions

### Catalogs

- **English is a catalog and loads at startup,** in the main bundle. Typed keys, the fallback and tests need it present before first paint. Other languages load on demand, one chunk per language and namespace.
- **Namespaces follow the bundle boundaries:** shared components, game, account site, landing page, Electron shell, and server error codes. The account site loads the shared, site and error namespaces only. The existing site bundle boundary test guards this.
- **Format is i18next JSON v4.** Interpolation uses named values. Plurals use the built-in suffixes, which follow the platform's plural rules.
- **The catalog holds text only.** Translator notes, source hashes and review state belong to the submission system's own store (Q5).
- **Keys are typed through the selector API,** so that typecheck stays fast when the catalog grows to thousands of keys. The first ticket confirms this on the project's TypeScript version before other tickets build on it.
- **The selector mode is strict.** Every key starts with its namespace. Ticket 01 measured the three modes on 15,000 keys; the optimized mode breaks plural lookup.
- **A worker has no started instance.** The page passes the text in.
- **Text outside React** (plain modules, toasts) uses the shared i18n instance directly. A module-level constant that holds text becomes a function, so that the text follows a language change.

### UI Language

- **One pure function picks the language.** Inputs: the saved choice, a platform value, the device's language list, and the list of shipped languages. Order: saved choice, platform value, device list, English.
- **Matching** tries the exact tag, then the language without its region, then the next entry in the device list.
- **The platform value is a slot.** The app leaves it empty in this effort. Steam's game language fills it later (Q10). The header on a landing or privacy page passes that page's root language through it, so the page's language outranks the device list.
- **No detector plugin.** The pick is our own function, because the platform slot and the Electron shell need the same rule.
- **The pick has one source file,** with no dependencies, that the app, the site, the landing generator and the Electron main process all load. There is never a second copy.
- **A saved choice that is not shipped stays stored.** The pick ignores it until a release ships that language.
- **In dev builds the test-only language is loadable,** and a dev-only route sets the saved choice and shows a readout of the pick. A production build has neither.
- **The saved choice is a per-device setting** in local storage, as one plain key outside the settings context and outside every export. On formamorph.ai the landing page, the account site and the web app share one origin, so they share the choice.
- **The setting has no control yet** (Q8). A dev-only route can set it for tests and checks.
- **The page carries the language and its direction** as attributes on the root element (Q13). A generated landing page writes the direction only when it is right-to-left.
- **A language change applies without a restart.**

### Electron shell

- The main process picks its language with the same function. Its device list comes from the operating system's preferred languages.
- The main process keeps its own copy of the saved choice, sent by the app when the choice changes. A dialog that opens before any window exists reads that copy.
- The shell has its own small namespace. The proof case is the unsaved-changes prompt on window close.
- The shell catalog ships through the packaging file list and is read by the same path in development and in the packaged app. A test guards that list entry.
- The main process runs its own i18next instance with the shell namespace only.
- The saved copy is one small file in the app's user data folder. The app sends the choice at start and on each change. The main process accepts only a well-formed language tag or a clear, and a corrupt file reads as no saved copy.
- The main process gives the app the operating system's regional-format locale through the desktop bridge. The format module reads it.
- Menu items that Chromium labels itself follow the operating system. They stay as they are.

### Formats

- **One module gives the format locale** from the UI Language and the device region (Q14). It builds the combined tag and lets the platform resolve it.
- **Every date, number and list call that a person reads uses that module,** in the game app and the account site. The calls fixed to US English and the calls with no locale both move to it. Staff-only screens are included. The desktop shell's main process cannot load the module and keeps its own calls.
- **A date that cannot be read shows as the platform's "Invalid Date" text.** The module never throws on it.
- **Output that leaves the screen keeps its fixed form:** text a model reads, and anything written to a save, a world file or the server. The UI Language never changes a request body. Each such call is a listed exception.
- **This changes what some players see.** A player with an English UI on a device with another region gets that region's date and number patterns. The changelog names it.
- **The device region** is the desktop shell's regional-format locale when it gives one, else the region of the first device language tag.
- **The Test Bench worker formats in the locale the page sends** with each pass, because a worker cannot read the UI Language or the shell's region.
- **The shared test setup fixes the device region** to US English. A test that needs another region sets it.
- Sorting calls keep their current behavior in this effort. So do the language names on the staff Mail tab, which are words and not a pattern.

### Server errors

- **The response keeps its current shape and gains two fields.** The English sentence stays in the `error` field, which released clients read. A `code` and a `params` object travel beside it.
- **Codes are `UPPER_SNAKE`.** The lowercase hosted-AI codes stay, because released clients read them.
- **One server helper sends a coded error.** New errors use it. It refuses a missing code and a code that is not `UPPER_SNAKE`, and it always sends `params`, empty when the sentence has no value.
- **`params` is flat:** strings and numbers only. The one number that drives plural wording is named `count`. Every other value gets a descriptive name. A value comes from the same constant as the sentence, never a second literal.
- **The proof cases** are the change-password length error (`NEW_PASSWORD_TOO_SHORT`) and the register password rule (`PASSWORD_TOO_SHORT`). Both send `count`.
- **Validation errors carry a code and values per item,** beside the existing message. The response envelope stays as it is, with no code at the top level.
- **The client translates at its existing response-error module.** A known code gives the catalog sentence with the values filled in. An unknown code, or no code, gives the server's English sentence as today.
- **The client never parses the English sentence.**
- **A server-error key is the server's code, verbatim.** It is the one exception to camelCase keys. The client holds one table with an entry per known code: its key and the values it needs. No error key is looked up by a runtime string.
- **The English catalog sentence equals the server's sentence,** so an English player sees no change. A missing or wrongly typed value shows the server's sentence.
- The older `message` response field keeps working. New code does not use it.

### Landing page

- **A generator builds the landing page** from one template and the landing namespace. It runs in the deploy step and in the site's dev preview.
- **All page text moves:** the body, the inline page script, the fallback header, and the text in the head and in attributes (title, description, social-card tags, alt text, labels).
- **A sentence with inline markup is one key with named tags.** The template maps a tag name to its element and holds every attribute.
- **Product and proper names stay in the template:** Formamorph, GitHub, Patreon, the platform names, the copyright line.
- **The catalog holds plain characters,** with no HTML entities and no hard wraps. The English output may therefore differ from the hand-written page in entity spelling and in whitespace inside text, and in nothing a visitor can see.
- **The deploy regenerates the page every time.** A failed generation fails the deploy; an old output is never used.
- **The text in the tour and hero scripts comes from the catalog** too.
- **The hero's world content stays English:** stat names, stat changes, the item name and the descriptor words. They belong to a bundled world and match the screenshots (Q15, Q22). The action, the narration and the choices move.
- **The hero colors dialogue by straight double quotes.** A language with other quote marks needs a change there; that belongs to the first-language effort.
- **Landing tests build the test language in memory** from the English catalog. No test-language file exists for the landing namespace.
- **English stays at the root** (Q23). Another language gets a path prefix.
- **On a landing page the header follows the page's language,** not the device's pick.
- **The header's text has one source,** in the site namespace. The React header and the template's fallback header both read it. Every string the header can show on a landing page moves, the signed-in state included.
- **The header follows the root language of the page it is on.** The privacy page is English, so its header stays English.
- **Links between language versions** are written only when more than one language exists. They are links in the page head. Reversed 2026-12-09 by the developer: the shared header also shows a language menu, hidden while only English ships; a pick on a landing page opens that language's page and saves the choice, on another static page only saves it, and on an account page applies it. Every version carries the same full set, each language plus a default that points to the English root.
- **On a prefixed page, the brand link and the sign-in return address point to that page's root.** The return-address guard refuses what it refuses today.
- **A language gets a landing page when its landing and site catalogs both exist.** A key that language lacks falls back to English.
- **The page title is one key with the product name as a value,** so a language can place the name. A title without the name fails the generation.
- **The header keeps its static fallback until the page's catalog is ready,** so it never shows English first on another language's page.
- **The conversion ticket proves the English output equal to the hand-written page,** then removes the hand-written page. The template is the source from then on.
- Screenshots and the legal pages stay English (Q22, Q24).

### Hardcoded-string check

- The library's own linter runs as a step inside the project's lint, full and changed-file, called from a project script. It is not an ESLint rule and not a new gate command.
- **It sees text in JSX and JSX attributes only.** It does not see text in plain modules: toasts, module constants and plain scripts. Ticket 11 confirmed this on the tool's current version. A test pins the limit.
- It names hardcoded strings only. The tool's other checks are off.
- A config lists the areas that have moved. The check is an error inside them and does not run outside them (Q12).
- The proof cases are too small to be an area, and the landing page's scripts are plain files the check cannot read. The list starts empty, and a fixture proves the check.

### Defined now, built with the first language

- **Account language (Q17, Q20, Q21).** One language tag per account. The client reports its UI Language at sign-in and when the choice changes. The last report wins. The server uses it for mail and inbox notices. When no value is stored, the request's language is used for that one request and is not stored. Staff can read the value (Q25). The privacy policy already states all of this. It needs a glossary name that differs from the existing anonymous device-language value.
- **The language control** in Settings and on the website.
- **Android's per-app language entry** in system settings.

### Shapes and contracts

- **No world or save export shape changes.**
- **The API change is additive:** two optional fields on error responses.
- **No app version change** in this effort.

## Testing Decisions

A good test here states what a player or a client receives, never how the library is wired.

| Seam | What the test states | Prior art |
|---|---|---|
| Language pick | Given a saved choice, a platform value and a device list, the result is this language. Covers region fallback, the second list entry and the English default. | Pure-function tests such as the trait gate tests |
| Format locale | Given a UI Language and a region, real `Intl` output has the region's patterns for a standard pair and the language's patterns otherwise. | The date-time field tests |
| Proof string | The string renders in English through the normal test render, and in a test-only second language after a switch. | View tests through the shared render helper |
| Client error translation | A body with a known code gives the catalog sentence with values. An unknown code gives the English sentence. A validation item is translated per item. | The response-error module's tests |
| Server error | The proof route answers with the code, the values and the English sentence. | The server's HTTP tests |
| Landing generator | With English only, one page and no links between versions. A test language gives a prefixed page with links between versions. Equality with the hand-written page was a one-time comparison in ticket 08, because that page is gone. | The site bundle boundary test |
| Electron dialog | The dialog text follows the picked language, and the saved copy wins over the operating system. | The Electron shell's unit tests |

- **A test-only second language proves each switch.** It never ships.
- **Existing English assertions stay unchanged.** The shared test setup starts i18n with the real English catalog.
- **A catalog edit selects tests per changed key.** The selector compares the edited catalog with the base, finds the sources that name each changed key, and runs the tests those sources reach. A test that asserts a moved string's English text is therefore selected.
- **The search covers every root that can name a key:** the game app, the account site, the Electron shell and the landing generator. The roots are one list.
- **A changed key with no source found selects nothing extra.** Keys are never built at runtime, because the selector cannot see them. The developer guide says so.
- **A change that cannot be compared per key** (a renamed or deleted catalog file, a new namespace) selects every test the namespace's sources reach, and the output says why.
- **The outside-React proof case is a second real string** in a plain module, with its module-level constant turned into a function.
- **Each guard is proven to bite.** For example: a removed key fails typecheck, and a hardcoded string in a listed area fails the check.
- **Test time is measured** before and after the setup change, on the same batch.

## Out of Scope

- Any translated text, and any second shipped language.
- Moving existing app, site, shell or server strings to the catalog, beyond the landing page, the site header and the proof cases.
- The community submission system, its review rules and its storage.
- A Steamworks binding.
- Layout mirroring for right-to-left languages.
- The account language field, translated mail and translated inbox notices.
- Server-side catalogs.
- Translation of the guide, help topics, changelog, What's New, bundled worlds, AI prompts, legal pages, staff-written text and screenshots.
- The launcher program.

## Further Notes

**Proof cases, as built.** The game app: two Library group-name messages, one in a component and one in a plain module. The account site: the Not Found page title. The desktop shell: the unsaved-changes prompt. The server and client: the two password-length errors.

**Open checks.** Each is still unverified.

- Whether Android's per-app language changes what the web view reports. Ticket 02 gives the steps for a real device.
- Whether either Steamworks binding supports the Electron version in use. This matters only when Q10's slot is filled.
- Whether the launcher program shows any text to players.
- The search-engine guidance behind Q9 and Q23 was stated from memory.

**Closed check.** The lint command does not flag strings in plain modules (ticket 11).

**Costs to carry into later efforts.**

- The pick drops a script subtag when it matches, so a Traditional Chinese device tag falls back to plain Chinese. Rule on it before a Chinese catalog ships.
- An English correction changes text that tests assert on, so it breaks those tests until they follow (Q2, Q6).
- About 800 layout classes use fixed left and right. They do not flip with the page direction (Q13).
- The server holds error codes in two styles. Only new codes follow the one style (Q16).

**Order.** The catalog and typed keys come first. The language pick, the formats, the server convention and the landing generator can then run in parallel. The Electron shell depends on the language pick.
