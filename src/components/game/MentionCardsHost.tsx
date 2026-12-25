import { useCallback, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { useGameActions } from '@/contexts/GameActionsContext';
import { useGameData } from '@/contexts/GameDataContext';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import { useGameViewSetter } from '@/contexts/useGameViewSlice';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useSettings } from '@/contexts/SettingsContext';
import { contributeTurn } from '@/lib/coref/correctionContribution';
import { turnNarration } from '@/lib/coref/mentionReadings';
import { speakerColors } from '@/lib/coref/speakerPalette';
import { useContributeAccess } from '@/lib/coref/useContributeAccess';
import { useCorrectionContribution } from '@/lib/coref/useContributeAsk';
import { buildPlayerViewEntities, type PlayerViewEntity } from '@/lib/formaquestion/playerView';
import { visibleImages } from '@/lib/imageVisibility';
import { inPlayWorldData } from '@/lib/inPlayWorld';
import { shallowEqualRow, useKeepEqualMap } from '@/lib/keepEqualMap';
import { mediaOverrideReader, personaEntityId } from '@/lib/mediaOverrides';
import { closedTurns } from '@/lib/memoryView';
import { discoveredAsEntities } from '@/lib/runtimeCharacters';
import { usePresence } from '@/lib/usePresence';
import { useCurrentGates } from '@/lib/useViewedGates';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { useAllEntities } from '@/lib/useAllEntities';
import { cardColors, MentionCardsProvider, mentionCardRows, pickListBase, type CardCorrection } from './MentionCards';

const NO_CARD_ROWS: ReadonlyMap<string, PlayerViewEntity> = new Map();
const NO_PICK_IDS: ReadonlySet<string> = new Set();

/**
 * The mention cards provider over the game's own state: the Player View's rows and the speaker colors they allow,
 * only while Character Mentions is on. Equal content keeps the previous maps, so the narration renderer never
 * remounts for it. The pick list's base goes to the Game View Store for the bound pick action.
 */
