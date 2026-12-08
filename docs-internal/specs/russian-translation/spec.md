# Spec: Russian Translation

Status: done
Status note: Closed 2026-12-08. Tickets 01 to 14, last landing 114550092d; 05, 07, 10 and 13 landed in FormamorphServer. Closed with gaps: the close review opened tickets 12 to 14, which landed; two test fixes in 7b3b93eb9; 12 gaps deferred to the backlog. Closed red: src/lib/statCodeExecutor.preludeCost.test.ts and src/lib/formaquestion/worldIndex.test.ts (timing under load, not this effort; both pass alone).
Spec session: russian-translation — spec

## Problem Statement

Formamorph shows English only. Russian is the most common non-English language in the usage data, so many Russian speakers already play in English.

- A Russian speaker who reads English poorly meets an English first screen and may leave before playing. The usage data counts the players who stayed, not the ones who left.
- The catalog, the draft step and player corrections all exist (Translation Setup, Catalog Move, Translation Corrections). No real language uses them yet.
- Earlier rulings left four parts to the first real language: the visible UI Language setting (Translation Setup Q8), the draft mark and reviewed share in the language picker (Translation Corrections Q10), the account language field (Translation Setup Q21, Translation Corrections Q25), and translated mail and notices.
- Some fonts the app offers have no Cyrillic, or load only the Latin subset. Russian text in those fonts falls back to a font the player did not pick.
- Russian text is often 15–30% longer than English. Controls sized for English can clip or wrap.

## Solution

Russian opens as the first translated language. It ships as AI drafts in the next release, and players correct it through Translation Corrections.

1. **Terms first.** Claude drafts the Russian term list with an English back-translation and a reason for each term. The developer approves it before the full draft runs.
2. **Draft.** The release draft step drafts every Russian string: the app, the account site, the Electron shell, the landing page and the server error sentences.
3. **Pick.** The UI Language setting becomes visible. The picker marks a draft language and shows its reviewed share.
4. **Notice.** A player whose UI starts in a language with a reviewed share under 50% sees a card on the main menu once. It says the translation is new, links to corrections and the language setting, and offers to set AI Language to that language.
5. **Fonts.** Roboto and Andika load their Cyrillic subsets. Fonts with no Cyrillic are marked in the font picker, and their Cyrillic text falls back to Inter.
6. **Layout.** A reusable Playwright check opens every dev-router screen in a given language and reports text that overflows its box. The Russian pass fixes what it finds.
7. **Account and mail.** The client reports its UI Language to the account. The server writes mail and inbox notices in the account's language, with English as the fallback.
8. **Landing.** The generator builds a Russian landing page at its own URL.

The names in this spec (new-translation notice, term list, reviewed share) are working names. User-facing copy comes from the Writing Guide, not from this spec.

## Rulings

Settled in the grill on 2026-12-07. A settled ruling reopens on new evidence, never on a new opinion.

- **Q1. Russian gets its own landing page** at its own URL, built by the existing generator.
- **Q2. A one-time new-translation notice** tells the player the translation is new. It links to corrections and the language setting.
- **Q3. Fonts load Cyrillic where the font has it.** Roboto and Andika gain their Cyrillic subsets. The font picker marks fonts with no Cyrillic: Lato, Poppins, Lexend, OpenDyslexic and Atkinson Hyperlegible.
- **Q4. The developer approves the Russian term list** before the full draft runs. Claude gives each term an English back-translation and a one-line reason.
- **Q5. A full layout pass** covers every dev-router screen in Russian before release.
- **Q6. Russian ships as drafts in the next release.** No human review is required first.
- **Q7. The notice is generic.** Any language with a reviewed share under the threshold gets it, with no Russian-only code.
- **Q8. Cyrillic text in a font with no Cyrillic falls back to Inter.**
- **Q9. The notice offers to set AI Language to the UI Language.** Nothing changes AI Language on its own.
- **Q10. The notice shows once per device per language,** the first time the UI starts in a language whose reviewed share is under 50%.
- **Q11. The notice is a dismissible card on the main menu.** It is a new visual pattern: the developer approves a mock before it is built.
- **Q12. This effort builds the account language field and translates the server's mail and inbox notices.**
- **Q13. The server's mail and notice catalog lives in the server repo.** The client's catalog tooling reads it as a second catalog root from the sibling folder. The server deploys without a client build.

