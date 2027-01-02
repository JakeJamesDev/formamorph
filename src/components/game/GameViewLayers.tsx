// The game view's layers and dialogs: each reads its own slices, so a write renders the layer, never the view.
import { memo, useCallback, useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { useGameData } from '@/contexts/GameDataContext';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useGameView } from '@/contexts/useGameViewSlice';
import { useCalendar, useViewed, useViewLocationId, viewedLocationOf } from '@/contexts/usePlayView';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { useAllEntities } from '@/lib/useAllEntities';
import { useLocationBackdrop, useMapBackdrop } from '@/lib/useLocationBackdrop';
import { useViewedGates } from '@/lib/useViewedGates';
import { useViewedPlaces } from '@/lib/useViewedPlaces';
import { usePresence } from '@/lib/usePresence';
import { useTurnParticipants } from '@/lib/useTurnParticipants';
import { usePersonaNotice } from '@/lib/usePersonaNotice';
import { mapReach, mapRoster } from '@/lib/mapRoster';
import { buildDiaries, diaryOf, readEntryCount } from '@/lib/diaryView';
import type { CharacterRef } from '@/lib/turnParticipants';
import { weatherView } from '@/lib/weatherView';
import { isDaylight, type WeatherChange } from '@/lib/weather';
import { isLayeredPicture } from '@/lib/layeredImages';
import { resolveSound } from '@/lib/mediaSounds';
import { mediaOverrideReader, personaEntityId, soundWithOverride } from '@/lib/mediaOverrides';
import { useLoopingAudio } from '@/hooks/useLoopingAudio';
import { learnSpeakerNames } from '@/lib/coref/learnedSpeakerNames';
import { characterMentions, useCharacterMentionsState } from '@/lib/coref/characterMentionsApp';
import { useTurnMentionReadings } from '@/lib/coref/useTurnMentionReadings';
import type { BackgroundPassQueue } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import { LocationBackdrop } from './LocationBackdrop';
import { useBackdropSwap } from './useBackdropSwap';
import { WeatherBackground } from './WeatherBackground';
import { WeatherForeground } from './WeatherForeground';
import ReadmeModal from './ReadmeModal';
import { SettledEntityModal } from './SettledEntityModal';
import { StrangerModal } from '@/components/modals/StrangerModal';
import { LocationModal } from '@/components/modals/LocationModal';
import { DevWeatherBar, type DevBackdrop } from '@/components/dev/DevWeatherBar';
import { MentionReadingDevDialog } from '@/components/dev/MentionReadingDevDialog';
import type { Entity, GameLocation, WeatherKind } from '@/types';

/** The location art for the turn on screen: the paged turn's place when browsing history, else the live one. */
function useGameBackdrop() {
  const resolved = useResolvedWorld();
  const { place: viewLocation } = useViewedPlaces(resolved, useViewedGates().inPlay);
  const { currentLocation } = resolved;
  return { viewLocation, currentLocation, ...useLocationBackdrop(viewLocation) };
}

