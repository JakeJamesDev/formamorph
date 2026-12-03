import { useEffect } from 'react';
import { useEditingDraft } from '@/lib/useEditingDraft';
import { useRenameField } from '@/lib/useCodeRename';
import { statCodeName } from '@/lib/statCodeNames';
import { useGameData } from '@/contexts/GameDataContext';
import { entitiesInTreeOrder } from '@/lib/entityGroupTree';
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { PanelTabContent, PanelTabs } from '@/components/ui/panel-tabs';
import AiGenerateButton from "@/components/AiGenerateButton";
import PlaceholderField, { PlaceholderNameField } from "@/components/prompt/PlaceholderField";
import { labelPlaceholders } from '@/lib/placementLetters';
import { MediaSoundSlot } from './MediaSoundSlot';
import { LocationImageField } from './LocationImageField';
import LocationConnections, { type ConnectionOpen } from './LocationConnections';
import LocationKnownHere from './LocationKnownHere';
import LocationEntitiesHere from './LocationEntitiesHere';
import type { EntityPick } from './useEntityPick';
import { LocationOpenings } from './OpeningsPanel';
import { useEditorMode } from '@/lib/editorMode';
import { HelpButton } from '@/components/HelpButton';
import { HintInfo } from '@/components/SettingsRows';
import { gatedLocationAbove, hasEnabledGate, hasLockGate } from '@/lib/inPlayGates';
import { UNNAMED_LOCATION } from '@/lib/locationCanvas';
import { PlaceholderPinRows } from '@/components/editor/PlaceholderPinRows';
import { LocationEnabledField, LocationLockField } from '@/components/editor/HostGateField';
import PlacementsSection from './PlacementsSection';
import { locationPanelTabsFor, locationTabForField, type LocationPanelTab } from '@/views/locationPanelTabs';
import type { Entity, FocusFieldHint, GameLocation, PlaceholderPin } from '@/types';
import { fieldFrame } from '@/lib/historyField';
import { AI_SUMMARY_HINT } from './EntityFields';
import { hasWeather, weatherKindsOf } from '@/lib/weather';

/**
 * Right-panel editor for one location: its fields split across Details, Presence, Media, Pins and Openings.
 *
 * The panel remounts per location, so the chosen tab is the editor's to hold and arrives as a prop. The
 * background image sits on Media rather than beside the name: a location has one slot and it is a backdrop,
 * so it does not earn a column the way an entity's portrait does.
 *
 * `focusField` is the search target the find bar just navigated to. A hit on a tab that isn't showing has no
 * field to mark, so the panel opens the owning tab; the same hint the entity and Overview panels take.
 */
/** The long form behind the Starting Location ⓘ. The row has no room for a line, so the label decides and
 *  the popover defines. */
export const STARTING_INFO = `**Starting Location** marks where a new game can begin

- With one, every new game starts there
- With several, the player picks one, or the game picks at random
- With none, any location can be the start`;

export const SHELTERED_INFO = 'Hides the weather from the player while they are here. The weather keeps running outside. Child locations are not Sheltered unless you mark them.';

/** The ⓘ body beside a location's Locked Text. */
export const LOCKED_TEXT_INFO = `Shows on the player’s **List** and **Map** while this location is locked

- Leave it blank to show the nearest lock’s text, or what unlocks it
- The nearest lock is on this location, or on the closest location above whose own requirements lock it`;

/** Why Locked Text is disabled. */
const LOCKED_TEXT_NEEDS_LOCK = 'Add a requirement to "Unlocked" to write this';

