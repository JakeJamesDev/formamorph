import { useEffect, useState, type ComponentType } from 'react';
import { PromptNavigationReference } from '@/components/design-system/PromptNavigationReference';
import { RequestAnatomyReference } from '@/components/design-system/RequestAnatomyReference';
import { OwnerFlyoutReference } from '@/components/design-system/OwnerFlyoutReference';
import { BreadcrumbPickerReference } from '@/components/design-system/BreadcrumbPickerReference';
import { ItemIconPickerReference } from '@/components/design-system/ItemIconPickerReference';
import { TravelHintPairReference } from '@/components/design-system/TravelHintPairReference';
import { ConnectionFieldsReference } from '@/components/design-system/ConnectionFieldsReference';
import { RequirementsReference } from '@/components/design-system/RequirementsReference';
import { RoutineSentenceReference } from '@/components/design-system/RoutineSentenceReference';
import { ModifierSentencesReference, QuietTrashButtonReference } from '@/components/design-system/ModifierSentencesReference';
import { FormaquestionReference } from '@/components/design-system/FormaquestionReference';
import { FeedbackFilterRowReference } from '@/components/design-system/FeedbackFilterRowReference';
import { SupporterFlairReference } from '@/components/design-system/SupporterFlairReference';
import { PatreonMarkReference } from '@/components/design-system/PatreonMarkReference';
import { PresetHeaderReference } from '@/components/design-system/PresetHeaderReference';
import { LandingPulseReference } from '@/components/design-system/LandingPulseReference';
import { PanelCrashCardReference } from '@/components/design-system/PanelCrashCardReference';
import { SetupWindowReference } from '@/components/design-system/SetupWindowReference';
import { TranslationNoticeReference } from '@/components/design-system/TranslationNoticeReference';
import { ChipOptionsReference } from '@/components/design-system/ChipOptionsReference';
import { CodeCardReference } from '@/components/design-system/CodeCardReference';
import { VariableMenuReference } from '@/components/design-system/VariableMenuReference';
import { YouMarkReference } from '@/components/design-system/YouMarkReference';
import { BodyLayoutReference } from '@/components/design-system/BodyLayoutReference';
import { ModifierDisplayReference } from '@/components/design-system/ModifierDisplayReference';
import { InventoryTabReference } from '@/components/design-system/InventoryTabReference';
import { SegmentedMultiSelectReference } from '@/components/design-system/SegmentedMultiSelectReference';
import { CollapsingSegmentedReference } from '@/components/design-system/CollapsingSegmentedReference';
import { useDevRoute } from '@/lib/devRouter';
import { BookOpen, MonitorCog } from 'lucide-react';
import { OptionSwitcher, Row, Section } from '@/components/SettingsRows';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ColorPicker } from '@/components/ui/color-picker';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FieldError, Hint, Meta } from '@/components/ui/typography';
import { FONT_OPTIONS, SYSTEM_FONT_STACK, fontSizeAdjust } from '@/contexts/settingsDefaults';
import type { ParagraphLimit } from '@/lib/outputLength';
import { PrioritySlider } from '@/components/modals/PrioritySlider';
import { settingsCopy, settingsOptions } from '@/components/modals/settingsCopy';
import { optionRowCopy, rowCopy } from '@/components/modals/settingsRowCopy';
import { DisplaySettingsSection } from '@/components/modals/DisplaySettingsSection';
import { OutputSettingsSection } from '@/components/modals/OutputSettingsSection';
import { ModeSelect } from '@/components/ui/mode-select';
import type { SettingsSource } from '@/components/modals/settingsSource';
import { useLocalSettingsSource } from '@/components/design-system/useLocalSettingsSource';
import { settingsUseAdvancedValues, sectionHiddenFields } from '@/lib/settingsAdvancedData';
import { reasoningRuledOut } from '@/lib/reasoningEffort';
import { SETTINGS_MODE_DESCRIPTIONS, SETTINGS_HIDDEN_NOTICE, type SettingsMode } from '@/lib/settingsMode';
import PromptField from '@/components/prompt/PromptField';
import { plainVocabulary } from '@/lib/chipVocabulary';
import { CommunityCardReference } from '@/components/design-system/CommunityCardReference';
import { FindBarReference } from '@/components/design-system/FindBarReference';
import { RequestLineReference } from '@/components/design-system/RequestLineReference';
import { SearchFieldReference } from '@/components/design-system/SearchFieldReference';
import { CodeTemplatesReference } from '@/components/design-system/CodeTemplatesReference';
import { LocationsCanvasReference } from '@/components/design-system/LocationsCanvasReference';
import { ContextMenuReferences } from '@/components/design-system/ContextMenuReferences';
import { FooterActionOrderReference } from '@/components/design-system/FooterActionOrderReference';
import { NarrationTurnReference } from '@/components/design-system/NarrationTurnReference';
import { SpeakerQuotesReference } from '@/components/design-system/SpeakerQuotesReference';
import { DotGridReference } from '@/components/design-system/DotGridReference';
import { WhatsNewTilesReference } from '@/components/design-system/WhatsNewTilesReference';
import { MentionCardsReference } from '@/components/design-system/MentionCardsReference';
import { InlineScriptImageReference } from '@/components/design-system/InlineScriptImageReference';
import { ScriptPromptLineReference } from '@/components/design-system/ScriptPromptLineReference';
import { RequestStatusStripReference } from '@/components/design-system/RequestStatusStripReference';
import { PanelTabStripReference } from '@/components/design-system/PanelTabStripReference';
import { EntityPopupReference } from '@/components/design-system/EntityPopupReference';
import { SectionsBarReference } from '@/components/design-system/SectionsBarReference';
import { NavRailReference } from '@/components/design-system/NavRailReference';
import { TwoSegmentButtonReference } from '@/components/design-system/TwoSegmentButtonReference';
import { WindowCornerReference } from '@/components/design-system/WindowCornerReference';
import { AllowanceRingReference } from '@/components/design-system/AllowanceRingReference';
import { HereMarkReference } from '@/components/design-system/HereMarkReference';
import { UsageReportReference } from '@/components/design-system/UsageReportReference';
import { DownloadRowReference } from '@/components/design-system/DownloadRowReference';
import { DownloadsCircleReference } from '@/components/design-system/DownloadsCircleReference';
import { SegmentedBarReference } from '@/components/design-system/SegmentedBarReference';
import { SurfaceAppBarReference } from '@/components/design-system/SurfaceAppBarReference';
import { HistoryControlsReference } from '@/components/design-system/HistoryControlsReference';
import { RichListReferences } from '@/components/design-system/RichListReferences';
import { PromptChipsReference } from '@/components/design-system/PromptChipsReference';
import { MissingChipReference } from '@/components/design-system/MissingChipReference';

