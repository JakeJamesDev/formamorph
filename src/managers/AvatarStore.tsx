import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthoredWorld, useAuthoredWorldStore, useWorldActions } from '@/contexts/authoredWorldStore';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/ui/typography';
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SelectOptions } from '@/components/SelectOptions';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { WorldInput } from '@/components/editor/WorldField';
import { toastError } from '@/lib/linkToast';
import { blobToDataUrl } from '@/lib/imageSource';
import { useMountedRef } from '@/lib/useMountedRef';
import { fieldFrame } from '@/lib/historyField';
import { addWorldVrm, deleteWorldVrm, entitiesUsingWorldVrm, renameWorldVrm, replaceWorldVrm, defaultVrmName, vrmDisplayName } from '@/lib/worldVrmStore';
import { blobHash } from '@/lib/blobHash';
import { libraryFileName } from '@/lib/libraryVrm';
import ModelStorageService from '@/services/ModelStorageService';
import type { Entity, MediaAsset, ModelMetadata } from '@/types';
import { useMediaStep } from './useMediaItemActions';
import { useLibraryAddBlock } from '@/lib/useSupporterCopyBlock';

/** The Avatars section's hint. */
// eslint-disable-next-line react-refresh/only-export-components -- the hint stays beside its store; a reload costs nothing here
export const vrmStoreHint = (): string => i18n.t(($) => $.editor.avatarStore.storeHint);

/** A History step's label for one store Avatar, by its trimmed name. */
function stepLabel(step: 'add' | 'rename' | 'replace' | 'delete', name: string): string {
  const trimmed = name.trim();
  switch (step) {
    case 'add': return trimmed ? i18n.t(($) => $.editor.avatarStore.historyAdd, { name: trimmed }) : i18n.t(($) => $.editor.avatarStore.historyAddUnnamed);
    case 'rename': return trimmed ? i18n.t(($) => $.editor.avatarStore.historyRename, { name: trimmed }) : i18n.t(($) => $.editor.avatarStore.historyRenameUnnamed);
    case 'replace': return trimmed ? i18n.t(($) => $.editor.avatarStore.historyReplace, { name: trimmed }) : i18n.t(($) => $.editor.avatarStore.historyReplaceUnnamed);
    case 'delete': return trimmed ? i18n.t(($) => $.editor.avatarStore.historyDelete, { name: trimmed }) : i18n.t(($) => $.editor.avatarStore.historyDeleteUnnamed);
  }
}

/** What a delete confirmation says about the entities that use the Avatar. */
export const deleteVrmDescription = (users: Entity[]): string => users.length
  ? i18n.t(($) => $.editor.avatarStore.usersShowNoAvatar, {
    names: formatList(users.map((entity) => entity.name || i18n.t(($) => $.editor.avatarStore.unnamed)), 'unit'),
  })
  : i18n.t(($) => $.editor.avatarStore.noEntityUses);

/** The delete confirmation for one store Avatar. Its own component so the dev route can raise it. */
export const DeleteVrmConfirm = ({ name, users, open, onConfirm, onOpenChange }: {
  name: string;
  users: Entity[];
  open: boolean;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) => {
  const { t } = useTranslation(['editor', 'shared']);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={name ? t(($) => $.editor.avatarStore.deleteTitle, { name }) : t(($) => $.editor.avatarStore.deleteTitleUnnamed)}
      description={deleteVrmDescription(users)}
      confirmLabel={t(($) => $.shared.buttons.delete)}
      destructive
      surface="deleteWorldAvatar"
      onConfirm={onConfirm}
    />
  );
};

/** Adds an Avatar as one labeled History Step and returns its id. It reads the store at the write. */
export function useAvatarAdd() {
  const world = useAuthoredWorldStore();
  const { updateWorldOverview } = useWorldActions();
  const step = useMediaStep();
  return (name: string, file: MediaAsset, hash: string): string => {
    const { store: next, id } = addWorldVrm(world.get('worldOverview').vrmStore, name, file, hash);
    void step(stepLabel('add', name), () => updateWorldOverview({ vrmStore: next }));
    return id;
  };
}

/**
 * The world's Avatar store writes: add, rename, replace and delete, each one labeled History Step that keeps
 * the Media tab as its Origin. Adds land after a file read and renames on blur, so both build on the store as
 * it stands then.
 */
