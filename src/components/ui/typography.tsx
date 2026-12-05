import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/** The untemplated half of the app's text: hints, empty states, inline errors, counts, section
 *  headers. One table so every secondary-text role is readable side by side. */
const textVariants = cva("", {
  variants: {
    role: {
      hint: "text-helper text-muted-foreground",
      error: "text-helper text-destructive",
      section: "text-label font-medium",
      meta: "text-meta text-muted-foreground",
    },
  },
  defaultVariants: { role: "hint" },
})

/** `as` swaps the tag without restating the styling — a hint sitting inline beside a checkbox wants a
 *  `span`, the same hint under a field's label wants the default `p`. */
type TextProps = React.HTMLAttributes<HTMLElement> & { as?: React.ElementType }

function makeText(
  defaultTag: React.ElementType,
  role: NonNullable<VariantProps<typeof textVariants>["role"]>,
): React.FC<TextProps> {
  return function Text({ as, className, ...props }: TextProps) {
    const Tag = as ?? defaultTag
    return <Tag className={cn(textVariants({ role }), className)} {...props} />
  }
}

/** Secondary explanatory text under a field's label or a heading, above the control it explains. */
const Hint = makeText("p", "hint")
Hint.displayName = "Hint"
/** A validation message tied to the field above it. */
const FieldError = makeText("p", "error")
FieldError.displayName = "FieldError"
/** The header of a group of controls inside a panel or modal. */
const SectionTitle = makeText("h3", "section")
SectionTitle.displayName = "SectionTitle"
/** Incidental data — counts, timestamps, keyboard hints. */
const Meta = makeText("span", "meta")
Meta.displayName = "Meta"

// eslint-disable-next-line react-refresh/only-export-components -- textVariants is shared with non-component callers
export { Hint, FieldError, SectionTitle, Meta, textVariants }
