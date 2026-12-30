import { useCallback, useMemo } from 'react';
import { i18n } from '@/i18n/instance';
import { useAuthoredWorldStore, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { useWorldHistoryMovesOptional } from '@/contexts/worldRecorder';
import { namedBySlot, type MediaItem } from '@/lib/mediaIndex';
import { mediaParentSpec, writeBackdrop, writeMediaSlot, writeSoundSlot, type MediaEditor, type MediaWrite, type SoundSlotWrite } from '@/lib/mediaParents';
import { withImageRule } from '@/lib/entityImages';
import { labelPlaceholders } from '@/lib/placementLetters';
import { readImageAspect } from '@/lib/imageAspect';
import { useMountedRef } from '@/lib/useMountedRef';
import { galleryLinkData } from '@/lib/mediaList';
import { storedCover } from '@/lib/mediaImages';
import { withBackdropImage, withOutline } from '@/lib/bodyLayout';
import type { GalleryLink, MediaAsset, Requirement } from '@/types';

/** What a media History Step does to its slot. */
export type MediaStepVerb = 'add' | 'replace' | 'remove';

/** "Remove Ambient Sound: Lamp Room", or "Replace Background Music" for world media. */
export function mediaStepLabel(verb: MediaStepVerb, item: MediaItem): string {
  const slot = item.slot;
  const parent = item.parent.name;
  const own = namedBySlot(item);
  switch (verb) {
    case 'add': return own
      ? i18n.t(($) => $.editor.useMediaItemActions.addSlot, { slot })
      : i18n.t(($) => $.editor.useMediaItemActions.addParentSlot, { slot, parent });
    case 'replace': return own
      ? i18n.t(($) => $.editor.useMediaItemActions.replaceSlot, { slot })
      : i18n.t(($) => $.editor.useMediaItemActions.replaceParentSlot, { slot, parent });
    case 'remove': return own
      ? i18n.t(($) => $.editor.useMediaItemActions.removeSlot, { slot })
      : i18n.t(($) => $.editor.useMediaItemActions.removeParentSlot, { slot, parent });
  }
}

/** Whether a panel offers Replace and Remove. Avatars act from their own panel. */
export const actsInItemPanel = (item: MediaItem): boolean => item.kind !== 'avatar' && item.kind !== 'layered';

/** Runs a write as one labeled History Step that keeps the Media tab as its Origin. */
export function useMediaStep() {
  const history = useWorldHistoryMovesOptional();
  return useCallback(async (label: string, run: () => void) => {
    if (!history) { run(); return; }
    // A group, not a batch: a batch drops the Origin that brings an undo back to this tab.
    history.beginGroup(label);
    try {
      run();
    } finally {
      await history.endGroup();
    }
  }, [history]);
}

/**
 * Replace and Remove for every slot but an Avatar's. Each writes the field the slot's own panel writes,
 * cleared the way that panel clears it, as one History Step that keeps the Media tab as its Origin.
 */
export function useMediaItemActions() {
  const world = useAuthoredWorldStore();
  const placeholders = useDerivedWorld('allPlaceholders');
  const { editEntity, updateLocation, updateDictionary, updateItem, updateWorldOverview, addMedia, setBodies } = useWorldActions();

  // Each read runs at the write, so an edit redraws no panel that only offers these actions.
  const editor = useMemo<MediaEditor>(() => ({
    overview: (patch) => updateWorldOverview(patch(world.get('worldOverview'))),
    entity: editEntity,
    location: (id, edit) => {
      const location = world.get('locations').find((l) => l.id === id);
      if (location) updateLocation(edit(location));
    },
    dictionary: (id, edit) => {
      const book = world.get('dictionaries').find((d) => d.id === id);
      if (book) updateDictionary(edit(book));
    },
    body: (id, edit) => setBodies(world.get('bodies').map((b) => (b.id === id ? edit(b) : b))),
    item: (id, edit) => {
      const item = world.get('items').find((i) => i.id === id);
      if (item) updateItem(edit(item));
    },
    read: {
      entity: (id) => world.get('entities').find((e) => e.id === id),
      location: (id) => world.get('locations').find((l) => l.id === id),
      body: (id) => world.get('bodies').find((b) => b.id === id),
      item: (id) => world.get('items').find((i) => i.id === id),
      overview: () => world.get('worldOverview'),
      mediaList: () => world.get('worldOverview').mediaList,
      subject: (name) => labelPlaceholders(name, placeholders),
    },
    addMedia,
  }), [world, editEntity, updateLocation, updateDictionary, updateItem, updateWorldOverview, setBodies, addMedia, placeholders]);

  const step = useMediaStep();
  const mounted = useMountedRef();

  const run = useCallback((verb: MediaStepVerb, item: MediaItem, next: MediaWrite, write?: () => void) => {
    const label = mediaParentSpec(item.parent.kind).stepLabel?.(item, world.get('worldOverview'), next) ?? mediaStepLabel(verb, item);
    return step(label, write ?? (() => writeMediaSlot(editor, item, next)));
  }, [editor, step, world]);

  const replace = useCallback(async (item: MediaItem, media: MediaAsset) => {
    const verb: MediaStepVerb = item.blank ? 'add' : 'replace';
    if (item.parent.kind !== 'body') return run(verb, item, media);
    // A Custom Image sets the Backdrop's aspect (Q15), in the same step as the file.
    const aspect = await readImageAspect(media.data, null);
    if (!mounted.current) return;
    return run(verb, item, media, () => writeBackdrop(editor, item.parent, media, aspect ?? undefined));
  }, [run, editor, mounted]);
  const remove = useCallback((item: MediaItem) => run('remove', item, null), [run]);
  /** A sound slot's write: a link it placed, a file in a world with no list, or none. */
  const writeSound = useCallback((item: MediaItem, next: SoundSlotWrite) =>
    step(mediaStepLabel(next ? 'replace' : 'remove', item), () => writeSoundSlot(editor, item, next)), [editor, step]);
  /** A picker slot's write for the world cover or a Body's Custom Image: the link it placed, or null to clear it. */
  const writeImageLink = useCallback(async (item: MediaItem, link: GalleryLink | null, placed?: string) => {
    const label = mediaStepLabel(link ? (item.blank ? 'add' : 'replace') : 'remove', item);
    if (item.parent.kind !== 'body') return step(label, () => editor.overview(() => ({ thumbnail: storedCover(link) })));
    const data = link ? placed ?? galleryLinkData(link, world.get('worldOverview').mediaList) : undefined;
    // A Custom Image sets the Backdrop's aspect (Q15), in the same step as the link.
    const aspect = data ? await readImageAspect(data, null) : null;
    if (!mounted.current) return;
    const id = item.parent.id;
    return step(label, () => editor.body(id, (b) => (link && data ? withBackdropImage(b, link, aspect ?? undefined) : withOutline(b, 'humanoid'))));
  }, [editor, step, world, mounted]);
  /** Sets a gallery image's Visibility rule Requirements, an ordinary edit with no step of its own. */
  const setRules = useCallback((item: MediaItem, requirements: Requirement[]) => {
    const at = item.galleryIndex;
    if (at !== undefined) mediaParentSpec(item.parent.kind).gallery?.write(editor, item.parent, (images) => withImageRule(images, at, requirements));
  }, [editor]);
  return { replace, remove, setRules, writeSound, writeImageLink };
}
