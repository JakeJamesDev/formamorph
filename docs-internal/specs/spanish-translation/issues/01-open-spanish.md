# 01: Open Spanish

Status: ready-for-human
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

- [x] `node scripts/catalog/cli.mjs missing` lists no client string for `es`. Server strings stay for ticket 02. `missing` → `es`: 38 items, all `server`.
- [x] Every Spanish plural key holds `one`, `many` and `other`. Script over every namespace: 374 of 374 English plural keys.
- [x] A device with `es`, `es-ES`, `es-419` or `es-MX` first starts in Spanish, from the catalogs the repo ships. The test fails with the Spanish catalog removed. `uiLanguage.test.tsx` › "starts a Spanish device in Spanish from Spain or Latin America…"; failed with the `es` folder moved out. Dev route `#dev?uiLanguage=es` set `lang="es"`.
- [x] The language summary lists Spanish as a draft with its reviewed share. `languageSummary.test.ts` › "gives Spanish a summary with a draft flag and a reviewed share"; `summary` prints `es: { draft: true, reviewedShare: 0 }`. Failed with the folder moved out.
- [x] The generator writes `es/index.html` in Spanish. The English and Russian pages change only by their new hreflang links. `generate.test.ts` › "writes the Spanish page…", "keeps the English page at the root…", "renders the Russian page as it renders without Spanish…", "links the English and Russian pages to the Spanish page".
- [x] The Spanish term list equals the approved list in the spec, plus the listed extras. `es/terms.json` holds exactly the 86 Q4 entries, string for string (spec review scan). No extra term entries; extra words chosen in the draft are listed below.
- [x] Frames: `.scratch/frames/01-main-menu-es.png` and `.scratch/frames/01-landing-es.png`, at 1280 px, light theme. Taken with Playwright.

## Landed

Spanish opens with the 86 approved terms and an AI draft of all 10,677 client strings, in neutral Latin American Spanish with «tú», sentence case and “ ” quotes (ticket 01 rulings). English strings that quote with straight `"…"` got “ ” in Spanish too; code syntax and the landing hero's dialogue keep straight quotes. **Fonts:** every font entry maps «á é í ó ú ü ñ ¿ ¡» and their capitals: variable faces through their `unicode-range`, static faces through the glyph map of their Latin `.woff` (the same check misses Ж on 23 faces, so it bites). No font changed. The README checklist gained the two steps this run needed: terms go through `draft`, and static faces carry no `unicode-range`.

**Not verified**

- (none)

**For you**

- Read a few Spanish screens for tone: `#dev?uiLanguage=es`, then the main menu, Settings and the World Editor. Frames: `.scratch/spanish-translation-01/frames/01-main-menu-es.png`, `.scratch/spanish-translation-01/frames/01-landing-es.png`.
- The new-translation notice puts the language's own name inside its sentences, and the code capitalizes it for the picker: «…para todos los que juegan en Español». Spanish lowercases language names mid-sentence. The title now leads with the name («Español: traducción en desarrollo»); the two `contribute` sentences need a lowercase name from the code, which is machinery, not Spanish copy (spec: "A gap found there is its own effort").
- The summary test checks `draft` as any boolean, as the Russian case does since the Russian close review, so it stays green once Spanish is reviewed.
- Terms drafted beyond the approved list, chosen for consistency: Settings «Configuración», App Language «Idioma de la app», AI Language «Idioma de la IA», Library «Biblioteca», Community Creations «Creaciones de la comunidad», Feedback «Comentarios», Credits «Créditos», contest entry «participación», Unlisted «Solo con enlace», mascot «mascota», tool «herramienta», tile «mosaico», modifier «modificador», entry «entrada», placement «colocación», wildcard «comodín», placeholder kind Object «Conjunto» (objeto is item), code templates «plantillas de código» (plantilla is blueprint), regen «regeneración», report «reportar», Reset «Restablecer», Default «Predeterminado», Authoring Tour «Recorrido de creación», Character Mentions «Menciones de personajes», story clock «reloj de la historia», Workflow (ComfyUI) stays Latin.
- 6 Russian `game` strings added to English after Russian opened still have no translation; the next release's draft step fills them.
