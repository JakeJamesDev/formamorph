import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { changeModelUse, embeddingModelControls } from '@/lib/embeddingModelUse';
import { useRequestKey } from '@/lib/surface/useRequestKey';
import { useGameplay, usePlaythroughStore } from '@/contexts/GameplayContext';
import { useGameView, useGameViewSetter } from '@/contexts/useGameViewSlice';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { ClockWait } from './ClockWait';
import { useGameplayText, setGameplayText } from '@/lib/gameplayTextStore';
import { withoutTurnText } from '@/lib/turnTextEdits';
import { turnCardTriggers } from './MentionCards';
import type { LiveQuotes } from '@/lib/coref/streamingQuotes';
import type { SpeakerColors } from '@/lib/quoteSegments';
import { revealActive, revealAnimName, revealVars } from '@/lib/narrationRevealConfig';
import { usePlaceholderResolver } from '@/lib/usePlaceholderResolver';
import { useSettings } from '@/contexts/SettingsContext';
import { templateChipKeys } from '@/lib/promptTemplate';
import { useSentenceHighlight } from '@/lib/useSentenceHighlight';
import { usePresence } from '@/lib/usePresence';
import { numbered, type EntityPresence } from '@/lib/presence';
import { clearTurnDerived, parseTurnContent } from '@/lib/turnDigest';
import { narrationOf } from '@/lib/aiResponse';
import { usePlayAvatars } from '@/lib/usePlayAvatars';
import { useIsMobile } from '@/lib/useIsMobile';
import { traitOrderIndex, activeStatEnabled, refreshChosenTraits, statsOffFor } from '@/lib/traitEffects';
import { useViewedStatGatesOff } from '@/lib/useInPlayWorld';
import { listableGlobalTraits, ownerStatTraitSources, traitGateInput, type TraitWorld } from '@/lib/traitRuntime';
import { GLOBAL_STATS_HOLDER } from '@/lib/traitCopies';
import { useModifierBreakdowns } from './useModifierBreakdowns';
import { useStatCallouts } from './modifierCallouts';
import {
  activeOwnedTraitIds, ownerTraitTree, inSceneTraitTree, inPlayOwners, playerEntityIds, rowOwner, withOwnerNames, withStrangerNames,
} from '@/lib/ownedTraitsInPlay';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ReasoningBlock } from './ReasoningBlock';
import { ChatNarration, PLAYER_ACTION_BUBBLE, type ChatBubbleTurn, type ChatPlayerTurn } from './ChatNarration';
import { RequestStatusStrip } from './RequestStatusRow';
import { NARRATION_END_SPACE, NARRATION_FADE, NARRATION_FADE_UNDER_STRIP, useEdgeFades } from './narrationFade';
import { ChatChoices } from './ChatChoices';
import { ChoiceRows } from './ChoiceRows';
import { TurnCard } from './TurnCard';
import { ActionLine } from './ActionLine';
import { SentActions } from './ActionListTray';
import { StatsActions } from './StatsActions';
import { bubbleActions, choicesActions, playerBubbleActions, withEndpoints } from '@/lib/bubbleActions';
import { useEndpointTip, withEndpointLine } from '@/lib/useEndpointTip';
import { rewriteTurnAction } from '@/lib/turnHistory';
import { copyWithToast } from '@/lib/clipboard';
import { useLiveReasoning } from '@/lib/reasoningStreamStore';
import { useAutoGrowTextarea } from '@/lib/useAutoGrowTextarea';
import { useSlashCompletion } from '@/lib/useSlashCompletion';
import { SuggestionList } from '@/components/SuggestionList';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Send, RefreshCw, Loader2, Headphones, Square, ChevronUp, X, MoreHorizontal, Check, SlidersHorizontal } from "lucide-react";
import { WorldOptionsTab } from '@/components/game/WorldOptionsTab';
import { midGameOptions } from '@/lib/worldOptions';
import type { ValuedWorldOption, WorldOptionValueOf } from '@/types';
import type { StoryWidth } from "@/lib/gamePanelPrefs";
import { AvatarIcon, EffectIcon, ItemIcon, LocationIcon, StatIcon, TraitIcon } from '@/lib/elementIcons';
import { balanceRows } from '@/lib/currency';
import { InventoryTab } from './InventoryTab';
import { CollapsingTabsList } from '@/components/ui/collapsing-tabs-list';
import { useInventoryPanel, type InventoryPanelSettle } from './useInventoryPanel';
import { statEditHandler } from '@/lib/actionListHandlers';
import type { StatFacts } from '@/lib/actionList';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { pageTurnId, withoutAttachment, setTurnAttachments, turnAttachments } from '@/lib/actionAttachments';
import { useAttachmentIntake } from '@/lib/useAttachmentIntake';
import { useImageAttachments } from '@/lib/useImageAttachments';
import { AttachmentThumbs } from './AttachmentThumbs';
import { AttachImagesButton } from '@/components/AttachImagesButton';
import { ActionIcon } from "@/lib/actionIcons";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CONTINUE_CHOICE } from "@/lib/choices";
import { Progress } from "@/components/ui/progress";
import { Hint, Meta } from "@/components/ui/typography";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tip } from "@/components/ui/tooltip";
import { Pager } from "@/components/ui/pagination";
import { EntityVisual } from './EntityVisual';
import { EntityAvatar } from './EntityAvatar';
import { useEntityStatMorphs } from '@/lib/useEntityStatMorphs';
import { useEntityVisualPreference } from '@/lib/useEntityVisualPreference';
import { useEntityGallery } from '@/lib/useEntityGallery';
import TtsPlaybackBar from './TtsPlaybackBar';
import { MemoryPanel, type MemoriesRequest } from './MemoryPanel';
import { SceneImagePanel } from './SceneImagePanel';
import { ScenePlate } from './ScenePlate';
import { GAME_LEFT_PANEL_TABS, GAME_RIGHT_PANEL_TABS, LEFT_PANEL_TABS } from './panelTabs';
import { PanelRail, type PanelPlacement, type RailTab } from './PanelRail';
import { useDevRoute } from '@/lib/devRouter';
import type { TTSProgress } from './TTSModal';
import { ConfirmDialog } from '../ConfirmDialog';
import { HelpButton } from '../HelpButton';
import { AllowanceRing } from './AllowanceRing';
import { EditTextModal } from '../modals/EditTextModal';
import { visibleItemImage } from '@/lib/imageVisibility';
import { useViewedMediaOverrides } from '@/lib/useMediaOverrides';
import type { Entity, ItemInstance, PersonaRef, Stat, StatGroup, Trait } from '@/types';
import { gateStates } from '@/lib/traitGates';
import { worldEntitiesOf } from '@/lib/persona';
import type { TraitCascade } from './SetupTraitList';
import { absoluteLabel, clockLabel, daypartAt } from '@/lib/gameClock';
import { clockWeatherText, hasWeather, isDaylight } from '@/lib/weather';
import { skyWeatherIcon } from '@/components/weatherIcons';
import { usePlayOpening } from '@/lib/usePlayOpening';
import { logKind } from '@/lib/playLog';
import { cn } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";
import { useSlidePresence } from "@/lib/useSlidePresence";
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { LocationTabBody } from './LocationTabBody';
import { EntityListRow, EntityListSection } from './EntityListRow';
import { EntityEquipped } from './EntityEquipped';
import { EntityBodySource } from './EntityBodySource';
import { EffectsTab } from './modifiers/EffectsTab';
import { visibleWorn } from '@/lib/inventory';
import { TraitsTab } from './TraitsTab';
import { StatRow } from './StatRow';
import { rowDelta } from '@/lib/useStatDeltas';
import type { OwnerId } from '@/lib/scope';
import { StatGroupSections } from './StatGroupSections';
import { PanelOwnerCard } from './PanelOwnerCard';
import { statPanelLayout } from '@/lib/statGroupTree';
import { PersonaRow } from './PersonaRow';
import { YouMark } from './YouMark';
import { useNarrationLayout } from '@/lib/useNarrationLayout';
import { useStatsSnap } from '@/lib/useStatsSnap';
import type { StatPanelOption } from '@/lib/statPanelEntities';
import { useStatPanelEntity, type StatPanelOwner } from './useStatPanelEntity';

import { parseSavedReasoning } from '@/lib/savedReasoning';
import { scriptPrompts } from '@/lib/scriptPrompts';
import { liveTurnTells, NO_SHOWS, placeTells, type ScriptImageTell } from '@/lib/scriptTells';
import { TurnNarration } from './InlineNarration';
import { ScriptImagesAbove, ScriptPromptLine, ScriptTellLines } from './ScriptPromptLine';
import { shownTells } from './ScriptImage';
import { useMediaList } from '@/lib/useMediaList';
import { useCalendar, useCorrectedReadings, usePageWrites, usePlayPage, useViewAppliedTraitValues, useViewEntityFollowers, useViewEntityStatChanges, useViewLocationId, useViewStatChanges, useViewTurn, useViewed } from '@/contexts/usePlayView';
import { useStatDeltaBars } from '@/contexts/GameplayContext';

/** The Entity View slide, on the nav rail's curve. */
const ENTITY_VIEW_SLIDE_MS = 200;


const storyWidths: readonly StoryWidth[] = ['reading', 'fullHeight', 'full'];

function storyWidthLabel(t: TFunction<'play'>, width: StoryWidth): string {
  switch (width) {
    case 'reading': return t(($) => $.play.storyWidth.reading);
    case 'fullHeight': return t(($) => $.play.storyWidth.fullHeight);
    case 'full': return t(($) => $.play.storyWidth.full);
  }
}

/** What the entity view shows: an entity, or the played side when no entity is played. */
type EntityViewSubject = { kind: 'entity'; entity: Entity } | { kind: 'played' };

/** The id of the played side's visual source, which shows the played side's Avatar and nothing else. */
// eslint-disable-next-line no-restricted-syntax -- an entity id
const PLAYED_SIDE_ID = '__you';


