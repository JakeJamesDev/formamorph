import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ContestRulesDialog } from '@/components/community/ContestRulesDialog';
import { PublishOptionSwitch } from '@/components/menu/PublishOptionSwitch';
import { cn } from '@/lib/utils';
import { formatServerDate } from '@/lib/serverDate';
import type { ServerEvent } from '@/types';

interface ContestEntryCardProps {
  /** The contest taking entries. */
  contest: ServerEvent;
  /** Whether this publish is going in as an entry. */
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  /** The listing this author already has in the contest, when they have one. */
  enteredName?: string | null;
  /** Take that entry back out. Absent leaves the card's advice to be acted on elsewhere. */
  onWithdraw?: () => void;
  /** Whether a withdrawal is in flight, which quiets the control. */
  withdrawing?: boolean;
  /** A refusal the server gave, shown where the switch was. */
  error?: string | null;
  /**
   * The listing being replaced is the one already entered: the card is context, not a control.
   *
   * Nothing here is offered, because nothing here applies — the update keeps the entry either way, and a
   * withdraw beside an update reads as a choice about the upload rather than about the entry.
   */
  readOnly?: boolean;
}

/**
 * The opt-in that turns a publish into a contest entry.
 *
 * Entering is a decision about this upload rather than about the world, which is why it lives here and
 * not in the editor: the switch arms one publish, and the flag rides the request beside the tags rather
 * than inside the content.
 *
 * An author who already has an entry is told so instead of being offered a switch the server would
 * refuse. The rules sit behind the same dialog the contest tab shows, because publishing into a contest
 * is the moment they are agreed to.
 */
export function ContestEntryCard({
  contest, checked, onCheckedChange, enteredName, onWithdraw, withdrawing, error, readOnly = false,
}: ContestEntryCardProps) {
  const { t } = useTranslation('game');
  const [rulesOpen, setRulesOpen] = useState(false);
  // Any of the three takes the switch away: there is nothing this publish can still opt into.
  const armed = !readOnly && !enteredName && !error;

  return (
    <div
      className={cn(
        'mt-4 flex items-center gap-3 rounded-lg border p-3 transition-colors',
        checked && armed ? 'border-warning/60 bg-warning/10' : 'bg-card',
      )}
    >
      <Trophy className="h-5 w-5 shrink-0 text-warning" aria-hidden />

      <div className="flex-1 min-w-0">
        {/* Nothing here truncates: on a narrow screen the clip takes the contest's own name, or the
            one-entry-per-creator half of the line under it. Both are what an author is agreeing to. */}
        <div className="text-label font-semibold">{contest.title}</div>
        {readOnly ? (
          <div className="text-meta text-muted-foreground">
            {t(($) => $.game.contestEntryCard.yourEntry)}
          </div>
        ) : enteredName ? (
          <div className="text-meta text-muted-foreground">
            {t(($) => $.game.contestEntryCard.alreadyEntered, { name: enteredName })}
          </div>
        ) : error ? (
          <div className="text-meta text-destructive">{error}</div>
        ) : (
          <div className="text-meta text-muted-foreground">
            {t(($) => $.game.contestEntryCard.enterThisWorld, { date: formatServerDate(contest.endsAt) })}
          </div>
        )}
        <div className="flex items-center gap-3">
          <Button variant="link" className="px-0 h-auto text-meta" onClick={() => setRulesOpen(true)}>
            {t(($) => $.game.contestEntryCard.rules)}
          </Button>
          {/* Beside the line that advises it, so "withdraw it first" is something to press rather than a
              trip to another screen. */}
          {!readOnly && enteredName && onWithdraw && (
            <Button
              variant="link"
              className="px-0 h-auto text-meta text-destructive"
              disabled={withdrawing}
              onClick={onWithdraw}
            >
              {withdrawing ? t(($) => $.game.contestEntryCard.withdrawing) : t(($) => $.game.contestEntryCard.withdraw)}
            </Button>
          )}
        </div>
      </div>

      {armed && (
        <PublishOptionSwitch
          checked={checked}
          onCheckedChange={onCheckedChange}
          label={t(($) => $.game.contestEntryCard.enterInto, { title: contest.title })}
          onClassName="bg-warning"
        />
      )}

      <ContestRulesDialog contest={contest} open={rulesOpen} onOpenChange={setRulesOpen} />
    </div>
  );
}