Inherited and unchanged:

- The device language picks the UI Language automatically (Translation Setup Q1, story 62).
- Help topics, bundled worlds, the changelog, What's New and the AI prompts stay English (Translation Setup Q15).
- Legal text stays English (Translation Setup Q24).
- Only staff opens a language and appoints its reviewers (Translation Corrections Q3, Q4).

## User Stories

1. As a Russian-speaking player, I want the app to start in Russian on a Russian device, so that I can play without searching for a setting.
2. As a Russian-speaking player, I want every screen in Russian, so that the app does not switch languages between screens.
3. As a Russian-speaking player, I want the World Editor in Russian, so that I can author a world in my language.
4. As a Russian-speaking player, I want Settings in Russian, so that I can find what I need to change.
5. As a Russian-speaking player, I want error messages in Russian, so that I understand what went wrong.
6. As a Russian-speaking player, I want the server's error sentences in Russian, so that a refused request explains itself.
7. As a Russian-speaking player, I want plural words to follow Russian grammar (one, few, many), so that counts read naturally.
8. As a Russian-speaking player, I want dates and numbers in my language and region's format, so that they read naturally.
9. As a Russian-speaking player, I want to change the UI Language in Settings, so that I can return to English or pick another language.
10. As a player, I want the UI Language setting hidden no longer once a second language ships, so that I can find it.
11. As a player, I want a draft language marked as a draft in the picker, so that I know nobody checked all of it.
12. As a player, I want to see each language's reviewed share in the picker, so that I can judge its state.
13. As a player on a new translation, I want a short notice that the translation is new, so that I expect some wrong text.
14. As a player on a new translation, I want the notice to link to corrections, so that I can fix text I see is wrong.
15. As a player on a new translation, I want the notice to link to the language setting, so that I can switch to English if I prefer.
16. As a player on a new translation, I want the notice to offer to set AI Language to my UI Language, so that the narration matches the screens in one click.
17. As a player, I want AI Language to change only when I choose it, so that narration on my model does not change without warning.
18. As a player, I want to dismiss the notice, so that it stops taking space on the main menu.
19. As a player, I want the notice once per language on my device, so that it does not repeat on every start.
20. As a player who switches to a second new language, I want that language's notice once too, so that I learn its state.
21. As a player on a well-reviewed language, I want no notice, so that the main menu stays clean.
22. As a player, I want the notice card never to move the main menu's choices when it appears or closes, so that my next click lands where I aim.
23. As a player who picked Roboto or Andika, I want Russian text in that font, so that my choice holds.
24. As a player looking at the font picker, I want fonts with no Cyrillic marked, so that I know why Russian text looks different in them.
25. As a player who picked a font with no Cyrillic, I want Russian text in a clean fallback font, so that the text stays readable and consistent.
26. As a player using an accessibility font, I want to know it has no Cyrillic, so that I can pick one that does.
27. As a Russian-speaking player, I want buttons, tabs and labels that fit their text, so that nothing is clipped.
28. As a Russian-speaking player, I want controls that keep their places when I step through choices, so that longer text never shifts my next click.
29. As a Russian-speaking visitor, I want a Russian landing page at its own address, so that I can read about Formamorph and share the link.
30. As a visitor, I want the English landing page unchanged at its address, so that existing links keep working.
31. As a Russian-speaking visitor, I want the landing page header in Russian, so that the page does not mix languages.
32. As a Russian-speaking account holder, I want the account site in Russian, so that sign-in and account pages read in my language.
33. As a Russian-speaking desktop player, I want the Electron shell's dialogs in Russian, so that the desktop app is consistent.
34. As an account holder, I want my account to know my UI Language, so that mail reaches me in my language.
35. As an account holder with two devices, I want the last device I used to set my account language, so that the rule is simple.
36. As a Russian-speaking account holder, I want account mail in Russian, so that I understand verification and security messages.
37. As a Russian-speaking account holder, I want inbox notices in Russian, so that I understand moderation and event notices.
38. As an account holder with no stored language, I want mail in the language my request asked for, so that the first mail is readable.
39. As an account holder in a language whose mail is not translated, I want mail in English, so that I never get a blank or broken message.
40. As staff, I want to read the language of an account, so that I can answer support in the right language.
41. As staff, I want to open Russian for corrections, so that reviewers and players can fix drafts.
42. As staff, I want to appoint a Russian reviewer, so that corrections get decisions.
43. As a Russian-speaking player, I want to send a correction for wrong Russian text, so that the next release fixes it.
44. As the developer, I want the Russian term list drafted with back-translations and reasons, so that I can approve terms I cannot read.
45. As the developer, I want the term list approved before the full draft, so that every string uses the same terms.
46. As the developer, I want the full draft to run through the existing draft step, so that no new tooling is needed for the text itself.
47. As the developer, I want the draft step to refuse a string that drops a placeholder or lacks a Russian plural form, so that broken strings never ship.
48. As the developer, I want the reviewed share computed at build time from the repo's status files, so that the app needs no request to show it.
49. As the developer, I want the overflow check reusable for any language, so that the next language gets the layout pass for free.
50. As the developer, I want the overflow check to report a screen, an element and its overflow, so that I can fix each case.
51. As the developer, I want Russian to ship only once its drafts are written, so that players never get a Russian UI that is mostly English fallback.
52. As the developer, I want the notice text in the catalog, so that each language's notice is in that language.
53. As the developer, I want the server's mail and notice text in a catalog per language, so that corrections and drafts reach it the same way.
54. As a corrections reviewer, I want server mail text open to corrections, so that wrong mail text gets fixed like other text.

