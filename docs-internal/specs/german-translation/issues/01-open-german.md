# 01: Open German

Status: ready-for-agent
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

- [ ] `node scripts/catalog/cli.mjs missing` lists no client string for `de`. Server strings stay for ticket 02.
- [ ] Every German plural key holds `one` and `other`.
- [ ] A device with `de`, `de-DE` or `de-AT` first starts in German, from the catalogs the repo ships. The test fails with the German catalog removed.
- [ ] The language summary lists German as a draft with its reviewed share.
- [ ] The generator writes `de/index.html` in German. The English, Russian and Spanish pages change only by their new hreflang links.
- [ ] The German term list equals the approved list in the spec, plus the listed extras.
- [ ] Frames: `.scratch/frames/01-main-menu-de.png` and `.scratch/frames/01-landing-de.png`, at 1280 px, light theme.

For you: read a few German screens for tone (`#dev?uiLanguage=de`, main menu, Settings, World Editor).
