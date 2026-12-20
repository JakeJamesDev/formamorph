// What the sandbox side runs for a run's hooks: the reader of its shipped data, and the rules over its shipped state.

import type { SlotOwner } from '@/lib/bodies';
import type { PlaceholderValue } from '@/types';
import { weightedPick } from './placeholders';
import { scriptMoney, type ScriptMoneyState } from './scriptMoney';
import type { OwnRunWrites, SandboxMoney } from './statCodeExecutor';
import { readEntityStatWrites, readStatWrites, type StatMapWrites, type StatOwnerEntry, type StatWriteEntry, type StatWriteError } from './statWriteReaders';

/** An error a hook hands the program to throw. */
export interface HookError { error: { name: string; message: string } }

/** What a hook hands the program: text it reads, or an error it sees thrown. Undefined hands it nothing. */
export type SandboxAnswer = string | HookError | undefined;

/** A data slot's answer as JSON text, or what its build threw. */
export type DataAnswer = string | HookError;

/** How a group slot joins its parts on its read: `list` holds null for each part a read already sent, `concat`
 *  joins the lists of the parts no read sent. */
export type DataJoin = 'list' | 'concat';

/** A run's shipped data: every slot's answer, built before the run. A group slot has no answer of its own. */
export interface DataSlots {
  answers: readonly (DataAnswer | null)[];
  groups: Readonly<Record<number, { parts: readonly number[]; join: DataJoin }>>;
}

const thrown = (answer: DataAnswer): answer is HookError => typeof answer !== 'string';

/** The data hook: a slot's answer, a group slot's joined from its parts as they stand at its read. */
export function dataReader({ answers, groups }: DataSlots): (at: unknown) => SandboxAnswer {
  const sent = new Set<number>();
  const own = (at: number): DataAnswer => { sent.add(at); return answers[at] ?? 'null'; };
  return (at) => {
    if (typeof at !== 'number') return 'null';
    const group = groups[at];
    if (!group) return own(at);
    const unsent = group.parts.map((part) => !sent.has(part));
    const parts: DataAnswer[] = group.parts.map((part, i) => (unsent[i] ? own(part) : 'null'));
    const failed = parts.find(thrown);
    if (failed) return failed;
    const texts = parts as string[];
    if (group.join === 'list') return `[${texts.join(',')}]`;
    return JSON.stringify(texts.flatMap((text, i) => (unsent[i] ? JSON.parse(text) as unknown[] : [])));
  };
}

/** One placeholder's `roll()`: its authored values and weights, and each value's resolved text. */
export interface RollDraw {
  values: readonly PlaceholderValue[];
  weights?: Readonly<Record<string, number>>;
  resolved: readonly string[];
}

/** Draws with the author's weights and hands back the drawn value's resolved text. */
export function drawRoll({ values, weights, resolved }: RollDraw): string {
  if (!values.length) return '';
  const drawn = weightedPick([...values], weights && { ...weights });
  const at = values.findIndex((v) => v.text === drawn);
  return at >= 0 ? resolved[at] : drawn;
}

/** The stat maps a run's own writes read against, for money. */
export interface OwnWriteTables {
  stats: readonly StatWriteEntry[];
  ownerStats: readonly StatWriteEntry[];
  ownerId: string | null;
  /** Each entity entry by its code name; '' is the persona. */
  entities: readonly (readonly [string, StatOwnerEntry])[];
  /** The running stat's id; null for a world or trait script. */
  selfStatId: string | null;
}

/** What the money rule ships with. Absent `money`, the world has no Currency. */
export interface MoneyRunState {
  money?: ScriptMoneyState;
  readOnly: boolean;
  own: OwnWriteTables;
}

/** What the money rule settles: every `pay`, the Item ops, and each stat a payment moved. */
export type MoneySettled = ReturnType<SandboxMoney['settled']>;

/** The run's own writes so far, from the readers' dumps the prelude sends with each money call. A bad write has no
 *  value to count; the run's end fails the script over it. */
export function readOwnRunWrites([statsDump, ownerDump, entityDump, selfValue, ops]: unknown[], tables: OwnWriteTables): OwnRunWrites {
  const owners = new Map(tables.entities);
  const valuesOf = (ownerId: string | null, read: Pick<StatMapWrites, 'writes'> | StatWriteError) =>
    ('error' in read ? [] : read.writes).flatMap(({ id, value }) => (value === undefined ? [] : [{ ownerId, id, value }]));
  const entityRead = readEntityStatWrites(entityDump as string, (key) => owners.get(key));
  return {
    ops: ops as OwnRunWrites['ops'],
    stats: [
      ...valuesOf(null, readStatWrites(JSON.parse(statsDump as string), tables.stats, 'stats')),
      ...valuesOf(tables.ownerId, readStatWrites(JSON.parse(ownerDump as string), tables.ownerStats, 'owner.stats')),
      ...('error' in entityRead ? [] : entityRead.owners.flatMap((row) => valuesOf(row.ownerId, row))),
      ...(tables.selfStatId && typeof selfValue === 'number' && Number.isFinite(selfValue)
        ? [{ ownerId: tables.ownerId, id: tables.selfStatId, value: selfValue }] : []),
    ],
  };
}

/** One money call's answer as JSON text. A read-only run never pays. */
export function answerMoney(money: SandboxMoney | undefined, call: string, readOnly: boolean, readOwn: (own: unknown[]) => OwnRunWrites): string {
  const { own, args } = JSON.parse(call) as { own: unknown[]; args: [string, string, SlotOwner | null, SlotOwner | null, number | string] };
  const [op, currencyId, first, second, price] = args;
  money?.ownWrites(readOwn(own));
  if (op === 'balance') return JSON.stringify(money && first ? money.balance(currencyId, first) : null);
  if (readOnly) return JSON.stringify({ paid: false, reason: 'a Tool can’t pay' });
  return JSON.stringify(money ? money.pay(currencyId, first, second, price) : { paid: false, reason: 'the world has no Currency' });
}

/** A hook backed by shipped state: each call's answer, and what the run settled once it ends. */
interface StateHook {
  call: (...args: unknown[]) => SandboxAnswer;
  settle: () => unknown;
}

/** A state hook as it ships: the rule's name and its state. */
export type ShippedState =
  | { rule: 'roll'; state: { draws: string } }
  | { rule: 'money'; state: MoneyRunState };

/** Starts a state hook for one run. */
export function startStateHook(shipped: ShippedState): StateHook {
  if (shipped.rule === 'roll') {
    // One string clones far cheaper than the structure; a run that never rolls never parses it.
    let draws: readonly (RollDraw | null)[] | undefined;
    return {
      call: (at) => {
        draws ??= JSON.parse(shipped.state.draws) as (RollDraw | null)[];
        const draw = typeof at === 'number' ? draws[at] : null;
        return draw ? drawRoll(draw) : '';
      },
      settle: () => undefined,
    };
  }
  const { money: state, readOnly, own } = shipped.state;
  const money = state && scriptMoney(state);
  return {
    call: (request) => answerMoney(money, String(request), readOnly, (dumps) => readOwnRunWrites(dumps, own)),
    settle: (): MoneySettled | undefined => money?.settled(),
  };
}
