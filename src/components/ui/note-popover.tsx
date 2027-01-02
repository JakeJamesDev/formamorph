import * as React from "react"
import { createPortal } from "react-dom"
import * as PopperPrimitive from "@radix-ui/react-popper"
import { FocusScope, useFocusScopeBranch } from "@radix-ui/react-focus-scope"

import { PopoverArrowShape, popoverBox } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

/**
 * A popover that only its own buttons close. Radix's popover takes Escape from the dialog or screen under it
 * even when it stays open, so this one is built from the same parts without the dismiss layer.
 */
const NotePopover = PopperPrimitive.Root

const NotePopoverAnchor = PopperPrimitive.Anchor

const keepFocus = (event: Event) => event.preventDefault()

function NotePopoverContent({ className, style, ...props }: React.ComponentPropsWithoutRef<typeof PopperPrimitive.Content>) {
  const [node, setNode] = React.useState<HTMLDivElement | null>(null)
  // Inside a modal dialog, the dialog's focus trap lets the note's buttons take focus.
  useFocusScopeBranch(node)
  return createPortal(
    <FocusScope asChild loop onMountAutoFocus={keepFocus} onUnmountAutoFocus={keepFocus}>
      <PopperPrimitive.Content
        ref={setNode}
        role="dialog"
        data-state="open"
        className={cn(popoverBox, className)}
        // An open modal dialog sets `pointer-events: none` on <body>.
        style={{ pointerEvents: "auto", ...style }}
        {...props}
      />
    </FocusScope>,
    document.body,
  )
}

const NotePopoverArrow = () => (
  <PopperPrimitive.Arrow asChild width={20} height={10}><PopoverArrowShape /></PopperPrimitive.Arrow>
)

export { NotePopover, NotePopoverAnchor, NotePopoverContent, NotePopoverArrow }
