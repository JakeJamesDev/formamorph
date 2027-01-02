import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { slicesToRead, useAuthoredWorld, useAuthoredWorldPick, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { useSettings } from '@/contexts/SettingsContext';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronRight } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PanelTabContent, PanelTabs, type PanelTab } from "@/components/ui/panel-tabs";
import PromptField from "@/components/prompt/PromptField";
import PlaceholderField from "@/components/prompt/PlaceholderField";
import { MissingEffectsChipNotice } from "@/components/prompt/MissingChipNotice";
import { missingEffectsChips } from "@/lib/missingEffectsChips";
import { plainVocabulary } from "@/lib/chipVocabulary";
import { PROMPT_KIND_VARIABLES, variableForToken } from "@/lib/promptVariables";
import { authoredChipScene } from "@/lib/chipValues/authoredScene";
import { resolveEntityText, resolvePlaceholders, type PlaceholderMode } from "@/lib/placeholders";
import { worldPreviewTurn } from "@/lib/worldPreviewTurn";
import { cancelEditorReveals, revealEditorChip } from "@/lib/editorFieldFocus";
import { WorldPromptAnatomy } from "./WorldPromptAnatomy";
import { chipValues } from "@/lib/chipValues/chipValues";
import { composePreviewValues, languagePreviewValue } from "@/lib/previewValuePool";
import { layerValues, omitValues } from "@/lib/promptValues";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Hint } from "@/components/ui/typography";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { HintInfo } from "@/components/SettingsRows";
import {
  clearWorldPromptOverride, hasWorldPrompt, setWorldPromptOverride, storedWorldPrompt, worldPromptEnabled,
  SHIPPED_PROMPT_DEFAULTS, WORLD_PROMPT_KINDS, type WorldPromptKind,
} from "@/lib/worldPrompt";
import { WORLD_ANATOMY_ROUTES, type OverviewPanelTab, type OverviewPlace } from '@/views/overviewPanelTabs';
import { useDevRoute } from '@/lib/devRouter';
import type { FieldReveal } from '@/views/useHistoryReveal';
import { overviewFocus } from '@/lib/formaquestion/sharedFocus';
import { fieldFrame, fieldPath } from '@/lib/historyField';
import type { FocusFieldHint, PlaceholderRolls } from "@/types";

/** Which preset field each kind replaces, and which chip palette that prompt is written against. */
const PROMPT_KIND_VARIABLE_KEY = {
  // eslint-disable-next-line no-restricted-syntax -- chip palette keys, not text
  narration: 'narration', choices: 'choices', statUpdates: 'statupdates',
} as const;

/** Whether the shown prompt reaches the player, and what stops it. */
type PromptStatus = 'used' | 'unchecked' | 'blank' | 'unwritten';

/** The status line under a prompt panel. */
function promptStatusText(status: PromptStatus): string {
  switch (status) {
    case 'used': return i18n.t(($) => $.editor.worldDetailsManager.status.used);
    case 'unchecked': return i18n.t(($) => $.editor.worldDetailsManager.status.unchecked);
    case 'blank': return i18n.t(($) => $.editor.worldDetailsManager.status.blank);
    case 'unwritten': return i18n.t(($) => $.editor.worldDetailsManager.status.unwritten);
  }
}

/** Each kind's own lines, so a language words every sentence whole. */
function kindLines(kind: WorldPromptKind) {
  switch (kind) {
    case 'narration': return {
      get name() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.narration.name); },
      get useToggle() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.narration.useToggle); },
      get heading() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.narration.heading); },
      get fieldLabel() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.narration.fieldLabel); },
      get discardTitle() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.narration.discardTitle); },
    };
    case 'choices': return {
      get name() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.choices.name); },
      get useToggle() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.choices.useToggle); },
      get heading() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.choices.heading); },
      get fieldLabel() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.choices.fieldLabel); },
      get discardTitle() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.choices.discardTitle); },
    };
    case 'statUpdates': return {
      get name() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.statUpdates.name); },
      get useToggle() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.statUpdates.useToggle); },
      get heading() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.statUpdates.heading); },
      get fieldLabel() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.statUpdates.fieldLabel); },
      get discardTitle() { return i18n.t(($) => $.editor.worldDetailsManager.kinds.statUpdates.discardTitle); },
    };
  }
}