/** The location art, the weather over it and, in DEV, the weather bar. */
export const GameBackdrop = memo(function GameBackdrop({
  locationBackground, weatherBackground, weatherForeground, backgroundOverlay, uiHidden, reducedMotion, weatherOn, weatherChange,
  devBackdrop, onNextDevBackdrop, onFireWeather,
}: {
  locationBackground: boolean;
  weatherBackground: boolean;
  weatherForeground: boolean;
  backgroundOverlay: number;
  uiHidden: boolean;
  reducedMotion: boolean;
  weatherOn: boolean;
  weatherChange: { change: WeatherChange | null; seq: number } | null;
  devBackdrop: DevBackdrop | null;
  onNextDevBackdrop: () => void;
  onFireWeather: (kind: WeatherKind) => void;
}) {
  const { viewLocation, currentLocation, picture: backdrop, mask: backdropMask } = useGameBackdrop();
  const calendar = useCalendar();
  const viewWeather = useViewed('weather');
  const viewGameTime = useViewed('gameTime');
  const weather = usePlaythroughSlice('weather');
  const gameTime = usePlaythroughSlice('gameTime');
  const { gameTime: setGameTime } = usePlaythroughStore().setters;
  // The dev weather bar's backdrop override draws with no mask.
  const weatherBg = weatherView({
    weatherOn,
    worldWeather: viewWeather,
    sheltered: !!viewLocation?.sheltered,
    locationArt: locationBackground && !!backdrop && !devBackdrop,
    mask: backdropMask,
    daylight: isDaylight(viewGameTime, calendar),
    background: weatherBackground,
    foreground: false,
    reducedMotion,
    change: null,
  }).background;
  // The foreground follows the live game, not the paged turn.
  const weatherFg = weatherView({
    weatherOn,
    worldWeather: weather,
    sheltered: !!currentLocation?.sheltered,
    locationArt: false,
    mask: undefined,
    daylight: isDaylight(gameTime, calendar),
    background: false,
    foreground: weatherForeground,
    reducedMotion,
    change: weatherChange?.change ?? null,
  }).foreground;
  const art = backdrop && (isLayeredPicture(backdrop) ? backdrop.canvas : backdrop);
  const swap = useBackdropSwap(!!viewLocation, { mask: weatherBg.mask, art }, !!(locationBackground || devBackdrop));
  return (
    <>
      {(locationBackground || devBackdrop) && (
        <LocationBackdrop
          image={devBackdrop?.data ?? backdrop}
          mask={weatherBg.mask}
          overlay={backgroundOverlay}
          overlayHidden={uiHidden}
          instant={swap.instant || reducedMotion}
          onChange={swap.onChange}
        />
      )}
      <WeatherBackground
        kind={weatherBg.kind}
        mode={weatherBg.mode}
        plain={!devBackdrop && (!locationBackground || !backdrop)}
        mask={swap.mask.mask}
        art={swap.mask.art}
        hidden={swap.hidden}
      />
      <WeatherForeground kind={weatherFg} play={weatherChange?.seq ?? 0} />
      {/* DEV: `#dev?…&weatherBar` shows a bar that steps through every weather, flips day and night and swaps backdrop art. */}
      {import.meta.env.DEV && window.location.hash.includes('weatherBar') && (
        <DevWeatherBar
          kind={weather}
          onKind={onFireWeather}
          day={isDaylight(gameTime, calendar)}
          onToggleDay={() => setGameTime((t) => t + (calendar?.hoursPerDay ?? 24) / 2)}
          backdrop={devBackdrop?.name ?? null}
          onNextBackdrop={onNextDevBackdrop}
        />
      )}
    </>
  );
});

