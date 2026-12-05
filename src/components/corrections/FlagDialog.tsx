import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useMountedRef } from '@/lib/useMountedRef';
import CorrectionService from '@/services/CorrectionService';
import type { CorrectionAccount } from '@/types';
import { messageOf } from '@/components/corrections/correctionAccess';

/** The longest note the server takes. */
const NOTE_MAX = 500;

interface FlagDialogProps {
  language: string;
  /** The person to flag; null closes the dialog. */
  person: CorrectionAccount | null;
  onClose: () => void;
  onFlagged: (person: CorrectionAccount) => void;
}

/** A reviewer flags a correction's author for staff, with an optional note. */
export function FlagDialog({ language, person, onClose, onFlagged }: FlagDialogProps) {
  const { t } = useTranslation('shared');
  const mounted = useMountedRef();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  // Kept through the closing fade, after the parent clears `person`.
  const [shown, setShown] = useState<CorrectionAccount | null>(person);
  if (person && person.id !== shown?.id) {
    setShown(person);
    setNote('');
    setError(null);
  }

  const flag = async () => {
    if (!person) return;
    setWorking(true);
    setError(null);
    try {
      await CorrectionService.flag(language, person.id, note);
      if (!mounted.current) return;
      onFlagged(person);
      onClose();
    } catch (failure) {
      if (mounted.current) setError(messageOf(failure));
    } finally {
      if (mounted.current) setWorking(false);
    }
  };

  return (
    // No close while a flag is sending, so its answer never lands on another person's dialog.
    <Dialog open={person !== null} onOpenChange={(open) => { if (!open && !working) onClose(); }}>
      <DialogContent data-flag-dialog className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t(($) => $.shared.corrections.flag.title, { name: shown?.username ?? '' })}</DialogTitle>
          <DialogDescription>{t(($) => $.shared.corrections.flag.description)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <Label htmlFor="flag-note">{t(($) => $.shared.corrections.flag.note)}</Label>
          <Textarea id="flag-note" rows={3} maxLength={NOTE_MAX} value={note} onChange={(event) => setNote(event.target.value)} />
        </div>
        <p role="alert" className="min-h-5 text-label text-destructive">{error ?? ''}</p>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={working} onClick={onClose}>{t(($) => $.shared.buttons.cancel)}</Button>
          <Button type="button" disabled={working} onClick={() => void flag()}>{t(($) => $.shared.corrections.flag.confirm)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
