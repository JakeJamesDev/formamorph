# 06: Settings

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** in the modals folder, the files whose names start with `Settings`, `settings`, `Endpoint`, `TextEndpoint`, `Tool`, `Preset`, `LocalModel`, `Cuda`, `Capability`, `Hosted`, `ModelDetails`, `RequestAnatomy` or `CharacterMentionsRows`, the files that end in `SettingsSection`, and the files that end in `Guide`.

The settings copy lives partly in plain copy modules. They move as whole sentences; a key is never built at runtime.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. Guard line on, lint clean; every added key is read by a selector; a script matched each new catalog sentence against the base sources (15 misses, each a plural or join checked by hand); the spec review compared all 442 settings-copy leaves old vs new.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. `npx eslint` on the owned globs: 0 errors; the gate's changed-file lint passed.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. JSX text (`PresetNameDialog`), expression (`LocalModelModal`), prop (`LocalModelPanel`), handler (`SettingsModal` toast), plain module (`settingsCopy`): each failed and was restored.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. Area, catalog and Formaquestion tests: 2,038 of 2,039 green in one 162-file run; the one red, a `FormaquestionMascotTab` animation-timing row, passed 110/110 alone. Edits listed below are renames only.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx` green.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner. Below.
- [x] The guide gains each pattern this area needed and did not find there. `src/i18n/README.md`: namespace follows render site, a table of copy, a label a prompt also reads, `<Trans>` tags, the `value` key.

For you: open Settings and read each tab once. Every label, hint and tooltip must read as before.

## Landed

**Not verified**

- Nothing left unticked. No live Settings read in the preview; the tests and the equality checks stand in for it.

**For you**

- For you: open Settings and read each tab once. Every label, hint and tooltip must read as before.
- Open the World Editor's Tools tab, the main menu's model details and the CUDA notice: these read `game`, so they show text before the Settings namespace loads.

**Report**

- **Strings moved:** 697 `settings` keys and 245 `game` keys.
  - `settings`: the copy tables (`copy` 323, `options` 26, `confirms` 14, `buttons` 16, `reasoningEffortHelp` 8, the notes 10), `tabs`/`endpointTabs` 9, `settingsModal` 66, `localModelModal` 77, `localModelPanel` 40, `outputSettingsSection` 31, `textEndpointEditor` 20, `comfyWorkflowGuide` 16, `presetShareDialogs` 16, `displaySettingsSection` 9, `requestAnatomyPanel` 7, `presetNameDialog` 4, `presetOverviewPanel` 3, `endpointRouteField` 1, `presetOptionName` 1.
  - `game` (files that render outside the Settings gate): `toolEditor` 76, `toolsTab` 38, `toolTryIt` 16, `imageSetupGuide` 23, `cudaEngineRow` 22, `modelDetailsPanel` 20, `settingsCopy` 18, `llmSetupGuide` 16, `endpointReachabilityBadge` 7, `modelDetailsModal` 3, `hostedBreakdown` 3, `characterMentionsRows` 3. `HostedPresetStatus` shows only another lib's text (below).
