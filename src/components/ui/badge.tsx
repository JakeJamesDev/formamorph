import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-meta font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-inset",
  {
    variants: {
      variant: {
        // Filled variants re-color the inset focus ring to their own foreground (see button.tsx).
        default:
          "border-transparent bg-primary text-primary-foreground hover:bg-primary/80 focus:ring-primary-foreground",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive:
          "border-transparent bg-destructive-fill text-destructive-foreground hover:bg-destructive-fill/80 focus:ring-destructive-foreground",
        outline: "text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

// eslint-disable-next-line react-refresh/only-export-components -- the class recipe is shared with non-component callers
export { Badge, badgeVariants }
