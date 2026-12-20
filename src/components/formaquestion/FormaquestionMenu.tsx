import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Eraser, ExternalLink, MoreVertical, ScrollText, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { CorrectionMenuSection } from '@/components/corrections/CorrectionMenuSection';
import { Tip } from '@/components/ui/tooltip';
import { bubbleMenuButtonProps } from '@/lib/bubbleMenuOpen';
import { isChatStyle, type ChatStyle } from '@/lib/formaquestion/helpSettings';
import { isMascotPlacement, type MascotPlacement } from '@/lib/formaquestion/windowBox';
import { cn } from '@/lib/utils';
import { GENERAL_COPY } from './formaquestionSettingsTabs';

/**
 * The ⋮ menu of both chromes: Clear Conversation, which is off while the conversation is empty, the Chat Style
 * choices, the Mascot Position choices where a Mascot can stand, then Open Guide, Open Wiki, AI Context and Settings.
 * It opens beside the button, toward the side that has room, so sliding it to fit the screen never puts a row under
 * the press that opened it. The chosen action runs after the menu has closed, so a dialog it opens does not
 * fight the menu's focus return. `container` is where the menu renders; the window sits in a layer above the
 * dialogs, so its menu must render in that layer too.
 */
/** The menu's width, which decides the side it opens to. Matches the `w-52` on the content. */
const MENU_WIDTH = 208;
/** The menu's gap from the screen edge. */
const EDGE_GAP = 8;
/** Radix's gap between a context menu and its anchor point. */
const ANCHOR_GAP = 2;

/** What the ⋮ menu does, the same in both chromes. */
export interface MenuActions {
  onOpenGuide: () => void;
  onOpenWiki: () => void;
  onOpenAiContext: () => void;
  onOpenSettings: () => void;
  /** Turns on Clear Conversation. */
  onClear?: () => void;
  /** The Chat Style the radio items mark. A pick applies after the menu closes, since it can swap the chrome that holds the menu. */
  chatStyle: ChatStyle;
  onChatStyleChange: (chatStyle: ChatStyle) => void;
  /** The Mascot Position the radio items mark. The sheet draws no Mascot, so it leaves the choices out. */
  mascotPlacement?: MascotPlacement;
  onMascotPlacementChange?: (placement: MascotPlacement) => void;
  /** The choices the chrome offers; Bubble has no over or under. */
  mascotPlacements?: readonly { value: MascotPlacement; label: string }[];
}

export function FormaquestionMenu({ onOpenGuide, onOpenWiki, onOpenAiContext, onOpenSettings, onClear, chatStyle, onChatStyleChange, mascotPlacement, onMascotPlacementChange, mascotPlacements = GENERAL_COPY.mascotPosition.options, container, onOpenChange, large = false, round = false }: MenuActions & {
  container?: HTMLElement;
  /** Called as the menu opens and closes. */
  onOpenChange?: (open: boolean) => void;
  large?: boolean;
  /** A round button with no border, as the other buttons of the minimal chrome's pill. */
  round?: boolean;
}) {
  const { t } = useTranslation('help');
  const pending = useRef<(() => void) | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  // Opening leftward ends the collision boundary at the button, so Radix cannot open it rightward over the button.
  const [collisionPadding, setCollisionPadding] = useState<number | Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>>(EDGE_GAP);
  const pickSide = (el: HTMLElement): 'left' | 'right' => {
    const bounds = el.getBoundingClientRect();
    const rightward = bounds.right + ANCHOR_GAP + MENU_WIDTH <= window.innerWidth - EDGE_GAP;
    setCollisionPadding(rightward ? EDGE_GAP : { top: EDGE_GAP, bottom: EDGE_GAP, left: EDGE_GAP, right: window.innerWidth - bounds.left });
    // The corner is the anchor: the right edge for a rightward menu, the left edge for a leftward one.
    return rightward ? 'right' : 'left';
  };
  return (
    <ContextMenu onOpenChange={onOpenChange}>
      <Tip tip={t(($) => $.help.menu.moreActions)}>
        <ContextMenuTrigger asChild>
          <Button
            ref={button}
            variant="ghost"
            size="icon"
            aria-label={t(($) => $.help.menu.moreActions)}
            aria-haspopup="menu"
            className={cn(large ? 'h-12 w-12' : 'h-8 w-8', round && 'rounded-full border-transparent')}
            {...bubbleMenuButtonProps(pickSide)}
          >
            <MoreVertical className="h-4 w-4" aria-hidden />
          </Button>
        </ContextMenuTrigger>
      </Tip>
      <ContextMenuContent
        className="w-52"
        collisionPadding={collisionPadding}
        container={container}
        onCloseAutoFocus={(event) => {
          const next = pending.current;
          pending.current = null;
          if (!next) return;
          event.preventDefault();
          button.current?.focus();
          next();
        }}
      >
        <ContextMenuItem
          disabled={!onClear}
          onSelect={() => { pending.current = onClear ?? null; }}
          className={cn(onClear && 'text-destructive focus:text-destructive')}
        >
          <Eraser className="h-4 w-4 shrink-0" aria-hidden />
          {t(($) => $.help.menu.clearConversation)}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuLabel>{GENERAL_COPY.chatStyle.label}</ContextMenuLabel>
        <ContextMenuRadioGroup
          aria-label={GENERAL_COPY.chatStyle.label}
          value={chatStyle}
          onValueChange={(value) => {
            if (isChatStyle(value) && value !== chatStyle) pending.current = () => onChatStyleChange(value);
          }}
        >
          {/* The shared radio item takes its checked state explicitly. */}
          {GENERAL_COPY.chatStyle.options.map(({ value, label }) => (
            <ContextMenuRadioItem key={value} value={value} checked={chatStyle === value}>{label}</ContextMenuRadioItem>
          ))}
        </ContextMenuRadioGroup>
        {mascotPlacement && onMascotPlacementChange && (
          <>
            <ContextMenuSeparator />
            <ContextMenuLabel>{GENERAL_COPY.mascotPosition.label}</ContextMenuLabel>
            <ContextMenuRadioGroup
              aria-label={GENERAL_COPY.mascotPosition.label}
              value={mascotPlacement}
              onValueChange={(value) => {
                if (isMascotPlacement(value) && value !== mascotPlacement) pending.current = () => onMascotPlacementChange(value);
              }}
            >
              {mascotPlacements.map(({ value, label }) => (
                <ContextMenuRadioItem key={value} value={value} checked={mascotPlacement === value}>{label}</ContextMenuRadioItem>
              ))}
            </ContextMenuRadioGroup>
          </>
        )}
        <ContextMenuSeparator />
        <CorrectionMenuSection />
        <ContextMenuItem onSelect={() => { pending.current = onOpenGuide; }}>
          <BookOpen className="h-4 w-4 shrink-0" aria-hidden />
          {t(($) => $.help.window.openGuide)}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => { pending.current = onOpenWiki; }}>
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
          {t(($) => $.help.guide.openWiki)}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => { pending.current = onOpenAiContext; }}>
          <ScrollText className="h-4 w-4 shrink-0" aria-hidden />
          {t(($) => $.help.menu.aiContext)}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => { pending.current = onOpenSettings; }}>
          <Settings className="h-4 w-4 shrink-0" aria-hidden />
          {t(($) => $.help.menu.settings)}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
