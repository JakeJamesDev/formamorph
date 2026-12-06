import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { WorldChange } from '@/lib/worldChangeSignal';


/**
 * Asks what to do after another tab saved or deleted the open world. It takes no `onOpenChange`, so only an
 * answer closes it. `onLeave` is Reload after a save and Close after a delete; both discard this tab's edits.
 */
export function ChangedElsewhereDialog({ change, onLeave, onKeepMine }: {
  change: WorldChange | null;
  onLeave: () => void;
  onKeepMine: () => void;
}) {
  const { t } = useTranslation(['editor', 'shared']);
  // The last kind stays on screen while the alert closes.
  const [shown, setShown] = useState<WorldChange>(change ?? 'saved');
  if (change && change !== shown) setShown(change);
  const kind = change ?? shown;
  const copy = kind === 'saved'
    ? {
      title: t(($) => $.editor.changedElsewhereDialog.saved.title),
      body: t(($) => $.editor.changedElsewhereDialog.saved.body),
      leave: t(($) => $.editor.changedElsewhereDialog.saved.leave),
    }
    : {
      title: t(($) => $.editor.changedElsewhereDialog.deleted.title),
      body: t(($) => $.editor.changedElsewhereDialog.deleted.body),
      leave: t(($) => $.shared.buttons.close),
    };
  return (
    <AlertDialog open={change !== null}>
      <AlertDialogContent surface={kind === 'deleted' ? 'deletedElsewhere' : 'savedElsewhere'}>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction
            className={cn(buttonVariants({ variant: 'destructive' }))}
            onClick={(event) => { event.preventDefault(); onLeave(); }}
          >
            {copy.leave}
          </AlertDialogAction>
          <AlertDialogAction onClick={(event) => { event.preventDefault(); onKeepMine(); }}>{t(($) => $.editor.changedElsewhereDialog.keepMine)}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
