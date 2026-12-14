import * as React from "react"
import * as SliderPrimitive from "@radix-ui/react-slider"

import { cn } from "@/lib/utils"
import { useGestureStart } from "@/components/ui/gesture-group"

const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> & {
    /** One amount divided between two sides: a color on each side of the thumb, and no empty track. */
    divided?: boolean
  }
>(({ className, divided = false, "aria-label": ariaLabel, "aria-valuetext": ariaValueText, onPointerDown, ...props }, ref) => {
  const startGesture = useGestureStart()
  return (
    <SliderPrimitive.Root
      ref={ref}
      // h-5 makes the root as tall as its thumb: Radix positions the thumb absolutely, so without it the
      // flow height is the 8px track and the thumb overhangs onto whatever sits below.
      className={cn("relative flex h-5 w-full touch-none select-none items-center", className)}
      // A drag is one undo Step from the value before the press.
      onPointerDown={(event) => { startGesture(event); onPointerDown?.(event) }}
      {...props}>
      <SliderPrimitive.Track
        className={cn("relative h-2 w-full grow overflow-hidden rounded-full", divided ? "bg-foreground" : "bg-secondary")}>
        <SliderPrimitive.Range className={cn("absolute h-full", divided ? "bg-dialogue" : "bg-primary")} />
      </SliderPrimitive.Track>
      {/* The label goes on the thumb: that is the element carrying role="slider", not the root. */}
      <SliderPrimitive.Thumb
        aria-label={ariaLabel}
        aria-valuetext={ariaValueText}
        className="block h-5 w-5 rounded-full border-2 border-primary bg-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-50" />
    </SliderPrimitive.Root>
  )
})
Slider.displayName = SliderPrimitive.Root.displayName

export { Slider }
