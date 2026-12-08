# Spec: Spanish Translation

Status: done
Status note: Closed 2026-12-08. Tickets 01 to 03, last landing 85a6960bc; 02 landed in FormamorphServer as 73e1946811. Review: spec text corrected; standards fixes in 8b03acc22; 2 gaps deferred to the backlog. Gates green on 2026-12-08.
Spec session: spanish-translation — spec

## Problem Statement

Formamorph shows English and Russian only. Spanish speakers are a large group that still plays in English.

- Production data for 2026-12-01..08 counts 132 installs with a Spanish device language, behind German (156). But 26 installs switched AI Language to Spanish, against 6 for German. Only Russian (57) shows more demand for play in its own language.
- 74 of the Spanish devices are in Latin America (es-US, es-419, es-MX and others) and 46 in Spain. AI Language demand is even between them (10 and 11).
- About half of all installs still report no device language, so the counts are a sample.
- A Spanish speaker who reads English poorly meets an English first screen and may leave before playing.

## Solution

Spanish opens as the second translated language, in one `es` catalog of neutral Latin American Spanish. It ships as AI drafts in the next release, and players correct it through Translation Corrections.

The Russian Translation effort built every part a new language needs: the App Language picker, the new-translation notice, the server text catalog, Account Language, translated mail, the overflow check and the landing generator. This effort runs the New Language Checklist for Spanish and adds no new machinery.

1. **Terms.** The developer approved the 86-term Spanish term list (Q4). It is below.
2. **Draft.** The draft step drafts every Spanish string of the app, the account site, the Electron shell, the landing page and the server catalog.
3. **Fonts.** Spanish uses the Latin script, which every app font already loads. A check confirms it.
4. **Layout.** The overflow check runs in Spanish, and the pass fixes what it finds.
5. **Landing.** The generator builds the Spanish landing page at `/es/`.

The names in this spec are working names. User-facing copy comes from the Writing Guide.

## Rulings

Settled with the developer on 2026-12-08. A settled ruling reopens on new evidence, never on a new opinion.

- **Q1. Spanish is the next language,** ranked on AI Language demand over German's device count.
- **Q2. One `es` catalog in neutral Latin American Spanish.** No `es-ES` or `es-419` split. Spain devices reach it through the base-language match.
- **Q3. Register:** informal «tú». Buttons and menu items use the infinitive («Guardar»).
- **Q4. The term list below is approved as drafted.** It is the source for `es/terms.json`.

- **Ticket 01 rulings (2026-12-08):** quotes are “ ” (Latin American UI usage), with «» nowhere in the catalog; the landing hero's dialogue keeps straight "…" for its dialogue color. Every label, title, tab and button is sentence case, feature names included («Banco de pruebas», «Idioma de la IA»); only proper and product names keep their capitals.
- **Ticket 03 rulings (2026-12-08):** when a component fix lands, `en` and `ru` get full overflow runs at both viewports; with no fixes, they need no run. Each fixed screen gets before and after frames at both 1280 and 390 px, even when it overflowed at one. A Spanish run that is clean from the start lands ticket notes only: the run's screen count, viewports and result, and "no shortened strings". No extra artifact. The desktop-only engine screen (`settingsEndpoints.engine`) gets a screen-setup entry that stubs the desktop bridge, following Russian ticket 11's "unreached screens get their routes fixed"; an entry in the existing setup list is not new machinery. Only if the stub needs bridge behavior beyond a flag does the screen go on the unreachable list, checked by hand in es, en and ru.
- **Ticket 02 rulings (2026-12-08):** a Spanish mail request test on the Russian mail test's pattern is in scope (an `es` account, an `es-MX` request, English stays English); "no server code changes" means production code. A content report is «reporte», as the client catalog has it, never «denuncia».

Inherited from Russian Translation and unchanged: Spanish ships as drafts with no human review first (Russian Q6). The notice, picker, mail fallback and landing rules apply to every language with no Spanish-only code (Russian Q7, Q10, Q12, Q13). Help topics, bundled worlds, the changelog, What's New, the AI prompts and legal text stay English (Translation Setup Q15, Q24).

### Approved term list (Q4)

