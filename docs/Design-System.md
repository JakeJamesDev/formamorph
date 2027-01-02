# Formamorph Design System

This guide and the live showcase are the visual authority for Formamorph. They document approved patterns; they do not authorize an app-wide redesign.

> **Open the live reference:** run the development app, then open `#dev?modal=designSystem` or call `window.__fmDev.goto(undefined, { modal: 'designSystem' })`.

The showcase uses production components and local demonstration state. It does not save preferences or call an endpoint, and its lazy route is excluded from production builds.

## Visual foundations

Use semantic values from the app. Do not sample colors from screenshots; HDR and display processing can change them.

| Foundation | Approved source | Use |
| --- | --- | --- |
| Color | [`src/index.css`](../src/index.css) | Use `background`, `foreground`, `card`, `muted`, `accent`, `border`, `input`, `ring`, and semantic status tokens. Palettes override every value except the semantic status tokens, which come from the base light and dark blocks and stay constant across palettes. |
| Typography | [`tailwind.config.js`](../tailwind.config.js) and [`typography.tsx`](../src/components/ui/typography.tsx) | Choose the role: `hero` or `banner` (over a full-screen image only), `display`, `heading`, `title`, `body`, `label`, `helper`, or `meta`. Use `Hint`, `FieldError`, `SectionTitle`, and `Meta` for secondary text. |
| Font | [`src/index.css`](../src/index.css) defines `--app-font`, [`SettingsContext.tsx`](../src/contexts/SettingsContext.tsx) sets it, and [`tailwind.config.js`](../tailwind.config.js) puts it in the sans stack. The font registry stays in [`settingsDefaults.ts`](../src/contexts/settingsDefaults.ts). | Inherit `--app-font`. Production font choices and per-font tuning remain authoritative. |
| Borders and radius | [`src/index.css`](../src/index.css) | Use `border`, `input`, and `--radius`; use `h-hairline` or `w-hairline` for dividers. |
| Spacing | Production component classes | Compose the existing 4-unit rhythm: 1rem between rows and 1.5rem between sections in settings surfaces. |
| Focus | Production controls in [`src/components/ui`](../src/components/ui) | Keep the shared two-pixel inset `ring` treatment. Do not replace it with a palette-specific outline. |
| Element icons | [`src/lib/elementIcons.ts`](../src/lib/elementIcons.ts) | Read the icon for a world element type from `ELEMENT_ICONS`. Never import it from `lucide-react`. One type wears one icon on every surface. The `formamorph/element-icon-import` lint rule fails on a direct import of a mapped icon. |

Cards use `card` rather than inventing a second panel color. Destructive, success, warning, and information states keep their semantic colors across palettes.

## Rule: The Same Spot Keeps Doing What the User Expects

Judge each control by its job. Some controls exist to change the layout, and the user expects things to move when they click one. For the rest, a second click in the same place should repeat the action on the next item, undo it, or do nothing.

| Control | A second click means | So the layout |
|---|---|---|
| **Next**, **+**, or **Delete** in a list | Do it again, to the next one | Puts the next one's button under the cursor. Rows in a list with **Delete** share one height. |
| Checkbox, star | Undo it | Keeps that same control under the cursor |
| **Send**, **Confirm**, **Buy** | Nothing, it was an accident | Puts no different action there |
| Collapsible header, **Regenerate** | Depends on what the click changed | May move, the control included. Add no gaps or reserved space to hold it still. |

