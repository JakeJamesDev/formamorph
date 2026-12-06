import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { WorldIcon } from '@/lib/elementIcons';
import { cn } from '@/lib/utils';
import type { CatalogKind } from '@/lib/catalogKinds';
import {
  ASSOCIATION_NOTES, notRecommendedLabel,
  hasAssociations, type AssociationGroups, type AssociationRow,
} from '@/lib/listingAssociations';
import { Meta } from '@/components/ui/typography';

interface ListingCompatibleWorldsProps {
  groups: AssociationGroups;
  /** What this listing is, so the note names it in the reader's own word for it. */
  kind: CatalogKind;
  /** Opens the world a row names. Absent leaves every row a plain name. */
  onOpenWorld?: (worldId: string) => void;
}

/** The note under the heading, one whole sentence per kind. */
function installsOnlyNote(t: TFunction<'shared'>, kind: CatalogKind): string {
  switch (kind) {
    case 'world': return t(($) => $.shared.community.compatibleWorlds.installsOnly.world);
    case 'entity': return t(($) => $.shared.community.compatibleWorlds.installsOnly.entity);
    case 'dictionary': return t(($) => $.shared.community.compatibleWorlds.installsOnly.dictionary);
    case 'model': return t(($) => $.shared.community.compatibleWorlds.installsOnly.model);
    case 'prompt': return t(($) => $.shared.community.compatibleWorlds.installsOnly.prompt);
    case 'mascot': return t(($) => $.shared.community.compatibleWorlds.installsOnly.mascot);
  }
}

function WorldRow({ row, onOpenWorld }: { row: AssociationRow; onOpenWorld?: (worldId: string) => void }) {
  const { t } = useTranslation('shared');
  return (
    <li className="min-w-0">
      {onOpenWorld ? (
        <button
          type="button"
          className="block w-full truncate text-left text-label text-sky-600 hover:underline dark:text-sky-400"
          aria-label={t(($) => $.shared.community.compatibleWorlds.openNamed, { name: row.name })}
          onClick={() => onOpenWorld(row.id)}
        >
          {row.name}
        </button>
      ) : (
        <p className="truncate text-label">{row.name}</p>
      )}
    </li>
  );
}

function WorldGroup({ heading, note, rows, onOpenWorld, className }: {
  heading: string;
  note: string;
  rows: AssociationRow[];
  onOpenWorld?: (worldId: string) => void;
  className?: string;
}) {
  if (!rows.length) return null;
  return (
    <div className={cn('mt-3', className)}>
      <h4 className="text-helper font-semibold text-muted-foreground">{heading}</h4>
      <Meta as="p">{note}</Meta>
      <ul className="mt-1 space-y-1">
        {rows.map((row) => (
          <WorldRow key={row.id} row={row} {...(onOpenWorld ? { onOpenWorld } : {})} />
        ))}
      </ul>
    </div>
  );
}

/**
 * Where a published component fits, as a player reading its listing sees it.
 *
 * The three groups are separate so an endorsement is never read as a claim anybody can make. A declined
 * group is drawn only for the readers the server sends one to — the component's author and staff — and
 * carries the world author's answer in words rather than as a state name.
 */
export function ListingCompatibleWorlds({ groups, kind, onOpenWorld }: ListingCompatibleWorldsProps) {
  const { t } = useTranslation('shared');
  if (!hasAssociations(groups)) return null;

  return (
    <div className="col-span-2 rounded-md border p-3">
      <div className="flex items-start gap-2">
        <WorldIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0">
          <h3 className="text-label font-medium">{t(($) => $.shared.community.compatibleWorlds.title)}</h3>
          <Meta as="p">{installsOnlyNote(t, kind)}</Meta>
        </div>
      </div>

      <WorldGroup
        heading={t(($) => $.shared.community.compatibleWorlds.approved, { count: groups.approved.length })}
        note={ASSOCIATION_NOTES.approved}
        rows={groups.approved}
        {...(onOpenWorld ? { onOpenWorld } : {})}
      />
      <WorldGroup
        heading={t(($) => $.shared.community.compatibleWorlds.unreviewed, { count: groups.community.length })}
        note={ASSOCIATION_NOTES.community}
        rows={groups.community}
        {...(onOpenWorld ? { onOpenWorld } : {})}
      />
      <WorldGroup
        heading={notRecommendedLabel()}
        note={ASSOCIATION_NOTES.declined}
        rows={groups.declined}
        {...(onOpenWorld ? { onOpenWorld } : {})}
      />
    </div>
  );
}
