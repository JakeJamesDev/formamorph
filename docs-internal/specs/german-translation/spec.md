# Spec: German Translation

Status: done
Status note: Closed 2026-12-08. Tickets 01 to 03, last landing 0de706f97; 02 landed in FormamorphServer as a63df5581b. Review: spec text corrected; profile tab fix in cfb42bc03. Gates green on 2026-12-08.
Spec session: german-translation — spec

## Problem Statement

Formamorph shows English, Russian and Spanish. German speakers are now the largest group that still plays in English.

- Production data for 2026-12-01..08 counts 166 installs with a German device language. That is the most of any untranslated language, ahead of Portuguese (103) and French (91).
- Only 6 installs switched AI Language to German. No untranslated language shows a strong AI Language signal, so device count decides.
- The German devices report `de` (83), `de-DE` (80) and `de-AT` (3). No Swiss device appears.
- About half of all installs still report no device language, so the counts are a sample.
- A German speaker who reads English poorly meets an English first screen and may leave before playing.

## Solution

German opens as the third translated language, in one `de` catalog of standard German (Germany). It ships as AI drafts in the next release, and players correct it through Translation Corrections.

The Russian Translation effort built every part a new language needs, and Spanish proved the New Language Checklist on top of it. This effort runs the checklist for German and adds no new machinery.

1. **Terms.** The developer approved the 86-term German term list (Q4). It is below.
2. **Draft.** The draft step drafts every German string of the app, the account site, the Electron shell, the landing page and the server catalog.
3. **Fonts.** German uses the Latin script. A check confirms every font covers «ä ö ü ß Ä Ö Ü ẞ» and „ “.
4. **Layout.** The overflow check runs in German, and the pass fixes what it finds. German runs longer than Spanish, and its compound words do not break.
5. **Landing.** The generator builds the German landing page at `/de/`.

The names in this spec are working names. User-facing copy comes from the Writing Guide.

## Rulings

Settled with the developer on 2026-12-08. A settled ruling reopens on new evidence, never on a new opinion.

- **Q1. German is the next language,** ranked on device count. No untranslated language shows a strong AI Language signal.
- **Q2. One `de` catalog in standard German (Germany).** No `de-AT` or `de-CH` split. Austrian devices reach it through the base-language match.
- **Q3. Register:** informal «du». Buttons and menu items use the infinitive («Speichern»).
- **Q4. The term list below is approved as drafted.** It is the source for `de/terms.json`. Role nouns use the generic masculine (Spieler, Besitzer, Prüfer, Unterstützer).

- **Ticket 01 rulings (2026-12-08):** `de/terms.json` stores the Q4 German column verbatim, articles and parentheticals included («das Konto», «fixieren (fixierter Wert)»), so the drafter sees each gender. English straight "…" becomes „ “, with straight quotes kept in code syntax and the landing hero's dialogue, as Spanish did. Sentence case means the first word and nouns take capitals («Neue Welt erstellen», «KI-Sprache», «Welteditor öffnen»); product names keep theirs. Fonts: no font changes for the capital «ẞ». Lato, Poppins and Atkinson Hyperlegible draw it in their Inter fallback; Roboto and Andika load it only from latin-ext, which they do not import. The German catalog holds no literal «ẞ», and CSS uppercase writes «SS», so no app text reaches the gap. The landing notes list it.
- **Ticket 03 ruling (2026-12-08):** hyphenation is per component. `hyphens: auto` goes only on a control the overflow report flags. No global `:lang(de)` rule, and never on narration, chat or authored world text.
- **Ticket 03 ruling (2026-12-08, developer):** on narrow screens the Formaquestion Settings Endpoint tab scrolls as one: route fields, editor fields and footer. The shared endpoint editor gains a mode without its own scroll area. This also fixes the editor's field list, which shrank to 0px on phones in every language. No German label is shortened for this screen.
- **Ticket 03 ruling (2026-12-08):** the Read-Only bar above a built-in preset stays on one line, as Russian ticket 11 settled. Below `sm`, its Duplicate & Edit button shows only its icon, with the label as its tip and accessible name, in every language. No wrap and no shortened German string.

