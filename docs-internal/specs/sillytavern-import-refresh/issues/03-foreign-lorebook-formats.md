# 03: Foreign Lorebook Formats

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Sonnet at medium: three field mappings copied from SillyTavern's live source, a detection order, and one PNG chunk read on an existing PNG reader.

## What to build

Agnai memory books, NovelAI lorebooks (JSON and PNG) and RisuAI lorebooks import as dictionaries (Q17). The lorebook entry point checks them in SillyTavern's order, after the native Formamorph kind and before the generic World Info and card paths: `lorebookVersion` present → NovelAI; `kind` is `memory` → Agnai; `type` is `risu` → RisuAI. Field mappings follow `convertAgnaiMemoryBook`, `convertNovelLorebook` and `convertRisuLorebook` on SillyTavern's `release` branch; read the live source. Agnai order comes from `weight`, NovelAI order from `contextConfig.budgetPriority`. A RisuAI `activationPercent` below 100 is an unapplied probability in the report. Dictionary import accepts a PNG carrying a `naidata` chunk, decoded as SillyTavern's `extractDataFromPng` does; a PNG without one is refused with a written cause. The Library doc page lists the accepted formats.

Spec: Q17, detection order, foreign converters, NovelAI PNG; stories 1–7.

## Acceptance criteria

- [ ] An Agnai memory book imports with each entry's name, keywords, content, order and disabled state
- [ ] A NovelAI JSON lorebook imports with its entry text (not empty entries) and disabled state
- [ ] A NovelAI PNG lorebook imports the same book as its JSON form
- [ ] A PNG with no `naidata` chunk is refused with a written cause
- [ ] A RisuAI lorebook imports with its always-active flag and secondary keywords; `activationPercent` below 100 appears in the report
- [ ] A NovelAI book never takes the generic `entries` path
- [ ] The same formats embedded in a card follow the one lorebook path from ticket 01
- [ ] The Library doc page lists the formats; changelog fragment written
