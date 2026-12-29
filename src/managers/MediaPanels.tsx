import { useMemo, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { mediaParentSpec } from '@/lib/mediaParents';
import { Label } from '@/components/ui/label';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { Hint, Meta } from '@/components/ui/typography';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import AudioPlayer from '@/components/game/AudioPlayer';
import ModelViewer from '@/views/ModelViewer';
import VRMViewer from '@/views/VRMViewer';
import { resolveModelType } from '@/lib/UtilityComponents';
import { RemoteImg } from '@/lib/useRemoteImage';
import { useHeldModelBlob } from '@/lib/useHeldModelBlob';
import { cn } from '@/lib/utils';
import { trackWork } from '@/lib/pendingWork';
import {
  MEDIA_KIND_LABELS, formatMediaBytes, kindBreakdown, largestItems, namedBySlot, totalBytes,
  type MediaItem, type MediaParent,
} from '@/lib/mediaIndex';
import type { MediaAsset, Placeholder } from '@/types';
import { MediaName, MediaSize, MediaThumb } from './MediaGallery';
import { MediaActionRow } from './MediaActionRow';
import { actsInItemPanel, useMediaItemActions } from './useMediaItemActions';
import { AvatarNameField, useAvatarDelete, useAvatarStore } from './AvatarStore';
import { MediaSoundSlot } from './MediaSoundSlot';
import { musicSubject } from '@/lib/mediaSounds';
import { bodySubject, coverSubject } from '@/lib/mediaImages';
import { LinkedImageUpload } from './MediaPicker';
import { labelPlaceholders } from '@/lib/placementLetters';

/** How many items a summary lists as the largest. */
const LARGEST_COUNT = 5;

/** The jump to the place that holds an item: its entity, location or dictionary, the Overview for world media, or the Locations canvas for the Map Background. */
export function GoToButton({ parent, placeholders, onGoTo }: {
  parent: MediaParent;
  placeholders: readonly Placeholder[];
  onGoTo: (parent: MediaParent) => void;
}) {
  const { t } = useTranslation('editor');
  return (
    <Button variant="ghost" size="sm" onClick={() => onGoTo(parent)}>
      {mediaParentSpec(parent.kind).goToLabel ?? (
        <Trans t={t} i18nKey={($) => $.editor.mediaPanels.goTo} components={{ name: <PlaceholderText text={parent.name} placeholders={placeholders} /> }} />
      )}
    </Button>
  );
}

/** An item's size, an image's budget, and the over-budget badge, after whatever leads the line. */
export function MediaFacts({ item, className, children }: { item: MediaItem; className?: string; children?: ReactNode }) {
  const { t } = useTranslation('editor');
  return (
    <div className={cn('flex flex-wrap items-center gap-2 text-meta text-muted-foreground', className)}>
      {children}
      {item.layerCount !== undefined && (
        <>
          <span>{MEDIA_KIND_LABELS.layered.one}</span>
          <span aria-hidden>·</span>
          <span>{t(($) => $.editor.mediaPanels.layerCount, { count: item.layerCount })}</span>
          <span aria-hidden>·</span>
        </>
      )}
      <MediaSize item={item} />
      {item.budget && !item.linked && <span>{t(($) => $.editor.mediaPanels.budget, { maxDim: item.budget.maxDim, size: formatMediaBytes(item.budget.maxBytes) })}</span>}
      {item.overBudget && <Badge variant="outline" className="border-warning text-warning">{t(($) => $.editor.mediaPanels.overBudget)}</Badge>}
    </div>
  );
}

/** An Avatar in the viewer. The bytes are held only while the panel shows it. */
function AvatarPreview({ value }: { value: string }) {
  const load = useMemo(() => async () => ({ blob: await (await fetch(value)).blob() }), [value]);
  const { t } = useTranslation('editor');
  const { url, failed } = useHeldModelBlob(load);
  if (failed) return <Hint className="m-auto">{t(($) => $.editor.mediaPanels.avatarLoadFailed)}</Hint>;
  return url ? <VRMViewer key={url} modelUrl={url} /> : <Hint className="m-auto">{t(($) => $.editor.mediaPanels.loadingAvatar)}</Hint>;
}

/** A large preview by kind. */
export function Preview({ item }: { item: MediaItem }) {
  switch (item.kind) {
    case 'image':
    case 'mask':
      return <RemoteImg src={item.value} alt="" className="mx-auto max-h-[50vh] max-w-full rounded object-contain" />;
    case 'sound':
      return <AudioPlayer src={item.value} className="w-full" />;
    case 'model': {
      const model = { data: item.value, name: item.fileName };
      return <div className="h-72 w-full"><ModelViewer model={model} modelType={resolveModelType(model)} className="h-full w-full" /></div>;
    }
    case 'avatar':
      return <div className="flex h-72 w-full"><AvatarPreview value={item.value} /></div>;
    case 'layered':
      return <MediaThumb item={item} className="h-32 w-32 rounded" />;
  }
}

/** An Avatar's panel: an editable name, the viewer, Replace, Download and Delete, and the entities that use it. */
function AvatarPanel({ item, placeholders, onGoTo }: {
  item: MediaItem;
  placeholders: readonly Placeholder[];
  onGoTo: (parent: MediaParent) => void;
}) {
  const { t } = useTranslation(['editor', 'shared']);
  const id = item.key.slice('avatar:'.length);
  const { rename, replace } = useAvatarStore();
  const { ask, confirm } = useAvatarDelete();
  return (
    <div className="space-y-4" data-media-panel={item.id}>
      <div>
        <ListDetailFirstRow align="center">
          <AvatarNameField id={id} name={item.slot} onRename={(name) => void rename(id, name)} />
        </ListDetailFirstRow>
        <MediaFacts item={item} className="mt-1">
          <span>{MEDIA_KIND_LABELS[item.kind].one}</span>
          <span aria-hidden>·</span>
        </MediaFacts>
      </div>
      <div className="flex justify-center rounded-md bg-muted/40 p-2"><Preview item={item} /></div>
      <MediaActionRow
        item={item}
        placeholders={placeholders}
        onReplace={(media) => void trackWork(replace(id, media))}
        onRemove={() => ask(id)}
        removeLabel={t(($) => $.shared.buttons.delete)}
      />
      <div className="space-y-1.5">
        <Label>{t(($) => $.editor.mediaPanels.usedBy)}</Label>
        {item.users?.length
          ? (
            <div className="flex flex-wrap gap-1.5">
              {item.users.map((user) => (
                <Button key={user.id} variant="secondary" size="sm" onClick={() => onGoTo(user)}>
                  <PlaceholderText text={user.name} placeholders={placeholders} />
                </Button>
              ))}
            </div>
          )
          : <Hint>{t(($) => $.editor.mediaPanels.noEntityUsesAvatar)}</Hint>}
      </div>
      {confirm}
    </div>
  );
}

/** One item: a large preview by kind, its size and budget, its actions, and Go to the place that holds it. */
export function MediaItemPanel({ item, placeholders, onGoTo }: {
  item: MediaItem;
  placeholders: readonly Placeholder[];
  onGoTo: (parent: MediaParent) => void;
}) {
  const { t } = useTranslation('editor');
  const titled = !namedBySlot(item);
  const { replace, remove, writeSound, writeImageLink } = useMediaItemActions();
  if (item.kind === 'avatar') return <AvatarPanel key={item.id} item={item} placeholders={placeholders} onGoTo={onGoTo} />;
  // The cover and a Body's Custom Image are on the list, so they hold their picker slot (Q45).
  const isCover = item.parent.kind === 'world' && item.key === 'thumbnail';
  const imageSlot = (isCover || (item.parent.kind === 'body' && item.key === 'backdrop')) && (
    <LinkedImageUpload
      id={`media-${item.id}`}
      value={item.mediaId ? { mediaId: item.mediaId } : item.value || null}
      subject={isCover ? coverSubject() : labelPlaceholders(item.parent.name || bodySubject(), placeholders)}
      cap={mediaParentSpec(item.parent.kind).cap}
      onChange={(link, data) => void trackWork(writeImageLink(item, link, data))}
    />
  );
  // A sound panel holds the field's own slot, as its editor does (Q43).
  const soundSlot = item.kind === 'sound' && (
    <MediaSoundSlot
      id={`media-${item.id}`}
      value={item.mediaId ? { mediaId: item.mediaId } : item.value}
      subject={item.parent.kind === 'world' ? musicSubject() : labelPlaceholders(item.parent.name, placeholders)}
      onChange={(next) => void writeSound(item, next ?? null)}
    />
  );
  return (
    <div className="space-y-4" data-media-panel={item.id}>
      <div>
        <ListDetailFirstRow align="center">
          <h2 className="flex min-w-0 items-center gap-1 text-title font-semibold">
            {titled && (
              <>
                <span className="truncate text-muted-foreground"><PlaceholderText text={item.parent.name} placeholders={placeholders} /></span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </>
            )}
            <span className="truncate">{item.slot}</span>
          </h2>
        </ListDetailFirstRow>
        {item.blank
          ? <Hint className="mt-1">{t(($) => $.editor.mediaPanels.noImageYet)}</Hint>
          : (
            <MediaFacts item={item} className="mt-1">
              <span>{MEDIA_KIND_LABELS[item.kind].one}</span>
              <span aria-hidden>·</span>
            </MediaFacts>
          )}
      </div>
      {soundSlot || imageSlot || (!item.blank && <div className="flex justify-center rounded-md bg-muted/40 p-2"><Preview item={item} /></div>)}
      <div className="flex flex-wrap gap-2">
        <MediaActionRow
          className="contents"
          item={item}
          placeholders={placeholders}
          {...(actsInItemPanel(item) && !soundSlot && !imageSlot ? { onReplace: (media: MediaAsset) => void replace(item, media), ...(item.blank ? {} : { onRemove: () => void remove(item) }) } : {})}
        />
        <GoToButton parent={item.parent} placeholders={placeholders} onGoTo={onGoTo} />
      </div>
    </div>
  );
}

/** A section's or the world's summary: counts and sizes by kind, then the largest items. */
export function MediaSummaryPanel({ title, items, placeholders, onSelect, controls }: {
  title: string;
  items: MediaItem[];
  placeholders: readonly Placeholder[];
  onSelect: (id: string) => void;
  /** What the section adds below its totals: the Avatars section's Upload and Copy controls. */
  controls?: ReactNode;
}) {
  const { t } = useTranslation('editor');
  return (
    <div className="space-y-4">
      <ListDetailFirstRow align="center">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="text-title font-semibold">{title}</h2>
          <Meta className="tabular-nums">{t(($) => $.editor.mediaPanels.itemsSize, { count: items.length, size: formatMediaBytes(totalBytes(items)) })}</Meta>
        </div>
      </ListDetailFirstRow>
      {controls}
      <div className="grid grid-cols-[auto_auto_1fr] gap-x-4 gap-y-1 text-label">
        {kindBreakdown(items).map((row) => (
          <div key={row.kind} className="contents">
            <span>{row.count === 1 ? MEDIA_KIND_LABELS[row.kind].one : MEDIA_KIND_LABELS[row.kind].many}</span>
            <span className="tabular-nums text-muted-foreground">{row.count}</span>
            <span className="text-right tabular-nums">{formatMediaBytes(row.bytes)}</span>
          </div>
        ))}
      </div>
      {items.length > 0 && (
        <div className="space-y-1.5">
          <Label>{t(($) => $.editor.mediaPanels.largest)}</Label>
          <ol className="space-y-1">
            {largestItems(items, LARGEST_COUNT).map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => onSelect(item.id)} className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-muted/50">
                  <MediaThumb item={item} className="h-7 w-7 shrink-0 rounded-sm" />
                  <span className="min-w-0 truncate">
                    <MediaName item={item} placeholders={placeholders} />
                    {!namedBySlot(item) && <span className="text-muted-foreground"> › {item.slot}</span>}
                  </span>
                  <span className="ml-auto shrink-0 text-meta text-muted-foreground"><MediaSize item={item} /></span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
