import type { RegenUnit } from '@/types';

/** How long a Modifier keeps acting: while its source holds it, for a time, or until removed. */
export type ModifierTime =
  | { kind: 'held' }
  | { kind: 'timed'; hoursLeft: number }
  | { kind: 'permanent' };

/** What a line names as its cause. `hidden` reads "Unknown source"; a null name shows no source at all. */
export interface ModifierSource {
  /** Already resolved, including the log's name for a hidden or unidentified item. */
  name: string | null;
  /** A Hidden Effect. */
  hidden?: boolean;
}

/** One Modifier in force on one stat facet. */
export interface ModifierLineView {
  key: string;
  source: ModifierSource;
  amount: number;
  time: ModifierTime;
}

export type StatFacet = 'value' | 'min' | 'max' | 'regen';

/** One stat's breakdown: its base, then the Modifiers acting on each facet. */
export interface StatBreakdownView {
  /** The value before the value facet's Modifiers, so the lines sum to the shown value. */
  base: number;
  /** Per facet, the Modifiers in force. An absent or empty facet draws no group. */
  facets: Partial<Record<StatFacet, readonly ModifierLineView[]>>;
  /** The stat's Regen unit, which its Regen lines read in. Absent = hours. */
  regenUnit?: RegenUnit;
}

/** One source that grants a trait. */
export interface TraitSourceView {
  key: string;
  source: ModifierSource;
  time: ModifierTime;
}

/** The source that set the Body now in force. */
export interface BodySourceView {
  bodyName: string;
  source: ModifierSource;
  time: ModifierTime;
}

/** One thing a trait or a held Effect changes; an Effect's amounts are summed over its copies. */
export type ChangeView =
  | { key: string; kind: 'stat'; statName: string; facet: StatFacet; amount: number; /** The entity whose stat it is, when not the reader's own. */ owner?: string; /** The stat's unit a Regen amount reads in. Absent = hours. */ per?: RegenUnit }
  | { key: string; kind: 'trait'; traitName: string }
  | { key: string; kind: 'body'; bodyName: string }
  | { key: string; kind: 'skill'; skillName: string };

/** One held named Effect. */
export interface EffectRowView {
  key: string;
  name: string;
  description?: string;
  /** What it changes that the player can see. */
  changes: readonly ChangeView[];
  /** The soonest-ending copy's time; Permanent when every copy is. */
  time: ModifierTime;
  copies: number;
}

/** What just applied, shown on the touched row. */
export interface ModifierCalloutView {
  /** Changes on every new application, so the same text shown twice starts again. */
  key: string;
  source: ModifierSource;
  /** The change in the player's words, such as "+12 Health". */
  change: string;
}
