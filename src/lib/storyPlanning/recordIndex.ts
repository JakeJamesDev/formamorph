import { estimateTokens } from '../memoryUtils';
import type { PlanRecord, PlanRecordKind } from './planRecords';

const GROUPS: readonly { kind: PlanRecordKind; heading: string }[] = [
  { kind: 'location', heading: 'Places' },
  { kind: 'entity', heading: 'Characters, creatures and objects' },
  { kind: 'lore', heading: 'Lore' },
];

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Where a record stands: an entity's Presence line, or the reach of a place that is not far. */
function standing({ kind, presence, reach }: PlanRecord): string {
  if (presence) return presence;
  return kind === 'location' && reach !== 'far' ? (reach === 'here' ? 'Here' : 'Nearby') : '';
}

function indexLine(record: PlanRecord): string {
  const [name, at, summary] = [record.name, standing(record), record.summary].map(oneLine);
  return `- **${name}**${at && ` [${at}]`}${summary && `: ${summary}`}`;
}

/** The index: one line per record under its group, each with its name, where it stands and its summary. */
export function recordIndex(records: readonly PlanRecord[]): string {
  return GROUPS.flatMap(({ kind, heading }) => {
    const lines = records.filter((r) => r.kind === kind).map(indexLine);
    return lines.length ? [`### ${heading}\n${lines.join('\n')}`] : [];
  }).join('\n\n');
}

/** An index cut to a token budget. */
export interface FittedIndex {
  text: string;
  dropped: PlanRecord[];
  /** False when the records here and nearby alone are over the budget: those never drop. */
  fits: boolean;
}

/**
 * The index within `budget` tokens. Far records the story already used go first, from the end. Far unused ones
 * go next, each from the end of the group that has the most of them left, so every group stays on offer.
 */
export function fitRecordIndex(records: readonly PlanRecord[], budget: number): FittedIndex {
  let kept = [...records];
  const dropped: PlanRecord[] = [];
  const over = () => estimateTokens(recordIndex(kept).length) > budget;
  while (over()) {
    const far = kept.filter((r) => r.reach === 'far');
    const unused = GROUPS.map(({ kind }) => far.filter((r) => !r.used && r.kind === kind));
    const fullest = unused.reduce((most, group) => (group.length > most.length ? group : most));
    const next = far.filter((r) => r.used).at(-1) ?? fullest.at(-1);
    if (!next) return { text: recordIndex(kept), dropped, fits: false };
    kept = kept.filter((r) => r !== next);
    dropped.push(next);
  }
  return { text: recordIndex(kept), dropped, fits: true };
}