/** The ⓘ behind the shown prompt. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const worldPromptInfo = (): string => i18n.t(($) => $.editor.worldDetailsManager.worldPromptInfo);

/** The status-and-Reset row under whichever panel is open. Reset appears only for text the author stored. */
const PanelFooter = ({ status, onReset }: { status: PromptStatus; onReset?: () => void }) => {
  const { t } = useTranslation('editor');
  return (
    <div className="flex min-h-9 items-start justify-between gap-2">
      <Hint>{promptStatusText(status)}</Hint>
      {onReset && (
        <Button variant="ghost" size="sm" className="shrink-0" onClick={onReset}>
          {t(($) => $.editor.worldDetailsManager.reset)}
        </Button>
      )}
    </div>
  );
};

/**
 * The system prompts this world supplies in place of the player's own: narration, choices, and stat
 * updates, one status row each above the selected prompt. A prompt opens on the active preset's prompt as
 * an unstored template, so an author edits something that works; the first edit is what stores it on the world, and Reset drops it back
 * to tracking the template. Only these three system prompts are replaceable; every other AI pass keeps
 * running on the player's own preset.
 */
// Chips a world alone cannot fill, in every variant; the sample turn supplies them.
// eslint-disable-next-line no-restricted-syntax -- chip tokens, not text
const SAMPLE_ONLY_CHIPS = new Set(['<NOTES>', '<TIME>']);

const promptSlices = slicesToRead('worldOverview', 'stats', 'statGroups', 'locations', 'connections', 'entities', 'traits', 'traitGroups', 'dictionaries', 'items', 'placements', 'slots', 'bodies', 'currencies', 'options', 'skills', 'effects');