- **API change (ruling 3):** `SETTINGS_COPY`, `SETTINGS_BUTTONS`, `SETTINGS_NOTES`, `SETTINGS_CONFIRMS`, `SETTINGS_OPTIONS`, `REASONING_NOTES`, `TOOLS_NOTES`, `CAPABILITY_RECHECK`, `REASONING_EFFORT_HELP` became `settingsCopy()` and so on, same shape, each text field a getter. Ticket 07 was told the exact rename.
- **Edits in files another ticket owns** (mechanical rename, no text moved): `PromptOptionFields.tsx`, `ReasoningSwitch.tsx` (07), `FormaquestionSettings.tsx` (17), `LandingPulseReference.tsx`, `useLocalSettingsSource.ts`, `DesignSystemShowcase.tsx` (dev-only).
- **Tests edited, with reason:** rename to the call form only: `settingsCopy.test.ts`, `Formaquestion.reasoning.test.tsx`, `PromptOptionFields.reasoning.test.tsx`, `SettingsModal.outputReasoning`, `.promptAttachments`, `.promptOptions`, `.reasoning`, `.stripLinksAndImages` tests, `openChatWorld.test.ts`, `DesignSystemShowcase.test.tsx`. New: `settingsTabs.test.ts` (ruling 2, each tab's English catalog name equals its fixed label; mutation-tested). `eslint.literal-guard.test.ts`: three rows for the `value` key (mutation-tested).
- **Guard exemptions added:** `value` in `DEVELOPER_PROPERTIES` (option ids; mirrors the `value` attribute; a `label` beside it still fails). Disables, each with a reason: Select sentinels and ids (`SettingsModal`, `TextEndpointEditor`, `EndpointRouteField`), the tab `group` ids in `settingsTabs.ts`, ToolEditor's typed id arrays and a tab id, copyable command and config snippets in `ImageSetupGuide`, the `FMPRESET1:` prefix, the `Formamorph AI` product name, a JSON sample placeholder, `step="any"`, sampler-id placeholders, dev fixtures, and `exhaustive-deps` disables for `i18n.language` in label `useMemo`s.
- **Default names moved (Q8):** the duplicate names `{{name}} (copy)` for prompt presets, image presets (`settingsModal.presetCopyName`) and text endpoints (`textEndpointEditor.copyName`); the `{{label}} Prompt`/`Message` names read at creation; the unnamed model export file name (`modelDetailsModal.defaultFileName`, a download name).
- **Q7 splits:** Settings and Endpoints tab labels stay `fixedEnglish` for the surface labels (ruling 2). ToolEditor's Add Outline headings (`Purpose:` …) stay `fixedEnglish` because the AI reads the tool description; the placeholder reads `game.toolEditor.outlinePlaceholder`, so a translated build shows translated headings in the placeholder and inserts English ones. The reply hint quotes `DEFAULT_REPLY` as the AI gets it.
- **Copy faults:**
  - `settings:localModelModal.moveDescription_one` — "{{count, number}} model ({{size}}) are in your old download folder. …" — verb does not agree.
  - `settings:localModelPanel.gpuLayers_one` — "{{count, number}} layers" — no singular.
  - `settings:textEndpointEditor.maxOutputCap_one` — "Up to {{count, number}} tokens" — no singular.
  - `settings:settingsModal.recreatesDeletedWorlds_one` — "Re-creates {{count, number}} deleted bundled world at their latest version." — "their" with one world.
  - `settings:localModelModal.title` — "Local model" — sentence case in a title.
  - `settings:presetOptionName.supporterPreset` — "Supporter preset" — sentence case, if it falls under Title Case.
  - `settings:settingsModal.resetPromptPresetConfirm`, `resetImagePresetConfirm`, `deletePresetConfirm`, `settings:textEndpointEditor.resetPresetConfirm`, `deletePresetConfirm`, `game:endpointReachabilityBadge.reachableNoModelNamed` — straight quotes around a name.
  - `settings:settingsModal.tagPromptHint` — "The<subject>Subject</subject>chip …" — no spaces; the span's margin spaces it on screen.
  - `game:toolEditor.fixesToSave` — "{{fixes}} to save" over items lowered with an English-only `lowerFirst`.
  - `game:toolsTab.callLimitHintWithMax` — "Takes up to {{max, number}} calls." — not plural-aware.
  - `game:toolsTab.paramType`, `paramTypeOptional` — " · {{type}}" — shows the raw type id, not its label.
- **Text that stayed English, with its owner:**
  - `src/lib/localModels.ts` (20): `formatModelSize()`, `formatDownloads()` (`game`/`settings` `downloads` sentence gets "1.2K"), `formatReleased()`, `VRAM_TIERS`, model names and notes.
  - `src/lib/promptGroups.ts` (21): `PROMPT_LABELS`, `SURFACE_LABELS`, `HUB_LABEL`, `OVERVIEW_LABEL`, `PROMPT_DESCRIPTIONS`, `REQUEST_LABELS` (ToolsTab's offer options read it at module load; that list needs to become per-render when it moves).
  - `src/components/modals/toolsView.ts` (07): `TOOL_EDIT_TABS` labels and `toolSummary`. ToolEditor's fix footer now reads 07's `toolEditTabLabel(tab)` (wired on this ticket's rebase).
  - `src/contexts/settingsDefaults.ts` (22): `CONTINUE_CHOICE_MODES`, `NARRATION_LAYOUTS`, `LOCAL_CACHE_TYPES`, `LOCAL_CONTEXT_OVERFLOW_POLICIES` labels.
  - `src/lib/` (19 to 21): `extraParams.ts` errors, `languages.ts` `COMMON_LANGUAGES`, `settingsMode.ts`, `imagePrompt.ts` `SUBJECT_GUIDANCE`, `imageGen/novelai` labels, `imageGen/invokeai` messages, `imageOptim` `formatBytes()`, `hostedAi/hostedCopy` (the whole `HostedPresetStatus` line), `breakdownRollup.ts` group labels, `tools/toolPack` warnings, `toolSchema`, `toolValidation`, `worldToolTry`, `promptPresetShare` errors, `anatomyPreview` captions.
  - `SamplerControl.tsx` (07): the `Endpoint Override`/`Endpoint Default` fallback labels are a literal union it renders.
  - `UpdateRequiredDialog` (07): builds its sentence around the `feature` noun.
  - Messages from the Electron main process and the coref download errors: shown as sent.
- **Known limits:**
  - `PromptOptionFields`, `ReasoningSwitch` (07) and `FormaquestionSettings` (17) show settings copy without their own `useTranslation`; they re-render with their parents today. Their owners add it when they move.
  - The dev-only design-system showcase renders the Display and Output sections with no `settings` gate, so it can show raw keys for a moment.
