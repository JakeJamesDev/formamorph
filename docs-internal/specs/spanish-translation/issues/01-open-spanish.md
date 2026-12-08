# 01: Open Spanish

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default. Copies Russian ticket 09 with the term list already approved (Q4); the draft step's checks and the pick, summary and landing tests check the result.

## What to build

Spanish opens as a shipped language with its full client draft, in neutral Latin American Spanish with «tú» (Q2, Q3).

- **Term list:** the Spanish term list holds the 86 approved terms from the spec (Q4). Terms the draft needs beyond it are chosen for consistency and listed with back-translations in the landing notes.
- **Full draft:** draft every client namespace through the translation-drafts skill and the catalog tooling. The Spanish folder lands with its full draft, never empty.
- **Language notes:** the i18n README's Language notes table gains the Spanish row from the spec.
- **Fonts:** confirm every app font covers «á é í ó ú ü ñ ¿ ¡» through the Latin subset it already loads. Change nothing unless one does not, and say which in the landing notes.
- **Landing page:** the generator writes the Spanish page at `/es/`.
- **Tests:** the pick tests gain `es`, `es-ES`, `es-419` and `es-MX`; the summary test lists Spanish as a draft; the generator test checks the Spanish page.
- A New Language Checklist step that needed more than the README says gets a README fix in this ticket.

## Acceptance criteria

- [ ] `node scripts/catalog/cli.mjs missing` lists no client string for `es`. Server strings stay for ticket 02.
- [ ] Every Spanish plural key holds `one`, `many` and `other`.
- [ ] A device with `es`, `es-ES`, `es-419` or `es-MX` first starts in Spanish, from the catalogs the repo ships. The test fails with the Spanish catalog removed.
- [ ] The language summary lists Spanish as a draft with its reviewed share.
- [ ] The generator writes `es/index.html` in Spanish. The English and Russian pages change only by their new hreflang links.
- [ ] The Spanish term list equals the approved list in the spec, plus the listed extras.
- [ ] Frames: `.scratch/frames/01-main-menu-es.png` and `.scratch/frames/01-landing-es.png`, at 1280 px, light theme.