## Implementation Decisions

### Opening Russian and the draft

- **Order matters.** A language ships as soon as its catalog folder exists, because the shipped list comes from the catalogs present. The Russian folder lands together with its full draft, never empty, so no build shows a mostly-English Russian UI.
- **Term list first (Q4).** Claude drafts the Russian term list from the English term list and the game's glossary words that the catalog uses. Each entry carries an English back-translation and a one-line reason. The developer approves it in chat. Then the full draft runs through the existing `missing` and `draft` steps of the catalog tooling.
- **The draft covers every namespace:** `shared`, `game`, `errors`, `play`, `editor`, `settings`, `help`, `site`, `landing`, `shell`. `help` holds UI text of the help window, not help topics, which stay English.
- **Ticket 09 rulings (2026-12-07):** this ticket fills the English term list with the words the English UI shows for game features (the catalog's words, not glossary names that never reach players), then drafts the Russian list from it. Register: lowercase "вы" in sentences, the infinitive on buttons and menu items. Product and third-party names stay Latin (Formamorph, Formaquestion, Morphie, Steam, Patreon, GitHub, VRM, CUDA, llama-server, model names); feature names are translated as terms. Tickets that add English keys after Russian opens do not draft Russian: the release draft step does, and ticket 11 runs it first.
- **Plurals:** each plural key gets the Russian forms (`one`, `few`, `many`, `other`). The draft step already refuses a string that lacks a form the language needs.
- **Corrections server:** the release snapshot upload carries Russian, so the server accepts Russian corrections. Staff appoints a reviewer through the existing reviewer route. No server code changes for this.

### The UI Language picker

- **The setting becomes visible** when the shipped list holds more than English (Translation Setup Q8 already ties visibility to this).
- **A build-time language summary** gives the app, per language, whether it holds a draft string and its reviewed share. The build computes it with the catalog tooling's existing summary function and ships it as a small generated module. The app makes no request for it.
- **The picker shows** each language by its own name, the draft mark when the language holds a draft, and the reviewed share. English shows neither.
- **Changing the language** goes through the existing saved-choice path, which also tells the Electron shell.
- **Ticket 01 rulings (2026-12-07):** the row is the first row of Settings > Display > Appearance, above Theme (AI Language sits under Narration, which is the wrong heading for it). A first option follows the device language by clearing the saved choice, and is selected when nothing is saved. The summary is a Vite virtual module computed at build, never a committed file. It covers the shipped catalog folders; dev builds add `qaa`, and `qps` shows as a draft at 0%. Names come from `Intl.DisplayNames` in their own language, first letter uppercased in that language, with the tag as fallback. The list shows the draft mark and the reviewed share; the trigger shows the name only. Badge and share wording come from the Writing Guide. Visibility counts shipped languages, so dev builds always show the row.

### The new-translation notice (Q2, Q7, Q9, Q10, Q11)

- **One generic rule** decides whether it shows. Inputs: the current UI Language, that language's reviewed share from the build-time summary, and the per-device record of languages whose notice was dismissed. It shows when the language is not English, the share is under 50%, and the language is not in the record.
- **The record** is one per-device local storage key outside the settings context and outside every export, like the saved UI Language. Dismissing adds the language. Storage that refuses the write keeps the card closed until the page closes.
- **The card sits on the main menu.** It never moves the main menu's choices: it takes a fixed slot or appears outside the row of choices. The developer approves a mock of the pattern before the build (Q11).
- **Actions:** a link to corrections, a link to the language setting, a button that sets AI Language to the UI Language's English name (the value the AI Language suggestions already use), and a dismiss control. The AI Language button shows only when AI Language does not already name that language.
- **Its text lives in the catalog** (`game`), so it is drafted and corrected like other text.
- **Ticket 02 rulings (2026-12-07):** the card reuses the CUDA offer's fixed bottom-right slot, outside the menu's layout, held like it during the intro, the first-run step, while a modal is open, and while a tutorial note is due or on screen (read from the tour's state, never from a timer offset); when both are due, the translation card shows first. The rule reads the live UI Language, so a switch to a second qualifying language shows its card on return to the menu. The corrections and language-setting actions open the Corrections dialog and Settings > Display; neither dismisses the card, only the dismiss control writes the record. AI Language's English name comes from `Intl.DisplayNames` in English; "already names" is a trimmed, case-insensitive match with the English or the own name; a tag with no English name hides the button. The record key is `FORMAMORPH_translationNoticeDismissed`, a JSON array of tags. A dev-router fixture forces the card for a tag; the mock is a standalone page in `.scratch/` and still goes to the developer for approval.

### Fonts (Q3, Q8)

- **Roboto and Andika import their Cyrillic subsets** next to the Latin ones, for the same weights and styles.
- **Each font entry carries whether it covers Cyrillic.** The font picker marks entries that do not.
- **The stack of every font with no Cyrillic ends in Inter** before its generic family, so the browser draws Cyrillic glyphs in Inter. The subsets load by unicode range, so English players download nothing new.

### Layout check (Q5)

- **A Playwright check** takes a language tag, opens every dev-router screen with that UI Language, and reports each element whose text overflows its box (horizontal overflow, or text clipped by an ellipsis or a fixed height). It reports the screen, a selector and the overflow in pixels.
- **It lives with the e2e suite,** outside the gates. It reads the dev-router's route list, so new screens join it without edits.
- **Ticket 04 rulings (2026-12-07):** the check covers player-facing surfaces (the surface list minus its exclusions) with every tab of their modals; staff screens are left out because staff-only text stays English. It runs at desktop and mobile viewports. An overflow outside the allow list fails the run. An allow-list entry names a screen (or any) and a CSS selector, with a required reason. Scroll containers are not reported, and the run refuses when the app does not switch to the requested language. A screen the check cannot open fails the run unless a second allow list names it with a reason. The check first tries to reach a hidden screen: it turns on the feature that hides a prompt screen, and it uses a dev-router fixture where one exists (a live contest, AI setup). Only screens it still cannot reach go on that list, and the Russian layout pass checks those by hand.
- **Ticket 11 rulings (2026-12-07):** app-authored text always fits in full; the allow list holds only clamps on player or world content. Fixes go in the component first. Where a control cannot grow, a shorter Russian wording is allowed as a last resort, written through the draft tooling so it stays a draft, and listed with its back-translation in the landing notes. The English bar is a run clean outside the allow list. The read-only notice keeps its one-line design and counts as a control that cannot grow, so it is not allow-listed (a tooltip does not reach touch screens). Developer ruling after frames (2026-12-08): in every language the bar shows a short nameless label ("Read-only", a new key, wording checked against the Writing Guide), and the tooltip keeps the full sentence with the name. Russian drafts the new key through the draft step and shortens the button to «Копировать» (an infinitive), so both fit at 300 px. Developer approval after before-and-after frames (2026-12-08): a select whose options are app text sizes its trigger to its widest option, and one whose options are player content truncates; Mode select is at least 7.5rem and as wide as its longer mode name. Ticket 11 updates the Design System doc with this. The Corrections review rows show catalog data, so their truncation is allow-listed. Unreached screens get their routes fixed; only screens still unreachable go on the unreachable list, checked by hand.
- **The Russian pass** runs it, fixes each real overflow in the component, and records accepted exceptions (an ellipsis that is the design) in the check's allow list with a reason.

### Account language and translated mail (Q12)

- **Ticket 05 rulings (2026-12-07):** `PUT /api/users/me/language` with `{ language }`, signed-in only, last report wins; a malformed tag is a 400 `ACCOUNT_LANGUAGE_INVALID`. Well-formed means the Daily Send's Device Language shape (no script subtags yet); the server does not check against shipped languages. 05 stores only through this route; the request-language fallback belongs to ticket 07. Staff read it on the staff user list; the owner reads it on its own account payloads; no public payload carries it. Glossary name: **Account Language**. It is erased with the account; a merge keeps the surviving account's value. The privacy policy paragraph is rewritten in present tense in the authored body, not published; the developer decides when to publish it.
- **Account language field** as Translation Setup defined it: one language tag per account, reported by the client at sign-in and when the UI Language changes; the last report wins. With no stored value, the request's language serves that one request and is not stored. Staff can read it. It needs a glossary name that differs from the anonymous device-language value of the Daily Send.
- **Ticket 06 rulings (2026-12-07):** the client reports the applied UI Language (the pick result, English included) through one shared account-service call that the app and the site both use. It reports at sign-in, at register, on a language change while signed in, and when a stored session is restored at start if the account's stored language (from its own account payload) differs from the applied one. Nothing is sent while signed out. A failed report waits for the next trigger.
- **The server gains a text catalog** in its own repo (Q13) for its mail and inbox notices, one file per language, in the same JSON shape and plural rules as the client catalog. The server's existing error sentences stay where Translation Setup put them (the client's `errors` namespace).
- **Mail and notices pick their text** from the recipient's account language, then the request language, then English. A key missing in the language falls back to English.
- **The server catalog joins the catalog tooling** (draft, status, export) and the corrections snapshot as its own namespace, so drafts and corrections reach it the same way as client text.
- **Ticket 07 rulings (2026-12-07):** the texts that move are the verify and reset mail, the report-resolution notice, and the event end, cancel and podium notices; admin-only alerts and the admin's own event start text stay as they are. A notice row stores its key and values and renders per reader (the reader's account language, then the reader's request language, then English); older rows stay literal, and an admin edit turns a row literal. The request language is the first `Accept-Language` tag in the Device Language shape, matched exact, then by base language. The catalog is `locales/<lang>/server.json`, namespace `server`, documented in the server's `docs-internal/`. Browsers send their own language, not the app's UI Language, so ticket 08 also makes the app and the account site send the applied UI Language as `Accept-Language` on every request to the Formamorph API (developer ruling, 2026-12-07). Then signed-out mail (a verify mail at register, a reset) follows the UI Language.
- **Ticket 08 rulings (2026-12-07):** the in-app language summary stays client-only, because builds run without the server repo; every catalog CLI command reads the server root and fails naming the folder when it is absent. The server's status file sits beside `server.json` in its repo. `upload` also refuses uncommitted server `locales/` changes; the snapshot release stays the client version. Server drafts use the client's term list. `Accept-Language` is the applied UI Language tag alone, set by the request wrapper that already marks Formamorph API calls, and unset before the UI Language is known.
- **Which texts move:** the account mail (verification, password and security mail) and the inbox notices the server writes (moderation, reports, events, hosted-AI alerts). Staff-only text stays English.
- **The privacy policy** already describes the account language in conditional wording. The ticket that ships the field checks whether that wording needs to become present tense, and if so the change goes out with the next policy publish.

### Landing page (Q1)

- The generator builds the Russian page from the `landing` namespace at its own URL. The English page stays at its address. No redirect by browser language (Translation Setup story 20). Screenshots and the hero's world content stay English (Translation Setup Q15, Q22).

### Export shape

- No world or save export changes. The new storage key and the build-time summary sit outside every export.

## Testing Decisions

- **Good tests check what a player or the server's caller sees,** not internal calls. Mounted components with a test language, not mocks of the i18n instance.
- **Mounted main menu (jsdom):** the notice shows for a language under the threshold, hides for English, hides above the threshold, hides after dismissal and stays hidden on the next mount, shows again for a second language. The AI Language button sets the setting and hides when AI Language already matches. Prior art: the existing MainMenu tests and the shared test setup that holds every namespace in memory.
- **Mounted Settings (jsdom):** the UI Language picker is visible with two shipped languages and hidden with English only; it shows the draft mark and the reviewed share from the summary. The font picker marks fonts with no Cyrillic. Prior art: the existing Settings tests.
- **Build-time summary:** reuses the catalog tooling's summary function, already tested against the hand-written test language `qaa`. A test proves the generated module equals the tooling's output for the test catalogs.
- **Font stacks:** a test proves every font entry that is marked as having no Cyrillic ends its stack in Inter, and every Cyrillic-capable entry has its Cyrillic subset imported.
- **Language pick:** the existing pick tests cover Russian device tags (`ru`, `ru-RU`) once Russian ships; one case is added.
- **Server:** request tests prove mail and notice text follows the account language, then the request language, then English, and that a missing key falls back to English. Prior art: the server's existing controller tests.
- **Layout check:** proven by running it once against a screen with a deliberately overflowing element, then against the Russian build. It is not part of the gates.
- **Guards must bite:** each test above fails when its behavior is reverted (threshold check removed, dismissal not stored, Inter dropped from a stack).

- **Ticket 12 rulings (2026-12-08):** no Account Language report goes out until a UI Language applies; every report and the restored-session compare use the applied tag. The `Accept-Language` override follows the same rule in the app and the account site: before the first apply it is left unset, so the browser's own header goes.
- **Ticket 13 rulings (2026-12-08):** lists in notices join through `Intl.ListFormat` in the reader's language, so English podium notices gain the serial comma ("A, B, and C"), matching the client; that one pinned English line changes. The podium notice holds one whole sentence per place; staff log lines and refusals keep their own English labels and join in code. The report notice holds one whole sentence per outcome, named or unnamed, and kind. Stored notices from before this change still render.
- **Ticket 14 rulings (2026-12-08):** Manage Users gets a plain, non-sortable Language column after Type. It shows the English name with the tag, "Russian (ru)", because staff read English; the raw tag when there's no English name, and "—" when none is stored.

## What Building Changed

- **Names in the UI:** the setting is labeled **App Language**, its follow-the-device option **Device Language**, the draft mark **AI Draft**, and the share "N% checked", rounded down so no unfinished language reads 100% (ticket 01). Select options gained a trailing `aside` slot for the mark and share.
- **Notice placement:** the card portals into a slot above the main menu's bottom controls, not the CUDA offer's corner, and covers no tab or footer button. The tour reports a due note itself, and the card waits on it (ticket 02).
- **Fonts:** the font mark reads "No Cyrillic" and shows in Font and Narration Font, and on the trigger when such a font is picked (ticket 03).
- **Overflow Check:** routes come from the surface list through Take Me There, with a dev-router hash as the fallback; hidden prompt screens get their settings seeded first. Text cut on purpose carries a `data-content-clamp` attribute, which is the check's one allow-list entry (tickets 04, 11).
- **Server text lookup:** the server uses a small lookup that follows i18next's key, plural (`Intl.PluralRules`) and `{{}}` rules, not i18next itself (ticket 07).
- **Request language:** the app and the site send the applied UI Language as `Accept-Language` on Formamorph API requests only (ticket 08); before the first language applies, the override is left unset and the browser's own header goes (ticket 12).
- **Term list:** `en/terms.json` holds the player-facing game terms; Russian holds 86 approved terms plus a few chosen for consistency during the draft (ticket 09).
- **Library tabs** read their labels per render; at module load they stayed English in Russian (ticket 09).

## Out of Scope

- Help topics, bundled worlds, the changelog, What's New and the AI prompts in Russian (Translation Setup Q15).
- Legal text in Russian (Translation Setup Q24).
- The Steam store page and Steam's language slot.
- Payment reach for players in Russia. The hosted tier and Patreon are unchanged.
- Any human review before release (Q6).
- New Cyrillic fonts for Lato, Poppins, Lexend, OpenDyslexic and Atkinson Hyperlegible (Q8 chose Inter).
- Changing AI Language automatically (Q9).

## Further Notes

- The usage data counts existing users, so it understates demand from Russian speakers who left at an English first screen.
- In the Patreon export of 2026-12-06, two former patrons with Russian email domains paid in late 2025. Patreon records no country, so this is a weak signal.
- Russian is the first language with three plural forms and grammatical case. If the catalog rules hold for it, later languages should need less work.
- Translated server mail is the largest new part. It touches FormamorphServer; its tickets run in that repo.
