// The words of a Condition clause in its two text modes. Fixed mode is the English that scripts, prompts and
// stored comparisons read (Q7); UI mode reads the catalog. A shape is one template with one tag per clause part.
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import type { Daypart, StatComparison, WeatherKind } from '@/types';
import type { ClausePart, ClauseRole } from './traitGates';
import { daypartWord } from './gameClock';
import { FIXED_WEATHER_NAMES, WEATHER_LABELS } from './weather';

/** Which words a clause reads: fixed English, or the UI Language. */
export type ClauseText = 'fixed' | 'ui';

/** A shape and its Not. */
export interface Polar { plain: string; not: string }
/** A shape whose first part is a fixed word, with the forms that open a sentence. */
export interface LeadPolar extends Polar { plainLead: string; notLead: string }
/** A shape per subject. A named owner leads with author text, so it has no lead form. */
export interface OwnedShapes { you: LeadPolar; player: LeadPolar; named: Polar; thisEntity: LeadPolar; itemOwner: LeadPolar; skillUser: LeadPolar }

export interface ClauseShapes {
  trait: OwnedShapes & { none: Polar };
  group: OwnedShapes & { none: LeadPolar };
  owned: OwnedShapes;
  equipped: OwnedShapes;
  stat: OwnedShapes & { none: Polar };
  playingAs: { you: LeadPolar; player: LeadPolar };
  time: LeadPolar;
  weather: LeadPolar;
  opening: LeadPolar;
  option: { number: string; on: string; off: string; choice: Polar };
}

/** What a missing name reads as. */
export type MissingKind = 'entity' | 'persona' | 'stat' | 'item' | 'trait' | 'group' | 'option' | 'value' | 'opening';

interface WordTable {
  comparison: { above: string; below: string; atLeast: string; atMost: string; exactly: string; differentFrom: string };
  missing: Record<MissingKind, string>;
  pick: { time: string; weather: string; opening: string };
}

/** Every word of a clause in one text mode. */
export interface ClauseWords {
  shapes: ClauseShapes;
  /** Wraps a clause and its checks part. */
  withChecks: string;
  comparison: (operator: StatComparison) => string;
  missing: Readonly<Record<MissingKind, string>>;
  pick: Readonly<WordTable['pick']>;
  /** A daypart's name inside a sentence: `evening`. */
  daypart: (part: Daypart) => string;
  weather: Readonly<Record<WeatherKind, string>>;
  /** A set of Openings named by count, when no labels are known. */
  openingCount: (count: number) => string;
  /** A Condition's number; `percent` adds the mark. */
  value: (value: number, percent: boolean) => string;
  /** An item Condition's State and identity checks, as one part. */
  checks: (checks: readonly string[], locale?: string) => string;
}

