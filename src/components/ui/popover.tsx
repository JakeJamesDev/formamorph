import * as React from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"

import { useLayerDismiss } from "@/components/ui/layer-dismiss"
import { cn } from "@/lib/utils"
import { isMenuPress, pickOnRelease } from "@/lib/pressOpen"

const Popover = PopoverPrimitive.Root

/** `pressOpen` marks a pick list: a mouse press opens or closes it, and the release picks the row under it. */
const PopoverTrigger = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Trigger> & { pressOpen?: boolean }
>(({ pressOpen, onPointerDown, onClickCapture, ...props }, ref) => {
  // The press already toggled; the click its release fires must not toggle back.
  const swallowClick = React.useRef(false)
  if (!pressOpen) return <PopoverPrimitive.Trigger ref={ref} onPointerDown={onPointerDown} onClickCapture={onClickCapture} {...props} />
  return (
    <PopoverPrimitive.Trigger
      ref={ref}
      {...props}
      onPointerDown={(event) => {
        onPointerDown?.(event)
        swallowClick.current = false
        if (event.defaultPrevented || !isMenuPress(event)) return
        event.preventDefault()
        swallowClick.current = true
        event.currentTarget.click()
        pickOnRelease(event.currentTarget)
      }}
      // Capture, so an `asChild` child's own toggle never sees the swallowed click either.
      onClickCapture={(event) => {
        // A mouse click counts from 1; the press's own `click()` and a key's click are 0.
        if (swallowClick.current && event.detail > 0) {
          swallowClick.current = false
          event.preventDefault()
          event.stopPropagation()
          return
        }
        onClickCapture?.(event)
      }}
    />
  )
})
PopoverTrigger.displayName = PopoverPrimitive.Trigger.displayName

/** Positions the content against an element other than the trigger — for one popover shared by many
 *  candidate anchors (e.g. a list of chips). */
const PopoverAnchor = PopoverPrimitive.Anchor

/** The box, its open and close animation, and the side it slides in from. */
export const popoverBox = "z-50 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2"

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  // `portal={false}` renders inline instead of portaling to <body> — needed inside a modal Dialog,
  // whose react-remove-scroll lock swallows wheel scroll on anything portaled outside its subtree.
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content> & { portal?: boolean }
>(({ className, align = "center", sideOffset = 4, portal = true, ...props }, ref) => {
  const [contentRef, guard] = useLayerDismiss(ref)
  const content = (
    <PopoverPrimitive.Content
      ref={contentRef}
      align={align}
      sideOffset={sideOffset}
      className={cn(popoverBox, className)}
      {...props}
      onPointerDownOutside={guard(props.onPointerDownOutside)}
      onInteractOutside={guard(props.onInteractOutside)}
      onEscapeKeyDown={guard(props.onEscapeKeyDown)} />
  );
  return portal ? <PopoverPrimitive.Portal>{content}</PopoverPrimitive.Portal> : content;
})
PopoverContent.displayName = PopoverPrimitive.Content.displayName

const PopoverClose = PopoverPrimitive.Close

/** The arrow's shape. overflow-visible keeps the stroked tip from clipping against the viewBox edge. The pixel
 *  shift into the popover makes the fill hide the border segment behind the base, and the two strokes cross it. */
const PopoverArrowShape = React.forwardRef<SVGSVGElement, React.ComponentPropsWithoutRef<"svg">>(({ className, ...props }, ref) => (
  <svg ref={ref} {...props} viewBox="0 0 20 10" className={cn("overflow-visible -translate-y-px", className)}>
    <polygon points="0,0 20,0 10,10" className="fill-popover" />
    <path d="M0 0 L10 10 L20 0" className="fill-none stroke-border" strokeWidth={1} />
  </svg>
))
PopoverArrowShape.displayName = "PopoverArrowShape"

/** Radix's default arrow strokes all three sides, so its base draws a line across the popover's own
 *  border and the arrow reads as a separate shape stuck to the edge. This one strokes only the two
 *  slanted sides and sits a pixel into the popover, so its fill hides the border segment behind it and
 *  the outline runs continuously around the whole bubble. */
const PopoverArrow = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Arrow>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Arrow>
>(({ className, width = 20, height = 10, ...props }, ref) => (
  <PopoverPrimitive.Arrow ref={ref} asChild width={width} height={height} {...props}>
    <PopoverArrowShape className={className} />
  </PopoverPrimitive.Arrow>
))
PopoverArrow.displayName = PopoverPrimitive.Arrow.displayName

export { Popover, PopoverTrigger, PopoverAnchor, PopoverContent, PopoverClose, PopoverArrow, PopoverArrowShape }
