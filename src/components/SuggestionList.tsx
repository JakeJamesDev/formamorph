import { useCallback, useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useWheelScroll } from "@/lib/useWheelScroll";

/**
 * Shared autocomplete dropdown: string suggestions with one highlighted (`active`) row. Rows commit on
 * mousedown (before the input blurs); mousedown on the list's own padding/scrollbar is swallowed so it
 * doesn't blur-close the field. Position/width come from `className` (the caller anchors it).
 *
 * The wheel is handled rather than left to the browser: a caller may portal this out of a modal dialog,
 * whose scroll lock cancels every wheel event outside its content. See {@link useWheelScroll}.
 */
export function SuggestionList({ items, active, onPick, onHover, label, className }: {
  items: string[];
  active: number;
  onPick: (item: string) => void;
  onHover: (index: number) => void;
  /** What a row reads as, where the item itself isn't readable (a placeholder chip's stored token, an
   *  account's face and name). The item is still what a pick commits. */
  label?: (item: string) => ReactNode;
  className?: string;
}) {
  const wheel = useWheelScroll<HTMLDivElement>();
  const box = useRef<HTMLDivElement | null>(null);
  const scroller = useCallback((el: HTMLDivElement | null) => { box.current = el; wheel(el); }, [wheel]);
  const hovered = useRef(-1);
  // The highlighted row stays in view. A hovered row is left alone, so the list never moves under the pointer.
  useLayoutEffect(() => {
    if (hovered.current === active) return;
    hovered.current = -1;
    const list = box.current;
    const row = list?.children[active];
    if (!list || !row) return;
    const reveal = () => {
      const view = list.getBoundingClientRect();
      const at = row.getBoundingClientRect();
      if (at.top < view.top) list.scrollTop -= view.top - at.top;
      else if (at.bottom > view.bottom) list.scrollTop += at.bottom - view.bottom;
    };
    reveal();
    // A caller that floats the list sets its size after it mounts.
    const sized = new ResizeObserver(reveal);
    sized.observe(list);
    return () => sized.disconnect();
  }, [active]);
  return (
    <div
      ref={scroller}
      onMouseDown={(e) => { if (e.target === e.currentTarget) e.preventDefault(); }}
      className={cn("absolute z-50 mt-1 max-h-56 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md", className)}
    >
      {items.map((s, i) => (
        <button
          type="button"
          key={s}
          // Not a tab stop: rows are arrow/mouse targets, and the field's blur would close the list from
          // under a row Tab focused anyway.
          tabIndex={-1}
          onMouseDown={(e) => { e.preventDefault(); onPick(s); }}
          // A move, not an enter: a list that opens or changes under a resting pointer must keep its highlight.
          onMouseMove={() => { if (i === active) return; hovered.current = i; onHover(i); }}
          className={cn("flex w-full items-center rounded-sm px-2 py-1.5 text-label text-left", i === active && "bg-accent text-accent-foreground")}
        >
          {label ? label(s) : s}
        </button>
      ))}
    </div>
  );
}
// scroll-guard: allow popover-list: popover-hosted; dialog scroll lock can intercept wheel input