const FIXED_SHAPES: ClauseShapes = {
  trait: {
    you: {
      plain: fixedEnglish('<subject>you</subject> <verb>have</verb> <target/>'),
      not: fixedEnglish("<subject>you</subject> <verb>don't have</verb> <target/>"),
      plainLead: fixedEnglish('<subject>You</subject> <verb>have</verb> <target/>'),
      notLead: fixedEnglish("<subject>You</subject> <verb>don't have</verb> <target/>"),
    },
    player: {
      plain: fixedEnglish('<subject>the player</subject> <verb>has</verb> <target/>'),
      not: fixedEnglish("<subject>the player</subject> <verb>doesn't have</verb> <target/>"),
      plainLead: fixedEnglish('<subject>The player</subject> <verb>has</verb> <target/>'),
      notLead: fixedEnglish("<subject>The player</subject> <verb>doesn't have</verb> <target/>"),
    },
    named: {
      plain: fixedEnglish('<subject/> <verb>has</verb> <target/>'),
      not: fixedEnglish("<subject/> <verb>doesn't have</verb> <target/>"),
    },
    thisEntity: {
      plain: fixedEnglish('<subject>this entity</subject> <verb>has</verb> <target/>'),
      not: fixedEnglish("<subject>this entity</subject> <verb>doesn't have</verb> <target/>"),
      plainLead: fixedEnglish('<subject>This entity</subject> <verb>has</verb> <target/>'),
      notLead: fixedEnglish("<subject>This entity</subject> <verb>doesn't have</verb> <target/>"),
    },
    itemOwner: {
      plain: fixedEnglish("<subject>the item's owner</subject> <verb>has</verb> <target/>"),
      not: fixedEnglish("<subject>the item's owner</subject> <verb>doesn't have</verb> <target/>"),
      plainLead: fixedEnglish("<subject>The item's owner</subject> <verb>has</verb> <target/>"),
      notLead: fixedEnglish("<subject>The item's owner</subject> <verb>doesn't have</verb> <target/>"),
    },
    skillUser: {
      plain: fixedEnglish("<subject>the user</subject> <verb>has</verb> <target/>"),
      not: fixedEnglish("<subject>the user</subject> <verb>doesn't have</verb> <target/>"),
      plainLead: fixedEnglish("<subject>The user</subject> <verb>has</verb> <target/>"),
      notLead: fixedEnglish("<subject>The user</subject> <verb>doesn't have</verb> <target/>"),
    },
    none: {
      plain: fixedEnglish('<target/> <verb>is</verb> active'),
      not: fixedEnglish('<target/> <verb>is not</verb> active'),
    },
  },
  group: {
    you: {
      plain: fixedEnglish('<subject>you</subject> <verb>have a trait in</verb> <target/>'),
      not: fixedEnglish('<subject>you</subject> <verb>have no trait in</verb> <target/>'),
      plainLead: fixedEnglish('<subject>You</subject> <verb>have a trait in</verb> <target/>'),
      notLead: fixedEnglish('<subject>You</subject> <verb>have no trait in</verb> <target/>'),
    },
    player: {
      plain: fixedEnglish('<subject>the player</subject> <verb>has a trait in</verb> <target/>'),
      not: fixedEnglish('<subject>the player</subject> <verb>has no trait in</verb> <target/>'),
      plainLead: fixedEnglish('<subject>The player</subject> <verb>has a trait in</verb> <target/>'),
      notLead: fixedEnglish('<subject>The player</subject> <verb>has no trait in</verb> <target/>'),
    },
    named: {
      plain: fixedEnglish('<subject/> <verb>has a trait in</verb> <target/>'),
      not: fixedEnglish('<subject/> <verb>has no trait in</verb> <target/>'),
    },
    thisEntity: {
      plain: fixedEnglish('<subject>this entity</subject> <verb>has a trait in</verb> <target/>'),
      not: fixedEnglish('<subject>this entity</subject> <verb>has no trait in</verb> <target/>'),
      plainLead: fixedEnglish('<subject>This entity</subject> <verb>has a trait in</verb> <target/>'),
      notLead: fixedEnglish('<subject>This entity</subject> <verb>has no trait in</verb> <target/>'),
    },
    itemOwner: {
      plain: fixedEnglish("<subject>the item's owner</subject> <verb>has a trait in</verb> <target/>"),
      not: fixedEnglish("<subject>the item's owner</subject> <verb>has no trait in</verb> <target/>"),
      plainLead: fixedEnglish("<subject>The item's owner</subject> <verb>has a trait in</verb> <target/>"),
      notLead: fixedEnglish("<subject>The item's owner</subject> <verb>has no trait in</verb> <target/>"),
    },
    skillUser: {
      plain: fixedEnglish("<subject>the user</subject> <verb>has a trait in</verb> <target/>"),
      not: fixedEnglish("<subject>the user</subject> <verb>has no trait in</verb> <target/>"),
      plainLead: fixedEnglish("<subject>The user</subject> <verb>has a trait in</verb> <target/>"),
      notLead: fixedEnglish("<subject>The user</subject> <verb>has no trait in</verb> <target/>"),
    },
    none: {
      plain: fixedEnglish('<verb>a trait in</verb> <target/> is active'),
      not: fixedEnglish('<verb>no trait in</verb> <target/> is active'),
      plainLead: fixedEnglish('<verb>A trait in</verb> <target/> is active'),
      notLead: fixedEnglish('<verb>No trait in</verb> <target/> is active'),
    },
  },
  owned: {
    you: {
      plain: fixedEnglish('<subject>you</subject> <verb>own</verb> <target/>'),
      not: fixedEnglish("<subject>you</subject> <verb>don't own</verb> <target/>"),
      plainLead: fixedEnglish('<subject>You</subject> <verb>own</verb> <target/>'),
      notLead: fixedEnglish("<subject>You</subject> <verb>don't own</verb> <target/>"),
    },
    player: {
      plain: fixedEnglish('<subject>the player</subject> <verb>owns</verb> <target/>'),
      not: fixedEnglish("<subject>the player</subject> <verb>doesn't own</verb> <target/>"),
      plainLead: fixedEnglish('<subject>The player</subject> <verb>owns</verb> <target/>'),
      notLead: fixedEnglish("<subject>The player</subject> <verb>doesn't own</verb> <target/>"),
    },
    named: {
      plain: fixedEnglish('<subject/> <verb>owns</verb> <target/>'),
      not: fixedEnglish("<subject/> <verb>doesn't own</verb> <target/>"),
    },
    thisEntity: {
      plain: fixedEnglish('<subject>this entity</subject> <verb>owns</verb> <target/>'),
      not: fixedEnglish("<subject>this entity</subject> <verb>doesn't own</verb> <target/>"),
      plainLead: fixedEnglish('<subject>This entity</subject> <verb>owns</verb> <target/>'),
      notLead: fixedEnglish("<subject>This entity</subject> <verb>doesn't own</verb> <target/>"),
    },
    itemOwner: {
      plain: fixedEnglish("<subject>the item's owner</subject> <verb>owns</verb> <target/>"),
      not: fixedEnglish("<subject>the item's owner</subject> <verb>doesn't own</verb> <target/>"),
      plainLead: fixedEnglish("<subject>The item's owner</subject> <verb>owns</verb> <target/>"),
      notLead: fixedEnglish("<subject>The item's owner</subject> <verb>doesn't own</verb> <target/>"),
    },
    skillUser: {
      plain: fixedEnglish("<subject>the user</subject> <verb>owns</verb> <target/>"),
      not: fixedEnglish("<subject>the user</subject> <verb>doesn't own</verb> <target/>"),
      plainLead: fixedEnglish("<subject>The user</subject> <verb>owns</verb> <target/>"),
      notLead: fixedEnglish("<subject>The user</subject> <verb>doesn't own</verb> <target/>"),
    },
  },
  equipped: {
    you: {
      plain: fixedEnglish('<subject>you</subject> <verb>have equipped</verb> <target/>'),
      not: fixedEnglish("<subject>you</subject> <verb>don't have equipped</verb> <target/>"),
      plainLead: fixedEnglish('<subject>You</subject> <verb>have equipped</verb> <target/>'),
      notLead: fixedEnglish("<subject>You</subject> <verb>don't have equipped</verb> <target/>"),
    },
    player: {
      plain: fixedEnglish('<subject>the player</subject> <verb>has equipped</verb> <target/>'),
      not: fixedEnglish("<subject>the player</subject> <verb>doesn't have equipped</verb> <target/>"),
      plainLead: fixedEnglish('<subject>The player</subject> <verb>has equipped</verb> <target/>'),
      notLead: fixedEnglish("<subject>The player</subject> <verb>doesn't have equipped</verb> <target/>"),
    },
    named: {
      plain: fixedEnglish('<subject/> <verb>has equipped</verb> <target/>'),
      not: fixedEnglish("<subject/> <verb>doesn't have equipped</verb> <target/>"),
    },
    thisEntity: {
      plain: fixedEnglish('<subject>this entity</subject> <verb>has equipped</verb> <target/>'),
      not: fixedEnglish("<subject>this entity</subject> <verb>doesn't have equipped</verb> <target/>"),
      plainLead: fixedEnglish('<subject>This entity</subject> <verb>has equipped</verb> <target/>'),
      notLead: fixedEnglish("<subject>This entity</subject> <verb>doesn't have equipped</verb> <target/>"),
    },
    itemOwner: {
      plain: fixedEnglish("<subject>the item's owner</subject> <verb>has equipped</verb> <target/>"),
      not: fixedEnglish("<subject>the item's owner</subject> <verb>doesn't have equipped</verb> <target/>"),
      plainLead: fixedEnglish("<subject>The item's owner</subject> <verb>has equipped</verb> <target/>"),
      notLead: fixedEnglish("<subject>The item's owner</subject> <verb>doesn't have equipped</verb> <target/>"),
    },
    skillUser: {
      plain: fixedEnglish("<subject>the user</subject> <verb>has equipped</verb> <target/>"),
      not: fixedEnglish("<subject>the user</subject> <verb>doesn't have equipped</verb> <target/>"),
      plainLead: fixedEnglish("<subject>The user</subject> <verb>has equipped</verb> <target/>"),
      notLead: fixedEnglish("<subject>The user</subject> <verb>doesn't have equipped</verb> <target/>"),
    },
  },
  stat: {
    you: {
      plain: fixedEnglish('<subject>your</subject> <target/> <verb>is</verb> <comparison/> <value/>'),
      not: fixedEnglish('<subject>your</subject> <target/> <verb>is not</verb> <comparison/> <value/>'),
      plainLead: fixedEnglish('<subject>Your</subject> <target/> <verb>is</verb> <comparison/> <value/>'),
      notLead: fixedEnglish('<subject>Your</subject> <target/> <verb>is not</verb> <comparison/> <value/>'),
    },
    player: {
      plain: fixedEnglish("<subject>the player</subject>'s <target/> <verb>is</verb> <comparison/> <value/>"),
      not: fixedEnglish("<subject>the player</subject>'s <target/> <verb>is not</verb> <comparison/> <value/>"),
      plainLead: fixedEnglish("<subject>The player</subject>'s <target/> <verb>is</verb> <comparison/> <value/>"),
      notLead: fixedEnglish("<subject>The player</subject>'s <target/> <verb>is not</verb> <comparison/> <value/>"),
    },
    named: {
      plain: fixedEnglish("<subject/>'s <target/> <verb>is</verb> <comparison/> <value/>"),
      not: fixedEnglish("<subject/>'s <target/> <verb>is not</verb> <comparison/> <value/>"),
    },
    thisEntity: {
      plain: fixedEnglish("<subject>this entity</subject>'s <target/> <verb>is</verb> <comparison/> <value/>"),
      not: fixedEnglish("<subject>this entity</subject>'s <target/> <verb>is not</verb> <comparison/> <value/>"),
      plainLead: fixedEnglish("<subject>This entity</subject>'s <target/> <verb>is</verb> <comparison/> <value/>"),
      notLead: fixedEnglish("<subject>This entity</subject>'s <target/> <verb>is not</verb> <comparison/> <value/>"),
    },
    itemOwner: {
      plain: fixedEnglish("<subject>the item's owner</subject>'s <target/> <verb>is</verb> <comparison/> <value/>"),
      not: fixedEnglish("<subject>the item's owner</subject>'s <target/> <verb>is not</verb> <comparison/> <value/>"),
      plainLead: fixedEnglish("<subject>The item's owner</subject>'s <target/> <verb>is</verb> <comparison/> <value/>"),
      notLead: fixedEnglish("<subject>The item's owner</subject>'s <target/> <verb>is not</verb> <comparison/> <value/>"),
    },
    skillUser: {
      plain: fixedEnglish("<subject>the user</subject>'s <target/> <verb>is</verb> <comparison/> <value/>"),
      not: fixedEnglish("<subject>the user</subject>'s <target/> <verb>is not</verb> <comparison/> <value/>"),
      plainLead: fixedEnglish("<subject>The user</subject>'s <target/> <verb>is</verb> <comparison/> <value/>"),
      notLead: fixedEnglish("<subject>The user</subject>'s <target/> <verb>is not</verb> <comparison/> <value/>"),
    },
    none: {
      plain: fixedEnglish('<target/> <verb>is</verb> <comparison/> <value/>'),
      not: fixedEnglish('<target/> <verb>is not</verb> <comparison/> <value/>'),
    },
  },
  playingAs: {
    you: {
      plain: fixedEnglish('you <verb>are</verb> <target/>'),
      not: fixedEnglish('you <verb>are not</verb> <target/>'),
      plainLead: fixedEnglish('You <verb>are</verb> <target/>'),
      notLead: fixedEnglish('You <verb>are not</verb> <target/>'),
    },
    player: {
      plain: fixedEnglish('the player <verb>is</verb> <target/>'),
      not: fixedEnglish('the player <verb>is not</verb> <target/>'),
      plainLead: fixedEnglish('The player <verb>is</verb> <target/>'),
      notLead: fixedEnglish('The player <verb>is not</verb> <target/>'),
    },
  },
  time: {
    plain: fixedEnglish('it <verb>is</verb> <set/>'),
    not: fixedEnglish('it <verb>is not</verb> <set/>'),
    plainLead: fixedEnglish('It <verb>is</verb> <set/>'),
    notLead: fixedEnglish('It <verb>is not</verb> <set/>'),
  },
  weather: {
    plain: fixedEnglish('the weather <verb>is</verb> <set/>'),
    not: fixedEnglish('the weather <verb>is not</verb> <set/>'),
    plainLead: fixedEnglish('The weather <verb>is</verb> <set/>'),
    notLead: fixedEnglish('The weather <verb>is not</verb> <set/>'),
  },
  opening: {
    plain: fixedEnglish('the opening <verb>is</verb> <set/>'),
    not: fixedEnglish('the opening <verb>is not</verb> <set/>'),
    plainLead: fixedEnglish('The opening <verb>is</verb> <set/>'),
    notLead: fixedEnglish('The opening <verb>is not</verb> <set/>'),
  },
  option: {
    number: fixedEnglish('<target/> is <comparison/> <value/>'),
    on: fixedEnglish('<target/> is <value>on</value>'),
    off: fixedEnglish('<target/> is <value>off</value>'),
    choice: {
      plain: fixedEnglish('<target/> <verb>is</verb> <value/>'),
      not: fixedEnglish('<target/> <verb>is not</verb> <value/>'),
    },
  },
};

