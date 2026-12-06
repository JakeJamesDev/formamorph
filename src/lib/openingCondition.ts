// The Opening Condition's keys and text. Light on imports, since the gate module reads it.
import type { OpeningRequirement } from '@/types';
import type { OpeningKey } from './drawnOpening';
import type { OpeningPickGroup } from './testBench/openingPick';
import { formatList } from '@/i18n/formatLocale';

/** A key as one string, unique across the world: owner and id, or location and id. */
export const openingKeyId = ({ ownerId, openingId, locationId }: OpeningKey): string =>
  JSON.stringify(locationId === undefined ? [ownerId, openingId] : ['location', locationId, openingId]);

/** Whether `key` names the Drawn Opening `drawn`; never with no Drawn Opening. */
export const isDrawnOpening = (key: OpeningKey, drawn: OpeningKey | null | undefined): boolean =>
  !!drawn && openingKeyId(key) === openingKeyId(drawn);

/** Each listed Opening's label, by key id. */
export const openingLabelMap = (groups: readonly OpeningPickGroup[]): ReadonlyMap<string, string> =>
  new Map(groups.flatMap((g) => g.options.map((o) => [openingKeyId(o.key), o.label] as const)));

/** The listed Openings in words: "ambush or World · Opening 2", a key `labels` lacks reading as missing. */
export const openingNames = (req: OpeningRequirement, labels: ReadonlyMap<string, string>, locale?: string): string =>
  // eslint-disable-next-line i18next/no-literal-string -- a Condition clause word; the clause grammar moves in ticket 26
  formatList(req.openings.map((key) => labels.get(openingKeyId(key)) ?? 'a missing Opening'), 'disjunction', locale);
