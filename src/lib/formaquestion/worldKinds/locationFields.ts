/** How a location reads on its page, its Connections included. */
import { PANEL_TRAVEL_LABELS, travelLabelText } from '@/components/editor/connectionTravel';
import { locationLinks } from '@/lib/imageVisibility';
import { followedLocationName, hasEnabledGate, hasLockGate } from '@/lib/inPlayGates';
import { isFar, isTwoWay } from '@/lib/locationGraph';
import { presenceLines } from '@/lib/locationPresenceReasons';
import { LOCATION_PANEL_TABS, type LocationPanelTab } from '@/views/locationPanelTabs';
import type { Connection, ConnectionLeg, GameLocation } from '@/types';
import { block, fact, flag, rowText, text, type FieldTable, type RowTable } from './fieldTable';
import { imageRules } from './imageRules';
import type { PageContext } from './pageContext';
import { placesWorldOf } from './places';
import { skip, temporarySkip } from './skips';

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

// A location above with the same gate holds this one too. With no rows it follows that gate; with rows it needs both.
function gateText(location: GameLocation, page: PageContext, key: 'enabledWhen' | 'unlockedWhen', hasGate: (l: GameLocation) => boolean): string {
  const rows = location[key];
  const above = followedLocationName(page.world.locations, location.id, hasGate, (name) => name.trim() || UNNAMED_LOCATION_LABEL);
  const text = page.conditions.rows({ kind: 'persona' }, rows);
  return above ? `${text} (${rows?.length ? 'also needs' : 'follows'} ${above})` : text;
}
const OPENINGS = temporarySkip('10', 'The openings and their weights');
const PINS = temporarySkip('10', 'The Placeholder pins');

export const LOCATION_FIELDS: FieldTable<GameLocation, LocationPanelTab> = {
  tabs: LOCATION_PANEL_TABS,
  noFacts: {
    items: temporarySkip('10', 'The starting items'),
    pins: PINS,
    openings: OPENINGS,
  },
  fields: {
    id: ID,
    name: 'title',
    isStarting: flag('details', 'Starting Location', (location) => location.isStarting),
    parentId: fact('details', 'Inside', (location, page) => (location.parentId ? page.locationName(location.parentId) : undefined)),
    playerDescription: text('details', 'Player Description', (location) => location.playerDescription ?? location.description),
    description: { in: 'playerDescription' },
    aiDescription: text('details', 'AI Description', (location) => location.aiDescription),
    aiSummary: text('details', 'AI Summary', (location) => location.aiSummary),
    sheltered: temporarySkip('10', 'Sheltered'),
    enabledWhen: block('presence', (location, page) => `**Enabled:** ${gateText(location, page, 'enabledWhen', hasEnabledGate)}`),
    unlockedWhen: block('presence', (location, page) => `**Unlocked:** ${gateText(location, page, 'unlockedWhen', hasLockGate)}`),
    lockedText: text('presence', 'Locked Text', (location) => location.lockedText),
    placeholderPins: PINS,
    openings: OPENINGS,
    openingWeights: OPENINGS,
    images: block('media', (location, page) => imageRules(locationLinks(location), { kind: 'persona' }, page)),
    imageTags: skip('Media: image tags'),
    ambientSound: skip('Media: the sound'),
    canvasPosition: skip('Layout: its place on the canvas'),
  },
  also: [
    block('presence', entitiesHere),
    block('connections', connectionsBlock),
  ],
};