const UI_SHAPES: ClauseShapes = {
  trait: {
    you: {
      get plain() { return i18n.t(($) => $.game.conditionClause.trait.you.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.trait.you.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.trait.you.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.trait.you.notLead); },
    },
    player: {
      get plain() { return i18n.t(($) => $.game.conditionClause.trait.player.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.trait.player.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.trait.player.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.trait.player.notLead); },
    },
    named: {
      get plain() { return i18n.t(($) => $.game.conditionClause.trait.named.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.trait.named.not); },
    },
    thisEntity: {
      get plain() { return i18n.t(($) => $.game.conditionClause.trait.thisEntity.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.trait.thisEntity.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.trait.thisEntity.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.trait.thisEntity.notLead); },
    },
    itemOwner: {
      get plain() { return i18n.t(($) => $.game.conditionClause.trait.itemOwner.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.trait.itemOwner.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.trait.itemOwner.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.trait.itemOwner.notLead); },
    },
    skillUser: {
      get plain() { return i18n.t(($) => $.game.conditionClause.trait.skillUser.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.trait.skillUser.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.trait.skillUser.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.trait.skillUser.notLead); },
    },
    none: {
      get plain() { return i18n.t(($) => $.game.conditionClause.trait.none.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.trait.none.not); },
    },
  },
  group: {
    you: {
      get plain() { return i18n.t(($) => $.game.conditionClause.group.you.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.group.you.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.group.you.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.group.you.notLead); },
    },
    player: {
      get plain() { return i18n.t(($) => $.game.conditionClause.group.player.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.group.player.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.group.player.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.group.player.notLead); },
    },
    named: {
      get plain() { return i18n.t(($) => $.game.conditionClause.group.named.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.group.named.not); },
    },
    thisEntity: {
      get plain() { return i18n.t(($) => $.game.conditionClause.group.thisEntity.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.group.thisEntity.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.group.thisEntity.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.group.thisEntity.notLead); },
    },
    itemOwner: {
      get plain() { return i18n.t(($) => $.game.conditionClause.group.itemOwner.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.group.itemOwner.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.group.itemOwner.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.group.itemOwner.notLead); },
    },
    skillUser: {
      get plain() { return i18n.t(($) => $.game.conditionClause.group.skillUser.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.group.skillUser.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.group.skillUser.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.group.skillUser.notLead); },
    },
    none: {
      get plain() { return i18n.t(($) => $.game.conditionClause.group.none.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.group.none.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.group.none.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.group.none.notLead); },
    },
  },
  owned: {
    you: {
      get plain() { return i18n.t(($) => $.game.conditionClause.owned.you.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.owned.you.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.owned.you.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.owned.you.notLead); },
    },
    player: {
      get plain() { return i18n.t(($) => $.game.conditionClause.owned.player.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.owned.player.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.owned.player.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.owned.player.notLead); },
    },
    named: {
      get plain() { return i18n.t(($) => $.game.conditionClause.owned.named.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.owned.named.not); },
    },
    thisEntity: {
      get plain() { return i18n.t(($) => $.game.conditionClause.owned.thisEntity.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.owned.thisEntity.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.owned.thisEntity.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.owned.thisEntity.notLead); },
    },
    itemOwner: {
      get plain() { return i18n.t(($) => $.game.conditionClause.owned.itemOwner.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.owned.itemOwner.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.owned.itemOwner.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.owned.itemOwner.notLead); },
    },
    skillUser: {
      get plain() { return i18n.t(($) => $.game.conditionClause.owned.skillUser.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.owned.skillUser.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.owned.skillUser.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.owned.skillUser.notLead); },
    },
  },
  equipped: {
    you: {
      get plain() { return i18n.t(($) => $.game.conditionClause.equipped.you.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.equipped.you.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.equipped.you.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.equipped.you.notLead); },
    },
    player: {
      get plain() { return i18n.t(($) => $.game.conditionClause.equipped.player.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.equipped.player.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.equipped.player.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.equipped.player.notLead); },
    },
    named: {
      get plain() { return i18n.t(($) => $.game.conditionClause.equipped.named.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.equipped.named.not); },
    },
    thisEntity: {
      get plain() { return i18n.t(($) => $.game.conditionClause.equipped.thisEntity.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.equipped.thisEntity.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.equipped.thisEntity.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.equipped.thisEntity.notLead); },
    },
    itemOwner: {
      get plain() { return i18n.t(($) => $.game.conditionClause.equipped.itemOwner.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.equipped.itemOwner.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.equipped.itemOwner.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.equipped.itemOwner.notLead); },
    },
    skillUser: {
      get plain() { return i18n.t(($) => $.game.conditionClause.equipped.skillUser.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.equipped.skillUser.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.equipped.skillUser.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.equipped.skillUser.notLead); },
    },
  },
  stat: {
    you: {
      get plain() { return i18n.t(($) => $.game.conditionClause.stat.you.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.stat.you.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.stat.you.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.stat.you.notLead); },
    },
    player: {
      get plain() { return i18n.t(($) => $.game.conditionClause.stat.player.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.stat.player.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.stat.player.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.stat.player.notLead); },
    },
    named: {
      get plain() { return i18n.t(($) => $.game.conditionClause.stat.named.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.stat.named.not); },
    },
    thisEntity: {
      get plain() { return i18n.t(($) => $.game.conditionClause.stat.thisEntity.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.stat.thisEntity.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.stat.thisEntity.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.stat.thisEntity.notLead); },
    },
    itemOwner: {
      get plain() { return i18n.t(($) => $.game.conditionClause.stat.itemOwner.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.stat.itemOwner.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.stat.itemOwner.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.stat.itemOwner.notLead); },
    },
    skillUser: {
      get plain() { return i18n.t(($) => $.game.conditionClause.stat.skillUser.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.stat.skillUser.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.stat.skillUser.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.stat.skillUser.notLead); },
    },
    none: {
      get plain() { return i18n.t(($) => $.game.conditionClause.stat.none.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.stat.none.not); },
    },
  },
  playingAs: {
    you: {
      get plain() { return i18n.t(($) => $.game.conditionClause.playingAs.you.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.playingAs.you.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.playingAs.you.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.playingAs.you.notLead); },
    },
    player: {
      get plain() { return i18n.t(($) => $.game.conditionClause.playingAs.player.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.playingAs.player.not); },
      get plainLead() { return i18n.t(($) => $.game.conditionClause.playingAs.player.plainLead); },
      get notLead() { return i18n.t(($) => $.game.conditionClause.playingAs.player.notLead); },
    },
  },
  time: {
    get plain() { return i18n.t(($) => $.game.conditionClause.time.plain); },
    get not() { return i18n.t(($) => $.game.conditionClause.time.not); },
    get plainLead() { return i18n.t(($) => $.game.conditionClause.time.plainLead); },
    get notLead() { return i18n.t(($) => $.game.conditionClause.time.notLead); },
  },
  weather: {
    get plain() { return i18n.t(($) => $.game.conditionClause.weather.plain); },
    get not() { return i18n.t(($) => $.game.conditionClause.weather.not); },
    get plainLead() { return i18n.t(($) => $.game.conditionClause.weather.plainLead); },
    get notLead() { return i18n.t(($) => $.game.conditionClause.weather.notLead); },
  },
  opening: {
    get plain() { return i18n.t(($) => $.game.conditionClause.opening.plain); },
    get not() { return i18n.t(($) => $.game.conditionClause.opening.not); },
    get plainLead() { return i18n.t(($) => $.game.conditionClause.opening.plainLead); },
    get notLead() { return i18n.t(($) => $.game.conditionClause.opening.notLead); },
  },
  option: {
    get number() { return i18n.t(($) => $.game.conditionClause.option.number); },
    get on() { return i18n.t(($) => $.game.conditionClause.option.on); },
    get off() { return i18n.t(($) => $.game.conditionClause.option.off); },
    choice: {
      get plain() { return i18n.t(($) => $.game.conditionClause.option.choice.plain); },
      get not() { return i18n.t(($) => $.game.conditionClause.option.choice.not); },
    },
  },
};