type ReferenceDefinition = {
  id: string;
  label: string;
  description: string;
  Component: ComponentType;
};

const LONG_ENDPOINT = 'Silver Siren local endpoint — 131,072-token creative-writing profile';
const REFERENCE_COLOR = '#d4a24c';
const MARKDOWN_VOCABULARY = plainVocabulary();
const MARKDOWN_EXAMPLE = `# The Night Glass

The bell above the **old observatory** rings once at midnight. Its keeper has not answered in three days, but a warm light still moves behind the highest window.

Read the [old observatory](https://example.com/observatory) ledger before you cross the salt marsh. The last entry warns that *reflections remember more than faces*.

## What the traveler knows

- The eastern stair is flooded.
- A brass key hangs in the keeper's room.
- The lens turns toward the sea when no one is watching.

> Bring no mirror past the third landing.

## Field checklist

- [x] Pack lamp oil
- [ ] Find the keeper
- [ ] Record the lens alignment

| Watch | Tide | Signal |
| --- | --- | --- |
| First | Rising | One blue flare |
| Second | High | Three white flares |
| Third | Falling | No light; leave immediately |

Use \`/listen\` at the sealed door, then note any reply in the margin.`;

function LiveSample({ source }: { source: SettingsSource }) {
  const selectedFont = FONT_OPTIONS.find((option) => option.value === source.fontFamily)?.stack;
  const previewFont = selectedFont ? `${selectedFont}, ${SYSTEM_FONT_STACK}` : SYSTEM_FONT_STACK;

  return (
    <Card role="region" aria-labelledby="live-sample-title">
      <CardHeader>
        <CardTitle id="live-sample-title" className="text-heading">Live Sample</CardTitle>
        <CardDescription>Shows the selected theme, theme color and font</CardDescription>
      </CardHeader>
      <CardContent>
        <div
          data-theme={source.themeColor}
          data-reference-theme={source.resolvedTheme}
          className={`${source.resolvedTheme} rounded-md border border-border bg-background p-4 text-foreground`}
          style={{ fontFamily: previewFont, fontSizeAdjust: String(fontSizeAdjust(source.fontFamily)) }}
        >
          <p className="text-label font-semibold">The lanterns wake along the harbor.</p>
          <Hint>Shows a help line in the selected theme and font</Hint>
        </div>
      </CardContent>
    </Card>
  );
}