Inherited from Russian Translation and unchanged: German ships as drafts with no human review first (Russian Q6). The notice, picker, mail fallback and landing rules apply to every language with no German-only code (Russian Q7, Q10, Q12, Q13). Help topics, bundled worlds, the changelog, What's New, the AI prompts and legal text stay English (Translation Setup Q15, Q24).

### Approved term list (Q4)

The German column gives the article for each noun.

| Key | English | German | Back-translation | Reason |
|---|---|---|---|---|
| account | account | das Konto | account | Standard word. |
| action | action | die Aktion | action | Standard word. |
| aiContext | AI Context | der KI-Kontext | AI context | «KI» is the German acronym. |
| allowance | allowance | das Kontingent | quota | Standard word for a periodic allotment. |
| avatar | avatar | der Avatar | avatar | Same word in German. |
| blueprint | blueprint | die Vorlage | template | «Bauplan» reads as a crafting or building plan. |
| changelog | changelog | das Änderungsprotokoll | change log | Standard in German software. |
| character | character | der Charakter | character | Gaming standard. «Figur» reads as a game piece. |
| chip | chip | der Chip | chip | Common loanword. |
| choice | choice | die Option | option | Natural word for in-game choices. See World Option. |
| community | community | die Community | community | German software uses the loanword. «Gemeinschaft» sounds formal. |
| condition | condition | die Bedingung | condition | Standard word. |
| contest | contest | der Wettbewerb | competition | Standard word. |
| contextWindow | context window | das Kontextfenster | context window | Standard AI term. |
| correction | correction | die Korrektur | correction | Standard word. |
| currency | currency | die Währung | currency | Standard game word. |
| diary | diary | das Tagebuch | diary | Standard word. |
| dictionary | dictionary | das Wörterbuch | dictionary | Standard word. |
| draft | draft | der Entwurf | draft | Standard word. |
| effect | effect | der Effekt | effect | Standard word. |
| endpoint | endpoint | der Endpunkt | endpoint | Standard German tech word (Microsoft uses it). |
| engine | engine | die Engine | engine | «Motor» means a car engine. |
| entity | entity | die Entität | entity | Standard word. |
| equip | equip | ausrüsten | to equip | Standard game verb. |
| formamorphAi | Formamorph AI | Formamorph AI | Formamorph AI | Product name stays. |
| formaquestion | Formaquestion | Formaquestion | Formaquestion | Product name stays. |
| generic | generic | allgemein | general | «generisch» reads as jargon. |
| globalStat | global stat | der globale Statuswert | global status value | Follows stat. |
| globalTrait | global trait | die globale Eigenschaft | global trait | Follows trait. |
| group | group | die Gruppe | group | Standard word. |
| install | install | installieren | to install | English strings use the verb. Noun: «Installation». |
| inventory | inventory | das Inventar | inventory | Standard game word. |
| item | item | der Gegenstand | object | Standard RPG word. |
| keyword | keyword | das Schlüsselwort | key word | Standard word. |
| library | library | die Bibliothek | library | Standard word. |
| like | like | das Like | like | Social-media standard («3 Likes»). |
| listing | listing | der Eintrag | entry | The community page of a world. |
| location | location | der Ort | place | Standard word. «Standort» reads as GPS. |
| lorebook | lorebook | das Lorebook | lorebook | Stays English. The SillyTavern term players know. |
| mainMenu | main menu | das Hauptmenü | main menu | Standard game word. |
| map | map | die Karte | map | Standard word. |
| memory | memory | die Erinnerung | memory (recollection) | «Speicher» means storage. |
| model | model | das Modell | model | Standard AI term. |
| morphie | Morphie | Morphie | Morphie | Name stays. |
| narration | narration | die Erzählung | narration | Standard word. |
| opening | opening | der Einstieg | entry point | «Eröffnung» reads as a chess or store opening. |
| owner | owner | der Besitzer | owner | Standard word. |
| persona | persona | die Persona | persona | SillyTavern loan, also a German word. |
| personaStat | persona stat | der Persona-Statuswert | persona status value | Follows stat and persona. |
| pickCount | pick count | die Auswahlanzahl | number of picks | Plain description. |
| pin | pin | fixieren (fixierter Wert) | to fix (fixed value) | «anheften» means pin to the top of a list. |
| placeholder | placeholder | der Platzhalter | placeholder | Standard word. |
| player | player | der Spieler | player | Standard word. |
| portrait | portrait | das Porträt | portrait | Standard word. |
| preset | preset | die Voreinstellung | preset | Standard German UI word. |
| profile | profile | das Profil | profile | Standard word. |
| prompt | prompt | der Prompt | prompt | German AI users use the English word. |
| publish | publish | veröffentlichen | to publish | Standard word. |
| reasoning | reasoning | der Denkprozess | thinking process | Common in German AI apps. |
| reply | reply | die Antwort | answer | Standard word. |
| requirement | requirement | die Voraussetzung | prerequisite | Standard word. |
| reviewer | reviewer | der Prüfer | checker | Standard word. |
| roll | roll | der Wurf (erneut würfeln) | throw (roll again) | Dice word. Reroll is «Erneut würfeln». |
| routine | routine | die Routine | routine | Standard word. |
| save | save | der Spielstand | game state | Standard game word. Verb: «speichern». |
| scene | scene | die Szene | scene | Standard word. |
| script | script | das Skript | script | German spelling of the standard word. |
| slot | slot | der Slot | slot | German games use the loanword. |
| startingLocation | starting location | der Startort | start place | Follows location. |
| stat | stat | der Statuswert | status value | Pokémon's German word. «Statistik» means statistics; «Attribut» blurs with trait. |
| summary | summary | die Zusammenfassung | summary | Standard word. |
| supporter | Supporter | der Unterstützer | supporter | Standard word for a patron. |
| testBench | Test Bench | der Prüfstand | test stand | Standard engineering term. |
| timing | timing | der Ausführungszeitpunkt | time of running | Says when a script runs. |
| token | token | das Token | token | Standard AI term. |
| tour | tour | der Rundgang | walk-through | Common word for a guided tour in apps. |
| trait | trait | die Eigenschaft | trait / property | Standard game word for traits. |
| turn | turn | der Zug | move / turn | Standard game word. |
| unidentified | unidentified | nicht identifiziert | not identified | Standard RPG phrase. |
| unique | unique | einzigartig | unique | Standard word. |
| uses | uses | die Nutzungen | uses | The glossary avoids "charges". |
| visibilityRule | visibility rule | die Sichtbarkeitsregel | visibility rule | Standard compound. |
| weather | weather | das Wetter | weather | Standard word. |
| world | world | die Welt | world | Standard word. |
| worldEditor | World Editor | der Welteditor | world editor | Standard compound. |
| worldOption | world option | die Weltoption | world option | Same noun as choice. The compound separates them. |