const FIXED_WORDS = {
  comparison: {
    above: fixedEnglish('above'),
    below: fixedEnglish('below'),
    atLeast: fixedEnglish('at least'),
    atMost: fixedEnglish('at most'),
    exactly: fixedEnglish('exactly'),
    differentFrom: fixedEnglish('different from'),
  },
  missing: {
    entity: fixedEnglish('a missing entity'),
    persona: fixedEnglish('a missing persona'),
    stat: fixedEnglish('a missing stat'),
    item: fixedEnglish('a missing item'),
    trait: fixedEnglish('a missing trait'),
    group: fixedEnglish('a missing group'),
    option: fixedEnglish('a missing World Option'),
    value: fixedEnglish('a missing value'),
    opening: fixedEnglish('a missing Opening'),
  },
  pick: {
    time: fixedEnglish('pick a time'),
    weather: fixedEnglish('pick the weather'),
    opening: fixedEnglish('pick an opening'),
  },
  dayparts: {
    night: fixedEnglish('night'),
    dawn: fixedEnglish('dawn'),
    morning: fixedEnglish('morning'),
    midday: fixedEnglish('midday'),
    afternoon: fixedEnglish('afternoon'),
    evening: fixedEnglish('evening'),
  },
};

const UI_WORDS = {
  comparison: {
    get above() { return i18n.t(($) => $.game.conditionClause.comparison.above); },
    get below() { return i18n.t(($) => $.game.conditionClause.comparison.below); },
    get atLeast() { return i18n.t(($) => $.game.conditionClause.comparison.atLeast); },
    get atMost() { return i18n.t(($) => $.game.conditionClause.comparison.atMost); },
    get exactly() { return i18n.t(($) => $.game.conditionClause.comparison.exactly); },
    get differentFrom() { return i18n.t(($) => $.game.conditionClause.comparison.differentFrom); },
  },
  missing: {
    get entity() { return i18n.t(($) => $.game.conditionClause.missing.entity); },
    get persona() { return i18n.t(($) => $.game.conditionClause.missing.persona); },
    get stat() { return i18n.t(($) => $.game.conditionClause.missing.stat); },
    get item() { return i18n.t(($) => $.game.conditionClause.missing.item); },
    get trait() { return i18n.t(($) => $.game.conditionClause.missing.trait); },
    get group() { return i18n.t(($) => $.game.conditionClause.missing.group); },
    get option() { return i18n.t(($) => $.game.conditionClause.missing.option); },
    get value() { return i18n.t(($) => $.game.conditionClause.missing.value); },
    get opening() { return i18n.t(($) => $.game.conditionClause.missing.opening); },
  },
  pick: {
    get time() { return i18n.t(($) => $.game.conditionClause.pick.time); },
    get weather() { return i18n.t(($) => $.game.conditionClause.pick.weather); },
    get opening() { return i18n.t(($) => $.game.conditionClause.pick.opening); },
  },
};

