import { useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { TOOLBAR_ARROW, TOOLBAR_BTN, TOOLBAR_MENU_ROW } from './toolbarStyles';

/** One row of the arrow's menu. */
export interface ToolbarMenuItem {
  label: string;
  /** Sized `h-4 w-4` by the caller. */
  icon: ReactNode;
  onSelect: () => void;
}

interface ToolbarFaceProps {
  label: string;
  icon: ReactNode;
  tip: string;
  onClick: () => void;
  disabled?: boolean;
  /** Turns the face off and keeps it reachable, so its tip can say this. Wins over `tip`. */
  blockedReason?: string;
  className?: string;
}

/** A toolbar button that runs one action. Alone it is a plain button; `ToolbarSplitButton` puts an arrow beside it. */
export function ToolbarFace({ label, icon, tip, onClick, disabled, blockedReason, className }: ToolbarFaceProps) {
  return (
    <Tip tip={blockedReason ?? tip} labelsChild={false}>
      <button
        type="button"
        aria-label={label}
        className={cn(TOOLBAR_BTN, 'aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent aria-disabled:hover:text-muted-foreground', className)}
        disabled={disabled}
        aria-disabled={blockedReason ? true : undefined}
        aria-description={blockedReason}
        onClick={() => { if (!blockedReason) onClick(); }}
      >
        {icon}
      </button>
    </Tip>
  );
}

const MOVES: Partial<Record<string, (at: number, count: number) => number>> = {
  ArrowDown: (at, count) => (at + 1) % count,
  ArrowUp: (at, count) => (at - 1 + count) % count,
  Home: () => 0,
  End: (_at, count) => count - 1,
};

/** Arrow keys, Home and End move focus through the menu's rows. */
function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const move = MOVES[event.key];
  if (!move) return;
  event.preventDefault();
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('button')];
  rows[move(rows.findIndex((row) => row === document.activeElement), rows.length)]?.focus();
}

/**
 * A toolbar button joined to an arrow, in the look of the Markdown toolbar's split buttons. The face runs its
 * action. The arrow opens `menu` and works while the face is off.
 */
export function ToolbarSplitButton({ menu, menuLabel, arrowRef, ...face }: ToolbarFaceProps & {
  menu: ToolbarMenuItem[];
  /** The arrow's name and tooltip. */
  menuLabel: string;
  /** The arrow, which a dialog the menu opened gives focus back to. */
  arrowRef?: Ref<HTMLButtonElement>;
}) {
  const [open, setOpen] = useState(false);
  // A row that opens a dialog hands focus to it, so the closing menu must not take focus back.
  const picked = useRef(false);
  return (
    <span className="flex items-center">
      <ToolbarFace {...face} className="rounded-r-none pr-1" />
      <span className="h-4 w-hairline bg-border" aria-hidden />
      <Popover open={open} onOpenChange={setOpen}>
        <Tip tip={menuLabel}>
          <PopoverTrigger asChild pressOpen>
            <button
              ref={arrowRef} type="button" aria-haspopup="menu"
              className={cn(TOOLBAR_BTN, TOOLBAR_ARROW)}
            >
              <ChevronDown className="h-3 w-3" aria-hidden />
            </button>
          </PopoverTrigger>
        </Tip>
        <PopoverContent
          align="start" role="menu" aria-label={menuLabel} className="flex w-auto flex-col p-1"
          onOpenAutoFocus={() => { picked.current = false; }}
          onCloseAutoFocus={(event) => { if (picked.current) event.preventDefault(); }}
          onKeyDown={moveFocus}
        >
          {menu.map((item) => (
            <button
              key={item.label} type="button" role="menuitem"
              className={cn(TOOLBAR_MENU_ROW, 'text-left outline-none focus-visible:bg-accent focus-visible:text-foreground')}
              onClick={() => { picked.current = true; setOpen(false); item.onSelect(); }}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </span>
  );
}
