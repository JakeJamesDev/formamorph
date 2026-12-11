# 02: Selected Chip Scopes

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium, the default: new scopes beside the existing Entities scopes (here, sublocations, reachable, known, inscene) in chip values, which are the example. The chip-values tests check the result.

## What to build

The selection reaches prompt text through the existing chips (Q10, Q11, Q22).

- The Chip Scene takes an optional selection, as a per-turn value like activated lore.
- The Entities, Location and Dictionary chips gain a `selected` scope:
  - Entities: Full blocks, Summary blocks and the Name Only list, each block with its here mark ("not here" for an absent record).
  - Location: the current location in full, and each selected other location as a summary marked not here.
  - Dictionary: the selected lore entries.
- With no selection, each `selected` scope renders the scope it replaces: here, sublocations, reachable, known, and keyword lore. The worst turn equals today's.
- The chip editor offers the new scope like the others, with Chip Options rows that apply.

## Acceptance criteria

- [x] Chip-values tests: a scene with a selection renders each tier and the here mark; a scene without one renders today's scopes byte-equal. `the selected scopes` in `chipValues.test.ts`; per Q29 and Q31 each fallback part is today's render plus the not-here mark, and Location's outer places are summaries.
- [x] Each guard is proved to bite. 13 mutations (marks, tiers, fallback parts, Known, location and lore selection, relationship lines, outer summaries, a shipped `selected` token) each turned the chip tests red.
- [x] Every default prompt renders unchanged: no default preset uses the new scope yet. `corpusRendered.test.ts` snapshot unchanged, and it now fails on any shipped `selected` token.
- [x] The scope appears in the chip editor's palette and its Chip Options, checked in the dev-router frame `.scratch/frames/selected-scope.png`, dark theme, 1280 wide. Frame shows Selected in the Scope picker with every Entities row live and the fallback's "Not here" lines.

## Landed

**Not verified**
- None.

**For you**
- The help copy for the three Selected options, in Chip Options → Scope (`src/i18n/locales/en/game.json`, `locationScope`, `entityScope`, `dictionary`). The de, es and ru strings are left for the release's translation drafts.
- The fallback with Content Full on `<ENTITIES|selected>` sends full outer entities, which today's narration sends as summaries for Reachable and Known (Q29 keeps the token's axes). Look at it when the Experimental preset places the chip: `.scratch/context-selection-02/frames/selected-scope.png`.