/** The location's other visible pictures, paged in from the screen edges while the UI is hidden. */
export function BackdropPager() {
  const { t } = useTranslation('game');
  const { count, onStep } = useGameBackdrop();
  if (count <= 1) return null;
  return ([-1, 1] as const).map((dir) => (
    <Tip key={dir} tip={dir < 0 ? t(($) => $.game.gallery.previousImage) : t(($) => $.game.gallery.nextImage)}>
      <Button
        onClick={() => onStep(dir)}
        className={`absolute top-1/2 -translate-y-1/2 ${dir < 0 ? "left-2" : "right-2"} z-30 flex items-center justify-center rounded-full w-10 h-10 p-0 transition-opacity opacity-0 hover:opacity-100 focus-visible:opacity-100`}
      >
        {dir < 0 ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
      </Button>
    </Tip>
  ));
}

/** The world's README, its chips resolved like any other authored text. */
export function GameReadme({ readme, ...modal }: Omit<React.ComponentProps<typeof ReadmeModal>, 'readme'> & { readme: string }) {
  const { resolvePH } = useResolvedWorld();
  const resolved = useMemo(() => resolvePH(readme), [resolvePH, readme]);
  return <ReadmeModal readme={resolved} {...modal} />;
}

/** The stranger popup for one entity of the cast. */
export function GameStrangerDialog({ entityId, label, onClose }: { entityId: string; label: string; onClose: () => void }) {
  const allEntities = useAllEntities();
  return (
    <StrangerModal
      entity={allEntities.find((e) => e.id === entityId) ?? null}
      label={label}
      isOpen
      onOpenChange={(open) => { if (!open) onClose(); }}
    />
  );
}

/** The character popup for the entity named `name`, with a discovered character's edit and regenerate. */
export function GameEntityDialog({ name, isOpen, onOpenChange, passQueue, onSaveDescription, onRegenerate, onOpenDiary }: {
  name: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  passQueue: BackgroundPassQueue | null;
  onSaveDescription: (entityId: string, text: string) => void;
  onRegenerate: (entity: Entity, signal: AbortSignal) => Promise<string | null | undefined>;
  onOpenDiary: (who: CharacterRef) => void;
}) {
  const allEntities = useAllEntities();
  const { persona } = useResolvedWorld();
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  const history = usePlaythroughSlice('fullMessageHistory');
  const turnTextEdits = usePlaythroughSlice('turnTextEdits');
  const participants = useTurnParticipants(allEntities);
  // Read only while the popup is open, so a turn does not rebuild every diary.
  const diaries = useMemo(
    () => (isOpen ? buildDiaries(history, turnTextEdits, participants) : []), [isOpen, history, turnTextEdits, participants],
  );
  /** A regeneration waits behind the turn, a scene render and running passes, so it never contends with them for a single local GPU. */
  const subscribePasses = useCallback((listener: () => void) => passQueue?.subscribe(listener) ?? (() => {}), [passQueue]);
  const regenWaiting = useSyncExternalStore(subscribePasses, () => passQueue?.waiting() ?? false);
  // A runtime-discovered character only ever gets the one generated description, stored as the AI-facing field, so
  // show that as its player description. An authored entity's aiDescription is author-only notes and never shows.
  // The persona opens from the Entities tab too, though it is never part of the cast.
  const found = allEntities.find((f) => f.name === name) ?? (persona?.entity.name === name ? persona.entity : null);
  const isDiscovered = !!found && discoveredEntities.some((d) => d.entity.name === found.name);
  const shown = found && isDiscovered && !found.playerDescription?.trim() ? { ...found, playerDescription: found.aiDescription } : found;
  return (
    <SettledEntityModal
      entity={shown}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      // Edit and regenerate are offered for discovered characters only; an authored entity belongs to the world.
      editing={found && isDiscovered ? {
        waiting: regenWaiting,
        onSave: (text) => onSaveDescription(found.id, text),
        onRegenerate: (signal) => onRegenerate(found, signal),
      } : undefined}
      diary={found ? { count: readEntryCount(diaries, found), onOpen: () => onOpenDiary(diaryOf(diaries, found) ?? found) } : undefined}
    />
  );
}

/** The Map dialog, over the in-play places and the live roster within reach. */
export function GameLocationDialog({ isOpen, onOpenChange, changeLocation }: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  changeLocation: (to: GameLocation) => void;
}) {
  const { locations, connections, currentLocation, resolvePH, inPlay } = useResolvedWorld();
  const { worldOverview } = useGameData();
  // Every entity where it stands, named or unknown by what the player has heard.
  const { byId: presenceById } = usePresence();
  const reach = useMemo(() => mapReach(currentLocation?.id, locations, connections), [currentLocation?.id, locations, connections]);
  const entitiesAt = useMemo(() => mapRoster(presenceById.values(), reach), [presenceById, reach]);
  const mapBackground = useMapBackdrop(worldOverview);
  /** The travel gate from where the player stands (Q3). */
  const canEnter = useCallback((id: string) => inPlay.canEnter(currentLocation?.id, id), [inPlay, currentLocation]);
  return (
    <LocationModal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      locations={locations}
      connections={connections}
      currentLocationId={currentLocation?.id ?? null}
      entitiesAt={entitiesAt}
      mapBackground={mapBackground}
      changeLocation={changeLocation}
      resolveText={resolvePH}
      canEnter={canEnter}
      lockLineOf={inPlay.lockLine}
    />
  );
}