export function useAvatarStore() {
  const worldOverview = useAuthoredWorld('worldOverview');
  const entities = useAuthoredWorld('entities');
  const { updateWorldOverview, setEntities } = useWorldActions();
  const store = worldOverview.vrmStore;
  const storeRef = useRef(store);
  storeRef.current = store;
  const step = useMediaStep();
  const mounted = useMountedRef();

  const add = useAvatarAdd();

  const rename = (id: string, name: string) =>
    step(stepLabel('rename', name), () => updateWorldOverview({ vrmStore: renameWorldVrm(storeRef.current, id, name) }));

  const replace = async (id: string, media: MediaAsset) => {
    const hash = await blobHash(await (await fetch(media.data)).blob());
    // The panel closed during the read: the pick is dropped, as an upload is.
    if (!mounted.current) return;
    const file = { ...media, type: media.type || 'model/vrm' };
    await step(stepLabel('replace', storeRef.current?.[id]?.name ?? ''), () =>
      updateWorldOverview({ vrmStore: replaceWorldVrm(storeRef.current, id, file, hash) }));
  };

  /** Deletes the Avatar, sets every pick of it to None, and clears a legacy fallback that pointed at it. */
  const remove = (id: string) => step(stepLabel('delete', store?.[id]?.name ?? ''), () => {
    const next = deleteWorldVrm(store, entities, id);
    const fallback = worldOverview.legacyVrmFallback;
    const spent = fallback?.kind === 'world' && fallback.id === id;
    updateWorldOverview({ vrmStore: next.store, ...(spent ? { legacyVrmFallback: undefined } : {}) });
    setEntities(next.entities);
  });

  return { store, entities, add, rename, replace, remove };
}

/** An Avatar's display name, committed on blur. A cleared name goes back to the stored one. */
export function AvatarNameField({ id, name, onRename }: { id: string; name: string; onRename: (name: string) => void }) {
  const { t } = useTranslation('editor');
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  const commit = () => {
    if (!draft.trim()) setDraft(name);
    else if (draft !== name) onRename(draft);
  };
  return (
    // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
    <div {...fieldFrame('vrmStore', id, 'name')}>
      <WorldInput
        aria-label={t(($) => $.editor.avatarStore.avatarName)}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        className="min-w-0 text-title font-semibold"
      />
    </div>
  );
}

/** Delete with its confirm, which names the entities that use the Avatar. */
export function useAvatarDelete(onDeleted?: () => void) {
  const { store, entities, remove } = useAvatarStore();
  const [deleting, setDeleting] = useState<string | null>(null);
  const confirm = (
    <DeleteVrmConfirm
      open={!!deleting}
      name={(deleting && store?.[deleting]?.name) || ''}
      users={deleting ? entitiesUsingWorldVrm(entities, deleting) : []}
      onConfirm={() => {
        const id = deleting;
        setDeleting(null);
        if (!id) return;
        void remove(id);
        onDeleted?.();
      }}
      onOpenChange={(open) => { if (!open) setDeleting(null); }}
    />
  );
  return { ask: setDeleting, confirm };
}

/** Upload Avatar… and Copy From Library, in the Avatars section's summary. */
export function AvatarStoreControls() {
  const { t } = useTranslation('editor');
  const { add } = useAvatarStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = useMountedRef();
  const [library, setLibrary] = useState<ModelMetadata[]>([]);
  const addBlock = useLibraryAddBlock();

  useEffect(() => {
    ModelStorageService.getModelMetadata()
      .then((models) => { if (mounted.current) setLibrary(models); })
      .catch(() => { /* An unreadable library offers no copies; upload still works. */ });
  }, [mounted]);

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    Promise.all([blobToDataUrl(file), blobHash(file)])
      .then(([data, hash]) => {
        if (!mounted.current) return;
        // Browsers report an empty MIME for .vrm, so the filename is the format hint.
        add(vrmDisplayName(file.name, defaultVrmName()), { data, type: file.type || 'model/vrm', name: file.name, size: file.size }, hash);
      })
      .catch((error: unknown) => toastError(error, { headline: i18n.t(($) => $.editor.avatarStore.errorReadingFile) }));
  };

  const copyFromLibrary = async (modelId: string) => {
    const model = library.find((m) => m.id === modelId);
    if (!model || addBlock(model)) return;
    try {
      const { blob, type, hash } = await ModelStorageService.getModelData(modelId);
      const [data, fileHash] = await Promise.all([blobToDataUrl(blob), hash ?? blobHash(blob)]);
      if (!mounted.current) return;
      add(model.name, { data, type: type || 'model/vrm', name: libraryFileName(model.name, model.license), size: blob.size }, fileHash);
    } catch (error: unknown) {
      toastError(error, { headline: i18n.t(($) => $.editor.avatarStore.errorCopying) });
    }
  };

  return (
    <div className="space-y-2" {...fieldFrame('vrmStore')}>
      <Hint>{vrmStoreHint()}</Hint>
      <input ref={inputRef} type="file" accept=".vrm,.glb" aria-label={t(($) => $.editor.avatarStore.avatarFile)} onChange={handleUpload} className="hidden" />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => inputRef.current?.click()}>{t(($) => $.editor.avatarStore.uploadAvatar)}</Button>
        <Select value="" onValueChange={(id) => void copyFromLibrary(id)} disabled={library.length === 0}>
          <SelectTrigger aria-label={t(($) => $.editor.avatarStore.copyFromLibrary)} className="w-64 max-w-full">
            <SelectValue placeholder={t(($) => $.editor.avatarStore.copyFromLibrary)} />
          </SelectTrigger>
          <SelectContent>
            <SelectOptions options={library.map((m) => ({ value: m.id, label: m.name, blockedReason: addBlock(m) }))} />
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