| Key | English | Spanish | Back-translation | Reason |
|---|---|---|---|---|
| account | account | cuenta | account | Standard word. |
| action | action | acción | action | Standard word. |
| aiContext | AI Context | contexto de la IA | context of the AI | «IA» is the Spanish acronym. |
| allowance | allowance | cupo | quota | Everyday Latin American word for a periodic allotment. |
| avatar | avatar | avatar | avatar | Same word in Spanish. |
| blueprint | blueprint | plantilla | template | «plano» means a floor plan. |
| changelog | changelog | registro de cambios | record of changes | Standard in Spanish software. |
| character | character | personaje | character | Standard word. |
| chip | chip | chip | chip | Common loanword in Spanish UIs. |
| choice | choice | opción | option | Natural word for in-game choices. See World Option. |
| community | community | comunidad | community | Standard word. |
| condition | condition | condición | condition | Standard word. |
| contest | contest | concurso | contest | Standard word. |
| contextWindow | context window | ventana de contexto | context window | Standard AI term in Spanish. |
| correction | correction | corrección | correction | Standard word. |
| currency | currency | moneda | coin / currency | Standard game word. |
| diary | diary | diario | diary | Standard word. |
| dictionary | dictionary | diccionario | dictionary | Standard word. |
| draft | draft | borrador | draft | Standard word. |
| effect | effect | efecto | effect | Standard word. |
| endpoint | endpoint | endpoint | endpoint | Stays English. «punto de conexión» reads as hardware. |
| engine | engine | motor | engine | Standard word. |
| entity | entity | entidad | entity | Standard word. |
| equip | equip | equipar | to equip | Standard game verb. |
| formamorphAi | Formamorph AI | Formamorph AI | Formamorph AI | Product name stays. |
| formaquestion | Formaquestion | Formaquestion | Formaquestion | Product name stays. |
| generic | generic | genérico | generic | Standard word. |
| globalStat | global stat | estadística global | global statistic | Follows stat. |
| globalTrait | global trait | rasgo global | global trait | Follows trait. |
| group | group | grupo | group | Standard word. |
| install | install | instalar | to install | English strings use the verb. Noun: «instalación». |
| inventory | inventory | inventario | inventory | Standard game word. |
| item | item | objeto | object | Standard RPG word. |
| keyword | keyword | palabra clave | key word | Standard word. |
| library | library | biblioteca | library | Standard word. |
| like | like | me gusta | like | Social-media standard («3 me gusta»). |
| listing | listing | publicación | publication / post | The community page of a world. |
| location | location | lugar | place | «ubicación» reads as GPS, «localización» is Spain. |
| lorebook | lorebook | lorebook | lorebook | Stays English. The SillyTavern term players know. |
| mainMenu | main menu | menú principal | main menu | Standard game word. |
| map | map | mapa | map | Standard word. |
| memory | memory | memoria | memory | Standard word. |
| model | model | modelo | model | Standard AI term. |
| morphie | Morphie | Morphie | Morphie | Name stays. |
| narration | narration | narración | narration | Standard word. |
| opening | opening | comienzo | beginning | «apertura» reads as a chess opening. |
| owner | owner | dueño | owner | More natural in Latin America than «propietario». |
| persona | persona | persona | persona / person | SillyTavern loan. Also means "person" in Spanish. |
| personaStat | persona stat | estadística de persona | persona statistic | Follows stat and persona. |
| pickCount | pick count | número de elecciones | number of picks | Plain description. |
| pin | pin | fijar (valor fijado) | to fix (fixed value) | Standard UI verb for pinning. |
| placeholder | placeholder | marcador | marker | Short form of «marcador de posición». |
| player | player | jugador | player | Standard word. |
| portrait | portrait | retrato | portrait | Standard word. |
| preset | preset | preset | preset | Stays English. «ajuste preestablecido» is long. |
| profile | profile | perfil | profile | Standard word. |
| prompt | prompt | prompt | prompt | Spanish AI users use the English word. |
| publish | publish | publicar | to publish | Standard word. |
| reasoning | reasoning | razonamiento | reasoning | Standard AI term. |
| reply | reply | respuesta | answer | Standard word. |
| requirement | requirement | requisito | requirement | Standard word. |
| reviewer | reviewer | revisor | reviewer | Standard word. |
| roll | roll | tirada (volver a tirar) | roll (roll again) | Dice word. Reroll is «Volver a tirar». |
| routine | routine | rutina | routine | Standard word. |
| save | save | partida guardada | saved game | Standard game word. Verb: «guardar». |
| scene | scene | escena | scene | Standard word. |
| script | script | script | script | Stays English. «guion» means a screenplay. |
| slot | slot | ranura | slot | Equipment-slot word in Spanish games. |
| startingLocation | starting location | lugar de inicio | starting place | Follows location. |
| stat | stat | estadística | statistic | «atributo» would blur with trait. |
| summary | summary | resumen | summary | Standard word. |
| supporter | Supporter | mecenas | patron | Patreon's own Spanish word. |
| testBench | Test Bench | Banco de pruebas | test bench | Standard engineering term. |
| timing | timing | momento de ejecución | moment of running | Says when a script runs. |
| token | token | token | token | Standard AI term. |
| tour | tour | recorrido | walk-through | Common word for a guided tour in apps. |
| trait | trait | rasgo | trait | Standard word. |
| turn | turn | turno | turn | Standard game word. |
| unidentified | unidentified | sin identificar | not identified | Standard RPG phrase. |
| unique | unique | único | unique | Standard word. |
| uses | uses | usos | uses | The glossary avoids "charges". |
| visibilityRule | visibility rule | regla de visibilidad | visibility rule | Standard words. |
| weather | weather | clima | weather | Latin American word. Spain says «tiempo». |
| world | world | mundo | world | Standard word. |
| worldEditor | World Editor | Editor de mundos | editor of worlds | Spanish capitalizes only the first word. |
| worldOption | world option | opción del mundo | option of the world | Same noun as choice. The qualifier separates them. |