function StateReference() {
  const [contextWindow, setContextWindow] = useState('131072');
  const invalidContext = Number(contextWindow) > 65536;
  const [modelName, setModelName] = useState('Silver Siren 12B');
  const [paragraphLimit, setParagraphLimit] = useState<ParagraphLimit>('auto');
  const [priority, setPriority] = useState(0.5);
  const [dialogueColor, setDialogueColor] = useState(REFERENCE_COLOR);

  return (
    <Card role="region" aria-labelledby="control-states-title">
      <CardHeader>
        <CardTitle id="control-states-title" className="text-heading">Control States</CardTitle>
        <CardDescription>Shows each control state on a sample settings row</CardDescription>
      </CardHeader>
      <CardContent>
        <Section title="Reference States">
          <Row htmlFor="reference-model-name" {...rowCopy('modelName')}>
            <Input id="reference-model-name" value={modelName} onChange={(event) => setModelName(event.target.value)} />
          </Row>
          <Row top {...optionRowCopy('paragraphLimit', settingsOptions().paragraphLimit.find((option) => option.value === paragraphLimit))}>
            <OptionSwitcher
              ariaLabel="Paragraph Limit"
              value={paragraphLimit}
              onChange={setParagraphLimit}
              options={settingsOptions().paragraphLimit}
            />
          </Row>
          <Row {...rowCopy('diaryPriority')}>
            <PrioritySlider kind="diaryEntries" label={settingsCopy().diaryPriority.label} limit={5} share={priority} onRelease={setPriority} />
          </Row>
          <Row label="Color" htmlFor="reference-color" hint="Accepts 6-digit hex values only">
            <ColorPicker
              id="reference-color"
              value={dialogueColor}
              onChange={setDialogueColor}
              onReset={() => setDialogueColor(REFERENCE_COLOR)}
              resetLabel="Reset to Theme"
            />
          </Row>
          <Row label="Keyboard Focus" hint="Uses the selected theme color for the focus ring">
            <Button autoFocus variant="outline">Focused Action</Button>
          </Row>
          <Row label="Unavailable Option" muted>
            <label htmlFor="reference-disabled" className="flex items-center gap-2">
              <Checkbox id="reference-disabled" aria-label="Scene Images" checked disabled />
              <Hint as="span">Needs an image endpoint</Hint>
            </label>
          </Row>
          <Row top label="Context Window" htmlFor="reference-context-window">
            <div className="space-y-1">
              <Input
                id="reference-context-window"
                value={contextWindow}
                onChange={(event) => setContextWindow(event.target.value)}
                aria-invalid={invalidContext}
                aria-describedby="reference-context-error"
                className={invalidContext ? 'border-destructive' : undefined}
              />
              {invalidContext && (
                <FieldError id="reference-context-error">This value is over 65,536 tokens. Enter 65,536 or less.</FieldError>
              )}
            </div>
          </Row>
          <Row label="Endpoint Profile" hint="Shortens a long name to fit one line">
            <Select value={LONG_ENDPOINT} onValueChange={() => {}}>
              <SelectTrigger aria-label="Endpoint Profile" title={LONG_ENDPOINT}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={LONG_ENDPOINT}>{LONG_ENDPOINT}</SelectItem>
              </SelectContent>
            </Select>
          </Row>
        </Section>
      </CardContent>
    </Card>
  );
}

