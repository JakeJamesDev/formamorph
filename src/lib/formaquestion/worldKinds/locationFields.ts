/** How a location reads on its page, its Connections included. */
import { PANEL_TRAVEL_LABELS, travelLabelText } from '@/components/editor/connectionTravel';
import { locationLinks } from '@/lib/imageVisibility';
import { followedLocationName, gatedLocationAbove, hasEnabledGate, hasLockGate } from '@/lib/inPlayGates';
import { isFar, isTwoWay } from '@/lib/locationGraph';
import { presenceLines } from '@/lib/locationPresenceReasons';
import { hasWeather } from '@/lib/weather';
import { LOCATION_PANEL_TABS, type LocationPanelTab } from '@/views/locationPanelTabs';
import type { Connection, ConnectionLeg, GameLocation } from '@/types';
import { block, fact, flag, rows, rowText, text, word, type FieldTable, type RowTable } from './fieldTable';
import { imageRules } from './imageRules';
import { openingsText } from './openingFields';
import type { PageContext } from './pageContext';
import { authoredField } from './pageText';
import { pinsText } from './pinLines';
import { startingItemsText } from './startingItems';
import { placesWorldOf } from './places';
import { skip } from './skips';

const ID = skip('An id');

const LEG_FIELDS: RowTable<ConnectionLeg> = {
  hint: (leg) => leg.hint?.trim() || undefined,
};

/** One Connection as the location at `here` reads it: the other end, how travel runs and the hint of each leg. */
function connectionFields(here: string): RowTable<Connection> {
  const otherEnd = ({ a, b }: Connection, page: PageContext) => page.placeName(a === here ? b : a);
  const legs = ({ a, aToB, bToA }: Connection) => (a === here ? [aToB, bToA] : [bToA, aToB]);
  return {
    id: ID,
    a: (connection, page) => `- ${otherEnd(connection, page)}:`,
    b: { in: 'a' },
    aToB: (connection) => {
      const [out] = legs(connection);
      return ` Travel ${travelLabelText(PANEL_TRAVEL_LABELS[isTwoWay(connection) ? 'two-way' : out ? 'outgoing' : 'incoming'])},`;
    },
    distance: (connection) => ` Distance ${isFar(connection) ? 'Far' : 'Nearby'}`,
    bToA: (connection, page) => {
      const ends = [otherEnd(connection, page), page.locationName(here)];
      return legs(connection).map((leg, index) => {
        const hint = leg && rowText(LEG_FIELDS, leg, page);
        return hint ? `\n  - Travel Hint to ${ends[index]}: ${hint}` : '';
      }).join('');
    },
  };
}

function connectionsBlock(location: GameLocation, page: PageContext): string | undefined {
  const table = connectionFields(location.id);
  const linked = (page.world.connections ?? []).filter((connection) => connection.a === location.id || connection.b === location.id)
    .map((connection) => rowText(table, connection, page, ''));
  return linked.length ? `**Connections:**\n${linked.join('\n')}` : undefined;
}

function entitiesHere(location: GameLocation, page: PageContext): string | undefined {
  const here = presenceLines(location.id, page.world.entities, placesWorldOf(page));
  return here.length ? `**Entities Here:**\n${here.map((line) => `- ${line.entity.name}: ${line.reasons.join('; ')}`).join('\n')}` : undefined;
}

// The editor's name for a location with none; a test pins it to the English catalog.
export const UNNAMED_LOCATION_LABEL = 'Unnamed Location';

// A location above with the same gate holds this one too. With no Requirements it follows that gate; with Requirements it needs both.
function gateText(location: GameLocation, page: PageContext, key: 'enabledWhen' | 'unlockedWhen', hasGate: (l: GameLocation) => boolean): string {
  const requirements = location[key];
  const above = followedLocationName(page.world.locations, location.id, hasGate, (name) => name.trim() || UNNAMED_LOCATION_LABEL);
  const text = page.conditions.requirements({ kind: 'persona' }, requirements);
  return above ? `${text} (${requirements?.length ? 'also needs' : 'follows'} ${above})` : text;
}

/** Its own Locked Text, else whose text shows: in play, the nearest lock above holds the player with its own text. */
function lockedTextField(location: GameLocation, page: PageContext): string | undefined {
  const own = authoredField('Locked Text', location.lockedText);
  if (own) return own;
  const above = gatedLocationAbove(page.world.locations, location.id, hasLockGate);
  if (!above?.lockedText?.trim()) return undefined;
  const name = above.name.trim() || UNNAMED_LOCATION_LABEL;
  // With its own Requirements closed, play shows its own lock line, so the text above shows only while that lock alone is closed.
  return `**Locked Text:** none (shows ${name}'s text while ${location.unlockedWhen?.length ? 'only ' : ''}${name} is locked)`;
}

export const LOCATION_FIELDS: FieldTable<GameLocation, LocationPanelTab> = {
  tabs: LOCATION_PANEL_TABS,
  noFacts: {},
  fields: {
    id: ID,
    name: 'title',
    isStarting: flag('details', 'Starting Location', (location) => location.isStarting),
    parentId: fact('details', 'Inside', (location, page) => (location.parentId ? page.locationName(location.parentId) : undefined)),
    playerDescription: text('details', 'Player Description', (location) => location.playerDescription ?? location.description),
    description: { in: 'playerDescription' },
    aiDescription: text('details', 'AI Description', (location) => location.aiDescription),
    aiSummary: text('details', 'AI Summary', (location) => location.aiSummary),
    // The editor shows the checkbox only while the world has weather besides Clear.
    sheltered: word('details', (location, page) =>
      (hasWeather(page.world.worldOverview?.weather) ? (location.sheltered ? 'Sheltered' : 'Not sheltered') : undefined)),
    enabledWhen: block('presence', (location, page) => `**Enabled:** ${gateText(location, page, 'enabledWhen', hasEnabledGate)}`),
    unlockedWhen: block('presence', (location, page) => `**Unlocked:** ${gateText(location, page, 'unlockedWhen', hasLockGate)}`),
    lockedText: block('presence', lockedTextField),
    placeholderPins: block('pins', (location, page) => `**Placeholder Pins:**${pinsText(location.placeholderPins, page)}`),
    // A location has no Self rows.
    openings: rows('openings', (location, page) => openingsText(location, false, page)),
    openingWeights: { in: 'openings' },
    images: block('media', (location, page) => imageRules(locationLinks(location), { kind: 'persona' }, page)),
    imageTags: skip('Media: image tags'),
    ambientSound: skip('Media: the sound'),
    canvasPosition: skip('Layout: its place on the canvas'),
  },
  also: [
    block('presence', entitiesHere),
    block('items', (location, page) => startingItemsText({ kind: 'location', id: location.id }, page)),
    block('connections', connectionsBlock),
  ],
};
