import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Meta } from "@/components/ui/typography";
import { toastError } from "@/lib/linkToast";
import { formatServerDateTime } from "@/lib/serverDate";
import UserService from "@/services/UserService";
import type { ActivePause } from "@/types";

interface PausedNetworksDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a pause ends, so the table can show the change. */
  onEnded: () => void;
}

/**
 * Every active address pause, with a way to end each one. Lists pauses whose account was erased too.
 */
export function PausedNetworksDialog({ open, onOpenChange, onEnded }: PausedNetworksDialogProps) {
  const [pauses, setPauses] = useState<ActivePause[] | null>(null);
  const [ending, setEnding] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setPauses(null);
    UserService.fetchActivePauses()
      .then((list) => { if (!cancelled) setPauses(list); })
      .catch((error) => {
        if (cancelled) return;
        setPauses([]);
        toastError(error, 'Failed to load the paused networks');
      });

    return () => { cancelled = true; };
  }, [open]);

  const end = async (pause: ActivePause) => {
    setEnding(pause.id);
    try {
      await UserService.endPauseById(pause.id);
      setPauses((list) => (list ? list.filter((row) => row.id !== pause.id) : list));
      toast.success('Ended the pause');
      onEnded();
    } catch (error) {
      toastError(error, 'Failed to end the pause');
    } finally {
      setEnding(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Paused Networks</DialogTitle>
          <DialogDescription>
            New accounts, feedback and reports from these networks are paused until each pause ends.
          </DialogDescription>
        </DialogHeader>

        {pauses === null ? (
          <Skeleton className="h-16 w-full" aria-label="Loading paused networks" />
        ) : pauses.length === 0 ? (
          <Meta>No networks are paused.</Meta>
        ) : (
          <ul className="space-y-2">
            {pauses.map((pause) => (
              <li key={pause.id} className="flex items-center justify-between gap-3 rounded-md border p-3">
                <div className="min-w-0">
                  <div className="text-label font-medium">{pause.sourceUsername ?? 'Deleted account'}</div>
                  <Meta>
                    {pause.count} {pause.count === 1 ? 'network' : 'networks'} until {formatServerDateTime(pause.expiresAt)}
                  </Meta>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={ending !== null}
                  aria-label={`End the pause from ${pause.sourceUsername ?? 'a deleted account'}`}
                  onClick={() => end(pause)}
                >
                  End Pause
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