/** The six comparisons, in the order a list offers them. */
export const COMPARISONS: readonly StatComparison[] = ['>', '<', '>=', '<=', '=', '≠'];

const comparisonOf = (table: WordTable['comparison']) => (operator: StatComparison): string => {
  switch (operator) {
    case '>': return table.above;
    case '<': return table.below;
    case '>=': return table.atLeast;
    case '<=': return table.atMost;
    case '=': return table.exactly;
    case '≠': return table.differentFrom;
  }
};

const FIXED: ClauseWords = {
  shapes: FIXED_SHAPES,
  withChecks: fixedEnglish('<clause/> <checks/>'),
  comparison: comparisonOf(FIXED_WORDS.comparison),
  missing: FIXED_WORDS.missing,
  pick: FIXED_WORDS.pick,
  daypart: (part) => FIXED_WORDS.dayparts[part],
  weather: FIXED_WEATHER_NAMES,
  openingCount: (count) => (count > 1 ? fixedEnglish(`one of ${count} openings`) : fixedEnglish('an opening')),
  value: (value, percent) => `${value}${percent ? '%' : ''}`,
  checks: (checks) => `(${checks.join(', ')})`,
};

const UI: ClauseWords = {
  shapes: UI_SHAPES,
  get withChecks() { return i18n.t(($) => $.game.conditionClause.withChecks); },
  comparison: comparisonOf(UI_WORDS.comparison),
  missing: UI_WORDS.missing,
  pick: UI_WORDS.pick,
  daypart: daypartWord,
  weather: WEATHER_LABELS,
  openingCount: (count) => i18n.t(($) => $.game.conditionClause.openingCount, { count }),
  value: (value, percent) => (percent
    ? i18n.t(($) => $.game.conditionClause.value.percent, { value })
    : i18n.t(($) => $.game.conditionClause.value.number, { value })),
  checks: (checks, locale) => i18n.t(($) => $.game.conditionClause.checks, { checks: formatList(checks, 'unit', locale) }),
};