### Language notes row

| Language | Address | Buttons and menus | Stays in Latin |
|---|---|---|---|
| 🇩🇪 German (`de`) | «du» | Infinitive («Speichern») | Formamorph, Formaquestion, Morphie, Steam, Patreon, GitHub, VRM, CUDA, model and engine names, Avatar, Chip, Community, Engine, Like, Lorebook, Prompt, Slot, Token |

## User Stories

1. As a German-speaking player, I want the app to start in German on a German device, so that I can play without searching for a setting.
2. As a player on a Germany device (`de-DE`), I want the app to start in German, so that the regional tag does not leave me in English.
3. As a player on an Austrian device (`de-AT`), I want the app to start in German, so that my region gets the same text.
4. As a German-speaking player, I want every screen in German, so that the app does not switch languages between screens.
5. As a German-speaking player, I want the World Editor in German, so that I can author a world in my language.
6. As a German-speaking player, I want Settings in German, so that I can find what I need to change.
7. As a German-speaking player, I want error messages in German, so that I understand what went wrong.
8. As a German-speaking player, I want the server's error sentences in German, so that a refused request explains itself.
9. As a German-speaking player, I want plural words to follow German grammar, so that counts read naturally.
10. As a German-speaking player, I want dates and numbers in my region's format, so that a German and an Austrian device each read their own format.
11. As a German-speaking player, I want the UI to address me with «du», so that the game reads friendly and consistent.
12. As a German-speaking player, I want each game term translated the same way on every screen, so that I learn one word per feature.
13. As a German-speaking player, I want the words I know from other tools (Prompt, Lorebook, Token) kept as I know them, so that I recognize them.
14. As a German-speaking player, I want German in the App Language picker, marked as an AI draft with its checked share, so that I know its state.
15. As a German-speaking player, I want the new-translation notice once in German, so that I expect some wrong text and know how to correct it.
16. As a German-speaking player, I want the notice to offer to set AI Language to German, so that narration matches the screens in one click.
17. As a German-speaking player, I want umlauts and «ß» in my chosen font, so that my font choice holds.
18. As a German-speaking player, I want buttons, tabs and labels that fit their text, so that long compound words are not clipped.
19. As a German-speaking player, I want controls that keep their places when I step through choices, so that longer text never shifts my next click.
20. As a German-speaking visitor, I want a German landing page at `/de/`, so that I can read about Formamorph and share the link.
21. As a visitor, I want the English, Russian and Spanish landing pages unchanged, so that existing links keep working.
22. As a German-speaking account holder, I want the account site in German, so that sign-in and account pages read in my language.
23. As a German-speaking desktop player, I want the Electron shell's dialogs in German, so that the desktop app is consistent.
24. As a German-speaking account holder, I want account mail in German, so that I understand verification and security messages.
25. As a German-speaking account holder, I want inbox notices in German, so that I understand moderation and event notices.
26. As staff, I want to open German for corrections and appoint a reviewer, so that drafts get fixed.
27. As a German-speaking player, I want to send a correction for wrong German text, so that the next release fixes it.
28. As the developer, I want the approved term list to drive the full draft, so that every string uses the same terms.
29. As the developer, I want the German folder to land with its full draft, so that no build shows a mostly-English German UI.
30. As the developer, I want each shortened German string listed with its back-translation, so that I can check what changed.

