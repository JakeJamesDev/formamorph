import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import { FolderPlus, FolderSearch, RefreshCw, Trash2 } from 'lucide-react';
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
import type { LibraryTileSize } from '@/lib/libraryOrganization';
import type { LibraryTiles } from '@/lib/useLibraryTiles';
import { ScrollArea } from '@/components/ui/scroll-area';
import { LibraryGroupPicker } from './LibraryGroupPicker';
import { ActionIcon } from '@/lib/actionIcons';
import { BlockedActionTip } from '@/components/BlockedActionTip';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';

const SIZE_LABELS: { size: LibraryTileSize; readonly label: string }[] = [
  { size: 'small', get label() { return i18n.t(($) => $.game.library.tileSmall); } },
  { size: 'medium', get label() { return i18n.t(($) => $.game.library.tileMedium); } },
  { size: 'large', get label() { return i18n.t(($) => $.game.library.tileLarge); } },
];

const ActionSpace = () => <span aria-hidden className="h-4 w-4 shrink-0" />;

/** The confirm behind an entity tile's Delete, shared with the design-system reference. */
export const DELETE_ENTITY_CONFIRM = {
  get title() { return i18n.t(($) => $.game.library.deleteEntityTitle); },
  get description() { return i18n.t(($) => $.game.library.deleteEntityDescription); },
};

export type LibraryTileMenuModel = Pick<
  LibraryTiles,
  'groups' | 'group' | 'groupOfItem' | 'size' | 'setSize' | 'addTo' | 'groupWithNew' | 'removeFrom' | 'disband'
>;