### Language notes row

| Language | Address | Buttons and menus | Stays in Latin |
|---|---|---|---|
| 🌎 Spanish (`es`) | «tú» | Infinitive («Guardar») | Formamorph, Formaquestion, Morphie, Steam, Patreon, GitHub, VRM, CUDA, model and engine names, endpoint, lorebook, preset, prompt, script, token |

## User Stories

1. As a Spanish-speaking player, I want the app to start in Spanish on a Spanish device, so that I can play without searching for a setting.
2. As a player on a Spain device (`es-ES`), I want the app to start in Spanish, so that the regional tag does not leave me in English.
3. As a player on a Latin American device (`es-419`, `es-MX`, `es-US`), I want the app to start in Spanish, so that my region gets the same text.
4. As a Spanish-speaking player, I want every screen in Spanish, so that the app does not switch languages between screens.
5. As a Spanish-speaking player, I want the World Editor in Spanish, so that I can author a world in my language.
6. As a Spanish-speaking player, I want Settings in Spanish, so that I can find what I need to change.
7. As a Spanish-speaking player, I want error messages in Spanish, so that I understand what went wrong.
8. As a Spanish-speaking player, I want the server's error sentences in Spanish, so that a refused request explains itself.
9. As a Spanish-speaking player, I want plural words to follow Spanish grammar, so that counts read naturally.
10. As a Spanish-speaking player, I want dates and numbers in my region's format, so that a Mexican and a Spanish device each read their own format.
11. As a Spanish-speaking player, I want the UI to address me with «tú», so that the game reads friendly and consistent.
12. As a Spanish-speaking player, I want each game term translated the same way on every screen, so that I learn one word per feature.
13. As a Spanish-speaking player, I want the words I know from other tools (prompt, lorebook, preset) kept as I know them, so that I recognize them.
14. As a Spanish-speaking player, I want Spanish in the App Language picker, marked as an AI draft with its checked share, so that I know its state.
15. As a Spanish-speaking player, I want the new-translation notice once in Spanish, so that I expect some wrong text and know how to correct it.
16. As a Spanish-speaking player, I want the notice to offer to set AI Language to Spanish, so that narration matches the screens in one click.
17. As a Spanish-speaking player, I want accented letters, «ñ», «¿» and «¡» in my chosen font, so that my font choice holds.
18. As a Spanish-speaking player, I want buttons, tabs and labels that fit their text, so that nothing is clipped.
19. As a Spanish-speaking player, I want controls that keep their places when I step through choices, so that longer text never shifts my next click.
20. As a Spanish-speaking visitor, I want a Spanish landing page at `/es/`, so that I can read about Formamorph and share the link.
21. As a visitor, I want the English and Russian landing pages unchanged, so that existing links keep working.
22. As a Spanish-speaking account holder, I want the account site in Spanish, so that sign-in and account pages read in my language.
23. As a Spanish-speaking desktop player, I want the Electron shell's dialogs in Spanish, so that the desktop app is consistent.
24. As a Spanish-speaking account holder, I want account mail in Spanish, so that I understand verification and security messages.
25. As a Spanish-speaking account holder, I want inbox notices in Spanish, so that I understand moderation and event notices.
26. As staff, I want to open Spanish for corrections and appoint a reviewer, so that drafts get fixed.
27. As a Spanish-speaking player, I want to send a correction for wrong Spanish text, so that the next release fixes it.
28. As the developer, I want the approved term list to drive the full draft, so that every string uses the same terms.
29. As the developer, I want the Spanish folder to land with its full draft, so that no build shows a mostly-English Spanish UI.
30. As the developer, I want each shortened Spanish string listed with its back-translation, so that I can check what changed.

## Implementation Decisions