/** The words of one text mode; absent: fixed. */
export const clauseWords = (text?: ClauseText): ClauseWords => (text === 'ui' ? UI : FIXED);

// eslint-disable-next-line no-restricted-syntax -- the clause role ids, which a shape's tags name
const ROLES: ReadonlySet<string> = new Set<ClauseRole>(['subject', 'verb', 'target', 'comparison', 'value', 'checks', 'set', 'word']);
// A self-closing tag, or a tag around its words.
const TAG = /<([A-Za-z]+)\s*\/>|<([A-Za-z]+)>([^<]*)<\/\2>/g;

/** A part's marks without its text. */
const marksOf = (part: ClausePart | undefined): Pick<ClausePart, 'broken' | 'why'> =>
  ({ ...(part?.broken && { broken: true as const }), ...(part?.why && { why: part.why }) });

/**
 * A shape's parts, in the template's order. A self-closing tag takes its slot's part (or parts); a tag around
 * words takes its role from its name and its marks from its slot; untagged words are a `word` part. A part
 * with no space before it attaches to the one before.
 */
export function shapeParts(template: string, slots: Readonly<Partial<Record<string, ClausePart | readonly ClausePart[]>>>): ClausePart[] {
  const parts: ClausePart[] = [];
  // Whether a space came after the last part.
  let spaced = false;
  const push = (part: ClausePart) => {
    parts.push(parts.length && !spaced ? { ...part, attach: true } : part);
    spaced = false;
  };
  const words = (run: string) => {
    const text = run.trim();
    if (/^\s/.test(run)) spaced = true;
    if (!text) return;
    push({ role: 'word', text });
    spaced = /\s$/.test(run);
  };
  let at = 0;
  for (const match of template.matchAll(TAG)) {
    words(template.slice(at, match.index));
    at = match.index + match[0].length;
    const [, slotName, roleName, text] = match;
    if (slotName !== undefined) {
      const slot = slots[slotName];
      const list: readonly ClausePart[] = slot === undefined ? [] : 'role' in slot ? [slot] : slot;
      list.forEach((part, i) => (i ? parts.push(part) : push(part)));
    } else {
      const slot = slots[roleName];
      push({ role: ROLES.has(roleName) ? (roleName as ClauseRole) : 'word', text, ...marksOf(slot && 'role' in slot ? slot : undefined) });
    }
  }
  words(template.slice(at));
  return parts;
}