export const LeftPanel = ({ rowStart, rowEnd, entities, onEntityClick, onStrangerClick, onRegenerateMemory, onRegenerateDiary, narrationPrompt, requestedTab, requestKey, initialTab, onTabChange, memoriesRequest, onMemoriesOpened, placement = 'docked' }: {
  /** Opens the Memory tab, then Memories on it; see `MemoryPanel`. */
  memoriesRequest?: MemoriesRequest | null;
  onMemoriesOpened?: () => void;
  /** `drawer`: fills the side's drawer instead of a quarter of the row. */
  placement?: PanelPlacement;
  /** The tab a fresh mount opens on when no request names one. */
  initialTab?: string;
  /** Each tab the panel shows, as it changes. */
  onTabChange?: (tab: string) => void;
  /** Landscape only: controls at the start of the top row. */
  rowStart?: React.ReactNode;
  /** Landscape only: controls beside the top row's Entity View toggle. */
  rowEnd?: React.ReactNode;
  entities: Entity[];
  /** A tab an outside request selects. */
  requestedTab?: string;
  /** Changes with each outside request, so a repeat request selects its tab again. */
  requestKey?: string;
  onEntityClick: (entityId: string) => void;
  /** A stranger's row opened: its entity id and the label the player sees. */
  onStrangerClick?: (entityId: string, label: string) => void;
  /** Re-run the digest prompt for one turn (Memory Manager's regenerate); owned by GameViewer. */
  onRegenerateMemory?: (turnId: string, signal: AbortSignal) => Promise<string | null | undefined>;
  onRegenerateDiary?: (turnId: string, name: string, signal: AbortSignal) => Promise<string | null | undefined>;
  /** The narration prompt this world actually sends: the world's own unless declined, else the preset's. */
  narrationPrompt: string;
}) => {
  const { t } = useTranslation('play');
  const placesNotes = templateChipKeys(narrationPrompt).has('<NOTES>');
  // The authored cast, separate from the `entities` prop (authored + runtime-discovered).
  // Resolved, not the authored context: a chip-bearing name compared against a resolved scene name would
  // read as a character the world never defined.
  const { entities: authoredEntities, persona } = useResolvedWorld();
  // The played entity heads the Entities tab in every scene; the scene parse never lists it.
  const personaEntity = persona?.entity;
  // Shared with the stat panel's entity picker.
  const { logsEndRef } = useGameplay();
  const setIsEditMode = useGameViewSetter('isEditMode');
  const selectedEntityId = useGameView('selectedEntityId');
  const setSelectedEntityId = useGameViewSetter('selectedEntityId');
  // Page-aware notes: live scratchpad on the current page, that turn's frozen notes on a past page (edit
  // routes to the right place). Notes stay editable on any page.
  const { viewNotes: playerNotes } = useViewTurn();
  const { setViewNotes: setPlayerNotes, setEntityHidden } = usePageWrites();
  // The viewed page's followers, so paging back shows that turn's scene.
  const entityFollowers = useViewEntityFollowers();
  const calendar = useCalendar();
  const logEntries = usePlaythroughSlice('logEntries');
  const isWaitingForAI = usePlaythroughSlice('isWaitingForAI');
  // Runtime-discovered cast: shown with a badge and removable, since the story invents these and an
  // occasional wrong guess (a place read as a person) needs a way out.
  const {
    discoveredEntities: setDiscoveredEntities,
    suppressedCharacterNames: setSuppressedCharacterNames,
    visibleEntities: setVisibleEntities,
  } = usePlaythroughStore().setters;
  // The discovered character awaiting delete confirmation, or null.
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);
  // Authored cast only — the panel receives authored + discovered together, and the two need telling
  // apart to decide what the player may remove.
  const authoredIds = new Set(authoredEntities.map((e) => e.id));
  const removeDiscovered = (name: string) => {
    // Suppression is what makes the deletion stick: without it the next turn naming them promotes
    // them straight back.
    setDiscoveredEntities((prev) => prev.filter((d) => d.entity.name !== name));
    setSuppressedCharacterNames((prev) => (prev.includes(name) ? prev : [...prev, name]));
    // Also drop them from the live scene list, or the row lingers as a dead, unopenable entry that
    // no longer resolves to any entity.
    setVisibleEntities((prev) => prev.filter((se) => se.name !== name));
    setPendingRemoval(null);
  };
  const avatars = usePlayAvatars();
  // The played side with no played entity: the legacy fallback's Avatar, shown through the You row.
  const youRow = !personaEntity && !!avatars.played;
  const showable = (entity: Entity | undefined): entity is Entity => !!entity && avatars.shows(entity);
  const { currentPage, isViewingPast } = usePlayPage();
  const { lookAround } = usePresence(isViewingPast ? currentPage : undefined);
  // A stranger shows its art under its label, as its popup does.
  const asSeen = (entity: Entity): Entity => {
    const label = lookAround.find((row) => row.entity.id === entity.id && !row.met)?.label;
    return label ? { ...entity, name: label, sound: undefined } : entity;
  };
  // First listed entity in Look Around with something to show.
  const firstShowable = lookAround.find((row) => (row.met || row.label) && showable(row.entity))?.entity;
  const isMobile = useIsMobile();
  const [showEntityView, setShowEntityView] = React.useState(true);
  const reducedMotion = usePrefersReducedMotion();
  const entityViewSlide = useSlidePresence(showEntityView, ENTITY_VIEW_SLIDE_MS, reducedMotion);
  // eslint-disable-next-line i18next/no-literal-string -- a CSS transition
  const slideTransition = (property: string) => (reducedMotion ? 'none' : `${property} ${ENTITY_VIEW_SLIDE_MS}ms cubic-bezier(0.2, 0, 0, 1)`);
  // eslint-disable-next-line i18next/no-literal-string -- tab ids
  const [leftTab, setLeftTab] = React.useState(requestedTab ?? initialTab ?? (isMobile ? "model" : "notes"));
  const landingKey = useRequestKey(requestKey);
  React.useEffect(() => { if (requestedTab) setLeftTab(requestedTab); }, [requestedTab, landingKey]);
  // Memories opens from inside the Memory tab, so the tab comes first; MemoryPanel then opens it.
  // eslint-disable-next-line i18next/no-literal-string -- a tab id
  React.useEffect(() => { if (memoriesRequest) setLeftTab('memory'); }, [memoriesRequest]);
  React.useEffect(() => { onTabChange?.(leftTab); }, [leftTab, onTabChange]);

  // The shared pick when it has something to show, else the played entity, else the first showable scene
  // entity. The stat panel's (None) and a pick with nothing to show both leave the view on that fallback.
  const pickedEntity = [...entities, ...(personaEntity ? [personaEntity] : [])].find((e) => e.id === selectedEntityId);
  const entityViewPick = (showable(pickedEntity) ? pickedEntity : undefined) ?? (showable(personaEntity) ? personaEntity : undefined);
  const entityViewSubject: EntityViewSubject | undefined = entityViewPick ? { kind: 'entity', entity: asSeen(entityViewPick) }
    : youRow ? { kind: 'played' }
    : firstShowable && { kind: 'entity', entity: asSeen(firstShowable) };
  const entityViewEntity = entityViewSubject?.kind === 'entity' ? entityViewSubject.entity : undefined;
  const entityViewSource = entityViewSubject && (entityViewEntity ?? { id: PLAYED_SIDE_ID, name: t(($) => $.play.you) });
  const entityViewPreference = useEntityVisualPreference(entityViewEntity?.id);
  const entityViewGallery = useEntityGallery(entityViewSource);
  const entityViewPlayed = !entityViewEntity || avatars.isPlayed(entityViewEntity);
  const entityViewMorphs = useEntityStatMorphs(entityViewSource, entityViewPlayed);
  const entityViewAvatar = entityViewSubject && (entityViewEntity ? avatars.sourceOf(entityViewEntity) : avatars.played);

  // The highlighted row: a pick still listed here, else whoever the view falls back to, else with no pick the
  // entity the right panel falls back to.
  const selectedRowId = selectedEntityId && (selectedEntityId === personaEntity?.id || lookAround.some((row) => row.entity.id === selectedEntityId))
    ? selectedEntityId
    : entityViewEntity?.id ?? (selectedEntityId === undefined ? lookAround.find((row) => row.inScene && row.met)?.entity.id : undefined);

  // Clicking an entity selects it, which moves the view when it has something to show and the stat panel when
  // it is listed there. The popup opens on mobile, and in landscape on the row already selected. A
  // stranger opens its reduced popup instead of the detail popup, which would spoil the name the scene withholds.
  const handleLookAroundClick = (row: EntityPresence) => {
    const label = row.label;
    if (!row.met) {
      if (label) openEntity(row.entity, () => onStrangerClick?.(row.entity.id, label));
      return;
    }
    openEntity(row.entity, () => onEntityClick(row.entity.name));
  };

  const openEntity = (match: Entity, openPopup: () => void) => {
    const selects = isMobile || match.id !== selectedRowId;
    if (selects) setSelectedEntityId(match.id);
    if (isMobile || !selects) openPopup();
  };

  const inSceneRows = lookAround.filter((row) => row.inScene);
  const alsoHereRows = lookAround.filter((row) => !row.inScene);
  const lookAroundRow = (row: EntityPresence) => {
    const following = entityFollowers.includes(row.entity.id);
    return <EntityListRow
      key={row.entity.id}
      label={row.label ?? ''}
      following={following}
      hidden={row.hidden}
      hideLocked={isWaitingForAI}
      selected={row.entity.id === selectedRowId}
      onClick={() => handleLookAroundClick(row)}
      // Runtime characters are the story's; authored ones belong to the world and never delete from play.
      onRemove={row.met && !authoredIds.has(row.entity.id) ? () => setPendingRemoval(row.entity.name) : undefined}
      onToggleHidden={row.inScene || following || isViewingPast ? undefined : () => setEntityHidden(row.entity.id, !row.hidden)}
    />;
  };

  // In landscape the view lives on top, not in a tab; leave the "model" tab.
  React.useEffect(() => {
    // eslint-disable-next-line i18next/no-literal-string -- a tab id
    if (!isMobile && leftTab === "model") setLeftTab("notes");
  }, [isMobile, leftTab]);

  // DEV-only: land on a side-panel tab in one goto (`#dev?view=gameViewer&tab=memory`).
  const devRoute = useDevRoute();
  React.useEffect(() => {
    if (!import.meta.env.DEV) return;
    // GameViewer routes `memoryManager` through `memoriesRequest`.
    if (devRoute?.modal === 'memoryManager') return;
    // The narration editor is otherwise only reachable mid-game, behind a played turn.
    if (devRoute?.modal === 'editText') {
      setIsEditMode(true);
      return;
    }
    if (!devRoute?.modal && devRoute?.tab && (GAME_LEFT_PANEL_TABS as readonly string[]).includes(devRoute.tab)) {
      setLeftTab(devRoute.tab);
    }
  }, [devRoute?.modal, devRoute?.tab, setIsEditMode]);

  const entityView = entityViewSource ? (
    // Mobile: fill the whole panel. Landscape: a fixed 1.2 aspect box sitting atop the panel.
    <div className={isMobile ? "relative w-full h-full" : "w-full relative"} style={isMobile ? undefined : { paddingTop: '120%' }}>
      <div className="absolute top-0 left-0 w-full h-full flex items-center justify-center">
        <EntityVisual
          key={entityViewSource.id}
          entity={entityViewSource}
          images={entityViewGallery.images}
          avatar={entityViewAvatar && (
            <EntityAvatar
              entity={entityViewSource}
              source={entityViewAvatar}
              played={entityViewPlayed}
              resolving={avatars.resolving}
              devRouteHost
            />
          )}
          preference={entityViewPreference.preference}
          onPreferenceChange={entityViewPreference.onPreferenceChange}
          imageIndex={entityViewGallery.imageIndex}
          onImageStep={entityViewGallery.onImageStep}
          morphValues={entityViewMorphs.morphs}
          onMorphNames={entityViewMorphs.onCatalog}
        />
      </div>
    </div>
  ) : null;

  return (
  <Card
    // In the drawer, with no tab strip, the panel is named by the tab it shows.
    {...(placement === 'drawer' && { role: 'region', 'aria-label': LEFT_PANEL_TABS.find((tab) => tab.value === leftTab)?.label })}
    className={cn(
    'min-h-0 flex flex-col bg-background/60 border-border overflow-hidden',
    // On desktop its side column sets the width.
    'w-full grow',
  )}>
    <CardContent className="flex-grow flex flex-col overflow-hidden p-4 sm:p-1">
      {/* Landscape: the top row above the entity view, with its show/hide toggle at the end */}
      {!isMobile && (
        <div className="mb-2">
          <div className="flex items-center gap-1 min-h-10">
            {rowStart}
            <div className="flex-1" />
            {rowEnd}
            <Tip tip={showEntityView ? t(($) => $.play.panels.hideEntityView) : t(($) => $.play.panels.showEntityView)}>
              <Button
                variant="ghost"
                size="icon"
                className="border-transparent"
                onClick={() => setShowEntityView((s) => !s)}
              >
                <ChevronUp
                  className="h-5 w-5"
                  style={{ transform: showEntityView ? 'none' : 'rotate(180deg)', transition: slideTransition('transform') }}
                />
              </Button>
            </Tip>
          </div>
          {/* The grid row slides; the content keeps its full size and clips, so a model never resizes. */}
          {entityViewSlide.mounted && entityView && (
            <div
              className="grid"
              style={{ gridTemplateRows: entityViewSlide.open ? '1fr' : '0fr', transition: slideTransition('grid-template-rows') }}
            >
              <div className="min-h-0 overflow-hidden"><div className="mt-2">{entityView}</div></div>
            </div>
          )}
        </div>
      )}

      <Tabs surfaceTabs="gameViewer" value={leftTab} onValueChange={setLeftTab} className="w-full flex-grow flex flex-col overflow-hidden">
        {/* In the drawer, the rail switches tabs. */}
        {placement !== 'drawer' && (
          <CollapsingTabsList
            aria-label={t(($) => $.play.panels.story)}
            value={leftTab}
            tabs={[
              ...(isMobile ? [{ value: 'model', icon: AvatarIcon, label: t(($) => $.play.panels.view) }] : []),
              ...LEFT_PANEL_TABS.map((tab) => (tab.value === 'logs'
                ? { ...tab, label: t(($) => $.play.panels.logsCount, { count: logEntries.reduce((sum, entry) => sum + 1 + (entry.repeat || 0), 0) }) }
                : tab)),
            ]}
          />
        )}
        {isMobile && (
          <TabsContent value="model" className="flex-grow overflow-hidden min-h-[100px]">
            {entityView}
          </TabsContent>
        )}
        {/* `flex` must be state-scoped: a plain `flex` class beats the UA `[hidden]{display:none}` Radix
            uses to hide an inactive panel, so the list would keep its space and shove the live tab down. */}
        <TabsContent value="entities" className="flex-grow overflow-hidden min-h-[100px] flex-col data-[state=active]:flex">
          <ScrollArea className="flex-grow min-h-0">
            <div className="flex flex-col gap-3 p-2">
              <div>
              {personaEntity && (
                <EntityListRow
                  label={personaEntity.name}
                  you
                  selected={personaEntity.id === selectedRowId}
                  onClick={() => openEntity(personaEntity, () => onEntityClick(personaEntity.name))}
                />
              )}
              {/* No pick falls back to the played side, which is what selecting You means. */}
              {youRow && (
                <EntityListRow
                  label={t(($) => $.play.you)}
                  selected={!selectedRowId && entityViewSubject?.kind === 'played'}
                  onClick={() => setSelectedEntityId(undefined)}
                />
              )}
              </div>
              {/* Shown even when empty: an empty list is itself what prompts the question, so its `?` stays reachable. */}
              <EntityListSection title={t(($) => $.play.panels.inScene)} topicId="game.entities.inScene">
                {inSceneRows.length > 0 ? inSceneRows.map(lookAroundRow) : (
                  <p className="p-2 text-label text-muted-foreground">{t(($) => $.play.panels.noEntitiesInScene)}</p>
                )}
              </EntityListSection>
              {alsoHereRows.length > 0 && (
                <EntityListSection title={t(($) => $.play.panels.alsoHere)} topicId="game.entities.alsoHere">
                  {alsoHereRows.map(lookAroundRow)}
                </EntityListSection>
              )}
            </div>
          </ScrollArea>
          <ConfirmDialog
            open={pendingRemoval !== null}
            onOpenChange={(o) => { if (!o) setPendingRemoval(null); }}
            title={t(($) => $.play.panels.removeTitle, { name: pendingRemoval ?? '' })}
            description={t(($) => $.play.panels.removeDescription)}
            onConfirm={() => { if (pendingRemoval) removeDiscovered(pendingRemoval); }}
            onCancel={() => setPendingRemoval(null)}
          />
        </TabsContent>

        <TabsContent value="notes" className="flex-grow overflow-hidden min-h-[100px]">
          <div className="h-full p-2 flex flex-col">
            {!placesNotes && (
              <div className="mb-2 p-2 bg-warning/20 border border-warning rounded  text-label">
                <Trans t={t} i18nKey={($) => $.play.panels.notesNotRead} components={{ b: <b /> }} />
              </div>
            )}
            <textarea
              className="w-full flex-grow p-2 bg-background/80 border border-border rounded resize-none"
              value={playerNotes}
              onChange={(e) => setPlayerNotes(e.target.value)}
              placeholder={t(($) => $.play.panels.notesPlaceholder)}
              style={{ height: "calc(100% - 8px)" }}
            />
          </div>
        </TabsContent>
        <TabsContent value="memory" className="flex-grow overflow-hidden min-h-[100px]">
          <MemoryPanel onRegenerateMemory={onRegenerateMemory} onRegenerateDiary={onRegenerateDiary} memoriesRequest={memoriesRequest} onMemoriesOpened={onMemoriesOpened} />
        </TabsContent>
        <TabsContent value="logs" className="flex-grow overflow-hidden min-h-[100px]">
          <ScrollArea className="h-[calc(100%-1rem)]">
            <div className="p-2">
              {/* Story events are timestamped in world time; app events (saves, load failures, aborted
                  requests) are not — a story date on the save dialog would be a claim, not a rounding.
                  An entry with no `kind` reads as a story event. */}
              {logEntries.map((entry, index) => (
                <p key={index} className={`mb-1${logKind(entry) === 'system' ? ' text-muted-foreground italic' : ''}`}>
                  {logKind(entry) === 'system' ? null : (
                    <span className="text-muted-foreground">[{clockLabel(entry.gameTime, calendar)}] </span>
                  )}
                  {entry.text}
                  {entry.repeat > 0 ? ` (${entry.repeat + 1})` : ''}
                </p>
              ))}
              <div ref={logsEndRef} />
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </CardContent>
  </Card>
  );
};

