import { useState } from "react";
import { ShieldOff } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Hint } from "@/components/ui/typography";
import { useResetOnOpen } from "@/lib/useResetOnOpen";
import { DEFAULT_QUARANTINE_DAYS, QUARANTINE_DAY_OPTIONS } from "@/lib/quarantine";

interface PauseAddressesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Whose addresses these are. */
  username: string;
  /** Confirms with the chosen length in days. */
  onConfirm: (days: number) => void;
  /** Disables both buttons while the request runs. */
  busy?: boolean;
}

/**
 * Asks how long to pause new accounts, feedback and reports from one account's recent networks.
 */
export function PauseAddressesDialog({
  open, onOpenChange, username, onConfirm, busy = false,
}: PauseAddressesDialogProps) {
  const [choice, setChoice] = useState<string>(String(DEFAULT_QUARANTINE_DAYS));

  useResetOnOpen(open, () => setChoice(String(DEFAULT_QUARANTINE_DAYS)));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldOff className="h-4 w-4" /> Pause {username}’s Addresses?
          </DialogTitle>
          <DialogDescription>
            Nobody on the networks {username} used in the last 7 days can create an account, send
            feedback or report until the pause ends. Other people on those networks are paused too.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          <label htmlFor="pause-length" className="text-label font-medium">Length</label>
          <Hint>Ends on its own, or sooner when you end it</Hint>
          <Select value={choice} onValueChange={setChoice}>
            <SelectTrigger id="pause-length"><SelectValue /></SelectTrigger>
            <SelectContent>
              {QUARANTINE_DAY_OPTIONS.map((option) => (
                <SelectItem key={option} value={String(option)}>
                  {option} days{option === DEFAULT_QUARANTINE_DAYS ? ' (default)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button variant="destructive" onClick={() => onConfirm(Number(choice))} disabled={busy}>
            {busy ? 'Pausing…' : 'Pause'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
