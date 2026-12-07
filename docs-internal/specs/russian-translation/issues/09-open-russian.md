# 09: Open Russian

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default. The translation-drafts skill and the draft step's own checks carry the volume; the term list needs the developer's approval.

## What to build

Russian ships as an AI draft of every client string, with an approved term list, and a Russian landing page (Q1, Q4, Q6).

- **Term list first:** draft the Russian term list from the English one and the glossary words the catalog uses. Give each term an English back-translation and a one-line reason. Wait for the developer's approval in chat.
- **Full draft:** open Russian and run the translation-drafts skill over every client namespace. The Russian folder lands with its full draft, never empty, so no build shows a mostly-English Russian UI.
- **Landing page:** the generator builds the Russian page at its own URL. The English page stays where it is.
- The language-pick tests gain a Russian case (`ru`, `ru-RU`).

## Acceptance criteria

- [x] `missing` prints an empty list for Russian. `node scripts/catalog/cli.mjs missing` → `{"ru": []}`.
- [x] Every Russian plural key holds `one`, `few`, `many` and `other`. Script over every namespace: 374 of 374 English plural keys have all four Russian forms.
- [x] The language summary lists Russian as a draft with its reviewed share. `languageSummary.test.ts` › "lists Russian as a draft with its reviewed share"; `summary` prints `ru: { draft: true, reviewedShare: 0 }`.
- [x] A device with `ru-RU` first starts in Russian. `uiLanguage.test.tsx` › "starts a Russian device in Russian, from the catalogs this repo ships" (fails with the Russian catalog removed); dev route `#dev?uiLanguage=ru` set `lang="ru"`.
- [x] The generator writes the Russian landing page; the English page is unchanged. `generate.test.ts` › "the repo's pages": `ru/index.html` in Russian, and the English root equals the English-only render apart from the new hreflang links.
- [x] Frames: `.scratch/frames/09-main-menu-ru.png` and `.scratch/frames/09-landing-ru.png` at 1280 px, light theme.

For you: approve the Russian term list in chat before the full draft runs.

## Landed

The developer approved the 86-term Russian list in chat before the full draft. `en/terms.json` now holds the player-facing game terms the catalog uses (spec ruling 1). The main menu's library tabs read their labels once at module load, so they stayed English in Russian; `mainMenuTabs.ts` now reads them per render, with a test that fails on the old code.

**Not verified**

- (none)

**For you**

- approve the Russian term list in chat before the full draft runs. (Done in this session.)
- Read a few Russian screens for tone: `#dev?uiLanguage=ru`, then the main menu, Settings and the World Editor. Frames: `.scratch/russian-translation-09/frames/09-main-menu-ru.png`, `.scratch/russian-translation-09/frames/09-landing-ru.png`.
- The main menu's sign-in tip cuts off its last line in Russian (visible in the main-menu frame). Ticket 11's layout pass covers it.
- Terms drafted beyond the approved list, chosen for consistency across the draft: Community Creations «Творения сообщества», mascot «маскот», contest entry «работа», Credits «Авторы», Unlisted «По ссылке», tool «инструмент» (tool arguments «аргументы», kept apart from stat «параметр»). ComfyUI's "Workflow" stays Latin.
