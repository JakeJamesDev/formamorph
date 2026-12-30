import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { isGeneric, isUnique } from '@/lib/entityKind';
import { presenceOf, type PlacesWorld, type Presence } from '@/lib/entityPlaces';
import { startingLocationIds } from '@/lib/locationGraph';
import { chancePercent, FIXED_DAYPART_NAMES, rangeText } from '@/lib/routineTime';
import type { Entity, ScheduleAction, ScheduleRow } from '@/types';
import { PLAYER_START } from '@/lib/playerStart';

/** One entity that can be at a location, with each reason, in the order the Presence tab reads them. */
export interface PresenceLine {
  entity: Entity;
  /** Fixed English, as the Formaquestion world index reads them (Q7). */
  reasons: string[];
  /** The same reasons in the UI Language; the first one in its sentence-start form. */
  shown: string[];
}

/** One reason in each of its forms. */
interface ReasonWords {
  fixed: string;
  shown: string;
  lead: string;
}

/* eslint-disable no-restricted-syntax -- fixed English the Formaquestion world index reads (Q7); the screen reads rowWords */
const ROW_VERB: Record<ScheduleAction['kind'], string> = { stay: 'stays', wander: 'wanders', patrol: 'patrols', away: 'is away' };
/* eslint-enable no-restricted-syntax */

/** The row's time as the Routine tab words it: an All-day row beside timed rows is the rest of the day. Fixed English (Q7). */
export function timeText(row: ScheduleRow, schedule: readonly ScheduleRow[]): string {
  if (row.time !== 'allDay') return rangeText(row.time, false, FIXED_DAYPART_NAMES);
  return schedule.some((r) => r.time !== 'allDay') ? fixedEnglish('The rest of the day') : fixedEnglish('All day');
}

/** `timeText` in the UI Language. */
function timeLabel(row: ScheduleRow, schedule: readonly ScheduleRow[]): string {
  if (row.time !== 'allDay') return rangeText(row.time);
  return schedule.some((r) => r.time !== 'allDay')
    ? i18n.t(($) => $.game.locationPresenceReasons.restOfDay)
    : i18n.t(($) => $.game.locationPresenceReasons.allDay);
}

const beginsWords = (chance: number | undefined): ReasonWords => (chance === undefined
  ? {
    fixed: fixedEnglish('begins here'),
    shown: i18n.t(($) => $.game.locationPresenceReasons.begins),
    lead: i18n.t(($) => $.game.locationPresenceReasons.beginsLead),
  }
  : {
    fixed: fixedEnglish(`begins here (${chance}%)`),
    shown: i18n.t(($) => $.game.locationPresenceReasons.beginsChance, { chance }),
    lead: i18n.t(($) => $.game.locationPresenceReasons.beginsChanceLead, { chance }),
  });

function rowWords(kind: ScheduleAction['kind'], fixedTime: string, time: string): ReasonWords {
  const fixed = fixedEnglish(`${ROW_VERB[kind]} here (${fixedTime})`);
  switch (kind) {
    case 'stay': return {
      fixed,
      shown: i18n.t(($) => $.game.locationPresenceReasons.stays, { time }),
      lead: i18n.t(($) => $.game.locationPresenceReasons.staysLead, { time }),
    };
    case 'wander': return {
      fixed,
      shown: i18n.t(($) => $.game.locationPresenceReasons.wanders, { time }),
      lead: i18n.t(($) => $.game.locationPresenceReasons.wandersLead, { time }),
    };
    case 'patrol': return {
      fixed,
      shown: i18n.t(($) => $.game.locationPresenceReasons.patrols, { time }),
      lead: i18n.t(($) => $.game.locationPresenceReasons.patrolsLead, { time }),
    };
    case 'away': return {
      fixed,
      shown: i18n.t(($) => $.game.locationPresenceReasons.away, { time }),
      lead: i18n.t(($) => $.game.locationPresenceReasons.awayLead, { time }),
    };
  }
}

const ledWords = (): ReasonWords => ({
  fixed: fixedEnglish('can be led here'),
  shown: i18n.t(($) => $.game.locationPresenceReasons.led),
  lead: i18n.t(($) => $.game.locationPresenceReasons.ledLead),
});

/** A reason led by its Routine's name; the name leads, so both screen forms are one sentence. */
const namedWords = (routine: string, words: ReasonWords): ReasonWords => {
  const shown = i18n.t(($) => $.game.locationPresenceReasons.named, { routine, reason: words.shown });
  // A line opens with a capital letter, so a lowercase Routine name takes one when it leads.
  const leadRoutine = routine.charAt(0).toLocaleUpperCase() + routine.slice(1);
  const lead = i18n.t(($) => $.game.locationPresenceReasons.named, { routine: leadRoutine, reason: words.shown });
  return { fixed: fixedEnglish(`${routine}: ${words.fixed}`), shown, lead };
};

/** The Presence reasons of `entity` at `locationId` in words, each led by its Routine's name when the entity has
 *  two or more (Q18). A Generic entity has no chance and no led-to line. */
function reasonWords(entity: Entity, locationId: string, world: PlacesWorld, presence: Presence): ReasonWords[] {
  const here = presence.places.find((p) => p.place === locationId);
  if (!here) return [];
  const routines = entity.routines ?? [];
  // A Player's Starting Location Start is certain here only when it stands for one place.
  const playerStartCertain = startingLocationIds(world.locations).length === 1;
  const words: ReasonWords[] = [];
  const add = (next: ReasonWords) => { if (!words.some((w) => w.fixed === next.fixed)) words.push(next); };
  for (const reason of here.reasons) {
    if (reason.kind === 'member') continue;
    const routine = routines.find((r) => r.id === reason.routineId);
    const starts = routine?.starts ?? [];
    const named = (next: ReasonWords) => (routines.length > 1 && routine ? namedWords(routine.name, next) : next);
    if (reason.kind === 'begins') {
      const certain = starts.filter((s) => reason.startIds.includes(s.id) && (s.place !== PLAYER_START || playerStartCertain));
      const chance = chancePercent(certain.reduce((sum, s) => sum + s.weight, 0), starts.map((s) => s.weight));
      words.push(named(beginsWords(starts.length > 1 && isUnique(entity) && certain.length ? chance : undefined)));
    } else if (reason.kind === 'row') {
      const schedule = starts.find((s) => s.id === reason.startId)?.schedule ?? [];
      const row = schedule.find((r) => r.id === reason.rowId);
      if (row) add(named(rowWords(row.action.kind, timeText(row, schedule), timeLabel(row, schedule))));
    } else {
      add(named(ledWords()));
    }
  }
  return words;
}

/**
 * Every entity of `entities` that can be at `locationId` by its Presence in `world`, in the order given, with the
 * reasons. An entity with no kind (the persona, the played entity) never counts. A caller that asks for many
 * locations passes a `presenceReader` of `world`.
 */
export function presenceLines(
  locationId: string, entities: readonly Entity[], world: PlacesWorld,
  presence: (entity: Entity) => Presence = (entity) => presenceOf(entity, world),
): PresenceLine[] {
  return entities.flatMap((entity) => {
    if (!(isGeneric(entity) || isUnique(entity))) return [];
    const words = reasonWords(entity, locationId, world, presence(entity));
    return words.length
      ? [{ entity, reasons: words.map((w) => w.fixed), shown: words.map((w, at) => (at === 0 ? w.lead : w.shown)) }]
      : [];
  });
}
