// The planning probe's fixed sample: its file, the rules it holds, and the count per tag. The file is written once.
import { writeFileSync } from 'node:fs';
import { parseCase } from '../capturedTurns';
import { freshRecords, isNamed, namedRecords, type Mood, type Part, type PlanningTurn, type RecordStatus } from './shapes';

export const SAMPLE_FILE = 'testing/baseline/planning-sample.json';

/** One sample turn as the file holds it: its tags, and every record of its world by status. */
export interface SampleEntry {
  id: string;
  part: Part;
  source: PlanningTurn['source'];
  mood: Mood;
  named: boolean;
  action: string;
  /** The records the action names. */
  names: string[];
  unused: string[];
  used: string[];
  off: string[];
}
export interface Sample { note: string; turns: SampleEntry[] }

export function sampleEntry(turn: PlanningTurn): SampleEntry {
  const keys = (status: RecordStatus) => turn.records.filter((r) => r.status === status).map((r) => r.key);
  return {
    id: turn.id, part: turn.part, source: turn.source, mood: turn.mood, named: isNamed(turn), action: turn.action,
    names: namedRecords(turn).map((r) => r.key),
    unused: keys('unused'), used: keys('used'), off: keys('off'),
  };
}

/** What a turn may not share with the other part: its story, and for a captured turn the script line both its world's playthroughs answer. */
const sharedBy = (id: string) => {
  const captured = parseCase(id);
  return [id.slice(0, id.lastIndexOf('#')), ...(captured ? [`${captured.world} script line ${captured.turn}`] : [])];
};

/** What breaks the sample's rules, one line each. */
export function sampleProblems(turns: readonly PlanningTurn[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const parts = new Map<string, Part>();
  for (const turn of turns) {
    if (ids.has(turn.id)) problems.push(`${turn.id} is in the sample twice`);
    ids.add(turn.id);
    if (!freshRecords(turn).length) problems.push(`${turn.id} has no unused record beside the ones its action names`);
    for (const story of sharedBy(turn.id)) {
      if (parts.has(story) && parts.get(story) !== turn.part) problems.push(`${story} feeds both parts`);
      parts.set(story, turn.part);
    }
  }
  for (const part of ['main', 'heldout'] as const) {
    for (const mood of ['slow', 'tense'] as const) {
      for (const named of [true, false]) {
        if (!turns.some((t) => t.part === part && t.mood === mood && isNamed(t) === named)) problems.push(`${part} has no ${mood} turn ${named ? 'with' : 'without'} a named record`);
      }
    }
  }
  return problems;
}

/** Turns per tag for each part, and how each tag splits between captured and scripted stories. */
export function tagCounts(turns: readonly Pick<SampleEntry, 'part' | 'mood' | 'named' | 'source'>[]) {
  return (['main', 'heldout'] as const).flatMap((part) => {
    const mine = turns.filter((t) => t.part === part);
    const row = (tag: string, list: typeof mine) => ({
      part, tag, turns: list.length, named: list.filter((t) => t.named).length, unnamed: list.filter((t) => !t.named).length,
      captured: list.filter((t) => t.source === 'captured').length, scripted: list.filter((t) => t.source === 'scripted').length,
    });
    return [row('slow', mine.filter((t) => t.mood === 'slow')), row('tense', mine.filter((t) => t.mood === 'tense')), row('named', mine.filter((t) => t.named)), row('all', mine)];
  });
}

/** Writes the sample, once: the write fails on a file already there, so every run measures the same turns. */
export const writeSample = (file: string, sample: Sample) => writeFileSync(file, `${JSON.stringify(sample, null, 2)}\n`, { flag: 'wx' });