function SettingsReference() {
  const [status, setStatus] = useState('The reference has not skipped an effect yet.');
  const source = useLocalSettingsSource(setStatus);
  const [mode, setMode] = useState<SettingsMode>('advanced');
  const nativeReasoningRuledOut = reasoningRuledOut(source.reasoningCapability);
  const hasHiddenValues = mode === 'simple' && settingsUseAdvancedValues(sectionHiddenFields(source));

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Meta role="status" aria-live="polite" className="min-w-0 flex-1">{status}</Meta>
        <ModeSelect
          mode={mode}
          onModeChange={setMode}
          descriptions={SETTINGS_MODE_DESCRIPTIONS}
          hiddenNotice={hasHiddenValues ? SETTINGS_HIDDEN_NOTICE : undefined}
          size="sm"
          aria-label="Settings Mode"
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="display-reference-title">
          <CardHeader>
            <CardTitle id="display-reference-title" className="text-heading">Display Reference</CardTitle>
            <CardDescription>Shows the production Display section with local values</CardDescription>
          </CardHeader>
          <CardContent>
            <DisplaySettingsSection source={source} mode={mode} />
          </CardContent>
        </Card>
        <Card role="region" aria-labelledby="output-reference-title">
          <CardHeader>
            <CardTitle id="output-reference-title" className="text-heading">Output Reference</CardTitle>
            <CardDescription>Shows the production Output section with local values</CardDescription>
          </CardHeader>
          <CardContent>
            <OutputSettingsSection source={source} mode={mode} nativeReasoningRuledOut={nativeReasoningRuledOut} />
          </CardContent>
        </Card>
      </div>
      <LiveSample source={source} />
      <StateReference />
    </div>
  );
}

function MarkdownReference() {
  const [content, setContent] = useState(MARKDOWN_EXAMPLE);

  return (
    <Card role="region" aria-labelledby="markdown-reference-title">
      <CardHeader>
        <CardTitle id="markdown-reference-title" className="text-heading">Markdown Editing Reference</CardTitle>
        <CardDescription>
          Shows the World Introduction field with Markdown formatting
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PromptField
          value={content}
          onChange={setContent}
          vocabulary={MARKDOWN_VOCABULARY}
          markdown
          label="World Introduction"
          ariaLabel="World Introduction"
          className="h-[30rem] max-h-[70dvh]"
        />
      </CardContent>
    </Card>
  );
}

