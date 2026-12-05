import { type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./ui/alert-dialog"
import { buttonVariants } from "./ui/button"
import { useClosingSnapshot } from "@/lib/useClosingSnapshot"
import type { SurfaceIdName } from "@/components/ui/surface"

/**
 * Yes/no confirmation prompt wrapping the Radix `AlertDialog`. Works controlled (`open`/`onOpenChange`)
 * or trigger-driven (pass `children` as the trigger); both `onConfirm`/`onCancel` are optional.
 */
export function ConfirmDialog({
  title,
  description,
  icon,
  onConfirm,
  onCancel,
  children,
  open,
  onOpenChange,
  onCloseAutoFocus,
  confirmLabel,
  destructive = false,
  surface,
}: {
  title?: ReactNode
  /** The consequence of confirming. */
  description: ReactNode
  /** Icon beside the title, matching the menu item that opened this. */
  icon?: ReactNode
  onConfirm?: () => void
  onCancel?: () => void
  children?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Runs as the dialog closes. A controlled dialog has no trigger, so this is where it returns focus. */
  onCloseAutoFocus?: (event: Event) => void
  confirmLabel?: string
  /** Draws the confirm button in the destructive style, for a delete. */
  destructive?: boolean
  /** The surface id this prompt reports while it is open. */
  surface?: SurfaceIdName
}) {
  const { t } = useTranslation("shared")
  const handleConfirm = () => {
    onConfirm?.()
  }

  const handleCancel = () => {
    onCancel?.()
  }

  // Hold the title/description shown while open so a controlled dialog keeps them through its fade-out, even
  // as the parent clears the state that drove them (e.g. `pendingDelete?.name` going undefined on close).
  const shown = useClosingSnapshot(open, { title: title === undefined ? t(($) => $.shared.confirmDialog.title) : title, description, icon })

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {children && <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>}
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus} surface={surface}>
        <AlertDialogHeader>
          <AlertDialogTitle className={shown.icon ? "flex items-center gap-2" : undefined}>
            {shown.icon}{shown.title}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {shown.description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={handleCancel}>{t(($) => $.shared.buttons.cancel)}</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            className={destructive ? buttonVariants({ variant: "destructive" }) : undefined}
          >
            {confirmLabel ?? t(($) => $.shared.buttons.confirm)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