// One-line anchor height (matches the Send button) and the cap the popover grows to before it scrolls.
const ACTION_INPUT_LINE_H = 40;
const ACTION_INPUT_MAX_H = 240;

/**
 * The action box: a one-line field that, while focused, grows upward into an overlay popover as the text
 * needs more room — without reflowing the layout, since the grown textarea is absolutely positioned and the
 * anchor keeps its one-line footprint. Caps at ACTION_INPUT_MAX_H then scrolls; collapses back to one line on
 * blur (text preserved, clipped) and whenever the content fits. Enter submits (handled by the caller's
 * onKeyDown); Shift+Enter inserts a newline.
 */
const ActionInput = ({
  value,
  setValue,
  onKeyDown,
  placeholder,
  disabled,
  onFocusedChange,
}: {
  value: string;
  setValue: (value: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder: string;
  disabled: boolean;
  onFocusedChange: (focused: boolean) => void;
}) => {
  // The wrapper mirrors the grown height so the box is real layout, not an overlay: the row above it moves
  // up instead of being covered, which is what lets it clear the on-screen keyboard.
  const { height, focused, stateClass, fieldProps } = useAutoGrowTextarea(value, ACTION_INPUT_LINE_H, ACTION_INPUT_MAX_H);
  const slash = useSlashCompletion(fieldProps.ref, value, setValue);
  useEffect(() => { onFocusedChange(focused); }, [focused, onFocusedChange]);

  return (
    <div className="relative flex-grow mr-2 flex-shrink-0" style={{ height }} data-testid="action-input-wrap">
      {focused && slash.items.length > 0 && (
        // Above the box, starting under the word being typed.
        <div className="absolute bottom-full z-30 mb-1" style={{ left: slash.left }}>
          <SuggestionList
            items={slash.items}
            active={slash.active}
            onPick={slash.accept}
            onHover={slash.setActive}
            className="relative mt-0 min-w-[10rem]"
          />
        </div>
      )}
      <textarea
        {...fieldProps}
        value={value}
        onChange={(e) => { setValue(e.target.value); slash.readCaret(); }}
        onSelect={slash.readCaret}
        onKeyDown={(e) => { if (!slash.onKeyDown(e)) onKeyDown(e); }}
        placeholder={placeholder}
        disabled={disabled}
        className={cn(
          // ring-inset (no ring-offset): the focus glow draws inside the box so the overflow-hidden panel
          // walls can't clip it (the box sits flush against them).
          "absolute inset-x-0 bottom-0 w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-helper leading-normal placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
          stateClass,
          focused ? "z-20 shadow-lg" : "h-10",
        )}
      />
    </div>
  );
};


/** A slash-command preview's choices: the list so far, and whether its scripted turn has ended. */
export interface CommandChoices {
  list: string[];
  settled: boolean;
}

export const MiddlePanel = ({
  narrationBadge,
  narrationLine,
  storyCard,
  parseAssistantMessage,
  totalPages,
  handlePageChange,
  handleSendAction,
  emptySendHeld = false,
  handleKeyPress,
  handleRollback,
  handleRegenerate,
  handleRegenerateChoices,
  handleRegenerateStats,
  abortGeneration,
  disabled,
  sceneImages,
  sceneTags,
  sceneTurnId,
  liveTurnId,
  liveShows = NO_SHOWS,
  speakerColors,
  liveQuotes = null,
  sceneImageJob,
  sceneImageProgress,
  sceneImagePreview,
  sceneImagesAvailable,
  onSceneImage,
  onSceneTags,
  onCancelSceneImage,
  onDeleteSceneImage,
  onTTSClick,
  onExportStory,
  onRegenerateTTS,
  ttsLoaded,
  ttsGenerating,
  ttsProgress,
  memoryBar,
  progressBar,
  likePrompt,
  locationSuggestion,
  actionTray,
  commandPreview,
  commandChoices = null,
  commandAction = null,
  commandRunId = 0,
  onDismissCommandPreview,
  onRescanNarration,
  storyWidth,
  onStoryWidthChange,
}: {
  /** The device's story width, picked in the narration options on desktop. Absent on mobile. */
  storyWidth?: StoryWidth;
  onStoryWidthChange?: (width: StoryWidth) => void;
  /** A status badge that leads the narration options. */
  narrationBadge?: React.ReactNode;
  /** A short line at the top of the narration area, in both layouts. */
  narrationLine?: React.ReactNode;
  /** The Formamorph AI card, under the latest narration and above the choices, in both layouts. */
  storyCard?: React.ReactNode;
  parseAssistantMessage: (content: string) => string;
  totalPages: number;
  handlePageChange: (page: number) => void;
  handleSendAction: () => void;
  /** Since Last Turn lists entries but would tell the AI none, so an empty action box cannot send (Q11, Q32). */
  emptySendHeld?: boolean;
  handleKeyPress: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  /** Rolls back to `page`, or to the viewed page. */
  handleRollback: (page?: number) => void;
  /** Regenerates the turn on `page`, or on the viewed page. */
  handleRegenerate: (page?: number) => void;
  handleRegenerateChoices: () => void;
  handleRegenerateStats: (page?: number) => void;
  abortGeneration: () => void;
  disabled: boolean;
  /** The viewed turn's scene images, oldest first. */
  sceneImages: string[];
  /** The tag line those images were drawn from. */
  sceneTags: string;
  /** The viewed page's committed turn id (undefined while none) — there is something to draw or tag,
   *  and the scene panel is remounted per turn so its tag draft can't leak across page navigation. */
  sceneTurnId?: string;
  /** The sent turn's id while it runs, before its narration is in the history. */
  liveTurnId?: string;
  /** The running reply's During AI Output images, until the reply lands. */
  liveShows?: readonly ScriptImageTell[];
  /** Each cast entity's quote color, by id. */
  speakerColors: SpeakerColors;
  /** The live turn's quotes read while it streams (Q72); null with none. */
  liveQuotes?: LiveQuotes | null;
  /** Which half of the scene pipeline is running, or null. */
  sceneImageJob: 'tags' | 'image' | null;
  sceneImageProgress: number | null;
  /** The provider's live in-progress frame, or null. */
  sceneImagePreview: string | null;
  /** False when image generation is switched off app-wide — the affordance disappears with it. */
  sceneImagesAvailable: boolean;
  /** Draws the turn on `page`, or the viewed turn. */
  onSceneImage: (tags?: string, page?: number) => void;
  /** Re-run the tag pass alone, no image. */
  onSceneTags: (page?: number) => void;
  onCancelSceneImage: () => void;
  onDeleteSceneImage: (turnId: string, index: number) => void;
  onTTSClick: () => void;
  onExportStory: () => void;
  /** Synthesizes `text`, or the current text. */
  onRegenerateTTS: (text?: string) => Promise<void> | void;
  ttsLoaded: boolean;
  ttsGenerating: boolean;
  ttsProgress: TTSProgress | null;
  memoryBar: React.ReactNode;
  progressBar: React.ReactNode;
  /** The once-only in-game like prompt, above the pager and in the flow so it covers no narration. */
  likePrompt?: React.ReactNode;
  locationSuggestion: React.ReactNode;
  /** The Action List tray, above the action box in the Pages layout. */
  actionTray?: React.ReactNode;
  commandPreview: boolean;
  /** The preview's choices, or null when it shows narration only. */
  commandChoices?: CommandChoices | null;
  /** The preview turn's player action, or null when it has none. */
  commandAction?: string | null;
  /** Changes per preview run, so each run starts on a fresh renderer. */
  commandRunId?: number;
  onDismissCommandPreview: () => void;
  /** Rescans a page's edited narration: rebuilds its scene list and returns who took part. */
  onRescanNarration: (page: number, narration: string) => string[];
}) => {
  const { t } = useTranslation('play');
  const displayedMessages = useGameView('displayedMessages');
  const setDisplayedMessages = useGameViewSetter('displayedMessages');
  const playerInput = useGameView('playerInput');
  const setPlayerInput = useGameViewSetter('playerInput');
  const isRevealingNarration = useGameView('isRevealingNarration');
  const narrationSettled = useGameView('narrationSettled');
  const isFlashing = useGameView('isFlashing');
  const isEditMode = useGameView('isEditMode');
  const setIsEditMode = useGameViewSetter('isEditMode');
  const ttsDuration = useGameView('ttsDuration');
  const ttsActiveSentenceIndex = useGameView('ttsActiveSentenceIndex');
  const ttsSentenceTexts = useGameView('ttsSentenceTexts');
  const pendingAttachments = useGameView('pendingAttachments');
  const setPendingAttachments = useGameViewSetter('pendingAttachments');
  const { viewChoices: choices, viewSelectedChoice, viewContinueUsed } = useViewTurn();
  const { currentPage, isViewingPast } = usePlayPage();
  const correctedReadings = useCorrectedReadings();
  const isWaitingForAI = usePlaythroughSlice('isWaitingForAI');
  const globalStats = usePlaythroughSlice('globalStats');
  const latestChoices = usePlaythroughSlice('choices');
  const fullMessageHistory = usePlaythroughSlice('fullMessageHistory');
  const isGameStarted = usePlaythroughSlice('isGameStarted');
  const actionAttachments = usePlaythroughSlice('actionAttachments');
  const sentActions = usePlaythroughSlice('sentActions');
  const scriptTells = usePlaythroughSlice('scriptTells');
  const {
    fullMessageHistory: setFullMessageHistory,
    turnTextEdits: setTurnTextEdits,
    actionAttachments: setActionAttachments,
  } = usePlaythroughStore().setters;
  const gameplayText = useGameplayText();
  const settings = useSettings();
  const { ttsHighlight, choicesEnabled, setChoicesEnabled, continueChoiceMode, statUpdatesEnabled, revealSpec, revealEasing, showReasoning, memoryDigests, setMemoryDigests, characterMentions } = settings;
  // The same change as the Settings row: it also starts or frees the embedding model.
  const changeMemorySummaries = (on: boolean) => {
    setMemoryDigests(on);
    changeModelUse(embeddingModelControls, 'memorySummaries', settings, { memoryDigests: on });
  };
  const imageAttachments = useImageAttachments();
  // On mobile the focused field takes Help's and the ring's room; Send stays.
  const isMobileWidth = useIsMobile();
  const [inputFocused, setInputFocused] = useState(false);
  const inputExpanded = isMobileWidth && inputFocused && !disabled;

  // Paste and drop wait for the game to start, like the button.
  const { attaching, dragOver: attachDragOver, attachFiles, intakeProps } = useAttachmentIntake({
    enabled: imageAttachments && isGameStarted && !disabled,
    pending: pendingAttachments,
    setPending: setPendingAttachments,
  });
  const chatLayout = useNarrationLayout() === 'chat';
  // The narration fades out above the status strip while it shows.
  const statusShowing = Boolean(progressBar);
  const narrationFade = statusShowing ? NARRATION_FADE_UNDER_STRIP : NARRATION_FADE;
  const pagesViewport = useRef<HTMLDivElement>(null);
  useEdgeFades(pagesViewport, chatLayout);
  const liveReasoning = useLiveReasoning();
  // Per-word reveal: any enabled effect ⇒ animate (composed keyframe + CSS vars on the container);
  // nothing enabled ⇒ smooth crawl. The keyframe name feeds Streamdown, the amounts ride as CSS vars.
  const revealOn = revealActive(revealSpec);
  const revealAnim = revealAnimName(revealSpec);
  const revealStyle = revealVars(revealSpec) as React.CSSProperties;
  // Which partial regenerate actions to offer (mirrors the aux-request gates).
  const canRegenChoices = choicesEnabled && fullMessageHistory[fullMessageHistory.length - 1]?.role === 'assistant';
  const canRegenStats = statUpdatesEnabled && globalStats.length > 0;
  const [toolMenuOpen, setToolMenuOpen] = useState(false);

  // Ctrl/Cmd+click or a touch long-press appends a choice as a new sentence; a plain tap replaces it.
  const appendChoice = (choice: string) =>
    setPlayerInput((prev) => (prev.trim() ? `${prev.replace(/[.\s]+$/, '')}. ${choice}` : choice));
  // Long-press tracking (touch): a fired press appends and marks the following click to be swallowed.
  const longPress = useRef<{ timer: ReturnType<typeof setTimeout> | null; fired: boolean }>({ timer: null, fired: false });
  const startLongPress = (choice: string) => {
    longPress.current.fired = false;
    longPress.current.timer = setTimeout(() => {
      longPress.current.fired = true;
      appendChoice(choice);
    }, 500);
  };
  const cancelLongPress = () => {
    if (longPress.current.timer) clearTimeout(longPress.current.timer);
    longPress.current.timer = null;
  };
  /** The press handlers of one choice button, shared by Pages and Chat. */
  const choicePress = (choice: string) => ({
    onClick: (e: React.MouseEvent) => {
      if (longPress.current.fired) { longPress.current.fired = false; return; } // swallow the click after a long-press
      if (e.ctrlKey || e.metaKey) appendChoice(choice); else setPlayerInput(choice);
    },
    onPointerDown: () => startLongPress(choice),
    onPointerUp: cancelLongPress,
    onPointerLeave: cancelLongPress,
    onPointerCancel: cancelLongPress,
  });

  // The hard-coded continue pseudo-choice. 'always' keeps it even with the choices request switched off,
  // where it stands alone. Live: shown once nothing is generating, even with zero generated choices (it's
  // the escape hatch for a turn that returned none). Past: shown only when that turn's action actually was
  // it, so history still reads as the record of what was picked.
  const continueSelected = isViewingPast ? viewContinueUsed : playerInput.includes(CONTINUE_CHOICE);
  // Nothing to continue before the opening scene lands, so it waits on a turn existing at all.
  const storyStarted = displayedMessages.some((m) => m.role === 'assistant');
  const continueOffered = continueChoiceMode === 'always' || (continueChoiceMode === 'on' && choicesEnabled);
  const showContinue = continueOffered && (isViewingPast ? viewContinueUsed : storyStarted && !disabled);

  // Chat shows the latest turn's choices wherever the player scrolled, so it reads the live state, never the viewed page.
  const chatShowContinue = continueOffered && fullMessageHistory.some((m) => m.role === 'assistant') && !disabled;
  // Busy from the icon's click until the re-roll ends.
  const [choicesRegenerating, setChoicesRegenerating] = useState(false);
  React.useEffect(() => { if (!isWaitingForAI) setChoicesRegenerating(false); }, [isWaitingForAI]);

  // Whether TTS has produced playable audio for the current text (drives the frozen top row).
  const hasAudio = ttsDuration > 0;

  // Karaoke highlighter: paint the spoken sentence in the current page's narration as audio plays.
  const narrationRef = useRef<HTMLDivElement>(null);
  useSentenceHighlight(narrationRef, {
    activeSentenceIndex: ttsActiveSentenceIndex,
    sentenceTexts: ttsSentenceTexts,
    enabled: ttsHighlight,
  });

  // The viewed page's narration: the editor's text when no action row opened it.
  const currentAssistantMessage = displayedMessages.find(m => m.role === 'assistant');
  const currentPageText = currentAssistantMessage
    ? narrationOf(currentAssistantMessage.content) ?? currentAssistantMessage.content
    : gameplayText;

  // A turn's Edit and Rewind to Here target that turn's own page, never the viewed one.
  // Each request-sending action names where it goes.
  const endpointTip = useEndpointTip();
  const [editTarget, setEditTarget] = useState<{ kind: 'narration' | 'action'; page: number; text: string; turnId?: string } | null>(null);
  const [rewindPage, setRewindPage] = useState<number | null>(null);
  const actionsFor = (turn: ChatBubbleTurn) => {
    const page = turn.index + 1;
    return withEndpoints(bubbleActions(
      {
        isLatest: turn.isLatest,
        live: turn.live,
        busy: isWaitingForAI,
        hasImage: turn.hasImage,
        canRegenStats,
        sceneImagesAvailable,
        sceneJob: sceneImageJob,
        ttsLoaded,
        ttsGenerating,
      },
      {
        regenerate: () => handleRegenerate(page),
        regenerateStats: () => handleRegenerateStats(page),
        sceneImage: () => onSceneImage(undefined, page),
        sceneTags: () => onSceneTags(page),
        edit: () => { setEditTarget({ kind: 'narration', page, text: turn.text }); setIsEditMode(true); },
        textToSpeech: onTTSClick,
        regenerateAudio: () => { void onRegenerateTTS(turn.text); },
        copy: () => copyWithToast(turn.text),
        rewind: () => setRewindPage(page),
      },
    ), endpointTip);
  };
  const editAction = (page: number, text: string) => {
    setEditTarget({ kind: 'action', page, text, turnId: pageTurnId(fullMessageHistory, page) });
    setIsEditMode(true);
  };
  const playerActionsFor = (turn: ChatPlayerTurn) => playerBubbleActions({ live: turn.live, busy: isWaitingForAI }, {
    edit: () => { editAction(turn.index + 1, turn.text); },
    copy: () => copyWithToast(turn.text),
  });

  // Pages shows the viewed turn. The opening's user message is the hidden start proxy, so page 1 has no action line.
  const actionLine = currentPage > 1 ? displayedMessages.find((m) => m.role === 'user')?.content : undefined;
  // The live stream belongs to the latest page only; a past page shows its committed text.
  const pageLive = !isViewingPast && isRevealingNarration && !!currentAssistantMessage;
  // GameViewer releases what arrives while a past page shows; the remount on return shows it still.
  const [pagedAway, setPagedAway] = useState(false);
  // Choices stream in only once a turn has played here; a loaded game's choices show at once.
  const [playedTurn, setPlayedTurn] = useState(false);
  React.useEffect(() => { if (isWaitingForAI) setPlayedTurn(true); }, [isWaitingForAI]);
  React.useEffect(() => {
    if (isViewingPast && isRevealingNarration) setPagedAway(true);
    else if (!isRevealingNarration) setPagedAway(false);
  }, [isViewingPast, isRevealingNarration]);
  const pageNarration = pageLive ? gameplayText : currentAssistantMessage ? parseAssistantMessage(currentAssistantMessage.content) : '';
  const pageTriggers = turnCardTriggers(pageLive, characterMentions, correctedReadings, speakerColors, sceneTurnId, pageNarration, liveQuotes);
  const pageReasoningLive = !isViewingPast && !!liveReasoning.text;
  const pageReasoning = pageReasoningLive
    ? liveReasoning
    : currentAssistantMessage ? parseSavedReasoning(currentAssistantMessage.content) : null;
  // The card holds its actions while live, so its row can open in place once the narration settles.
  const pageActions = currentAssistantMessage ? actionsFor({
    index: currentPage - 1, isLatest: !isViewingPast, live: false, hasImage: sceneImages.length > 0, text: pageNarration,
  }) : [];
  const pageChromeHeld = pageLive && !narrationSettled;
  // The latest page's sent turn has no id in the history until its narration lands.
  const mediaList = useMediaList();
  const pageTells = placeTells(liveTurnTells(scriptTells, sceneTurnId ?? (isViewingPast ? undefined : liveTurnId), liveTurnId, liveShows));
  // The turn is live from submit, before its narration exists, until the reveal ends.
  const actionLineActions = actionLine === undefined ? [] : playerActionsFor({
    index: currentPage - 1, live: !isViewingPast && (pageLive || (isWaitingForAI && !currentAssistantMessage)), text: actionLine,
  });
  /** The choices block's actions, for a block that shows `hasChoices`. */
  const regenChoicesActions = (hasChoices: boolean) => withEndpoints(choicesActions(
    { canRegenerate: canRegenChoices, hasChoices, busy: disabled || isWaitingForAI || isRevealingNarration, regenerating: choicesRegenerating && isWaitingForAI },
    () => { setChoicesRegenerating(true); handleRegenerateChoices(); },
  ), endpointTip);
  const pageChoicesActions = isViewingPast ? [] : regenChoicesActions((choices?.length ?? 0) > 0 || showContinue);

  // eslint-disable-next-line i18next/no-literal-string -- class names
  const narrationFrame = `narration-text flex-grow border border-border p-2 bg-muted/80 min-h-0 ${isFlashing ? 'flash-animation' : ''} relative`;
  // The corner holds the whole-story items; the per-turn ones sit on each turn's card. Idle fade: `.narration-tool` in index.css.
  const optionsControl = (
    <div className="absolute top-2 right-2 z-10 flex gap-1">
      {narrationBadge}
      <Popover open={toolMenuOpen} onOpenChange={setToolMenuOpen}>
        <Tip tip={t(($) => $.play.panels.moreOptions)}>
          <PopoverTrigger asChild pressOpen>
            <Button
              variant="ghost"
              size="icon"
              className="narration-tool h-8 w-8"
              data-idle={toolMenuOpen ? undefined : "true"}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
        </Tip>
        <PopoverContent align="end" className="w-52 p-1">
          <div className="flex flex-col">
            <Button
              variant="ghost"
              className="justify-start gap-2 text-meta h-8"
              onClick={() => { setToolMenuOpen(false); onExportStory(); }}
            >
              <ActionIcon.export className="h-4 w-4" />
              {t(($) => $.play.panels.exportStory)}
            </Button>
            {storyWidth && onStoryWidthChange && (
              <>
                <div aria-hidden className="-mx-1 my-1 h-px bg-border" />
                <p id="story-width-label" className="px-2 py-1 text-meta text-muted-foreground">{t(($) => $.play.storyWidth.title)}</p>
                <div role="radiogroup" aria-labelledby="story-width-label" className="flex flex-col">
                  {storyWidths.map((value) => (
                    <Button
                      key={value}
                      variant="ghost"
                      role="radio"
                      aria-checked={storyWidth === value}
                      className="justify-start gap-2 text-meta h-8"
                      onClick={() => onStoryWidthChange(value)}
                    >
                      <Check className={cn('h-4 w-4', storyWidth !== value && 'invisible')} />
                      {storyWidthLabel(t, value)}
                    </Button>
                  ))}
                </div>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
  // A slash-command preview plays as a live turn in the layout's own chrome, in place of the story.
  const commandPreviewHeader = (
    // Left-aligned: the narration options button holds the top-right corner.
    <div className="mb-2 flex shrink-0 items-center gap-1">
      <Meta>
        {commandChoices
          ? t(($) => $.play.panels.choicesPreview, { command: '/choices test' })
          : t(($) => $.play.panels.markdownPreview, { command: '/markdown test' })}
      </Meta>
      <Tip tip={t(($) => $.play.panels.dismissPreview)}>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onDismissCommandPreview}>
          <X className="h-5 w-5" />
        </Button>
      </Tip>
    </div>
  );
  const commandPreviewCard = (
    <TurnCard actions={[]} turnNumber={totalPages + 1} live style={revealStyle}>
      {!chatLayout && commandAction && <ActionLine text={commandAction} actions={[]} />}
      {gameplayText && (
        <div data-testid="preview-narration">
          {/* A reused renderer keeps the last run's shown text and would show the next run's first sentence at once. */}
          <MarkdownRenderer key={commandRunId} text={gameplayText} animate={revealOn} animation={revealAnim} easing={revealEasing} dialogue fitShown {...turnCardTriggers(true, characterMentions, correctedReadings, speakerColors, undefined, gameplayText, liveQuotes)} />
        </div>
      )}
    </TurnCard>
  );
  const commandPreviewChoices = (
        // A live turn's choices stay disabled until the turn settles, and Continue joins them then.
        commandChoices && (chatLayout ? (
          <ChatChoices
            stream
            choices={commandChoices.list}
            showContinue={continueOffered && commandChoices.settled}
            disabled={!commandChoices.settled}
            isSelected={(choice) => playerInput.includes(choice)}
            choicePress={choicePress}
            actions={[]}
          />
        ) : (
          <ChoiceRows
            stream
            choices={commandChoices.list}
            showContinue={continueOffered && commandChoices.settled}
            disabled={!commandChoices.settled}
            isSelected={(choice) => playerInput.includes(choice)}
            continueSelected={playerInput.includes(CONTINUE_CHOICE)}
            choicePress={choicePress}
            actions={[]}
          />
        ))
  );

  return (
    <Card className={cn(
      'w-full flex-grow md:mx-0.5 md:min-w-0',
      storyWidth !== 'full' && storyWidth !== 'fullHeight' && 'md:max-w-4xl',
      'md:basis-0 min-h-0 flex flex-col bg-background/60 border-border overflow-hidden',
    )}>
      <CardContent className="flex-grow flex flex-col overflow-hidden p-4 sm:p-1">
        {memoryBar}
        {/* Determinate generation progress (sentence X of N) while narration synthesizes; playback
            itself is driven by the TtsPlaybackBar below. */}
        {ttsGenerating && ttsProgress && (
          <div className="flex items-center gap-2 px-1 pb-1">
            <Progress value={(ttsProgress.done / ttsProgress.total) * 100} className="h-1.5 flex-1" />
            <Meta className="whitespace-nowrap">
              {t(($) => $.play.panels.narrating, { done: Math.min(ttsProgress.done + 1, ttsProgress.total), total: ttsProgress.total })}
            </Meta>
          </div>
        )}
        {/* gap-2 gives every row below (message area, pager, Start Game, input) consistent spacing. The padding
            is the Landing Pulse's room around the action box; the negative margins keep every row in place. */}
        <div className="flex flex-col flex-grow overflow-hidden gap-2 -mx-3 -mb-3 px-3 pb-3">
          {/* Once audio exists, the seek bar is frozen above the scroll area (rather than scrolling with the
              narration) and carries the audio-specific buttons on its row. */}
          {hasAudio && (
            <div className="flex items-center gap-2 shrink-0">
              <TtsPlaybackBar className="w-auto flex-grow" />
              {ttsLoaded && (
                <Tip tip={t(($) => $.play.panels.regenerateAudio)}>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onRegenerateTTS()}
                    disabled={ttsGenerating}
                  >
                    {ttsGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  </Button>
                </Tip>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={onTTSClick}
              >
                <Headphones className="h-4 w-4" />
              </Button>
            </div>
          )}
          {chatLayout ? (
            <div className={`${narrationFrame} flex flex-col`}>
              {optionsControl}
              {narrationLine}
              {commandPreview ? (
                <>
                  {commandPreviewHeader}
                  <ScrollArea className="min-h-0 flex-grow">
                    <div className="mx-auto max-w-3xl px-2">
                      <article className="flow-root py-3">
                        {commandAction && (
                          <div className={`mb-3 ${PLAYER_ACTION_BUBBLE}`}>
                            <MarkdownRenderer text={commandAction} />
                          </div>
                        )}
                        {/* Chat shows no card until there is narration to fill it. */}
                        {gameplayText && commandPreviewCard}
                        {commandPreviewChoices}
                      </article>
                    </div>
                  </ScrollArea>
                </>
              ) : (
              <ChatNarration
                parseAssistantMessage={parseAssistantMessage}
                liveTurnId={liveTurnId}
                liveShows={liveShows}
                speakerColors={speakerColors}
                liveQuotes={liveQuotes}
                actionsFor={actionsFor}
                playerActionsFor={playerActionsFor}
                onDeleteSceneImage={onDeleteSceneImage}
                fadeUnderStrip={statusShowing}
                latestFooter={
                  <>
                    {storyCard}
                    <ScriptPromptLine store={scriptPrompts} layout="chat" className="mb-3" />
                    <ChatChoices
                      stream={playedTurn}
                      choices={latestChoices}
                      showContinue={chatShowContinue}
                      disabled={disabled || choicesRegenerating}
                      isSelected={(choice) => playerInput.includes(choice)}
                      choicePress={choicePress}
                      actions={regenChoicesActions(latestChoices.length > 0 || chatShowContinue)}
                    />
                  </>
                }
              />
              )}
            </div>
          ) : (
          <ScrollArea
            className={narrationFrame}
            viewportRef={pagesViewport}
            viewportProps={{ className: narrationFade }}
          >
            {optionsControl}
            {narrationLine}
            {commandPreview && (
              <>
                {commandPreviewHeader}
                {commandPreviewCard}
                {commandPreviewChoices}
              </>
            )}
            {!commandPreview && (actionLine !== undefined || currentAssistantMessage || (showReasoning && pageReasoning?.text) || shownTells(pageTells.above, mediaList).length > 0) && (
              <TurnCard actions={pageActions} turnNumber={currentPage} live={pageChromeHeld} style={revealStyle}>
                {sceneTurnId && (
                  <ScenePlate
                    turnId={sceneTurnId}
                    images={sceneImages}
                    onDelete={(index) => onDeleteSceneImage(sceneTurnId, index)}
                    className="mb-3"
                  />
                )}
                {actionLine !== undefined && (
                  <ActionLine text={actionLine} actions={actionLineActions} attachments={turnAttachments(actionAttachments, sceneTurnId)}>
                    <SentActions sent={sceneTurnId ? sentActions[sceneTurnId] : undefined} />
                  </ActionLine>
                )}
                {showReasoning && pageReasoning?.text && (
                  <ReasoningBlock text={pageReasoning.text} ms={pageReasoning.ms} active={pageReasoningLive && liveReasoning.active} />
                )}
                <ScriptImagesAbove images={pageTells.above} className="mb-3" />
                {currentAssistantMessage && pageNarration && (
                  <div ref={narrationRef} data-testid="narration">
                    <TurnNarration
                      turnId={sceneTurnId}
                      text={pageNarration}
                      images={pageTells.inline}
                      live={pageLive}
                      revealOn={revealOn}
                      resumed={pagedAway}
                      triggers={pageTriggers}
                    />
                  </div>
                )}
              </TurnCard>
            )}
            {!commandPreview && <ScriptTellLines tells={pageTells.below} className="mt-3" />}
            {!commandPreview && sceneImagesAvailable && (
              <SceneImagePanel
                // Keyed by turn: paging to another turn remounts the panel, so the tag draft and open
                // editor can't carry one turn's state onto another.
                key={sceneTurnId}
                hasImage={sceneImages.length > 0}
                tags={sceneTags}
                ready={!!sceneTurnId}
                job={sceneImageJob}
                progress={sceneImageProgress}
                preview={sceneImagePreview}
                onGenerate={onSceneImage}
                onRegenerateTags={() => onSceneTags()}
                onCancel={onCancelSceneImage}
              />
            )}
            {!commandPreview && !isViewingPast && storyCard}
            {!commandPreview && <ScriptPromptLine store={scriptPrompts} className="mt-4" />}
            {!commandPreview && (
              <ChoiceRows
                stream={playedTurn && !isViewingPast}
                choices={choices ?? []}
                showContinue={showContinue}
                disabled={disabled || isViewingPast}
                // Past: the choice the player took. Live: any choice staged in the input.
                isSelected={(choice, index) => isViewingPast ? viewSelectedChoice.includes(index) : playerInput.includes(choice)}
                continueSelected={continueSelected}
                choicePress={choicePress}
                actions={pageChoicesActions}
              />
            )}
            <div aria-hidden className={NARRATION_END_SPACE} />
          </ScrollArea>
          )}
          <ConfirmDialog
            open={rewindPage !== null}
            onOpenChange={(open) => { if (!open) setRewindPage(null); }}
            title={t(($) => $.play.panels.rewindTitle)}
            description={t(($) => $.play.panels.rewindDescription)}
            onConfirm={() => { if (rewindPage !== null) handleRollback(rewindPage); }}
          />
          <EditTextModal
            isOpen={isEditMode}
            onOpenChange={(open) => { setIsEditMode(open); if (!open) setEditTarget(null); }}
            text={editTarget?.text ?? currentPageText}
            // Removal shows with the setting off too: it sends nothing, and it lets the player take an image back.
            attachments={editTarget?.kind === 'action' ? turnAttachments(actionAttachments, editTarget.turnId) : undefined}
            onSave={(text, images) => {
              const page = editTarget?.page ?? currentPage;
              if (editTarget?.kind === 'action') {
                // Rewrites only the turn's user message; the turn's memory digest stays as it is.
                setFullMessageHistory(prev => rewriteTurnAction(prev, page, text, 2));
                const { turnId } = editTarget;
                if (turnId) setActionAttachments((prev) => setTurnAttachments(prev, turnId, images));
                return;
              }
              // Only the most recent page drives the live gameplay text (used by TTS, etc.).
              if (page === totalPages) setGameplayText(text);
              // Update the message in history for the edited page
              const messageIndex = (page - 1) * 2 + 1; // +1 for assistant message
              // Only a stored narration turn is rescanned, so its participants and scene list stay in step.
              const participants = fullMessageHistory[messageIndex]?.role === 'assistant' ? onRescanNarration(page, text) : [];
              setFullMessageHistory(prev => {
                const updatedHistory = [...prev];
                let editedTurnId: string | undefined;
                if (messageIndex < updatedHistory.length) {
                  const message = updatedHistory[messageIndex];
                  if (message.role === 'assistant') {
                    const content = parseTurnContent(message.content);
                    if (content) {
                      editedTurnId = content.turnId;
                      updatedHistory[messageIndex] = {
                        role: 'assistant',
                        content: JSON.stringify({
                          ...content,
                          narration: text,
                          entities: participants
                        })
                      };
                    } else {
                      // If parsing fails, create new content object
                      updatedHistory[messageIndex] = {
                        role: 'assistant',
                        content: JSON.stringify({
                          narration: text,
                          choices: choices,
                          stat_changes: [],
                          entities: participants
                        })
                      };
                    }
                  }
                }
                // Editing the narration invalidates this turn's memory digest + character diaries (both
                // derive from the old text); drop them so the drainers rebuild from the edit. The player's
                // rewrites of that turn go too, since they describe prose that no longer exists; deletes stay.
                if (editedTurnId) {
                  const cleared = editedTurnId;
                  setTurnTextEdits((edits) => withoutTurnText(edits, cleared));
                  return clearTurnDerived(updatedHistory, cleared, { diaries: true }) ?? updatedHistory;
                }
                return updatedHistory;
              });
              // Force update of displayed messages, which hold the viewed page only
              if (page === currentPage) setDisplayedMessages(prev => {
                const updatedMessages = [...prev];
                const assistantMessageIndex = updatedMessages.findIndex(m => m.role === 'assistant');
                if (assistantMessageIndex !== -1) {
                  const content = parseTurnContent(updatedMessages[assistantMessageIndex].content);
                  if (content) {
                    updatedMessages[assistantMessageIndex] = {
                      role: 'assistant',
                      content: JSON.stringify({
                        ...content,
                        narration: text
                      })
                    };
                  } else {
                    updatedMessages[assistantMessageIndex] = {
                      role: 'assistant',
                      content: JSON.stringify({
                        narration: text,
                        choices: choices,
                        stat_changes: []
                      })
                    };
                  }
                }
                return updatedMessages;
              });
            }}
          />
          {/* The footer. The status strip floats above it, so a request starting or ending moves nothing. */}
          <div className="relative flex flex-col gap-2">
          {progressBar && <RequestStatusStrip>{progressBar}</RequestStatusStrip>}
          <div className="flex flex-col items-center gap-2">
            {likePrompt}
            {locationSuggestion}
            {/* Chat has no Pager: the scroll is the one way through the turns. */}
            {!chatLayout && (
              <div {...targetAttribute('gameViewer', 'pager')}>
                <Pager page={currentPage} pageCount={totalPages} onPageChange={handlePageChange} className="justify-center" />
              </div>
            )}
          </div>
          <div className={cn('flex flex-col gap-2', attachDragOver && 'rounded-md ring-2 ring-inset ring-ring')} {...intakeProps}>
            {!chatLayout && actionTray}
            {imageAttachments && (
              <AttachmentThumbs
                attachments={pendingAttachments}
                onRemove={(id) => setPendingAttachments((prev) => withoutAttachment(prev, id))}
                className="pt-1.5"
              />
            )}
            <div className="flex items-end" {...targetAttribute('gameViewer', 'action-box')}>
              {/* The opening turn sends the drawn opening, so images wait for the game to start. */}
              {imageAttachments && isGameStarted && (
                <AttachImagesButton attaching={attaching} disabled={disabled} onFiles={(files) => void attachFiles(files)} className="mr-2 shrink-0" />
              )}
              <ActionInput
                value={playerInput}
                setValue={setPlayerInput}
                onKeyDown={handleKeyPress}
                placeholder={t(($) => $.play.panels.actionPlaceholder)}
                disabled={disabled}
                onFocusedChange={setInputFocused}
              />
              {!inputExpanded && (
              <HelpButton
                topicId="game.howToPlay"
                className="mr-2"
                skipFirstTimeTint
                tabExtras={{
                  Choices: (
                    <label className="flex items-center gap-3 rounded-md border p-3 text-label flex-shrink-0 cursor-pointer">
                      <Checkbox checked={choicesEnabled} onCheckedChange={(c: boolean | 'indeterminate') => setChoicesEnabled(c === true)} />
                      <span>
                        <span className="font-medium">{t(($) => $.play.panels.choices)}</span>
                        <Hint as="span" className="ml-2">{t(($) => $.play.panels.choicesHint)}</Hint>
                      </span>
                    </label>
                  ),
                  'Memory & Notes': (
                    <label className="flex items-center gap-3 rounded-md border p-3 text-label flex-shrink-0 cursor-pointer">
                      <Checkbox checked={memoryDigests} onCheckedChange={(c: boolean | 'indeterminate') => changeMemorySummaries(c === true)} />
                      <span>
                        <span className="font-medium">{t(($) => $.play.panels.memorySummaries)}</span>
                        <Hint as="span" className="ml-2">{t(($) => $.play.panels.memorySummariesHint)}</Hint>
                      </span>
                    </label>
                  ),
                }}
              />
              )}
              {!inputExpanded && <AllowanceRing busy={isWaitingForAI} className="mr-2" />}
              {isWaitingForAI ? (
                <Button
                  onClick={abortGeneration}
                  variant="destructive"
                  aria-label={t(($) => $.play.panels.stop)}
                  className="border-dashed border-2 w-12 px-0"
                >
                  <Square className="h-4 w-4" />
                </Button>
              ) : (
                // The narration's endpoint: the turn's other passes may route elsewhere, and their buttons name theirs.
                <Tip tip={withEndpointLine(t(($) => $.play.panels.send), endpointTip('narration'))} labelsChild={false}>
                  <Button
                    onClick={handleSendAction}
                    disabled={disabled || (!playerInput.trim() && emptySendHeld)}
                    aria-label={t(($) => $.play.panels.send)}
                    className="border-dashed border-2 w-12 px-0"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </Tip>
              )}
            </div>
          </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

/** The (None) item's value: Radix Select has no empty item value. */
// eslint-disable-next-line no-restricted-syntax -- a Select value
const NO_ENTITY = '__none';
const NO_STAT_GROUPS: StatGroup[] = [];
const NO_AUTHORED_STATS: Stat[] = [];
const entityItems = (options: StatPanelOption[]) =>
  options.map((option) => (
    <SelectItem key={option.id} value={option.id}>{option.label}{option.you && <YouMark />}</SelectItem>
  ));

export const RightPanel = ({
  onLocationClick, onToggleTrait, onChangeWorldOption, onPersonaChange, traitCascade, onDismissTraitCascade, onRegenerateStats, sceneImageJob,
  inventorySettle, actionsBusy = false, onSetClock, mergedClockFrom, collapsed, placement = 'docked', railOpen, railDots, onShownTab, onRailOpen, onRailClose,
}: {
  /** Desktop: shows the panel's rail in place of the panel. */
  collapsed?: boolean;
  /** `drawer`: fills the side's drawer instead of the right column. */
  placement?: PanelPlacement;
  /** The rail's drawer is open, on the tab the panel shows. */
  railOpen?: boolean;
  /** The rail tabs that show a change dot. */
  railDots?: ReadonlySet<string>;
  /** Told the tab the panel shows while it is open, and null when it closes or collapses to its rail. */
  onShownTab?: (tab: string | null) => void;
  onRailOpen?: (tab: string) => void;
  onRailClose?: () => void;
  onLocationClick: () => void;
  /** The live game's equip check and inventory settle for a panel write. Absent ⇒ the operations alone land. */
  inventorySettle?: InventoryPanelSettle;
  /** Switch an owner's trait on or off mid-play; owned by GameViewer, which reverses its stat changes. */
  onToggleTrait: (traitId: string, enabled: boolean, ownerId: OwnerId, ownerName: string | null) => void;
  /** Script runs of an earlier panel action still go, so a listed action waits. */
  actionsBusy?: boolean;
  /** Move the story clock to `target`, forward or back; owned by GameViewer, which lands and lists the edit. Absent ⇒ the clock is locked. */
  onSetClock?: (target: number) => void;
  /** The start of the clock entry the next edit merges into. */
  mergedClockFrom?: number;
  /** Set a mid-game World Option; owned by GameViewer, which lists the change. */
  onChangeWorldOption: (option: ValuedWorldOption, value: WorldOptionValueOf) => void;
  /** Settle the traits after the player picks another persona. `name` is that persona's; null for None. */
  onPersonaChange: (ref: PersonaRef, name: string | null) => boolean;
  /** What the player's last trait switch or persona change turned off. */
  traitCascade: TraitCascade | null;
  onDismissTraitCascade: () => void;
  onRegenerateStats: (page: number) => void;
  sceneImageJob: 'tags' | 'image' | null;
}) => {
  const { t, i18n } = useTranslation('play');
  const { statUpdatesEnabled } = useSettings();
  const endpointTip = useEndpointTip();
  const isRevealingNarration = useGameView('isRevealingNarration');
  const activeTab = useGameView('activeTab');
  const setActiveTab = useGameViewSetter('activeTab');
  const traitsView = useGameView('traitsView');
  const setTraitsView = useGameViewSetter('traitsView');
  const setSelectedEntityId = useGameViewSetter('selectedEntityId');
  // The viewed page's stats, traits, time and deltas, read-only on a past page. The manual edits write live and
  // rebaseline the snapshot; their controls are disabled on a past page.
  const gameTime = useViewed('gameTime');
  const { commitManualStatEdit, commitManualEntityStatEdit } = usePageWrites();
  const { isViewingPast, currentPage, totalPages } = usePlayPage();
  const weather = useViewed('weather');
  const calendar = useCalendar();
  const viewLocationId = useViewLocationId();
  const savedTraits = useViewed('globalTraits');
  const viewDisabledTraitIds = useViewed('disabledTraitIds');
  const viewOwnedTraits = useViewed('ownedTraits');
  const viewAppliedTraitValues = useViewAppliedTraitValues();
  const viewEntityStatChanges = useViewEntityStatChanges();
  const viewEntityStats = useViewed('entityStats');
  const viewStatChanges = useViewStatChanges();
  const statDeltas = useStatDeltaBars();
  const itemInstances = useViewed('itemInstances');
  const viewWorldOptionValues = useViewed('worldOptionValues');
  const isWaitingForAI = usePlaythroughSlice('isWaitingForAI');
  const heldGlobalStats = usePlaythroughSlice('globalStats');
  const heldEntityStats = usePlaythroughSlice('entityStats');
  const personaRef = usePlaythroughSlice('personaRef');
  const worldItems = useGameDataOptional()?.items;
  const worldOptions = useGameDataOptional()?.options;
  const {
    locations, connections, traits, traitGroups, viewStats: globalStats, currentLocation, resolveTraitText, resolveEntityText,
    entities: cast, persona, traitEntities, traitLibrary, codeEntities, inPlay,
  } = useResolvedWorld();
  // In Chat a scroll moves the viewed turn, so the stat rows snap to it.
  const snapStats = useStatsSnap({ page: currentPage, totalPages }, useNarrationLayout() === 'chat');
  const resolvePH = usePlaceholderResolver();
  const devRoute = useDevRoute();
  React.useEffect(() => {
    if (!devRoute?.modal && devRoute?.tab && (GAME_RIGHT_PANEL_TABS as readonly string[]).includes(devRoute.tab)) {
      setActiveTab(devRoute.tab);
    }
  }, [devRoute?.modal, devRoute?.tab, setActiveTab]);
  const [isEditMode, setIsEditMode] = React.useState(false);
  // The traits actually in force on the viewed turn, and the stats they leave live. A switched-off trait
  // keeps its row (so it can be switched back on) but stops contributing anything.
  const disabledTraits = React.useMemo(() => new Set(viewDisabledTraitIds), [viewDisabledTraitIds]);
  // The save froze each chosen trait as the world stood on turn 1, so its authoring is re-read from the
  // world — otherwise a trait made switchable after this playthrough began would never get its control.
  const globalTraits = React.useMemo(() => refreshChosenTraits(savedTraits, traits), [savedTraits, traits]);
  const heldTraitIds = React.useMemo(() => new Set(globalTraits.map((t) => t.id)), [globalTraits]);
  // The one tree from the owner resolver: the player's rows at the top, then a node per present owner with
  // its owned traits and links expanded. A trait under two owners is two rows, told apart by their node.
  const gameData = useGameDataOptional();
  const avatars = usePlayAvatars();
  const ownerWorld = React.useMemo(
    () => ({ traits, traitGroups, entities: traitEntities }),
    [traits, traitGroups, traitEntities],
  );
  // A linked row's name reads its entity as the Entity Name, from the original's authored text.
  // Owner nodes follow In Scene; the player's and the library's stay. A stranger's node reads its label.
  const { inScene: sceneNow } = usePresence(isViewingPast ? currentPage : undefined);
  const traitTree = React.useMemo(() => {
    const resolveText = (text: string, owner: Entity, trait?: Trait) => (trait ? resolveTraitText(trait, text, owner) : resolveEntityText(owner, text));
    // Strangers who share a label are numbered in scene order, as the stat picker numbers them.
    const strangers = sceneNow.filter((p) => !p.known && p.label);
    const labels = new Map(numbered(strangers.map((p) => ({ id: p.entity.id, label: p.label! }))).map((o) => [o.id, o.label]));
    const inScene = inSceneTraitTree(ownerTraitTree(ownerWorld, personaRef, traitLibrary), {
      scene: new Set(sceneNow.map((p) => p.entity.id)),
      keep: new Set(traitLibrary.map((e) => e.id)),
      labels,
    });
    return withOwnerNames(
      withStrangerNames(inScene, new Set(labels.keys()), [...codeEntities.world, ...codeEntities.library], resolveText),
      { traits: gameData?.traits ?? [], traitGroups: gameData?.traitGroups ?? [] },
      resolveText,
    );
  }, [ownerWorld, personaRef, traitLibrary, sceneNow, codeEntities, gameData?.traits, gameData?.traitGroups, resolveTraitText, resolveEntityText]);
  // An owner's trait card reads that owner as the Entity Name, as the AI does.
  const resolveTreeTraitText = React.useCallback(
    (trait: Trait, text: string, ownerId: OwnerId) =>
      resolveTraitText(trait, text, ownerId === null ? null : traitTree.entityNodes.get(ownerId) ?? null),
    [traitTree, resolveTraitText],
  );
  const activeOwned = React.useMemo(() => activeOwnedTraitIds(viewOwnedTraits), [viewOwnedTraits]);
  // Every toggleable trait is available at any time, so the list holds the player's traits and the ones they
  // could take, together in authored order — owned and unowned differ only by the checkbox. A past turn shows
  // only what was held then: acquirables can't be acted on there. An entity's rows list the same way.
  const listedTraits = React.useMemo(() => {
    const globalRows = traitTree.traits.filter((t) => rowOwner(traitTree, t) === null);
    const entityRows = traitTree.traits.filter((t) => {
      const owner = rowOwner(traitTree, t);
      return owner !== null && (!!viewOwnedTraits[owner]?.chosen.includes(t.id) || (!isViewingPast && !!t.playerToggle));
    });
    const globalOrder = traitOrderIndex(globalRows, traitTree.groups);
    // A Custom Persona pick lies dormant under a world persona: it has no row until a return to None.
    const heldRows = new Set(globalRows.map((t) => t.id));
    const held = globalTraits.filter((t) => heldRows.has(t.id));
    return [...(isViewingPast ? held : listableGlobalTraits(held, globalRows, globalOrder)), ...entityRows];
  }, [isViewingPast, globalTraits, traitTree, viewOwnedTraits]);
  // The played world entity is out of the cast, and a "playing as" gate has to find it. Time Conditions read
  // the viewed turn's clock.
  const daypart = daypartAt(gameTime, calendar);
  const opening = usePlayOpening();
  // The turn on screen's stat gates: a past page reads its own.
  const viewedStatsOff = useViewedStatGatesOff(inPlay.offStats);
  const gateWorld = React.useMemo<TraitWorld>(() => ({
    traits, groups: traitGroups, entities: worldEntitiesOf(cast, persona), persona: personaRef ?? { source: 'none' }, daypart, weather, opening,
    ...(worldItems ? { items: worldItems } : {}), itemInstances, options: worldOptions, optionValues: viewWorldOptionValues,
    statGatesOff: viewedStatsOff,
    ...inPlayOwners(ownerWorld, personaRef, traitLibrary, viewOwnedTraits),
  }), [traits, traitGroups, cast, persona, personaRef, daypart, weather, opening, worldItems, itemInstances, worldOptions, viewWorldOptionValues, viewedStatsOff, ownerWorld, traitLibrary, viewOwnedTraits]);
  const viewTraitState = React.useMemo(
    () => ({ traits: globalTraits, disabledTraitIds: viewDisabledTraitIds, ownedTraits: viewOwnedTraits, appliedValues: viewAppliedTraitValues }),
    [globalTraits, viewDisabledTraitIds, viewOwnedTraits, viewAppliedTraitValues],
  );
  const statEnabled = React.useMemo(() => activeStatEnabled(globalStats, statsOffFor(viewedStatsOff, null)), [globalStats, viewedStatsOff]);
  // Stat Conditions read the viewed turn's stats.
  const gateInput = React.useMemo(
    () => traitGateInput({ ...viewTraitState, stats: globalStats, entityStats: viewEntityStats }, gateWorld),
    [viewTraitState, globalStats, viewEntityStats, gateWorld],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps -- i18n.language is the trigger for the clauses' words, not an input
  const traitGates = React.useMemo(() => gateStates(gateInput, 'ui'), [gateInput, i18n.language]);
  const { statBreakdownsOf, bodySourceOf, traitSourcesOf, effectRowsOf, playerHolders } = useModifierBreakdowns();
  const calloutOf = useStatCallouts();
  const traitSourceOf = React.useMemo(
    () => traitSourcesOf({ ...viewTraitState, stats: globalStats, entityStats: viewEntityStats }, gateWorld),
    [traitSourcesOf, viewTraitState, globalStats, viewEntityStats, gateWorld],
  );
  const forceState = React.useMemo(() => ({ ...viewTraitState, entityStats: viewEntityStats }), [viewTraitState, viewEntityStats]);
  const globalBreakdowns = React.useMemo(
    () => statBreakdownsOf(GLOBAL_STATS_HOLDER, globalStats, ownerStatTraitSources(forceState, gateWorld, null)),
    [statBreakdownsOf, globalStats, forceState, gateWorld],
  );
  const mediaOverrides = useViewedMediaOverrides();
  const entityStatsOff = React.useCallback((ownerId: string) => statsOffFor(viewedStatsOff, ownerId), [viewedStatsOff]);
  const itemImageOf = React.useCallback((instance: ItemInstance) => {
    const ref = instance.item;
    const item = ref.kind === 'item' ? worldItems?.find((i) => i.id === ref.itemId) : undefined;
    return item && visibleItemImage(item, instance, gateInput, gameData?.worldOverview.mediaList, mediaOverrides.itemPicture(instance.id));
  }, [worldItems, gateInput, gameData?.worldOverview.mediaList, mediaOverrides]);
  const inventory = useInventoryPanel(inventorySettle, itemImageOf);
  // Listed actions wait while a turn or an earlier action's scripts run (Q13).
  const actionsBlocked = isWaitingForAI || actionsBusy;
  // A manual stat edit lists (Q1); the controls wait while a turn or an item script runs (Q13).
  const statsLocked = isWaitingForAI || !!inventorySettle?.busy;
  const listStatEdit = (facts: StatFacts) => {
    if (inventorySettle?.act) inventorySettle.act(facts);
    else {
      statEditHandler({
        globalStats: () => heldGlobalStats, entityStats: () => heldEntityStats,
        commitGlobal: commitManualStatEdit, commitEntity: commitManualEntityStatEdit, revertPage: () => {},
      }).land(facts);
    }
  };
  const {
    options: entityOptions, shown: shownEntity, section: entitySection, players: playedOwners, showPicker: entitiesShowStats,
  } = useStatPanelEntity(entityStatsOff);
  // The listed entities the player doesn't play. Each tab shows the picker only when one of them has something there.
  const otherOptions = entityOptions.filter((option) => !playedOwners.some((owner) => owner.entity.id === option.id));
  const entitiesShowTraits = otherOptions.some((option) => traitTree.entityNodes.has(option.id));
  const entitiesShowInventory = otherOptions.some((option) => visibleWorn(itemInstances, { kind: 'entity', id: option.id }).length > 0);
  const playerEffects = React.useMemo(() => effectRowsOf(playerHolders), [effectRowsOf, playerHolders]);
  const otherIds = otherOptions.map((option) => option.id).join('\u0000');
  const entitiesShowEffects = React.useMemo(
    () => !!otherIds && otherIds.split('\u0000').some((id) => effectRowsOf([id]).length > 0),
    [otherIds, effectRowsOf],
  );
  // Only listed entities follow the pick: a library owner out of the scene has no picker row to reach it by.
  const effectsEntity = entitiesShowEffects ? entitySection?.entity : undefined;
  const shownEntityEffects = React.useMemo(
    () => (effectsEntity ? effectRowsOf([effectsEntity.id], (text) => resolveEntityText(effectsEntity, text)) : []),
    [effectsEntity, effectRowsOf, resolveEntityText],
  );
  const hiddenTraitOwners = new Set(otherOptions.filter((option) => option.id !== shownEntity?.id).map((option) => option.id));
  const entityPicker = (
    <div className="flex-shrink-0 px-2 pb-2">
      <Select
        value={shownEntity?.id ?? NO_ENTITY}
        onValueChange={(value) => setSelectedEntityId(value === NO_ENTITY ? null : value)}
      >
        <SelectTrigger aria-label={t(($) => $.play.panels.selectedEntity)} className="h-8 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {entityItems(entityOptions)}
          <SelectSeparator />
          <SelectItem value={NO_ENTITY}>{t(($) => $.play.panels.noEntity)}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
  const playedRows = playedOwners.filter((owner) => owner.rows.length > 0);
  // Stats the player sees besides the world's own.
  const ownersShowStats = entitiesShowStats || playedRows.length > 0;
  // Filtered for display but carrying each stat's index in the full array, which the edit slider writes back to.
  // Hidden stats stay live for the AI, regen and code — they just never render, which also drops their
  // delta chip, bar band and history deltas (all keyed off the row).
  const visibleStats = globalStats
    .map((stat, index) => ({ stat, index }))
    .filter(({ stat }) => statEnabled[stat.id] !== false && stat.hidden !== true);
  // Only stats the player can see count here, so a hidden or switched-off backing stat has no row.
  const balances = balanceRows(inventory.currencies ?? [], {
    instances: inventory.instances, placements: [], globalStats: visibleStats.map(({ stat }) => stat), statsOf: () => playedOwners.flatMap((owner) => owner.rows),
  }, inventory.items);
  // A world with no items or money to list has no Inventory tab.
  const hasInventory = inventory.items.length > 0 || inventory.instances.length > 0 || balances.length > 0 || entitiesShowInventory;
  // A world that authors Effects shows the tab, empty or not.
  const hasEffects = (gameData?.effects?.length ?? 0) > 0 || playerEffects.length > 0 || entitiesShowEffects;
  // Whether the descriptor line is part of this world's stat list at all. Held across every row so the list
  // keeps its shape as values move in and out of bands; a world that names none of them pays nothing, and a
  // stat the player never sees can't put the line there for the ones they do.
  // A world with no stat the player can see gets no Stats tab; the panel then opens on Traits.
  const hasShownStats = globalStats.some((stat) => stat.hidden !== true) || ownersShowStats;
  // A world with no Option flagged for change during play gets no Options tab.
  const playOptions = midGameOptions(gameData?.options);
  const hasOptions = playOptions.length > 0;
  const optionRows = useMemo(
    () => ({ world: { stats: gameData?.stats ?? NO_AUTHORED_STATS, statGroups: gameData?.statGroups ?? NO_STAT_GROUPS, entities: cast } }),
    [gameData?.stats, gameData?.statGroups, cast],
  );
  const shownTab = (!hasShownStats && activeTab === 'stats') || (!hasEffects && activeTab === 'effects') || (!hasInventory && activeTab === 'inventory')
    || (!hasOptions && activeTab === 'options')
    // eslint-disable-next-line i18next/no-literal-string -- a tab id
    ? 'traits' : activeTab;
  // The rail lists the same tabs as the panel.
  const statusTabs: RailTab[] = [
    ...(hasShownStats ? [{ value: 'stats', icon: StatIcon, label: t(($) => $.play.statusTabs.stats) }] : []),
    { value: 'traits', icon: TraitIcon, label: t(($) => $.play.statusTabs.traits) },
    ...(hasEffects ? [{ value: 'effects', icon: EffectIcon, label: t(($) => $.play.statusTabs.effects) }] : []),
    ...(hasInventory ? [{ value: 'inventory', icon: ItemIcon, label: t(($) => $.play.statusTabs.inventory) }] : []),
    { value: 'location', icon: LocationIcon, label: t(($) => $.play.statusTabs.location) },
    ...(hasOptions ? [{ value: 'options', icon: SlidersHorizontal, label: t(($) => $.play.statusTabs.options) }] : []),
  ];
  const anyDescriptors = visibleStats.some(({ stat }) => (stat.descriptors?.length ?? 0) > 0);
  // The author's groups decide where each row sits, so a save made before a regrouping follows it.
  const playerLayout = statPanelLayout(
    gameData?.statGroups ?? NO_STAT_GROUPS, gameData?.stats ?? NO_AUTHORED_STATS, visibleStats, ({ stat }) => stat.id,
  );

  /** One owner's stat rows, under its own groups. Keyed by owner, so a pick starts every row's band flash fresh. */
  const ownerStatRows = (owner: StatPanelOwner) => {
    const breakdowns = statBreakdownsOf(owner.entity.id, owner.rows, ownerStatTraitSources(forceState, gateWorld, owner.entity.id));
    return (
    <StatGroupSections
      key={owner.entity.id}
      nodes={statPanelLayout(owner.groups, owner.stats, owner.rows, (stat) => stat.id)}
      idOf={(stat) => stat.id}
      nameOf={(name) => resolveEntityText(owner.entity, name)}
      renderStat={(stat) => (
        <StatRow
          stat={stat}
          {...rowDelta(statDeltas, owner.entity.id, stat.id,
            isViewingPast ? (viewEntityStatChanges[owner.entity.id]?.[stat.id] ?? 0) : null)}
          page={currentPage}
          isViewingPast={isViewingPast}
          snap={snapStats}
          editable={isEditMode && !isViewingPast}
          locked={statsLocked}
          reserveDescriptorLine={owner.rows.some((row) => (row.descriptors?.length ?? 0) > 0)}
          avatarInUse={avatars.inUse(owner.entity)}
          breakdown={breakdowns[stat.id] && { view: breakdowns[stat.id] }}
          callout={isViewingPast ? undefined : { view: calloutOf(owner.entity.id, stat.id) }}
          onCommitValue={(value) => listStatEdit(
            { kind: 'stat', stat: { id: stat.id, name: stat.name }, owner: { id: owner.entity.id, name: owner.entity.name }, from: stat.value, to: value },
          )}
        />
      )}
    />
    );
  };
  // On a past page show the viewed turn's location (Location tab); live otherwise.
  const displayLocation = isViewingPast
    ? (locations.find((l) => l.id === viewLocationId) ?? currentLocation)
    : currentLocation;
  const showsWeather = hasWeather(gameData?.worldOverview.weather);

  React.useEffect(() => {
    if (collapsed || !onShownTab) return;
    onShownTab(shownTab);
    return () => onShownTab(null);
  }, [collapsed, shownTab, onShownTab]);

  if (collapsed) {
    return (
      <PanelRail side="right" label={t(($) => $.play.panels.status)} tabs={statusTabs} openTab={railOpen ? shownTab : undefined} dots={railDots} onOpen={onRailOpen} onClose={onRailClose} />
    );
  }

  const inDrawer = placement === 'drawer';
  return (
    <div className={cn(
      'relative w-full min-h-0 flex flex-col',
      // On desktop its side column sets the width.
      !inDrawer && 'grow md:h-full md:pt-[calc(var(--header-line)-1rem)]',
      inDrawer && 'grow',
    )}>
    {/* The empty strip above the column, from the window's top edge. */}
    {!inDrawer && <div aria-hidden className="game-right-column-drag hidden md:block absolute inset-x-0 -top-4 h-[var(--header-line)] pointer-events-none" />}
    <Card
      // In the drawer, with no tab strip, the panel is named by the tab it shows.
      {...(inDrawer && { role: 'region', 'aria-label': statusTabs.find((tab) => tab.value === shownTab)?.label })}
      className="w-full grow min-h-0 flex flex-col bg-background/60 border-border overflow-hidden"
    >
      <CardContent className="flex flex-col h-full overflow-hidden p-4 sm:p-1">
      <div className="mb-4 sm:mb-1 flex-shrink-0 flex flex-col gap-2">
        {/* The daypart is what the prose is written around; the exact clock waits in the tip. */}
        <ClockWait
          gameTime={gameTime}
          calendar={calendar}
          mergedFrom={mergedClockFrom}
          disabled={isViewingPast || actionsBlocked || !onSetClock}
          onSetClock={(target) => onSetClock?.(target)}
          tip={showsWeather ? `${clockLabel(gameTime, calendar)} · ${clockWeatherText(weather, !!displayLocation?.sheltered)}` : clockLabel(gameTime, calendar)}
          label={<>
            {showsWeather && React.createElement(skyWeatherIcon(weather, isDaylight(gameTime, calendar)), { className: 'h-4 w-4 shrink-0', 'aria-hidden': true })}
            {absoluteLabel(gameTime, calendar)}
          </>}
        />
        <PersonaRow onChange={onPersonaChange} disabled={actionsBlocked || isViewingPast} />
      </div>

      <Tabs value={shownTab} onValueChange={setActiveTab} className="w-full flex-grow flex flex-col overflow-hidden">
        {/* In the drawer, the rail switches tabs. */}
        {!inDrawer && (
          <CollapsingTabsList
            aria-label={t(($) => $.play.panels.status)}
            value={shownTab}
            tabs={statusTabs}
          />
        )}
        {/* `flex` is state-scoped for the same reason as on the Entities tab. */}
        <TabsContent value="stats" className="flex-grow overflow-hidden flex-col data-[state=active]:flex">
          {entitiesShowStats && entityPicker}
          <ScrollArea className="min-h-0 flex-grow relative">
            {/* pb-12 lets the last row scroll clear of the corner buttons. */}
            <div className="space-y-2 pb-12">
              {visibleStats.length > 0 && (
                <PanelOwnerCard role="region" aria-label={t(($) => $.play.panels.globalStats)} data-testid="global-stats" name={t(($) => $.play.panels.global)}>
                  <StatGroupSections
                    nodes={playerLayout}
                    idOf={({ stat }) => stat.id}
                    nameOf={resolvePH}
                    renderStat={({ stat }) => {
                      const key = stat.name.toLowerCase();
                      return (
                        <StatRow
                          stat={stat}
                          {...rowDelta(statDeltas, null, key, isViewingPast ? (viewStatChanges[key] || 0) : null)}
                          page={currentPage}
                          isViewingPast={isViewingPast}
                          snap={snapStats}
                          editable={isEditMode && !isViewingPast}
                          locked={statsLocked}
                          reserveDescriptorLine={anyDescriptors}
                          avatarInUse={!!avatars.played}
                          breakdown={globalBreakdowns[stat.id] && { view: globalBreakdowns[stat.id] }}
                          callout={isViewingPast ? undefined : { view: calloutOf(GLOBAL_STATS_HOLDER, stat.id) }}
                          onCommitValue={(value) => listStatEdit({ kind: 'stat', stat: { id: stat.id, name: stat.name }, from: stat.value, to: value })}
                        />
                      );
                    }}
                  />
                </PanelOwnerCard>
              )}
              {playedRows.map((owner) => (
                <PanelOwnerCard
                  key={owner.entity.id}
                  role="region"
                  aria-label={t(($) => $.play.panels.ownerStats, { name: owner.entity.name })}
                  data-testid="persona-stats"
                  name={owner.entity.name}
                  entity
                  you
                >
                  {ownerStatRows(owner)}
                </PanelOwnerCard>
              ))}
              {entitiesShowStats && shownEntity && entitySection && (
                <PanelOwnerCard
                  // Keyed by entity, so a new pick opens its card.
                  key={shownEntity.id}
                  role="region"
                  aria-label={t(($) => $.play.panels.ownerStats, { name: shownEntity.label })}
                  data-testid="entity-stats"
                  name={shownEntity.label}
                  entity
                >
                  {entitySection.rows.length === 0 ? (
                    <p role="status" className="py-4 text-center text-muted-foreground">{t(($) => $.play.panels.noStats)}</p>
                  ) : ownerStatRows(entitySection)}
                </PanelOwnerCard>
              )}
            </div>
            <StatsActions
              className="absolute bottom-2 right-2"
              past={isViewingPast}
              busy={totalPages === 0 || isWaitingForAI || isRevealingNarration || sceneImageJob !== null}
              editing={isEditMode}
              onEditingChange={setIsEditMode}
              onRegenerate={statUpdatesEnabled && (globalStats.length > 0 || ownersShowStats) ? () => onRegenerateStats(currentPage) : undefined}
              endpointLine={endpointTip('statUpdates')}
            />
          </ScrollArea>
        </TabsContent>
        <TabsContent value="traits" className="flex-grow overflow-hidden flex-col data-[state=active]:flex">
          {entitiesShowTraits && entityPicker}
          <div className="min-h-0 flex-grow">
            {/* Unticked whether it was switched off or never taken — the panel draws no line between the two,
                because a trait that can be taken at will makes "owned" a distinction without a difference. */}
            <TraitsTab
              traits={listedTraits}
              groups={traitTree.groups}
              entityNodes={traitTree.entityNodes}
              playerEntityIds={playerEntityIds(traitTree)}
              stats={globalStats}
              ownerStats={viewEntityStats}
              isOff={(id, ownerId) => (ownerId === null
                ? disabledTraits.has(id) || !heldTraitIds.has(id)
                : !activeOwned[ownerId]?.includes(id))}
              readOnly={isViewingPast || actionsBlocked}
              onToggleTrait={(traitId, enabled, ownerId) => onToggleTrait(traitId, enabled, ownerId, ownerId === null ? null : traitTree.entityNodes.get(ownerId)?.name ?? null)}
              resolveTraitText={resolveTreeTraitText}
              hiddenOwners={hiddenTraitOwners}
              emptyOwner={entitiesShowTraits && entitySection && !traitTree.entityNodes.has(entitySection.entity.id) ? shownEntity?.label : undefined}
              view={traitsView}
              setView={setTraitsView}
              gates={traitGates}
              avatarInUse={(ownerId) => {
                if (ownerId === null) return !!avatars.played;
                const entity = traitTree.entityNodes.get(ownerId);
                return !!entity && avatars.inUse(entity);
              }}
              sourcesOf={traitSourceOf}
              cascade={traitCascade}
              onDismissCascade={onDismissTraitCascade}
            />
          </div>
        </TabsContent>
        {hasEffects && (
          <TabsContent value="effects" className="flex-grow overflow-hidden flex-col data-[state=active]:flex">
            {entitiesShowEffects && entityPicker}
            <div className="min-h-0 flex-grow">
              <EffectsTab
                owners={[
                  { key: 'you', ownerName: null, rows: playerEffects },
                  ...(entitiesShowEffects && shownEntity && entitySection
                    ? [{ key: shownEntity.id, ownerName: shownEntity.label, rows: shownEntityEffects }] : []),
                ]}
              />
            </div>
          </TabsContent>
        )}
        {hasInventory && (
          <TabsContent value="inventory" className="flex-grow overflow-hidden flex-col data-[state=active]:flex">
            {entitiesShowInventory && entityPicker}
            <div className="min-h-0 flex-grow">
              <InventoryTab
                {...inventory}
                bodySource={bodySourceOf('') ?? undefined}
                balances={balances}
                entityCard={entitiesShowInventory && shownEntity && entitySection && (
                  <PanelOwnerCard
                    key={shownEntity.id}
                    role="region"
                    aria-label={t(($) => $.play.inventory.ownerLabel, { name: shownEntity.label })}
                    name={shownEntity.label}
                    entity
                    className="mt-2"
                  >
                    <EntityBodySource entity={entitySection.entity} />
                    {visibleWorn(itemInstances, { kind: 'entity', id: entitySection.entity.id }).length === 0 ? (
                      <p role="status" className="px-2 py-2 text-label text-muted-foreground">{t(($) => $.play.panels.nothingEquipped)}</p>
                    ) : (
                      <div className="px-2 py-1"><EntityEquipped entity={entitySection.entity} settle={inventorySettle} /></div>
                    )}
                  </PanelOwnerCard>
                )}
              />
            </div>
          </TabsContent>
        )}
        <TabsContent value="location" className="flex-grow overflow-hidden">
          <ScrollArea className="h-[calc(100%-1rem)]">
            <LocationTabBody
              location={displayLocation}
              locations={locations}
              connections={connections}
              resolveText={resolvePH}
              past={isViewingPast}
              disabled={actionsBlocked}
              onLocationClick={onLocationClick}
            />
          </ScrollArea>
        </TabsContent>
        {hasOptions && (
          <TabsContent value="options" className="flex-grow overflow-hidden">
            <WorldOptionsTab
              options={playOptions}
              values={viewWorldOptionValues}
              disabled={actionsBlocked || isViewingPast}
              onChange={onChangeWorldOption}
              resolveText={resolvePH}
              rows={optionRows}
            />
          </TabsContent>
        )}
      </Tabs>
      {isViewingPast && (
        <p className="text-center text-meta font-medium text-primary bg-primary/10 rounded py-0.5 mt-2 flex-shrink-0">
          {t(($) => $.play.panels.viewingTurn, { page: currentPage, total: totalPages })}
        </p>
      )}
    </CardContent>
  </Card>
    </div>
  );
};
