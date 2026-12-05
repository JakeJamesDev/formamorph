import { Languages, MessageSquarePlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, dialogTitleRow } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MyFeedbackSection } from "@/components/menu/MyFeedbackSection";
import { type FeedbackTab as MyFeedbackTabKey } from "@/components/menu/feedbackTabs";
import type { FeedbackCapabilities, FeedbackNotify } from "@/lib/feedbackCapabilities";

interface FeedbackHubDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Branch to open on; the dev-router uses this to land on either directly. */
  initialTab?: MyFeedbackTabKey;
  /** Changes with each outside request, so a repeat request selects its tab again. */
  requestKey?: string;
  /** Fired when a thread is read or replied to, so the count on the button outside stays in step. */
  onChanged?: () => void;
  /** Reports each result to the reader. */
  notify: FeedbackNotify;
  /** What this surface may show and do; the app's full set when omitted. */
  capabilities?: FeedbackCapabilities;
  /** Set for a guest: Vote, Reply and New call it instead of the service. */
  onGuestWrite?: () => void;
  /** Opens the text corrections screen. */
  onOpenCorrections?: () => void;
}

/**
 * Everything a reader does with feedback, behind the main menu's Feedback button: browse both branches,
 * read a thread, reply to it, and file a new one.
 *
 * It opens on the lists rather than on the form, so a reader sees what is already filed before filing
 * it again. Filing is one click from here. Triage stays in the Admin Panel: reading a thread and
 * deciding what happens to it are different jobs, even for the person who can do both.
 */
export function FeedbackHubDialog({
  open, onOpenChange, initialTab, requestKey, onChanged, notify, capabilities, onGuestWrite, onOpenCorrections,
}: FeedbackHubDialogProps) {
  const { t } = useTranslation('game');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* No description: the tab labels say what each list is. `aria-describedby={undefined}` is Radix's
          opt-out, otherwise it warns about the missing one. */}
      <DialogContent surface="feedbackHub" aria-describedby={undefined} className="sm:max-w-[900px] h-[90dvh] flex flex-col overflow-hidden">
        <DialogHeader className="flex-shrink-0">
          <div className={cn(dialogTitleRow, 'justify-between gap-4')}>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquarePlus className="h-4 w-4" /> {t(($) => $.game.feedbackHub.title)}
            </DialogTitle>
            {onOpenCorrections && (
              <Button type="button" size="sm" variant="outline" className="gap-2" onClick={onOpenCorrections}>
                <Languages aria-hidden className="h-4 w-4" /> {t(($) => $.game.feedbackHub.correctText)}
              </Button>
            )}
          </div>
        </DialogHeader>

        {/* `min-w-0`: DialogContent is a grid, and a grid item's `min-width: auto` lets a wide thread
            widen the dialog past its max width instead of being contained. */}
        <ScrollArea className="flex-1 min-h-0 min-w-0 px-1">
          <MyFeedbackSection active={open} initialTab={initialTab} requestKey={requestKey} onChanged={onChanged}
            notify={notify}
            capabilities={capabilities}
            onGuestWrite={onGuestWrite}
          />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
