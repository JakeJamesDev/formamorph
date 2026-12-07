# 09: Open Russian

Status: ready-for-agent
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

- [ ] `missing` prints an empty list for Russian.
- [ ] Every Russian plural key holds `one`, `few`, `many` and `other`.
- [ ] The language summary lists Russian as a draft with its reviewed share.
- [ ] A device with `ru-RU` first starts in Russian.
- [ ] The generator writes the Russian landing page; the English page is unchanged.
- [ ] Frames: `.scratch/frames/09-main-menu-ru.png` and `.scratch/frames/09-landing-ru.png` at 1280 px, light theme.

For you: approve the Russian term list in chat before the full draft runs.
