import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { focusOn } from '@/lib/formaquestion/helpFocus';
import { useEditingDraft } from '@/lib/useEditingDraft';
import { useRenameField } from '@/lib/useCodeRename';
import { statCodeName } from '@/lib/statCodeNames';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { useTraitStore } from '@/contexts/TraitStoreContext';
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
import { followedLocationName, hasEnabledGate, hasLockGate } from '@/lib/inPlayGates';
import { PlaceholderPinRows } from '@/components/editor/PlaceholderPinRows';
import { LocationEnabledField, LocationLockField } from '@/components/editor/HostGateField';
import PlacementsSection from './PlacementsSection';
import { locationPanelTabsFor, locationTabForField, type LocationPanelTab } from '@/views/locationPanelTabs';
import type { Entity, FocusFieldHint, GameLocation, PlaceholderPin, Placeholder } from '@/types';
import { fieldFrame } from '@/lib/historyField';
import { aiSummaryInfo } from './EntityFields';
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
/** The ⓘ body beside Starting Location. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const startingInfo = (): string => i18n.t(($) => $.editor.locationManager.startingInfo);

/** The ⓘ body beside Sheltered. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const shelteredInfo = (): string => i18n.t(($) => $.editor.locationManager.shelteredInfo);

/** The ⓘ body beside a location's Locked Text. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const lockedTextInfo = (): string => i18n.t(($) => $.editor.locationManager.lockedTextInfo);

/** The location's pin rows. The pin facts read many lists, so only the open Pins tab follows them. */
const LocationPinRows = ({ pins, onChange, locationId, placeholders }: {
  pins: PlaceholderPin[];
  onChange: (next: PlaceholderPin[]) => void;
  locationId: string;
  placeholders: readonly Placeholder[];
}) => {
  const { pinWorld } = useTraitStore();
  return <PlaceholderPinRows pins={pins} onChange={onChange} source={{ kind: 'location', id: locationId }} world={pinWorld} placeholders={placeholders} />;
};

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
  const { t } = useTranslation('editor');
  const locations = useAuthoredWorld('locations');
  const connections = useAuthoredWorld('connections');
  const entities = useAuthoredWorld('entities');
  const entityGroups = useAuthoredWorld('entityGroups');
  const worldOverview = useAuthoredWorld('worldOverview');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const { updateLocation, updateEntity } = useWorldActions();
  const { draft: editingLocation, setField: handleChange, apply } = useEditingDraft(location, updateLocation);
  const { advanced } = useEditorMode();
  const weatherKinds = weatherKindsOf(worldOverview);
  const weatherOn = hasWeather(worldOverview?.weather);
  // `location.move` names a place by its code name, so the rename offer compares the names the way code reads them.
  const rename = useRenameField({
    root: 'locations',
    value: editingLocation.name ?? '',
    siblings: locations,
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
    const found = locations.find((l) => l.id === id);
    return found ? label(found.name) : t(($) => $.editor.locationManager.unknownLocation);
  };
  const followed = (hasGate: (l: GameLocation) => boolean) => followedLocationName(locations, location.id, hasGate, label);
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
    <PanelTabs tabs={tabs} value={tab} onValueChange={onTabChange} stripLabel={t(($) => $.editor.locationManager.locationFields)} surfaceTabs="worldEditorLocation" focus={focusOn('location', location, placeholders)}>

      <PanelTabContent value="details">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
          <div data-tour-anchor="location-name" className="min-w-0 flex-1 space-y-2" {...fieldFrame('name')}>
            <Label>{t(($) => $.editor.locationManager.name)}</Label>
            <PlaceholderNameField
              value={editingLocation.name || ''}
              // eslint-disable-next-line i18next/no-literal-string -- a location field key, not text
              onChange={(v) => handleChange('name', v)}
              placeholders={placeholders}
              ariaLabel={t(($) => $.editor.locationManager.name)}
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
            <Label htmlFor={`location-starting-${editingLocation.id}`}>{t(($) => $.editor.locationManager.startingLocation)}</Label>
            <HintInfo field={t(($) => $.editor.locationManager.startingLocation)}>{startingInfo()}</HintInfo>
          </div>
          {weatherOn && (
            // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
            <div className="flex min-h-10 shrink-0 items-center gap-2" {...fieldFrame('sheltered')}>
              <Checkbox
                id={`location-sheltered-${editingLocation.id}`}
                checked={!!editingLocation.sheltered}
                // eslint-disable-next-line i18next/no-literal-string -- a location field key, not text
                onCheckedChange={(checked) => handleChange('sheltered', checked ? true : undefined)}
              />
              <Label htmlFor={`location-sheltered-${editingLocation.id}`}>{t(($) => $.editor.locationManager.sheltered)}</Label>
              <HintInfo field={t(($) => $.editor.locationManager.sheltered)}>{shelteredInfo()}</HintInfo>
            </div>
          )}
        </div>
        <PlaceholderField
          label={t(($) => $.editor.locationManager.playerDescription)}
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
          label={t(($) => $.editor.locationManager.aiDescription)}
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
            label={t(($) => $.editor.locationManager.aiSummary)}
            historyField="aiSummary"
            labelAside={(
              <AiGenerateButton
                mode="summary"
                source={editingLocation.aiDescription}
                onChange={(s) => handleChange('aiSummary', s)}
              />
            )}
            info={<HintInfo field={t(($) => $.editor.locationManager.aiSummary)}>{aiSummaryInfo()}</HintInfo>}
            value={editingLocation.aiSummary || ''}
            onChange={(v) => handleChange('aiSummary', v)}
            placeholders={placeholders}
            resizable
          />
        )}
      </PanelTabContent>

      <PanelTabContent value="presence">
        <LocationEnabledField
          requirements={editingLocation.enabledWhen ?? []}
          follows={followed(hasEnabledGate)}
          onChange={(requirements) => apply({ enabledWhen: requirements.length ? requirements : undefined })}
        />
        <LocationLockField
          requirements={editingLocation.unlockedWhen ?? []}
          follows={lockFollows}
          onChange={(requirements) => apply({ unlockedWhen: requirements.length ? requirements : undefined })}
        />
        <PlaceholderField
          label={t(($) => $.editor.locationManager.lockedText)}
          historyField="lockedText"
          info={<HintInfo field={t(($) => $.editor.locationManager.lockedText)}>{lockedTextInfo()}</HintInfo>}
          ariaLabel={t(($) => $.editor.locationManager.lockedText)}
          disabledReason={lockedTextWaits ? t(($) => $.editor.locationManager.lockedTextNeedsLock) : undefined}
          value={editingLocation.lockedText || ''}
          onChange={(v) => handleChange('lockedText', v)}
          placeholders={placeholders}
        />
        <LocationEntitiesHere
          locationId={editingLocation.id}
          entities={treeOrder}
          locations={locations}
          connections={connections}
          labelOf={entityLabel}
          onOpenRoutine={onOpenEntityRoutine}
          pick={entityPick?.shown ? entityPick.pick : null}
          onPickChange={entityPick?.onPickChange}
          onEditFullScreen={entityPick?.onEditFullScreen}
          onChange={updateEntity}
        />
        <LocationKnownHere
          location={editingLocation}
          locations={locations}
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
          label={t(($) => $.editor.locationManager.startingItems)}
        />
      </PanelTabContent>

      <PanelTabContent value="media">
        <LocationImageField location={editingLocation} onChange={handleChange} placeholders={placeholders} tourAnchor="location-image" />
        {advanced && (
          <div className="space-y-2">
            <Label>{t(($) => $.editor.locationManager.ambientSound)}</Label>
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
            <Label>{t(($) => $.editor.locationManager.placeholderPins)}</Label>
            <HelpButton topicId="worldEditor.locationPins" className="h-6 w-6" />
          </div>
          <LocationPinRows pins={pins} onChange={setPins} locationId={editingLocation.id} placeholders={placeholders} />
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
