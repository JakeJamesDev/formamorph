import { useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link2 } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Meta } from '@/components/ui/typography';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { KIND_LABELS, kindOf } from '@/lib/catalogKinds';
import { listingNeed, type ListingNeed } from '@/lib/listingFormat';
import { needsVersionText } from '@/lib/needsVersion';
import { listingId, type AddonRow, type DependencyRow } from '@/lib/worldDependencies';
import type { WorldDownloadPlan } from '@/lib/useWorldDownloadPlan';

type LinkedTab = 'required' | 'approved' | 'community';

/** What each tab's list means. */
function tabNote(t: TFunction<'shared'>, tab: LinkedTab): string {
  switch (tab) {
    case 'required': return t(($) => $.shared.community.linkedContent.notes.required);
    case 'approved': return t(($) => $.shared.community.linkedContent.notes.approved);
    case 'community': return t(($) => $.shared.community.linkedContent.notes.community);
  }
}

const needText = (need: ListingNeed): string => needsVersionText(need.kind, need.format, need.minVersion);

/** Who published a listing, for the line under its name. */
const authorOf = (t: TFunction<'shared'>, listing: AddonRow): string =>
  listing.author?.username || t(($) => $.shared.community.linkedContent.anotherAuthor);

function RequiredRow({ row }: { row: DependencyRow }) {
  const { t } = useTranslation('shared');
  const listing = row.listing;
  const name = listing?.name || row.id;
  const need = listing && listingNeed(listing);
  return (
    <li className="min-w-0">
      <p className="truncate text-label font-medium">{name}</p>
      <Meta as="p">
        {row.status === 'ok' && listing
          ? t(($) => $.shared.community.linkedContent.kindDetail, {
            kind: KIND_LABELS[kindOf(listing)].one,
            detail: need ? needText(need) : t(($) => $.shared.community.linkedContent.included),
          })
          : t(($) => $.shared.community.linkedContent.sourceGone)}
      </Meta>
    </li>
  );
}

function AddonCheckbox({ addon, checked, onChange }: {
  addon: AddonRow;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const { t } = useTranslation('shared');
  const id = listingId(addon);
  const boxId = `addon-${id}`;
  const need = listingNeed(addon);
  return (
    <li className="flex items-start gap-2">
      {/* The `1lh` sleeve centers the box on the first line of the label beside it. */}
      <span className="flex h-[1lh] shrink-0 items-center">
        <Checkbox
          id={boxId}
          checked={checked}
          disabled={Boolean(need)}
          onCheckedChange={(next) => onChange(next === true)}
          aria-label={addon.name || t(($) => $.shared.community.linkedContent.untitled)}
        />
      </span>
      <div className="min-w-0">
        <Label htmlFor={boxId} className="block truncate">{addon.name || t(($) => $.shared.community.linkedContent.untitled)}</Label>
        <Meta as="p">
          {need
            ? t(($) => $.shared.community.linkedContent.kindAuthorNeed, {
              kind: KIND_LABELS[kindOf(addon)].one, author: authorOf(t, addon), need: needText(need),
            })
            : t(($) => $.shared.community.linkedContent.kindAuthor, {
              kind: KIND_LABELS[kindOf(addon)].one, author: authorOf(t, addon),
            })}
        </Meta>
      </div>
    </li>
  );
}

/**
 * The world's Linked Content review, as a player about to download it reads it.
 *
 * Required content is listed rather than offered: the world's author decided it. The two add-on tabs are
 * separate so an author's recommendation is never confused with a compatibility claim anyone can make.
 */
export function DownloadLinkedContent({ review }: { review: WorldDownloadPlan }) {
  const { t } = useTranslation('shared');
  const { dependencies, tabs, toggle, plan } = review;
  const selected = new Set(plan.addons.map((addon) => addon.id));
  // Always Required first. Choosing a tab from the data would move it under the player as the two reads
  // land at different moments.
  const [tab, setTab] = useState<LinkedTab>('required');

  if (!review.hasLinkedContent) return null;

  const isSelected = (addon: AddonRow) => selected.has(listingId(addon));
  const addonList = (rows: AddonRow[], note: string) => (
    <>
      <Meta as="p">{note}</Meta>
      {rows.length ? (
        <ul className="mt-2 space-y-2">
          {rows.map((addon) => (
            <AddonCheckbox
              key={listingId(addon)}
              addon={addon}
              checked={isSelected(addon)}
              onChange={(on) => toggle({ id: listingId(addon), name: addon.name || t(($) => $.shared.community.linkedContent.untitled) }, on)}
            />
          ))}
        </ul>
      ) : (
        <Meta as="p" className="mt-2">{t(($) => $.shared.community.linkedContent.noAddons)}</Meta>
      )}
    </>
  );

  return (
    <div className="col-span-2 rounded-md border p-3">
      <div className="flex items-start gap-2">
        <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0">
          <h3 className="text-label font-medium">{t(($) => $.shared.community.linkedContent.title)}</h3>
          <Meta as="p">{t(($) => $.shared.community.linkedContent.intro)}</Meta>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab(value as LinkedTab)} className="mt-3">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="required">
            {t(($) => $.shared.community.linkedContent.tabs.required, { count: dependencies.length })}
          </TabsTrigger>
          <TabsTrigger value="approved">
            {t(($) => $.shared.community.linkedContent.tabs.approved, { count: tabs.approved.length })}
          </TabsTrigger>
          <TabsTrigger value="community">
            {t(($) => $.shared.community.linkedContent.tabs.community, { count: tabs.community.length })}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="required">
          <Meta as="p">{tabNote(t, 'required')}</Meta>
          {dependencies.length ? (
            <ul className="mt-2 space-y-2">
              {dependencies.map((row) => <RequiredRow key={row.id} row={row} />)}
            </ul>
          ) : (
            <Meta as="p" className="mt-2">{t(($) => $.shared.community.linkedContent.requiresNothing)}</Meta>
          )}
        </TabsContent>

        <TabsContent value="approved">{addonList(tabs.approved, tabNote(t, 'approved'))}</TabsContent>
        <TabsContent value="community">{addonList(tabs.community, tabNote(t, 'community'))}</TabsContent>
      </Tabs>
    </div>
  );
}
