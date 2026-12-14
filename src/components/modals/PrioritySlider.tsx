import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Slider } from '@/components/ui/slider';
import { highestRelevant, splitLimit, type EntryKind } from '@/lib/entrySplit';
import { cn } from '@/lib/utils';

/** The steps from end to end without a limit, 10% each. */
const SHARE_STEPS = 10;

/**
 * A bar that the thumb divides between Newest and Most Relevant, with what each side sends above it. A longer side
 * sends more, so a drag to the right adds newest entries. With a limit, the thumb moves one entry at a time.
 */
export function PrioritySlider({ kind, label, limit, share, onRelease, disabled }: {
  kind: EntryKind;
  /** The slider's accessible name. */
  label: string;
  /** Null while there is no limit. */
  limit: number | null;
  /** The stored share of the most relevant entries, 0 to 1. */
  share: number;
  /** The new share when a drag or key press ends. A drag on its way reports nothing. */
  onRelease: (share: number) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation('settings');
  // The share under the thumb during a drag. Storing it would start a download before the release.
  const [drag, setDrag] = useState<number | null>(null);
  const dragging = useRef(false);
  const endDrag = () => { dragging.current = false; setDrag(null); };

  const shown = drag ?? share;
  const split = limit === null ? null : splitLimit(kind, limit, shown);
  const highest = limit === null ? SHARE_STEPS : highestRelevant(kind, limit);
  const total = split ? split.newest + split.relevant : SHARE_STEPS;
  const newestAt = (at: number) => total - (limit === null ? at * SHARE_STEPS : splitLimit(kind, limit, at).relevant);
  // The newest entries that always go in stop the thumb before the left end.
  const shareAt = (newest: number) => (highest === 0 ? share : Math.min(highest, total - newest) / highest);
  const ends = endLabels();

  function endLabels(): { newest: string; relevant: string } {
    if (split) {
      return {
        newest: t(($) => $.settings.prioritySlider.newestCount, { entries: split.newest }),
        relevant: t(($) => $.settings.prioritySlider.relevantCount, { entries: split.relevant }),
      };
    }
    // A diary without a limit is sent whole, so there is no share to show.
    if (kind === 'diaryEntries') {
      return { newest: t(($) => $.settings.prioritySlider.newest), relevant: t(($) => $.settings.prioritySlider.relevant) };
    }
    const percent = Math.round(shown * 100);
    return {
      newest: t(($) => $.settings.prioritySlider.newestPercent, { percent: 100 - percent }),
      relevant: t(($) => $.settings.prioritySlider.relevantPercent, { percent }),
    };
  }

  return (
    <div className={cn('grid gap-1', disabled && 'cursor-not-allowed opacity-50')}>
      <div className="flex justify-between gap-3 text-label tabular-nums">
        <span className="text-dialogue">{ends.newest}</span>
        <span className="text-right">{ends.relevant}</span>
      </div>
      <Slider
        aria-label={label}
        aria-valuetext={t(($) => $.settings.prioritySlider.spoken, ends)}
        divided
        value={[newestAt(shown)]}
        min={0}
        max={total}
        step={1}
        disabled={disabled}
        onPointerDown={() => { dragging.current = true; }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onValueChange={([value]) => { if (dragging.current) setDrag(shareAt(value)); }}
        onValueCommit={([value]) => { const next = shareAt(value); if (newestAt(next) !== newestAt(share)) onRelease(next); }}
      />
    </div>
  );
}
