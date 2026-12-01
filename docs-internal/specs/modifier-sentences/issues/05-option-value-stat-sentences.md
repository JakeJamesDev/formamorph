# 05: Option Value Stat Sentences

Status: ready-for-human
Blocked by: 01, 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Model rationale: plugs ticket 01's sentence row into the Option value editor; the stored shape stays.

## What to build

An Option value's Stat Changes read as ticket 01's stat sentences, with no When token. The stat token shows the stat's owner with the stat. The stored shape (a stat change with an owner) does not change.

## Acceptance criteria

- [x] Each Stat Change reads as a stat sentence that names the owner and the stat (final copy per the Writing Guide), and "Add a modifier…" adds a stat row. Tests "reads each stat change as a sentence…" and "adds a Starting row on one click…"; DOM read on `fixture=options` ("Modify Warmth Regen by +2."). Wording follows the spec's Ticket 05 rulings; no separate copy-sweep run.
- [x] Rows written back keep their stored shape and owner. Tests "keeps each row's stored shape and owner on write-back" (ownerId, interval, absent type) and "moves a row between a global stat and an entity's…".
- [x] Option value stat rows tests cover the above, with a guard proved to bite. Three mutations (absent type written as starting, `fields` mapping dropped, stale ownerId kept on a global pick) each turned a distinct test red.
- [x] World-Editor-Options follows. "How to Make an Option Change Stats" names Add a modifier… and the sentence forms.
- [x] Changelog fragment written. `docs-internal/changelog.d/modifier-sentences-05.md`.

## Landed

**Not verified**

- None. The facet popover frame was caught mid-animation in the browser pane; the trigger width fit was measured by DOM read (one line, inside the popover padding).

**For you**

- The Option sentences and token popovers on a real world's Options tab, both themes (`#dev?modal=worldEditor&tab=options&fixture=options`, frame `.scratch/modifier-sentences-05/frames/option-stat-sentences.png`).

**Notes**

- `ModifierSentence` gained two optional props: `facets` (a `FacetSet`: labels and trigger width) and `fields` (stored field names for history frames). `FacetSelect` takes the same `FacetSet`.
- `StatRowsEditor.tsx` lost its unused row-list component; `StatRowSelect` stays for the trait panel (ticket 04). The file name now outlives its contents; a rename is left to whoever next owns it.
- A new row stores `type: 'starting'` (the old editor made Min). A row whose stat is gone reads "a stat", as item rows do.