/** The production actions attached to one main-menu library tile. */
export function LibraryTileContextMenu({
  children,
  id,
  name,
  tiles,
  layout,
  renderedIds,
  baseCols,
  arrange = true,
  onOpenGroup,
  onCheckUpdates,
  onPublish,
  onDuplicate,
  blockOf,
  onDelete,
  canDelete,
  itemActions,
}: {
  children: ReactElement;
  id: string;
  name: string;
  tiles: LibraryTileMenuModel;
  layout: 'grid' | 'detailed';
  renderedIds: string[];
  baseCols: number;
  /** Offers the size and folder actions. A filtered view turns them off, so it never rewrites the layout. */
  arrange?: boolean;
  onOpenGroup: (groupId: string) => void;
  /** Checks this item for source updates, on the tabs whose tiles worlds can follow */
  onCheckUpdates?: (id: string) => void;
  onPublish?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  /** Why Publish or Duplicate is blocked for this item, null when allowed. A blocked one shows disabled. */
  blockOf?: (id: string, action: 'publish' | 'duplicate') => string | null;
  onDelete?: (id: string) => void;
  /** False while the item can't be deleted yet, which shows Delete disabled. */
  canDelete?: (id: string) => boolean;
  /** The tab's own menu items for this item, above Delete. */
  itemActions?: (id: string) => ReactNode;
}) {
  const { t } = useTranslation(['game', 'shared']);
  const group = tiles.group(id);
  const inFolder = tiles.groupOfItem(id);
  const [panel, setPanel] = useState<'picker' | 'create' | null>(null);
  const pendingPanel = useRef<typeof panel>(null);
  const trigger = useRef<HTMLSpanElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const fallback = useRef<HTMLElement | null>(null);
  const restoreFocus = () => {
    const target = opener.current?.isConnected ? opener.current : fallback.current;
    target?.focus({ preventScroll: true });
  };

  return (
    <>
    <ContextMenu onOpenChange={(open) => {
      if (!open) return;
      const node = trigger.current;
      opener.current = node?.querySelector<HTMLElement>('button, [tabindex="0"]') ?? node;
      fallback.current = node?.closest<HTMLElement>('[data-library-focus-root]') ?? null;
    }}>
      <ContextMenuTrigger ref={trigger} asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent
        className="w-64 max-w-[calc(100vw-1rem)] p-0"
        collisionPadding={8}
        sticky="always"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const next = pendingPanel.current;
          pendingPanel.current = null;
          if (next) setPanel(next);
          else restoreFocus();
        }}
      >
        <ScrollArea className="max-h-[min(calc(100dvh-1rem-2px),calc(var(--radix-context-menu-content-available-height)-2px))] p-1">
        {/* Size only affects the packed grid; detailed cards are uniform. */}
        {arrange && layout === 'grid' && (
          <>
            <ContextMenuLabel>{t(($) => $.game.library.tileSize)}</ContextMenuLabel>
            <ContextMenuRadioGroup
              value={tiles.size(id)}
              onValueChange={(value) => tiles.setSize(id, value as LibraryTileSize, renderedIds, baseCols)}
            >
              {/* The shared radio item takes its checked state explicitly. */}
              {SIZE_LABELS.map(({ size, label }) => (
                <ContextMenuRadioItem key={size} value={size} checked={tiles.size(id) === size}>
                  {label}
                </ContextMenuRadioItem>
              ))}
            </ContextMenuRadioGroup>
            <ContextMenuSeparator />
          </>
        )}

        {group ? (
          <>
            <CorrectionMenuSection />
            <ContextMenuItem onSelect={() => onOpenGroup(group.id)}>
              <ActionSpace /> {t(($) => $.game.library.openGroup)}
            </ContextMenuItem>
            {arrange && (
              <ContextMenuItem onSelect={() => tiles.disband(group.id)}>
                <ActionSpace /> {t(($) => $.game.library.deleteGroup)}
              </ContextMenuItem>
            )}
          </>
        ) : arrange && (
          <>
            <ContextMenuLabel>{t(($) => $.game.library.addToGroup)}</ContextMenuLabel>
            {tiles.groups
              .filter((candidate) => candidate.id !== inFolder?.id)
              .slice(0, 3)
              .map((candidate) => (
                <ContextMenuItem key={candidate.id} className="pl-8" onSelect={() => tiles.addTo(id, candidate.id)}>
                  <span className="min-w-0 truncate">{candidate.name}</span>
                </ContextMenuItem>
              ))}
            <ContextMenuItem onSelect={() => { pendingPanel.current = 'create'; }}>
              <FolderPlus className="h-4 w-4 shrink-0" /> {t(($) => $.game.library.createNewGroupMenu)}
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => { pendingPanel.current = 'picker'; }}>
              <FolderSearch className="h-4 w-4 shrink-0" /> {t(($) => $.game.library.addToGroupMenu)}
            </ContextMenuItem>
            {inFolder && (
              <>
              <ContextMenuSeparator />
              <ContextMenuItem onSelect={() => tiles.removeFrom(id)}>
                <ActionSpace /> {t(($) => $.game.library.removeFromGroup)}
              </ContextMenuItem>
              </>
            )}
          </>
        )}

        {/* The item's own actions, below everything about arranging it. Publish is offered on the tabs
            whose tiles can be published; Delete stays here because the card has no delete control. */}
        {!group && (onCheckUpdates || onPublish || onDuplicate || onDelete || itemActions) && (
          <>
            {arrange && <ContextMenuSeparator />}
            <CorrectionMenuSection />
            {onCheckUpdates && (
              <ContextMenuItem onSelect={() => onCheckUpdates(id)}>
                <RefreshCw className="h-4 w-4 shrink-0" /> {t(($) => $.game.library.checkForUpdates)}
              </ContextMenuItem>
            )}
            {onPublish && (
              <BlockedActionTip reason={blockOf?.(id, 'publish') ?? null}>
                <ContextMenuItem disabled={!!blockOf?.(id, 'publish')} onSelect={() => onPublish(id)}>
                  <ActionIcon.publish className="h-4 w-4 shrink-0" /> {t(($) => $.game.library.publish)}
                </ContextMenuItem>
              </BlockedActionTip>
            )}
            {onDuplicate && (
              <BlockedActionTip reason={blockOf?.(id, 'duplicate') ?? null}>
                <ContextMenuItem disabled={!!blockOf?.(id, 'duplicate')} onSelect={() => onDuplicate(id)}>
                  <ActionIcon.copy className="h-4 w-4 shrink-0" /> {t(($) => $.shared.buttons.duplicate)}
                </ContextMenuItem>
              </BlockedActionTip>
            )}
            {itemActions?.(id)}
            {onDelete && (
              <ContextMenuItem
                className="text-destructive focus:text-destructive"
                disabled={canDelete ? !canDelete(id) : false}
                onSelect={() => onDelete(id)}
              >
                <Trash2 className="h-4 w-4 shrink-0" /> {t(($) => $.shared.buttons.delete)}
              </ContextMenuItem>
            )}
          </>
        )}
        </ScrollArea>
      </ContextMenuContent>
    </ContextMenu>
    {panel && <LibraryGroupPicker
      name={name}
      groups={tiles.groups}
      currentGroupId={inFolder?.id}
      initialPanel={panel}
      onSelect={(groupId) => tiles.addTo(id, groupId)}
      onCreate={(groupName) => tiles.groupWithNew(id, groupName)}
      onClose={() => setPanel(null)}
      restoreFocus={restoreFocus}
    />}
    </>
  );
}
