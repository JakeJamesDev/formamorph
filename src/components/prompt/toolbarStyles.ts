/** The look of a button in a field's chrome row — borderless and tight, so a row of them reads as one
 *  toolbar rather than a line of separate controls. Shared so buttons contributed from outside the field
 *  (an AI generate button, say) can't drift from the ones inside it. */
export const TOOLBAR_BTN = 'rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-50';

/** The arrow half of a toolbar split button, on top of `TOOLBAR_BTN`. */
export const TOOLBAR_ARROW = 'rounded-l-none px-1 py-2 data-[state=open]:bg-accent data-[state=open]:text-foreground';

/** One row of a toolbar split button's menu. */
export const TOOLBAR_MENU_ROW = 'flex items-center gap-2 rounded px-2 py-1.5 text-helper text-muted-foreground hover:bg-accent hover:text-foreground';
