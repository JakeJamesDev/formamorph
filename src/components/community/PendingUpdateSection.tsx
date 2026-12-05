import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { i18n } from "@/i18n/instance";
import { GitCompare, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PendingUpdateTable } from "@/components/community/PendingUpdateTable";
import { toastError } from "@/lib/linkToast";
import type { PendingUpdate } from "@/lib/listingModeration";
import type { ChangelogEntry } from "@/lib/listingChangelog";
import { useMountedRef } from "@/lib/useMountedRef";
import ReviewService from "@/services/ReviewService";

interface PendingUpdateSectionProps {
  listingId: string;
  name: string;
  update: PendingUpdate;
  liveThumbnail?: string;
  approvedChangelog?: ChangelogEntry[] | null;
  /** Called once the server dropped the update. */
  onDiscarded: () => void;
  /** The viewer wrote the listing: shows Discard Update and words the compare for the author. */
  viewerIsAuthor?: boolean;
  /** Opens the compare view on mount, for the dev route. */
  initialCompareOpen?: boolean;
}

/** A waiting update's compare view, and for its author a way to withdraw it. */
export function PendingUpdateSection({
  listingId, name, update, liveThumbnail, approvedChangelog, onDiscarded, viewerIsAuthor = true, initialCompareOpen = false,
}: PendingUpdateSectionProps) {
  const { t } = useTranslation('shared');
  const [comparing, setComparing] = useState(initialCompareOpen);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const mounted = useMountedRef();

  const discard = async () => {
    setBusy(true);
    try {
      const dropped = await ReviewService.discardUpdate(listingId);
      if (!mounted.current) return;
      if (dropped) toast.success(i18n.t(($) => $.shared.community.pendingUpdate.discarded));
      else toast.info(i18n.t(($) => $.shared.community.pendingUpdate.noLongerWaiting));
      onDiscarded();
    } catch (error) {
      if (mounted.current) toastError(error, i18n.t(($) => $.shared.community.pendingUpdate.discardFailed));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <section className="space-y-1" aria-labelledby="pending-update-heading">
      <h3 id="pending-update-heading" className="text-helper font-semibold text-muted-foreground">{t(($) => $.shared.community.pendingUpdate.heading)}</h3>
      <div className="flex flex-wrap gap-2">
        {viewerIsAuthor && (
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setConfirming(true)} disabled={busy}>
            <Trash2 className="h-3.5 w-3.5" /> {t(($) => $.shared.community.pendingUpdate.discardUpdate)}
          </Button>
        )}
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setComparing(true)}>
          <GitCompare className="h-3.5 w-3.5" /> {t(($) => $.shared.community.pendingUpdate.compare)}
        </Button>
      </div>

      <Dialog open={comparing} onOpenChange={setComparing}>
        <DialogContent className="sm:max-w-[720px] max-h-[85dvh] flex flex-col">
          <DialogHeader className="shrink-0">
            <DialogTitle className="truncate">{t(($) => $.shared.community.pendingUpdate.compareNamed, { name })}</DialogTitle>
            <DialogDescription>
              {viewerIsAuthor
                ? t(($) => $.shared.community.pendingUpdate.compareDescriptionAuthor)
                : t(($) => $.shared.community.pendingUpdate.compareDescription)}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="flex-1 min-h-0">
            <PendingUpdateTable update={update} liveThumbnail={liveThumbnail} approvedChangelog={approvedChangelog} />
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t(($) => $.shared.community.pendingUpdate.discardTitle)}
        description={t(($) => $.shared.community.pendingUpdate.discardDescription)}
        confirmLabel={t(($) => $.shared.community.pendingUpdate.discardUpdate)}
        destructive
        onConfirm={() => { setConfirming(false); void discard(); }}
        onCancel={() => setConfirming(false)}
      />
    </section>
  );
}
