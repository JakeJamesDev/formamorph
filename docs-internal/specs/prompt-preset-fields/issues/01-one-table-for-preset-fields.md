# 01: One Table for Preset Fields

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The stored preset and the shared file keep their shape, the spec's kinds table settles every field and action, and the settings context tests check the result.

**What to build:** one table that states what a **Prompt Preset** holds, and the actions that read it: duplicate, add, replace, and the read and write of a shared preset (spec: Q1 to Q5, Q8, Q14; The table, Actions, Sharing).

For the player, a duplicate keeps everything except the community link. **Add New Preset…** in Settings starts from Default. A listing update and an import with Overwrite keep each prompt's endpoint. An overwrite with tuning unchecked keeps the tuning the preset has.

**Shared pieces this ticket owns:** the table module, and the edited mark that compares shared fields only. Tickets 02 and 03 build on both.

- [x] One table covers every stored field of a Prompt Preset except its id. Each row gives the kind and states shared or local. A field without a row fails the typecheck, checked in the test style the repo uses for type guards. *Checked: `PRESET_FIELDS` in `presetFields.ts`; type guard in `presetFields.test.ts`, typecheck gate.*
- [x] No action keeps its own list of preset fields. The list of fields keyed by request type reads the table too. *Checked: by code review; `requestKeyedFields()` reads the table.*
- [x] A duplicate of a preset with every field set equals its original, apart from id, name and link. The fixture is typed as a complete preset, so a new field makes it fail to compile. *Checked: `SettingsContext.presetFields.test.tsx` "duplicates every field…", fixture `COMPLETE_PRESET`.*
- [x] Each prompt of a duplicate resolves to the same endpoint as in the original. *Checked: same test.*
- [x] A duplicate of a built-in takes its text, its style and its current Tool switches. Duplicate & Edit gives the same result as Duplicate. *Checked: `SettingsContext.presetFields.test.tsx` "duplicates a built-in…"; Duplicate & Edit calls the same function in `SettingsModal`.*
- [x] **Add New Preset…** in Settings gives the same result as a duplicate of Default under the typed name, while another preset is active and while one is pinned. The new preset becomes the pin where one is set, as today. *Checked: `SettingsContext.presetFields.test.tsx` "adds a new preset…", pinned and not pinned.*
- [x] The text and image endpoint headers still copy the active preset. *Checked: their code is unchanged; `SettingsModal.imageEndpointHeader.test.tsx`.*
- [x] A listing update and an overwrite keep the id and the Endpoint Routing, and replace the rest as the kinds table states. The update sets the link, and the overwrite drops it. *Checked: `SettingsContext.presetFields.test.tsx` listing update and overwrite cases.*
- [x] An overwrite is tested with tuning included, with tuning not included, and with tuning absent from the file. *Checked: `SettingsContext.presetFields.test.tsx` three "an overwrite…" cases.*
- [x] An overwrite with no Overview and no Tool switches in the file removes both. *Checked: asserted in the same three cases.*
- [x] A listing update of a preset that is not active leaves the selection alone. An import still selects its result. *Checked: `SettingsContext.presetFields.test.tsx` listing update; `SettingsModal.presetHeader.test.tsx` "selects the preset that an import overwrote" (fails without the selection call).*
- [x] An import as a new preset has no Endpoint Routing. *Checked: `SettingsContext.presetFields.test.tsx` "an import as a new preset has no routing".*
- [x] The edited mark compares the shared fields only, read from the table. An absent map equals an empty map, and an absent Overview equals one with no content. A change to Endpoint Routing alone leaves a linked preset unedited. *Checked: `SettingsContext.presetFields.test.tsx` edited mark cases; `promptPresets.test.ts` markEdited cases.*
- [x] One test pins the exact list of shared fields. The guard tests for routing and the link stay. Files and codes from earlier releases still import. *Checked: `promptPresetShare.test.ts` "shares exactly these fields…", routing and legacy cases.*
- [x] The shared file format does not change: no field is added, removed or renamed, and the format number stays. *Checked: `SharedFieldCheck` typecheck; shared types closure snapshot unchanged.*
- [x] The help pages on prompts and community updates say that a new preset starts from Default and that an update keeps each prompt's endpoint. *Checked: `docs/Prompts.md`, `docs/Community-Creations.md`.*
- [x] Changelog fragment `docs-internal/changelog.d/prompt-preset-fields-01.md` covers the lost settings on duplicate, update and overwrite. *Checked: file present.*

Out of this ticket: when the tuning checkbox shows and what it says (02). Until 02 lands, an overwrite by a file with no tuning clears the tuning without a checkbox, as today. Reset does not change here (03), and neither does Formaquestion (04).

For you: duplicate a preset that has its own temperature and its own endpoint on a prompt. The copy should show both in that prompt's Options.

## Landed

One table in `src/lib/presetFields.ts` now states every preset field. Duplicate, add, replace and the shared file read it.

**Not verified**

- I did not check the app in a preview. The UI change is wiring only.
- `hasTuning` in `PresetShareDialogs.tsx` still lists fields by hand and omits `reasoningBudget`. Ticket 02 owns the checkbox.

**For you**

- Duplicate a preset that has its own temperature and its own endpoint on a prompt. The copy should show both in that prompt's Options.
