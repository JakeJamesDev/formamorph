import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Pencil, RefreshCw, Loader2, X } from "lucide-react";
import { EntityCardBody, EntityDescription } from '../game/EntityCard';
import { EntityAvatar } from '../game/EntityAvatar';
import { EntityEquipped } from '../game/EntityEquipped';
import { EntityBodySource } from '../game/EntityBodySource';
import { EffectList } from '../game/EffectList';
import type { TimedEffectView } from '@/lib/inventory';
import { usePlayAvatars } from '@/lib/usePlayAvatars';
import { useEntityTextResolver } from "@/lib/usePlaceholderResolver";
import { useEntityVisualPreference } from "@/lib/useEntityVisualPreference";
import { useEntityGallery } from "@/lib/useEntityGallery";
import { useEntityStatMorphs } from "@/lib/useEntityStatMorphs";
import type { Entity } from "@/types";
import { Tip } from "@/components/ui/tooltip";
import { Meta } from '@/components/ui/typography';

/** Editing hooks for a runtime-discovered character, whose description lives in the save rather than the
 *  authored world. Absent for authored entities, which the modal renders read-only. */
export interface EntityDescriptionEditing {
  /** Write a replacement description through to the discovered entity. */
  onSave: (text: string) => void;
  /** Rewrite the description from the character's accumulated story context. Resolves to the new text,
   *  null when the model returned nothing usable, or undefined when the request was canceled. */
  onRegenerate: (signal: AbortSignal) => Promise<string | null | undefined>;
  /** True while a regeneration waits behind other AI work. */
  waiting: boolean;
}

export const EntityModal = ({ entity, isOpen, onOpenChange, editing, diary, effects = [] }: {
  entity: Entity | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  editing?: EntityDescriptionEditing;
  /** The diary line under the description: entries the AI reads, and the route into Memories. */
  diary?: { count: number; onOpen: () => void };
  /** The visible Effects running on the entity. */
  effects?: readonly TimedEffectView[];
}) => {
  const resolveEntityText = useEntityTextResolver();
  const { preference, onPreferenceChange } = useEntityVisualPreference(entity?.id);
  const { images, imageIndex, onImageStep } = useEntityGallery(entity);
  const { morphs: morphValues, onCatalog: onMorphNames } = useEntityStatMorphs(entity ?? undefined);
  const avatars = usePlayAvatars();
  const avatarSource = entity ? avatars.sourceOf(entity) : undefined;

  // 'edit' and 'preview' are mutually exclusive: entering one leaves the other.
  const [mode, setMode] = useState<'view' | 'edit' | 'preview'>('view');
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState('');
  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Closing the modal or switching entities drops any in-flight regeneration and un-kept preview, so a
  // result can never land on a character the player has moved on from.
  const entityId = entity?.id;
  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setMode('view');
    setDraft('');
    setPreview('');
    setRegenerating(false);
    setRegenError(false);
  }, [entityId, isOpen]);
  useEffect(() => () => abortRef.current?.abort(), []);

  if (!entity) return null;

  const description = entity.playerDescription?.trim() ?? '';

  const startEdit = () => {
    setDraft(description);
    setRegenError(false);
    setMode('edit');
  };

  const saveEdit = () => {
    const text = draft.trim();
    if (!text) return;
    editing?.onSave(text);
    setMode('view');
  };

  const regenerate = async () => {
    if (!editing || regenerating) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setRegenerating(true);
    setRegenError(false);
    try {
      const next = await editing.onRegenerate(controller.signal);
      if (controller.signal.aborted || next === undefined) return;
      if (!next) { setRegenError(true); return; }
      setPreview(next);
      setMode('preview');
    } catch {
      if (!controller.signal.aborted) setRegenError(true);
    } finally {
      if (!controller.signal.aborted) setRegenerating(false);
    }
  };

  const cancelRegenerate = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRegenerating(false);
  };

  const keepPreview = () => {
    editing?.onSave(preview);
    setPreview('');
    setMode('view');
  };

  const discardPreview = () => {
    setPreview('');
    setMode('view');
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent surface="entity" aria-describedby={undefined} className="sm:max-w-[800px] lg:max-w-[1040px] h-[90dvh] flex flex-col">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle>{entity.name}</DialogTitle>
        </DialogHeader>
        <EntityCardBody
          sideBySide
          entity={entity}
          images={images}
          avatar={avatarSource && (
            <EntityAvatar entity={entity} source={avatarSource} played={entity.id === avatars.playedId} resolving={avatars.resolving} />
          )}
          preference={preference}
          onPreferenceChange={onPreferenceChange}
          imageIndex={imageIndex}
          onImageStep={onImageStep}
          morphValues={morphValues}
          onMorphNames={onMorphNames}
        >
              {mode === 'edit' ? (
                <div className="flex flex-col gap-2">
                  <Textarea
                    aria-label="Description"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={6}
                    autoFocus
                  />
                  <div className="flex gap-2 justify-end">
                    <Button variant="ghost" size="sm" onClick={() => setMode('view')}>Cancel</Button>
                    <Button size="sm" onClick={saveEdit} disabled={!draft.trim()}>Save</Button>
                  </div>
                </div>
              ) : mode === 'preview' ? (
                <div className="flex flex-col gap-2">
                  <p className="text-meta uppercase tracking-wide text-muted-foreground">New Description</p>
                  <p>{preview}</p>
                  <div className="flex gap-2 justify-end">
                    <Button variant="ghost" size="sm" onClick={discardPreview}>Discard</Button>
                    <Button size="sm" onClick={keepPreview}>Keep</Button>
                  </div>
                </div>
              ) : (
                <EntityDescription text={description} resolveText={(text) => resolveEntityText(entity, text)}>
                  {editing && (
                    <div className="flex gap-2 justify-end items-center">
                      {regenError && (
                        <Meta className="mr-auto">Couldn&apos;t write a new description. Try again.</Meta>
                      )}
                      <Button variant="ghost" size="sm" onClick={startEdit} disabled={regenerating}>
                        <Pencil className="h-4 w-4 mr-1" /> Edit
                      </Button>
                      {regenerating && (
                        <Button variant="ghost" size="sm" onClick={cancelRegenerate}>
                          <X className="h-4 w-4 mr-1" /> Cancel
                        </Button>
                      )}
                      <Tip
                        tip={regenerating && editing.waiting ? 'Waits for the story to finish' : undefined}
                        labelsChild={false}
                      >
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={regenerate}
                          disabled={regenerating}
                        >
                          {regenerating
                            ? <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                            : <RefreshCw className="h-4 w-4 mr-1" />}
                          Regenerate
                        </Button>
                      </Tip>
                    </div>
                  )}
                </EntityDescription>
              )}
              {diary && diary.count > 0 && (
                <button
                  type="button"
                  className="self-start text-meta text-muted-foreground hover:text-foreground hover:underline underline-offset-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  onClick={() => { onOpenChange(false); diary.onOpen(); }}
                >
                  {entity.name}&apos;s diary · {diary.count} {diary.count === 1 ? 'entry' : 'entries'}
                </button>
              )}
              <div>
                <EntityBodySource entity={entity} />
                <EntityEquipped entity={entity} />
              </div>
              {effects.length > 0 && (
                <section aria-label="Effects" className="flex flex-col gap-1">
                  <p className="text-meta uppercase tracking-wide text-muted-foreground">Effects</p>
                  <EffectList rows={effects} resolveText={(text) => resolveEntityText(entity, text)} />
                </section>
              )}
        </EntityCardBody>
      </DialogContent>
    </Dialog>
  );
};
