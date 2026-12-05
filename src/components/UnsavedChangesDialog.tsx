import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Three-choice prompt shown when leaving the world editor with pending changes: save & exit, exit
 *  without saving (destructive), or cancel/keep editing. */
export function UnsavedChangesDialog({
  open,
  onOpenChange,
  onSave,
  onExit,
  autoSaved = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: () => void;
  onExit: () => void;
  /** An autosave wrote the world during this visit, so Exit drops only the changes since the last save. */
  autoSaved?: boolean;
}) {
  const { t } = useTranslation(['game', 'shared']);
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(($) => $.game.unsavedChanges.title)}</AlertDialogTitle>
          <AlertDialogDescription>
            {autoSaved
              ? t(($) => $.game.unsavedChanges.descriptionAutoSaved)
              : t(($) => $.game.unsavedChanges.description)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t(($) => $.shared.buttons.cancel)}</AlertDialogCancel>
          <AlertDialogAction
            className={cn(buttonVariants({ variant: "destructive" }))}
            onClick={onExit}
          >
            {t(($) => $.game.unsavedChanges.exitWithoutSaving)}
          </AlertDialogAction>
          <AlertDialogAction onClick={onSave}>{t(($) => $.game.unsavedChanges.saveAndExit)}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
