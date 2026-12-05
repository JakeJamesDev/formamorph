import { Clock, ShieldAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { WorldRecord } from "@/components/WorldDetails";
import { isQuarantined, quarantineDaysLeft, quarantineDeadline } from "@/lib/quarantine";
import { MODERATION_LABELS, PENDING_REVIEW_HINT, UPDATE_PENDING_HINT, moderationStatus, type ModerationStatus } from "@/lib/listingModeration";

interface ModerationMarkerProps {
  listing: WorldRecord;
  /** Whether a staff quarantine of an approved listing shows too, beside the review states. */
  showStaffQuarantine?: boolean;
  /** Whether the box shows its title alone, without the hint or the deadline under it. */
  titleOnly?: boolean;
  className?: string;
}

/**
 * The box that says a listing is not live, or not as its author left it: waiting for review, with an
 * update waiting, resubmitted, or quarantined.
 *
 * Only the author and the staff receive these listings, so the deadline is stated plainly.
 */
export function ModerationMarker({ listing, showStaffQuarantine = true, titleOnly = false, className }: ModerationMarkerProps) {
  const { t } = useTranslation('shared');
  const status = moderationStatus(listing);

  if (status === 'pending' || status === 'updatePending') {
    return (
      <div className={cn("rounded-md border border-border bg-muted/50 px-2 py-1 text-meta", className)}>
        <p className="flex items-center gap-1 font-medium">
          <Clock className="h-3 w-3 shrink-0" aria-hidden /> {MODERATION_LABELS[status]}
        </p>
        {!titleOnly && (
          <p className="text-muted-foreground">{status === 'pending' ? PENDING_REVIEW_HINT : UPDATE_PENDING_HINT}</p>
        )}
      </div>
    );
  }

  const resubmitted = status === 'resubmitted';
  if (!resubmitted && status !== 'rejected' && !(showStaffQuarantine && isQuarantined(listing))) return null;

  const deadline = quarantineDeadline(listing);
  const daysLeft = quarantineDaysLeft(listing);
  const Icon = resubmitted ? Clock : ShieldAlert;
  const shown: ModerationStatus = resubmitted ? 'resubmitted' : 'rejected';

  return (
    <div className={cn("rounded-md border border-warning/40 bg-warning/10 px-2 py-1 text-meta", className)}>
      <p className="flex items-center gap-1 font-medium text-warning">
        <Icon className="h-3 w-3 shrink-0" aria-hidden /> {MODERATION_LABELS[shown]}
      </p>
      {deadline && !titleOnly && (
        <p className="text-muted-foreground">
          {daysLeft !== null
            ? t(($) => $.shared.community.marks.deletedOnDaysLeft, { date: deadline, count: daysLeft })
            : t(($) => $.shared.community.marks.deletedOn, { date: deadline })}
        </p>
      )}
    </div>
  );
}