## Implementation Decisions

- **No new machinery.** Every step runs through the New Language Checklist and the catalog tooling as they exist. German-only code in the app or the server is a defect.
- **Order matters.** A language ships as soon as its folder exists. The German folder lands with its approved term list and its full draft in one landing, never empty.
- **Term list.** `de/terms.json` holds the 86 approved terms from Q4. Terms the draft needs beyond the list are chosen for consistency and listed in the landing notes with back-translations, as Spanish did.
- **The draft covers every client namespace** and the server catalog's `server` namespace. Server drafts use this repo's term list. `missing` prints an empty German list on both roots before the landing.
- **Plurals.** German takes `one` and `other` (CLDR, through `Intl.PluralRules`). The draft step already refuses a string that lacks a form.
- **Format locale.** Dates, numbers and lists use the UI Language with the device region, so `de` with an `AT` region formats as Austria. No change.
- **Fonts.** German needs only the Latin subset. The fonts step confirms that each font covers «ä ö ü ß Ä Ö Ü ẞ» and „ “, and changes nothing unless one does not.
- **Language notes.** The i18n README's Language notes table gains the German row above.
- **Server.** The German `server.json` and its status file land in FormamorphServer, then the server deploys. No server code changes.
- **Corrections.** The release snapshot upload carries German. Staff opens it and appoints a reviewer through the existing routes.
- **Layout pass.** Fixes go in the component first. A shorter German wording is a last resort for a control that cannot grow, written through the draft tooling and listed with its back-translation. The fixes Spanish made (`SizedLabel`, the Endpoints tab bar, the engine footer wrap) are the prior art.
- **Export shape.** No world or save export changes.

