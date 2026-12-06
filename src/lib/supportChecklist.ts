import { i18n } from '@/i18n/instance';
import type { PatreonStatus } from '@/services/PatreonService';
import type { SupporterTier } from '@/types';

export type ChecklistStepId = 'signIn' | 'pledge' | 'link' | 'switch';

/** Everything the checklist reads, as plain facts. `patreon` is undefined until a status read answers. */
export interface ChecklistFacts {
  signedIn: boolean;
  /** The 18+ check is answered for this account. */
  attested: boolean;
  patreon: PatreonStatus | undefined;
  /** This device opened the Patreon page from the checklist. */
  patreonOpened: boolean;
  onFormamorphAi: boolean;
}

export interface ChecklistRow {
  id: ChecklistStepId;
  title: string;
  hint: string;
  done: boolean;
}

export type ChecklistAction = 'signIn' | 'openPatreon' | 'link' | 'switch' | 'back';

const linked = ({ patreon }: ChecklistFacts): boolean => patreon?.linked === true;
// Only a link shows a tier, so a pledge counts as done only once the link proves it.
const pledged = ({ patreon }: ChecklistFacts): boolean => patreon?.linked === true && patreon.tier !== null;

export function checklistRows(facts: ChecklistFacts): readonly ChecklistRow[] {
  const signedIn = facts.signedIn && facts.attested;
  return [
    {
      id: 'signIn',
      title: i18n.t(($) => $.game.supportChecklist.signIn.title),
      done: signedIn,
      hint: signedIn ? i18n.t(($) => $.game.supportChecklist.signIn.done) : i18n.t(($) => $.game.supportChecklist.signIn.todo),
    },
    {
      id: 'pledge',
      title: i18n.t(($) => $.game.supportChecklist.pledge.title),
      done: pledged(facts),
      hint: pledged(facts)
        ? i18n.t(($) => $.game.supportChecklist.pledge.done)
        : linked(facts) ? i18n.t(($) => $.game.supportChecklist.pledge.noPledgeYet) : i18n.t(($) => $.game.supportChecklist.pledge.todo),
    },
    {
      id: 'link',
      title: i18n.t(($) => $.game.supportChecklist.link.title),
      done: linked(facts),
      hint: linked(facts) ? i18n.t(($) => $.game.supportChecklist.link.done) : i18n.t(($) => $.game.supportChecklist.link.todo),
    },
    {
      id: 'switch',
      title: i18n.t(($) => $.game.supportChecklist.switch.title),
      done: facts.onFormamorphAi,
      hint: facts.onFormamorphAi ? i18n.t(($) => $.game.supportChecklist.switch.done) : i18n.t(($) => $.game.supportChecklist.switch.todo),
    },
  ];
}

/** The first unfinished row's action. A player back from Patreon with no link goes straight to Link Patreon. */
export function checklistAction(facts: ChecklistFacts): ChecklistAction {
  const first = checklistRows(facts).find((row) => !row.done);
  if (!first) return 'back';
  if (first.id === 'signIn') return 'signIn';
  if (first.id === 'pledge') return facts.patreonOpened && !linked(facts) ? 'link' : 'openPatreon';
  if (first.id === 'link') return 'link';
  return 'switch';
}

export const checklistDoneCount = (facts: ChecklistFacts): number => checklistRows(facts).filter((row) => row.done).length;

/** The fire grows with the steps finished, not with the player's tier. */
export function checklistFireTier(doneCount: number): SupporterTier {
  if (doneCount >= 4) return 'supporter_top';
  return doneCount >= 2 ? 'supporter_plus' : 'supporter';
}
