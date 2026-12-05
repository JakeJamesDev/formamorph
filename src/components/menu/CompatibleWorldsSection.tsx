import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Hint, Meta } from '@/components/ui/typography';
import { OptionSwitcher } from '@/components/SettingsRows';
import type { CompatibleWorldRow, ReviewState } from '@/lib/compatibleWorlds';
import { LISTING_OPTIONS, type ListingVisibility } from '@/lib/publishLinks';
import type { CompatibleKind } from '@/lib/usePublishLinks';
import { WorldIcon } from '@/lib/elementIcons';

/** The sentences that name the kind being published, one set per kind. */
type KindLines = Record<'hides' | 'lists' | 'unlistedNoAddon' | 'checkWorlds' | 'noLinkedCopy' | 'eachWorld', string>;
function kindLines(t: TFunction<'game'>, kind: CompatibleKind): KindLines {
  switch (kind) {
    case 'entity': return {
      hides: t(($) => $.game.compatibleWorlds.entity.hides),
      lists: t(($) => $.game.compatibleWorlds.entity.lists),
      unlistedNoAddon: t(($) => $.game.compatibleWorlds.entity.unlistedNoAddon),
      checkWorlds: t(($) => $.game.compatibleWorlds.entity.checkWorlds),
      noLinkedCopy: t(($) => $.game.compatibleWorlds.entity.noLinkedCopy),
      eachWorld: t(($) => $.game.compatibleWorlds.entity.eachWorld),
    };
    case 'dictionary': return {
      hides: t(($) => $.game.compatibleWorlds.dictionary.hides),
      lists: t(($) => $.game.compatibleWorlds.dictionary.lists),
      unlistedNoAddon: t(($) => $.game.compatibleWorlds.dictionary.unlistedNoAddon),
      checkWorlds: t(($) => $.game.compatibleWorlds.dictionary.checkWorlds),
      noLinkedCopy: t(($) => $.game.compatibleWorlds.dictionary.noLinkedCopy),
      eachWorld: t(($) => $.game.compatibleWorlds.dictionary.eachWorld),
    };
    case 'prompt': return {
      hides: t(($) => $.game.compatibleWorlds.prompt.hides),
      lists: t(($) => $.game.compatibleWorlds.prompt.lists),
      unlistedNoAddon: t(($) => $.game.compatibleWorlds.prompt.unlistedNoAddon),
      checkWorlds: t(($) => $.game.compatibleWorlds.prompt.checkWorlds),
      noLinkedCopy: t(($) => $.game.compatibleWorlds.prompt.noLinkedCopy),
      eachWorld: t(($) => $.game.compatibleWorlds.prompt.eachWorld),
    };
  }
}

/** The world author's answer, in the words the add-on review uses. */
function reviewLabel(t: TFunction<'game'>, state: ReviewState): string {
  switch (state) {
    case 'unreviewed': return t(($) => $.game.compatibleWorlds.review.unreviewed);
    case 'approved': return t(($) => $.game.compatibleWorlds.review.approved);
    case 'declined': return t(($) => $.game.compatibleWorlds.review.declined);
  }
}

/**
 * The component's Listing choice and its Compatible Worlds review.
 *
 * The worlds come from the author's own linked copies, so there is no world to search for: a world is
 * offered only where they already use the component in it and that world has a listing. An unlisted
 * component offers nothing, because players reach it only inside a world that requires it.
 *
 * A prompt has no linked copy and no Listing choice: its rows are every world that has a listing.
 */
export function CompatibleWorldsSection({ visibility, onVisibilityChange, rows, onRowsChange, disabled, kind, declared = false }: {
  visibility: ListingVisibility;
  onVisibilityChange: (visibility: ListingVisibility) => void;
  rows: CompatibleWorldRow[];
  onRowsChange: (rows: CompatibleWorldRow[]) => void;
  disabled?: boolean;
  /** The kind being published, so each sentence names it. */
  kind: CompatibleKind;
  /** The rows are the author's declaration, not linked copies. Hides the Listing choice. */
  declared?: boolean;
}) {
  const { t } = useTranslation('game');
  const lines = kindLines(t, kind);
  const unlisted = visibility === 'unlisted';

  const toggle = (listingId: string, offered: boolean) => {
    onRowsChange(rows.map((row) => (row.listingId === listingId ? { ...row, offered } : row)));
  };

  return (
    <div className="mt-4 rounded-md border p-3 space-y-3">
      {!declared && (
      <div className="flex items-start gap-2">
        <WorldIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0 w-full space-y-2">
          <p className="text-label font-medium">{t(($) => $.game.compatibleWorlds.listing)}</p>
          <Hint>
            {unlisted
              ? lines.hides
              : lines.lists}
          </Hint>
          <OptionSwitcher
            value={visibility}
            onChange={onVisibilityChange}
            options={LISTING_OPTIONS}
            ariaLabel={t(($) => $.game.compatibleWorlds.listing)}
          />
        </div>
      </div>
      )}

      <div className={declared ? 'space-y-2' : 'space-y-2 border-t pt-3'}>
        <p className="text-label font-medium">{t(($) => $.game.compatibleWorlds.heading)}</p>
        {/* One line, not two: the empty state already says what the list would have held. */}
        <Hint>
          {unlisted
            ? lines.unlistedNoAddon
            : declared
              ? rows.length === 0
                ? t(($) => $.game.compatibleWorlds.noWorldListing)
                : lines.checkWorlds
              : rows.length === 0
                ? lines.noLinkedCopy
                : lines.eachWorld}
        </Hint>

        {/* The checkbox caption, said once for the list rather than on every row. Hidden with the list
            itself, and while an unlisted listing offers nothing. */}
        {!unlisted && rows.length > 0 && (
          <p className="text-meta font-medium text-foreground">{t(($) => $.game.compatibleWorlds.offerAsAddon)}</p>
        )}

        {rows.length > 0 && (
          <ul className="space-y-2">
            {rows.map((row) => {
              const boxId = `addon-${row.listingId}`;
              return (
                <li key={row.listingId} className="flex items-start gap-2">
                  <span className="flex h-[1lh] shrink-0 items-center">
                    <Checkbox
                      id={boxId}
                      checked={row.offered}
                      disabled={disabled || unlisted || !row.linked}
                      onCheckedChange={(checked) => toggle(row.listingId, checked === true)}
                      aria-label={t(($) => $.game.compatibleWorlds.offerFor, { name: row.name })}
                    />
                  </span>
                  <div className="min-w-0">
                    <Label htmlFor={boxId} className="block truncate">{row.name}</Label>
                    <Meta as="p">
                      {row.linked
                        ? (row.reviewState ? reviewLabel(t, row.reviewState) : t(($) => $.game.compatibleWorlds.notOffered))
                        : t(($) => $.game.compatibleWorlds.pendingRemoval)}
                    </Meta>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