## Testing Decisions

- **Good tests check what a player sees,** through the existing seams. This effort adds cases, not seams.
- **Catalog tooling:** `missing` prints an empty German list on both the app and the server roots.
- **Language pick:** the pick tests gain `de`, `de-DE` and `de-AT`, each starting the app in German from the catalogs the repo ships. Prior art: the Spanish and Russian cases in the UI Language tests.
- **Language summary:** the summary test lists German with its draft flag and reviewed share, as any boolean and number, so it stays green once German is reviewed. Prior art: the Spanish case.
- **Landing generator:** the generator test checks `de/index.html` in German, and that the English, Russian and Spanish pages are unchanged apart from new hreflang links. Prior art: the Spanish page case.
- **Server mail:** a German mail request test joins the Russian and Spanish ones (a `de` account, a `de-AT` request, English stays English).
- **Overflow check:** `npm run test:e2e:overflow` with `OVERFLOW_LANG=de` runs clean outside the content-clamp allow list. It stays outside the gates.
- **Guards must bite:** the pick and summary cases fail with the German catalog removed.

## What Building Changed

- **Draft size:** 10,678 client strings and 38 server strings, all marked draft (tickets 01, 02).
- **Terms beyond the list:** chosen for consistency and listed in tickets 01 and 02's landing notes, for example Settings «Einstellungen», AI Language «KI-Sprache», report «melden» / «Meldung», contest entry «Beitrag». «Eintrag» means both listing and dictionary entry; dictionary hints that name the listing say «Community-Eintrag».
- **Fonts:** no font changed. Five static fonts lack the capital «ẞ»; the catalog holds none (ticket 01 ruling).
- **Server test:** a German mail request test joins the Russian and Spanish ones. The language-fallback test used `de` as its no-catalog example; it now uses the private-use tag `qac` (ticket 02).
- **Layout fixes:** 8 controls overflowed, each fixed in its component. Long labels wrap; long compounds break with `hyphens: auto` plus `break-words` where hyphenation data is missing. The Endpoint route select sizes to its tallest option, so a pick never moves the pickers below it. No German string was shortened (ticket 03). The close review found the profile tab bar stacked in one column in every language (a class typo from ticket 03); the close fixed it with a guard test.
- **Formaquestion Endpoint tab:** below `sm` it scrolls as one through the endpoint editor's `parentScrolls` mode; Settings → Endpoints keeps its own scroll area (ticket 03, developer ruling).
- **Read-Only bar:** below `sm`, Duplicate & Edit shows its icon only, in every language (ticket 03 ruling).

## Out of Scope

- Separate Austrian (`de-AT`) or Swiss (`de-CH`) catalogs (Q2).
- Gender-neutral role nouns (Q4 uses the generic masculine).
- Help topics, bundled worlds, the changelog, What's New, the AI prompts and legal text in German (Translation Setup Q15, Q24).
- The Steam store page and Steam's language slot.
- Any human review before release.
- New machinery for the picker, the notice, mail or the overflow check. A gap found there is its own effort.

## Further Notes

- Portuguese (103 devices) and French (91) follow German by device count. Rerun the production language query before picking the language after German.
- German text runs about 30% longer than English, and compound words do not wrap without hyphenation. The layout pass will likely be larger than Spanish's, which fixed three controls.
- German capitalizes every noun, so the Spanish backlog gap about capitalized feature names does not apply here.
