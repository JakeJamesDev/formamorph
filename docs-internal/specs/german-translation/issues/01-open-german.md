# 01: Open German

Status: done
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: a `For you:` line (draft tone the gates cannot judge). Copies Spanish ticket 01 with the term list already approved (Q4); the draft step's checks and the pick, summary and landing tests check the result.

## What to build

German opens as a shipped language with its full client draft, in standard German (Germany) with «du» (Q2, Q3).

- **Term list:** the German term list holds the 86 approved terms from the spec (Q4). Terms the draft needs beyond it are chosen for consistency and listed with back-translations in the landing notes.
- **Full draft:** draft every client namespace through the translation-drafts skill and the catalog tooling. The German folder lands with its full draft, never empty.
- **Style:** quotes are „ “ (German UI usage). Labels, titles, tabs and buttons are sentence case; German nouns keep their capitals.
- **Language notes:** the i18n README's Language notes table gains the German row from the spec.
- **Fonts:** confirm every app font covers «ä ö ü ß Ä Ö Ü ẞ» and „ “ through the Latin subset it already loads. Change nothing unless one does not, and say which in the landing notes.
- **Landing page:** the generator writes the German page at `/de/`.
- **Tests:** the pick tests gain `de`, `de-DE` and `de-AT`; the summary test lists German as a draft; the generator test checks the German page.
- A New Language Checklist step that needed more than the README says gets a README fix in this ticket.

## Acceptance criteria

- [x] `node scripts/catalog/cli.mjs missing` lists no client string for `de`. Server strings stay for ticket 02. `missing de` → 38 items, all `server`.
- [x] Every German plural key holds `one` and `other`. Script over every namespace: 374 of 374 English plural keys.
- [x] A device with `de`, `de-DE` or `de-AT` first starts in German, from the catalogs the repo ships. The test fails with the German catalog removed. `uiLanguage.test.tsx` › "starts a German device in German from Germany or Austria…"; failed with the `de` folder moved out. Dev route `#dev?uiLanguage=de` set `lang="de"`.
- [x] The language summary lists German as a draft with its reviewed share. `languageSummary.test.ts` › "gives German a summary with a draft flag and a reviewed share"; `summary` prints `de: { draft: true, reviewedShare: 0 }`. Failed with the folder moved out.
- [x] The generator writes `de/index.html` in German. The English, Russian and Spanish pages change only by their new hreflang links. `generate.test.ts` › "writes the German page…", "renders the Russian and Spanish pages as they render without German…", "links the English, Russian and Spanish pages to the German page"; the first and last failed with the folder moved out.
- [x] The German term list equals the approved list in the spec, plus the listed extras. `de/terms.json` holds exactly the 86 Q4 entries, written from the spec table verbatim (articles and parentheticals, ruling 1). No extra term entries; extra words chosen in the draft are listed below.
- [x] Frames: `.scratch/german-translation-01/frames/01-main-menu-de.png` and `.scratch/german-translation-01/frames/01-landing-de.png`, at 1280 px, light theme. Taken with Playwright.

## Landed

German opens with the 86 approved terms and an AI draft of all 10,678 client strings, in standard German with «du», infinitive buttons, sentence case with capitalized nouns, and „ “ quotes (ticket 01 rulings). Code syntax and the landing hero's dialogue keep straight quotes. Percentages take a space before the sign (`{{percent, number}} %`). **Fonts:** every font covers ä ö ü ß Ä Ö Ü „ “. Capital ẞ is missing from Lato, Poppins and Atkinson Hyperlegible (no subset has it; Inter draws it) and from the Latin subset of Roboto and Andika (only their unloaded latin-ext has it). No font changed (font ruling): the German catalog holds no literal ẞ, and CSS uppercase turns ß into SS. The README checklist needed no fix.

**Not verified**

- (none)

**For you**

- Read a few German screens for tone (`#dev?uiLanguage=de`, main menu, Settings, World Editor). Frames: `.scratch/german-translation-01/frames/01-main-menu-de.png`, `.scratch/german-translation-01/frames/01-landing-de.png`.
- The tour's example world translates its descriptive names (Tidewell «Gezeitenbrunnen», The Salt Lantern «Die Salzlaterne», The Drowned Bell «Die versunkene Glocke») and keeps the personal names, as the Spanish draft does.
- `toolEditor.fixesToSave` runs `lowerFirst` on every fix after the first, so a German fix that starts with a noun shows it lowercased («tool benennen»). That is machinery, not German copy (spec: "A gap found there is its own effort").
- «Eintrag» carries two senses: listing (Q4) and dictionary or list entry (the common German word). Where a dictionary string names its listing, it says «Community-Eintrag». A separate word for dictionary entries (for example «Wörterbucheintrag») would touch about 170 strings.
- Each opened language still adds near-identical cases to three test files (pick, summary, generator). One table of shipped languages per file would end that; not done here, to keep the Spanish shape.
- Terms drafted beyond the approved list, chosen for consistency: Settings «Einstellungen», App Language «App-Sprache», AI Language «KI-Sprache», Community Creations «Community-Kreationen», contest entry «Beitrag», Unlisted «Nur mit Link», mascot «Maskottchen», tool «Tool», tile «Kachel», modifier «Modifikator», dictionary entry «Eintrag», wildcard «Wildcard», placeholder kind Object «Objekt», code templates «Code-Bausteine», regenerate «Neu generieren», report «melden», Reset «Zurücksetzen», Default «Standard», Authoring Tour «Autoren-Rundgang», Character Mentions «Charaktererwähnungen», story clock «Erzähluhr», Open Chat «Freier Chat», guide «Handbuch», library item «Bibliothekseintrag», layer «Ebene», canvas «Leinwand», backup «Sicherung», Regen (stat regeneration) «Regeneration» (Regen reads as rain), Stranger Name «Name für Fremde», Can Also Go «Weitere Ziele», Director «Regie», Recap / Now / Recall / Direction Message «Rückblick-» / «Jetzt-» / «Abruf-» / «Regie-Nachricht», Since Last Turn «Seit dem letzten Zug», Max Output (Tokens) «Max. Ausgabe(-Tokens)», Repetition Penalty «Wiederholungsstrafe», Contributor Agreement «Beitragsvereinbarung», Hidden Gem «Geheimtipp», computer memory «Arbeitsspeicher» (memory is «Erinnerung»), taskbar pin «anheften» (pin is «fixieren»), Ctrl «Strg», Shift «Umschalt».
