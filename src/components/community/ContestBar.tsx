import { useMemo, useState } from 'react';
import { Calendar, Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Meta } from '@/components/ui/typography';
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { ContestRulesDialog } from '@/components/community/ContestRulesDialog';
import { formatServerDate } from '@/lib/serverDate';
import { contestPhase, contestSections, type ContestPhase } from '@/lib/contests';
import { daysRemaining, firstPlaceOf, placementsOf } from '@/lib/serverEvents';
import { PLACE_COLORS, PLACE_LABELS, PLACE_PLATES, tiedForFirstLine } from '@/lib/placeLabels';
import type { ServerEvent } from '@/types';

interface ContestBarProps {
  /** The contest being browsed. */
  contest: ServerEvent;
  /** Every contest a player may switch to, running one first. A single one hides the selector. */
  contests: ServerEvent[];
  onSelect: (id: string) => void;
  /** How many listings the grid below is showing. */
  entryCount: number;
}

/** What the bar says about where the contest stands. */
function statusLine(contest: ServerEvent, phase: ContestPhase | null): string {
  // Unreachable through `contestsOf`, which drops a contest players never see.
  if (phase === null) return '';
  if (phase === 'decided') {
    // The gold name with a count of the rest, rather than the whole podium: the band below spells it out,
    // and a bar that lists three worlds pushes the entries it sits above off the screen. A shared 1st is
    // the same argument one step further — a count stands in for the names there too.
    const podium = placementsOf(contest);
    const first = firstPlaceOf(contest);
    if (first.length === 0) return i18n.t(($) => $.shared.community.contest.resultsAnnounced);
    const runnersUp = podium.length - first.length;
    if (first.length > 1) {
      const tied = tiedForFirstLine(first.length);
      return runnersUp > 0 ? i18n.t(($) => $.shared.community.contest.tiedMorePlaced, { tied, more: runnersUp }) : tied;
    }
    const winner = { world: first[0].worldName, author: first[0].authorName };
    return runnersUp > 0
      ? i18n.t(($) => $.shared.community.contest.winnerMorePlaced, { ...winner, more: runnersUp })
      : i18n.t(($) => $.shared.community.contest.winner, winner);
  }
  if (phase === 'judging') return i18n.t(($) => $.shared.community.contest.closedJudging, { date: formatServerDate(contest.endsAt) });
  const days = daysRemaining(contest);
  return days === null
    ? i18n.t(($) => $.shared.community.contest.openForEntries)
    : i18n.t(($) => $.shared.community.contest.daysLeftToEnter, { count: days });
}

/**
 * The slim bar above a contest's entries: which contest this is, where it stands, and its rules.
 *
 * The rules live behind a button rather than in the bar itself. They are what an author agrees to and
 * what a reader can check, but they are read once — a wall of them above every visit's grid pushes the
 * entries themselves off the screen the tab exists to show.
 *
 * The order the grid is in is never mentioned. That entries are shuffled while the contest runs is how
 * the tab is fair, not something a player is asked to think about.
 */
export function ContestBar({ contest, contests, onSelect, entryCount }: ContestBarProps) {
  const { t, i18n } = useTranslation('shared');
  const [rulesOpen, setRulesOpen] = useState(false);
  const phase = contestPhase(contest);
  const dates = t(($) => $.shared.community.contest.dates, {
    start: formatServerDate(contest.startsAt), end: formatServerDate(contest.endsAt),
  });
  // The archive is permanent, so this list is a calendar rather than a menu: what has not concluded sits
  // on top and everything else is filed under the year it ran.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- i18n.language is the trigger for the section names, not an input
  const sections = useMemo(() => contestSections(contests), [contests, i18n.language]);

  return (
    <div className="shrink-0 border-b px-6 py-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-label">
      <Trophy className="h-4 w-4 shrink-0 text-gold" aria-hidden />

      {contests.length > 1 ? (
        <Select value={contest.id} onValueChange={onSelect}>
          <SelectTrigger className="h-8 w-[16rem] max-w-full font-semibold" aria-label={t(($) => $.shared.community.contest.contest)}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sections.map((section) => (
              <SelectGroup key={section.label}>
                <SelectLabel>{section.label}</SelectLabel>
                {section.contests.map((option) => (
                  <SelectItem key={option.id} value={option.id}>{option.title}</SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span className="font-semibold truncate">{contest.title}</span>
      )}

      <Meta className="truncate">{statusLine(contest, phase)}</Meta>
      <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-secondary text-secondary-foreground px-2 py-0.5 text-meta font-semibold">
        <Calendar className="h-3 w-3" aria-hidden /> {dates}
      </span>
      <Meta>{t(($) => $.shared.community.contest.entries, { count: entryCount })}</Meta>

      <Button variant="outline" size="sm" className="ml-auto shrink-0" onClick={() => setRulesOpen(true)}>
        {t(($) => $.shared.community.contest.rules)}
      </Button>

      <ContestRulesDialog contest={contest} open={rulesOpen} onOpenChange={setRulesOpen} />
    </div>
  );
}

interface ContestPodiumProps {
  contest: ServerEvent;
}

/**
 * The podium band under the slim bar, once a contest has announced its results.
 *
 * Every announced place in order, so results read like results rather than like one name with the rest
 * left implied. Reads the snapshots the announcement stamped onto the contest rather than the entry grid:
 * a placed world that has since been deleted still placed, and the archive says so.
 *
 * A wrapping row rather than a fixed column count, because a shared place puts any number of worlds on
 * a podium: columns would either crush them or drop the extras. Each card wears its own metal, which is
 * the only thing telling two worlds that share a place from two that did not — the plate is the answer,
 * and tied cards are deliberately identical.
 */
export function ContestPodium({ contest }: ContestPodiumProps) {
  const { t } = useTranslation('shared');
  const podium = placementsOf(contest);
  if (podium.length === 0) return null;

  return (
    <div className="shrink-0 mx-6 mt-4 flex flex-wrap gap-2">
      {podium.map(({ place, worldId, worldName, authorName }, index) => (
        // Keyed by world rather than by place, which repeats on a tie. A deleted listing hands back no
        // id at all, so the position stands in for it there.
        <div
          key={worldId ?? `placed-${index}`}
          data-testid="podium-card"
          className={cn('flex grow basis-64 items-center gap-3 rounded-lg border px-4 py-3 min-w-0', PLACE_PLATES[place])}
        >
          <Trophy className={cn('h-6 w-6 shrink-0', PLACE_COLORS[place])} aria-hidden />
          <div className="min-w-0">
            <div className={cn('text-meta font-semibold', PLACE_COLORS[place])}>{PLACE_LABELS[place]}</div>
            <div className="text-label font-semibold truncate">{worldName}</div>
            <div className="text-meta text-muted-foreground truncate">{t(($) => $.shared.community.contest.byAuthor, { author: authorName })}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