- ⏳ **Changes the user didn't cause:** a page load, a live list, or a finished download never moves a control the user could be about to click. Keep the space of anything that comes and goes. In a Settings row, a download's progress, error, and **Retry** take the place of the description, at the height of its tallest text.
- 🎯 **Choices the user steps through:** tiles, tabs, and segmented options stay put when one is selected. The content under them can change height.
- 🖼️ **Example:** the image gallery. The framed picture's actions sit over the frame, and its name row stays on every slot, disabled on the empty one. The tile strip under it never moves.
- ⚖️ **Exception:** the [Collapsing Segmented Control](#pattern-collapsing-segmented-control)'s middle step, where only the selected segment keeps its label, stays as it is.

## Pattern: Aligned Settings Stack

**Purpose:** Make a mixed settings form easy to scan while giving controls most of the horizontal space.

**Density:** Comfortable. Sections have 1.5rem between them; rows within a section have 1rem. Controls keep their production heights and typography roles.

### Composition

- Group related rows with a small uppercase section title and a hairline divider.
- At `sm` and wider, use a 1:3 label/control grid. Right-align labels and keep controls left-aligned.
- Below `sm`, stack the label above the control and left-align both.
- Put a short description below its control or beside a checkbox. Keep necessary detail behind the information control.
- Use several suitable widget types. Do not convert every setting into the same control for visual uniformity.
- Use the responsive option switcher for mutually exclusive choices: segmented options at `sm` and wider, a select below `sm`.
- Use the two-ended slider where one amount divides between two choices. Name both choices above the track, each with its count. The thumb divides the track, and each side is as long as its share. The left side and its label take the theme's quote color, and the right side takes the text color, so both stay readable in every theme. The thumb stops where a side has a minimum.
- A slider whose value starts a download reports it when the drag ends, never during it.
- Inside a dense control, a short pick-many set can use the [segmented multi-select](#pattern-segmented-multi-select). A long or grouped one uses the [grouped pick list](#pattern-grouped-pick-list-in-a-chip).
- Keep long values inside the control column. A select whose options are app text sizes its trigger to the widest option; one whose options are player content truncates.

### Production mapping

| Need | Component |
| --- | --- |
| Section heading and divider | `Section` in [`SettingsRows.tsx`](../src/components/SettingsRows.tsx) |
| Section heading with a help button | `SectionHeading` in [`SettingsRows.tsx`](../src/components/SettingsRows.tsx), as in `EntityListSection` |
| Label/control alignment | `Row` and `RowLabel` in [`SettingsRows.tsx`](../src/components/SettingsRows.tsx) |
| Checkbox plus description | `CheckRow` in [`SettingsRows.tsx`](../src/components/SettingsRows.tsx) |
| Description that changes to other text, progress, or an error: a line that keeps its height | `HeldLine` in [`SettingsRows.tsx`](../src/components/SettingsRows.tsx), as in [`ModelHint.tsx`](../src/components/modals/ModelHint.tsx) |
| A file the app downloads to the device | `DownloadRow`; see [Pattern: Download Row](#pattern-download-row) |
| Progress of everything that downloads, beside other buttons | `DownloadsCircle`; see [Pattern: Downloads Circle](#pattern-downloads-circle) |
| Segmented desktop / select mobile | `OptionSwitcher` in [`SettingsRows.tsx`](../src/components/SettingsRows.tsx) |
| Number with a minimum and a maximum: a slider plus its current value | `ValueSlider` in [`SettingsRows.tsx`](../src/components/SettingsRows.tsx) |
| One amount divided between two choices: a slider with a named count at each end | `PrioritySlider` in [`PrioritySlider.tsx`](../src/components/modals/PrioritySlider.tsx), on `Slider` with `divided` |
| Number with no maximum that can be off: a checkbox plus its limit | `LimitRow` in [`SettingsRows.tsx`](../src/components/SettingsRows.tsx) |
| Optional detail | `HintInfo` in [`SettingsRows.tsx`](../src/components/SettingsRows.tsx); in an editor panel, `InfoLabel` in [`InfoLabel.tsx`](../src/components/editor/InfoLabel.tsx) sets it beside the field's label |
| Inputs and choices | `Input`, `Checkbox`, `Slider`, `Select`, and `ToggleGroup` in [`src/components/ui`](../src/components/ui) |
| Color | `ColorPicker` in [`color-picker.tsx`](../src/components/ui/color-picker.tsx); see [Pattern: Color Picker](#pattern-color-picker) |
| Color from a fixed set | `QuoteColorPicker` in [`QuoteColorPicker.tsx`](../src/components/editor/QuoteColorPicker.tsx); see [Pattern: Dot Grid](#pattern-dot-grid) |
| Display tab body | `DisplaySettingsSection` in [`DisplaySettingsSection.tsx`](../src/components/modals/DisplaySettingsSection.tsx) |
| Output tab body | `OutputSettingsSection` in [`OutputSettingsSection.tsx`](../src/components/modals/OutputSettingsSection.tsx) |
| What a section reads and writes | `SettingsSource` in [`settingsSource.ts`](../src/components/modals/settingsSource.ts) |
| Simple/Advanced picker | `ModeSelect` in [`mode-select.tsx`](../src/components/ui/mode-select.tsx); see [Pattern: Mode Select](#pattern-mode-select) |

### State reference

| State | Treatment |
| --- | --- |
| Default | Show a valid initial value with the normal border and text roles. |
| Selected | Use the production selected fill, foreground, and shadow. Do not add a second selection mark unless the control already has one. |
| Disabled | Keep the value readable, reduce opacity, and explain why it is unavailable when the reason is not evident. |
| Focus | Use the shared visible focus ring. Keyboard focus must not rely on hover. |
| Validation | Set `aria-invalid`, connect the message with `aria-describedby`, and use `FieldError`. |
| Overflow | Constrain the control column and preserve the full value through its menu, title, or detail view. |

The live Settings reference renders the production Display and Output sections and the Mode Select. A local source built from the settings defaults backs them, so a change writes no settings and no theme. Where Settings would save a theme or load the embedding model, the reference writes a status line. The Live Sample shows the reference theme, palette, and font in its own block. The Control States card shows all six states.
Open `#dev?modal=designSystem&tab=settings`.

### Writing review

- Section, row, hint, and mode copy comes from the production components, so the reference and Settings cannot drift. Reuse does not certify that copy as fully ASD-STE100 compliant.
- **Unverified:** the card descriptions, the Live Sample description, and the three status lines have terminology review only; vocabulary and grammar evidence is not recorded.

## Pattern: Color Picker

`ColorPicker` is the one color control. A swatch button shows the color and its hex code. It opens a square, a hue bar, and a hex field. The popover is modal, so it works inside a dialog.

- 🎨 **Commit path.** A drag sends one change per frame and a final one on release. A typed hex sends one change. Each goes to the host as one change.
- 💧 **Eyedropper.** A **Pick From Screen** button sits beside the hex field when the browser has the native `EyeDropper` interface. It is absent elsewhere, and nothing replaces it. One pick is one change. A canceled pick changes nothing and shows no error. The popover stays open through the pick.
- 🔌 **No game dependency.** The picker takes optional `onPickStart` and `onPickEnd` callbacks. The Avatar viewers use them to hold the Avatar still while it is sampled.

The **Control States** card in the showcase shows it. Open `#dev?modal=designSystem&tab=settings`. The eyedropper button shows there in a browser that has the interface.

## Pattern: Dot Grid

**Purpose:** Pick one color from a fixed set, and compare all of them at a glance. An entity's **Quote Color** uses it.

Use [`QuoteColorPicker`](../src/components/editor/QuoteColorPicker.tsx). Use `ColorPicker` for a free color.

### Composition

- 🎛️ **Trigger.** It shows the dot and the picked name in its color. A checker dot stands for **Auto**.
- 🔘 **Popover.** **Auto** sits on top, then the dots by hue in rows of eight, then a sample quote line.
- 👀 **Sample.** The quote takes the color of the dot under the pointer or with keyboard focus, else the current pick. **Auto** has no one color, so its line is the word **Auto** in plain text. The line keeps one height.
- ✅ **A pick closes the popover.** The trigger then shows the sample on touch screens.

### Keyboard and focus

- The dots are one `grid` with one tab stop. Each dot is a `gridcell` button with the color name.
- Arrow keys move by row and column, and stop at the edges.
- The popover opens with focus on the picked dot, or on **Auto**.

### States

| State | Treatment |
| --- | --- |
| Selected | A two-pixel ring in the text color around the dot. It stays visible under focus. |
| Hover | The accent fill behind the dot. |
| Focus | The accent fill and the shared inset focus ring. |

Open `#dev?modal=designSystem&tab=dot-grid`.

## Pattern: Mode Select

**Purpose:** Let a screen switch between Simple and Advanced, and say what each mode shows before the choice.

Use [`ModeSelect`](../src/components/ui/mode-select.tsx). Settings uses it, and so does the World Editor's desktop app bar with its own wording.

### Composition

- Keep one trigger width in both modes: at least 7.5rem, and as wide as the longer mode name, so the controls beside it never shift. It shows the mode's name only.
- Give each mode a second line in the list. The caller supplies the lines: Settings says "Just the essentials" and "Every setting".
- Show a small primary dot on the trigger's corner while Simple hides a setting that is off its default. The dot has an accessible name and a tooltip. The caller supplies both through `hiddenNotice`, and passes nothing when nothing is hidden.
- Forward the ref and every extra attribute to the trigger. Tutorial notes, tour anchors and Take Me There targets land on it.
- Keep the trigger in the same place in the tree when the dot appears. A remount drops keyboard focus.

### Production mapping

| Need | Component |
| --- | --- |
| The picker | `ModeSelect` in [`mode-select.tsx`](../src/components/ui/mode-select.tsx) |
| Settings copy and dot text | `SETTINGS_MODE_DESCRIPTIONS` and `SETTINGS_HIDDEN_NOTICE` in [`settingsMode.ts`](../src/lib/settingsMode.ts) |
| World Editor copy and dot text | `EDITOR_MODE_DESCRIPTIONS` and `EDITOR_HIDDEN_NOTICE` in [`editorMode.ts`](../src/lib/editorMode.ts) |
| Live reference | The mode select in the Settings reference at `#dev?modal=designSystem&tab=settings` |

### State reference

| State | Treatment |
| --- | --- |
| Default | The trigger shows the current mode. |
| Open | The list shows both modes with their lines and a check on the current one. |
| Hidden settings | The dot shows on the trigger while Simple hides a setting that is off its default. |
| Focus | The shared inset ring. |

## Pattern: Focused Markdown Authoring

**Purpose:** Keep long-form source editing dense while making the rendered result one clear switch away.

**Density:** Compact controls, comfortable content. Toolbar buttons use the production 1.75rem control height and one-unit gaps; the editor uses the `label` text role (0.875rem, 1.25rem line height) with 0.75rem horizontal and 0.5rem vertical surface padding, plus a substantial scrollable work area.

### Composition

- Put the field label above the toolbar so the complete toolbar can use the control row.
- Keep common inline actions visible: bold, italic, strikethrough, inline code, and blockquote.
- Group highlight, heading, list, and insertion choices as split buttons. The face runs the current action; the chevron opens the group.
- Keep each split button visually joined, including its internal divider. Put the formatting group at the left and history at the row end; one hairline separates history from the view controls.
- Put Edit and Preview in one two-option selector. The selected view uses the shared active-tab treatment.
- Use realistic content that includes headings, links, emphasis, lists, tasks, quotes, tables, and code. Keep the editing area bounded so long prose demonstrates vertical overflow.
- Keep demonstration text in local component state. A reference editor must not save authored data or call an endpoint.

### Production mapping

| Need | Component |
| --- | --- |
| Editor, toolbar, history, fullscreen, and views | `PromptField` with `markdown` in [`PromptField.tsx`](../src/components/prompt/PromptField.tsx) |
| Markdown operations and selected-text ranges | [`markdownToolbar.ts`](../src/lib/markdownToolbar.ts) and [`promptFieldState.ts`](../src/components/prompt/promptFieldState.ts) |
| Rendered output | `MarkdownRenderer` in [`MarkdownRenderer.tsx`](../src/components/game/MarkdownRenderer.tsx) |
| Split-button dropdown | `Popover` in [`src/components/ui`](../src/components/ui) |
| Split button with one fixed action, such as a ✨ generate button | `ToolbarSplitButton` in [`ToolbarSplitButton.tsx`](../src/components/prompt/ToolbarSplitButton.tsx) |
| Edit/Preview selector | `Tabs` in [`src/components/ui`](../src/components/ui) |
| Tooltips and focus names | `Tip` in [`tooltip.tsx`](../src/components/ui/tooltip.tsx) |

### Split-button behavior

The face starts with the first action in its group. Choosing a dropdown item applies it and makes it the face's current action for the rest of that mounted editor session. Toolbar presses retain editor focus and selection, so formatting applies to the selected text and leaves the transformed range selected.

### Responsive behavior

At desktop widths, the toolbar stays compact and wraps only when its container requires it. A sufficiently wide full-screen editor can place Edit and Preview side by side. At mobile widths, controls wrap without horizontal page overflow; tapping the inline editing surface opens the production full-screen editor, where Edit and Preview become swipeable panes with position dots.

### State reference

| State | Treatment |
| --- | --- |
| Selected | Edit or Preview uses the shared active-tab fill and foreground. Text selection remains visible while a toolbar action runs. |
| Disabled | Formatting and history controls disable in Preview; undo and redo also disable when their stacks are empty. |
| Focus | Toolbar controls and tabs use the shared focus ring; the editable surface keeps its native caret and selection. |
| Overflow | The editor and preview scroll inside their bounded surface. Tables keep their own overflow behavior rather than widening the page. |

The live Markdown reference reuses the complete production editor. It demonstrates the compact groups, separators, split-button current actions, long-content overflow, local editing, and rendered preview without a showcase-only toolbar.

### Conditional prompt text

In prompt editors, a chip's prepend and append text appears inline with its exact spaces and line breaks. Show a highlighted `↵` only on otherwise empty affix lines, without adding it to the stored text. Highlight that text with the chip's color using `TINT_MARK_CLASS` and `tintMarkStyle` from [`previewTint.ts`](../src/lib/previewTint.ts), the same translucent treatment used in Preview. Preserve the surrounding text color. Do not add a section label or side rule.

The highlight and pill belong to one token. Selecting either opens the chip's options; editing Prepend or Append keeps focus in that input. Removing or dragging the chip includes its affixes. Spaces retain their spacing without a colored mark; newline markers use the affix highlight. The highlight's tooltip identifies the empty-value condition, and the options explain it on mobile. Read-only presets show the same text with disabled options.

Every prompt-variable chip offers a single-line **Header** above any Prepend/Append controls. Use the selected Format for a level-two Markdown heading, an uppercase Simple label, or paired XML tags. Keep raw Header text in the placement. Show generated boundaries with the same conditional highlight and chip options; move, copy, or remove the whole placement together.

Chips without body formatting show **Format** only while Header contains nonblank text. The first Header uses Simple, independent of the preset's style. Format changes the heading and wrappers while preserving the body. Clearing Header hides Format and remembers its selection through editing and sharing. Placeholder Chips keep their existing controls.

Consecutive headed chips share one authored line break. Automatic header spacing stays attached to its chip in Edit, with a `↵` marker on otherwise empty lines, and supplies section spacing in Preview and the AI request. Header, Prepend, Append, and XML closing tags remain visible in Edit. Removing a chip from a sequence removes its empty line. A Header adds one blank line between rendered sections; a chip without a Header adds no section spacing. Blank values and the exact `N/A` sentinel omit the whole headed section. Content and affix whitespace remain authored text.

Persona, Location and Entities use plain text for Name, including in Preview. Disable Format for Name only when Header is blank, through the shared read-only axis pattern. Clearing Header retains Format and affixes.

Open `#dev?modal=designSystem&tab=prompt-chips` for the production-backed [Prompt Chips reference](../src/components/design-system/PromptChipsReference.tsx). Its local sample covers Header, present and absent Persona values, and read-only editing without saving settings or calling a model.

### Missing chip warning

> 📝 **Proposal.** The layout was settled with the user in the Locked Prompt Chips spec (ruling Q10, mock screen 3). The user has not yet approved it in the showcase. Production already uses it, so approval is the next step.

A prompt that lacks a chip it needs shows one warning row below the editor. The row takes its height from the bottom of the editor, so the toolbar and the text stay where they are.

- ⚠️ **Text.** The warning icon and text from [Requirements](#pattern-requirements). It names the chip in bold and says what can go wrong.
- ➕ **Button.** An outline button, **Add** and the chip's name. It adds the chip where the built-in prompt has it, as one undo step.
- 🧱 **Several chips.** Each missing chip gets its own row, as in a world's own **Stats** prompt.
- 🚫 **Never blocks.** The prompt is saved and sent as written.

Use `MissingChipNotice` in [`MissingChipNotice.tsx`](../src/components/prompt/MissingChipNotice.tsx), passed to `PromptField` as `notice`. Open `#dev?modal=designSystem&tab=missing-chip` for the [Missing Chip reference](../src/components/design-system/MissingChipReference.tsx).

### Built-in Placeholder chips

Built-in Placeholders (**Persona Name**, **Entity Name**) keep the chip shape and accent. Each carries a leading `Sparkles` icon from [`BuiltinMark`](../src/components/prompt/BuiltinMark.tsx) in the palette, the `{` menu, and the field.

A blueprint chip keeps the chip shape and its placeholder's accent. It carries a leading `LayoutTemplate` icon, the Blueprint element icon, from [`BlueprintMark`](../src/components/prompt/BlueprintMark.tsx) in the same three places. `Link2` keeps the linked-copy meaning. The showcase's **Blueprint Chips** card shows it.

- The palette and the `{` menu list them first, under a quiet **Built-in** heading.
- A placed Built-in chip opens no Chip Options. Its tooltip says what it becomes.
- A palette chip that the focused field refuses stays in place, dimmed, so the strip doesn't reflow.

Preview reads each Built-in chip by one rule:

| Chip | Preview shows |
| --- | --- |
| **Entity Name** | The owning entity's name |
| **Entity Name**, blank owner name or no owner | Its label |
| **Persona Name** | Its label |

The Prompt Chips reference's placeholder palette sits over a sample entity, Oren, so it lists both Built-in chips. Its Entity Description field belongs to Oren, and its Preview shows Entity Name as Oren. Description and Notes are world text, so Entity Name stays dimmed while one of them holds focus.

### Shared chip insertion and movement

Drag a palette chip into an editable field to create one placement at the drop caret. Drag a placed chip within its field to move it, including its conditional text. Click insertion remains available at the remembered caret. Undo and Redo restore each committed operation.

| Palette | Eligible fields |
| --- | --- |
| World Editor Placeholders | Registered placeholder fields in the current panel, including unfocused and empty fields |
| Prompt toolbar | Its own prompt field and its offered prompt variables |

Both use the same drag image, insertion indicator, drop handling, and cleanup. Cancellation and unsupported drops preserve the document. Read-only fields and Preview reject edits; placed chips do not move between fields or token families.

The Prompt Chips reference includes production prompt and placeholder editors with local state. Use its empty Notes field to check palette targeting, and its Read-Only control to check protected states. Shared behavior lives in [the drag source](../src/components/prompt/chipDragSource.ts), [field registration](../src/components/prompt/ChipInsertTarget.tsx), and [drop handling](../src/components/prompt/ChipDrag.tsx). Both real screens run [the same browser contract](../e2e/chipInteraction.ts).

### Writing review

- The Built-in Placeholder chips Preview rule and the reference note use short active sentences and the guide's terms: entity, owner, label, Preview.
- “Entity Description” is a field label in title case. “Oren” and “Oren keeps the lamp lit.” are sample content and keep their own voice.
- **Unverified:** the rest of this pattern's copy predates this review and has terminology review only.

## Pattern: Image-Led Community Creation Cards

**Purpose:** Let readers scan community creations through their artwork while keeping the name, author, summary, social proof, and secondary actions easy to find.

**Density:** Compact. Artwork dominates the first impression; the details beneath it fit a description, one three-part count row, and up to two rows of tags before an overflow disclosure.

### Composition

- Keep the creation title and author on its thumbnail over the shared title scrim. A long title expands to three lines on hover and keeps its full value in a tooltip when clipped.
- Put a concise description below the art, then align likes, downloads, and comments across one row.
- Put tags after counts. Show two rows in the resting card and disclose the remainder on hover rather than making every card taller.
- Keep the contextual download control in the art’s top-right corner. Other secondary actions remain in their established contextual placements.
- Give entities and Avatars the split layout. Their art is tall, so it sits at 2:3 on the left and the text sits on the right. The title and author move to the top of the art, and the art’s actions move to its bottom-right corner. A split card is about twice as wide, so the Entity and Avatar grids show three per row on wide screens, two on medium screens and one on phones.
- Give an entity or Avatar with no image its Morph art (`EntityPlaceholderArt`): its first letter in goo, in a hue picked from its id. Never a gray box or an icon.
- Give an entity or Avatar listing that the server flags as a stand-in its Morph art too. The card never fetches or shows the stored file.
- Use controlled callbacks in the showcase. The reference never opens a listing, publishes, downloads, deletes, or changes a like outside its local state.

### Production mapping

| Need | Component |
| --- | --- |
| Frame, artwork, title scrim, author, and description | `WorldCardShell` in [`WorldCardShell.tsx`](../src/components/WorldCardShell.tsx) |
| Stacked or split layout per art aspect | `cardLayoutFor` in [`thumbAspect.ts`](../src/lib/thumbAspect.ts) |
| The same card in the library's detailed view | `WorldCardFace` in [`WorldCardFace.tsx`](../src/components/WorldCardFace.tsx) and `LibraryGroupTile` in [`LibraryGroupTile.tsx`](../src/components/library/LibraryGroupTile.tsx) |
| Art for an entity with no image or a flagged stand-in | `EntityPlaceholderArt` in [`EntityPlaceholderArt.tsx`](../src/components/EntityPlaceholderArt.tsx) |
| Community counts, tags, and contextual actions | `RemoteWorldCard` in [`RemoteWorldCard.tsx`](../src/components/community/RemoteWorldCard.tsx) |
| Favorite selection and pending state | `LikeButton` in [`LikeButton.tsx`](../src/components/community/LikeButton.tsx) |
| Tag density and overflow | `CardTags` in [`WorldDetails.tsx`](../src/components/WorldDetails.tsx) |

### Responsive behavior

At desktop widths, cards form a two-column reference grid. At narrower widths they stack at one column while preserving the image-first order, count row, wrapping tags, and minimum touch targets. Title expansion and image actions retain keyboard access; a focused image action becomes visible with the shared focus ring even without hover.

### State reference

| State | Treatment |
| --- | --- |
| Selected | A liked creation uses the production filled heart and pressed state. Selecting a card reports the local selected listing. |
| Disabled | A pending favorite callback disables the production heart until the local callback completes. |
| Focus | Thumbnail actions reveal on keyboard focus and use the shared ring. |
| Overflow | Titles clamp in the resting card and expand up to three lines on hover; a tooltip preserves clipped titles. Long author names truncate inside the art. Tags disclose after two rows. |
| Loading | The Entity and Avatar grids load with split-card skeletons, so it keeps its shape when the listings arrive. |
| Action | The update action and favorite callback report local outcomes only. |
| Hidden count | A contest entry's count shows as a dash until staff announce the winners. The heart stays pressable, and a tooltip says when the likes will show. |
| Private count | The author and staff see the number, with a tooltip that says only they see it. |

The live Community cards reference uses the production card and shell with neutral, controlled fixtures. It covers long titles, descriptions, tags, counts, selected likes, pending actions, keyboard focus, and update affordances without touching community data. The Like Counts row shows a public, a private, and a hidden count, and a hidden count that stays pressable. One Avatar card shows the split layout. Another Avatar card is a flagged stand-in and shows Morph art. Two entity cards show Morph art: one has no image, and one is a flagged stand-in with a stored thumbnail.

### Writing review

- The flagged stand-in line in Composition and the reference description use short active sentences and the guide's terms: entity, Morph art, stand-in.
- The stand-in fixture's name, description, and tags are sample content and keep their own voice.
- **Unverified:** the rest of this section's copy predates this review and has terminology review only.

## Pattern: Compact Find Utility Bar

**Purpose:** Search and replace across a structured editor without taking over the editing workspace.

**Density:** Compact. The bar has two layouts. The floating bar keeps its search, options, counter, navigation, and close actions on one row, and replace expands beneath search. The docked field holds search, counter, navigation, and an expand button in one 32px row in an app bar. Neither layout changes the surrounding editor layout.

### Composition

- Place the bar over the upper-left of a bounded editor workspace. Keep enough document context visible to show which field receives the current match.
- Join Match Case and Match Whole Word to the search input. Their pressed fills show option state without adding separate labels to the row.
- While a box holds text, show its clear X after any cell whose width changes with the text, and before fixed cells. In the floating bar it sits before the match toggles and the mode swap; in the docked field it follows the badge and the counter and precedes the match navigation. Find's X is **Clear Search**; the text Replace box's X is **Clear Replace**. Clearing keeps the bar open and its layout as it is.
- Keep Previous Match, Next Match, and Close Find as separate actions. Do not combine navigation into one split control.
- Put replacement in an expandable second row. Align its input with search and keep Replace and Replace All together at the row end.
- Show the match position and total beside navigation at desktop widths. Move the counter below the controls on narrow screens so the search input keeps useful width.
- Show the current tab, item, and field as a compact breadcrumb when room permits. The editor itself remains the visible source of truth for replacement results.
- Confirm Replace All before changing text. Keep the result notice factual and based on the completed action.

**Docked layout** (the World Editor's desktop app bar):

- The field holds a search icon, the input, the counter, Previous Match and Next Match as cells, and **Show options and replace** as the last cell. It searches as you type.
- An option that is on shows as its icon in the field, in a tinted button before the counter. Selecting it expands the bar.
- Expanding grows the full bar over the header from the field's position: 36rem wide, centered on the field, with its search input where the field was. The field's slot keeps its width and height, so the header never reflows.
- The expanded bar always shows the replace row and the current-field breadcrumb. Its disclosure is **Collapse to search**, and its close action is **Close Search**.
- The query and the options carry across expand and collapse.

### Production mapping

| Need | Component |
| --- | --- |
| Search, options, navigation, replacement, and confirmation | `EditorFindBar` in [`EditorFindBar.tsx`](../src/components/editor/EditorFindBar.tsx) |
| Search targets, matching, text splices, and grouped writes | [`worldSearch.ts`](../src/lib/worldSearch.ts) |
| Field and Chip reveal in the authored editor | [`editorFieldFocus.ts`](../src/lib/editorFieldFocus.ts) |
| Production host, keyboard shortcuts, and expanded state | `WorldEditor` in [`WorldEditor.tsx`](../src/views/WorldEditor.tsx) |
| The docked field's app bar | `SurfaceAppBar` in [`SurfaceAppBar.tsx`](../src/components/SurfaceAppBar.tsx) |
| Isolated interactive reference | `FindBarReference` in [`FindBarReference.tsx`](../src/components/design-system/FindBarReference.tsx) |

### Keyboard and focus behavior

On mobile, the production editor opens Find with Ctrl+F and Find and Replace with Ctrl+H. The search input receives focus when the floating bar opens. Enter moves to the next match, Shift+Enter moves to the previous match, and Escape closes the bar. Expanding Replace and selecting navigation actions leave focus on the action that ran. A host must return focus to a stable opener when the bar closes; the live reference demonstrates that behavior.

On desktop, the World Editor's app bar holds the docked **Search World** field (see Surface App Bar). It never takes focus when it mounts.

- Ctrl+F focuses the field. Ctrl+H focuses it and expands it. Ctrl+F while expanded focuses the expanded field and leaves it expanded.
- Expanding and collapsing move focus to the field of the layout now shown.
- Escape and **Close Search** clear the search, collapse the bar, and drop the match marker. Focus returns to the control the author was in before Ctrl+F or Ctrl+H. When the author clicked or tabbed into the search instead, focus stays in the cleared field.
- The recorded control is dropped when focus leaves the search. The Replace All confirmation and the placeholder picker count as part of the search.

### Responsive behavior

At desktop widths, the floating bar shows the counter and current-field breadcrumb; the World Editor uses it only on mobile. The docked layout is desktop only. The expanded bar never grows wider than the window, less 2rem. At mobile widths, it uses the same controls and grouping, moves the counter beneath the main row, hides the breadcrumb, and stays inside the editor width. The editor context stacks its section list above the local fields without horizontal page overflow. Long queries and document values remain constrained by their inputs.

### State reference

| State | Treatment |
| --- | --- |
| Empty | Navigation and replacement actions are disabled; no field is selected. |
| Matches | The counter reports the current result and total; the sample marks the field that contains it. |
| No matches | The counter uses the destructive text color and navigation remains disabled. |
| Options | Match Case and Match Whole Word use their production pressed states and immediately restart navigation at the first result. |
| Boundary | Previous from the first match wraps to the last; Next from the last wraps to the first. |
| Replace | The disclosure adds the joined replacement row; Replace changes one result and Replace All requires confirmation. |
| Focus | Search receives opening focus; disclosure and navigation retain action focus; closing returns focus to the reference opener. |
| Docked | The field sits in the app bar with its counter, step cells, and expand cell. |
| Docked, options on | The field shows an icon for each option that is on; selecting it expands the bar. |
| Docked, expanded | The full bar covers the header from the field's slot, with the replace row and breadcrumb showing. |

The live Find reference uses the production bar and matching code against local component state. Search, navigation, option changes, and replacements update a realistic sample document without using authored-world storage or the clipboard. Its **Reference Layout** control switches between the floating bar and the docked field in a sample app bar. In the docked layout, **Find** acts as Ctrl+F and **Find and Replace** acts as Ctrl+H.

### Writing review

The new description states the reference purpose. Action labels use the production Find and Replace terminology, and dynamic status text reports the selected field or the completed local action. Sample names and prose are authored content and keep their own voice. Accessible names receive the same role review as visible controls. Standalone label-fragment grammar remains unverified under the Writing Guide, and reuse here does not certify the existing production Find, replacement, confirmation, or notice copy as fully ASD-STE100 compliant.

## Pattern: Request Line

**Purpose:** Show what one AI request sent and how its reply went, on one line a reader can scan down a list.

**Density:** Compact. Every value uses the `meta` size.

### Composition

- 🏷️ **Title first.** The request's status glyph at rest, its prompt name, then its number in muted text.
- 🧱 **One block.** Only the endpoint keeps a chip, so a routed endpoint stands out. A routed chip adds the tinted border and the route icon.
- 📤 **What it sent.** Plain icon and value pairs follow the endpoint: reasoning, Max Output, samplers. A tooltip spells out each value.
- 📥 **How it went.** Speed, total time, and first token sit at the right edge in fixed columns, so values line up from card to card.
- ℹ️ **Reached Max Output** is information, so it stays muted and sits before the columns.

### Production mapping

| Part | Component |
|---|---|
| Whole line | [`AiContextRequestCard`](../src/components/aiContext/AiContextRequestCard.tsx) |
| One value | [`RequestStat`](../src/components/aiContext/RequestStat.tsx) |
| Words on the line | [`requestLineText`](../src/components/aiContext/requestLineText.ts) |

### Responsive behavior

Desktop keeps one line. On mobile, the results wrap to their own right-aligned row and the columns give up their fixed width.

### State reference

Open `#dev?modal=designSystem&tab=request-line`. The reference draws the production card over sample records.

| State | Line shows |
|---|---|
| Reply still running, or stopped | No results |
| Speed counted from the stream | `~` before the speed |
| Speed reported by the endpoint | The speed alone |
| Reply too short to measure | No speed |

## Pattern: Search Field

**Purpose:** Give every search, find, and filter box the same look and the same one-step clear.

**Density:** Matches the input it replaces. The default field is 40px high. The `sm` field is 32px high, for compact rows.

### Composition

- 🔎 **Icon first.** A search icon sits at the start of every search field. It tells a search box from a text field.
- ✖️ **Clear Search X.** The X shows only while the box holds text. An empty box keeps no slot for it, so a narrow field keeps its width for text.
- ↩️ **Clear.** Selecting the X empties the box, applies the empty search at once, and returns the cursor to the box.
- ⌨️ **Escape.** Escape never clears the field. The field blocks the browser's own Escape clear, so only the host acts: a dialog still closes, and a host that collapses on Escape still does.
- 🚫 **Native cancel.** The browser's own cancel button never shows, so a box never has two X's.
- 🧱 **Other trailing cells.** When a host adds its own controls along the right edge, the X follows any cell whose width changes with the text, such as a match counter, and precedes fixed cells. The X then keeps one position while the author types.
- ♿ **Accessible name.** The X is **Clear Search** everywhere. The input keeps the `searchbox` role. A picker's command input keeps its `combobox` role.
- 🖱️ **Pickers.** In a command picker the X is mouse-only and stays out of the Tab order. The picker selects the highlighted item on Enter, so a focused X would pick instead of clear. Backspace clears from the keyboard.

### Production mapping

| Need | Component |
| --- | --- |
| Icon, input, X, and clear behavior | `SearchField` in [`search-field.tsx`](../src/components/ui/search-field.tsx) |
| The X alone, for hosts with their own trailing cells | `ClearSearchButton` in [`search-field.tsx`](../src/components/ui/search-field.tsx) |
| A field frame with one focus ring around its trailing cells. Give its input `focus-visible:ring-0`. | `FieldWithTrailing` in [`field-with-trailing.tsx`](../src/components/ui/field-with-trailing.tsx) |
| Production host | `FeedbackSearchInput` in [`FeedbackSearchInput.tsx`](../src/components/menu/FeedbackSearchInput.tsx) |
| The search in a command picker (multi-select, Breadcrumb Picker) | `CommandInput` in [`command.tsx`](../src/components/ui/command.tsx) |
| Isolated reference | `SearchFieldReference` in [`SearchFieldReference.tsx`](../src/components/design-system/SearchFieldReference.tsx) |

| Prop | Use |
| --- | --- |
| `className` | Styles the wrapper: width, flex, and placement. |
| `inputClassName` | Styles the input itself. |
| `size` | `default` or `sm`. Sets the field height and scales the icon and the X. |
| `onClear` | Replaces the default `onChange('')`. Use it when a clear must also reset side state, such as a selected row. |

### State reference

| State | Treatment |
| --- | --- |
| Empty | The icon and the placeholder show. No X. |
| Text | The X shows at the right edge. The input's right padding grows by one cell. |
| Cleared | The box is empty, the list is unfiltered, and focus is in the box. |
| Compact | The `sm` height, with a smaller icon and X. |

Open `#dev?modal=designSystem&tab=search-field` for both heights in both themes.

### Writing review

**Clear Search** follows AP title case. The placeholder repeats the field's accessible name, such as **Search Places**.

## Pattern: Code Template Selection and Detail

**Purpose:** Help an author choose a stat Code Template, supply its parameters, inspect the generated code, and insert the result.

**Density:** Dense and task-focused. The dialog reserves one bounded window for a categorized library and a scrollable detail pane. Fields use the production control height and compact two-column grid where width permits; the generated code remains close to the parameters that change it.

### Composition

- Put Built-In and My Templates in a categorized sidebar at desktop widths. Use one template selector on mobile so the detail pane keeps useful width.
- Draw each library row with `CompactSelectionRow` and its check mark off. The selected template takes the primary fill; a hovered one takes the neutral hover, so the two never share a color. The Settings Tools list uses the same row.
- Keep the selected template's name and explanation above its parameter form. Use the template declaration as the source of fields and defaults.
- Put required stat choices and numeric parameters in the same form. Pick a stat, trait, entity or placeholder with the [Breadcrumb Picker](#pattern-breadcrumb-picker). Keep a short fixed set, such as a time of day, in a Select. Show validation beside the affected field and connect it to the control's accessible description.
- Update the generated code preview as parameter values change. Keep the preview bounded and scrollable for long code.
- Freeze the footer below the scrolling panes. Keep Duplicate or Edit and Delete beside Insert Code according to template ownership.
- Disable Insert Code while any slot is missing or invalid. Ask for confirmation before replacing existing stat code.

### Production mapping

| Need | Component |
| --- | --- |
| Dialog shell, categorized library, detail pane, parameter form, and footer actions | `StatCodeTemplateDialog` in [`StatCodeTemplateDialog.tsx`](../src/components/modals/StatCodeTemplateDialog.tsx) |
| Slot parsing, defaults, validation, and generated code | [`statCodeTemplates.ts`](../src/lib/statCodeTemplates.ts) |
| Personal-template persistence and share packs | [`StatTemplateStorageService.ts`](../src/services/StatTemplateStorageService.ts) |
| Code editing and syntax preview | `CodeArea` and `HighlightedCode` in [`src/components/prompt`](../src/components/prompt/) |
| Production host and insertion target | `StatManager` in [`StatManager.tsx`](../src/managers/StatManager.tsx) |
| Isolated interactive reference | `CodeTemplatesReference` in [`CodeTemplatesReference.tsx`](../src/components/design-system/CodeTemplatesReference.tsx) |

### Responsive and overflow behavior

At desktop widths, the fixed-height dialog uses a 15rem library beside the detail pane. The panes scroll independently, so long template names, explanations, forms, and generated code do not move the footer. At mobile widths, the dialog fills the usable viewport, replaces the sidebar with a selector, stacks parameter fields, and keeps actions wrapping within the footer.

### State reference

| State | Treatment |
| --- | --- |
| Selected | The active desktop library item uses the shared accent fill; the mobile selector shows the same template. |
| Missing | An unanswered required stat shows `Required`, sets `aria-invalid`, and keeps insertion disabled. |
| Invalid | An unusable number shows `Must be a number`; the preview stays runnable while insertion remains disabled. |
| Valid | Completed values remove inline errors, update the preview, and enable Insert Code. |
| Focus | Dialog controls use the shared focus ring, and keyboard opening moves focus into the dialog. |
| Overflow | The library, detail pane, and generated code stay bounded and scroll rather than widening the dialog. |
| Action | Insert Code closes the dialog after writing generated code to the host callback. Personal-template and file actions use their supplied storage boundaries. |

The live Code Templates reference passes neutral sample stats and an in-memory personal-template repository to the production dialog. Insert Code updates a visible local sample target. Duplicate, edit, delete, import, and export remain available, but their reads, writes, and file transfers stay inside the mounted reference and never use the author's template database or files.

### Writing review

New reference instructions name the visible “Open Code Templates” action and local outcome messages report only completed demonstration changes. Code Template, stat, parameter, and generated code retain their product or technical meanings; sample stat names and template prose are authored demonstration content. Accessible labels keep validation in descriptions rather than changing field names. Standalone label-fragment grammar and complete technical-term admission remain unverified under the Writing Guide. Reuse does not certify the existing production dialog copy as fully ASD-STE100 compliant, and code tokens and stat sandbox semantics are unchanged.

## Pattern: Bounded Spatial Workspace

**Purpose:** Edit spatial relationships while keeping nested containment distinct from authored travel.

**Density:** Compact floating controls around a large, bounded work area. Group frames contain their children; labels and arrows share the remaining space rather than becoming a separate list.

### Composition and production mapping

| Need | Production source and treatment |
| --- | --- |
| Work area and fullscreen | [`LocationCanvas.tsx`](../src/managers/LocationCanvas.tsx): embedded view with zoom/fit controls; fullscreen adds the toolbar, search, and minimap. Drag, nesting, and the context menu's Auto Arrange work in the embedded view. |
| Nested Groups | [`locationCanvas.ts`](../src/lib/locationCanvas.ts): measured frames around child locations, including nested Groups. Containment is the frame itself, never a line. |
| Connection hierarchy | [`FloatingEdge.tsx`](../src/components/FloatingEdge.tsx) and [`canvasEdges.ts`](../src/lib/canvasEdges.ts): muted dashed arrows for implicit sibling travel; solid primary-colored arrows for authored Connections, one arrow per direction. An authored Connection replaces that pair's implicit navigation. |
| Known In marks | [`canvasMarks.ts`](../src/lib/canvasMarks.ts), drawn by [`CanvasKey.tsx`](../src/managers/CanvasKey.tsx), in the Nearby view: the full mark is the entity-location tint with a ring, on a place the entity is known in; the lighter mark is a tinted dashed outline, on a place one Nearby link away. |
| Floating tool groups | `CanvasToolbar` in the canvas: arrangement, alignment/distribution, grid/snap, Connection Style, then undo/redo, separated by hairlines. |
| Search and reveal | `LocationSearch`: names plus ancestry, keyboard result selection, and viewport reveal of deeply nested locations. |
| Zoom and orientation | [`CanvasControls.tsx`](../src/components/CanvasControls.tsx): zoom in, zoom out, and fit; the canvas supplies the fullscreen button. The fullscreen minimap also pans and navigates. |
| Manual arrangement and history | [`locationArrange.ts`](../src/lib/locationArrange.ts), [`locationAlign.ts`](../src/lib/locationAlign.ts), and the editor's history, [`editorHistory.ts`](../src/lib/editorHistory.ts) with its recorder [`worldRecorder.ts`](../src/contexts/worldRecorder.ts): explicit edits, with a whole arrangement restored in one undo step. |
| Isolated reference | [`LocationsCanvasReference.tsx`](../src/components/design-system/LocationsCanvasReference.tsx): the production workspace with local locations, Connections, history, and preferences. |

Opening, zooming, or fitting the canvas never rewrites manual positions. Auto Arrange acts on the selected Group, or a selected child's Group; Auto Arrange All acts recursively when nothing is selected. Preserve these scopes and the existing drag/nesting and touch gestures. These are authoring commands, not background layout behavior.

### Responsive behavior and states

The reference keeps the embedded canvas inside a bounded editor panel. At desktop widths, fullscreen places search at the upper left, tool groups along the top, zoom controls at the lower left, and the minimap at the lower right. On phones, the toolbar scrolls horizontally and search moves beneath it. Use full screen and search/reveal when the whole-map overview makes names too small to read.

| State | Treatment |
| --- | --- |
| Selected | Nodes keep the production ring; selected authored arrows thicken and open the Connection inspector with that arrow's Travel Hint box focused. Each arrow of a pair takes clicks only on its own outer side. |
| Disabled | Undo/redo disable at empty history boundaries; alignment needs two locations and distribution needs three. |
| Focus | Search and toolbar controls retain shared focus styling and accessible names. |
| Overflow | Long node names truncate; search rows truncate too. Only the reference's selected-location output exposes the complete name. Long Connection labels clamp in the overview and expand on selection/hover; the inspector holds the full travel hint. |
| Local edits | Moving, arranging, and editing Connections use the real handlers. Fullscreen preserves local history; leaving the reference discards the sample session. |

The reference preserves production density and panel placement. Dense labels can overlap the graph, and the floating Connection inspector can cover other controls at narrow widths; close it to return to those controls. These are reference limitations to review, not patterns to copy into new surfaces without judgment. Theme, palette, font, reduced-motion handling, and touch behavior come from production. Detailed checks and writing limits live in the [review record](../docs-internal/designs/design-system/locations-canvas-review.md).

## Pattern: Grouped Context Actions

**Purpose:** Keep related actions close to the item they affect without crowding its resting surface.

**Rule:**

- Every row is one of two kinds. A row that answers "which one?" belongs to a titled set. A row that does something belongs to a flat action set.
- A title is the flyout handle. A titled set can fold into a flyout. The title becomes the flyout label.
- Action rows never fold. They carry an icon to stay apart from set rows.
- Separators divide kinds, not topics.
- Arranging sections, such as Tile Size and grouping, come first.
- The item's own actions form the final section. Check for Updates, Publish, and the default-persona and default-Avatar actions are item actions.
- Each item action carries an icon. Delete is last in the final section.
- A context-dependent action section sits where the fixed action section sits. It keeps its icons.
- Correct Text, on a right-clicked catalog text, is its own section right above the item's own actions. Delete stays last.

**Density:** Compact. Menu rows use the production label size and padding; section labels use the smaller meta role. The group shortcuts are bounded, so ordinary menus do not need scrolling.

### Composition

- Start with the reversible preference section. Tile Size uses one radio group and keeps the selected-size checkmark visible.
- Align destination text with the action-label column, without repeating folder icons. Keep full accessible names and truncate shortcuts on one line; the picker exposes their full text.
- Label the grouping section Add To Group. Show the first three eligible Groups in existing order, excluding the current Group before taking three.
- Follow shortcuts with FolderPlus + Create New Group… and FolderSearch + Add To Group…. The full chooser is last in this section. Keep explanations in the dialog or help.
- Separate meaning changes with semantic separators: preference, grouping, and the item's own actions.
- End with the item's own actions. Each tab offers only the actions that apply to its items.
- Put Delete last in that section. Keep its production trash icon and destructive color. Delete opens the existing confirmation.
- Keep Group names in their authored voice. Group tiles retain Open Group and Delete Group; assigned items retain Remove From Group in a separate section.

### Production mapping

| Need | Component |
| --- | --- |
| Full tile-triggered composition | `LibraryTileContextMenu` in [`LibraryTileContextMenu.tsx`](../src/components/library/LibraryTileContextMenu.tsx) |
| Main Menu host, Group membership, and tile preferences | `LibraryTileGrid` in [`LibraryTileGrid.tsx`](../src/components/library/LibraryTileGrid.tsx) and `useLibraryTiles` in [`useLibraryTiles.ts`](../src/lib/useLibraryTiles.ts) |
| Default-persona and default-Avatar actions and their card badge | `DefaultPersonaMenuItem`, `DefaultAvatarMenuItem` and `DefaultBadge` in [`LibraryDefault.tsx`](../src/components/library/LibraryDefault.tsx) |
| Menu primitives, checkmarks, focus, dismissal, and touch hold | [`context-menu.tsx`](../src/components/ui/context-menu.tsx) |
| Destructive confirmation and cancellation | `ConfirmDialog` in [`ConfirmDialog.tsx`](../src/components/ConfirmDialog.tsx), controlled by [`MainMenu.tsx`](../src/views/MainMenu.tsx) |
| Isolated reference | [`MainMenuContextMenuReference.tsx`](../src/components/design-system/MainMenuContextMenuReference.tsx) |
| Canvas menu, the pattern's second production instance | `canvasMenuSections` in [`canvasMenu.ts`](../src/lib/canvasMenu.ts) and `LocationCanvas` in [`LocationCanvas.tsx`](../src/managers/LocationCanvas.tsx). Right-click the canvas in the existing [`LocationsCanvasReference.tsx`](../src/components/design-system/LocationsCanvasReference.tsx). |

### Responsive behavior

On desktop, right-click a tile or focus it and use Shift+F10 or the Context Menu key. Arrow keys move through actions, Enter activates one, and Escape closes the menu and restores focus to the tile. A primary click outside dismisses the menu without activating what is underneath.

On a touch screen, press and hold the tile. Moving the held finger far enough to begin a drag closes the menu; tapping outside dismisses it. Radix positions the bounded menu inside viewport edges. At short heights, enlarged text, or zoom, the shared ScrollArea keeps every action reachable with the same arrowless scrollbar as the picker.

### State reference

| State | Treatment |
| --- | --- |
| Default | The menu is closed and the tile keeps the Main Menu entity card treatment. |
| Checked | The selected Tile Size row has `aria-checked="true"` and the production checkmark. |
| Disabled | No current action uses a disabled row. While a world tile loads, production omits Delete instead of presenting an unavailable destructive action. |
| Focus | Keyboard opening focuses the first action; arrow navigation uses the shared focus fill and text treatment. Closing with Escape restores focus to the trigger. |
| Overflow | Long Group names truncate without losing their accessible names. Group count cannot grow the menu beyond three shortcuts. Exceptional-height overflow uses ScrollArea. |
| Destructive | Delete is last in the item-action section and opens the existing confirmation. Cancel keeps the item; Confirm removes it. |

The live reference uses the production menu against the production entity card face. The sample is a persona entity, so its final section shows Check for Updates, the default-persona action, and Delete. Tile size, Group selection, Group creation, removal, update checks, the default persona, deletion, and restoration stay in mounted React state. The sample never reads or writes Main Menu preferences, library records, storage, account data, or authored worlds.

### Writing review

- **Unverified:** “Right-click the sample entity. On a touch screen, press and hold the sample entity. For keyboard access, focus the sample entity. Press Shift+F10 or the Context Menu key.” gives one action per sentence and names its target, but complete technical-term admission for “Right-click,” “touch screen,” “keyboard,” Shift+F10, and Context Menu is not recorded.
- **Unverified:** “Restore the local sample to continue.” states the next local step, and “Restore Sample” names its action. “Grouped library tile actions” is a compact selector phrase. Vocabulary and grammar evidence is not recorded.
- **Unverified:** status cases are “The tile size is small/medium/large.”, “The sample group is {Group name}.” or “The sample is not in a group.”, “Check for Updates has not run.” or “Check for Updates ran on the local sample.”, “The sample is/is not the default persona.”, and “The local sample is available/deleted.” Each is one statement in the present or past simple tense. Vocabulary and grammar evidence is not recorded; interpolated Group names are user-authored fixtures and retain their own voice.
- **Unverified:** the accessible label “Sample entity: Mara Venn” has terminology and formatting review only; standalone label-fragment grammar is outside the listed evidence. “Mara Venn” is a fixture name and keeps its own voice.

Tile Size, Add To Group, Create New Group, Remove From Group, Check for Updates, Set as Default Persona, Clear Default Persona, Default, Delete, Delete Entity, Cancel, and Confirm reuse production copy so the reference and Main Menu cannot drift. Reuse does not certify those labels or the confirmation as fully ASD-STE100 compliant.

### Item detail line

**Use it when** an item's action goes somewhere the player may not expect. Today that is an AI request: the line names the endpoint that gets it.

**Composition:**

- The label comes first. A muted line in the meta size sits under it: "Sends to Default · default".
- The line truncates on one row. The menu keeps its width.
- Items with nothing to add keep one line. Do not add a blank second line to line them up.
- The line is described, not named. The item's `aria-label` is the label alone, and `aria-description` carries the line.
- A button has no room for the line, so its tooltip shows it under the label instead. Send and the World Editor's generate buttons do this.

**Production mapping:**

| Need | Component |
| --- | --- |
| The two-line item, its accessible name and description, and the tooltip on the row buttons | `BubbleMenu` and `BubbleActionButton` in [`BubbleMenu.tsx`](../src/components/game/BubbleMenu.tsx) |
| Which actions send a request, and the line on each | `request` and `withEndpoints` in [`bubbleActions.ts`](../src/lib/bubbleActions.ts) |
| The line's text | `endpointTipLine` in [`endpointTip.ts`](../src/lib/endpointTip.ts) |
| The endpoint each request kind resolves to | `useEndpointTip` in [`useEndpointTip.ts`](../src/lib/useEndpointTip.ts) |
| Isolated reference, on the Context Menu tab's Item Detail Line view | [`MenuDetailLineReference.tsx`](../src/components/design-system/MenuDetailLineReference.tsx) |

Regenerate Narration, Regenerate Stats, Regenerate Choices, and Write Scene Tags carry the line, in the turn's More menu and its right-click menu.

**States:**

| State | Treatment |
| --- | --- |
| Long preset or model name | The line truncates with an ellipsis. The full text stays in `aria-description`. |
| Model same as the preset name | The line names the preset once: "Sends to GLM 5.3". |
| Demo AI | The preset is Default and the model is default, so the line is "Sends to Default · default". |
| Disabled | The line dims with its label. |
| Destructive | No destructive item sends a request today, so none carries a line. |

**Writing review:** the line follows STE. It is one fixed form, "Sends to <preset> · <model>", with the preset and model names in their own spelling. It never explains the request or repeats the label.

## Pattern: Compact Selection Lists

**Purpose:** Choose one destination from a simple list without reserving room for absent controls.

Use [`CompactSelectionRow`](../src/components/ui/compact-selection-row.tsx) for simple choices. Its production values are the authority: 32px minimum height, 8px horizontal and 6px vertical padding, with no inter-row gap. Typography and wrapped names can increase row height. Do not add empty grip, icon, metadata, or action columns. Rich editor and save rows keep their useful controls and distinct density.

| State | Treatment |
| --- | --- |
| Default | Native button; full name wraps and long unbroken text remains inside the row. |
| Selected | Primary fill, contrasting text, pressed state, and an inline check. Only the selected row needs the check's space. |
| Focus | Shared inset ring; Tab reaches choices and Enter or Space activates them. |
| Disabled | Native disabled behavior and reduced opacity. |
| Empty | A concise status occupies the pane; actions remain available. |

On mobile, preserve the same text-first row and minimum height. Wrapping increases the touch area instead of clipping names. Sorting and secondary row actions belong to richer lists, not this pattern.

## Pattern: Searchable Group Picker

**Purpose:** Keep an unbounded destination list out of the quick-action menu.

[`LibraryGroupPicker`](../src/components/library/LibraryGroupPicker.tsx) composes the shared Dialog, Input, CompactSelectionRow, ScrollArea, and DialogFooter. It names the affected item, focuses Find a Group after menu teardown, and shows all Groups in their existing order. Search filters names without sorting. The current assignment has selected styling and a check; choosing it closes without an assignment write.

- Choosing another row moves the item by stable Group ID and closes the dialog. Existing duplicate names remain distinct destinations.
- Cancel, Close, and Escape leave the library unchanged and return focus to the opener. A grid that loses its original tile provides a focus fallback.
- Create New Group… opens the naming form from either entry point. Blank names and trimmed case-insensitive duplicates are rejected; corrections can be submitted with Create Group.
- Keep search and footer outside the bounded destination pane. The pane uses the shared 10px arrowless scrollbar and reserved gutter. At exceptionally short heights or enlarged text, the outer shared scroller also reveals dialog controls.
- Keep Cancel before Create in markup and together in the footer. The shared mobile footer stacks the affirmative action above Cancel; desktop places Cancel to its left.

### Production and verification mapping

| Need | Source |
| --- | --- |
| Menu and focus handoff | [`LibraryTileContextMenu.tsx`](../src/components/library/LibraryTileContextMenu.tsx) |
| Assignment and named creation | [`useLibraryTiles.ts`](../src/lib/useLibraryTiles.ts), [`operations.ts`](../src/lib/libraryOrganization/operations.ts) |
| Isolated live composition | [`MainMenuContextMenuReference.tsx`](../src/components/design-system/MainMenuContextMenuReference.tsx) |
| Behavior and storage round trip | [`LibraryGroupFlow.test.tsx`](../src/components/library/LibraryGroupFlow.test.tsx) |

Open `#dev?modal=designSystem&tab=context-menu&subtab=picker` or use `subtab=create` for the naming form. These routes use local demonstration state and production components. They do not change stored library data or ship a prototype route.

New functional labels and error/status sentences follow the [Writing Guide](Writing-Guide) by role. Authored names retain their voice. The [review record](../docs-internal/designs/design-system/group-picker-review.md) records behavior evidence and unresolved STE limits; brevity does not certify label grammar.

## Pattern: Breadcrumb Picker

**Purpose:** Pick one item from a list of world content, and show where each item lives.

**When to use it:** Lists of world content (stats, traits, entities, placeholders) use the Breadcrumb Picker. A short fixed option set, such as a time of day, keeps Select.

It differs from the Searchable Group Picker. That pattern is a Dialog for an unbounded destination list with create and rename. The Breadcrumb Picker is a popover form control.

### Composition

- **Trigger.** A field that looks like a Select trigger. It shows the picked name, or the slot's prompt such as "Pick a trait…". A caller can supply its own trigger, such as an outline button. That popover has a fixed width of 20rem.
- **Search.** The search field always shows. It matches a row's name and its full breadcrumb, with no sorting.
- **Rows.** Rows keep the order of the matching editor tab. A group is never a row. It shows only as a breadcrumb segment.
- **Hint.** A row can carry a right-aligned hint that is not a location. A hint never collapses and has no tooltip.
- **Caller page.** A caller can replace the list with its own page, such as the Requires field's owner page for an item.
- **Check column.** A picker with a value reserves a check column. Every row that holds the value shows a check.

### Drill-down

A caller can pass a tree of pages in place of flat sections. The drill-down is opt-in.

- **Cutoff.** With 15 rows or fewer, the picker shows the flat list. With more, it opens on the root page.
- **Page rows.** A page row shows its name, then a count of the enabled rows under it, then `›`. Disabled rows don't count.
- **Header.** An open page shows a back arrow, then its path, such as `Stats › Ruby`. This is the same header as the Requires owner page.
- **One choice.** A page with one child page opens straight through it. The header still names the skipped page. A root with one category opens into it and has no back arrow.
- **One row.** A page with one row shows that row in its place.
- **Search.** Search on the root page reads every row and shows full breadcrumbs. Search on a page reads only that page's rows.
- **Breadcrumbs.** On a page, rows drop the segments the path already shows.
- **Place.** A pick keeps the open page. The picker opens on the root page each time.

### Row layout and collapse

- The name comes first and keeps its width up to about 65% of the row. Past that it truncates.
- The breadcrumb sits right-aligned in meta text and truncates.
- One or two segments show in full. Three or more show as `First › … › Last`. The rule counts segments, never width.
- A hover tooltip on the row shows the full path. A row with no breadcrumb has no tooltip.
- A world row with no group shows `World`. A list with no groups, such as stats, shows no breadcrumb.

### States

| State | Treatment |
| --- | --- |
| Default | The trigger shows the prompt in muted text. Rows list their breadcrumbs. |
| Picked | The trigger shows the name. Each row that holds the value shows a check, so a name shared by two owners shows two checks. |
| Disabled | A disabled row stays visible, dimmed, and can't be picked. A disabled field doesn't open. |
| Empty | The list says "Nothing to pick". |
| No matches | The list says "No matches". |

### Keyboard and responsive behavior

Arrow keys move through rows, Enter picks the row or opens a page, and Escape closes the picker with no change. Backspace in an empty search goes back one page. A field trigger's popover matches the trigger width, with a minimum of 16rem, and stays inside the viewport. Long lists scroll inside the popover.

### Production mapping

| Need | Component |
| --- | --- |
| Trigger, popover, list, rows, collapse and tooltip | `BreadcrumbPicker` in [`breadcrumb-picker.tsx`](../src/components/ui/breadcrumb-picker.tsx) |
| Code Template slots | `StatCodeTemplateDialog` in [`StatCodeTemplateDialog.tsx`](../src/components/modals/StatCodeTemplateDialog.tsx) |
| The Requires field's add picker (reference build) | [`TraitRequiresField.tsx`](../src/components/editor/TraitRequiresField.tsx) |
| Isolated reference | [`BreadcrumbPickerReference.tsx`](../src/components/design-system/BreadcrumbPickerReference.tsx) |

Open `#dev?modal=designSystem&tab=breadcrumb-picker`. The reference uses sample traits and local state. It never reads or writes a world.

### Writing review

Prompts such as "Pick a trait…" and the "Nothing to pick" and "No matches" lines are functional copy with no period. Sample names are authored content and keep their own voice. This review is local. It does not certify STE compliance.

## Pattern: Icon Grid Picker

**Purpose:** Pick one icon when the picture matters more than its name.

**When to use it:** Only for the item icon catalog today. Lists of world content use the [Breadcrumb Picker](#pattern-breadcrumb-picker).

### Composition

| Part | Treatment |
| --- | --- |
| 🔽 Trigger | Looks like a Select trigger: the current icon, then its name, **Auto** or **None** |
| 🔎 Search | A small `SearchField`, focused on open. It matches any word of the catalog, so "blade" finds the sword. |
| 🔘 Auto and None | Two labeled tiles above the grid. They stay while a search runs. Auto's tile shows the icon the name gives. |
| 🗂️ Grid | Six columns of 40px ghost tiles under the catalog's group headings. It scrolls in a `ScrollArea`. A tooltip names each icon. |
| ✅ Picked | The picked tile uses the default button fill and `aria-pressed`. |
| 🚫 No matches | The grid says "No matches". |

A pick closes the popover. Escape closes it with no change. Each opening starts with an empty search.

### Production mapping

| Need | Component |
| --- | --- |
| Trigger, popover and grid | `ItemIconPicker` in [`ItemIconPicker.tsx`](../src/components/ItemIconPicker.tsx) |
| The Item panel's Icon field | `ItemIconField` in [`ItemIconField.tsx`](../src/managers/ItemIconField.tsx) |
| Isolated reference | [`ItemIconPickerReference.tsx`](../src/components/design-system/ItemIconPickerReference.tsx) |

Open `#dev?modal=designSystem&tab=icon-grid-picker`. The reference uses local state. It never reads or writes a world.

## Pattern: Lists With Controls or Metadata

**Purpose:** Preserve the information and actions needed to identify, edit, order, and manage complex items.

**Density:** Content-led. Rich rows can use the World Editor's 56px floor, inter-row spacing, grip, metadata, selection, and actions. Save rows grow when names wrap and keep their timestamp, game time, reorder grip, and actions. Do not compress either family into the 32px compact-selection pattern.

### Choose the composition by purpose

| List purpose | Composition |
| --- | --- |
| Choose one simple destination | Use `CompactSelectionRow`. Do not reserve absent control columns or add sorting. |
| Edit or order authored items | Use `SortableList`, `SortableRow`, and `EditorRow`; preserve selection, metadata, duplicate/delete controls, and the detail editor. Row actions are ghost icon buttons with no outline: a gray fill on hover, a red chip on Delete. A row with a chevron that is not a divider header draws the divider rule between its name and its meta. |
| Show a group that only sorts records | Draw it as an organizing row, a short divider header: grip first, in line with the grips of the rows at its depth, then the chevron, a folder icon that is open while the group is unfolded, a small semibold uppercase muted label, a one-pixel rule, and a right-aligned count of its direct children, hidden at zero. It has no row actions. Its panel puts **Delete Group**, then **Duplicate** where the kind has one, at the left of the frozen footer. A selected row uses the standard selected styles, and the rule follows the selected foreground. Spread `organizingGroupRow` into the tree's row spec. A header that names an owner takes the same look (see below). A group that carries fields play or the AI reads, such as a Stat group, a Trait group or Blueprints, keeps the unmuted group row. |
| Head the records an owner holds | Give the owner's row the divider header look, with the owner's own icon in place of the folder: set `heading: 'icon'` on its `EditorRow` or tree row spec. It keeps its right-end meta, selection and fold. The entity rows in the Stats and Traits trees and the owner rows in the Placeholders list use it. A header that sets prompt position, such as a Dictionary zone, keeps its own look. |
| Group rows that never drag, beside rows that do | Pass `gripless: 'groups'` to `SortableTree`. Chevron rows then leave no grip slot, so their chevrons sit at the left edge, and the guides sit under the chevrons. The rows inside keep their grips. With `gripless: 'all'`, no row has a grip or a grip slot. The **Scripts** tab's **Turn** view uses `'groups'`, and its **Owners** view uses `'all'`. Open `#dev?modal=designSystem&tab=rich-lists` for **Gripless Group Rows**. |
| Show which rows a group holds | A tree draws group guides: a one-pixel `border` line under each ancestor group's grip, beside every row in that group, ending in a short corner on the group's last row. A nested row's selection and hover fill start at its own indent, so the guides beside it stay unbroken; a top-level row fills its full width. `SortableTree` passes each row its `guides` from `treeGuides`. |
| Fold or unfold a whole tree | Put `TreeCollapseAllButton` at the end of the list toolbar, after the filter field: an outlined icon button at the toolbar's 36px height, the size of **+**. It reads Collapse All while any group is open and Expand All once all are folded, and it stays the same size and place either way. A card list's header keeps the small ghost `CollapseAllButton`. |
| Open settings for a whole list | Pin one `EditorRow` above the list, with no grip, no actions and a divider under it, through the List Editor adapter's `pinned` rows. It never drags, stays under any search, and shows when the list is empty. The Items tab's **Equipment Settings** uses it. |
| Edit records that hold their own ordered rows | Use an expandable `EditorRow` (grip, chevron, name, rule, meta summary, delete) with an attached bordered body below it. The body holds the record's fields and a nested `EditorRowList` that is its own drag boundary. Morphie's layers and the World Editor's Bodies use it. |
| Show some owners inside their real nesting | Draw the listed owners as `EditorRow`s at their tree depth, with the tree's group guides. No row drags, so every row takes `grip: 'none'` and keeps no grip slot; the guides then sit under each parent's chevron. A parent location or folder that holds no listed owner, but has one below it, shows as a context row: an `EditorRow` with `heading: 'icon'`, no meta, no actions, never selected, and a click anywhere on it folds it. The Openings tab uses it. |
| Switch a few fixed options on and edit one at a time | Use status rows in one bordered list: a checkbox, the name, and a status word (**Custom** when on, **Default** when off). Clicking the row selects it and shows its editor below the list, with an accent fill and a chevron on the selected row. The checkbox never changes the selection. The Overview's **Custom Prompts** tab uses it. |
| List what can be edited and edit one at a time | Use selectable rows in one bordered list: the name, a muted reason line cut off at the row's end, and trailing icon actions. Clicking the row selects it and shows its editor below the list, with the accent fill and a medium-weight name. There is no chevron: the editor region under the list shows the selection. Clicking the row again closes it, and the arrow keys move between rows. A location's **Presence** tab uses it. |
| Choose and manage saved progress | Use `SaveList`; preserve the save name, timestamp, game time, Auto state, ordering, load/select action, export, and delete. |

Keep controls that change the collection outside its scrolling pane when they must remain reachable. The live Save/Load reference keeps Save Name and Save above the list; the World Editor reference keeps the selected item's editor beside or below the list. Do not nest a second vertical scroller merely to imitate a scrollbar.

### Production mapping

| Need | Component |
| --- | --- |
| World Editor row, selection, metadata, and actions | [`EditorRow.tsx`](../src/components/EditorRow.tsx) |
| Organizing group row | [`organizingGroupRow.tsx`](../src/managers/organizingGroupRow.tsx) |
| Organizing group footer actions | [`GroupFooterActions.tsx`](../src/managers/GroupFooterActions.tsx) |
| World Editor sorting and item actions | [`SortableList.tsx`](../src/components/SortableList.tsx) |
| Save metadata, ordering, selection, export, and delete | [`SaveList.tsx`](../src/components/modals/SaveList.tsx) and [`LoadGameDialog.tsx`](../src/components/modals/LoadGameDialog.tsx) |
| Bounded list viewport | [`scroll-area.tsx`](../src/components/ui/scroll-area.tsx) |
| Isolated interactive examples | [`RichListReferences.tsx`](../src/components/design-system/RichListReferences.tsx) |

### Responsive behavior

At desktop widths, an editor list can sit beside its detail controls, and the two reference families can share a two-column showcase row. At mobile widths, the references stack. The selected-item editor follows its list, while Save Name and Save stack above the save pane. Long authored names truncate only where a trailing editor control must remain visible; save names wrap because their metadata and actions identify a distinct saved state. Keep every action inside the card width and retain useful touch targets.

### State reference

| State | Treatment |
| --- | --- |
| Selected | Editor rows use the production primary fill and keep their controls legible. Editing changes the selected local item. |
| Delete hover | The X that deletes a row turns destructive on hover, as a fill chip with `destructive-foreground` text, so it reads on a selected row's primary fill too. Set `destructive` on the row action. A blocked or disabled delete and other actions, such as Duplicate, keep the neutral hover. The live Rich Lists reference shows both. |
| Disabled | Busy save rows and their export actions retain production disabled behavior; do not remove metadata to simplify the state. |
| Focus | Rows, grips, inputs, and icon actions keep visible shared focus. Keyboard selection reveals the active item in the bounded pane. |
| Long content | Editor names truncate before actions; save names wrap above their metadata. Accessible names preserve the complete authored value. |
| Overflow | Long collections scroll inside one bounded pane. Adjacent editors, Save Name, Save, and status remain reachable outside it. |
| Action | Editing, duplication, deletion, saving, loading, exporting, and sorting use controlled callbacks in the live reference. They change mounted sample state only. |

The Rich Lists reference uses the same production row components as World Editor and Save/Load. Its fixtures contain long names, realistic types, timestamps, game time, and an Autosave. It never reads or writes authored worlds, saved games, IndexedDB, local storage, files, or endpoints.

### Writing review

The reference descriptions, control labels, dynamic status, and accessible action names were reviewed by role through the [Writing Guide](Writing-Guide). Authored character, location, and save names retain their voices. Standalone label grammar, complete technical-term admission, reused production copy, and dynamic substitutions remain unverified; the [review record](../docs-internal/designs/design-system/rich-lists-scrollbars-review.md) records those limits.

## Standard: Scrollbars

Use [`ScrollArea`](../src/components/ui/scroll-area.tsx) for bounded vertical content when it preserves the surface's behavior. It is the shared World Editor appearance: a 10px vertical track, rounded theme-derived thumb, no up/down chevrons, and an 11px viewport gutter so the overlay thumb does not obscure content.

- Keep one vertical scrolling owner per pane. Preserve wheel, touch, keyboard, and focus-reveal behavior.
- Give the pane a definite height, a flex-resolved height, or a maximum height on the `ScrollArea` itself. The root is a flex column, so its viewport stops at that height. A maximum height on an ancestor works only through a flex column down to the `ScrollArea`, such as `flex-1 min-h-0` on it.
- Keep search, primary inputs, and footer actions outside the list viewport when they must remain reachable while the collection scrolls.
- Preserve horizontal scrolling where content requires it. The shared viewport assumes vertical content and forces its content wrapper to block layout; do not apply it blindly to code, tables, or other horizontal scrollers.
- Native text editors, editable regions, canvases, virtualizers, drag lists, and popover-hosted scrollers can have selection, autoscroll, wheel-lock, or focus contracts. Match the appearance only where supported, and do not wrap them in a nested ScrollArea to hide native chrome.
- Use `type="always"` when the scrollbar itself communicates that a bounded reference can scroll. Other production surfaces can retain the component's normal visibility behavior.
- Set `focusable` when the pane holds only text, such as a policy or a code view. Keyboard users can then tab to the pane and scroll it with the arrow keys.
- Put a fixed or absolute frame on a wrapper element. Radix sets the root's `position` inline, so a position class on `ScrollArea` has no effect.

The [scrollbar and list inventory](../docs-internal/designs/design-system/rich-lists-scrollbars-review.md) groups remaining native and specialized surfaces by limitation. It is follow-up scope, not authorization for an app-wide migration.

### Scroll guard

A lint rule, [`formamorph/no-native-scroller`](../eslint/eslint.no-native-scroller.js), fails when a source file under `src` holds a native overflow scroller (`overflow-auto`, `overflow-y-auto`, `overflow-x-auto`, `overflow-scroll`, or the inline style). The file passes only when it carries one allow comment. Importing `ScrollArea` exempts nothing, so a file that mixes both needs the comment too. The check works per file, so one comment covers every native scroller in that file. Put the comment on its own line. The end of the file keeps it clear of other edits:

```ts
// scroll-guard: allow popover-list: popover-hosted; dialog scroll lock can intercept wheel input
```

The name after `allow` is one row of the table below. The text after the colon says why this file relies on it.

| Name | Exception |
| --- | --- |
| `native-editor` | Editors and editable regions bound to the scrolling element |
| `popover-list` | Lists hosted in a popover |
| `horizontal` | Toolbars, tables, and code blocks that scroll sideways |
| `canvas` | Canvases that own wheel input |
| `drag-list` | Drag lists and virtualizers that need the native scrolling ancestor |
| `responsive-columns` | One pane that becomes two independent columns |
| `migration-candidate` | New work only, never a backlog: a native pane that moves to `ScrollArea` once its behavior is checked |

Remove the comment when the file holds no native scroller.

## Standard: Button States

**Purpose:** Every button shows the same rest, hover, pressed and open states, in every theme.

| State | Look |
| --- | --- |
| Hover | Outline and ghost take `accent`. Filled variants fade to 90%. A delete takes the red chip. The change fades over 150 ms. |
| Pressed | A 10% layer in the button's own text color, over the hover fill. It shows at once, with no fade. It lightens on dark themes and darkens on light ones. |
| Open | A button that opens a menu or popover keeps the hover fill and the pressed layer while it is open. |
| Focus | Keyboard focus only: a 2 px inset ring. |

**When a button acts:**

- 🖱️ **On release, by default.** A command runs when you press and release on the same button. Dragging off before the release cancels it. This is the Windows `ClickMode` default.
- 📂 **Menus on press.** A button that opens a menu or pick list opens it on the mouse press, so press, drag to an item and release picks it. A second press closes it. Touch and the keyboard open it on click. A popover that holds a form or panel still opens on click.
- ⏩ **Other press exceptions.** Repeat buttons, drag handles and canvases may act on press. Tabs and toggles may too.

Pressed stacks on hover, so a filled button changes one more step when pressed. It also stacks on a gradient or image fill, such as the Main Menu's colored buttons. The 10% layer is the Material 3 pressed value.

| Need | Component |
| --- | --- |
| The states | `buttonVariants` in [`button.tsx`](../src/components/ui/button.tsx). A variant sets `--state-layer` to its text color |
| The `pressed` and `popup-open` variants | [`tailwind.config.js`](../tailwind.config.js) |
| A popover pick list that opens on press | `pressOpen` on `PopoverTrigger` in [`popover.tsx`](../src/components/ui/popover.tsx); the release pick is in [`pressOpen.ts`](../src/lib/pressOpen.ts) |
| A button that opens a bubble menu on press | `bubbleMenuButtonProps` in [`bubbleMenuOpen.ts`](../src/lib/bubbleMenuOpen.ts) |
| A select | `Select` already opens on press |
| The delete chip | `DESTRUCTIVE_ROW_ACTION_HOVER` in [`EditorRow.tsx`](../src/components/EditorRow.tsx) |

## Standard: Dialog Title Line

The title, its icon and the close button share one center line, 34px below the top of the dialog. The X icon's top and right gaps match the 24px content padding.

| Header | Use |
| --- | --- |
| Title alone | [`DialogHeader`](../src/components/ui/dialog.tsx) and `DialogTitle` on a `p-6` dialog. Nothing else is needed. |
| Title with controls beside it | `dialogTitleRow`. The title sets the line's height, and taller controls stay centered on it. |
| Icon or small control inside the title | Use a 16px icon. A control in the title takes `dialogTitleControl`. |
| Bordered bar on a `p-0` dialog | `dialogHeaderBar` on the header and `dialogHeaderBarTitle` on the title. |
| Plain header on a `p-0` dialog | `px-6 pt-6` on the header. |

`AlertDialogTitle` uses the same line metrics, so an alert's title sits at the same height. Full-screen shells and windows that draw their own bar keep their own close placement.

## Pattern: Paired Footer Actions

**Purpose:** Make acceptance predictable by keeping a negative action before its affirmative partner.

**Density:** Compact. Keep the pair together in the footer action area; unrelated navigation or utility actions need their own justified grouping.

### Composition

- Order a pair as negative | affirmative: Cancel or decline on the left, then acceptance or continuation on the right.
- Keep the pair together. Do not place unrelated controls between the negative and affirmative actions.
- Treat placement and color as separate semantics. A destructive affirmative action keeps the destructive variant in the right-hand confirmation position.
- Preserve existing labels and operation semantics. This rule changes neither what an action does nor whether it requires confirmation.
- Put the negative action before the affirmative action in keyboard order. Do not use visual ordering to create a keyboard sequence that disagrees with the controls.

### Production mapping

| Need | Component |
| --- | --- |
| Ordinary dialog pair and responsive layout | `DialogFooter`, `DialogClose`, and `Button` in [`src/components/ui`](../src/components/ui/) |
| Destructive confirmation pair | `AlertDialogFooter`, `AlertDialogCancel`, and `AlertDialogAction` in [`alert-dialog.tsx`](../src/components/ui/alert-dialog.tsx) |
| Isolated acceptance and deletion examples | [`FooterActionOrderReference.tsx`](../src/components/design-system/FooterActionOrderReference.tsx) |
| Existing alignment follow-up and copy review | [Footer action order review](../docs-internal/designs/design-system/footer-action-order-review.md) |

### Responsive and keyboard behavior

At `sm` and wider, the shared footer renders the negative action on the left and the affirmative action on the right. Below `sm`, the shared reverse-column layout puts the affirmative action above the negative action. Keep negative-first DOM order so Tab reaches Cancel or decline before acceptance or continuation at every size. When a footer intentionally constrains available width, add reverse wrapping to that footer so long labels or enlarged text put the affirmative line above the negative line. Buttons keep their labels intact, and the footer must remain inside the dialog without horizontal page overflow.

Closing through Cancel, Escape, or the close control changes no data and returns focus to a valid opener. Confirmation changes only the operation named by the dialog. The live reference keeps both outcomes in mounted sample state and never writes authored worlds, saves, library data, or settings.

### State reference

| State | Treatment |
| --- | --- |
| Disabled | Keep acceptance disabled until its required input is valid. Cancellation remains available unless an operation cannot safely stop. |
| Focus | Both actions use the shared visible focus ring. Closing returns focus to the reference opener. |
| Canceled | Cancel and Escape close the dialog without changing the sample state. |
| Confirmed | The affirmative action closes the dialog and updates only its local sample state. |
| Destructive | Delete keeps the destructive fill and confirmation semantics in the affirmative position. |
| Overflow | The pair stacks before labels force horizontal page overflow; controls remain reachable with enlarged text. |

The live Footer Actions reference demonstrates Cancel | Create Group and Cancel | Delete with production dialogs and footer controls. A constrained example uses the production Download and Embed label to demonstrate wrapping. Create Group starts disabled, keyboard focus moves through the negative-first action order, and the destructive example preserves its semantic treatment.

### Writing review

The reference descriptions and local status messages were reviewed by copy role against the Writing Guide. Behavior claims were exercised against the isolated callbacks. Standalone label grammar, complete vocabulary admission, and reused production labels remain unverified; the [review record](../docs-internal/designs/design-system/footer-action-order-review.md) lists those limits. Reuse does not certify the production copy as fully ASD-STE100 compliant.

## Functional writing

The wording of every label, hint, tooltip, and ⓘ follows the [Writing Guide](Writing-Guide). This section covers only where copy sits. Put necessary additional detail behind `HintInfo`.

### Field help order

This section covers fields in editor panels. A Settings row keeps its description, as the [Aligned Settings Stack](#pattern-aligned-settings-stack) shows.

A field has no help line by default: the label names it, and the control follows. Decide each help text in this order:

1. It restates the label or the visible controls: leave it out.
2. An author who reads only the label and control would build something that breaks: keep one `Hint` line.
3. It explains how something works, a condition, or what blank does: put it in a `HintInfo` beside the label. What blank does may be the box's placeholder text instead.
4. Otherwise leave it out. A `HintInfo` that only restates its label is not added.

The [Writing Guide's help-line test](Writing-Guide) sets a line's wording and its 12-word cap. Warnings, refusals, errors, status and count lines, conditions an action requires, empty states and their calls to action, and choice hints inside menus and segmented options are not help lines; they stay in view.

A field with a line reads top to bottom as label, `Hint`, control. The `HintInfo` goes beside the label, never under the control. A control never has a `Hint` after it, so a tall control never pushes its own explanation out of view. A line that varies by choice shows for every choice, at one height, or for none.

A text field that waits for another control stays in place, disabled. `disabledReason` on `PlaceholderField` mutes the box and shows one line inside it that names the control to use first. The line is also the box's description. The box keeps its size, stays reachable by Tab, and never disables while focus is in the field: the box, its toolbar, its popups or its full screen window. Its Undo and Redo keep working.

Two placements sit beside a control instead of above it:

- A checkbox row puts its caption after the box and its `Hint`, if it has one, inline after the caption, as the trait panel's Enabled by Default does.
- A status line under a list, such as an entry count or a band's covered range, is not help. It stays after what it reports on.

Apply that guide by role to all approved patterns: settings labels and information, markdown toolbar names and instructions, card action names and status messages, Find controls and status text, Code Template fields, validation and actions, and context-menu instructions, action labels and local status. Accessible text receives the same review as visible text. World introductions, creation titles, descriptions, tags, and sample Group names are authored content; these samples retain their own voice. Existing production copy is not certified by reuse in the showcase.

The foundation's [review record](../docs-internal/designs/design-system/workflow-review.md) records copy findings, evidence limits, and the two workflow demonstrations. Existing-screen alignment remains separate work.

## Pattern: Panel Tab Strip

**Purpose:** Split one editor detail panel's fields into named tabs, so a long panel fits one screen without hiding anything behind a scroll.

**Rule:**

- The strip fills its row. Each tab takes its own width, and the spare room is shared evenly between them.
- Each tab carries an icon and a name. The name is always on `aria-label`, so it reaches assistive technology and role queries whether or not it is drawn.
- Labels fold by the strip's own room, as in the [Collapsing Segmented Control](#pattern-collapsing-segmented-control): every label, then the selected tab's, then icons. The icon never shrinks.
- The strip is named, because the editor's own strip is on the same screen and can carry a tab of the same name.
- The strip is a fixed header row. Only the tab's body scrolls, below it, so the tabs never leave the panel.
- Mode-only tabs are filtered out of the registry before the strip renders, not disabled in place.

**Density:** Compact. The strip is 40px tall at every width. Labels use the production label role; hiding one does not change the strip's height, so the panel below it does not move.

### Composition

- One registry per panel holds the tabs in order, with the value, name, icon, and any mode flag. The strip renders from it and the dev-router ledger is guarded against it.
- The chosen tab belongs to the editor, not the panel. These panels remount per selected item, so panel-held state would reset down the list.
- When the chosen tab is unavailable in the current mode, the panel shows its first tab.

Each panel groups its fields by what kind of thing they are:

| Panel | Tabs | Advanced only |
| --- | --- | --- |
| Entity | Profile · Descriptions · Traits · Openings · Placeholders | Openings, Placeholders |
| Location | Details · Presence · Media · Pins | Pins |
| Stat | Details · Descriptors · Code | Descriptors, Code |
| Trait | Details · Stats · Pins | Pins |
| Dictionary entry | Details · Matching | Matching |
| Overview (right column) | Details · Custom Prompts | Custom Prompts |

The library entity editor lifts Traits and Placeholders onto its own top strip, so its Entity sub-strip shows Profile, Descriptions, and Openings.

Three panels can lose their strip: Simple mode leaves the stat panel, the dictionary entry panel and the Overview's right column a single tab, which is no choice to offer, so each renders that body bare.

The Overview's Readme field holds its own plain tabs (Introduction, Gameplay). A tab inside a panel tab is a field's own control, not a second Panel Tab Strip. The Custom Prompts tab uses status rows instead (see [Lists With Controls or Metadata](#pattern-lists-with-controls-or-metadata)).

The dictionary entry panel splits by cadence rather than height. The panel is not tall, but its matching rules are set once and then sit between the keywords and the value on every later visit. Details holds Name, Trigger Keywords, and Value; Matching holds the rules. Whole Words and Case-Sensitive stay on Details on purpose: they are the only two matching switches Simple mode shows, they modify the keywords they sit under, and keeping them there is what leaves Simple one tab.

It is also the only one of these panels with two hosts. The World Editor holds its tab in the editor's per-panel slot; the library's dictionary editor has no such slot and holds it in modal state for as long as the modal is open.

A tab name may repeat across panels, and may match a tab on the editor's own strip. The strip's own name keeps them apart: the entity panel's Stats tab and the editor's Stats tab both read as "Stats", and only "Entity Fields" says which strip you are on.

### Production mapping

| Need | Component |
| --- | --- |
| The strip itself | `PanelTabsList` in [`panel-tabs.tsx`](../src/components/ui/panel-tabs.tsx) |
| Tab, list, and panel primitives | [`tabs.tsx`](../src/components/ui/tabs.tsx) |
| Five-tab instance and its registry | `EntityManager` in [`EntityManager.tsx`](../src/managers/EntityManager.tsx) and [`entityPanelTabs.ts`](../src/views/entityPanelTabs.ts) |
| Five-tab location instance and its registry | `LocationManager` in [`LocationManager.tsx`](../src/managers/LocationManager.tsx) and [`locationPanelTabs.ts`](../src/views/locationPanelTabs.ts) |
| Six-tab trait instance and its registry | `TraitManager` in [`TraitManager.tsx`](../src/managers/TraitManager.tsx) and [`traitPanelTabs.ts`](../src/views/traitPanelTabs.ts) |
| Instance that drops its strip in Simple mode | `StatManager` in [`StatManager.tsx`](../src/managers/StatManager.tsx) and [`statPanelTabs.ts`](../src/views/statPanelTabs.ts) |
| Two-tab instance, mounted by two hosts | `DictionaryManager` in [`DictionaryManager.tsx`](../src/managers/DictionaryManager.tsx) and [`dictionaryPanelTabs.ts`](../src/views/dictionaryPanelTabs.ts) |
| Its second host | `DictionaryEditorModal` in [`DictionaryEditorModal.tsx`](../src/components/modals/DictionaryEditorModal.tsx) |
| Entity strip in a second host, with Traits and Placeholders on the host's own strip | `EntityEditorModal` in [`EntityEditorModal.tsx`](../src/components/modals/EntityEditorModal.tsx), from `ENTITY_EDITOR_SUBTABS` |
| Isolated reference | [`PanelTabStripReference.tsx`](../src/components/design-system/PanelTabStripReference.tsx) |
| Width coverage | [`entity-panel-widths.spec.ts`](../e2e/entity-panel-widths.spec.ts) |

### Responsive behavior

The pane holding these panels is not monotonic in viewport width. Below `md` the panel is the full-width detail sheet. At `md` the editor splits and the panel takes half of it. A 767px window therefore gives the panel about 715px, and an 820px window gives it about 347px.

So the label steps on at `sm`, off at `md`, and on again at `xl`. The entity strip's five tabs get 63px each in a 375px sheet. "Placeholders", the longest label, is 106px wide with its icon. Two tabs in the same sheet get 157px each, which is why the dictionary entry strip is the one case the label would fit. It hides anyway, because a strip that keeps its labels at a width where its neighbors drop theirs reads as a different control.

The same shortfall returns in the half-width pane between `md` and `xl`: the five tabs get 62px at 768px, 68px at 820px, and 88px at 1024px. At `xl` they get 114px, so "Placeholders" fits with less side padding. Between `sm` and `md` they get 116px to 141px.

A container query would state this directly. `@tailwindcss/container-queries` is not a dependency, and these two breakpoints track the layout's own `md` switch exactly.

The library entity editor is the one host with other breakpoints. Its strip sits beside a Tags column, so the strip is narrow until `lg` and then only widens. It passes `labelClassName="hidden lg:inline"` to `PanelTabsList`. The [`library-editor-widths.spec.ts`](../e2e/library-editor-widths.spec.ts) check fails if a drawn label overflows its trigger.

### State reference

| State | Treatment |
| --- | --- |
| Default | The first tab is selected and its body is the only one mounted. |
| Selected | The active trigger takes the background, foreground, and shadow from the shared tab primitive. |
| Disabled | No tab is disabled. A tab the current mode does not offer is absent from the registry instead. |
| Focus | Arrow keys move between tabs and the shared inset focus ring marks the active one. |
| Overflow | Below `sm` and between `md` and `xl`, the label is hidden rather than truncated or wrapped. The icon keeps its full size. |

The live reference renders four of the five production strips against their own registries. It leaves the stat panel out because that strip's width case is the trait panel's, three equal columns, and the reference exists to show the widths. It holds the chosen tab in mounted React state and never reads or writes authored worlds, saves, library data, or preferences.

### Writing review

- Tab names come from the four production registries, so the reference and the editor cannot drift. Reuse does not certify those names as fully ASD-STE100 compliant.
- **Unverified:** the section headings "Six Tabs" (entity), "Five Tabs" (location), "The Trait Panel", and "Two Tabs, Two Hosts", and the four `Meta` lines, have terminology review only; vocabulary and grammar evidence is not recorded.
- **Unverified:** the entity bodies for Traits and Openings, "The entity's own traits and groups, each one opening on the editor's Traits tab" and "The entity's openings, drawn when a player starts at one of its locations", and the location body for Openings, "The location's openings, drawn when a game starts at this location", have terminology review against the production tab contents only; vocabulary and grammar evidence is not recorded.

## Pattern: Sections Bar

**Purpose:** Pick a view's top-level tab on mobile from one bar that names where you are, so the tab list takes no room until you open it.

**Rule:**

- The bar is full width, under the header. It shows a tree icon, the label **Sections**, the current tab's name at the right, and a chevron that turns when open.
- Opening it expands the tab list below the bar with a grid-rows reveal. The body is `inert` while closed.
- The landing tab is a lone row at the top. A plain line splits each group from the one before it, with no caption, so the order and splits match the Nav Rail. A group with no visible tab draws nothing.
- A pick closes the bar and returns focus to it.
- The list is a real tab list in a vertical tab root with manual activation, so the arrow keys move through the open list without picking.

**Density:** Comfortable. Each row is 44px tall, a touch target.

### Composition

- One registry holds the tabs in order, each with its value, name, icon and group, and the groups in order. The landing tab has no group. A helper returns the landing slot first, then the groups one mode shows, and drops the empty ones.
- The disclosure is shared with the Enter World **Categories** bar, so both screens open and close the same way. Both lists share the selected and hover states.
- Desktop uses the Nav Rail in the list card, fed the same groups. The bar is mobile-only.

The World Editor groups its tabs this way:

| Group | Tabs |
| --- | --- |
| Landing tab | Overview |
| Content | Entities · Locations · Traits · Stats |
| Vocabulary | Dictionary · Placeholders (Advanced only) |
| Logic | None yet, so it draws nothing |

Community Creations has no landing tab. It groups Worlds, Entities, Dictionaries and Avatars, then Prompts, then Contest while a contest exists.

The group names are registry ids. The bar and the rail draw none of them. Each host names its tab list and gives the folding body its own id.

### Production mapping

| Need | Component |
| --- | --- |
| The bar | `EditorSectionsBar` in [`EditorSectionsBar.tsx`](../src/components/editor/EditorSectionsBar.tsx) |
| The shared disclosure | `NavDisclosure` in [`NavDisclosure.tsx`](../src/components/NavDisclosure.tsx), also used by [`EnterWorldWorkspace.tsx`](../src/views/EnterWorldWorkspace.tsx) |
| The registry and its groups | [`worldEditorTabs.ts`](../src/views/worldEditorTabs.ts) |
| The hosts | `WorldEditor` in [`WorldEditor.tsx`](../src/views/WorldEditor.tsx) and `CommunityCreationsBrowser` in [`CommunityCreationsBrowser.tsx`](../src/views/CommunityCreationsBrowser.tsx) |
| Isolated reference | [`SectionsBarReference.tsx`](../src/components/design-system/SectionsBarReference.tsx) |

### State reference

| State | Treatment |
| --- | --- |
| Closed | The bar names the current tab. The list is `inert` and hidden from assistive technology. |
| Open | The chevron turns and the list shows below the bar. |
| Selected | The active row takes the primary fill, the primary foreground text and medium weight. It draws no edge bar, because the list does not select from its left edge. |
| Hover | An unselected row takes the accent background and the foreground color. |
| Focus | The shared inset focus ring. Arrow keys move through the open list. |
| Empty group | Nothing draws, so no line is left without tabs under it. |

The live reference draws the production registry as the Sections bar, with a Simple and Advanced switch. It holds its tab and mode in mounted React state and never reads or writes authored worlds, saves, library data, or preferences.

### Writing review

- Tab names come from the production registry, so the reference and the editor cannot drift.
- **Unverified:** the reference's tab bodies and description have terminology review only; vocabulary and grammar evidence is not recorded.

## Pattern: Nav Rail

**Purpose:** Navigate a surface's top-level sections from a rail inside the surface, so navigation reads as part of the panel and the section count can grow.

**Rule:**

- The rail is the first column inside the surface it drives, below the surface's full-width header. It spans that column's full height.
- It is a real vertical tab list. Each row is a tab named by its label, and the arrow keys move along the rail. The host's panels stay where they are.
- Groups draw in order, split by a plain line. A group with no tab draws nothing, not even its line. No group has a caption.
- The active tab takes the primary fill, the primary foreground text and medium weight, with a bar in the foreground color on the rail's edge. The others are muted, and a hovered one takes the accent background, so hover and selected never look alike.
- A toggle at the bottom collapses the rail to icons and expands it to icons with labels. The rail starts expanded. Each surface remembers its choice on this device. A failed read or write falls back to expanded with no error.
- When the host has no room, the rail draws collapsed and the toggle is disabled. The stored choice does not change, so the rail expands again when room returns.
- A collapsed row names its tab in a flyout on hover or keyboard focus. The flyout is the shared tooltip, with its delay. Focus that a click brings and a tap show no flyout. The disabled toggle still names itself on hover.
- When something replaces the panels, the rail stays drawn with every tab disabled. The selection is kept.

**Density:** Compact. The rail is 52px collapsed and 192px expanded, and each row is 36px tall.

### Composition

- One row layout serves both states. The 18px icon sits 11px in, which centers it in the collapsed rail. The label clips in its own box as the rail narrows; no row changes layout.
- The width animates over 200 ms on `cubic-bezier(0.2, 0, 0, 1)`. Labels stay mounted and fade on the same duration and curve. With reduced motion, both change at once.
- Each tab's accessible name is its label, which stays mounted in both states. The flyout does not name the tab again, and the icon is hidden from assistive technology. The toggle is named **Collapse** or **Expand** and reports its expanded state.
- The host's tab root wraps the rail and the panels with vertical orientation. The root owns the selection; the rail takes the active value only for its edge bar.
- The rail takes the same groups as the mobile **Sections** bar, so the two draw the same order and splits.

### Production mapping

| Need | Component |
| --- | --- |
| The rail | `NavRail` in [`NavRail.tsx`](../src/components/NavRail.tsx) |
| The flyout | `Tip` in [`tooltip.tsx`](../src/components/ui/tooltip.tsx), turned off while the rail is expanded |
| Stored state | `readStorageJson` and `writeStorageJson` in [`keyedStorage.ts`](../src/lib/keyedStorage.ts) |
| Reduced motion | `usePrefersReducedMotion` in [`usePrefersReducedMotion.ts`](../src/lib/usePrefersReducedMotion.ts) |
| Isolated reference | [`NavRailReference.tsx`](../src/components/design-system/NavRailReference.tsx) |

### Responsive behavior

The rail is desktop-only. On mobile the Sections bar takes its place under the header. Below a host's width threshold the rail draws collapsed without a change to the stored choice. The World Editor's threshold is a 544px list card, the room its widest list toolbar needs beside the expanded rail.

### State reference

| State | Treatment |
| --- | --- |
| Expanded | 192px. Icons with labels. The toggle reads **Collapse**. |
| Collapsed | 52px. Icons only. Hover or keyboard focus shows the tab's name in a flyout. |
| No room | Drawn collapsed. The toggle is disabled and its flyout reads **Expand**. |
| Selected | Primary fill, primary foreground text, medium weight, and a foreground-color bar on the edge. |
| Hover | The accent background and the foreground color, on unselected tabs only. |
| Focus | The shared inset focus ring. Arrow keys move along the rail. |
| Disabled | Every tab is disabled at half opacity. The selection is kept. |
| Empty group | Nothing draws, so no line stands without tabs under it. |

The live reference draws the World Editor's registry as the rail beside sample panels, with **No Room** and **Disabled** options. It remembers its expanded state under its own key, `formamorph.designSystem.navRail`, and never reads or writes authored worlds, saves, library data, or a real surface's choice.

### Writing review

- Tab names come from the production registry, so the reference and the editor cannot drift.
- **Collapse** and **Expand** are labels in Title Case.
- **Unverified:** the reference's tab bodies, description, and option labels have terminology review only; vocabulary and grammar evidence is not recorded.

## Pattern: Allowance Ring

**Approved by the user on 2026-11-02.** A small ring between Help and Send fills as the week's Formamorph AI allowance is used. The same ring ends the Preset row in AI settings for a player with access. Selecting it opens a popover with the usage lines and the breakdown, or the state's reason and actions.

**Density:** Compact. A 40px outline icon button holding a 24px ring. Help and the ring share the plain outline. Help's icon and Send's icon are 20px in this row.

**Breakdown bars:** Approved by the user on 2026-11-02. Each group in `HostedBreakdown` has a 4px primary bar over a muted track, as wide as its percent. Nested prompt rows have no bar.

### Production mapping

| Need | Component |
| --- | --- |
| The ring and its popover | `AllowanceRing` in [`AllowanceRing.tsx`](../src/components/game/AllowanceRing.tsx), with `AllowanceRingGlyph` in [`AllowanceRingGlyph.tsx`](../src/components/game/AllowanceRingGlyph.tsx) |
| The figure, its hold and its color | [`allowanceFigure.ts`](../src/lib/hostedAi/allowanceFigure.ts) |
| Popover content | `HostedPresetStatus` in [`HostedPresetStatus.tsx`](../src/components/modals/HostedPresetStatus.tsx) |
| Breakdown rows and bars | `HostedBreakdown` in [`HostedBreakdown.tsx`](../src/components/modals/HostedBreakdown.tsx) |
| Isolated reference | [`AllowanceRingReference.tsx`](../src/components/design-system/AllowanceRingReference.tsx) |

### Responsive behavior

The ring keeps its size at every width. The popover opens above the input, aligned to the ring's end, and scrolls when the height runs out.

### State reference

| State | Treatment |
| --- | --- |
| Below the first threshold | Primary arc over a muted track. |
| From a lower threshold | Warning arc. |
| From the highest threshold, and at 100% | Destructive arc. |
| No usage figure (paused, locked, app-derived) | The track alone. The accessible name holds no percent. |
| During a turn | The figure holds, and moves when the turn ends. |

## Pattern: Here Mark

**Approved by the user on 2026-11-11.** A 14px map-pin icon in the primary color marks the parts of an entity's routine that name the location whose Presence tab holds the editor. It sits on a Start button, before a routine row's sentence, and after a **Can Also Go** entry. The mark has the accessible name "Names <location>".

The mark shows only inside that tab. The entity panel's Routine tab and the full-screen entity card show none.

### Production mapping

| Need | Component |
| --- | --- |
| The mark | `HereMark` in [`HereMark.tsx`](../src/components/HereMark.tsx) |
| What names a location | [`hereMarks.ts`](../src/lib/hereMarks.ts) |
| Isolated reference | [`HereMarkReference.tsx`](../src/components/design-system/HereMarkReference.tsx) |

## Pattern: Usage Report

**Approved by the user on 2026-11-05.** A staff report that reads top to bottom: a row of figure tiles, charts for change over time and rank, then the tables that hold the exact figures.

**Density:** Compact. Tiles use the `text-display` figure with `Meta` lines. Sections use `SectionHeading`, not cards.

**Color:** Every bar uses `bg-primary`, so it follows the selected theme. Never use the fixed `--chart-*` tokens here. They only change between light and dark.

**Contrast:** `--primary` reads at 1.5 to 2:1 in the pale light themes. A chart never stands alone, so a table beside it holds the same figures.

### Composition

| Part | Treatment |
| --- | --- |
| Section | Each section tab opens with its own tiles, so its main figures read without a scroll. The rest follows by importance. |
| Figure tile | Label, one large figure, and one line of context. Four or six across on a wide panel. |
| Day chart | One column per day on a round axis, with a line at the top and at the midpoint. The readout above names the day under the pointer. A day with no value draws no column. Above 60 days, the columns touch. |
| Second figure | A 2px `muted-foreground` tick across the column, named in a legend. One axis only. |
| Ranked bars | Label, a 12px bar, and the figure. Rows sort longest first. |
| Small rows | Rows under 1% of a list's total fold. Bars add them up in one muted last row, and a table says how many it hides. **Show All** on the section's heading brings them back, and **Show Fewer** takes the same spot. One small row alone never folds. |
| Table | Figures align right and words align left. A wide table scrolls sideways inside its own frame. |

### Production mapping

| Need | Component |
| --- | --- |
| The report, its charts and tables | `UsagePanel` and `DayChart` in [`UsageTab.tsx`](../src/components/menu/UsageTab.tsx) |
| The fold for small rows | `useSmallRowFold` in [`useSmallRowFold.ts`](../src/lib/useSmallRowFold.ts) |
| Figure formats and CSV export | [`usageReport.ts`](../src/lib/usageReport.ts) |
| Isolated reference | [`UsageReportReference.tsx`](../src/components/design-system/UsageReportReference.tsx) |

### Responsive behavior

Tiles drop to three columns, then two. Paired sections stack on mobile. Charts keep their height and narrow their columns.

### State reference

| State | Treatment |
| --- | --- |
| Column under the pointer | Full opacity, and the readout names its day. |
| Other columns | 75% opacity. The latest day stays full while the pointer is away. |
| Before the first answer | A `Skeleton` block. |
| Another range is loading | The last figures stay at 50% opacity, and the line under the title says which range loads. |
| Report cannot be read | One `Meta` line, and an error toast. |
| No rows in a section | One `Meta` line in place of the bars or table. |
| A figure has no value | An em dash. A share under 1% reads `<1%`, never `0%`. |

### Writing review

Labels use title case. Times state their zone once, at the top of the report.

## Pattern: Segmented Bar

> 📝 **Proposal.** The look was settled with the user in the Storage Tab spec (rulings Q2 and Q11). The user has not yet approved it in the showcase. Production already uses it, so approval is the next step.

One flat bar that shows the parts of one whole: what fills a disk, or what fills a free tier.

| Part | Treatment |
| --- | --- |
| Track | 22px high, rounded ends, `muted`. Its full width is the scale. What the segments leave is empty track. |
| Segment | One per part, with a 2px gap between segments. Largest first, then the remainder. |
| Remainder | The part of the whole that no named part explains, in `muted-foreground` at 50%. |
| Mark | A dashed vertical line with a small percent label above the bar. |
| Legend | A grid under the bar: a small square swatch, the name, and the size of every segment. When a table under the bar has a row per segment, the table's first cell carries the swatch and the bar draws no legend. |

**Color:** Each part has its own `--chart-*` hue, and keeps it when the order changes. This is the one exception to the Usage Report's `bg-primary` rule, and it applies only to a part-to-whole bar: steps of one hue cannot tell eight parts apart. With more parts than hues, the extra parts share one segment.

**Over the scale:** When the parts pass the scale, the bar is full and the segments keep their shares.

**Access:** The bar is hidden from assistive technology. The legend and a table nearby hold the figures.

| Need | Component |
| --- | --- |
| The bar and its legend | `SegmentedBar` in [`segmented-bar.tsx`](../src/components/ui/segmented-bar.tsx) |
| A disk's or the R2 buckets' segments | [`storageReport.ts`](../src/lib/storageReport.ts) |
| Isolated reference | [`SegmentedBarReference.tsx`](../src/components/design-system/SegmentedBarReference.tsx) |

## Pattern: Download Row

**Purpose:** Show one thing the app downloads to the device, with its size, and let the player get it, stop it, or delete it.

### Composition

| Part | Treatment |
| --- | --- |
| Label | The name, in the label column of the [Aligned Settings Stack](#pattern-aligned-settings-stack). |
| Status line | What the download does. Progress, an error, or the reason this device can't use it takes its place. It keeps the height of the tallest text that can show while the list is open, and centers shorter text in it. A device reason doesn't come or go, so only a row that shows one makes room for it. |
| Size line | The size to download, or the size on this device. It keeps its height while the size is not known. |
| Action slot | One button: **Download**, **Cancel** or **Retry**. It is as wide as the longest of the three, and the slot is empty when nothing is left to do. |
| Delete slot | `QuietTrashButton`. It is off while no file is on the device. |

### State reference

| State | Status line | Action | Delete |
| --- | --- | --- | --- |
| Not downloaded | Description | **Download** | Off |
| Downloading | Progress | **Cancel** | On once a file arrived |
| Failed | Error | **Retry** | On once a file arrived |
| On the device | Description | None | On |
| A step after the transfer | What the step does, such as "Installing…" | None | On |
| Stopped, and the next download continues | Description; the size line says how much arrived | **Download** | On |
| Older files that this version can't use | Says that new files are needed | **Download** | On |
| An update downloads | “Updating to a new version” before the progress. It takes a line of its own where the row is narrow. The size line stays on the version in use, if there is one. | **Cancel** | On |
| Not for this device | The reason | **Download**, off | On while files are left |

- 📌 **Nothing moves.** A state change never moves a control in the list or under it. **Cancel** takes the place of **Download**, so a second click undoes the first.
- ✂️ **Long errors.** The line has room for every error the app words itself. A longer one is cut there, and its full text opens on hover, on focus, and on a tap.
- 🗑️ **Delete asks first.** The dialog names the settings that turn off and the space it frees. It also says what else stops at that moment, such as a running engine. **Cancel** on a download does not ask.
- 🙈 **A row for some devices.** An item can be hidden where it is no use. The list chooses its rows as it opens, so a row never comes or goes under the pointer.
- 📏 **One wording per item.** An item that has a panel elsewhere uses that panel's units and errors.

### Production mapping

| Need | Component |
| --- | --- |
| The row, and its status line and buttons on their own | `DownloadRow`, `DownloadStatus` and `DownloadControls` in [`DownloadRow.tsx`](../src/components/downloads/DownloadRow.tsx) |
| A download error outside the list, such as in the Text to Speech window | `HeldError`, in a box of a fixed height |
| A row per item | [`DownloadsList.tsx`](../src/components/downloads/DownloadsList.tsx) |
| The words of each item | [`downloadCopy.ts`](../src/components/downloads/downloadCopy.ts) |
| State and actions | [`downloads.ts`](../src/lib/downloads/downloads.ts), with one adapter file per item beside it |
| Isolated reference | [`DownloadRowReference.tsx`](../src/components/design-system/DownloadRowReference.tsx) |

Open `#dev?modal=designSystem&tab=download-row` for every state. `#dev?modal=settings&tab=data&subtab=downloads` shows the list in Settings.

## Pattern: Downloads Circle

**Purpose:** Show that something downloads, or that a download failed, on the screens where the player spends time. It leads to the full list.

### Placement

| Place | Where it is | Look |
| --- | --- | --- |
| Main menu | Left of the social links, bottom right. On mobile, left of the **⋯** button. | `secondary`, 48px |
| Game, desktop | Left of **Save Game**, top right | `default`, 40px, with the ring inside its edge |
| Game, mobile | No circle. The ring is on the **⋯** button, and its menu starts with a **Downloads** row. | The **⋯** button as it is |

### Composition

| Part | Treatment |
| --- | --- |
| Ring | One ring for everything that downloads. A finished download counts as full until the last one ends. The ring is empty while no size is known. |
| Icon | `Download`. It is `TriangleAlert` after a failure the player has not seen. |
| Dot | Red, for the same failure. On the **⋯** button, which keeps its icon, the dot holds the warning icon. |
| Popover | The status, the size and the action slot of a [Download Row](#pattern-download-row) for each download, under its name, then **Manage Downloads**. There is no delete. |

### State reference

| State | Circle | Popover row |
| --- | --- | --- |
| Nothing downloads | None | None |
| Downloading | Ring and percent in its name | Progress and **Cancel**. An update says so, as in the list. |
| Finished | Goes away with the last download, or when its popover closes | **Done** |
| Canceled | As above | Description, and **Download** when nothing is on the device |
| Failed | Dot and warning icon until the popover was opened and closed. In a mobile game, until the **Downloads** row was selected. | Error and **Retry** |

- 📌 **Nothing moves.** The circle takes no room in the row it stands beside, so no button moves when it comes or goes. In a game, the story keeps clear of its place at all times.
- 🔼 **The popover grows away from the circle.** **Manage Downloads** is beside the circle, and a new row takes the far end. A row that ends stays until the popover closes.
- 📋 **An open menu keeps its rows.** The **Downloads** row of the **⋯** menu is decided when the menu opens.
- 🗣️ **Access.** The circle's name says what it is and the progress or the failure, such as "Downloads: 39%".

### Production mapping

| Need | Component |
| --- | --- |
| The circle and its popover | `DownloadsCircle` in [`DownloadsCircle.tsx`](../src/components/downloads/DownloadsCircle.tsx) |
| The ring and the dot | [`DownloadRing.tsx`](../src/components/downloads/DownloadRing.tsx) |
| The row and the ring of the **⋯** menu | [`MenuModal.tsx`](../src/components/modals/MenuModal.tsx) |
| What the circle shows, and what the player has seen | `getActivity` and `markFailuresSeen` in [`downloads.ts`](../src/lib/downloads/downloads.ts) |
| Isolated reference | [`DownloadsCircleReference.tsx`](../src/components/design-system/DownloadsCircleReference.tsx) |

Open `#dev?modal=designSystem&tab=downloads-circle` for every state. `#dev?view=mainMenu&downloads=two` shows it in place; `view=gameViewer` shows it in a game.

## Pattern: Header Line

**Purpose:** Line every Surface's top row up on one height, so the app reads as one header and nothing sits under the window buttons.

**Rule:**

- 📏 At `md` and wider, a Surface's top row centers on `y=28`, in a 56px line (`--header-line`). The World Editor bar may sit at `y=29`, because of its border.
- 🪟 The Windows desktop app hides the title bar. Content reaches the top edge, and Windows draws its own minimize, maximize and close buttons over it, 56px tall.
- ↔️ The room for those buttons is `--window-buttons-width`, added to the right end of the row. It's 0 on web, macOS and Linux, because only the desktop flag reads the overlay's `env()` values.
- 🖱️ Empty parts of the line drag the window, including over a dialog's dimming layer. Controls take clicks, and a modal's hidden page never blocks the drag.
- 🔔 Top-right toasts start below the line.
- 🖼️ A full screen editor's top row and its corner button share the line. The row clears the button and the window buttons.
- 🪟 On the desktop flag, a centered dialog never rises above the line, so its close button clears the window buttons. It keeps its size. A scrolling card or scene that reaches the top edge starts below the line.
- 📱 Mobile keeps its own layout.

### Production mapping

| Piece | Where |
|---|---|
| The flag, the drag area and the symbol color | [`windowChrome.ts`](../src/lib/windowChrome.ts) |
| The window options | [`windowChrome.cjs`](../electron/windowChrome.cjs) |
| The tokens and the drag rules | [`index.css`](../src/index.css) |

### In the game

- 🪜 The left and center panels start at the top margin, at `y=16`. The right column starts below the line, and the buttons above it read as its header.
- 📐 In the Windows desktop app, the right column is at least 312px wide (`--game-right-column-min`), so those buttons never reach the center panel.
- 🖱️ Only the top margin and the strip above the right column drag the window, so panel text stays selectable.

## Pattern: Window Corner

**Purpose:** Keep the window buttons readable over any world art, and let them fade with the page behind a popup.

**Rule:**

- 🌅 **Corner gradient.** In game, a soft gradient in the theme's background color sits in the top-right corner. It's above the location art and behind the panels and buttons, and it has no hard edge.
- 🧱 The [Setup Window](#pattern-setup-window) gets the same gradient over its image. Other screens get none, because each has a solid background under the corner.
- 🌫️ **Dimming.** While a dimming layer reaches the window buttons, their symbols fade to white at 25%, in step with the page. They return to the theme color when the popup closes.
- 🪟 A full-window dialog covers its own dimming layer, so the symbols keep full color over it. While a nested dialog closes, its parent's layer keeps them dim.
- 🪟 Both apply only in the Windows desktop app. A dimming layer carries `data-dim-layer`; the dialog, alert dialog and drawer overlays already do.

### Production mapping

| Piece | Where |
|---|---|
| The dimming check and fade | [`windowChrome.ts`](../src/lib/windowChrome.ts) |
| The gradient | `.window-corner-gradient` in [`index.css`](../src/index.css), placed by [`GameViewer.tsx`](../src/views/GameViewer.tsx) and [`SetupWindow.tsx`](../src/components/setup/SetupWindow.tsx) |
| The live reference | [`WindowCornerReference.tsx`](../src/components/design-system/WindowCornerReference.tsx) |

## Pattern: Setup Window

**Purpose:** Ask a new player one question at a time, over the image of the world they are about to play.

> ✅ **Approved.** The user approved the look from a prototype (2026-12-23). Production: first-time setup. It has three steps on the desktop app with no model, and one step elsewhere.

**Density:** Spacious. A step holds one title, one line, at most one panel and its buttons.

### Composition

- 🖼️ **Image.** A world's image fills the window and crops to fit. Each step sets the part that stays in view, and the image slides there when the step changes.
- 🌑 **Dark in both themes.** The text sits on dark art, so the stage uses the dark colors of the player's theme. A black gradient darkens the bottom on narrow screens and the left side from `lg`.
- 📐 **Column.** The content sits at the bottom left and takes no more than 36rem.
- 🔤 **Text.** The title and one line are white, in that order. The step that names a world takes the `hero` size, and any other step takes `banner`. Both grow with the window width.
- 🪟 **Panel.** Controls sit on one glass panel: the background color at 85%, a thin white border and a blur. A step with no controls has no panel.
- 🔘 **Buttons.** The app's standard footer with stock buttons, as in [Paired Footer Actions](#pattern-paired-footer-actions). The main button is far right, and on top on mobile. **Back** sits apart on the left.
- 📶 **Step bars.** One short bar for each step, above the title. The bars and **Back** show only when there is more than one step, and **Back** not on the first.

### Behavior

- 🖱️ **Double clicks.** A step ignores clicks for 700ms after it opens, so the second click of a double click never answers it.
- ⌨️ **Focus** starts on the title of each step and stays in the window. A screen reader reads the step position, the title and the line. Enter presses nothing.
- ⎋ **Escape** leaves the window like its quiet way out, such as **Browse Worlds**. The choices made so far still count.
- ⏳ **Progress.** A download changes the text on the panel, never the height of its status block. The buttons stay in place, and no step opens by itself when the work ends.
- 📏 **Short screens.** The text and the panel scroll. The buttons stay in view.
- 🧘 **Reduced motion.** The image changes place at once.

### Production mapping

| Need | Component |
| --- | --- |
| The window, its steps and its click guard | `SetupWindow` in [`SetupWindow.tsx`](../src/components/setup/SetupWindow.tsx) |
| First-time setup | `FirstRunStep` in [`FirstRunStep.tsx`](../src/components/FirstRunStep.tsx) |
| The model choice on the panel | `AiModelPicker` in [`AiModelPicker.tsx`](../src/components/aiSetup/AiModelPicker.tsx) |
| The download status on the panel | `AiModelStatus` in [`AiModelStatus.tsx`](../src/components/aiSetup/AiModelStatus.tsx) |
| The Semantic Model line on the panel | `SemanticModelLine` in [`SemanticModelLine.tsx`](../src/components/setup/SemanticModelLine.tsx) |
| Its download status, shared with the main menu notice | `SemanticModelStatus` in [`SemanticModelStatus.tsx`](../src/components/setup/SemanticModelStatus.tsx) |
| Isolated reference | [`SetupWindowReference.tsx`](../src/components/design-system/SetupWindowReference.tsx) |

Open `#dev?modal=designSystem&tab=setup-window` to open a sample with three steps, or `#dev?modal=firstRun` for first-time setup. Add `&downloads=semanticPreparing`, `semanticProgress`, `semanticReady`, `semanticFailed` or `semanticOff` for each state of its Semantic Model line.

`#dev?modal=firstRun&tab=model`, `tab=wait` or `tab=world` opens one of the three steps on any build. Add these:

- `&fixture=downloading`, `paused`, `loading`, `downloadFailed`, `loadFailed` or `ready` for the state of the model. `tab=world` with no `fixture` is the step after **Later**.
- `&subtab=demoAI` or `&subtab=wait` for the player's choice.
- `&vramClass=low` for the Formamorph AI card.

## Pattern: Two-Segment Button

**Purpose:** Show two related actions as one control, while each still takes one click.

**Rule:**

- 💊 One round pill, 40px tall, with a thin line between the halves. Each half is its own button with its own tooltip.
- 🧩 Use it for a pair a player reads together, such as **Save Game** and **Load Game**. An action with its own meaning gets its own round button.
- 🚫 Don't use it to pick an option. A choice between states is a [segmented option](#pattern-aligned-settings-stack).

### Production mapping

| Piece | Where |
|---|---|
| The button | `TwoSegmentButton` in [`two-segment-button.tsx`](../src/components/ui/two-segment-button.tsx) |
| The showcase | [`TwoSegmentButtonReference.tsx`](../src/components/design-system/TwoSegmentButtonReference.tsx) |

## Pattern: Surface App Bar

**Purpose:** Put a surface's identity, its everyday tools and its whole-surface actions in one row above everything they act on.

**Rule:**

- The bar spans the window above the surface's panels. Anything that belongs to the bar, such as the Authoring Tour bar, sits under it.
- Left to right: back, the title, then the surface's subject; the search field; the mode; the surface actions; the primary action last.
- The search field sits on the window's center line when space allows, and never overlaps the side columns. The bar measures its end cell and keeps the side columns equal while the field has room. The field is at most 26rem wide and at least 10rem wide.
- The end column always fits its controls. When it needs more than a third of the bar, the field narrows to a floor of 10rem and moves off center.
- A plain line splits the mode from the actions after it.
- The bar shows no save-state text beside Save. The Save face is the only save signal: it shows Save, Saving…, Saved or Failed.
- The subject follows the title after a 12px muted chevron, in the body role, muted. A blank subject shows the title alone, with no chevron. A long subject truncates with "…" before the center group, and a cut-off one shows its full text in the shared tooltip.
- A list card's footer under the bar holds only the open tab's own actions, and draws nothing on a tab with none.

**Density:** Compact. The row uses the shared surface-header geometry: 12px sides, centered in 56px.

### Composition

- The World Editor reads: back, **World Editor**, a chevron, the world's name; the **Search World** field; the History pill; the Mode Select; the Test Bench; Save with its menu.
- The title is the surface's name. The world is the surface's subject, so its name follows the title. No tab's open item ever does.
- Save is a split button. The face saves, and the chevron opens a menu that holds Export World and the Autosave checkbox in both modes. A checkbox row toggles in place and leaves the menu open.
- Every Save label stacks in one grid cell, so the face is as wide as **Saving…** in every state. Saved uses the full `success` fill with `success-foreground` text and icon. After about 2 s it eases over 700ms to the muted Save. Failed uses the destructive fill and does not fade.
- A polite live region beside Save announces Saving, Saved and Save failed. Mobile's icon-only face swaps its icon the same way.
- Tour anchors, tutorial notes and Take Me There targets ride the controls they always named.

### Production mapping

| Need | Component |
| --- | --- |
| The row and its three grid columns | `SurfaceAppBar` in [`SurfaceAppBar.tsx`](../src/components/SurfaceAppBar.tsx) |
| The line between groups | `Separator` with `orientation="vertical"` in [`separator.tsx`](../src/components/ui/separator.tsx) |
| Back | `BackButton` in [`BackButton.tsx`](../src/components/BackButton.tsx) |
| The mode | `ModeSelect` in [`mode-select.tsx`](../src/components/ui/mode-select.tsx) |
| The cut-off tooltip on the subject | `TruncatedText` in [`TruncatedText.tsx`](../src/components/TruncatedText.tsx) |
| The search field | `EditorFindBar` with `layout="docked"` in [`EditorFindBar.tsx`](../src/components/editor/EditorFindBar.tsx) |
| Save, its states and its menu | `SaveSplitButton` in [`SaveSplitButton.tsx`](../src/components/editor/SaveSplitButton.tsx), on `SplitButton` in [`split-button.tsx`](../src/components/ui/split-button.tsx) |
| The save state | `useSaveStatus` in [`useSaveStatus.ts`](../src/components/editor/useSaveStatus.ts) |
| The World Editor's bar | `WorldEditor` in [`WorldEditor.tsx`](../src/views/WorldEditor.tsx) |
| Isolated reference | [`SurfaceAppBarReference.tsx`](../src/components/design-system/SurfaceAppBarReference.tsx) |

### Responsive behavior

The bar is desktop-only. On mobile the surface keeps its card header, and its footer keeps the world actions within thumb reach.

### State reference

| State | Treatment |
| --- | --- |
| Named world | A chevron and the trimmed name in the body role, muted. |
| Blank name | The title alone, with no chevron. |
| Long name | The name truncates with "…" before the center group. Hover shows the full name. |
| Narrow window | When the end column needs more than a third of the bar, the field narrows and moves off center. It never overlaps the controls beside it. |
| Searching | The field shows the match count, and the arrows step through the matches. Escape clears it. |
| Search expanded | The full Find and Replace bar covers the row from the field's slot. The other controls do not move. |
| Unsaved changes | The Save face is enabled. No text says so. |
| Saving | A spinner and **Saving…**. A click does nothing. |
| Just saved | A check and **Saved** on the success fill. An edit returns the face to Save. |
| Saved | After the hold the face fades to the muted, disabled Save. The chevron stays enabled. |
| Save failed | An alert icon and **Failed** on the destructive fill, enabled. Its tooltip and its accessible description say the save failed and a click tries again. It stays until a save succeeds. |
| Simple | The Save menu holds Export World and Autosave. No other world action shows. |
| Advanced | The Save menu holds Export World and Autosave. No other world action shows. |
| Tour running | The Mode Select is disabled; its tooltip says to end the tour. |

The live reference draws the World Editor's bar over sample controls and a sample world name. Its Save runs a short sample save through every state; **Make a Change** gives it something to save, and **Fail Saves** makes the next save fail. Every control changes only the reference's own state, and it never reads or writes authored worlds, saves, library data, or storage.

### Writing review

- The world's name is the author's text, shown as typed after trimming.
- **Unverified:** the reference's description has terminology review only; vocabulary and grammar evidence is not recorded.

## Pattern: History Controls

**Purpose:** Let an author step back and forward through the edits to the open document, and jump to any earlier point, from the surface's app bar.

> ✅ **Approved** on the editor history bar prototype (variant B on desktop, variant A's header on mobile), 2026-10-07. The two-line row was approved on the history labels prototype, 2026-10-08.

**Density:** Compact. Each face is 32px tall.

**Rule:**

- **Desktop: one split pill.** Three faces joined edge to edge: **Undo**, **Redo**, and a chevron that opens **History**. The faces are ghost buttons that share one outline and one set of rounded outer corners.
- Undo and Redo disable at the ends of the history. Their tooltips name the chord: **Undo (Ctrl+Z)** and **Redo (Ctrl+Y or Ctrl+Shift+Z)**. The chevron's tooltip is **History**.
- While the list is open the chevron reads pressed: the secondary fill, with `aria-pressed`.
- **Mobile: one History icon** in the header, between the mode select and the Test Bench. Its popover head holds Undo and Redo as icon buttons, so the header keeps its room.
- The popover opens under the control, aligned to its end. It is not portaled, so the list scrolls inside a dialog host.
- Set the list in the menu row style. It holds the fixed head row **World opened**, one row per Step with its label, the **Saved** marker after the Step that was saved, and the undone Steps dimmed below the current one.
- **A row with a record name has two lines.** Line one is the name in italics, then the field as a small bordered chip. Line two is the verb and type at the meta size.
- Only the name truncates. The verb, the type and the chip always show in full.
- Mute the verb and type with opacity, not a gray color. Opacity stacks with an undone row's dimming, so a muted part never looks brighter than its row.
- **A row with no name has one line:** the verb, the type and the field chip, not muted. A labeled batch shows its label.
- The row's accessible name is the whole label in its natural order, such as "Edit Entity Mara: Player-Facing Description".
- **A cut-off row has its own tip,** not the shared `Tip`. It opens on the left on hover and on keyboard focus, and shows the same parts in the same order. The name wraps and the chip wraps under it, 18rem wide at most. A row that shows in full opens none. The tip adds nothing to the accessible name.
- The popover is 20rem wide, at most 90% of the window.
- Mark the current row with the accent fill and a **Now** tag. Mark the head with the fill only.
- A click on a row moves the document to that point and keeps the list open. The click handler does nothing else.
- The list scrolls in its own box, at most half the window tall, and brings the current row into view.

### Production mapping

| Need | Component |
| --- | --- |
| The pill, the icon, the popover and the list | `HistoryControls` and `HistoryList` in [`HistoryControls.tsx`](../src/components/editor/HistoryControls.tsx) |
| The row tip | `StepRowTip` in [`HistoryControls.tsx`](../src/components/editor/HistoryControls.tsx), on `createTooltipHandle` from [`tooltip.tsx`](../src/components/ui/tooltip.tsx) |
| The World Editor's binding to the open world | `HistoryPill` in [`HistoryPill.tsx`](../src/components/editor/HistoryPill.tsx) |
| Step labels | `stepLabelParts` and `stepLabel` in [`editorHistoryLabels.ts`](../src/lib/editorHistoryLabels.ts) |
| Row style | `MENU_ROW` in [`menuRow.ts`](../src/components/menuRow.ts) |
| Isolated reference | [`HistoryControlsReference.tsx`](../src/components/design-system/HistoryControlsReference.tsx) |

### Responsive behavior

Desktop shows the pill at the head of the app bar's end slot, before the mode select. Mobile shows the icon in the header row. Both read the same history. Open `#dev?modal=worldEditor&history=open` for the list in the editor, or `#dev?modal=designSystem&tab=history-controls` for the isolated reference.

### State reference

| State | Treatment |
| --- | --- |
| Nothing to undo | Undo is disabled. The list shows only **World opened**, marked current. |
| Nothing to redo | Redo is disabled. |
| After an undo | The current row sits above the dimmed Steps. Redo and a click on a dimmed row bring them back. |
| Saved | A **Saved** line with a save icon and a rule follows the saved Step, or the head row when nothing was done since the open. |
| Long history | The list scrolls inside the popover. |
| Authoring Tour running | Every face is disabled. |

The live reference draws both layouts over one sample history, with buttons to add a Step, mark the cursor as saved, and reset. It never reads or writes a world, a save, or storage.

### Writing review

- Step labels are the editor's text: the action, the type, the record's name and the field when one changed.
- **Unverified:** the reference's description and button labels have terminology review only; vocabulary and grammar evidence is not recorded.

## Pattern: Narration Turn

**Purpose:** Show one turn of the story the same way in the Pages and Chat layouts, so a turn's actions and its scene image controls cannot differ between them.

**Rule:**

- One card renders a turn's narration in both layouts. The card owns its surface, its right-click menu, and its action row.
- One action list feeds the row and the menu. Every row icon is also a menu item, and **More** opens that menu for the menu-only actions. **Generate Scene Image** is available only in **More** and the context menu in Pages and Chat.
- The row is absent while the turn streams and when the list is empty. It does not show disabled icons in place of a live turn.
- **Regenerate Stats** sits to the right of **Edit Stats** in the Stats panel, with a tooltip on each button. It also remains in the narration menus. The panel disables regeneration on past turns and while a reply or scene render is running.
- A turn with no scene image shows no plate. There is no empty box.
- Choices in Pages are unnumbered rows. Choices in Chat are unsent bubbles. Both take the same press handlers. **Regenerate Choices** waits for the latest turn to have narration; it remains available after a turn returns no choices. **Jump to Latest** stays hidden before the opening narration.

**Density:** Comfortable. The card uses the narration text size the player sets. The action row and the plate controls are compact icon buttons with tooltips.

### Composition

The parts, in reading order:

| Part | Holds | Notes |
| --- | --- | --- |
| **Sent actions line** | A Chat turn's sent list, folded to a count such as "2 actions" | Chat only: under the player's bubble and images, above the card. |
| **Turn Card** | The plate, the action line, the reasoning block, the narration, then the action row | The caller supplies the body. Chat puts the plate under the narration and keeps the action bubble outside the card. |
| **Scene Plate** | One turn's images, newest in view | A click zooms. Hover or focus within shows previous, the count, next, and delete. One image shows delete only. |
| **Choice rows** | Unnumbered choices, then a Continue action; an inset muted line with centered, muted “or” separates them | Continue and **Regenerate Choices** share a segmented row with a muted vertical divider and no separate icon-button border. Regenerate sits below the choices when Continue is hidden. No rule appears when Continue is the only choice. |

- The action row starts with the turn number, then the icon actions, then **More** for the menu-only actions.
- The action line in Pages is the player's text with a left rule in the primary color and the muted foreground. It is upright, so the player's italics and quote color show. It has its own right-click menu, and that event does not reach the card's menu.
- The sent actions line in Chat is the Action List icon, the row count and a chevron, in the muted foreground at the label size. It is no wider than the bubble's limit. A click opens the read-only rows below it, so the line does not move.
- A turn sent without text draws no bubble. The line replaces it and opens the same menu, with **Copy Text** off.
- A right-click on selected text keeps the browser menu.
- The plate takes its box size from the image header, so the text below does not move when the image decodes.

### Production mapping

| Need | Component |
| --- | --- |
| Card surface, menu wrapper, and action row | `TurnCard` in [`TurnCard.tsx`](../src/components/game/TurnCard.tsx) |
| Icon row and right-click menu | [`BubbleActionRow.tsx`](../src/components/game/BubbleActionRow.tsx) and [`BubbleMenu.tsx`](../src/components/game/BubbleMenu.tsx) |
| The action lists: narration, player action, and choices | `bubbleActions`, `playerBubbleActions`, and `choicesActions` in [`bubbleActions.ts`](../src/lib/bubbleActions.ts) |
| Scene image with zoom, browse, and delete | `ScenePlate` in [`ScenePlate.tsx`](../src/components/game/ScenePlate.tsx) |
| Choice rows | `ChoiceRows` in [`ChoiceRows.tsx`](../src/components/game/ChoiceRows.tsx) |
| Chat's bubble choices and the shared choice text | `ChatChoices` and `ChoiceText` in [`ChatChoices.tsx`](../src/components/game/ChatChoices.tsx) |
| Pages action line with its own menu | `ActionLine` in [`ActionLine.tsx`](../src/components/game/ActionLine.tsx) |
| Chat's sent actions line | `SentActionsFold` in [`ActionListTray.tsx`](../src/components/game/ActionListTray.tsx) |
| Stats panel's **Edit Stats** and **Regenerate Stats** pair | `StatsActions` in [`StatsActions.tsx`](../src/components/game/StatsActions.tsx) |
| Pages host | [`GamePanels.tsx`](../src/components/game/GamePanels.tsx) |
| Chat host | [`ChatNarration.tsx`](../src/components/game/ChatNarration.tsx) |
| Layout parity guard | [`GamePanels.pagesCard.test.tsx`](../src/components/game/GamePanels.pagesCard.test.tsx) |
| Isolated reference | [`NarrationTurnReference.tsx`](../src/components/design-system/NarrationTurnReference.tsx) |

### Responsive behavior

The card and the rows fill the narration column at every width. Long choice text wraps inside its row. The action row stays on one line; the full latest-page row, four icons and **More**, fits the card in a 375px window. The plate is at most 18rem tall and never wider than the card.

On a touch screen, a long press opens the card's menu, and a long press on a choice row appends it. The plate controls show when focus is on one of them, so Tab from the image reaches them without a pointer.

### State reference

| State | Treatment |
| --- | --- |
| Default | Card on `bg-card` with a border. Rows on the panel with a divider between them. Plate controls hidden. |
| Hover | A row takes a light primary tint. A Chat bubble takes a solid border and the tint. The plate shows its controls. |
| Selected | A staged choice, or the choice taken on a past page, takes the primary fill. Hover keeps the fill. Its quoted text inherits the fill's foreground for contrast. |
| Disabled | Past-page rows are disabled and dimmed, except the choice taken. An action whose job cannot start is disabled in the row and in the menu. **Previous image** and **Next image** disable at the ends. |
| Busy | The action whose own job runs shows a spinner in place of its icon. |
| Live | The turn streams, so the card has no action row and no menu actions. |
| Focus | Rows, icons, and plate controls use the shared inset focus ring. On a selected row the ring takes the primary foreground. A focused Chat bubble looks hovered plus its ring, so it never reads as staged. |
| Empty | No image: no plate. No actions: no row. No choices and no choices action: no block. |
| Destructive | **Rewind to Here** is the last menu section and opens the existing confirm. |

The live reference renders the production card, plate, action line, rows, and Stats panel pair with the production action lists. The latest page shows the action line above the narration, with its own menu. A Chat sample shows the sent actions line under a bubble. The pair appears on both pages: both actions work on the latest turn, and both are disabled on the past turn. Its handlers write to a local status line. It never calls an endpoint, draws an image, or reads or writes a save.

### Writing review

- Action labels come from the action builders, and the plate's names come from `ScenePlate`, so the reference and the game cannot drift. Reuse does not certify those labels as fully ASD-STE100 compliant.
- **Unverified:** the headings "Latest Page" and "Past Page", their two `Meta` lines, the status line, and **Restore Images** have terminology review only; vocabulary and grammar evidence is not recorded.
- The pair's labels and tooltips come from `StatsActions`, and the action line's menu from `playerBubbleActions`, so the reference and the game cannot drift.
- **Unverified:** the description's "Right-click a card or the action line for its menu", the past page's "The Stats panel actions are disabled", and the "Stats Panel" label have terminology review only; vocabulary and grammar evidence is not recorded. The sample action text is creative prose and exempt.
- **Unverified:** the heading "Chat Sent Actions" and its `Meta` line have terminology review only; vocabulary and grammar evidence is not recorded.

## Pattern: Speaker Quote Colors

Speaker Quote Colors give each character's quotes their own color, so the player can tell who speaks at a glance. Character Mentions finds the speaker.

### Composition

- 🎨 **32 palette tokens, 21 for Auto.** `--speaker-0` to `--speaker-20` are the Auto colors, most distinct first. The other 11 are pin-only. One set for light mode and one for dark. They stay the same in every palette, so a character keeps one color when the player changes the palette.
- 🔑 **A stable slot.** The entity's place in the cast picks the slot: world entities first, then runtime characters in the order they joined. The player takes no slot. A character keeps its color in every turn and after a reload, and the first 21 never share one. Reordering the world's entities changes the colors.
- 🔘 **Picking.** An author pins any of the 32 in the entity's **Quote Color**, a [Dot Grid](#pattern-dot-grid).
- 💬 **The whole quote.** The color covers the quote and its marks, across bold and italic inside it.
- ⚪ **Unresolved quotes.** A quote with no speaker keeps the player's Quote Color, or the palette's dialogue color.

### When to use it

- Use it only on story narration that Character Mentions has read.
- Quote Color in Display › Accessibility turns it off with every other quote color.
- A speaker's color beats the player's own custom quote color.
- Don't use the speaker tokens for anything that is not about that character.

### States

The color is static. It shows once the turn's reading arrives, and changes no layout. It has no hover, focus, or disabled state of its own.

### Contrast

Each token meets 4.5:1 as text on the background and card surface of every palette, in its mode. Lightness differs by hue, so every color sits near the same contrast. [`speakerPalette.test.ts`](../src/lib/coref/speakerPalette.test.ts) reads [`src/index.css`](../src/index.css) and checks every palette.

### Production mapping

| Part | Source |
| --- | --- |
| Tokens and the quote rule | [`src/index.css`](../src/index.css) |
| Slot and color of each cast entity | [`speakerPalette.ts`](../src/lib/coref/speakerPalette.ts), built once in [`GameViewer.tsx`](../src/views/GameViewer.tsx) |
| A turn's speakers | [`quoteSpeakers.ts`](../src/lib/coref/quoteSpeakers.ts) |
| Quote spans and their speakers | [`rehypeQuoteSpans.ts`](../src/lib/rehypeQuoteSpans.ts) and [`quoteSegments.ts`](../src/lib/quoteSegments.ts) |
| Renderer | `MarkdownRenderer`'s `speakers` prop in [`MarkdownRenderer.tsx`](../src/components/game/MarkdownRenderer.tsx) |

Open `#dev?modal=designSystem&tab=speaker-quotes` for the light and dark panels side by side. `#dev?view=gameViewer&fixture=speakerQuotes` shows the colors in a game, with Character Mentions on.

### Writing review

The panel labels are "Palette" and "In a Turn". The sample narration is creative prose and exempt.

## Pattern: Mention Cards

Mention Cards let the player check whom or what a name, pronoun or quote in narration refers to. Character Mentions finds the link.

### Composition

- 🔗 **Plain-text mentions.** A linked mention reads as prose. A dotted underline in the entity's speaker color shows on hover, on keyboard focus, and while its card is open.
- 🪪 **A small card.** The entity's picture as a 48×56 rounded portrait, cropped from the top, then the name and up to two lines of description. With no picture the player can see, a circle with the entity's initial in its speaker color takes its place. "Wrong character?" sits under them.
- 🔁 **A pick list in the same card.** "Wrong character?" swaps the card's content for the cast: "Who said this?" for a quote, "Who is this?" for a mention. A back button returns to the card, a check marks the current pick, and the last row, "Not Listed", unlinks it. Rows are menu rows (`MENU_ROW`). Picking closes the card, and the colors and links change at once.
- 💬 **Quotes open their speaker.** Clicking or tapping a colored quote opens its speaker's card. A mention inside a quote opens its own card.
- 🕶️ **Player View only.** The card shows what the player knows now: a met entity's name and player description, or a stranger's label. An entity the player has never seen gets no link.

### When to use it

- Use it only on story narration that Character Mentions has read.
- Don't use the card for anything the Player View does not hold.

### States

| State | Look |
| --- | --- |
| Rest | Plain text, no underline. |
| Hover (mouse) | Dotted underline. The card opens after 300 ms and closes 200 ms after the pointer leaves both. |
| Click or tap | The card opens and stays. A second click closes it. |
| Keyboard focus | Focus ring and underline. The card opens and closes on blur. |
| Enter or Space | The card opens and stays, and focus moves into it. Escape or a pick closes it and returns focus to the mention, if it is still linked. |

Touch never opens a card on pass-over: only a tap does.

### Production mapping

| Part | Source |
| --- | --- |
| Mention links in the markdown | [`mentionLinks.ts`](../src/lib/coref/mentionLinks.ts), through `MarkdownRenderer`'s `links` prop |
| Card, triggers and the one shared popover | [`MentionCards.tsx`](../src/components/game/MentionCards.tsx) |
| Card rows from the Player View | `mentionCardRows` in [`MentionCards.tsx`](../src/components/game/MentionCards.tsx), built in [`GameViewer.tsx`](../src/views/GameViewer.tsx) |
| Pick list | `MentionPickList` in [`MentionCards.tsx`](../src/components/game/MentionCards.tsx) |
| Corrections over the reading | [`mentionCorrections.ts`](../src/lib/coref/mentionCorrections.ts), wired in [`GameViewer.tsx`](../src/views/GameViewer.tsx) |

Open `#dev?modal=designSystem&tab=mention-cards` for the light and dark panels side by side. `#dev?view=gameViewer&fixture=speakerQuotes` shows the cards in a game, with Character Mentions on.

### Writing review

The panel labels are "Cards", "Pick List", "Hovered Mention" and "In a Turn". "Wrong character?", the pick-list titles and the unlink row come from the approved prototype. The sample narration and card text are creative prose and exempt.

## Pattern: Inline Prompt Line

**Purpose:** Show a script's question or message as part of the turn, not as a window over it.

**Rule:**

- A prompt is a line in the turn column under the narration. It has the action line's left rule in the primary color and italic text.
- The control sits under the question. The actions are text links: **Cancel** on every prompt, and **OK** where the answer takes more than one press.
- A confirm, and a single ask with up to four options, are pill buttons. One press answers.
- A single ask with five or more options is the production dropdown. **OK** sends the pick and stays disabled until there is one.
- A multiple ask is pill buttons that toggle, then **OK**. An empty pick is an answer.
- An ask for text is the production text field, then **OK**. Enter submits, an empty field included.
- The prompt takes focus when it opens. Escape cancels while focus is inside it. There is no global Escape.
- A tell is the same line with the text alone. It stays with its turn and pages with it. After an answer, a prompt leaves the column.
- A toast is the app toast. The line is never a dialog.

**Density:** Compact. The line uses `text-label`. The field and the dropdown are 2rem tall.

### Composition

| Part | Holds | Notes |
| --- | --- | --- |
| **Rule** | `border-l-2 border-primary pl-3` | The same rule as the Pages action line, so the prompt reads as part of the turn. |
| **Question** | The script's text, italic, in the foreground color | A tell shows this part alone. |
| **Control** | Pills, the dropdown, or the text field | It fills the row. The actions sit at its right. |
| **Actions** | **Cancel** in the muted color, then **OK** in the primary color | Cancel comes first in keyboard order. |

### Production mapping

| Need | Component |
| --- | --- |
| The prompt line and the tell lines | `ScriptPromptLine` and `ScriptTellLines` in [`ScriptPromptLine.tsx`](../src/components/game/ScriptPromptLine.tsx) |
| Tells and toasts out of the store, asks into it | `noticeHost` in [`scriptPrompts.ts`](../src/lib/scriptPrompts.ts) |
| The listener that keeps asks open, and cancels them at unmount | `useScriptPromptListener` in [`useScriptPromptListener.ts`](../src/lib/useScriptPromptListener.ts) |
| Each turn's tells, with their script's timing, kept in the save | [`scriptTells.ts`](../src/lib/scriptTells.ts) |
| Pages host | [`GamePanels.tsx`](../src/components/game/GamePanels.tsx) |
| Chat host | [`ChatNarration.tsx`](../src/components/game/ChatNarration.tsx) |
| Editor hosts: Test Code and the Test Bench | [`ScriptBox.tsx`](../src/managers/ScriptBox.tsx) and [`IssuesInstrument.tsx`](../src/components/editor/IssuesInstrument.tsx) |
| Isolated reference | [`ScriptPromptLineReference.tsx`](../src/components/design-system/ScriptPromptLineReference.tsx) |

### Responsive behavior

Pages spans the narration column. Chat centers the line at bubble width, 85% of the column. Pills wrap onto more rows. A long question wraps; it never truncates.

### State reference

| State | Treatment |
| --- | --- |
| Default | Pills on the panel with a border. Text links without an underline. |
| Hover | A pill takes a light primary tint. A text link takes an underline. |
| Selected | A toggled pill takes the primary fill and a check icon. |
| Disabled | **OK** is dimmed until the dropdown has a pick. |
| Focus | Pills, links, the field and the dropdown use the shared inset focus ring. The line itself takes focus with no ring. |
| Canceled | Cancel or Escape removes the line. The script stops as canceled, and its writes drop. |

The live reference opens the production line in a store of its own under a sample turn, in either layout. Its status line shows what the sample script read. It never reaches play or a save.

### Writing review

- **Unverified:** "Choose One", the reference description, its sample labels, and its status lines have terminology review only; vocabulary and grammar evidence is not recorded. The sample questions are creative prose and exempt.

## Pattern: Request Status Strip

> 📝 **Proposal.** The placement was settled with the user in the Request Status Glyphs spec (rulings Q12 to Q15). The user has not yet approved it in the showcase. Production already uses it, so approval is the next step.

**Purpose:** Show which AI request is running without moving the footer.

**Rule:**

- One row at a time: the turn's request, a Tool round, or a background pass. **Show Silent Requests** gates the Tool and background rows.
- The strip floats over the bottom edge of the narration frame, anchored to the top of the footer. It is out of flow, so the Pager and the action box never move.
- The strip spans the frame's inner width. It has no fill. While it shows, the narration fades out above it: clear under the strip's bottom 1rem, then a 2.5rem fade. The fade stays at every scroll position.
- The narration also fades at both edges as it scrolls, like the Formaquestion column. Each fade grows in over the first 32px of content past its edge and is gone at that edge. While the strip shows, its fixed fade takes the bottom edge.
- The narration gets no reserved padding. The strip can cover the newest line while a request runs.
- The strip takes no pointer events, so the narration under it still scrolls and selects.

**Density:** Compact. The label uses `text-meta` in the muted color. The bar is 4px tall and is the one accent.

### Composition

| Part | Holds | Notes |
| --- | --- | --- |
| **Glyph slot** | The request's animated glyph, 16px, hidden from assistive technology | Each glyph loops with a 400 ms pause, in the label's muted color. A new glyph waits until the old one has shown 300 ms, then crossfades in over 150 ms. With reduced motion on, it holds still. |
| **Label** | The request's name, such as *Generating Narration…* | It truncates at 60% of the row. |
| **Bar** | The indeterminate progress bar | It fills the rest of the row. |

### Production mapping

| Need | Component |
| --- | --- |
| The row and the strip | `RequestStatusRow` and `RequestStatusStrip` in [`RequestStatusRow.tsx`](../src/components/game/RequestStatusRow.tsx) |
| The background pass row | [`BackgroundPassStatus.tsx`](../src/components/game/BackgroundPassStatus.tsx) |
| The host, in Pages and Chat | [`GamePanels.tsx`](../src/components/game/GamePanels.tsx) |
| The glyph map and the glyphs | [`glyphMap.ts`](../src/components/game/statusGlyphs/glyphMap.ts) and [`StatusGlyph.tsx`](../src/components/game/statusGlyphs/StatusGlyph.tsx), over animate-ui's icons in `statusGlyphs/animate-ui/` and ours (quill, masks, split, thought cloud) in `statusGlyphs/icons/` |
| The Thinking header's thought cloud | `ThinkingGlyph`, shown by `ThinkingLabel` in [`ReasoningBlock.tsx`](../src/components/game/ReasoningBlock.tsx) in the game and in Formaquestion |
| Isolated reference | [`RequestStatusStripReference.tsx`](../src/components/design-system/RequestStatusStripReference.tsx) |

### Responsive behavior

Pages, Chat, desktop and mobile use the same strip. The label truncates before the bar shrinks.

### State reference

| State | Treatment |
| --- | --- |
| Turn request | *Generating* and the request's name, such as *Generating Choices…* |
| Tool round | *Calling* and the Tool names. It shows only with **Show Silent Requests** on, and it takes the row over the turn request |
| Background pass | One pass name by precedence, such as *Summarizing turn…*. It shows only between turns, with **Show Silent Requests** on |
| Idle | No strip. The narration shows to the frame's bottom edge |

The live reference shows each row in its strip over a sample frame, above a Pager that stays still. Its Turn row steps through a turn's requests every 2 s, so the glyph swap shows. Below it, the glyph set loops with the requests each glyph serves, and the Thinking header's thought cloud.

### Writing review

- **Unverified:** the reference description and its toggle labels have terminology review only; vocabulary and grammar evidence is not recorded. The sample narration is creative prose and exempt.

## Pattern: Nested Prompt Navigation

**Purpose:** Show the active prompt section while retaining the surrounding prompt list.

- Use the production [PromptNavigationRail](../src/components/modals/PromptNavigationRail.tsx) in Settings.
- The active destination uses the shared [CompactSelectionRow](../src/components/ui/compact-selection-row.tsx) primary fill and foreground, with `showCheck={false}`.
- An open parent has a quiet accent tint and medium weight while a child is selected. Clicking the parent opens Anatomy and makes that parent the active destination.
- Indent child rows and use the smaller `text-meta` size without a connector line. Keep only the current prompt's children open.
- Use uppercase section headings with hairline dividers. Rows wrap long names and retain the shared inset focus ring.
- The rail stays a flex column with a bounded, shrinkable viewport. Long lists scroll independently of the editor; contain wheel scrolling at the rail's ends.
- Below `md`, Settings uses its combined prompt/section selector instead of the rail.
- `aria-current="true"` identifies only the current destination. Navigation buttons do not expose toggle states.

The [live reference](../src/components/design-system/PromptNavigationReference.tsx) uses the production rail with all prompt labels and local selection state in a short container.
Open `#dev?modal=designSystem&tab=prompt-navigation`.
The reference's mobile section selector previews the current prompt's sections; Settings retains its complete combined selector.

### Writing review

Prompt and section labels reuse the production registry. The reference's title and selector label name their controls; it adds no instructional prose.

## Pattern: Request Anatomy

**Purpose:** Show one whole request as labeled blocks, and keep what is a message apart from what is a request setting.

**Approved:** the JSON Reply Shape block, from the Locked Prompt Chips mock, on 2027-01-01.

### Composition

- 🧱 **One bordered block per part, in the order the request sends them.** System Prompt comes first, then Messages, then JSON Reply Shape. Each block has a quiet header with its title and a one-line hint.
- 🧾 **JSON Reply Shape shows raw JSON.** It uses the mono font at `text-meta` and wraps, so the block never scrolls sideways.
- ⚙️ **Its hint says that it is a request setting.** It carries no role label, because it is not a message.
- 🖱️ **Nothing in it is a link.** The player can't edit the shape, so it has no highlight and no hover state.

### Production mapping

| Part | Component |
| --- | --- |
| The blocks | [`RequestAnatomyView`](../src/components/game/RequestAnatomyView.tsx) |
| The panel in Settings → Prompts | [`RequestAnatomyPanel`](../src/components/modals/RequestAnatomyPanel.tsx) |
| The request it draws | [`buildAnatomyHub`](../src/lib/anatomyPreview.ts) |

### Responsive behavior

The blocks stack in one column at every width. Long JSON lines wrap inside the block.

### State reference

| State | Presentation |
| --- | --- |
| The request sends a JSON shape | The block shows after Messages, in both **Chips** and **Preview** |
| The request sends none | No block |

The [live reference](../src/components/design-system/RequestAnatomyReference.tsx) shows the production view over a sample Item Pick request. Open `#dev?modal=designSystem&tab=request-anatomy`.

### Writing review

The title and hint are catalog strings. The sample messages are sample content and exempt.

## Pattern: Whole Request Around a Field

**Purpose:** Let an author read one prompt where the AI gets it, and keep writing it there.

**Approved:** option E of the Locked Prompt Chips mock, on 2027-01-02.

### Composition

- 🔘 **One toolbar button, `Show Whole Request`.** It is a pressed toggle with the `Rows3` icon, before the side-by-side button. It starts off. No second tab row or switch.
- 🧱 **The other parts are around the field's text, in send order.** One card per message, then JSON Reply Shape.
- ✍️ **The field's card holds the live editor.** Its border is stronger than the others. Every other card is read-only.
- 🏷️ **Each header is one line.** It gives the message's role and whose text the card shows. A long name truncates, so the header never moves the editor.
- 🎨 **Chips and values look as the field draws them.** No label chips and no source tints.
- 🔅 **Text that nobody can edit is dimmed.** The author must see which words are not theirs or the preset's.

### Behavior

| Control | Result |
| --- | --- |
| The button | Shows or hides the other parts. The text, its undo history, and unsaved edits stay |
| **Edit** | The editor in its card. The other cards show chips |
| **Preview** | Every card shows values. It opens even when the field's own text has no chips |
| Side by side | Both panes show the whole request, and their cards scroll together |
| The field's own text in **Preview** | Goes back to the editor |
| Preset text | A toast names the preset and where to edit it |

The field keeps one height with the button on, and the cards scroll inside it.

### Production mapping

| Part | Component |
| --- | --- |
| The button and the scroll panes | [`PromptField`](../src/components/prompt/PromptField.tsx), `wholeRequest` prop |
| The cards | [`WholeRequestView`](../src/components/game/WholeRequestView.tsx) |
| A world prompt's request | [`WorldWholeRequest`](../src/managers/WorldWholeRequest.tsx) |

The [live reference](../src/components/design-system/RequestAnatomyReference.tsx) shows the button over a sample field. Open `#dev?modal=designSystem&tab=request-anatomy`.

### Writing review

The button label and the card headers are catalog strings. The sample messages are sample content and exempt.

## Pattern: Owner Flyouts

**Purpose:** Pick one entity from the world's entity groups, or one location from its location tree, without leaving the tab.

This pattern differs from two others on purpose. Its entity list sits inside the **+** menu, unlike the Searchable Group Picker, because each level stays short. Its rows keep a check column in a held-state flyout, unlike Compact Selection Lists, so entity rows and group rows align.

- 🧭 **One level at a time.** The flyout shows one entity group level. A group row carries a folder icon and a trailing chevron, and opens that group's level. A group with no entity anywhere below it has no row.
- ⬅️ **Back row.** Above the rows, a Back row with an arrow names the level you're on. It returns one level. On the top level of a menu drill-in, it names the menu row that opened the list and returns to the menu.
- 👤 **Custom Persona icon.** The entity with the Custom Persona mark sits in its Entities-tab place and carries its own icon.
- ✅ **Check column.** A flyout that shows held state starts every row with a check column, so group rows and entity rows align. A held entity reads checked and dimmed, and can't be picked.
- 💬 **Refusal reason.** A held row carries a tip that says why it can't be picked: "Already links Trust", "Already owns Trust", "Already links Body, which holds Trust". A menu that doesn't list the entity starts the line with its name ("Bram already links Trust"). The row stays reachable by keyboard, and screen readers read the reason. A touch screen shows no tip.
- 📍 **Location levels.** A location list follows the location tree the same way. A location with a pickable location below it opens its level, with a chevron. Every other row is a plain pick.
- ➕ **Add to row.** When the location that opened a level can be picked too, the level starts with **Add to <name>**, a plus icon and a divider under it. Without it, a location with pickable children could never be picked.
- 🚫 **Empty drill-in.** A menu row that opens a list with nothing to pick stays visible and disabled.
- 📜 **Add Script owners.** The Scripts tab's Stat and Trait lists show the world's own records first. A divider follows, then the entities with records of their own. An entity row carries the entity icon and opens its records.
- Rows use the menu's row size and padding. Long names wrap. The list scrolls inside the popover when it outgrows the space.

| Instance | Where | After a pick |
| --- | --- | --- |
| **Location** / **Entity** | The Openings tab's **+** menu drills in, over the owners the tab doesn't list | The popover closes, and the owner is listed and selected with one blank opening |
| **Add Trait to Entity** / **Add Group to Entity** | The Traits tab's **+** menu drills in | The popover closes and the new row is selected |
| **Link To…** | Right-aligned at the top of a world trait's or group's Details, and beside a selected link's Linked-from line, in Advanced | The popover stays open and the row turns checked |

### Production mapping

| Need | Component |
| --- | --- |
| Levels, Back row, check column | `OwnerList` in [`OwnerPicker.tsx`](../src/managers/OwnerPicker.tsx) |
| Rows and levels | `ownerChoices` in [`ownerChoices.ts`](../src/lib/ownerChoices.ts) |
| Menu row | `MENU_ROW` in [`menuRow.ts`](../src/components/menuRow.ts) |
| Link button | `LinkToOwnerButton` in [`OwnerPicker.tsx`](../src/managers/OwnerPicker.tsx) |
| Location levels, Add to row | `OpeningsAddMenu` in [`OpeningsAddMenu.tsx`](../src/managers/OpeningsAddMenu.tsx) |
| Pickable locations and entities | `locationPicker`, `entityPickChoices` in [`openingsTab.ts`](../src/lib/openingsTab.ts) |
| Refusal reasons and their text | `HeldReason` and `heldReasonText` in [`heldReasons.ts`](../src/lib/heldReasons.ts) |
| **+** menu drill-in | `traitsMenu` in [`WorldEditor.tsx`](../src/views/WorldEditor.tsx) |
| Isolated reference | [`OwnerFlyoutReference.tsx`](../src/components/design-system/OwnerFlyoutReference.tsx) |

Open `#dev?modal=designSystem&tab=owner-flyouts`. The reference uses sample entities and local state. It never reads or writes a world.

### Responsive behavior

The same levels work on desktop and on a phone. Nothing opens to the side, so a narrow panel never clips a level. Each level's Back row takes focus as it opens.

## Pattern: Blueprint Overrides

**Purpose:** Show which fields of a link or copy differ from its blueprint, and return them to it.

- ↺ **Field Reset.** An overridden field ends its label row in a ghost **Reset** button with a rotate icon. A field that reads its blueprint live has no Reset. Each Reset's accessible name adds the field, such as "Reset Requires".
- ⚠️ **Stale marker.** When the blueprint changed a field after the override was made, a warning-colored "Blueprint changed" line with a warning icon sits just left of that field's Reset. It shows on the details panel only, never in the tree.
- 🧊 **Frozen footer.** Below every panel tab, the host's actions sit on the right: **Edit Blueprint**, then **Reset to Blueprint**, which is unavailable while nothing is overridden. A link row has no **Link To…**. The open panel's own action, such as **Preview**, sits alone on the left.
- Read-only fields keep their normal look, with editing off.

### Production mapping

| Need | Component |
| --- | --- |
| Field Reset, stale marker, label row, footer | `FieldReset`, `LabelRow` and `BlueprintFooter` in [`BlueprintReset.tsx`](../src/components/editor/BlueprintReset.tsx) |
| Trait link panel and footer | `LinkedTraitManager` and `LinkFooter` in [`TraitLinkPanel.tsx`](../src/managers/TraitLinkPanel.tsx) |
| Footer row and its left slot | `DetailFooter`, `DetailFooterScope` and `DetailFooterLead` in [`detail-footer.tsx`](../src/components/ui/detail-footer.tsx) |

## Pattern: Travel Hint Pair

**Purpose:** Edit a two-way Connection's two Travel Hints, one for each direction, or use one hint for both.

- 📚 **Two stacked boxes.** Each box edits one direction and carries that direction in its label. A link copies the top box into the bottom box.
- 🔗 **Vertical link toggle.** A ghost button sits to the right of both boxes. It spans from the top of the first box to the bottom of the second, so it never covers the first label. Its icon, turned upright, is a chain (`link`) when linked and a broken chain (`unlink`) when unlinked. Its tooltip names what a click does: **Link Travel Hints** or **Unlink Travel Hints**.
- 🔒 **Linked.** The top box writes both directions. The bottom box is read-only, muted, and shows the top box's text. Screen readers hear that it copies the first Travel Hint.
- ✏️ **Unlinked.** Both boxes are editable. Unlinking restores the text the bottom box had before the last link.
- ➡️ **One-way.** One box and no toggle. Switching to two-way adds the second box, linked.

The link state is never saved. The pair opens linked when both hints are equal, and reads the state again when the hints change somewhere else, such as an undo.

| Instance | Box labels |
| --- | --- |
| Canvas inspector | An arrow icon plus the destination name. Clicking an arrow on the canvas focuses its box. |
| Location panel's Connections list | **To** *partner* for the trip out, **From** *partner* for the trip in |

### Production mapping

| Need | Component |
| --- | --- |
| Boxes, toggle, link memory | `TravelHintPair` in [`TravelHintPair.tsx`](../src/components/editor/TravelHintPair.tsx) |
| Link and unlink rewrites, opening state | `withLink`, `withUnlink` and `hintsLinked` in [`connectionEditing.ts`](../src/lib/connectionEditing.ts) |
| Canvas inspector | `ConnectionInspector` in [`ConnectionInspector.tsx`](../src/managers/ConnectionInspector.tsx) |
| Location panel | [`LocationConnections.tsx`](../src/managers/LocationConnections.tsx) |
| Isolated reference | [`TravelHintPairReference.tsx`](../src/components/design-system/TravelHintPairReference.tsx) |

Open `#dev?modal=designSystem&tab=travel-hints` for linked, unlinked, and one-way samples in local state. The **Locations** tab's quay-to-garden pair has different hints, so its arrow labels sit on their outer sides.

## Pattern: Distance Mark

**Purpose:** Show a Connection's distance, Nearby or Far, as a small picture and its word.

- 📏 **Line, then word.** The mark has one fixed width. The shorter word gets the longer line, so marks line up in a list.
- ➖ **Nearby** is a short straight line. Nearby always shows its mark; it is never blank.
- 〰️ **Far** is a dotted sine wave with few humps, one every 8 px.
- 🎨 **Current text color.** The mark has no color of its own. It follows the text around it, so it works in both themes and in a muted row.

| Instance | Where |
| --- | --- |
| Distance choices | Both choices of the Connection widget's **Distance** control |

## Pattern: Connection Widget

**Purpose:** Edit one Connection's Travel, Distance and Travel Hints, the same way on every surface.

- ↔️ **Travel.** A label, then a three-choice segmented control: both ways, one way out, one way in. No line under it.
- 📐 **Distance.** A label with an **ⓘ**, then a two-choice segmented control of [distance marks](#pattern-distance-mark). It is as wide as the first two Travel choices, which sit right above its two choices; the third slot stays empty. The **ⓘ** holds the full explanation. No line under it.
- 💬 **Travel Hints.** The [Travel Hint Pair](#pattern-travel-hint-pair), with no group label above it.
- ↩️ **Re-clicking the active choice changes nothing.** A Connection always has a direction and a distance.

The widget takes a Connection and hands back the rewritten record. Each surface supplies its own wording:

| Surface | Travel choices | Hint box labels |
| --- | --- | --- |
| Location panel | An icon and a word: **Both Ways**, **To There**, **To Here** | **To** *partner*, **From** *partner* |
| Canvas inspector | An icon only. The tooltip names both ends. | An arrow plus the destination name |

### Production mapping

| Need | Component |
| --- | --- |
| Distance mark | `DistanceMark` in [`DistanceMark.tsx`](../src/components/editor/DistanceMark.tsx) |
| Travel, Distance and hints | `ConnectionFields` in [`ConnectionFields.tsx`](../src/components/editor/ConnectionFields.tsx) |
| Isolated reference | [`ConnectionFieldsReference.tsx`](../src/components/design-system/ConnectionFieldsReference.tsx) |

Open `#dev?modal=designSystem&tab=connection-widget` for both values of the mark, muted and in full color, and for the widget in local state.

## Pattern: Sentence Token

**Purpose:** Edit one part of a sentence in place, such as the time in a routine row.

- 🔗 **Look.** A dotted-underline button in the sentence's own text, with an accent fill on hover and a focus ring.
- 💬 **Editor.** A click opens a popover with that part's editor. It aligns to the token's start, standard or wide.
- 🏷️ **Label.** The button's spoken label names the part and its value, such as *Time: Morning*.
- 🔁 **Flip.** A yes-or-no part, such as *has* / *doesn't have*, flips on one click with no popover.
- 📋 **List.** A part picked from a list opens a searchable pick list; a pick closes it.
- ⚠️ **Broken.** A part that points at nothing reads red with a warning icon, and its tooltip says why.
- ↩️ **Long.** A token as long as an equation wraps across lines with the sentence. Where only one piece is broken, that piece alone reads red.
- 🪟 **Modal.** The Requires field's token popovers are always modal, so the wheel scrolls them inside another popover or a dialog.
- ➕ **Muted.** An add control in the sentence, such as *and…*, uses the muted token look.

| Need | Component |
| --- | --- |
| Token with its popover | `SentenceToken` in [`sentence-token.tsx`](../src/components/ui/sentence-token.tsx) |
| Token that flips | `SentenceFlipToken` in [`sentence-token.tsx`](../src/components/ui/sentence-token.tsx) |
| Token with a pick list | `SentenceListToken` in [`sentence-token.tsx`](../src/components/ui/sentence-token.tsx) |
| Token look on another button | `SENTENCE_TOKEN_CLASS`, `MUTED_SENTENCE_TOKEN_CLASS` in [`sentence-token.tsx`](../src/components/ui/sentence-token.tsx) |

Open `#dev?modal=designSystem&tab=routine-sentences` to see it in the routine sentences.

## Pattern: Requirements

**Purpose:** Edit when something applies, such as an entity's **Enabled** or a trait's **Requires**, as [sentences](#pattern-sentence-token).

- 🏷️ **Label.** The field's name, then an optional **ⓘ**, then a control such as a link's **Reset**. The **ⓘ** is named for its field, such as *More about Unlocked*. There is no line under the label.
- ➕ **Empty.** With no requirements, muted words after **Add a requirement…** say what that means, such as *Always on* or *Never locked*. They leave at the first requirement and return when the last one goes. The add control keeps its left edge.
- 🪆 **Nested.** A location with no requirements inside one that has them reads *Follows* and the nearest such location's name.
- ⚠️ **Warning.** A problem stays visible under the requirements. Where the words would contradict it, only the warning shows.
- ♿ **Screen reader.** The words are the add control's description.

| Need | Component |
| --- | --- |
| The requirements | `RequirementsField` in [`RequirementsField.tsx`](../src/components/editor/RequirementsField.tsx) |
| The requirements on an image, gate or item | `HostRuleRequirements` in [`ImageRuleCog.tsx`](../src/components/editor/ImageRuleCog.tsx) |
| A gate with its warning | `HostGateField` in [`HostGateField.tsx`](../src/components/editor/HostGateField.tsx) |
| Isolated reference | [`RequirementsReference.tsx`](../src/components/design-system/RequirementsReference.tsx) |

Open `#dev?modal=designSystem&tab=requirements` for the field empty, nested, filled and with an **ⓘ**, in local state.

## Pattern: Routine Sentences

**Purpose:** Edit an entity's daily routine as plain sentences, such as *Morning – Afternoon, stays at Smithy.*

- 📝 **One row, one sentence.** Rows sort by time of day. Free hours sit between them as muted lines with a cup icon, or one *Busy all day.* line.
- 🔗 **Tokens.** The time, the verb and the locations are dotted-underline buttons. Each opens a popover with its own editor: the time editor, the **Stay** / **Wander** / **Patrol** / **Away** toggle, or the location editor. An **Away** row has no location token.
- 🔒 **Lock.** A lock button leads each sentence. Its tooltip says what the locked state does.
- 🗑️ **Delete.** A ghost trash button ends each sentence, always visible so touch can reach it.
- ⚠️ **Disconnected location.** The token gets a warning icon; the location list shows the name in the warning color with the same icon.

### Day strip

A 24-hour bar sits above the sentences, with time-of-day icons over it (full name in a tooltip).

- 🎨 **Action colors.** Each row is a band in its action's token: `routine-stay`, `routine-wander`, `routine-patrol`, at 70% fill. An **Away** row has no place and no token of its own: its band is `muted-foreground` at 25%. A matching swatch leads its sentence. The tokens are set once per mode, never per palette.
- 🧱 **Layers.** An All-day row sits under the timed rows at half strength. Free time is hatched; clicking it adds a Stay over exactly that time.
- 🎯 **Selection.** Clicking a band or a sentence selects that row in both places: the band takes a primary inset ring, the sentence an accent fill. A press anywhere else, except an open row editor, clears it.
- ↔️ **Handles.** Each timed band has a handle on both ends. A drag snaps to time-of-day edges or whole hours, by the row's format, and stops before another timed row. A label above the handle names its place (*From Morning*, *To 14:00*). The selected row's handles sit on top at a shared edge. Arrow keys move a focused handle one snap.

### Location list

Wander and Patrol share one list inside the locations popover: grip, an optional stop number, the location, the action's own field, then remove. Wander's field is a weight box and its percent; Patrol's is a wait (number plus **Minutes** / **Hours** / **Parts of the Day**). The grip reorders by drag or keyboard. **Add Location** opens a Breadcrumb Picker.

### Time editor

A swap button leads the row: **Use Hours** or **Use Time of Day**. Time of day uses two selects; hours use two time-only Date Time Fields. Choices another timed row holds are disabled, and a typed overlap is refused with a note.

### Production mapping

| Need | Component |
| --- | --- |
| Sentence, time editor, action toggle | `RoutineRow`, `RowTimeEditor` in [`RoutineRow.tsx`](../src/managers/routine/RoutineRow.tsx) |
| Tokens | `SentenceToken` in [`sentence-token.tsx`](../src/components/ui/sentence-token.tsx) |
| Location list, wait field | `RoutinePlaceList`, `IdleField` in [`RoutineFields.tsx`](../src/managers/routine/RoutineFields.tsx) |
| Day strip and handles | `DayStrip` in [`DayStrip.tsx`](../src/managers/routine/DayStrip.tsx) |
| The tab | `RoutineTab` in [`RoutineTab.tsx`](../src/managers/routine/RoutineTab.tsx) |
| Isolated reference | [`RoutineSentenceReference.tsx`](../src/components/design-system/RoutineSentenceReference.tsx) |

Open `#dev?modal=designSystem&tab=routine-sentences` for a Stay, a locked row, a Wander with a disconnected location and a Patrol under their day strip, in local state.

## Pattern: Modifier Sentences

**Purpose:** Read and edit Modifier rows as plain sentences, such as *While equipped, modify Vigor by +2.*

- 📝 **One row, one sentence.** Stat: *modify Vigor by +2*, with *Min*, *Max* or *Regen* after the stat when the row moves that part. Trait: *give Brave*. Apply Effect: *apply Poison at full power* or *at power 2*. Skill: *give Fireball*. Body: *set the Body to Wolf*.
- ⏱️ **Duration.** A row that acts once ends with *for 1 hour*, *for an instant*, *for the Effect's duration*, *permanently* (a plain row's Permanent) or *until removed* (an Effect's Until Removed).
- 🔗 **Tokens.** Each part is a Sentence Token whose popover holds that part's field control. The stat token edits the stat and its part (Min, Max, Regen), since it shows both; the amount token edits only the number. An unset part reads as its noun: *a stat*, *a trait*, *an Effect*, *a Skill*, *a Body*.
- 🧭 **When lead.** On an item, a When token starts the sentence and lowercases the verb. Picking another When moves the row to the end of that When. A row moved to a When that acts all the time loses its duration. A Body row can't move to a When that already has one; that When reads *Has a Body*. A Skill row can't move to **On First Obtain** or **After Use**; both read *Not for Skills*.
- 🗂️ **Groups.** Rows sort by When (**While Equipped**, **While Owned**, **On First Obtain**, **After Use**), with space between groups and no header or divider. An empty list reads *No modifiers yet*.
- ➕ **Add a modifier….** A muted token ends the list. On an item it opens the Whens with their hints, then the kinds behind a Back row. **Add Effect** waits for an Effect and says *No Effects yet*, with a link to the Effects tab. **Add Skill** does the same for the Skills tab, and shows only under the Whens that act all the time. **Add Body** shows only in a world with a Body and says *Has a Body* once that When has one. Without Whens the kinds open directly. An Effect offers no **Add Effect**.
- 🗑️ **Delete.** A Quiet Trash Button ends each sentence.
- 🪄 **Whom lead.** On a Skill, a two-way token starts each sentence: *On the target* or *On the user*. A click switches it. A Skill also has *remove Poison* and *remove every Effect tagged "curse"*, and its menu token reads **Add a result…**.
- 🧮 **Scaled strength.** A Skill's amount or power can grow with stats. The [Stat Term editor](#stat-term-editor) below covers it.
- 🎚️ **One kind.** An Option value's Stat Changes hold stat rows only, so **Add a modifier…** adds one on a click, with no menu. Its stat token names an entity's stat with the owner (*Wolf: Health*), and **Starting Value** is the unnamed part, as Value is on an item.

| Need | Component |
| --- | --- |
| One row as a sentence | `ModifierSentence` in [`ModifierSentence.tsx`](../src/managers/ModifierSentence.tsx) |
| Add a modifier… and its menu | `AddModifierMenu` in [`AddModifierMenu.tsx`](../src/managers/AddModifierMenu.tsx) |
| An item's list | `ItemModifiersField` in [`ItemModifiersField.tsx`](../src/managers/ItemModifiersField.tsx) |
| A trait's or an Effect's list | `ModifiersField` in [`ModifiersField.tsx`](../src/managers/ModifiersField.tsx) |
| A Skill's result rows | `SkillResultsField` in [`SkillResultsField.tsx`](../src/managers/SkillResultsField.tsx) |
| A fixed world for a host with none | `ModifierWorldContext` in [`modifierWorld.tsx`](../src/managers/modifierWorld.tsx) |
| Isolated reference | [`ModifierSentencesReference.tsx`](../src/components/design-system/ModifierSentencesReference.tsx) |

Open `#dev?modal=designSystem&tab=modifier-sentences` for an item with rows in three Whens and a Skill with four results, in local state.

### Stat Term editor

A Skill result's amount or power is a plain number, or a base number plus stats. The same token opens both.

- 📝 **Sentence.** The token reads as an equation: *modify Vigor by −(20 + 0.5 × user's Strength)* or *apply Poison at power (1 + 0.02 × user's Focus)*. Limits follow it: *, at least 1, at most 40*. The sign outside the brackets is the direction. A base of 0 is left out.
- ⚠️ **Deleted stat.** Its piece of the equation reads *unknown stat* in red with the warning icon. The tooltip says that it counts as 0.
- 🎯 **Several targets.** When a result on the user reads the target's stat and the Skill can reach more than one target, the sentence says what lands. An amount ends with *for each target*. A power ends with *using the strongest result*.
- 🔢 **No stats yet.** The popover holds the number box and a muted **Add a stat…**, which is the stat picker itself. The first pick turns -20 into **Lower** and 20.
- 🧾 **With stats.** The popover reads as a receipt, 28rem wide. A heading says what changes: *Lower Vigor by*, where **Lower** is a flip token, or *Poison's power*. Each line under it has a number box on the left and what it comes to on the right. A line across ends the sum, and the total follows.
- ➕ **Stat line.** A **+** or **−** button, the multiplier without its sign, the stat as a token, what it adds now, then a Quiet Trash Button. The token's popover picks whose stat, the stat and its part. A new stat starts at 0.2 for an amount and 0.01 for a power, and its box takes the focus.
- 🚧 **Limit line.** **Add a limit…** adds **At Least** or **At Most**, each where it holds nothing back. A limit that sets the total shows its number in the warning color. A limit that breaks the rules stays in its box with a red border and a line that says why. It saves once it fits.
- 🔍 **Total.** *Lowers Vigor by 63*, large, then *at Focus 50, Guard 10 · rounded*. The stats are a token whose popover holds the test numbers, one box per stat and side, filled with the starting value. They never save, and a deleted stat gets no box. **rounded** is a flip token, and a power has none.
- ↕️ **Range.** The last line gives the weakest and the strongest result with the stats that make them. It hides when every result is the same.

| Need | Component |
| --- | --- |
| The amount and power tokens with their popovers | `useStrengthTokens` in [`StatTermEditor.tsx`](../src/managers/StatTermEditor.tsx) |
| Turn it on for a Skill's results | `scaling` on `SkillResultsField` in [`SkillResultsField.tsx`](../src/managers/SkillResultsField.tsx) |

The same page shows it under **Scaled Amounts** and **Scaled Powers**: no stats, one, several with both limits, a deleted one, and a result on the user that reads the target.

## Pattern: Quiet Trash Button

**Purpose:** Delete one row without drawing the eye to the delete.

- 🔇 **Look.** An icon button with no outline and no fill. The icon is `muted-foreground`.
- 🔴 **Hover.** Only the icon turns `destructive`. The button gets no fill.
- 🎯 **Focus.** An inset focus ring, so it stays inside a tight row.
- 🏷️ **Label.** The spoken label names what it removes, such as *Remove Stat*.

Modifier Sentences use it today. Other trash buttons keep their current look until they move in a separate effort.

| Need | Component |
| --- | --- |
| The button | `QuietTrashButton` in [`quiet-trash-button.tsx`](../src/components/ui/quiet-trash-button.tsx) |
| Isolated reference | `QuietTrashButtonReference` in [`ModifierSentencesReference.tsx`](../src/components/design-system/ModifierSentencesReference.tsx) |

Open `#dev?modal=designSystem&tab=quiet-trash-button` for the button at rest and disabled.

## Pattern: Formaquestion Window

**Purpose:** Keep help in view while the player works. The window is not a dialog: it does not dim the app, it does not take the keyboard, and it stays usable above every dialog.

> 📝 **Proposal.** The user approved these patterns on the ticket 14 prototype (2026-10-01). The table at the end shows which ones production has today.

**Density:** Compact. The title bar is 40px tall. Lists use the Compact Selection Lists rows.

### Composition

- 🏷️ **Help tab.** A launcher that stays flat against one of the four screen edges and is round on its inner side. Its label reads top to bottom on the right edge, bottom to top on the left edge, and left to right on the top and the bottom. It is never upside down. A press opens or closes the window. A drag, or an arrow key while the tab has focus, moves it. The tab shows the accent fill while the window is open.
- 🪟 **Floating window.** A title bar with the name, **Wide View**, **Open Guide**, a **⋮** menu and **Close**. **Wide View** keeps one icon and stays lit while on. **Open Guide** shows the Guide full screen: the rail with the search field and the contents beside the reader. The window waits under it, and both share one view, so the open section carries both ways. The menu holds **Clear Conversation**, the **Chat Style** radio items (**Auto**, **Minimal**, **Full**), the **Mascot Position** radio items (**Above**, **Below**, **Inside**, **Outside**), **Open Guide**, **Open Wiki**, **AI Context** and **Settings**, in that order in every chrome. **Open Wiki** asks first in a small dialog, with a **Don't Ask Again** checkbox, then opens the wiki page of the section the reader shows, or the wiki home. The full-screen Guide has the same **Open Wiki** button in its header. Only the framed window has the title bar button. The mobile-size sheet leaves out **Mascot Position**, because it draws no mascot. Under Bubble, the menu offers only **Inside** and **Outside**. It renders in the window's layer, and hangs from the corner of the button that has room, so it always comes from the button. **Close** is a bare X in the dialog style. A dialog opened from the menu closes the window and reopens it on close. The title bar moves the window. A grip at the bottom right corner resizes it. The window stays whole on the screen. Only the tab snaps to an edge.
- ↔️ **Two widths.** Narrow (400px) shows one part at a time behind three tabs: **Ask**, **Search** and **Guide**. Wide (720px) shows a rail with search and contents beside the conversation or the reader. **Wide View** swaps them, and the grip crosses the same line at 560px. The conversation, the search text and the open section carry over.
- 💬 **Conversation.** A scrolling log of questions and answers above the question field. It stays at its end while an answer comes in, unless the player scrolled up. The question field is one line and grows with its text while focused, as the game's action box does.
- 🙋 **Question bubble.** The player's question, right-aligned on `muted`, with an 8-unit left margin so it never spans the full width.
- 📝 **Answer.** Markdown through the streaming renderer, with no bubble. A `Meta` line says **Stopped** under an answer the player ended.
- 📋 **Code block.** A fence in an answer or a guide page is the highlighted block with a ghost icon button, **Copy**, at the right of its header row. Copy confirms with a **Copied** tip above the button, in the tooltip style, that fades out after about a second. It also opens on tap and on keyboard activation, and a failed copy shows **Couldn't copy** the same way. No toast shows. An answer's block also has **Insert**, a ghost icon button beside Copy. It opens an inline menu with the open stat's name as a `Meta` header and two ghost rows, **Before the AI** and **After the AI**, that the arrow keys move between. The row the fence's slot tag names has the accent fill and focus when the popover opens. With no stat panel open, Insert is dimmed with `aria-disabled` and a tip that says what to open. The panel's replace confirm makes the window step aside as the window's own dialogs do. Code blocks outside the window have no controls.
- 🔗 **Source link.** A small bordered chip under an answer: the page in the muted color, a chevron, then the section in the foreground color. Chips wrap, under a `Meta` label **Sources**. A press opens the section in the reader.
- ⌨️ **Question field.** A two-row text area with an icon button beside it. The button is **Send**, and it is **Stop** in the outline variant while an answer comes in. While a game turn generates, **Send** is unavailable and a helper line under the field says why.
- 🔎 **Search result row.** The section name at label weight, the page as `Meta`, and a two-line excerpt in the helper role. The wide rail leaves out the excerpt.
- 📖 **Reader.** The page as `Meta`, the section name, the body, then an **On This Page** list. In the narrow layout a **Contents** row above it goes back to the list. In the wide layout a **Back to Conversation** row above it shows the conversation again.
- 📚 **Contents.** One collapsible row per page, with its sections as Compact Selection Lists rows.

### Minimal chrome

Under **Chat Style** **Minimal**, the window drops its frame and shows three separate pieces over the app: the mascot, the column and the reader. A style change while the window is open swaps the chrome in place, with no zoom. The column and the reader take presses. The mascot does not. A press in a gap between the pieces reaches the app.

- 💊 **Pill.** The chrome on top. A round, bordered `background` pill at the top right of the column, with a drag grip, the **⋮** menu, **Show Head Only** and **Close**. On a mobile-size screen the pill has no grip and no head button. The grip moves all three pieces. Every button is round, bare and `muted-foreground`, and fills with `accent` on hover.
- 🧍 **Mascot piece.** Left of the column, as tall as the column, at the base's aspect, with its feet on the column's bottom edge. It has no box, no border and no shadow. The head view is the same piece, cropped by the Mask, left of the pill. It is 96px tall on a desktop and 64px on a mobile-size screen.
- 💬 **Column.** The conversation as bubbles over the app, up to 400px wide, with no frame, no title bar and no tabs. Older bubbles fade out at the top. No scroll bar shows. The framed window's corner grip sits in a strip under the ask pill, clear of **Send**, and resizes the column.
- 🙋 **Question bubble.** On the `primary` fill with `primary-foreground` text, right-aligned, with a flat bottom right corner and a 40px left margin. The framed window's question bubble uses `muted`.
- 📝 **Answer bubble.** The answer sits in a bubble on `popover` with a border, left-aligned, with a flat bottom left corner and a 24px right margin. The framed window draws its answer with no bubble.
- ⌨️ **Ask pill.** The question field and **Send** in one rounded pill, in the `shadow-lg` role, with the inset focus ring around the whole pill.
- 📖 **Reader piece.** Right of the column, 8px away, as tall as the column. A `popover` card with a border and a **Close Reader** button in its own top bar. It closes alone. The column and the mascot stay.
- 🌫️ **Shadow.** The pill, the bubbles and the reader have `shadow-md`, which separates them from the app. The ask pill has `shadow-lg`. The mascot has none.
- 🧍 **Mascot beside the frame.** Under **Full** with the mascot on, the whole mascot stands left of the framed window, as tall as it, with its feet on the frame's bottom edge. The head view does not apply. The mobile sheet draws no mascot under **Full**.
- 📱 **On a mobile-size screen.** The sheet fills the screen over a dim, blurred backdrop. The bubbles sit on the backdrop, and the head view is left of the pill. A source name opens the guide section in the wiki, not in a reader piece.

### Bubble chrome

Under **Chat Style** **Bubble**, or **Auto** with the mascot on, the mascot speaks the newest answer. Bubble places the minimal chrome's pieces, tokens, radii, shadows and Backdrop around the mascot. The tail and the strip are its only additions. With the mascot off, or on the mobile sheet, it draws the minimal chrome.

- 💬 **Answer bubble.** The assistant bubble with no tail corner, and a tail of the same `popover` fill and border that points at the mascot's head. Its bottom edge sits at the bottom of the head. It fits the answer up to the screen margin, then scrolls in a `ScrollArea`. While it scrolls, the whole bubble fades out at the top, box and all, as the minimal column's bubbles do. It holds the answer and the open **Thinking** text.
- 🎚️ **Strip.** Under the bubble: round `background` chevron buttons at both ends, and between them the **Thinking** toggle, a **Sources** button that opens the source links in a popover, and **Take Me There**. **Sources** takes the **Thinking** toggle's leading chevron, which turns up toward the popover while it is open.
- 🙋 **Question and ask pill.** The question bubble, read-only, then the ask pill, level with the mascot's feet.
- 💊 **Pill.** Over the mascot's head, inside its bounds. The mascot's body moves the window too. The chat grip sets the chat's room, as the minimal grip sets its box. It sits on the room's corner that faces the most open space. The Backdrop fills the room, and the bubble fits its answer at the room's bottom. The tail draws under the bubble. The mascot's own grip sits on its top corner on the bubble side and sets its **Scale**.
- 🫥 **Pill fade.** The pill and the mascot's grip show when the window opens and hide after one second, with a 300ms opacity fade. The fade masks the whole bubble piece, box included. The chat grip sits outside the bubble, so it stays in view. They return while the pointer is over the mascot or a piece, while keyboard focus is inside a piece, and while the **⋮** menu is open. A hidden piece takes no presses. On a touch screen they stay up. With reduced motion, they show and hide with no transition.
- 🪞 **Sides.** The bubble stands on the mascot's side that faces the screen's middle. Past the middle, the group mirrors with no transition.
- 🧑 **Head view.** One column: the bubble with its tail down, the head and the pill, the strip, the question, the ask pill.

### Layering

The tab and the window render in the shielded layer, one host on `<body>` at z-65. That is above dialogs, popovers and selects (z-50), and under the chip typeahead (z-70) and tooltips (z-80).

- A dialog, an alert dialog and a drawer treat a press or focus in the layer as inside them. They do not close and do not take focus back.
- An overlay that the window opens must render inside the layer: use `portal={false}`. An overlay portaled to `<body>` lands under the window.
- Escape belongs to the dialog behind the window. It never closes the window.

### Motion

The window zooms from 75% and fades in over 200ms, and goes back over 150ms. The fixed point of the zoom is the center of the Help tab. Reduced motion shows and hides it at once. Put `transition-none` beside the duration classes: a `duration-*` class also sets the transition duration, and a drag would then ease each step.

The mobile sheet slides in from the edge that holds the Help tab, with the same durations.

### Production mapping

| Need | Component |
| --- | --- |
| The layer, and the guards the dialog wrappers use | [`shielded-layer.ts`](../src/components/ui/shielded-layer.ts) |
| Help tab look per edge, and the placed tab | `EdgeTabButton` and `EdgeTab` in [`EdgeTab.tsx`](../src/components/formaquestion/EdgeTab.tsx) |
| Tab place, drag and arrow-key moves | [`tabPlace.ts`](../src/lib/formaquestion/tabPlace.ts) |
| Window frame | [`FormaquestionFrame.tsx`](../src/components/formaquestion/FormaquestionFrame.tsx) |
| Window place, a size per chat style, and the two widths | [`windowBox.ts`](../src/lib/formaquestion/windowBox.ts) |
| Narrow and wide layouts | [`GuideBody.tsx`](../src/components/formaquestion/GuideBody.tsx) |
| Search and contents rail, shared by Wide View and the Guide full screen | [`GuideRail.tsx`](../src/components/formaquestion/GuideRail.tsx) |
| Guide full screen | [`FormaquestionGuide.tsx`](../src/components/formaquestion/FormaquestionGuide.tsx) |
| Search field, result rows, contents, reader | [`GuideParts.tsx`](../src/components/formaquestion/GuideParts.tsx) |
| Conversation, question bubble, answer, not-from-the-guide notice, source link, question field | [`AskParts.tsx`](../src/components/formaquestion/AskParts.tsx) |
| Code block toolbar | `CodeSnippet` in [`CodeSnippet.tsx`](../src/components/formaquestion/CodeSnippet.tsx) |
| Copy confirm tip | `FlashTip` in [`tooltip.tsx`](../src/components/ui/tooltip.tsx) |
| The one instance, F1, focus and motion | [`Formaquestion.tsx`](../src/components/formaquestion/Formaquestion.tsx) |
| Minimal chrome: pill, bubbles, ask pill | `MinimalChat` in [`MinimalChat.tsx`](../src/components/formaquestion/MinimalChat.tsx) |
| Mascot piece and head view | [`MascotPiece.tsx`](../src/components/formaquestion/MascotPiece.tsx) |
| Reader piece | [`ReaderPiece.tsx`](../src/components/formaquestion/ReaderPiece.tsx) |
| Piece boxes beside the column or the frame | `windowLayout` in [`windowBox.ts`](../src/lib/formaquestion/windowBox.ts) |
| Isolated reference | [`FormaquestionReference.tsx`](../src/components/design-system/FormaquestionReference.tsx) |

Open `#dev?modal=designSystem&tab=formaquestion` for the tab on each edge, a sample window, a sample mobile sheet and the three pieces of the minimal chrome in local state. The samples have no AI: a question you send there shows the docs search state. Open `#dev?modal=formaquestion` on any screen for the real one.

### Responsive behavior

Below the `md` breakpoint the window is a full-screen sheet in the narrow layout.

- The sheet and the tab fill the visible area (`.app-viewport`), so the on-screen keyboard shrinks the sheet and moves the tab up with the app.
- The sheet has no frame lines, no Wide View, no drag and no resize, and stores no place. Its title bar is 48px, and Close fills that height as a 48px touch target.
- The sheet pads for the system bars with the safe-area insets.
- Focus goes to the sheet, not to the search field, so no keyboard opens until the player selects a field.
- The tab hides while the sheet is open, and focus returns to it on close.
- The Android back action closes the sheet or the window before any dialog under it. Escape still never closes it.

### State reference

| State | Treatment |
| --- | --- |
| Closed | The tab only. `aria-expanded` is false. |
| Open | The tab has the accent fill. Focus goes to the question field, or to the sheet on mobile. |
| No question yet | A centered hint in the conversation. |
| Answer in progress | A helper line until the first words, then the text as it comes in. **Stop** takes the place of **Send**. |
| Stopped | The text so far, then a `Meta` line. |
| Not from the guide | Pattern 5 above the answer: a `warning`-tinted box with a warning `Info` icon and `text-helper` copy. **Nearest Sections** takes the place of **Sources**, with the same source links. It shows from the first words once the answer carries the marker. |
| Game turn in progress | **Send** is unavailable, with a helper line under the field. The player can still type, search and read. |
| No AI, or a failed request | One helper line that says why, then the search result rows for the question. With no matching section, the line says so and no rows show. A failed request also shows the standard error toast, and keeps the text that came before the failure. |
| Loading | A status line in place of the content while the docs load. |
| Load failed | A line that says so, and **Try Again**. |
| Too few letters | A hint in place of the results. |
| No match | A status line that quotes the search text. |
| Wide, no section | The conversation in the reader's place. |
| Focus | The shared inset ring on every control, the tab included. |

### Approved patterns

| # | Pattern | In production |
| --- | --- | --- |
| 1 | Fixed launcher above every layer | ✅ |
| 2 | Floating window with two widths | ✅ |
| 3 | Full-screen sheet for a non-modal surface, on mobile | ✅ |
| 4 | Source link: a "Page › Heading" chip under an answer | ✅ |
| 5 | Not-from-the-guide notice above an answer | ✅ |
| 6 | Question bubble: the player's question, right-aligned on `muted` | ✅ |
| 7 | Search result row | ✅ |
| 8 | Reader with an On This Page list and a Back row | ✅ |
| 9 | Send reason: a help line under the field when Send is unavailable | ✅ |
| 10 | Movable edge tab | ✅ |
| 11 | Minimal chrome: pill, floating pieces, bubbles on `primary` and `popover` | ✅ |

A pattern that is not built gets its composition and its reference here when its production component lands.

### Writing review

**Help**, **Formaquestion**, **Ask**, **Search**, **Guide**, **Wide View**, **Open Guide**, **Open Wiki**, **Close**, **Close Guide**, **Contents**, **Back to Conversation**, **On This Page**, **Introduction**, **Ask a Question**, **Send**, **Stop**, **Stopped**, **Sources**, **Nearest Sections**, **Clear**, **Try Again**, **Show Head Only**, **Show Full Mascot**, **Close Reader**, **Copy** and **Insert** are labels in Title Case. The hints and status lines are one sentence with no period. The not-from-the-guide notice is two sentences, so each has a period. The line above the docs search in a conversation is two sentences, so each has a period. With no matching section it is one sentence. The tab's tooltip is two sentences, so each has a period. Docs text in the reader is authored content and keeps its own voice. This review is local; it does not certify STE compliance.

## Pattern: Filter Row With Filters Popover

**Purpose:** Search and filter a paged list with only the controls a reader uses most on the row.

**Density:** Compact. One row holds search, the main filters, and a **Filters** button. Less-used filters wait in a popover.

### Composition

- 🔎 **Search first.** The search bar grows to fill the row. Its clear button returns the full list at once.
- 🎛️ **Main filters next.** Each viewer keeps its most-used filters on the row at fixed widths.
- 🧰 **Filters last.** An outline button with a filter-list icon, the **Filters** label, and a count badge. Actions such as a file button follow it.
- 🔢 **Badge.** It counts the hidden filters that differ from their defaults. No badge shows when all are at their defaults. A changed filter on the row never counts.
- 📋 **Popover.** It aligns to the button's end and renders inline, not portaled. The hidden filters sit in it as labeled selects. A divider follows, then a ghost **Reset Filters** button with a rotate icon at the left.
- ↩️ **Reset.** It returns every filter to its default, the ones on the row included, and goes back to page 1. It keeps the search text. It is disabled when every filter is at its default.
- ♿ **Accessible name.** The button is **More Filters**, or **More Filters, N changed** while the badge shows.

| Viewer | On the row | In Filters |
| --- | --- | --- |
| Staff queue | Search, Status, Sort | Category |
| User tab | Search, scope, then the file button after Filters | Status, Category, Sort |

### Production mapping

| Need | Component |
| --- | --- |
| Rows, Filters button, popover, Reset | `StaffFilterRow` and `UserFilterRow` in [`FeedbackFilterRow.tsx`](../src/components/menu/FeedbackFilterRow.tsx) |
| Filter state, badge count, Reset | `useFeedbackFilters` in [`useFeedbackFilters.ts`](../src/components/menu/useFeedbackFilters.ts) |
| Defaults per viewer and branch | `staffFilterDefaults` and `userFilterDefaults` in [`feedbackPresentation.ts`](../src/lib/feedbackPresentation.ts) |
| Search bar | [`FeedbackSearchInput.tsx`](../src/components/menu/FeedbackSearchInput.tsx), on the shared Search Field |
| Production hosts | [`FeedbackQueueTab.tsx`](../src/components/menu/FeedbackQueueTab.tsx) and [`MyFeedbackTab.tsx`](../src/components/menu/MyFeedbackTab.tsx) |
| Isolated reference | [`FeedbackFilterRowReference.tsx`](../src/components/design-system/FeedbackFilterRowReference.tsx) |

### Responsive behavior

At `sm` and wider, everything shares one row. Below `sm`:

- Search takes its own row.
- The staff Status and Sort share two equal columns.
- **Filters** shows its icon only, with the badge on its top-right corner.
- The file button shows its icon only. Its label stays for screen readers.

### State reference

| State | Treatment |
| --- | --- |
| Defaults | No badge. **Reset Filters** is disabled. |
| Row filter changed | No badge. **Reset Filters** is enabled. |
| Hidden filter changed | The badge shows the count. The name adds "N changed". |
| After Reset | Every filter is at its default, the list is on page 1, and the search text stays. |

Open `#dev?modal=designSystem&tab=filter-row` for the staff and user rows in local state.

### Writing review

The labels follow AP title case: **Filters**, **More Filters**, and **Reset Filters**. The count in the accessible name changes with the state, so it is status text, not a lecture. The select names keep their production wording.

## Pattern: Supporter Flair

Supporter Flair marks an account that supports the project on Patreon. It is a proposal until the user approves it. No surface uses it yet.

### Composition

- 🎨 **Three tier tokens.** `--supporter` is magenta. `--supporter-plus` is purple. `--supporter-top` is amber. All stay the same in every palette, so a palette never blurs a tier against its own primary color.
- 🏷️ **Badges.** A pill with an icon. Supporter has a heart on a light tint. Supporter+ has a heart with a plus, a stronger tint, and an outline. The top tier has a heart with hands, the same tint and outline, and a soft outer halo, so the tiers differ by shape and not only by hue.
- 🔤 **Names.** The name takes its tier color. Use no other change to the name.
- 🖼️ **Profile Image ring.** A ring in the tier color with a gap to the image, drawn inside the image's own footprint so the element keeps its size and no container clips it. The ring is 1 pixel at the two small sizes, 2 pixels at the middle sizes, and 3 pixels at the largest size.
- 🧭 **Beside staff.** The staff badges stay square text tags in blue, green, and the palette's primary. A pill with an icon never reads as a staff tag.

### When to use it

- Show the flair wherever other people see a name: listings, comments, feedback, and profiles.
- Show no flair on a staff account. The staff badge wins.
- Show no flair on a stored name snapshot, such as a contest podium.
- Do not use the tier colors for anything else. They mean support and nothing more.

### States

The name color and the ring are static. They have no hover, focus, or disabled state.

The heart on the badge beats: two pulses in 600 ms, on the icon only. It beats once when the badge first shows for an account in a page load, and again each time the pointer or focus enters the badge. At rest nothing moves. Reduced motion skips the first beat and keeps the hover beat. A name that opens a profile keeps the focus ring of `UserName`.

### Contrast

Each token meets 4.5:1 as text on the background, card, popover, muted, accent, and secondary surface of every palette, in both modes. It meets the same ratio under its strongest badge tint. [`supporterTokens.test.ts`](../src/lib/supporterTokens.test.ts) reads [`src/index.css`](../src/index.css) and checks every palette. The High Contrast accent and secondary fills are mid grays that no hue clears, so the check skips those two.

The Admin badge takes the palette's primary color. In Rose and Bubble Gum the primary is near the Supporter+ hue, so the two tags can look alike there. The outline and the icon keep them apart.

### Production mapping

| Part | Source |
| --- | --- |
| Tokens | [`src/index.css`](../src/index.css) and [`tailwind.config.js`](../tailwind.config.js) |
| Tier labels and styles, ring classes | [`supporterFlair.ts`](../src/lib/supporterFlair.ts) |
| Badge | `SupporterBadge` in [`SupporterBadge.tsx`](../src/components/SupporterBadge.tsx) |
| Staff badge for comparison | `RoleBadge` in [`RoleBadge.tsx`](../src/components/RoleBadge.tsx) |
| Profile Image | `UserAvatar` in [`UserAvatar.tsx`](../src/components/UserAvatar.tsx), which wraps the face in the `supporterRing` box when a tier is set |

Open `#dev?modal=designSystem&tab=supporter-flair` for the light and dark panels side by side.

### Writing review

Each badge shows its tier's Patreon name, or **Member** when no name is known. Copy says Profile Image, never avatar.

## Pattern: Patreon Mark

The Patreon Mark shows that an item comes with Patreon support. It is the **Patreon** button's heart, in that button's gradient. Approved for every Patreon item, in place of a lock icon.

### Composition

- ❤️ **One mark.** The heart icon on a small rounded square in the `orangeSoft` gradient, the same pair the **Patreon** button uses. The icon and the tone come from one module, so the mark and the button can't drift.
- 📏 **Two sizes.** `sm` (20 px) on cards and rows. `md` (24 px) beside a heading.
- 💬 **A tooltip.** It says what the item is and what the player can and can't do with it.
- 🔒 **No lock.** A lock reads as "you can't open this". The heart reads as "this comes with your support".

### When to use it

- Use it on any item that comes with Patreon support: a Supporter world, a Supporter Mascot, the Formamorph AI preset.
- Put it on the card's top-left badge slot in the grid layout, and at the start of the note line in the detailed layout.
- Don't use it for a person. Supporter Flair marks people.
- Don't use the gradient for anything else.

### States

The mark is static. It has no hover, focus, or disabled state of its own. It is not focusable, because it sits inside cards that are buttons. It carries an image role, a name, and the tooltip text as its description.

### Production mapping

| Part | Source |
| --- | --- |
| Mark, icon and tone | `PatreonMark`, `PatreonIcon` and `PATREON_TONE` in [`PatreonMark.tsx`](../src/components/PatreonMark.tsx) |
| Gradient | `gradientClasses` in [`GradientButton.tsx`](../src/components/GradientButton.tsx) |
| World card | `LibraryWorldCard` in [`LibraryWorldCard.tsx`](../src/components/LibraryWorldCard.tsx) |
| The button it comes from | `SupporterListingButton` in [`SupporterListingButton.tsx`](../src/components/community/SupporterListingButton.tsx) |

Open `#dev?modal=designSystem&tab=patreon-mark` for the light and dark panels side by side.

### Writing review

The name says what the item is, such as **Supporter world**. The tooltip follows the help-line test: two short sentences, second person, with a period.

## Pattern: Preset Header

**Purpose:** Pick a preset and act on it with the same controls on every preset surface.

**Density:** Compact. One row holds the label, the preset select and the actions. A reachability badge sits under the row, the Reset and Compare pair sits with its prompt, and Options Reset sits in the footer of a prompt's Options.

### Composition

- 🏷️ **Label and select.** The label reads **Preset**. The select lists the presets, then a separator, then **Add New Preset…** as its last row. It has no Import row. A surface that picks the preset elsewhere, such as the Formaquestion **Endpoint** tab, shows a heading in place of the label and select.
- 🔘 **Icons at `md` and up.** Each action is a ghost icon button with a tooltip. Destructive actions sit left of the select, with Delete outermost. Delete's icon is red, and hover shows the red delete chip. File actions sit right of it. A panel that opens full screen ends the file actions with **View full screen**, which reads **Exit full screen** while the panel is full screen.
- 📏 **One height.** The select, every icon button and the **Preset Actions** button are 40 px high. Icons are 16 px. The label is centered on the row.
- ⋯ **One menu below `md`.** A single **Preset Actions** button holds every action. File actions come first, then a separator, then the destructive ones in red.
- ✋ **Confirm first.** Reset and Delete open a confirm that names the preset. A surface whose Reset Undo or Cancel can revert, such as the Formaquestion **Mascot** tab, resets with no confirm. A surface can title its own confirm. Cancel returns focus to the icon, or to the **Preset Actions** button when the menu opened the confirm.
- 🟢 **Badge.** An endpoint preset select shows whether its server answers, under the select. The row carries one dot, one line and **Recheck**.
- 🔁 **Recheck on capability rows.** The **Native Reasoning** and **Tools** rows on the Output tab use the same **Recheck** link under their note or control, in every state. It reads **Checking…** while it runs. A **Checked for** line names the model when the server named it.
- ↩️ **Reset and Compare.** The pair sits right-aligned, Reset left of Compare. One prompt on screen puts it in the modal footer. Stacked prompts put a smaller pair at the right of each label row.
- 🎚️ **Options Reset.** A prompt's Options tab has one **Reset** at the right edge of the modal footer. It has the label, icon, size and confirm of the pair's Reset, and no Compare. It clears the option rows on screen for that prompt.

| Surface | Actions, in menu order |
| --- | --- |
| Settings → Prompts | Duplicate, Rename, Import, Export, Publish (when the account can publish), Reset, Delete |
| Formaquestion → Prompts | Duplicate, Rename, Import, Export, Reset, Delete |
| Formaquestion → Mascot | Duplicate, Rename, Import, Export, View full screen, Reset (no confirm), Delete |
| Text endpoint, in both modals | Duplicate, Rename, Reset, Delete |
| Image endpoint | Duplicate, Rename, Reset, Delete. Delete hides while one preset remains. |

An endpoint preset has no Import or Export, because the file would carry an API token. A built-in preset keeps only Duplicate, Import, Export and View full screen where the surface offers them. A surface that passes no handler for an action drops that action from both widths.

### Production mapping

| Need | Component |
| --- | --- |
| Row, icons, confirm and focus return | `PresetHeader` in [`PresetHeader.tsx`](../src/components/presetHeader/PresetHeader.tsx) |
| The ⋯ menu | `PresetHeaderMenu` in [`PresetHeaderMenu.tsx`](../src/components/presetHeader/PresetHeaderMenu.tsx) |
| The one action list | `presetHeaderActions` in [`presetHeaderActions.ts`](../src/lib/presetHeaderActions.ts) |
| Badge | `EndpointReachabilityBadge` and `EndpointReachabilityView` in [`EndpointReachabilityBadge.tsx`](../src/components/modals/EndpointReachabilityBadge.tsx) |
| Probes | [`useEndpointReachable.ts`](../src/lib/useEndpointReachable.ts), [`probe.ts`](../src/lib/imageGen/probe.ts) |
| Reset and Compare | `PromptResetCompare` in [`PromptResetCompare.tsx`](../src/components/prompt/PromptResetCompare.tsx), its words in [`promptResetCompareCopy.ts`](../src/components/prompt/promptResetCompareCopy.ts) |
| Options Reset | `PromptOptionsReset` in [`PromptOptionsReset.tsx`](../src/components/prompt/PromptOptionsReset.tsx), its enabled state from [`promptOptionRows.ts`](../src/lib/promptOptionRows.ts), or from the row boxes in Formaquestion Settings |
| The Reset button and confirm of both | `PromptResetButton` in [`PromptResetButton.tsx`](../src/components/prompt/PromptResetButton.tsx) |
| Compare dialog | `PromptCompareDialog` in [`PromptCompareDialog.tsx`](../src/components/prompt/PromptCompareDialog.tsx) |
| Production hosts of the header | [`SettingsModal.tsx`](../src/components/modals/SettingsModal.tsx), [`FormaquestionPromptsTab.tsx`](../src/components/formaquestion/FormaquestionPromptsTab.tsx), [`FormaquestionMascotTab.tsx`](../src/components/formaquestion/FormaquestionMascotTab.tsx), [`TextEndpointEditor.tsx`](../src/components/modals/TextEndpointEditor.tsx) |
| Production hosts of the badge | The three above, and [`GenerateImageButton.tsx`](../src/components/GenerateImageButton.tsx) for the in-game image preset |
| Production host of the pair | [`SettingsModal.tsx`](../src/components/modals/SettingsModal.tsx) |
| Isolated reference | [`PresetHeaderReference.tsx`](../src/components/design-system/PresetHeaderReference.tsx) |

Build a new preset header from `presetHeaderActions` and `PresetHeader`. Do not draw a row of buttons by hand.

### Responsive behavior

- The header switches at `md`. `PresetHeader` takes `layout="wide"` or `layout="narrow"` to pin one form. Only the reference uses it, so both forms show at one viewport size.
- The select takes the free width and shrinks first. The label, the icons and the ⋯ button keep their size.
- The Reset and Compare pair on a label row wraps under the label when the row is too narrow, and stays right-aligned. It never covers the label.
- A badge line stays on one row. A long line truncates, and **Recheck** keeps its size.

### State reference

| State | Treatment |
| --- | --- |
| Editable | The full action set of the surface. |
| Built-in | Duplicate, Import, Export and View full screen only. No Rename, Reset or Delete. |
| Narrow | One **Preset Actions** button. The menu lists every action of the wide row. |
| One image preset | Delete hides until a second preset exists. |
| Heading form | A heading takes the place of the label and select. The same icons or menu follow it. |
| Checking | A pulsing gray dot, **Checking…**, and a disabled **Recheck**. |
| Reachable | A green dot and **Reachable**. |
| Missing model | A yellow dot and **Reachable, but no "name"**, or **Reachable, but no model** when the preset has no model name. |
| Unreachable | A red dot and **Didn't answer**. |
| Not checked | A gray dot and **Not checked**. |
| No badge | The Built-In Engine, NovelAI, the OpenAI image provider in the web build, and an image preset with image generation off. The row shows nothing. |
| Pair, edited | Reset and Compare are enabled. |
| Pair, at default | Reset and Compare are disabled. |
| Pair, built-in preset | The pair is hidden. |
| Options Reset, a row changed | Enabled. |
| Options Reset, every row at default | Disabled. |
| Options Reset, built-in preset | Hidden. |

The probe asks for a model list or node info and never sends a prompt, so no check costs credits. Open `#dev?modal=designSystem&tab=preset-header` for the header in both widths, every badge state, the pair in the modal footer and on label rows, and Options Reset in the modal footer. The sample actions change only local text.

### Writing review

The labels are **Preset**, **Duplicate**, **Rename**, **Import**, **Export**, **Publish**, **Reset**, **Delete**, **Preset Actions**, **Add New Preset…**, **Recheck** and **Compare**, all in Title Case. **View full screen** and **Exit full screen** keep the sentence case of the editor's own full-screen toggles. An icon's tooltip is its label, unless the surface passes a longer tip: the **Mascot** tab's tips say what each action does, such as "Make an editable copy of this mascot". The Reset and Compare tooltips are one sentence with no period. The badge lines are status text: one word or phrase, and the missing model name changes with the preset. Each confirm names what it changes, the preset or the prompt, and says "This can't be undone." The reference sample text and status lines were checked against the Writing Guide by copy role. This review does not certify the production confirm text as ASD-STE100 compliant.

## Pattern: Landing Pulse

**Purpose:** Point the eye at one row after a **Take Me There** landing, or after a link that jumps to a setting, such as the Mascot tab's off-state link to **General**. The ring runs once and stops.

> ✅ **Approved.** The user approved this pattern in the reference (2026-10-04). Production: Take Me There landings in the Settings dialog, on the game screen (the action box, the page buttons and the **Export Story** format buttons) and in the World Editor, the jump from a prompt's anatomy to a Messages field, and the Mascot tab's off-state link to the Mascot row of Formaquestion Settings → General.

**Density:** None of its own. The ring draws in a layer above the page and changes no layout.

### Composition

- 🎯 **One row.** The ring goes on the whole row: the label, the control and its hint. It never goes on a section or a tab.
- ⭕ **Ring.** A 2px border in the row's `ring` color, 4px outside the row. It draws in a fixed layer above the row's own layer, never on the row, so it moves nothing and no scroll area cuts it. It grows by `transform` and fades by `opacity`, so it runs on the compositor, sub-pixel, and a busy main thread never stalls it.
- 🧭 **Placement.** The layer reads the row's place each frame, so the ring follows a row that scrolls or moves. A row in a dialog gets a ring above that dialog. The layer is cut to each of the row's scroll areas widened by 10px, so a ring whose row scrolls away leaves with it.
- ⏱️ **Pulse.** 1500ms in all. The ring holds for the first 40%, then grows to 10px out and fades to clear. It runs once, and the layer goes when the animation ends.
- ♿ **Reduced motion.** The same ring, still, for the same 1500ms. Then it goes away at once.
- 🛑 **Canceled.** When the row hides or leaves the page, or the landing is canceled mid-pulse, the ring goes at once.
- 🖱️ **Inert.** The layer takes no pointer events and no focus, and screen readers skip it.
- ⌨️ **Focus.** The landing focuses the row's control, not the label's ⓘ button. A row of buttons focuses its first enabled button, or its first live link button, such as a pager's. Where a control draws a select and a segmented group and hides one per width, focus goes to the one on screen. The control's own inset focus ring then sits inside the landing ring.
- 🔁 **Repeat.** A second landing on the same row restarts the pulse from the start.
- 📏 **Room.** A target row keeps a 12px scroll margin, so a scroll to an edge leaves the ring's reach on screen.

### Production mapping

| Need | Component |
| --- | --- |
| Draw the ring, follow the row, restart it, remove it on animation end | `pulseLanding` in [`landingPulse.ts`](../src/lib/landingPulse.ts) |
| The control to focus | `landingControl` in [`landingPulse.ts`](../src/lib/landingPulse.ts) |
| The layer, the ring, the pulse and the still ring | `.landing-layer`, `.landing-pulse` and `.landing-ring` in [`index.css`](../src/index.css) |
| Wait for the row, scroll, focus and pulse once per request | `useLanding` in [`useLanding.ts`](../src/lib/surface/useLanding.ts) |
| Mark a row as a target | The `target` prop of `Row`, `CheckRow` and the other shared rows, from `targetAttribute` in [`surfaceTargets.ts`](../src/lib/surface/surfaceTargets.ts) |
| Find a target's row | `findTargetRow` in [`surfaceTargets.ts`](../src/lib/surface/surfaceTargets.ts) |
| Isolated reference | [`LandingPulseReference.tsx`](../src/components/design-system/LandingPulseReference.tsx) |

`pulseLanding` reads the system's reduced-motion setting, and a caller can pass `reducedMotion` to choose. It returns a cancel for unmount.

Open `#dev?modal=designSystem&tab=landing-pulse` for a sample Settings tab in both themes. Pick a **Target Row**, check **Reduced Motion** for the still ring, then press **Play Landing** in either theme.

### Responsive behavior

- At `sm` and wider, the ring wraps the label column and the control column as one row.
- Below `sm`, the row stacks, and the ring wraps the label, the control and the hint.
- The ring and its pulse are the same at every width.

### State reference

| State | Treatment |
| --- | --- |
| Idle | No ring and no landing layer. |
| Pulse | A ring with the `landing-pulse` class: it holds, then grows and fades. |
| Reduced motion | A ring with the `landing-ring` class: it holds without movement, then goes away. |
| Ended | The layer is gone. A later landing draws a new one. |
| Canceled | The row hid or left the page, or the landing was canceled. The layer is gone. |
| Repeat | A new ring replaces the running one and starts from the start. |
| Focus | The control's inset focus ring shows inside the landing ring. |

### Writing review

The pattern adds no player-facing text. The reference labels **Play Landing**, **Target Row** and **Reduced Motion** are Title Case. The row labels and hints come from the production Settings copy. The card description is one sentence with a period, as the other references have. This review is local; it does not certify STE compliance.

## Pattern: Panel Crash Card

**Purpose:** Tell the author that one editor panel stopped working, in that panel's place, while the rest of the editor stays live.

> ✅ **Approved.** The user approved this pattern from a mock (2026-10-06). Production: the World Editor's tab bodies, detail panel, Locations Canvas and Test Bench.

**Density:** Comfortable. The card is centered in the space of the panel it replaces and takes no more than 24rem.

### Composition

- ⚠️ **Icon.** A warning triangle in the `warning` color, above the title.
- 🔤 **Title.** "This Panel Stopped Working" in `title` size and semibold.
- 📝 **Line.** "Your unsaved edits are kept. Try again, or view the details to report the problem." in the muted text color.
- 🔘 **Buttons.** **View Details** is outline and **Try Again** is the primary button, side by side. They wrap on a narrow panel.
- 🧱 **Surface.** A bordered `card` with a 1.5rem pad, inside a 0.75rem pad that keeps it off the panel edge. The panel's own frame stays.
- ♿ **Announced.** The card has `role="alert"`, so a screen reader reads it when it replaces the panel.

### Behavior

- 🔁 **Try Again** remounts the panel. A panel that throws again shows the card again.
- 🔎 **View Details** opens the Error Details dialog on the panel's error, with its component stack. The dialog has Copy and Report Bug.
- 🧭 **A different item clears the card.** The detail panel's card goes away when the author selects another item or tab.
- 💾 **Edits stay.** Edits live in the data provider, not in the panel, so Try Again loses none of them.
- 🚫 **Not for the whole app.** A crash above the editor shows the full-screen recovery screen, which has the same composition and the title "Formamorph Stopped Working".

### Production mapping

| Need | Component |
| --- | --- |
| The card | `PanelCrashCard` in [`PanelCrashCard.tsx`](../src/components/PanelCrashCard.tsx) |
| Catch a crash, show the card, remount, reset on a new key | `PanelErrorBoundary` in [`PanelErrorBoundary.tsx`](../src/components/PanelErrorBoundary.tsx) |
| The dialog View Details opens | `ErrorDetailsHost` in [`ErrorDetailsDialog.tsx`](../src/components/ErrorDetailsDialog.tsx) |
| Isolated reference | [`PanelCrashCardReference.tsx`](../src/components/design-system/PanelCrashCardReference.tsx) |

Open `#dev?modal=designSystem&tab=panel-crash-card` for the card in both themes, beside a list at desktop width and alone at phone width.

## Pattern: Chip Options

**Purpose:** Show every setting of one placed chip in a centered dialog, and for a prompt chip, show the text it sends beside the settings.

> 📝 **Proposal.** The layout was settled with the user in the Chip Options spec (rulings Q1, Q18, Q19 and Q20). The user has not yet approved it in the showcase. Production already uses it, so approval is the next step.

**Density:** Compact. One short row per setting, 5.5rem for the name and the rest for the control.

### Composition

- 🪟 **Dialog.** A centered `Dialog` with the app's content shell. It stays centered on every screen size and scrolls inside, at most 85dvh tall. It nests in the dialog it opens from, such as Settings or the entity editor.
- 🏷️ **Header.** The title is **Chip Options**. The description line holds the chip's color swatch and its label.
- ↔️ **Two panes for a prompt chip.** The rows sit on the left at about 1.15 parts, and **What the AI Reads** sits on the right at 1 part. The dialog is `max-w-3xl`.
- 📄 **One column for the rest.** Placeholder chips and Tool argument chips show the rows alone, in `max-w-md`.
- 📏 **Rows.** The name sits in a fixed column, and the control fills the rest. A pick-one setting is a segmented control up to three options, and a dropdown from four. A pick-many setting is a group of inline checkboxes with labels, never pills.
- 🌫️ **Moot rows.** A row that has no effect under the current picks is disabled, and its tooltip says why.
- 💬 **Help.** An option's help is the tooltip of its segment or dropdown item. A checkbox's help is the tooltip of its label. A read-only control's help says why it is shut.
- ➖ **Placement.** **Label**, **Header**, **Prepend** and **Append** sit below a rule.
- 🔘 **Footer.** **Re-Pick…** and **Edit Value** sit right-aligned under a rule, only where the chip has them. **Re-Pick…** swaps the body for the picker, with a **Back** control.
- 📖 **What the AI Reads.** A title over a bordered box on a muted fill. The box holds the chip's value as the prompt sends it. **Header**, **Prepend** and **Append** show one shade dimmer.
- 💡 **Hover and focus.** A control lights the text it produces with a `primary` tint, and every line without it dims. A piece such as **Range** lights only its own part of the stat line. A control that produces no text, such as **Scope** or **Format**, lights nothing.
- 📊 **Real data first.** The pane reads the live scene in a game, the authored world in the World Editor and the sample scene in Settings. It never carries its own data.

### Production mapping

| Need | Component |
| --- | --- |
| The dialog, its rows, the footer and the pane | `ChipOptionsDialog` in [`ChipOptionsDialog.tsx`](../src/components/prompt/ChipOptionsDialog.tsx) |
| The rows of one chip | The axes in [`promptVariables.ts`](../src/lib/promptVariables.ts) |
| The affix fields | `AffixInput` in [`ChipOptionsDialog.tsx`](../src/components/prompt/ChipOptionsDialog.tsx) |
| The text the pane shows, with its origins | `resolveTokenRuns` in [`promptTemplate.ts`](../src/lib/promptTemplate.ts) |
| The glyph on a chip that uses **Only With** | [`TokenChip.tsx`](../src/components/prompt/TokenChip.tsx) |
| Isolated reference | [`ChipOptionsReference.tsx`](../src/components/design-system/ChipOptionsReference.tsx) |

Build a new chip setting as an axis in the registry. Do not draw a control in the dialog by hand.

### Responsive behavior

- Below `sm` the panes stack, with the rows above **What the AI Reads**.
- The dialog never grows past 85dvh. The body scrolls inside, and the footer stays in view.
- A row's control shrinks first. The name keeps its column.

### State reference

| State | Treatment |
| --- | --- |
| Editable | Every control live. |
| Read-only | Every control disabled. The rows and the pane still show. |
| Moot | The row is disabled. Its tooltip names the pick that made it moot. |
| Lit | The text the hovered or focused control produces has a `primary` tint. Other lines are at 40% opacity. |
| Nothing to light | A control with no text, such as **Scope**, leaves the pane as it is. |
| No chip rows | The dialog reads "No options for this variable." |
| Re-Pick | The picker replaces the body. **Back** returns to the rows. |

### Writing review

The title is **Chip Options**. The pane title is **What the AI Reads**. The rows are **Only With**, **Include** and **Stat Detail**, in Title Case, as are **Scope**, **Content**, **Format**, **Label**, **Header**, **Prepend** and **Append**. Help lines follow the Writing Guide: verb first, with no on and off preamble. This review is local; it does not certify STE compliance.

Open `#dev?modal=designSystem&tab=chip-options` for the dialog on an **Entities** chip, a **Stats** chip and a placeholder chip, with an **Editable** switch. Open `#dev?modal=chipOptions` for the dialog inside Settings, on a canned **Entities** chip.

## Pattern: Code Hover Card

**Purpose:** Explain the name under the pointer or caret in a code editor, and list every place the world's code uses a stat.

> ✅ **Approved.** The user approved the look as a Design System pattern in the Code Hover Cards spec (ruling Q19; Q4 and Q24 settled the completion pane and the pinned list). Production: scripts, Tool scripts and the script template dialog.

**Density:** Compact. The card is 22.5rem wide, or the screen width less 2rem. Every section pads 0.625rem across and 0.375rem down, and one rule divides the sections.

### Composition

- 🔤 **Signature.** The kind in muted text in parentheses, then the path in the code font, then the type: `(stat) owner.stats.Health: Stat`. A global or Blueprint item names its scope with its kind: `(global stat) stats.Fatigue: Stat`, `(global trait)`, `(Blueprint stat)`, `(world placeholder)`. A World Option, a Currency, an Effect, a Body or a Slot has no scope: `(World Option)`, `(Currency)`, `(Effect)`, `(Body)`, `(Slot)`. A method reads `roll(max): number`. A declared name has no type.
- 🏷️ **Access badge.** A pill at the right of the signature, for a name a write can reach or not. **Read-Only** is muted. **Writable** and **Writable After This Run** use the code `string` color.
- 💬 **Names in text.** A name that code writes as text, such as `items.Torch.give("Cellar")`, gets the same card as the map key. A comparison fits every entry with the name: one **Owners** row lists several owners, and two entries in one list leave only the signature and the **Same Name** row. Text that fits an entity and a location reads `(entity or location)`. A name the world doesn't have gets no card.
- 📝 **Description.** Muted text, three lines at most. The **Open** link reaches the full text. A `self` card for a script's own record keeps the general line. The record's description follows as a second block, also three lines at most.
- 🧾 **World Details.** A two-column list: the label in muted text, the value in the card's text color. A row at its default value is left out. A value can run over several lines, such as one requirement per line. One **Owners** row lists who owns the item, **You** first; a global item or a world placeholder has none. A nested placeholder adds a **Parent Placeholder** row. A World Option shows its **Type** and **Default**, and a number adds **Range** and **Step**. A Currency shows its **Type** and the **Stat** or **Items** that back it. An Effect always shows **Duration**, and **Comes From** lists what gives it. A Body shows its **Slots**, with each capacity above 1, and **Default** on the first Body. A Slot always shows **Bodies** and **Items That Fit**. An empty row of these two reads "None". An item shows its **Value**, **Slots**, **Uses**, **State**, **Requires**, **Changes** and **Comes From**. A Skill always shows **Target**, then **Cost**, **Cooldown**, **Requires**, **Results** and **Comes From**. An item's **Changes** and a Skill's **Results** take one line for each row. A list stops at 12, then reads "and N more". The `self` card's **Stat** row names a global or Blueprint stat's scope: "Health (global stat)". Where two entries share a name, a **Same Name** row comes last and counts them: "2 stats".
- 🎲 **Allowed Values.** The heading in muted text, then one line per value in the code font, with `×weight` after it. A weight-0 value shows at half strength. A list stops at 12 values, then reads "and N more" in the muted text.
- 🪪 **Default.** A template slot's start value, on one line with its label.
- 🔗 **Links.** One row of text links at the bottom, in the `info` color: **Open**, **Find All Uses**, **Go to Line N** and **Read in the Guide**. A host that cannot act on a link leaves it out. The completion pane shows only **Read in the Guide**.
- 📦 **Box.** A 1px `border` line, a 0.375rem radius, the `popover` fill and a soft shadow. A hover and a pinned list use this box. The completion pane has the same border, radius and fill, without the shadow.
- 📌 **Find All Uses.** A click on the link pins the card. A second box hangs 0.25rem below it, with a heading such as "3 Uses". A row reads "Stat · Before · Line 3", or "Entity › Stat · After · Line 7". A Blueprint box that no entity runs carries a muted **No Owners** tag. The list scrolls past 14rem. An empty list reads "No uses in scripts".

### Behavior

- 🖱️ **Hover.** A hover opens the card after the standard delay and keeps it open while the pointer is on it.
- ⌨️ **Keyboard.** Ctrl+K Ctrl+I (Cmd on macOS) opens the card for the name at the caret. A screen reader hears the card through a live region.
- 👆 **Touch.** A tap that places the caret on a name opens the card after a short pause. Typing closes it.
- 📃 **Completion list.** The info pane beside the selected option draws the same card, always open.
- ⎋ **Escape.** Escape closes the card and stops there. With no card open, it passes through, so full screen still closes on it.
- 🚫 **Hidden links.** The template dialog, the editor of a user Tool and the library editor hide **Open** and **Find All Uses**.
- 👁️ **Live editors only.** A read-only code preview, such as a Guide code fence, shows no card.

### Production mapping

| Need | Component |
| --- | --- |
| The card's DOM, and the uses list | `renderCodeCard` and `renderCodeUses` in [`codeCardView.ts`](../src/components/prompt/codeCardView.ts) |
| What the card says for a position | `codeCard` in [`codeCards.ts`](../src/lib/codeCards.ts) |
| The world's side: stat, trait, placeholder, entity, dictionary, World Option, Currency, Effect, Body and Slot rows | `statBoxLookup` in [`codeWorldLookup.ts`](../src/lib/codeWorldLookup.ts) |
| The uses of a stat | `statUses` in [`codeStatUses.ts`](../src/lib/codeStatUses.ts) |
| The box, the hover tooltip and the completion pane | [`codeSession.ts`](../src/components/prompt/codeSession.ts) |
| The keyboard and touch triggers, and the pinned card | [`codeCaretCard.ts`](../src/components/prompt/codeCaretCard.ts) |
| Isolated reference | [`CodeCardReference.tsx`](../src/components/design-system/CodeCardReference.tsx) |

Build a new card row in the card model. Do not draw a row in the DOM by hand.

### Responsive behavior

- The card never grows past the screen width less 2rem. A long path or value wraps.
- The reference stacks its samples in one column per theme, and the two themes sit side by side from `lg`.

### State reference

| State | Treatment |
| --- | --- |
| World name | Signature, badge, description, World Details and links. |
| Name written as text | The card of the entry that play reads, or the signature and **Same Name** or **Owners** where the text fits several. |
| Sandbox global or member | Signature, badge, description, and **Read in the Guide** for a global. |
| Read-Only name | The muted **Read-Only** badge. |
| Weight-0 value | The value line at half strength. |
| Name only play can decide | Signature and the **Same Name** row. No badge, description, other rows or links. |
| Declared name | The kind and name, "Declared on line N" and **Go to Line N**. |
| Template slot | The slot's type, and its **Default**. |
| No world data | The first three sections only, with no World Details. |
| Pinned | The card with the uses list below it. A press outside or Escape closes both. |
| No uses | "No uses in scripts". |
| Blueprint with no owners | A muted **No Owners** tag on the row. |

### Writing review

Every label is AP title case, and both parts of a hyphenated label are capitalized: **Starts At**, **Shown To**, **Find All Uses**, **Read-Only**, **Writable After This Run**. Descriptions use the Writing Guide voice. A single sentence has no period. This review is local; it does not certify STE compliance.

Open `#dev?modal=designSystem&tab=code-card` for a global, a stat, a trait, a placeholder, a Read-Only name, a declared name and a name in text, then a pinned card with its list and an empty list, in both themes. The controls only report what they do.

## Pattern: Variable Menu Rows

**Purpose:** Show what each row of a code editor's **Variable** menu inserts, its type and whether code can write it, without opening the tooltip.

> ✅ **Approved.** The user approved the row from static frames in the Script Surface spec (ruling R9, ticket 15): the mark in a leading slot, the lock icon and the 18rem menu. Production: every code box with a **Variable** menu.

**Density:** Compact. The menu is 18rem wide. Rows use the menu's row size and padding, and each field row stays one line.

### Composition

- 🔒 **Read-only mark.** A muted lock icon, 0.75rem, in a leading slot as wide as the Back row's arrow. A writable row, a row that is writable after this run, and a method leave the slot empty.
- 📏 **One slot per level.** A level with a read-only row gives every row the slot, drill rows and the empty marker too, so labels line up. A level with no read-only row has no slot.
- 🔤 **Type.** The row's type sits on the right in the code font, at the tooltip's text size, in the muted color. A method shows its function type, such as `(line) => void`, and no other mark.
- ✂️ **Long type.** A type that doesn't fit ends in an ellipsis. Its tooltip then starts with the whole type on its own line.
- 💬 **Tooltip.** The help line, then the access sentence.
- 📇 **Name levels.** The entity, stat and other name lists show no type and no mark.
- 🔊 **Name.** A field row's accessible name is its label alone. The mark carries the image name **Read-Only**.

### Production mapping

| Need | Component |
| --- | --- |
| Rows, slot and type | `FieldRow` and `Gutter` in [`VariableMenu.tsx`](../src/components/prompt/VariableMenu.tsx) |
| Each row's type and access | `VariableField` in [`statCodeVariableTree.ts`](../src/lib/statCodeVariableTree.ts) |
| Menu row | `MENU_ROW` in [`menuRow.ts`](../src/components/menuRow.ts) |
| Isolated reference | [`VariableMenuReference.tsx`](../src/components/design-system/VariableMenuReference.tsx) |

Open `#dev?modal=designSystem&tab=variable-menu`. The reference builds a world script's real tree with no world, so each name list is one type-over row. A pick only reports what it would insert.

### Responsive behavior

The menu is 18rem wide at every screen size, and it drills in place, so a phone shows the same rows. A long label and a long type each end in an ellipsis, so a row never wraps.

### State reference

| State | Treatment |
| --- | --- |
| Read-only field | The lock, the label and the type. |
| Writable, or writable after this run | An empty slot, the label and the type. |
| Method | The label and its function type. |
| Drill row in a level with a mark | An empty slot, the label and a chevron. |
| Long type | The type cut with an ellipsis; the tooltip leads with the whole type. |

### Writing review

The rows reuse the surface's names and types, and the tooltip reuses its help lines. The mark's name, **Read-Only**, matches the hover card's badge. This review is local; it does not certify STE compliance.

## Pattern: You Pill

**Purpose:** Mark the played persona, so the player finds their own entity at a glance.

> ✅ **Approved.** The user approved the pill in the Persona Labels spec (rulings Q1, Q2 and Q3). Production: the **Entities** tab, the persona row, the played owner's stat heading, the stats panel picker, the **Traits** tab, Enter World and requirement lines in play.

**Density:** None of its own. The pill sits inside the host row's line box and adds no height.

### Composition

- 💊 **Pill.** A rounded primary fill that reads **You**. It is 14px tall, with 9px semibold text and 4px side padding.
- 📏 **Line box.** The pill sits in a box one line tall, so it centers on the name's line in flex and inline hosts alike.
- 🔤 **After the name.** The pill follows the name with a 6px gap. It never replaces the name. The host renders the name.
- 🔁 **On a fill.** A selected row on the primary fill passes `onFill`, which inverts the pill's colors.

### Where it goes

| Surface | Mark |
| --- | --- |
| In game, after the played persona's name | The You pill |
| Editor surfaces | The word **Persona**, never the pill |

### Production mapping

| Need | Component |
| --- | --- |
| The pill | `YouMark` in [`YouMark.tsx`](../src/components/game/YouMark.tsx) |
| The **Entities** tab row | `EntityListRow` in [`EntityListRow.tsx`](../src/components/game/EntityListRow.tsx), with `you` |
| The persona row | `PersonaRow` in [`PersonaRow.tsx`](../src/components/game/PersonaRow.tsx) |
| The played owner's stat heading and the picker item | `RightPanel` in [`GamePanels.tsx`](../src/components/game/GamePanels.tsx); the picker reads `you` on a `StatPanelOption` |
| The **Traits** tab's played owner headings | `TraitsTab` in [`TraitsTab.tsx`](../src/components/game/TraitsTab.tsx) |
| Enter World's category list and entity heading | `EnterWorldWorkspace` in [`EnterWorldWorkspace.tsx`](../src/views/EnterWorldWorkspace.tsx), with `onFill` on the selected category |
| A requirement line in play | `GateLineText` in [`GateLineText.tsx`](../src/components/game/GateLineText.tsx), from `gateLineParts` |
| Isolated reference | [`YouMarkReference.tsx`](../src/components/design-system/YouMarkReference.tsx) |

Use `YouMark` for every new surface. Do not draw another mark.

### Responsive behavior

The pill is the same size on desktop and mobile. The reference shows its three panels side by side from `lg`.

### State reference

| State | Treatment |
| --- | --- |
| Plain row | Primary fill, primary-foreground text. |
| Selected row | `onFill`: primary-foreground fill, primary text. |
| No persona | No pill and no empty badge. |
| Long name on the **Entities** row | The name truncates. The pill stays whole. |

### Writing review

The pill reads **You**. A screen reader hears it after the name.

Open `#dev?modal=designSystem&tab=you-mark` for a plain row and a selected row in light, dark and the Purple palette.

## Pattern: Segmented multi-select

✅ Approved by the user on 2026-10-24 (media-tab Q66).

A segmented control whose options turn on and off one by one, for a short pick-many set inside a dense control such as a Condition chip. A settings row with a pick-many choice still uses checkboxes.

- 🧩 **Component.** `ToggleGroup` with `type="multiple"` in [`toggle-group.tsx`](../src/components/ui/toggle-group.tsx), at the chip's `h-6 px-2 text-helper` size. The production use is [`TimeConditionControls.tsx`](../src/components/editor/TimeConditionControls.tsx).
- 🔢 **Order.** Options keep one fixed order, such as clock order, whatever was picked first.
- 🔴 **Starts empty.** A new chip has no option on and reads as unresolved, in red, until one is. Every option, the last included, can be turned off.
- 📱 **Width.** The group wraps inside its chip on a narrow screen, and the chip's remove button stays beside it. It does not switch to a select.
- 🔊 **Name.** The group carries an `aria-label`; each option is a pressed or unpressed button.

Open `#dev?modal=designSystem&tab=segmented-multi-select` for the time chip's controls with local state.

## Pattern: Grouped pick list in a chip

✅ Approved by the user on 2026-11-22 (drawn-opening ticket 06 prototype).

A chip that names what it picked and opens a list of owners' items to check, for a pick-many set too long or too grouped for the [segmented multi-select](#pattern-segmented-multi-select).

- 🏷️ **Trigger.** The chip reads its picks in words, such as *Opening ambush or chase*, with a small chevron. Selecting it opens the list in a popover.
- ✅ **Select All first.** **Select All** tops every list and page. It adds every item it covers, and once they are all on it shows checked and takes them off again.
- 📂 **Flat, then drill-down.** With one owner, or with up to 8 items in all, the list is flat under owner headings. Past that it opens on the owners, each with its picked count (*2 of 6*). Selecting an owner opens its items, with a back row at the top.
- 🔴 **Starts empty.** A new chip has nothing checked. Any item, the last included, can be unchecked. An empty chip reads as unresolved, in red, until an item is checked again. The chip's ✕ removes the whole Condition, so the list has no Clear and no Close.
- 🧩 **Component.** [`OpeningConditionControls.tsx`](../src/components/editor/OpeningConditionControls.tsx): `Popover` with `Command`, check rows in the `MultiSelect` style.

Open `#dev?modal=worldEditor&tab=traits` on a world with Openings and add an **Opening** condition.

## Pattern: Collapsing Segmented Control

✅ Approved by the user on 2026-10-30 (collapsing tabs prototype, variant C).

A pick-one segmented control for a short set of options with icons, such as the main menu's library tabs. It shows as many labels as its cell holds, in three steps:

| Step | Shows | When |
|---|---|---|
| Full | Every icon and label | Every label fits |
| Selected | Icons, plus the selected option's label | The widest label alone fits, beside the other icons |
| Icons | Icons only | Anything narrower |

The Selected step is sized for the widest label, so a new pick never changes the step.

- 🧩 **Component.** `CollapsingToggleGroup` in [`collapsing-toggle-group.tsx`](../src/components/ui/collapsing-toggle-group.tsx), built on `ToggleGroup` at its `h-10` size. The production use is the main menu's top bar in [`MainMenu.tsx`](../src/views/MainMenu.tsx).
- 📏 **Room, not viewport.** It fills its parent and folds by that width. It never takes less than its icons-only width, so it can't overlap the controls beside it.
- ↔️ **Filled.** With `fill`, the segments share the parent's full width, as the tab strip's do. Use it when the control heads a list, such as the World Editor's **Scripts** tab views. A pick never moves or resizes a segment.
- 💊 **One pill.** A single pill slides and resizes to the selected option. Labels open and close on the same 200 ms `cubic-bezier(0.2, 0, 0, 1)` as the Nav Rail. With reduced motion, both change at once.
- 🎞️ **One motion.** Every strip takes its pill, label and width motion from [`segmentMotion.ts`](../src/components/ui/segmentMotion.ts). That curve is Material 3's Standard; Carbon, Fluent 2, Material 3 Emphasized Decelerate and spring curves were tried against it and lost.
- 💬 **Tips.** An option that shows only its icon shows its name in a `Tip` on hover or focus. An option whose label shows has no tip.
- 🎨 **Icons.** Options use the app's shared icons for each type, such as `KIND_TAB_ICONS` for library types.
- 📱 **Mobile.** Below `md`, the main menu uses its bottom tab bar instead.
- 🔊 **Name.** The group carries an `aria-label`. Each option keeps its label text, so a screen reader reads it when the label is folded.

Open `#dev?modal=designSystem&tab=collapsing-segmented` for the library tabs in a wide and a narrow cell, and in a filled cell, with local state.

### In the main menu top bar

✅ Approved by the user on 2026-10-30.

The top bar folds its parts together, in a fixed order, by whether its three cells fit side by side. No part folds by its own leftover room. The room for the window buttons (see Header Line) counts against the bar's width.

| Order | Part | Steps |
|---|---|---|
| 1 | Library tabs | Every label → selected label → icons |
| 2 | Action buttons | A row, with direct **Load Game** and **Settings** at the right → one **More Actions** menu at the right that holds all of them |
| 3 | Event badges | One chip per event → one chip with a count, which opens the chips in a list |

- 🎯 **Center drifts first.** The action buttons sit at the bar's center while there is room. They slide toward the side with free space before anything folds.
- 📏 **Widest labels.** The action buttons are measured at the library tab with the longest button labels, so a new pick never changes a step.
- 🧩 **Component.** `useHeaderFold` in [`useHeaderFold.ts`](../src/lib/useHeaderFold.ts) measures hidden copies of every step. `headerFold` in [`headerFold.ts`](../src/lib/headerFold.ts) holds the order. `EventBannerCount` in [`EventBanner.tsx`](../src/components/events/EventBanner.tsx) is the badges' count step.

### As a tab strip

Editor detail panels, the game's side panels, the library editors' headers and the narrow Formaquestion window use the same three steps on a strip of tabs. The editor reaches it through `PanelTabsList` (see [Panel Tab Strip](#pattern-panel-tab-strip)); the library editors through `EditorModalShell`.

- 🧩 **Component.** `CollapsingTabsList` in [`collapsing-tabs-list.tsx`](../src/components/ui/collapsing-tabs-list.tsx) keeps the tab and panel roles. It shares its measuring with the segmented control through `useCollapsingSegments`.
- ↔️ **Fills its row.** Unlike the segmented control, the tabs stretch to the strip's full width.
- 🎯 **Or hugs its tabs.** With `hug`, the strip keeps its full-label width and stays centered. In the library editor header, the title truncates to 128px first, then the strip folds.
- 🆕 **New tabs land.** A tab that arrives or renames after mount, such as the game's Inventory tab or the log count, snaps to its step without a slide.

## Pattern: Body Layout

**Purpose:** Place boxes on a figure, next to the list rows they belong to.

> ✅ **Approved.** The user chose variant B of the prototype on 2026-11-01 (Body Layouts Q46), and approved the Humanoid and fox-like Quadruped outlines the same day (Body Layouts ticket 04).

**Density:** A 260px figure beside rows that keep their usual height. Below that room, the figure sits above the rows.

### Composition

- 🧍 **Figure.** A bordered stage at the Body's aspect, with a theme-colored outline that stretches with it. Plain draws no outline.
- ⬜ **Boxes.** A hairline frame on a translucent card fill, with the slot and unit centered. A smaller box always draws above a larger one, and selection never reorders them.
- ⚪ **Handles.** The selected box has four corner dots that draw above every box. A coarse pointer gets a larger target than the dot.
- ➖ **Bottom edge.** A pill on the stage's bottom edge sets the aspect. A drag shows on a local copy and writes once on release, so it is one History step.
- 🧲 **Snap guides.** A primary hairline across the stage shows the line a drag snapped to.
- 🔗 **Row link.** A selected box selects its row. A row click selects its first box, then each next one.

### Production mapping

| Need | Component |
| --- | --- |
| The editor | `BodyLayoutEditor` in [`BodyLayoutEditor.tsx`](../src/managers/BodyLayoutEditor.tsx) |
| The outlines | `BodyBackdropArt` in [`BodyBackdropArt.tsx`](../src/components/BodyBackdropArt.tsx) |
| Sync, stacking, snap and clamps | [`bodyLayout.ts`](../src/lib/bodyLayout.ts) |
| Isolated reference | [`BodyLayoutReference.tsx`](../src/components/design-system/BodyLayoutReference.tsx) |

### State reference

| State | Treatment |
| --- | --- |
| Selected | Primary border and a primary/25 fill, plus handles |
| Hover | Primary border |
| Focus | Shared inset ring. Arrow keys move the box, and Shift + arrow keys resize it |
| Touch | Boxes and handles take touch drags. The stage around them still scrolls the page |

## Pattern: Inventory Tab

**Purpose:** Show the player's equipment and carried items in the game's side panel, and act on them in one click.

> ✅ **Approved.** The user approved the layout on 2026-10-28 (Inventory ticket 03), with one change: side panel tabs show icons alone whenever their labels would overlap. The user approved the Use button on 2026-10-29 (Inventory ticket 06). Effects moved to their own tab (Modifiers ticket 09).

**Density:** Compact, like the Stats and Traits tabs. Item rows are 36px tall; a uses line adds one meta line.

### Composition

- 🗂️ **Owner card.** The played Persona's `PanelOwnerCard`, with the You pill. Under None it reads **You** with no pill.
- 🛡️ **Equipped.** The [Body Layout](#pattern-body-layout) figure, with no labels, up to 320px tall. It takes a third of the width, between 120px and its full width, with the Equipped list beside it at every panel width. A Body wider than tall stacks: the figure centered, up to the panel's width, over the list.
- 📋 **Equipped list.** One row per Item Instance in a box: the same icon or image as the box, the name on one line with its full text in a tooltip while cut, and the slot names as the second line. Use (when it applies) and Unequip act in one click. The name's button covers the row and opens the item popup. With nothing equipped it reads "Nothing is equipped."
- 🖼️ **Filled box.** The item's icon, with its name in the tooltip. An item set to None shows its image at its own aspect, in a frame that fits it. With no image, or one that fails, None is a plain filled box. An All of item draws in each box it fills. The frame opens a popover with the item's row, and only the frame takes the pointer, so a tap on the margin reaches the box below.
- ⬜ **Empty box.** A blank outline. Hover or tap shows the slot's name.
- 🎒 **Carried.** One row per Item Instance: the same icon or image as the box, the name, ×count for a stack, a lock for Bound, and a uses line ("2 of 3 uses" for Uses 2+, "No uses left" for a spent Uses 1 instance). Icon buttons on the right: Use (only for an item with Uses, After Use effects or a When Used script), Equip (only for an item with a slot), Drop and Give.
- ✨ **Use.** A sparkles icon button on carried and equipped rows. It spends one use, and turns off at zero uses.
- 💰 **Money.** Above Carried, while the played Persona has a Currency with Items or a visible stat. One row per Currency: the Currency's name, and its amount in meta text at the end.
- 🔢 **Count.** Drop on one Item Instance acts at once. Drop on a stack and Give open a popover. It holds a number field that starts at 1, an **All** button and "of N". Give adds the entities in the scene, each under its label, as `CompactSelectionRow`s, or "Nobody is in the scene."
- 🔒 **Bound.** Drop and Give stay in place, disabled, with the reason in their tooltips.
- 🔍 **Item popup.** The name's button covers the row, and the row's buttons sit above it. It opens an [Entity Popup](#pattern-entity-popup)'s layout with the item's image, description, with State, count and uses beside its name. With no image it is a short 520px window, tall enough for the whole form when the item has one.
- ✏️ **Item edit.** A runtime item's popup has a ghost **Edit** button in a row at the bottom of the window, disabled while a turn runs and on a past page. It swaps the description for a form: the description, a slot Select that starts with **None**, then **Cancel** and **Save**. While any instance is equipped the Select is disabled, with the wearers in its tooltip. The slot field is absent in a world with no Bodies or no slots.
- ↪️ **Item Redo.** After the player undoes an edit, a ghost **Redo** button sits left of **Edit**. The row keeps its place whatever the description's length, so repeated Redo clicks land. It is disabled with Edit, and also while the undone edit changed the slot and an instance is equipped, with the slot lock's tooltip. The form hides both buttons.
- 🏷️ **Tab strip.** The side panels' strips are [collapsing tab strips](#as-a-tab-strip): every label, then only the selected tab's, then icons alone. A folded tab's tooltip names it.

### Production mapping

| Need | Component |
| --- | --- |
| The tab body | `InventoryTab` in [`InventoryTab.tsx`](../src/components/game/InventoryTab.tsx) |
| The figure | `BodyDoll` in [`BodyDoll.tsx`](../src/components/game/BodyDoll.tsx) |
| Its data and its one write | `useInventoryPanel` in [`useInventoryPanel.ts`](../src/components/game/useInventoryPanel.ts), through `applyInventoryOps` in [`inventory/index.ts`](../src/lib/inventory/index.ts) |
| A runtime item's edit form | `useRuntimeItemEditing` in [`useRuntimeItemEditing.ts`](../src/components/game/useRuntimeItemEditing.ts) |
| The measured tab strip | `CollapsingTabsList` in [`collapsing-tabs-list.tsx`](../src/components/ui/collapsing-tabs-list.tsx) |
| The host | `RightPanel` in [`GamePanels.tsx`](../src/components/game/GamePanels.tsx) |
| The item popup, also opened from `EntityEquipped` in [`EntityEquipped.tsx`](../src/components/game/EntityEquipped.tsx) | `ItemModal` in [`ItemModal.tsx`](../src/components/modals/ItemModal.tsx) |
| Isolated reference | [`InventoryTabReference.tsx`](../src/components/design-system/InventoryTabReference.tsx) |

### Responsive behavior

The tab fills the right panel on desktop and the **Status** sheet on mobile. Rows keep their buttons; long names truncate first. Popovers align to the button's end and stay in the viewport. At 1920px the four-tab strip shows every label. From 1600px to 1100px it shows the selected tab's label only, and at 1024px icons alone.

### State reference

| State | Treatment |
| --- | --- |
| Turn running or past page | Every action button is disabled, and an open count popover closes. A figure's boxes still open, with their actions disabled. |
| Bound | Drop and Give disabled; Equip still works. |
| Hidden Item Instance | Never shown. A hidden equipped item takes capacity but draws in no box, so its box reads as empty. |
| Equipped row | In the list and in the popover: Use (when it applies) and Unequip. Drop and Give act on carried rows. The popover's row wraps its name, keeps the uses line, and its name opens the item popup. |
| No boxes on the Body, or no Body | No **Equipped** section. An equipped item with no box lists under **Carried**, with Unequip. |
| Zero uses | Use stays in place, disabled: "Use Ash Wand: no uses left". |
| Nothing carried | "You carry nothing." |
| No items and no **Money** rows in the world | No Inventory tab. |

### Writing review

Button names are verb-first and name the item: "Equip Greatsword", "Drop Ash Wand: Bound". Status lines are short sentences. Item names are authored and keep their own voice.

Open `#dev?modal=designSystem&tab=inventory-tab`, or `#dev?view=gameViewer&fixture=items&tab=inventory` for the tab in a game.

## Pattern: Modifier Display

**Purpose:** Show the player what acts on a stat, a trait or a Body, which Effects they hold, and what just applied.

> ✅ **Approved.** The user approved the stat breakdown, trait sources, Body line, Effects tab and callout on 2026-11-30 (Modifiers ticket 11), from the prototype on fixture data, and grouped owners the same day. Production: the game's Stats, Traits, Effects and Inventory tabs and the entity popup, for the player and entities.

**Density:** Compact, like the Stats and Traits tabs. Every change line uses one style.

### Composition

- 🧾 **Change line.** One style in every tab: meta text, the name in the foreground color, and the amount in `text-success` or `text-destructive`. Stats read "Max Health +10" or "Health -2 / h". A Regen amount reads in the stat's Regen unit: `/ min`, `/ h`, `/ day` or `/ wk`. Traits read "Trait: Warded", Skills "Skill: Smite" and Bodies "Body: Wolf Form".
- 👥 **Grouped owners.** The same change on several characters is one line, with their names after a middle dot in authored order: "Affection +70 · Roxanne, Coco, Clementine". One character still reads "Health -2 / h · Wolf". Past six names, a **+N more** button shows the rest in place.
- 📊 **Stat breakdown.** A popover under the stat row: the stat and its value, a **Base** line, then one line per source with its time left and amount. **Max**, **Min** and **Regen** groups follow, each only when it has a line. The name, the readout and the bar all open it; on an editable row only the name does.
- 🖱️ **Hover and pin.** A mouse opens it on hover. While unpinned it lets the pointer through, so moving down the list opens each row's breakdown in turn, at once. A click or a tap pins it; a second click or a click outside closes it.
- 🧬 **Trait sources.** Inside the trait's inline expansion: **From**, one line per source with its time left, then the trait's changes. A trait the player picked, or one that starts on, shows no **From**.
- 🐺 **Body line.** One meta line above the figure, or above an entity's **Equipped** list: "Wolf Form · Moonlit Curse · 6 h left".
- **Skills tab.** After Effects. The same owner cards, one row per Skill: name, a lock mark when unusable, cooldown time left at the end, then description, cost and the reason. The player's rows end in **Use**, which becomes **Cancel** in the same spot while the Skill waits. A Skill that reaches one entity opens a target popover first, like **Give** on the Inventory tab.
- ⏳ **Effects tab.** Between Traits and Inventory. Each Effect is a trait-style row: its name, ×N for copies, the time left or **Until Removed** at the end, and the description under it. A chevron expands the changes, summed over the copies, at the bottom. Rows start collapsed.
- 💬 **Callout.** A small bubble above the touched row's end: the source's name and the change, "Healing Tonic +12 Health". It lets the pointer through and fades after 4 seconds.

### Production mapping

| Need | Component |
| --- | --- |
| The change line | `ChangeList` in [`ChangeList.tsx`](../src/components/game/modifiers/ChangeList.tsx) |
| The breakdown and its trigger | `StatBreakdownPopover` in [`StatBreakdown.tsx`](../src/components/game/modifiers/StatBreakdown.tsx), through `StatRow`'s `breakdown` prop |
| Trait sources and the Body line | `TraitSourceList` and `BodySourceLine` in [`SourceLines.tsx`](../src/components/game/modifiers/SourceLines.tsx), through `TraitsTab`'s `sourcesOf` and `InventoryTab`'s `bodySource` |
| The Effects tab | `EffectsTab` in [`EffectsTab.tsx`](../src/components/game/modifiers/EffectsTab.tsx); the entity popup's list is `EntityEffects` |
| The callout | `ModifierCallout` in [`ModifierCallout.tsx`](../src/components/game/modifiers/ModifierCallout.tsx), through `StatRow`'s `callout` prop, fed by [`modifierCallouts.tsx`](../src/components/game/modifierCallouts.tsx) |
| The props each takes | [`types.ts`](../src/components/game/modifiers/types.ts) |
| Isolated reference | [`ModifierDisplayReference.tsx`](../src/components/design-system/ModifierDisplayReference.tsx) |

### Responsive behavior

On mobile a tap opens and pins the breakdown, since there is no hover. The breakdown and the callout float over the rows, so opening either moves no row. A trait's expansion opens inline and moves the rows below it, as it always has.

### State reference

| State | Treatment |
| --- | --- |
| Hidden Effect | Its line reads **Unknown source**. It is never listed in the Effects tab. |
| Hidden or unidentified item | Its line uses the name the log uses, such as **An item**. |
| World-level script | The callout shows the change with no source name. |
| Plain timed row, such as a potion | In the breakdown and callout; never in the Effects tab. |
| No Effects | "No effects to show." |

### Writing review

Source names are authored and keep their own voice. Times read "6 h left" and "1 h 10 min left". **Unknown source** is reserved for Hidden Effects.

Open `#dev?modal=designSystem&tab=modifier-display`, or `#dev?modal=modifierDisplay&tab=<state>` for one state on its own page.

## Pattern: License Rows

**Purpose:** Let a player scan hundreds of named texts and read one.

> ✅ **Approved.** The user approved the row on 2026-11-02 from frames of the Licenses tab.

- 📄 **Row.** A full-width button with the name on the left and a chevron on the right, with a bottom border between rows.
- 📖 **Open.** The text renders as markdown under the row. A closed row mounts no text.
- 🔎 **Filter.** A search field above the list matches names, and each section heading stays only while it has rows.
- 🧩 **Component.** `LicensesPanel` in [`LicensesPanel.tsx`](../src/components/modals/LicensesPanel.tsx). Use the collapsible section for a short list with heavier titles.

Open `#dev?view=mainMenu&modal=credits&tab=licenses`.

## Pattern: Entity Popup

**Purpose:** Show an entity's picture and everything the player can read about it at once, in game.

> ✅ **Approved.** The user approved the layout on 2026-11-01 from a mock on `prototype/entity-popup-layout`.

**Density:** The picture leads. The text column holds the description, its actions, Equipped and the sound.

### Composition

- 🖼️ **Picture.** The left 3/5, at its own aspect and top-aligned. Its corner buttons and gallery controls stay on it.
- 📝 **Text.** The right 2/5. It starts level with the picture and scrolls on its own.
- 📐 **Dialog.** 1040px wide at most, and 90% of the screen tall.

### Production mapping

| Need | Component |
| --- | --- |
| The body | `EntityCardBody` with `sideBySide` in [`EntityCard.tsx`](../src/components/game/EntityCard.tsx) |
| Met entities | `EntityModal` in [`EntityModal.tsx`](../src/components/modals/EntityModal.tsx) |
| Strangers | `StrangerModal` in [`StrangerModal.tsx`](../src/components/modals/StrangerModal.tsx) |
| Items | `ItemModal` in [`ItemModal.tsx`](../src/components/modals/ItemModal.tsx) |
| Isolated reference | [`EntityPopupReference.tsx`](../src/components/design-system/EntityPopupReference.tsx) |

### Responsive behavior

Two columns start at the `lg` breakpoint (1024px). Below it the picture sits above the text and takes 3/4 of the height. The tour's In Play pane has no fixed height, so it leaves `sideBySide` off and always stacks.

### State reference

| State | Treatment |
| --- | --- |
| Portrait art | Fills the column's height. |
| Landscape art | Fills the column's width, with empty space below it. |
| Avatar or 3D model | Fills the column. |
| No picture | The text takes the full width. |
| Long text | The text column scrolls and the picture stays in place. |

Open `#dev?modal=designSystem&tab=entity-popup`, or `#dev?view=gameViewer&fixture=entityStats&tab=entities` and select an entity's name twice.

## Standard: In-Use Delete

**Purpose:** Make every editor delete behave the same way, whether or not other records use the thing.

### The three cases

| The record is... | Delete does... |
| --- | --- |
| 🟢 **Used by nothing** | Deletes at once. No confirm. |
| 🔗 **Hard-referenced** by picks, links or slot references | Opens a `ConfirmDialog` that counts the references (or names them), then clears them on confirm. |
| 🔴 **Soft-referenced** by requirements, scripts or text chips | Deletes. The references stay, turn red, and the Test Bench reports them. |

A record with both kinds follows the hard case. The confirm counts only the hard references.

### Production mapping

| Need | Component |
| --- | --- |
| The confirm text | `usedByText` in [`usedByText.ts`](../src/lib/usedByText.ts). It takes counted reference kinds and returns `null` at zero uses |
| The dialog | `ConfirmDialog` in [`ConfirmDialog.tsx`](../src/components/ConfirmDialog.tsx) |

### Writing review

The line reads "This also deletes its link." for one reference and "This also deletes its 2 links and 1 pick." for several kinds. Zero uses has no line, and no dialog opens.

## Pattern: Paired Tiles

**Purpose:** Show a release's highlights so the biggest changes read at a glance, each beside a related one.

**Density:** Comfortable. Tiles carry a title and one or two sentences.

> ✅ Approved by the user through the What's New prototype (B4), 2026-11-19.

### Composition

- 🧭 **Three columns.** A Major tile spans two, and its paired New tile takes the third.
- 🎯 **Major tiles** have a 4px left edge and a 24px icon in the dialogue color, on a plain `card` with a `primary/30` border.
- 🧩 **New tiles** have the same card and border, with no edge and no icon.
- 🔧 **Fixes** is one muted box with no border. It fills the last row's empty cells and sizes to its text.
- 🎨 Every color is a theme token. Status colors (success, info) never tint a tile.

### Pairing

| Case | Layout |
|---|---|
| Major with a nested item | The nested item is its pair |
| Major with none | The next unpaired New item is its pair |
| Major with nothing left | It spans the full row |
| Leftover New items | Rows of three |
| Fixes | The last row's empty cells, or a full row |

### Production mapping

| Need | Component |
| --- | --- |
| The grid and tiles | `WhatsNewTiles` in [`WhatsNewTiles.tsx`](../src/components/whatsNew/WhatsNewTiles.tsx) |
| The pairing rule | `tileCells` in [`tileLayout.ts`](../src/lib/whatsNew/tileLayout.ts) |
| Emoji to icon | `MAJOR_ICONS` in [`releaseSummary.ts`](../src/lib/whatsNew/releaseSummary.ts), components in [`majorIcons.ts`](../src/components/whatsNew/majorIcons.ts) |

### Responsive behavior

Below `sm` the grid is one column, in the same order: each Major, then its pair.

### State reference

Open `#dev?modal=designSystem&tab=paired-tiles` for the 3.7.0 summary in both modes, or `#dev?modal=whatsNew` for the dialog. An emoji outside the icon map shows the default icon.

## Pattern: Seasonal Overlay

**Purpose:** Dress the main menu for a season, on top of the player's color theme. The theme stays; the scene takes its colors from it.

> 📝 **Look picked in the Seasonal Menu prototype rounds.** It has no showcase tab: the main menu itself is the reference.

**Density:** None of its own. The overlay changes no layout and takes no clicks.

### Composition

- 📅 **Schedule.** One pure function turns a date into the active season and its day values, or none. Nothing else reads dates.
- 🪟 **Two layers.** Both are fixed, cover the window, and take no pointer events. They carry `data-season-layer`.
  - **Back** renders before the menu with no z-index, so the menu's controls paint over it. The menu's root has no background.
  - **Front** sits at z-30: over the menu's top bar (z-10), under screens and dialogs (z-50).
- 🧭 **Where it shows.** The main menu only. The host wraps the menu, so the menu's surfaces can read whether caps are on, and it renders no layer while a screen such as the World Editor is fully open. It may show during the zoom.
- 🔄 **Clock.** The host reads the local time at mount and again when the window becomes visible. On December 31, with motion, it wakes 60 s before midnight and ticks every 250 ms until midnight; without motion it wakes at midnight. Before that it reads the time again once a minute, so a computer that slept through midnight catches up. On January 1 no timer runs for the clock. It stops while a screen covers the menu, while the document is hidden, and at unmount, and reads the time again when it starts.
- ♿ **Motion.** The scene gets a motion flag, false with the operating system's reduced motion.
- 🌲 **Winter base.** The treeline, the drifts, the caps and the falling snow, shared by every winter scene. The treeline is two rows of fir shadows along the bottom edge, tallest at the sides, in front of a glow in the primary color. The trees, the drifts, the presents and the year sign share one scale: full size at a 1100×900 window, smaller below it, and up to 1.2× on a larger one.
- 🎄 **Christmas.** December 1 to 30. Snow depth is `min(day, 25) / 25`; presents show on December 25.
  - 🎄 **Feature tree.** One fir in the bottom-left corner of the back layer, at 1.25× the treeline's shade alpha so it reads darker. A string of lights winds down it side to side, and a star sits on top. It scales with the treeline; at 1440×900 the star's halo starts below the second row of world tiles. `featureTree()` owns its position, so other parts of the scene can stand at its foot.
  - 💡 **Garland.** A string of lights along the top edge, in the front layer, drooping 5 px between stops about 190 px apart. It takes no clicks: a click on a top bar button under a bulb reaches the button.
  - 🎁 **Presents.** On December 25, three boxes stand at the feature tree's foot: one left of the trunk, two right, each its own size. They paint after the feature tree and before the drifts, in the back layer. Each base sits a few px below the lowest snow under the box, so the drift covers its foot with no gap. With motion they rise with the drift while it settles. Boxes mix from the primary color (plain, toward the background, toward `--season-warm`), so no two read as one block; ribbons and bows are `--season-warm`.
  - ✨ **Bulbs.** Bulbs alternate between the primary color and `--season-warm`; the star is `--season-warm`. Each has a halo, a second shape at 20% opacity, with no filter. With motion each fades between full and 30% over 2.8 s, starting at its own point in the cycle. Without motion they hold at full.
- 🎆 **New Year.** December 31 and January 1. The winter base at full depth, with no feature tree, garland or presents.
  - 💡 **Year sign.** Numerals of bulbs on a board, on two posts that stand on the bottom edge, at the bottom center of the back layer. It shows the old year on December 31 and the new year on January 1. At 1440×900 the board is about 370×117 px; it scales with the scene. On mobile the board centers in the footer under the tab bar, and the copyright moves to the footer's bottom edge to make room.
  - 🔢 **Numerals.** One 5×7 dot table holds the ten numerals. A bulb's key and its place in the twinkle cycle come from its numeral cell and grid point, so a numeral that stays keeps its bulbs.
  - ✨ **Bulbs.** `--season-sign-gold` with a halo at 20% opacity, and the Christmas bulbs' twinkle. Without motion they hold at full.
  - ⏱️ **Countdown.** One pure function turns the local time into the sign's text and the ball's drop. In the last 60 s of December 31 the sign shows the seconds that remain, rounded up, as two numerals (`60` to `01`). The tens numeral keeps its bulbs and their twinkle while it stays the same.
  - 🔮 **Ball.** A dark ball (`--season-board`) covered in small lights of `--season-sign-gold`, `--season-warm` and the primary color, hanging on a 1.5 px line from the top edge. It draws in the front layer under the snowfall, so it paints over the tiles and, on mobile, over the tab bar near the end; it takes no clicks. It rests with its top 80 px below the top safe area, just below the top bar. Through the last 60 s it comes down at an even speed and lands on the top edge of the sign's board at midnight, read from the sign's layout. Once down it stays there with a larger `--season-warm` glow. Its radius is 24 px at full size and never under 12 px.
  - 🎆 **Show.** Fireworks and confetti over the menu for 15 s, one canvas each in the front layer, so they paint over the tiles and under dialogs. Each canvas is a pure function of the seconds since the start, from seeded lists: 10 bursts of 46 sparks from about 1 s to 14 s, and 170 confetti pieces that a window under 1440 px wide gets its share of, never under 35%. Confetti pieces start across the first 9 s, so some still fall when the confetti fades over the last 1.5 s.
  - 🗓️ **Once per year.** The rule is one line: the scene shows, the date is January 1, and this year's show has not played. Midnight with the menu open is the same rule. The device keeps the year of the last show in local storage (`FORMAMORPH_newYearShow`), written when the show starts and only while the document shows. It is not a setting and not part of any export.
  - ⏹️ **Frame loop.** It runs only while the show plays. It stops and clears both canvases at the end, when a screen covers the menu, when the document is hidden, and at unmount. A show cut short this way does not play again.
  - ✨ **Fast twinkle.** While the show plays, the sign's and the ball's bulbs twinkle on a 0.7 s cycle.
  - 🧊 **Still scene.** No seconds and no tick: the old year with the ball at rest, then the new year from midnight with the ball on the sign. No show plays and no record is written, so turning motion on later on January 1 still gives the show.

### Snow

- ❄️ **Falling snow.** About 90 flakes on one canvas in the front layer, fewer on a narrow window. Flakes fill with `--season-flake`.
- ❆ **Crystals.** About 5 large six-armed crystals fall among the flakes, fewer on a narrow window and never fewer than 2. They fall slower than any flake, sway and turn. Each is stroked in `--season-flake`, the same shape as the crystals of the in-game snow weather.
- 🏔️ **Drifts.** One in each bottom corner, on a canvas in the back layer, so the menu's corner buttons paint over them. One drift-shape function gives the snow height at a distance from the screen edge; the canvas and anything seated in the snow read it. Drifts shrink with a short or narrow window.
- 🧢 **Caps.** A thin, uneven cap on the top edge of each surface that carries `data-season-cap`: the world tiles and the notice banner. Each cap is an element inside its surface, so the browser moves it with the surface on scroll, slide and drag. No script measures where a cap is.
  - A surface carries the marker only while the season dresses the menu. The carried tile's empty slot and the drag ghost wear no cap.
  - The cap takes no clicks and changes no layout. Its bumps stay the same for each surface.
- 📜 **Room above a list.** A capped scroll list opens 12 px of room above its first row, so that row's caps show while the list is unscrolled. Once the list scrolls, the room closes and nothing shows above the list's edge. A scroll timeline in CSS runs this, so a browser without scroll timelines keeps the edge and clips the first row's caps. The list, its tiles and its scroll bar keep their place.
- 🔤 **Text over snow.** The footer's version text and download count take `--season-on-snow` at 70% where a drift is behind them, cut along the drift's edge. The rest of that text is the foreground at 70% in the season. Its Update Available tag is `--season-info`, 30% info in the foreground. `SnowText` reads the drift-shape function, so the cut follows the snow as it settles.
- 📏 **Depth.** Drifts and caps grow with the day's snow depth. Cap thickness is `2 + 8 × depth` px.
- ⏳ **Settling.** With motion, a session starts at 55% of the day's depth and reaches it over a minute. The clock runs once per app session, so reopening the menu does not restart it. The still scene shows the full depth at once.
- 🧊 **Still scene.** No flakes, no snowfall canvas and no frame loop. Drifts redraw on mount and resize.
- 🔋 **Cost.** The frame loop runs only while the scene is mounted and the document is visible. Caps grow twice a second while the snow settles, then stop. The flakes read their color each frame, so a theme switch recolors them at once. Drifts stop redrawing once settled.
- 🎨 **Paint.** Drifts and caps fill with `--season-snow` and carry a soft black shadow at 30%, the scene's one fixed color besides the warm white. They have no edge line, so in light mode they stay faint against the page. The drifts redraw when the theme or the mode changes.

### Colors

Every scene color mixes from theme tokens, apart from the warm white of bulbs, star and ribbons, the two golds, and the four show colors. The tokens resolve on `[data-season-layer]` and on each cap, so both layers and the caps read them.

| Token | Light | Dark |
|---|---|---|
| `--season-snow` | primary 10% into white | same |
| `--season-on-snow` | primary 10% into black | same |
| `--season-flake` | primary 65% into foreground | `--season-snow` |
| `--season-shade` | foreground 55% into primary | primary 14% into black |
| `--season-shade-alpha` | 0.2 | 0.72 |
| `--season-glow` | 0.3 | 0.16 |
| `--season-warm` | `#ffd98a`, a fixed color | same |
| `--season-sign-gold` | `#f7c04a`, a fixed color, for bulbs on the sign's dark board | same |
| `--season-gold` | `#b9770a`, for gold drawn on the page | `--season-sign-gold` |
| `--season-board` | foreground 85% into primary, at 94% | `--season-shade` at 90% |
| `--season-show-pink` | `#ff6b9d`, a fixed color | same |
| `--season-show-blue` | `#5cc8ff`, a fixed color | same |
| `--season-show-green` | `#7be0a4`, a fixed color | same |
| `--season-show-violet` | `#b592ff`, a fixed color | same |

The show cycles seven colors: `--season-gold`, `--season-warm`, the primary color, and the four show colors. It reads them from the tokens each frame, so a theme or mode switch during the show recolors it. The sign's numerals stay `--season-sign-gold`.

Firs fill with `--season-shade` at `--season-shade-alpha` (the back row at half). The glow is the primary color at `--season-glow`, fading to nothing upward. The sign's board and posts fill with `--season-board`, dark in both modes. In light mode the gold bulbs reach about 8.7:1 against the board, and the board about 11:1 against the page.

### Production mapping

| Part | Code |
|---|---|
| Schedule | [`seasonSchedule.ts`](../src/lib/seasonSchedule.ts) |
| Host and layers | [`SeasonalOverlay.tsx`](../src/components/seasonal/SeasonalOverlay.tsx) |
| Winter base: treeline | [`WinterBase.tsx`](../src/components/seasonal/WinterBase.tsx) |
| Christmas scene | [`ChristmasScene.tsx`](../src/components/seasonal/ChristmasScene.tsx) |
| New Year scene | [`NewYearScene.tsx`](../src/components/seasonal/NewYearScene.tsx) |
| Countdown: sign text, ball drop, show start | [`newYearCountdown.ts`](../src/lib/newYearCountdown.ts) |
| Scene clock | [`useSceneClock.ts`](../src/components/seasonal/useSceneClock.ts) |
| Ball and its line | [`BallDrop.tsx`](../src/components/seasonal/BallDrop.tsx) |
| Show: canvases and frame loop | [`MidnightShow.tsx`](../src/components/seasonal/MidnightShow.tsx) |
| Show: fireworks and confetti time functions | [`showFrames.ts`](../src/components/seasonal/showFrames.ts) |
| Show record | [`newYearShowRecord.ts`](../src/lib/newYearShowRecord.ts) |
| Year sign, numeral table and layout | [`YearSign.tsx`](../src/components/seasonal/YearSign.tsx), [`signLayout.ts`](../src/components/seasonal/signLayout.ts) |
| Fir shapes | [`firs.ts`](../src/components/seasonal/firs.ts) |
| Feature tree and star positions, light strings | [`featureTree.ts`](../src/components/seasonal/featureTree.ts) |
| Feature tree, garland, bulbs | [`Lights.tsx`](../src/components/seasonal/Lights.tsx) |
| Falling snow, drifts | [`Snow.tsx`](../src/components/seasonal/Snow.tsx) |
| Caps and their depth | [`SeasonCap.tsx`](../src/components/seasonal/SeasonCap.tsx) |
| Text over snow, its cut | [`SnowText.tsx`](../src/components/seasonal/SnowText.tsx), [`snowSplit.ts`](../src/components/seasonal/snowSplit.ts) |
| Presents and their seats in the drift | [`Presents.tsx`](../src/components/seasonal/Presents.tsx), [`presentSeats.ts`](../src/components/seasonal/presentSeats.ts) |
| Drift shape, cap thickness, settling, flake and crystal counts | [`snowDepth.ts`](../src/components/seasonal/snowDepth.ts) |
| Crystal shape, shared with the in-game snow | [`snowCrystal.ts`](../src/lib/snowCrystal.ts) |
| Color tokens | [`index.css`](../src/index.css) |

A later season adds one member to the schedule's `ActiveSeason` type and one scene.

### State reference

Open `#dev?view=mainMenu&date=2026-12-18`. `date=` takes any local day as `YYYY-MM-DD`, which starts at noon, or a local time as `YYYY-MM-DDTHH:MM[:SS]`. The scene's clock runs on from that moment, so `date=2026-12-31T23:58:55` shows the whole countdown and midnight. An invalid value falls back to now. A forced date keeps the show record in memory for the page load, so each load on January 1 replays the show. `showAt=<seconds>` paints one still frame of the show (`date=2027-01-01&showAt=7`).

| Date | Menu shows |
|---|---|
| November 30, January 2 | No overlay |
| December 1 to 24 | Christmas, snow depth by the day |
| December 25 | Full depth, presents |
| December 26 to 30 | Full depth, no presents |
| December 31 | New Year, the sign shows the old year, the ball rests at the top |
| December 31, last 60 s | The sign counts the seconds, the ball comes down |
| January 1 | New Year, the sign shows the new year, the ball sits on the sign |
| Midnight, or the first menu on January 1 | The show plays once, unless this year's record is there |

## Pattern: New-Translation Notice

**Purpose:** Tell a player once that their app language is a new AI translation, and offer the next steps.

**Density:** Compact. One card, `w-80`, the size of the CUDA engine offer.

✅ **Approved** by the developer on a standalone mock, 2026-12-07.

### Composition

- 📍 **Corner card.** Bottom-right, just above the main menu's bottom controls (the footer, and the tab bar on mobile). It floats over the scrolling content and outside the layout, so no choice moves and no bottom control is covered.
- ⏳ **Waits its turn.** It appears after the startup steps and after the screen's tutorial tour. It steps aside while a modal dialog is open.
- 🏷️ **Title.** `<language> Translation (WIP)`, with the language's own name.
- 📝 **Two paragraphs.** The first says the AI made it and how much the community has reviewed. The second invites corrections: right-click (press and hold on touch), then **Correct Text**.
- 🔘 **Story button.** A full-width outline button sets AI Language to the language's English name. It hides when AI Language already names the language.
- 🔗 **Footer row.** Two text links, **Corrections** and **App Language**, then the ghost **Got It** at the right edge.

### Production mapping

| Part | Component |
|---|---|
| Card and its placement class | [`TranslationNotice`](../src/components/menu/TranslationNotice.tsx) |
| Show rule and placement | `useDueTranslationNotice`, `TranslationNoticeHost` in the same file |
| Slot above the bottom controls | [`menuCornerSlot.ts`](../src/lib/menuCornerSlot.ts) |
| Tour wait | `useTutorialNoteWaiting` in [`tutorials.ts`](../src/lib/tutorials.ts) |
| Second card in the same place | [`BackupReminder`](../src/components/menu/BackupReminder.tsx): icon, title, one paragraph, then a ghost and a primary button. It never shows in a launch that shows this notice, so a second click on **Got It** hits nothing. |
| Third card in the same place | [`SemanticModelNotice`](../src/components/menu/SemanticModelNotice.tsx): icon, title, two paragraphs, the download status, then a ghost and a primary button. It ignores clicks for 700ms after it opens. It follows this notice and the CUDA offer, and holds both back while it is open. |

### Responsive behavior

The card keeps `w-80` and shrinks to the screen width less `2rem` on mobile.

### State reference

Open `#dev?modal=designSystem&tab=translation-notice`. In the app, `#dev?view=mainMenu&modal=translationNotice&tab=ru` shows the card for any language. `#dev?view=mainMenu&modal=backupReminder` shows the backup reminder, and `&tab=app` shows its Android 10 text. `#dev?view=mainMenu&modal=semanticModelNotice` shows the Semantic Model notice. Add `&downloads=semanticPreparing`, `semanticProgress`, `semanticReady` or `semanticFailed` for each state of its download.

| State | Card shows |
|---|---|
| AI Language does not name the language | Story button |
| AI Language names it, by English or own name | No story button |
| Touch device | "Press and hold" in place of "Right-click" |

## UI and prototype workflow

The project `design-system` skill routes UI changes and prototypes here. Use the applicable named pattern and its production components, then inspect the result through the live reference. Agents verify established patterns themselves and report desktop/mobile states, theme/font inheritance, interaction results, and static evidence.

For a new pattern, add a reference to the showcase registry and show it inside a representative Formamorph app screen at desktop and mobile sizes. The showcase is where the user approves it. Until the approval note is on its section here, the pattern is a proposal and no production surface adopts it.

The reference navigation uses equal flexible columns that wrap into additional rows. Every tab keeps enough width for its label, so all references remain readable and reachable without horizontal page scrolling.

## Adding an approved pattern

The live shell renders `DESIGN_SYSTEM_REFERENCES` from [`DesignSystemShowcase.tsx`](../src/views/DesignSystemShowcase.tsx). Add one definition with an ID, label, description, and production-backed component; the reference navigation and responsive shell update from that registry.

Add a matching `## Pattern:` section here with its purpose, density, desktop/mobile behavior, component mapping, and applicable states. Mark it a proposal until the user approves it in the showcase, then record the approval on the section before any production surface adopts it.

Keep the guide and registry synchronized when an approved reference changes; retain the existing shell and shared semantic values.