/** DEV: the Mention Reading of the playthrough's turns. */
export function GameMentionReadingDevDialog({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const history = usePlaythroughSlice('fullMessageHistory');
  const readings = usePlaythroughSlice('mentionReadings');
  const cast = useAllEntities();
  return <MentionReadingDevDialog open onOpenChange={onOpenChange} history={history} readings={readings} cast={cast} />;
}

/** Reads each finished turn's Mention Reading in the background. Renders nothing. */
export function TurnMentionReader() {
  const characterMentionsState = useCharacterMentionsState();
  const history = usePlaythroughSlice('fullMessageHistory');
  const busy = usePlaythroughSlice('isWaitingForAI');
  const readings = usePlaythroughSlice('mentionReadings');
  const corrections = usePlaythroughSlice('mentionCorrections');
  const { mentionReadings: setReadings } = usePlaythroughStore().setters;
  const cast = useAllEntities();
  const { persona, playerNames } = useResolvedWorld();
  const personaId = persona?.entity.id;
  const player = useMemo(() => (personaId ? { id: personaId, names: playerNames } : undefined), [personaId, playerNames]);
  const learnedNames = useMemo(
    () => learnSpeakerNames(history, readings, corrections, cast, player ? { player } : {}),
    [history, readings, corrections, cast, player],
  );
  useTurnMentionReadings({
    controller: characterMentions(),
    ready: characterMentionsState.status === 'ready',
    history,
    busy,
    readings,
    setReadings,
    cast,
    player,
    learnedNames,
  });
  return null;
}

/** Shows the persona notice once per unresolved persona. Renders nothing. */
export function PersonaNotice() {
  usePersonaNotice();
  return null;
}

/** The world's music and the shown location's ambience, with what scripts set in place of the authored media. */
export function GameSoundtrack({ bgmEnabled, musicVolume }: { bgmEnabled: boolean; musicVolume: number }) {
  const { worldOverview, locations } = useGameData();
  const mediaOverrides = usePlaythroughSlice('mediaOverrides');
  const genericStates = usePlaythroughSlice('genericStates');
  const currentLocation = usePlaythroughSlice('currentLocation');
  const personaRef = usePlaythroughSlice('personaRef');
  const ambientSound = useGameView('ambientSound');
  // The ambience is the shown turn's place under that turn's overrides; the music stays live.
  const viewOverrides = useViewed('mediaOverrides');
  const placeId = viewedLocationOf(useViewLocationId(), locations, currentLocation)?.id;
  const liveMedia = useMemo(() => mediaOverrideReader(mediaOverrides, worldOverview?.mediaList, {
    genericStates, locationId: currentLocation?.id, personaId: personaEntityId(personaRef),
  }), [mediaOverrides, worldOverview?.mediaList, genericStates, currentLocation?.id, personaRef]);
  useLoopingAudio(bgmEnabled ? resolveSound(soundWithOverride(worldOverview?.bgm, liveMedia.music()), worldOverview?.mediaList)?.data : null, musicVolume);
  const viewedMedia = useMemo(
    () => mediaOverrideReader(viewOverrides, worldOverview?.mediaList, {}), [viewOverrides, worldOverview?.mediaList],
  );
  useLoopingAudio(resolveSound(
    soundWithOverride(ambientSound, placeId ? viewedMedia.location(placeId, 'ambience') : undefined), worldOverview?.mediaList,
  )?.data);
  return null;
}