/** Add later approved references here; the shell and responsive navigation need no redesign. */
const DESIGN_SYSTEM_REFERENCES: readonly ReferenceDefinition[] = [
  {
    id: 'settings',
    label: 'Settings',
    description: 'Display and Output composition',
    Component: SettingsReference,
  },
  {
    id: 'markdown',
    label: 'Markdown',
    description: 'Compact long-form editing',
    Component: MarkdownReference,
  },
  {
    id: 'prompt-chips',
    label: 'Prompt Chips',
    description: 'Inline conditional text and chip editing',
    Component: PromptChipsReference,
  },
  {
    id: 'missing-chip',
    label: 'Missing Chip',
    description: 'Warning that adds a missing chip',
    Component: MissingChipReference,
  },
  {
    id: 'community-cards',
    label: 'Community Cards',
    description: 'Image-led creation listings',
    Component: CommunityCardReference,
  },
  {
    id: 'find-bar',
    label: 'Find',
    description: 'Compact editor search and replacement',
    Component: FindBarReference,
  },
  {
    id: 'request-line',
    label: 'Request Line',
    description: 'One AI request: what it sent and how the reply went',
    Component: RequestLineReference,
  },
  {
    id: 'search-field',
    label: 'Search Field',
    description: 'Search icon, text box, and a Clear Search X',
    Component: SearchFieldReference,
  },
  {
    id: 'code-templates',
    label: 'Code Templates',
    description: 'Selection, parameters, validation, and generated code',
    Component: CodeTemplatesReference,
  },
  {
    id: 'locations',
    label: 'Locations',
    description: 'Bounded spatial editing',
    Component: LocationsCanvasReference,
  },
  {
    id: 'context-menu',
    label: 'Context Menu',
    description: 'Grouped library tile actions and item detail lines',
    Component: ContextMenuReferences,
  },
  {
    id: 'rich-lists',
    label: 'Rich Lists',
    description: 'Editor and Save/Load list composition',
    Component: RichListReferences,
  },
  {
    id: 'footer-actions',
    label: 'Footer Actions',
    description: 'Negative and affirmative dialog actions',
    Component: FooterActionOrderReference,
  },
  {
    id: 'entity-popup',
    label: 'Entity Popup',
    description: 'Picture beside the text on large screens',
    Component: EntityPopupReference,
  },
  {
    id: 'panel-tabs',
    label: 'Panel Tabs',
    description: 'Editor detail panel tab strips',
    Component: PanelTabStripReference,
  },
  {
    id: 'sections-bar',
    label: 'Sections Bar',
    description: 'Grouped tabs behind one bar on mobile',
    Component: SectionsBarReference,
  },
  {
    id: 'nav-rail',
    label: 'Nav Rail',
    description: 'Grouped tabs on a collapsible rail inside the surface',
    Component: NavRailReference,
  },
  {
    id: 'two-segment-button',
    label: 'Two-Segment Button',
    description: 'Two related actions as one round pill',
    Component: TwoSegmentButtonReference,
  },
  {
    id: 'window-corner',
    label: 'Window Corner',
    description: 'The corner gradient and window button dimming',
    Component: WindowCornerReference,
  },
  {
    id: 'allowance-ring',
    label: 'Allowance Ring',
    description: 'A filling ring beside Send, and its breakdown bars',
    Component: AllowanceRingReference,
  },
  {
    id: 'here-mark',
    label: 'Here Mark',
    description: 'A pin on the routine parts that name this location',
    Component: HereMarkReference,
  },
  {
    id: 'usage-report',
    label: 'Usage Report',
    description: 'Section tabs, figure tiles, a day chart, ranked bars and their tables',
    Component: UsageReportReference,
  },
  {
    id: 'segmented-bar',
    label: 'Segmented Bar',
    description: 'Parts of one whole on a flat track, with marks and a legend',
    Component: SegmentedBarReference,
  },
  {
    id: 'download-row',
    label: 'Download Row',
    description: 'A download’s state, size, and its two held buttons',
    Component: DownloadRowReference,
  },
  {
    id: 'downloads-circle',
    label: 'Downloads Circle',
    description: 'A progress ring that comes and goes beside held buttons',
    Component: DownloadsCircleReference,
  },
  {
    id: 'surface-app-bar',
    label: 'Surface App Bar',
    description: 'A surface-wide top row with its tools on the center line',
    Component: SurfaceAppBarReference,
  },
  {
    id: 'history-controls',
    label: 'History Controls',
    description: 'A split Undo, Redo and History pill, and its mobile icon',
    Component: HistoryControlsReference,
  },
  {
    id: 'prompt-navigation',
    label: 'Prompt Navigation',
    description: 'Nested prompt selection and independent scrolling',
    Component: PromptNavigationReference,
  },
  {
    id: 'request-anatomy',
    label: 'Request Anatomy',
    description: 'A request’s messages and JSON shape, alone and around a field',
    Component: RequestAnatomyReference,
  },
  {
    id: 'narration-turn',
    label: 'Narration Turn',
    description: 'Turn Card, Scene Plate, and choice rows',
    Component: NarrationTurnReference,
  },
  {
    id: 'speaker-quotes',
    label: 'Speaker Quote Colors',
    description: 'Each speaker’s quotes in their own palette color',
    Component: SpeakerQuotesReference,
  },
  {
    id: 'dot-grid',
    label: 'Dot Grid',
    description: 'One color from a grid of dots, with a sample line',
    Component: DotGridReference,
  },
  {
    id: 'mention-cards',
    label: 'Mention Cards',
    description: 'A card for whoever a name or quote in narration refers to',
    Component: MentionCardsReference,
  },
  {
    id: 'prompt-line',
    label: 'Inline Prompt Line',
    description: 'A script’s question or message in the turn column',
    Component: ScriptPromptLineReference,
  },
  {
    id: 'inline-script-image',
    label: 'Inline Script Image',
    description: 'A shown image in the narration: block, left and right, in three sizes',
    Component: InlineScriptImageReference,
  },
  {
    id: 'status-strip',
    label: 'Request Status Strip',
    description: 'The running request’s row, over the narration',
    Component: RequestStatusStripReference,
  },
  {
    id: 'owner-flyouts',
    label: 'Owner Flyouts',
    description: 'Drill-down entity pickers in a menu and on a button',
    Component: OwnerFlyoutReference,
  },
  {
    id: 'breadcrumb-picker',
    label: 'Breadcrumb Picker',
    description: 'Searchable single-select popover over world content',
    Component: BreadcrumbPickerReference,
  },
  {
    id: 'icon-grid-picker',
    label: 'Icon Grid Picker',
    description: 'Searchable popover grid of item icons',
    Component: ItemIconPickerReference,
  },
  {
    id: 'travel-hints',
    label: 'Travel Hints',
    description: 'Two Travel Hint boxes joined by a link toggle',
    Component: TravelHintPairReference,
  },
  {
    id: 'connection-widget',
    label: 'Connection Widget',
    description: 'Travel, Distance and Travel Hints for one Connection, with the distance mark',
    Component: ConnectionFieldsReference,
  },
  {
    id: 'requirements',
    label: 'Requirements',
    description: 'Requirements read as sentences, with what an empty list means beside the add control',
    Component: RequirementsReference,
  },
  {
    id: 'routine-sentences',
    label: 'Routine Sentences',
    description: 'A schedule read as sentences whose parts open their own editors',
    Component: RoutineSentenceReference,
  },
  {
    id: 'modifier-sentences',
    label: 'Modifier Sentences',
    description: 'An item’s Modifiers and a Skill’s results read as sentences, with amounts and powers that grow with stats',
    Component: ModifierSentencesReference,
  },
  {
    id: 'quiet-trash-button',
    label: 'Quiet Trash Button',
    description: 'A row’s delete control with no outline, whose icon turns destructive on hover',
    Component: QuietTrashButtonReference,
  },
  {
    id: 'formaquestion',
    label: 'Formaquestion',
    description: 'Help tab, floating window, search results, and reader',
    Component: FormaquestionReference,
  },
  {
    id: 'filter-row',
    label: 'Filter Row',
    description: 'Search, the main filters, and a Filters popover',
    Component: FeedbackFilterRowReference,
  },
  {
    id: 'supporter-flair',
    label: 'Supporter Flair',
    description: 'Tier colors, badges, names, and Profile Image rings',
    Component: SupporterFlairReference,
  },
  {
    id: 'patreon-mark',
    label: 'Patreon Mark',
    description: 'The Patreon heart on every item that comes with Patreon support',
    Component: PatreonMarkReference,
  },
  {
    id: 'preset-header',
    label: 'Preset Header',
    description: 'Preset select, actions, reachability, and Reset and Compare',
    Component: PresetHeaderReference,
  },
  {
    id: 'setup-window',
    label: 'Setup Window',
    description: 'One question per step over a full-screen world image',
    Component: SetupWindowReference,
  },
  {
    id: 'landing-pulse',
    label: 'Landing Pulse',
    description: 'One ring pulse on the target row of a Take Me There link',
    Component: LandingPulseReference,
  },
  {
    id: 'panel-crash-card',
    label: 'Panel Crash Card',
    description: 'The card a crashed editor panel shows in its own place',
    Component: PanelCrashCardReference,
  },
  {
    id: 'chip-options',
    label: 'Chip Options',
    description: 'Chip settings in a centered dialog, with a live sample of what the chip sends',
    Component: ChipOptionsReference,
  },
  {
    id: 'code-card',
    label: 'Code Hover Card',
    description: 'The card a code editor shows for a name, and its Find All Uses list',
    Component: CodeCardReference,
  },
  {
    id: 'variable-menu',
    label: 'Variable Menu Rows',
    description: 'The code Variable menu’s rows: type, read-only mark and method',
    Component: VariableMenuReference,
  },
  {
    id: 'you-mark',
    label: 'You Pill',
    description: 'The mark after the played persona’s name, on a plain row and a selected row',
    Component: YouMarkReference,
  },
  {
    id: 'segmented-multi-select',
    label: 'Segmented Multi-Select',
    description: 'A segmented control where each option turns on by itself, as the time chip uses',
    Component: SegmentedMultiSelectReference,
  },
  {
    id: 'collapsing-segmented',
    label: 'Collapsing Segmented',
    description: 'A pick-one segmented control that shows the other options as icons when its labels don’t fit',
    Component: CollapsingSegmentedReference,
  },
  {
    id: 'inventory-tab',
    label: 'Inventory Tab',
    description: 'The Status panel’s slots and carried items, and its tab strip at narrow widths',
    Component: InventoryTabReference,
  },
  {
    id: 'body-layout',
    label: 'Body Layout',
    description: 'A figure with movable, sizable boxes beside the rows they belong to',
    Component: BodyLayoutReference,
  },
  {
    id: 'modifier-display',
    label: 'Modifier Display',
    description: 'What acts on a stat, trait or Body, the Effects tab, and the callout when something applies',
    Component: ModifierDisplayReference,
  },
  {
    id: 'paired-tiles',
    label: 'Paired Tiles',
    description: 'What’s New highlights: big changes with an accent edge and icon, each beside a related change',
    Component: WhatsNewTilesReference,
  },
  {
    id: 'translation-notice',
    label: 'New-Translation Notice',
    description: 'The one-time main menu card for a language people have reviewed under half of',
    Component: TranslationNoticeReference,
  },
];

