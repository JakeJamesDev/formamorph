import { useTranslation } from "react-i18next";
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Hint } from "@/components/ui/typography";
import { useResetOnOpen } from "@/lib/useResetOnOpen";
import { formatServerDate } from "@/lib/serverDate";
import AuthService from "@/services/AuthService";

/** Where the reader is in the flow. A suspended account never leaves the first one. */
type Step = 'what' | 'content' | 'password' | 'done';

interface DeleteAccountDialogProps {
  open: boolean;
  /** Close without asking for anything. The flow resets on its next opening. */
  onClose: () => void;
  /** A suspended account is sent to Feedback instead, and this sends nothing on its behalf. */
  suspended: boolean;
  /** Opens the Feedback hub, when a surface below has lent an opener. */
  onOpenFeedback?: () => void;
}

/**
 * Deleting your own account: what happens, what becomes of your published work, and your password.
 *
 * Three steps rather than one screen, because the middle one is a decision the account cannot be
 * assumed into — whether the listings and comments go too has no default anywhere, here or on the
 * server. The password is asked last and is the account's own: a stolen session must not be able to
 * end the account it stole.
 *
 * Nothing is hidden by the request. The account keeps everything for seven days, and signing in during
 * them cancels the deletion.
 */
export function DeleteAccountDialog({ open, onClose, suspended, onOpenFeedback }: DeleteAccountDialogProps) {
  const { t } = useTranslation('shared');
  const [step, setStep] = useState<Step>('what');
  // Null until answered, which is what holds the flow at the choice.
  const [deleteContent, setDeleteContent] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scheduledFor, setScheduledFor] = useState('');

  // Reset on opening rather than on closing, so a half-typed password is not blanked in front of the
  // reader during the fade-out.
  useResetOnOpen(open, () => {
    setStep('what');
    setDeleteContent(null);
    setPassword('');
    setError('');
    setScheduledFor('');
  });

  const submit = async () => {
    if (deleteContent === null) return;

    setError('');
    setBusy(true);
    try {
      setScheduledFor(await AuthService.requestAccountDeletion(password, deleteContent));
      setStep('done');
      // Ended here rather than at the last button: the request stands whether or not the reader
      // dismisses this, and a live session left behind is one stray request from cancelling it.
      AuthService.logout();
    } catch (requestError) {
      // Verbatim: a wrong password and a suspension are the two answers, and both are actionable.
      setError((requestError as Error).message || t(($) => $.shared.deleteAccount.requestFailed));
    } finally {
      setBusy(false);
    }
  };

  const openFeedback = () => {
    onOpenFeedback?.();
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      {/* No corner cross: every step ends on a button that says what it does, and the last one has
          already sent the request. */}
      <DialogContent surface="deleteAccount" className="sm:max-w-[480px]" hideClose>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-destructive" /> {t(($) => $.shared.deleteAccount.title)}
          </DialogTitle>
          <DialogDescription>
            {suspended
              ? t(($) => $.shared.deleteAccount.suspendedDescription)
              : t(($) => $.shared.deleteAccount.description)}
          </DialogDescription>
        </DialogHeader>

        {suspended && (
          <>
            <div className="space-y-2 py-2 text-label">
              <p>{t(($) => $.shared.deleteAccount.suspended)}</p>
              {/* Named differently where there is no button to press. The site mounts this dialog with
                  no Feedback hub to open, and pointing at a control that is not on screen reads as a
                  missing button rather than as a different place to go. */}
              <p className="text-muted-foreground">
                {onOpenFeedback
                  ? t(($) => $.shared.deleteAccount.askInFeedback)
                  : t(($) => $.shared.deleteAccount.askInGame)}
              </p>
            </div>

            <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
              <Button variant="outline" onClick={onClose}>{t(($) => $.shared.buttons.close)}</Button>
              {onOpenFeedback && <Button onClick={openFeedback}>{t(($) => $.shared.deleteAccount.openFeedback)}</Button>}
            </DialogFooter>
          </>
        )}

        {!suspended && step === 'what' && (
          <>
            <div className="space-y-2 py-2 text-label">
              <p>{t(($) => $.shared.deleteAccount.erasedInSevenDays)}</p>
              <p>{t(($) => $.shared.deleteAccount.signInCancels)}</p>
              <p className="text-muted-foreground">
                {t(($) => $.shared.deleteAccount.untilThen)}
              </p>
            </div>

            <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
              <Button variant="outline" onClick={onClose}>{t(($) => $.shared.buttons.cancel)}</Button>
              <Button onClick={() => setStep('content')}>{t(($) => $.shared.deleteAccount.continue)}</Button>
            </DialogFooter>
          </>
        )}

        {!suspended && step === 'content' && (
          <>
            <div className="space-y-3 py-2">
              <p className="text-label font-medium">{t(($) => $.shared.deleteAccount.alsoDeleteWork)}</p>

              <RadioGroup
                value={deleteContent === null ? undefined : String(deleteContent)}
                onValueChange={(value) => setDeleteContent(value === 'true')}
              >
                <div className="flex items-start space-x-2 p-2 rounded-md hover:bg-accent">
                  <RadioGroupItem value="true" id="delete-content-yes" />
                  <div className="grid gap-1">
                    <Label htmlFor="delete-content-yes">{t(($) => $.shared.deleteAccount.deleteWork)}</Label>
                    <Hint>{t(($) => $.shared.deleteAccount.deleteWorkHint)}</Hint>
                  </div>
                </div>

                <div className="flex items-start space-x-2 p-2 rounded-md hover:bg-accent">
                  <RadioGroupItem value="false" id="delete-content-no" />
                  <div className="grid gap-1">
                    <Label htmlFor="delete-content-no">{t(($) => $.shared.deleteAccount.keepWork)}</Label>
                    <Hint>{t(($) => $.shared.deleteAccount.keepWorkHint)}</Hint>
                  </div>
                </div>
              </RadioGroup>
            </div>

            <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setStep('what')}>{t(($) => $.shared.buttons.back)}</Button>
              <Button onClick={() => setStep('password')} disabled={deleteContent === null}>
                {t(($) => $.shared.deleteAccount.continue)}
              </Button>
            </DialogFooter>
          </>
        )}

        {!suspended && step === 'password' && (
          <>
            <div className="space-y-4 py-2">
              {error && (
                <div className="text-label text-destructive p-2 bg-destructive/10 rounded-md">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="delete-password" className="text-label font-medium">{t(($) => $.shared.deleteAccount.password)}</Label>
                <Hint>
                  {deleteContent
                    ? t(($) => $.shared.deleteAccount.workDeleted)
                    : t(($) => $.shared.deleteAccount.workKept)}
                </Hint>
                <Input
                  id="delete-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t(($) => $.shared.deleteAccount.passwordPlaceholder)}
                />
              </div>
            </div>

            <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setStep('content')} disabled={busy}>{t(($) => $.shared.buttons.back)}</Button>
              <Button variant="destructive" onClick={() => { void submit(); }} disabled={busy || !password}>
                {t(($) => $.shared.deleteAccount.deleteMyAccount)}
              </Button>
            </DialogFooter>
          </>
        )}

        {!suspended && step === 'done' && (
          <>
            <div className="space-y-2 py-2 text-label">
              <p>{t(($) => $.shared.deleteAccount.erasedOn, { date: formatServerDate(scheduledFor) })}</p>
              <p className="text-muted-foreground">
                {t(($) => $.shared.deleteAccount.signInBeforeCancels)}
              </p>
            </div>

            <DialogFooter>
              <Button onClick={onClose}>{t(($) => $.shared.deleteAccount.done)}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