const CustomPromptsSection = ({ kind, onKindChange }: {
  kind: WorldPromptKind;
  onKindChange: (kind: WorldPromptKind) => void;
}) => {
  const world = useAuthoredWorldPick(promptSlices)!;
  const { worldOverview } = world;
  const placeholders = useDerivedWorld('allPlaceholders');
  const { updateWorldOverview } = useWorldActions();
  const { t } = useTranslation('editor');
  const {
    paragraphLimit, maxTokens, markdownOutput, activeSectionStyle, limitActiveCharacters, activeCharacterLimit,
    language,
    systemPrompt: presetNarrationPrompt, choicesPrompt: presetChoicesPrompt,
    statUpdatesPrompt: presetStatUpdatesPrompt,
  } = useSettings();
  // The world being edited, previewed as its own opening scene — the author reads their entities and their
  // location, not a stand-in's. Tokens only a turn can fill (the action, the narration, who is speaking)
  // fall through to the shared samples, exactly as they do for a live game between turns.
  // One draw for each Placeholder, so the prompt, its chips and the JSON shape read alike. An edit elsewhere keeps it.
  const draws = useMemo(() => ({ placeholders, rolls: { world: {}, unique: {} } as Required<PlaceholderRolls> }), [placeholders]);
  const opening = useMemo(() => {
    const setRoll = (scope: PlaceholderMode, key: string, value: string) => { draws.rolls[scope][key] = value; };
    const options = { placeholders: draws.placeholders, rolls: draws.rolls, setRoll };
    const scene = authoredChipScene({ ...world, placeholders: draws.placeholders }, {
      resolve: (text) => resolvePlaceholders(text, options),
      resolveEntity: (entity, text) => resolveEntityText(entity, text, options),
    });
    return { scene, turn: worldPreviewTurn(world, scene) };
  }, [world, draws]);
  const previewValues = useMemo(
    () => {
      const authored = omitValues(chipValues(opening.scene), (key) => SAMPLE_ONLY_CHIPS.has(variableForToken(key)?.token ?? ''));
      return composePreviewValues(
        {
          paragraphLimit, maxTokens, markdownOutput, sectionStyle: activeSectionStyle,
          limitActiveCharacters, activeCharacterLimit, language,
        },
        authored,
        opening.turn,
      );
    },
    [
      paragraphLimit, maxTokens, markdownOutput, activeSectionStyle, limitActiveCharacters, activeCharacterLimit,
      language,
      opening,
    ],
  );
  const [view, setView] = useState<'prompt' | 'anatomy'>('prompt');
  const [revealChip, setRevealChip] = useState<string | null>(null);
  const devSubtab = useDevRoute()?.subtab;
  useEffect(() => {
    if (import.meta.env.DEV && devSubtab && devSubtab in WORLD_ANATOMY_ROUTES) setView('anatomy');
  }, [devSubtab]);
  // The chip is revealed once its editor is back on screen.
  useEffect(() => {
    if (!revealChip || view !== 'prompt') return;
    revealEditorChip(revealChip);
    setRevealChip(null);
  }, [revealChip, view]);
  // Its own effect: the one above re-runs as soon as it clears the chip, which would cancel the reveal.
  useEffect(() => cancelEditorReveals, []);
  const [resetKind, setResetKind] = useState<WorldPromptKind | null>(null);

  // The prompt each tab tracks: what the game would send right now, preset pins and all — not the shipped
  // default, which an author with an edited preset would not recognize as theirs.
  const presetPrompts: Record<WorldPromptKind, string> = {
    narration: presetNarrationPrompt,
    choices: presetChoicesPrompt,
    statUpdates: presetStatUpdatesPrompt,
  };

  // Off keeps the text and only clears the flag, so a stray click costs nothing.
  const write = (kind: WorldPromptKind, update: { text?: string; enabled?: boolean }) =>
    updateWorldOverview({ promptOverrides: setWorldPromptOverride(worldOverview.promptOverrides, kind, update) });

  const reset = () => {
    if (resetKind) {
      updateWorldOverview({ promptOverrides: clearWorldPromptOverride(worldOverview.promptOverrides, resetKind) });
    }
    setResetKind(null);
  };

  const stored = storedWorldPrompt(worldOverview, kind);
  const enabled = worldPromptEnabled(worldOverview, kind);
  const lines = kindLines(kind);
  // The choices prompt's language chip names itself in the directive, so its preview says
  // "choices" where the pool's default says "narration".
  const kindValues = kind === 'choices'
    ? layerValues(previewValues, languagePreviewValue('choices', language))
    : previewValues;
  const missingChips = kind === 'statUpdates' ? missingEffectsChips(worldOverview, world) : [];
  const status: PromptStatus = stored?.trim() ? (enabled ? 'used' : 'unchecked') : (enabled ? 'unwritten' : 'blank');
  // Play sends the preset's prompt for a blank one, and the world's placeholders resolved.
  const anatomyText = stored?.trim() ? opening.scene.resolve(stored) : undefined;

  return (
    <div className="space-y-2">
      <ul aria-label={t(($) => $.editor.worldDetailsManager.kindListLabel)} className="divide-y divide-border overflow-hidden rounded-md border border-border">
        {WORLD_PROMPT_KINDS.map((k) => {
          const rowLines = kindLines(k);
          const rowEnabled = worldPromptEnabled(worldOverview, k);
          const selected = k === kind;
          const custom = hasWorldPrompt(worldOverview, k);
          const status = custom ? t(($) => $.editor.worldDetailsManager.custom) : t(($) => $.editor.worldDetailsManager.default);
          return (
            <li key={k} className={cn('flex items-center', selected ? 'bg-accent' : 'hover:bg-accent/60')}>
              <span
                className="flex items-center pl-3"
                // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
                {...fieldFrame('prompts', k, 'enabled')}
              >
                <Checkbox
                  checked={rowEnabled}
                  aria-label={rowLines.useToggle}
                  onCheckedChange={(c) => write(k, { enabled: c === true })}
                />
              </span>
              <button
                type="button"
                aria-current={selected ? 'true' : undefined}
                aria-label={custom ? t(($) => $.editor.worldDetailsManager.rowCustom, { name: rowLines.name }) : t(($) => $.editor.worldDetailsManager.rowDefault, { name: rowLines.name })}
                onClick={() => onKindChange(k)}
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-2 py-2 pl-2 pr-3 text-left text-label outline-none',
                  'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  selected && 'font-medium',
                )}
              >
                <span className="flex-1 truncate">{rowLines.name}</span>
                <span className={cn('text-meta', custom ? 'text-foreground' : 'text-muted-foreground')}>{status}</span>
                <ChevronRight aria-hidden className={cn('h-4 w-4 shrink-0', !selected && 'invisible')} />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-2 pt-1">
        <p className="text-helper font-medium text-muted-foreground">{lines.heading}</p>
        <HintInfo field={lines.heading}>{worldPromptInfo()}</HintInfo>
      </div>
      <Tabs value={view} onValueChange={(v) => setView(v as 'prompt' | 'anatomy')}>
        <TabsList className="grid w-full grid-cols-2" aria-label={lines.heading}>
          <TabsTrigger value="prompt">{t(($) => $.editor.worldDetailsManager.promptView)}</TabsTrigger>
          <TabsTrigger value="anatomy">{t(($) => $.editor.worldDetailsManager.anatomyView)}</TabsTrigger>
        </TabsList>
        <TabsContent value="prompt" className="space-y-2">
          <PlaceholderField
            key={kind}
            historyField={fieldPath('prompts', kind)}
            value={stored ?? presetPrompts[kind]}
            // Storing on the first divergence is what keeps an untouched kind tracking the preset: a
            // world only carries a prompt its author actually wrote.
            onChange={(text) => {
              if (stored === undefined && text === presetPrompts[kind]) return;
              write(kind, { text, enabled });
            }}
            placeholders={placeholders}
            promptChips={{
              variables: PROMPT_KIND_VARIABLES[PROMPT_KIND_VARIABLE_KEY[kind]],
              previewValues: kindValues,
              sampleData: t(($) => $.editor.worldDetailsManager.sampleTurn),
            }}
            ariaLabel={lines.fieldLabel}
            resizable
            notice={missingChips.map((chip) => (
              <MissingEffectsChipNotice key={chip} chip={chip} shipped={SHIPPED_PROMPT_DEFAULTS.statUpdates} />
            ))}
          />
          <PanelFooter status={status} onReset={stored === undefined ? undefined : () => setResetKind(kind)} />
        </TabsContent>
        <TabsContent value="anatomy" className="space-y-2">
          <Hint>{promptStatusText(status)}</Hint>
          <WorldPromptAnatomy
            key={kind}
            kind={kind}
            text={anatomyText}
            values={kindValues}
            turn={opening.turn}
            onShowPrompt={(chip) => { setRevealChip(chip ?? null); setView('prompt'); }}
          />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={resetKind !== null}
        onOpenChange={(open) => { if (!open) setResetKind(null); }}
        title={kindLines(resetKind ?? 'narration').discardTitle}
        description={t(($) => $.editor.worldDetailsManager.discardDescription)}
        onConfirm={reset}
      />
    </div>
  );
};

/** The readme tab that shows each readme field, by its find-bar field key and its field identity alike. */
type ReadmeTab = 'introduction' | 'gameplay';
const readmeTabs: Partial<Record<string, ReadmeTab>> = { introReadme: 'introduction', readme: 'gameplay' };

/** The ⓘ behind the Readme. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const readmeInfo = (): string => i18n.t(($) => $.editor.worldDetailsManager.readmeInfo);

/**
 * The world's two readmes, one tab each. The player never sees them together: the Introduction opens over
 * the first enter-world setup screen and the Gameplay one on entering the game, so writing for a player
 * who has already built their character stays out of the pre-trait window.
 *
 * `focusField` is the search target the find bar just navigated to, and `fieldReveal` the field an undo or
 * redo returns to. Either is the only way to reach whichever readme isn't showing. Each arrives as a fresh
 * object per navigation, so a second visit to the same readme re-opens its tab after the author flipped away.
 */
const ReadmeSection = ({ focusField, fieldReveal }: {
  focusField?: FocusFieldHint | null;
  fieldReveal?: FieldReveal | null;
}) => {
  const { t } = useTranslation('editor');
  const worldOverview = useAuthoredWorld('worldOverview');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { updateWorldOverview } = useWorldActions();
  // Opens on the Introduction, except for a world that only has the older Gameplay readme — an author
  // whose readme is on the other tab would otherwise be met by an empty field where their text used to be.
  const [tab, setTab] = useState<ReadmeTab>(() =>
    !worldOverview.introReadme?.trim() && worldOverview.readme?.trim() ? 'gameplay' : 'introduction');

  useEffect(() => {
    const shows = readmeTabs[focusField?.fieldKey ?? ''];
    if (shows) setTab(shows);
  }, [focusField]);
  useEffect(() => {
    const shows = readmeTabs[fieldReveal?.field ?? ''];
    if (shows) setTab(shows);
  }, [fieldReveal]);

  return (
    <Tabs value={tab} onValueChange={(value) => setTab(value as ReadmeTab)} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <InfoLabel className="leading-none" field={t(($) => $.editor.worldDetailsManager.readme)} info={readmeInfo()} />
        <TabsList>
          <TabsTrigger value="introduction">{t(($) => $.editor.worldDetailsManager.introduction)}</TabsTrigger>
          <TabsTrigger value="gameplay">{t(($) => $.editor.worldDetailsManager.gameplay)}</TabsTrigger>
        </TabsList>
      </div>
      {/* Both are shown once a playthrough's rolls exist, so placeholders resolve in either. */}
      <TabsContent value="introduction" className="space-y-2">
        <PlaceholderField
          historyField="introReadme"
          value={worldOverview.introReadme ?? ''}
          onChange={(introReadme) => updateWorldOverview({ introReadme })}
          placeholders={placeholders}
          markdown
          ariaLabel={t(($) => $.editor.worldDetailsManager.introductionReadme)}
          resizable
        />
      </TabsContent>
      <TabsContent value="gameplay" className="space-y-2">
        <PlaceholderField
          // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
          historyField="readme"
          value={worldOverview.readme ?? ''}
          onChange={(readme) => updateWorldOverview({ readme })}
          placeholders={placeholders}
          markdown
          ariaLabel={t(($) => $.editor.worldDetailsManager.gameplayReadme)}
          resizable
        />
      </TabsContent>
    </Tabs>
  );
};

/** The ⓘ behind each Overview description: who reads it, and who never does. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const playerDescriptionInfo = (): string => i18n.t(($) => $.editor.worldDetailsManager.playerDescriptionInfo);
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const aiDescriptionInfo = (): string => i18n.t(($) => $.editor.worldDetailsManager.aiDescriptionInfo);

/** The Overview's right column: the world's descriptions and readme on Details, then its custom prompts
 *  on a tab of their own. The listing fields live in WorldOverviewManager (left column). */
const WorldDetailsManager = ({ focusField, fieldReveal, place, onPlaceChange, tabs }: {
  focusField?: FocusFieldHint | null;
  /** The field the latest undo or redo returns to. */
  fieldReveal?: FieldReveal | null;
  /** The shown tab and prompt kind, held by the editor, which also moves it for Find and undo. */
  place: OverviewPlace;
  onPlaceChange: Dispatch<SetStateAction<OverviewPlace>>;
  /** The tabs the editor mode offers. */
  tabs: readonly (PanelTab & { value: OverviewPanelTab })[];
}) => {
  const { t } = useTranslation('editor');
  const worldOverview = useAuthoredWorld('worldOverview');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { updateWorldOverview } = useWorldActions();
  // The description shows in the library, before a playthrough exists — so placeholders can never be rolled
  // for it. No chip family here: any `{{ph…}}` an old world carries stays inert text, exactly as it'd read.
  const plainVocab = useMemo(() => plainVocabulary(), []);
  return (
    <PanelTabs
      tabs={tabs}
      value={place.tab}
      onValueChange={(tab) => onPlaceChange((held) => ({ ...held, tab }))}
      stripLabel={t(($) => $.editor.worldDetailsManager.overviewFields)}
      surfaceTabs="worldEditorOverview"
      focus={overviewFocus(place.tab, place.kind, worldOverview)}
    >
      <PanelTabContent value="details">
        <PromptField
          label={t(($) => $.editor.worldDetailsManager.playerDescription)}
          // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
          historyField="description"
          info={<HintInfo field={t(($) => $.editor.worldDetailsManager.playerDescription)}>{playerDescriptionInfo()}</HintInfo>}
          value={worldOverview.description}
          onChange={(description) => updateWorldOverview({ description })}
          vocabulary={plainVocab}
          markdown
          resizable
        />

        <ReadmeSection focusField={focusField} fieldReveal={fieldReveal} />

        <PlaceholderField
          label={t(($) => $.editor.worldDetailsManager.aiDescription)}
          historyField="systemPrompt"
          info={<HintInfo field={t(($) => $.editor.worldDetailsManager.aiDescription)}>{aiDescriptionInfo()}</HintInfo>}
          value={worldOverview.systemPrompt || ''}
          onChange={(systemPrompt) => updateWorldOverview({ systemPrompt })}
          placeholders={placeholders}
          resizable
          tourAnchor="world-ai-description"
        />
      </PanelTabContent>
      <PanelTabContent value="prompts">
        <CustomPromptsSection kind={place.kind} onKindChange={(kind) => onPlaceChange((held) => ({ ...held, kind }))} />
      </PanelTabContent>
    </PanelTabs>
  );
};

export default WorldDetailsManager;
