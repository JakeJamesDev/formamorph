import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Hint, Meta } from '@/components/ui/typography';
import { OptionSwitcher } from '@/components/SettingsRows';
import { LISTING_OPTIONS, type LinkedContentRow } from '@/lib/publishLinks';
import { Link2 } from 'lucide-react';

/** The row's kind and what it says about its source. */
function stateLine(t: TFunction<'game'>, row: LinkedContentRow): string {
  if (row.kind === 'entity') {
    switch (row.state) {
      case 'published': return t(($) => $.game.linkedContent.entity.published);
      case 'unpublished': return t(($) => $.game.linkedContent.entity.unpublished);
      case 'unavailable': return t(($) => $.game.linkedContent.entity.unavailable);
    }
  }
  switch (row.state) {
    case 'published': return t(($) => $.game.linkedContent.dictionary.published);
    case 'unpublished': return t(($) => $.game.linkedContent.dictionary.unpublished);
    case 'unavailable': return t(($) => $.game.linkedContent.dictionary.unavailable);
  }
}

/**
 * The world's Linked Content review: one row per source its content follows, with the author's choice of
 * what this publish declares as required.
 *
 * A source with no listing yet gets its own Public/Unlisted choice, because publishing the world is what
 * creates that listing. A source already published only ever gets declared, whoever owns it.
 */
export function LinkedContentSection({ rows, onChange, disabled }: {
  rows: LinkedContentRow[];
  onChange: (rows: LinkedContentRow[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation('game');
  if (rows.length === 0) return null;

  const update = (libraryId: string, patch: Partial<LinkedContentRow>) => {
    onChange(rows.map((row) => (row.libraryId === libraryId ? { ...row, ...patch } : row)));
  };

  return (
    <div className="mt-4 rounded-md border p-3 space-y-3">
      <div className="flex items-start gap-2">
        <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0">
          <p className="text-label font-medium">{t(($) => $.game.linkedContent.heading)}</p>
          <Hint>
            {t(($) => $.game.linkedContent.hint)}
          </Hint>
        </div>
      </div>

      {/* The checkbox caption, said once for the list rather than on every row: each box carries the
          row's name, so repeating the caption per row would bury it. */}
      <p className="text-meta font-medium">{t(($) => $.game.linkedContent.includeAsRequired)}</p>

      <ul className="space-y-3">
        {rows.map((row) => {
          const boxId = `linked-${row.libraryId}`;
          return (
            <li key={row.libraryId} className="space-y-2">
              <div className="flex items-start gap-2">
                {/* The `1lh` sleeve centers the box on the first line of the label beside it. */}
                <span className="flex h-[1lh] shrink-0 items-center">
                  <Checkbox
                    id={boxId}
                    checked={row.required}
                    disabled={disabled || row.state === 'unavailable'}
                    onCheckedChange={(checked) => update(row.libraryId, { required: checked === true })}
                    aria-label={t(($) => $.game.linkedContent.includeNamed, { name: row.name })}
                  />
                </span>
                <div className="min-w-0">
                  <Label htmlFor={boxId} className="block truncate">{row.name}</Label>
                  <Meta as="p">
                    {stateLine(t, row)}
                  </Meta>
                </div>
              </div>

              {/* Only where this publish creates the listing. An existing listing keeps the visibility it
                  already has, and this publish never touches it. */}
              {row.required && row.state === 'unpublished' && (
                <div className="pl-6 space-y-1">
                  <Hint>
                    {row.visibility === 'unlisted'
                      ? t(($) => $.game.linkedContent.unlisted)
                      : t(($) => $.game.linkedContent.public)}
                  </Hint>
                  <OptionSwitcher
                    value={row.visibility}
                    onChange={(visibility) => update(row.libraryId, { visibility })}
                    options={LISTING_OPTIONS}
                    ariaLabel={t(($) => $.game.linkedContent.listingFor, { name: row.name })}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