export function MentionCardsHost({ children }: { children: ReactNode }) {
  const settings = useSettings();
  const playStore = usePlaythroughStore();
  const { playEntities: authoredEntities, locations: authoredLocations, connections: authoredConnections, worldOverview, worldId } = useGameData();
  const { persona, inPlay, resolvePH, resolveEntityText, currentLocation } = useResolvedWorld();
  const { gateInput: liveGate } = useCurrentGates();
  const { byId: presenceById } = usePresence();
  const history = usePlaythroughSlice('fullMessageHistory');
  const gameStates = usePlaythroughSlice('gameStates');
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  const entityPositions = usePlaythroughSlice('entityPositions');
  const genericStates = usePlaythroughSlice('genericStates');
  const entityHides = usePlaythroughSlice('entityHides');
  const uniqueStates = usePlaythroughSlice('uniqueStates');
  const metEntities = usePlaythroughSlice('metEntities');
  const strangerAliases = usePlaythroughSlice('strangerAliases');
  const visibleEntities = usePlaythroughSlice('visibleEntities');
  const mediaOverrides = usePlaythroughSlice('mediaOverrides');
  const personaRef = usePlaythroughSlice('personaRef');
  const { narrationTools } = useGameActions();
  const setPickBase = useGameViewSetter('mentionPickBase');
  const mediaList = worldOverview?.mediaList;

  // What scripts set in place of the authored media. Mention cards rebuild only when an override changes, so they
  // read no per-place copy (positions move every turn).
  const mentionMediaOverrides = useMemo(
    () => mediaOverrideReader(mediaOverrides, mediaList, { personaId: personaEntityId(personaRef) }),
    [mediaOverrides, mediaList, personaRef],
  );
  const quoteColors = useMemo(
    () => speakerColors([...authoredEntities, ...discoveredAsEntities(discoveredEntities)], persona?.entity),
    [authoredEntities, discoveredEntities, persona],
  );
  const closedTurnCount = useMemo(() => closedTurns(history), [history]);
  const mentionWorld = useMemo(
    () => inPlayWorldData({ entities: authoredEntities, locations: authoredLocations, connections: authoredConnections }, inPlay),
    [authoredEntities, authoredLocations, authoredConnections, inPlay],
  );
  const savedVisible = useMemo(() => gameStates.slice(0, closedTurnCount).map((s) => s.visibleEntities), [gameStates, closedTurnCount]);
  const currentLocationId = currentLocation?.id;
  const { cardRows, pickBase } = useMemo(() => {
    if (!settings.characterMentions) return { cardRows: NO_CARD_ROWS, pickBase: NO_PICK_IDS };
    const view = {
      entities: buildPlayerViewEntities({
        world: mentionWorld,
        current: { discoveredEntities, entityPositions, genericStates, entityHides, uniqueStates, locationId: currentLocationId, metEntities: [...metEntities], strangerAliases },
        savedVisible, currentVisible: visibleEntities, persona: persona?.entity ?? null, resolve: resolvePH, isEntityOn: inPlay.isEntityOn,
        gate: liveGate, media: mediaList, mediaOverrides: mentionMediaOverrides,
      }),
    };
    return {
      cardRows: mentionCardRows(view, presenceById, {
        imageOf: (entity) => visibleImages(entity, liveGate, mediaList, mentionMediaOverrides.entityPicture(entity.id))[0]?.data,
        describe: (entity) => (entity.strangerDescription ? resolveEntityText(entity, entity.strangerDescription) : ''),
      }),
      pickBase: pickListBase(view, presenceById, metEntities),
    };
  }, [settings.characterMentions, mentionWorld, discoveredEntities, entityPositions, genericStates, entityHides, uniqueStates, currentLocationId, metEntities,
    strangerAliases, savedVisible, visibleEntities, persona, resolvePH, inPlay, liveGate, mediaList, mentionMediaOverrides, presenceById, resolveEntityText]);
  const steadyCardRows = useKeepEqualMap(cardRows, shallowEqualRow);
  const shownQuoteColors = useKeepEqualMap(useMemo(() => cardColors(quoteColors, steadyCardRows), [quoteColors, steadyCardRows]));
  useLayoutEffect(() => setPickBase(pickBase), [pickBase, setPickBase]);

  // A card's correction joins its turn, against the narration that turn's reading read. With Contribute
  // Corrections on, the turn's passage and every correction for it so far go to the review queue; the first
  // correction of an account never asked asks once (Q64).
  const contributeAccess = useContributeAccess();
  const allEntities = useAllEntities();
  // The send reads the stores when it runs, so two corrections that land before a render both go.
  const sendTurnCorrections = useCallback((optedInAccount: string, turnId: string) => {
    const passage = turnNarration(playStore.get('fullMessageHistory'), turnId);
    if (passage === undefined) return;
    void contributeTurn(optedInAccount, contributeAccess, {
      worldId: worldId ? String(worldId) : null,
      passage,
      entry: playStore.get('mentionReadings')[turnId],
      corrections: playStore.get('mentionCorrections')[turnId]?.corrections ?? [],
      entities: allEntities,
      persona: persona?.entity,
    });
  }, [playStore, contributeAccess, worldId, allEntities, persona]);
  const { corrected, asks, answerContribute } = useCorrectionContribution(
    settings.contributeCorrections, settings.setContributeCorrections, contributeAccess, sendTurnCorrections,
  );
  const { correctMention, pickable } = narrationTools;
  const onCorrect = useCallback((correction: CardCorrection) => {
    correctMention(correction);
    corrected(correction.turnId);
  }, [correctMention, corrected]);

  return (
    <MentionCardsProvider colors={shownQuoteColors} rows={steadyCardRows} onCorrect={onCorrect} pickable={pickable} askContribute={asks} onContributeAnswer={answerContribute}>
      {children}
    </MentionCardsProvider>
  );
}