export function DesignSystemShowcase() {
  const route = useDevRoute();
  const [activeReference, setActiveReference] = useState(DESIGN_SYSTEM_REFERENCES[0].id);
  useEffect(() => {
    if (route?.modal === 'designSystem' && DESIGN_SYSTEM_REFERENCES.some((reference) => reference.id === route.tab)) {
      setActiveReference(route.tab!);
    }
  }, [route]);

  return (
    // Radix pins the root's position inline, so the fixed frame is a wrapper.
    <div className="fixed inset-0 bg-background text-foreground">
      <ScrollArea className="h-full" viewportProps={{ 'data-design-system-showcase': '' }}>
        <main className="mx-auto grid max-w-7xl gap-6 p-4 sm:p-8">
          <header className="grid gap-3 border-b border-border pb-6 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-2">
              <Meta className="inline-flex items-center gap-1.5 uppercase tracking-wider">
                <MonitorCog className="h-3.5 w-3.5" /> Development Reference
              </Meta>
              <h1 className="text-display font-semibold">Formamorph Design System</h1>
              <Hint className="max-w-3xl">
                Select a reference
              </Hint>
            </div>
            <div className="flex items-center gap-2 text-meta text-muted-foreground">
              <BookOpen className="h-4 w-4" /> Guide: docs/Design-System.md
            </div>
          </header>

          <Tabs value={activeReference} onValueChange={setActiveReference}>
            <TabsList
              aria-label="Design References"
              className="grid h-auto w-full"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(8rem, 1fr))' }}
            >
              {DESIGN_SYSTEM_REFERENCES.map((reference) => (
                <TabsTrigger key={reference.id} value={reference.id} className="min-h-10 min-w-0 whitespace-normal px-2 text-center">{reference.label}</TabsTrigger>
              ))}
            </TabsList>
            {DESIGN_SYSTEM_REFERENCES.map(({ id, label, description, Component }) => (
              <TabsContent key={id} value={id} className="grid gap-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-title font-semibold">{label} pattern</h2>
                  <Meta>{description}</Meta>
                </div>
                <Component />
              </TabsContent>
            ))}
          </Tabs>
        </main>
      </ScrollArea>
    </div>
  );
}

export default DesignSystemShowcase;