- **No new machinery.** Every step runs through the New Language Checklist and the catalog tooling as they exist. Spanish-only code in the app or the server is a defect.
- **Order matters.** A language ships as soon as its folder exists. The Spanish folder lands with its approved term list and its full draft in one landing, never empty.
- **Term list.** `es/terms.json` holds the 86 approved terms from Q4. Terms the draft needs beyond the list are chosen for consistency and listed in the landing notes with back-translations, as Russian did.
- **The draft covers every client namespace** and the server catalog's `server` namespace. Server drafts use this repo's term list. `missing` prints an empty Spanish list on both roots before the landing.
- **Plurals.** Spanish takes `one`, `many` and `other` (CLDR, through `Intl.PluralRules`). The draft step already refuses a string that lacks a form.
- **Format locale.** Dates, numbers and lists use the UI Language with the device region, so `es` with an `MX` region formats as Mexico and with an `ES` region as Spain. No change.
- **Fonts.** Spanish needs only the Latin subset, which every font entry loads. The fonts step confirms that each font covers «á é í ó ú ü ñ ¿ ¡» and changes nothing unless one does not.
- **Language notes.** The i18n README's Language notes table gains the Spanish row above.
- **Server.** The Spanish `server.json` and its status file land in FormamorphServer, then the server deploys. No server code changes.
- **Corrections.** The release snapshot upload carries Spanish. Staff opens it and appoints a reviewer through the existing routes.
- **Layout pass.** Fixes go in the component first. A shorter Spanish wording is a last resort for a control that cannot grow, written through the draft tooling and listed with its back-translation.
- **Export shape.** No world or save export changes.

## Testing Decisions

- **Good tests check what a player sees,** through the existing seams. This effort adds cases, not seams.
- **Catalog tooling:** `missing` prints an empty Spanish list on both the app and the server roots.
- **Language pick:** the pick tests gain `es`, `es-ES`, `es-419` and `es-MX`, each starting the app in Spanish from the catalogs the repo ships. Prior art: the Russian case in the UI Language tests.
- **Language summary:** the summary test lists Spanish with its draft flag and reviewed share, as any boolean and number, so it stays green once Spanish is reviewed. Prior art: the Russian case.
- **Landing generator:** the generator test checks `es/index.html` in Spanish, and that the English and Russian pages are unchanged apart from new hreflang links. Prior art: the Russian page case.
- **Overflow check:** `npm run test:e2e:overflow` with `OVERFLOW_LANG=es` runs clean outside the content-clamp allow list. It stays outside the gates.
- **Guards must bite:** the pick and summary cases fail with the Spanish catalog removed.

## What Building Changed

- **Draft size:** 10,677 client strings and 38 server strings, all marked draft (tickets 01, 02).
- **Terms beyond the list:** chosen for consistency and listed in tickets 01 and 02's landing notes, for example Settings «Configuración», App Language «Idioma de la app», report «reportar» / «reporte», wildcard «comodín», placeholder kind Object «Conjunto».
- **Fonts:** no font changed. Variable faces cover the Spanish letters through their `unicode-range`; static faces through the glyph map of their Latin `.woff` (ticket 01). The README checklist gained two steps: terms go through `draft`, and static faces carry no `unicode-range`.
- **Notice title:** the new-translation notice's title leads with the language name, because the code capitalizes it. Two `contribute` sentences still show «Español» mid-sentence; a lowercase name from the code is machinery, so it is out of scope (ticket 01).
- **Server test:** a Spanish mail request test joins the Russian one (ticket 02 ruling).
- **Layout fixes:** a new `SizedLabel` sizes the sampler readout and the engine's Save and Reload button to their widest state, so a toggle never moves them. The Endpoints tab bar widens a long tab, and the engine footer wraps (ticket 03).
- **Overflow Check:** it reaches the desktop-only engine landing through a stand-in desktop bridge that only the preset list sees; a bare bridge stops app start (ticket 03 ruling). Full es, en and ru runs: 121 screens, 0 overflows. No Spanish string was shortened.

## Out of Scope

- A separate Spain (`es-ES`) catalog (Q2).
- Help topics, bundled worlds, the changelog, What's New, the AI prompts and legal text in Spanish (Translation Setup Q15, Q24).
- The Steam store page and Steam's language slot.
- Any human review before release.
- New machinery for the picker, the notice, mail or the overflow check. A gap found there is its own effort.

## Further Notes

- German is the next candidate by device count. Rerun the production language query before picking the language after Spanish.
- Spanish text runs about 15–25% longer than English, so the layout pass may touch the same controls as the Russian pass.
- Spanish is the first language opened on top of finished machinery. Its landing tests the New Language Checklist itself. A checklist step that needed more than the README says is worth a README fix.