const LocationManager = ({ location, tab, onTabChange, focusField, connectionOpen, onConnectionOpened, onOpenEntityRoutine, entityPick }: {
  location: GameLocation;
  tab: LocationPanelTab;
  onTabChange: (tab: LocationPanelTab) => void;
  focusField?: FocusFieldHint | null;
  /** A Connection row the Connections tab should open. */
  connectionOpen?: ConnectionOpen | null;
  onConnectionOpened?: () => void;
  /** Opens an entity's Routine tab from its line in Entities Here. */
  onOpenEntityRoutine?: (entityId: string) => void;
  /** The World Editor's entity pick, which a selected Presence row is. */
  entityPick?: EntityPick;
}) => {
  const world = useGameData();
  const { updateLocation, entities, updateEntity, entityGroups, placeholders, placementLetters, placeholderOwners } = world;
  const { draft: editingLocation, setField: handleChange, apply } = useEditingDraft(location, updateLocation);
  const { advanced } = useEditorMode();
  const weatherKinds = weatherKindsOf(world.worldOverview);
  const weatherOn = hasWeather(world.worldOverview?.weather);
  // `location.move` names a place by its code name, so the rename offer compares the names the way code reads them.
  const rename = useRenameField({
    root: 'locations',
    value: editingLocation.name ?? '',
    siblings: world.locations,
    ownId: location.id,
    codeNameOf: (name) => statCodeName(name, placeholders),
  });
  const pins = editingLocation?.placeholderPins ?? [];
  const setPins = (next: PlaceholderPin[]) => apply({ placeholderPins: next.length ? next : undefined });

  // Membership is entity-owned, so location-first authoring writes each changed Generic entity's own Starts.
  const treeOrder = entitiesInTreeOrder(entityGroups, entities);
  const label = (name: string) => labelPlaceholders(name, placeholders, { letters: placementLetters, owners: placeholderOwners });
  const entityLabel = (e: Entity) => label(e.name);
  const locationLabel = (id: string) => {
    const found = world.locations.find((l) => l.id === id);
    return found ? label(found.name) : 'Unknown Location';
  };
  const followed = (hasGate: (l: GameLocation) => boolean) => {
    const above = gatedLocationAbove(world.locations, location.id, hasGate);
    return above && (label(above.name).trim() || UNNAMED_LOCATION);
  };
  // Before the reveal, which is a timer behind this render: the field it looks for has to be mounting by
  // then. A key no tab claims leaves the panel where the author put it.
  useEffect(() => {
    const owning = focusField ? locationTabForField(focusField.fieldKey) : null;
    if (owning) onTabChange(owning);
  }, [focusField, onTabChange]);

  if (!editingLocation) return null;

  const lockFollows = followed(hasLockGate);
  const lockedTextWaits = !editingLocation.lockedText?.trim() && !hasLockGate(editingLocation) && !lockFollows;

  const tabs = locationPanelTabsFor(advanced);

  return (
    <PanelTabs tabs={tabs} value={tab} onValueChange={onTabChange} stripLabel="Location Fields" surfaceTabs="worldEditorLocation" focus={{ kind: 'location', id: location.id, name: location.name }}>

      <PanelTabContent value="details">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div data-tour-anchor="location-name" className="min-w-0 flex-1 space-y-2" {...fieldFrame('name')}>
            <Label>Name</Label>
            <PlaceholderNameField
              value={editingLocation.name || ''}
              onChange={(v) => handleChange('name', v)}
              placeholders={placeholders}
              ariaLabel="Name"
              onFocus={rename.onFocus}
              onBlur={rename.onBlur}
              onSubmit={rename.onSubmit}
            />
          </div>
          {/* Bottom-aligned and as tall as the field, so the checkbox sits on the name's last line when a
              long name wraps. */}
          <div data-tour-anchor="location-starting" className="flex min-h-10 shrink-0 items-center gap-2" {...fieldFrame('isStarting')}>
            <Checkbox
              id={`location-starting-${editingLocation.id}`}
              checked={!!editingLocation.isStarting}
              onCheckedChange={(checked) => handleChange('isStarting', !!checked)}
            />
            <Label htmlFor={`location-starting-${editingLocation.id}`}>Starting Location</Label>
            <HintInfo>{STARTING_INFO}</HintInfo>
          </div>
          {weatherOn && (
            <div className="flex min-h-10 shrink-0 items-center gap-2" {...fieldFrame('sheltered')}>
              <Checkbox
                id={`location-sheltered-${editingLocation.id}`}
                checked={!!editingLocation.sheltered}
                onCheckedChange={(checked) => handleChange('sheltered', checked ? true : undefined)}
              />
              <Label htmlFor={`location-sheltered-${editingLocation.id}`}>Sheltered</Label>
              <HintInfo>{SHELTERED_INFO}</HintInfo>
            </div>
          )}
        </div>
        <PlaceholderField
          label="Player-Facing Description"
          historyField="playerDescription"
          labelAside={(
            <AiGenerateButton
              mode="playerDesc"
              source={editingLocation.aiDescription}
              onChange={(s) => handleChange('playerDescription', s)}
              kind="location"
            />
          )}
          value={editingLocation.playerDescription || ''}
          onChange={(v) => handleChange('playerDescription', v)}
          placeholders={placeholders}
          resizable
          tourAnchor="location-player-description"
        />
        <PlaceholderField
          label="AI-Facing Description"
          historyField="aiDescription"
          labelAside={(
            <AiGenerateButton
              mode="aiDesc"
              source={editingLocation.playerDescription}
              onChange={(s) => handleChange('aiDescription', s)}
              kind="location"
            />
          )}
          value={editingLocation.aiDescription || ''}
          onChange={(v) => handleChange('aiDescription', v)}
          placeholders={placeholders}
          resizable
          tourAnchor="location-ai-description"
        />
        {advanced && (
          <PlaceholderField
            label="AI-Facing Summary"
            historyField="aiSummary"
            labelAside={(
              <AiGenerateButton
                mode="summary"
                source={editingLocation.aiDescription}
                onChange={(s) => handleChange('aiSummary', s)}
              />
            )}
            hint={AI_SUMMARY_HINT}
            value={editingLocation.aiSummary || ''}
            onChange={(v) => handleChange('aiSummary', v)}
            placeholders={placeholders}
            resizable
          />
        )}
      </PanelTabContent>

      <PanelTabContent value="presence">
        <LocationEnabledField
          rows={editingLocation.enabledWhen ?? []}
          follows={followed(hasEnabledGate)}
          onChange={(rows) => apply({ enabledWhen: rows.length ? rows : undefined })}
        />
        <LocationLockField
          rows={editingLocation.unlockedWhen ?? []}
          follows={lockFollows}
          onChange={(rows) => apply({ unlockedWhen: rows.length ? rows : undefined })}
        />
        <PlaceholderField
          label="Locked Text"
          historyField="lockedText"
          info={<HintInfo field="Locked Text">{LOCKED_TEXT_INFO}</HintInfo>}
          ariaLabel="Locked Text"
          disabledReason={lockedTextWaits ? LOCKED_TEXT_NEEDS_LOCK : undefined}
          value={editingLocation.lockedText || ''}
          onChange={(v) => handleChange('lockedText', v)}
          placeholders={placeholders}
        />
        <LocationEntitiesHere
          locationId={editingLocation.id}
          entities={treeOrder}
          locations={world.locations}
          connections={world.connections}
          labelOf={entityLabel}
          onOpenRoutine={onOpenEntityRoutine}
          pick={entityPick?.shown ? entityPick.pick : null}
          onPickChange={entityPick?.onPickChange}
          onEditFullScreen={entityPick?.onEditFullScreen}
          onChange={updateEntity}
        />
        <LocationKnownHere
          location={editingLocation}
          locations={world.locations}
          entities={treeOrder}
          labelOf={entityLabel}
          locationLabel={locationLabel}
          onChange={updateEntity}
        />
      </PanelTabContent>

      <PanelTabContent value="connections">
        <LocationConnections
          location={editingLocation}
          focusField={focusField}
          openRequest={connectionOpen}
          onOpened={onConnectionOpened}
        />
      </PanelTabContent>

      <PanelTabContent value="items">
        <PlacementsSection
          where={{ kind: 'location', id: editingLocation.id }}
          label="Starting Items"
          hint="Places items here when a game starts"
        />
      </PanelTabContent>

      <PanelTabContent value="media">
        <LocationImageField location={editingLocation} onChange={handleChange} placeholders={placeholders} tourAnchor="location-image" />
        {advanced && (
          <div className="space-y-2">
            <Label>Ambient Sound</Label>
            <MediaSoundSlot
              onChange={(next) => handleChange('ambientSound', next)}
              id={`location-sound-${editingLocation.id}`}
              value={editingLocation.ambientSound}
              subject={label(editingLocation.name)}
            />
          </div>
        )}
      </PanelTabContent>

      {advanced && (
        <PanelTabContent value="pins" className="space-y-2">
          <div className="flex items-center gap-2">
            <Label>Placeholder Pins</Label>
            <HelpButton topicId="worldEditor.locationPins" className="h-6 w-6" />
          </div>
          <PlaceholderPinRows
            pins={pins}
            onChange={setPins}
            source={{ kind: 'location', id: editingLocation.id }}
            world={world}
            placeholders={placeholders}
          />
        </PanelTabContent>
      )}

      {advanced && (
        <PanelTabContent value="openings">
          <LocationOpenings
            location={editingLocation}
            placeholders={placeholders}
            names={{ placeholders, letters: placementLetters, owners: placeholderOwners }}
            weatherKinds={weatherKinds}
            onChange={apply}
          />
        </PanelTabContent>
      )}
    </PanelTabs>
  );
};

export default LocationManager;
