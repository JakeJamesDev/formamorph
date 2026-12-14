import { PANEL_TRAVEL_LABELS, travelLabelText } from '@/components/editor/connectionTravel';
import { isFar, isTwoWay } from '@/lib/locationGraph';
import { presenceLines } from '@/lib/locationPresenceReasons';
import { LOCATION_PANEL_TABS } from '@/views/locationPanelTabs';
import type { Connection, GameLocation } from '@/types';
import type { PageContext } from './pageContext';
import { facts, field, lines } from './pageText';
import { placesWorldOf } from './places';
import type { FocusPlaces, WorldKind } from './worldKind';

function connectionLine(connection: Connection, here: string, page: PageContext): string {
  const hereIsA = connection.a === here;
  const [out, back] = hereIsA ? [connection.aToB, connection.bToA] : [connection.bToA, connection.aToB];
  const other = page.placeName(hereIsA ? connection.b : connection.a);
  const travel = travelLabelText(PANEL_TRAVEL_LABELS[isTwoWay(connection) ? 'two-way' : out ? 'outgoing' : 'incoming']);
  const hints = [[out, other] as const, [back, page.locationName(here)] as const]
    .flatMap(([leg, to]) => (leg?.hint?.trim() ? [`Travel Hint to ${to}: ${leg.hint.trim()}`] : []));
  return [`- ${other}: Travel ${travel}, Distance ${isFar(connection) ? 'Far' : 'Nearby'}`, ...hints.map((hint) => `  - ${hint}`)].join('\n');
}

function locationBody(location: GameLocation, page: PageContext): string {
  const { world } = page;
  const linked = (world.connections ?? []).filter((connection) => connection.a === location.id || connection.b === location.id)
    .map((connection) => connectionLine(connection, location.id, page));
  const here = presenceLines(location.id, world.entities, placesWorldOf(page));
  return lines(
    facts(location.isStarting && 'Starting Location', location.parentId && `Inside: ${page.locationName(location.parentId)}`),
    field('Player Description', location.playerDescription ?? location.description),
    field('AI Description', location.aiDescription),
    field('AI Summary', location.aiSummary),
    linked.length > 0 && `**Connections:**\n${linked.join('\n')}`,
    here.length > 0 && `**Entities Here:**\n${here.map((line) => `- ${line.entity.name}: ${line.reasons.join('; ')}`).join('\n')}`,
  );
}

export const locationKind: WorldKind<FocusPlaces> = {
  name: 'Location',
  tabs: LOCATION_PANEL_TABS,
  focus: { noun: 'location', ledgers: ['worldEditorLocation'], tabs: {} },
  pages: (page) => page.world.locations.map((location) => page.page('location', { id: location.id, name: location.name, body: locationBody(location, page) })),
  open: (id, editor) => editor.select('locations', id),
};
