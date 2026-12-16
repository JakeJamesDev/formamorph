import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { PersonaIcon } from '@/lib/elementIcons';
import { PictureImg } from '@/components/PictureImg';
import { supporterCopyBlock } from '@/lib/supporterCopy';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { PersonaPicker, type PersonaOption } from './PersonaPicker';
import { YouMark } from './YouMark';
import { personaOption, worldEntitiesOf } from '@/lib/persona';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useGameData } from '@/contexts/GameDataContext';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { useDevRoute } from '@/lib/devRouter';
import { inGamePersonas } from '@/lib/personaInGame';
import { pickedAtStart } from '@/lib/runtimeCharacters';
import { useEntityGallery } from '@/lib/useEntityGallery';
import { thumbFit } from '@/lib/thumbAspect';
import { cn } from '@/lib/utils';
import { rememberWorldPersona, samePersonaRef } from '@/lib/personaPick';
import EntityStorageService from '@/services/EntityStorageService';
import type { PersonaRef } from '@/types';

/** The player's persona in the side panel: portrait, name, and a Change control that opens the picker.
 *  `onChange` hands the pick over, with its name, or null for None; it answers whether the pick was taken. */
export function PersonaRow({ onChange, disabled = false }: {
  onChange: (ref: PersonaRef, name: string | null) => boolean;
  /** Off while a turn runs, a past page is open, or an earlier action's scripts run. */
  disabled?: boolean;
}) {
  const { t } = useTranslation(['play', 'shared']);
  const personaRef = usePlaythroughSlice('personaRef');
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  const { worldId, worldOverview } = useGameData();
  const { persona, entities: cast, worldPersonas, customPersona, resolveEntityText, inPlay } = useResolvedWorld();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<PersonaOption[]>([]);
  // Null until the player picks in this opening, so the picker starts on the current persona.
  const [draft, setDraft] = useState<PersonaRef | null>(null);
  const current: PersonaRef = personaRef ?? { source: 'none' };
  const choice = draft ?? current;

  const devRoute = useDevRoute();
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.modal === 'persona') setOpen(true);
  }, [devRoute?.modal]);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    EntityStorageService.getEntityMetadata().then(
      (library) => {
        if (!mounted) return;
        // The played world entity counts too: a library persona it copies stays out.
        const world = worldEntitiesOf(cast, persona);
        setOptions(inGamePersonas(library, world, pickedAtStart(inPlay.discoveredOn(discoveredEntities))).map((meta) => ({
          id: meta.id, name: meta.name, image: meta.image, description: meta.description,
          // A persona saved from a Supporter Copy plays only in its source world.
          blockedReason: supporterCopyBlock(meta, { addToWorld: worldId ?? '' }),
        })));
      },
      () => { if (mounted) setOptions([]); },
    );
    return () => { mounted = false; };
  }, [open, cast, persona, discoveredEntities, inPlay, worldId]);

  const showPicker = (next: boolean) => { setDraft(null); setOpen(next); };

  const offer = {
    world: worldPersonas.map(personaOption(resolveEntityText, worldOverview.mediaList)), library: options,
    custom: customPersona ? personaOption(resolveEntityText, worldOverview.mediaList)(customPersona) : undefined,
  };

  const apply = () => {
    const picked = choice.source === 'none' ? (offer.custom && { name: choice.name?.trim() || offer.custom.name })
      : [...offer.world, ...offer.library].find((option) => option.id === choice.entityId);
    if (onChange(choice, picked?.name ?? null) && worldId) rememberWorldPersona(worldId, choice);
    showPicker(false);
  };
  // The visible primary, as the panel shows it.
  const [image] = useEntityGallery(persona?.entity).images;
  return (
    <div className="flex items-center gap-2 pl-2" data-testid="persona-row">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
        {image
          ? <PictureImg crop src={image} alt="" className={cn('h-full w-full', thumbFit('portrait'))} />
          : <PersonaIcon aria-hidden className="h-4 w-4 text-muted-foreground" />}
      </span>
      <span className="flex min-w-0 flex-1 items-center text-label">
        {persona
          ? <><span className="min-w-0 truncate">{persona.entity.name}</span><YouMark /></>
          : <span className="truncate text-muted-foreground">{t(($) => $.play.personaRow.none)}</span>}
      </span>
      <Button variant="outline" size="sm" className="shrink-0" disabled={disabled} onClick={() => showPicker(true)}>{t(($) => $.play.personaRow.change)}</Button>
      <Dialog open={open} onOpenChange={showPicker}>
        <DialogContent surface="persona" className="flex h-[90dvh] w-[95vw] max-w-none flex-col sm:w-[47.5vw]">
          <DialogHeader className="shrink-0 text-left">
            <DialogTitle>{t(($) => $.play.personaRow.title)}</DialogTitle>
            <DialogDescription>{t(($) => $.play.personaRow.description)}</DialogDescription>
          </DialogHeader>
          <ScrollArea className="-mr-3 min-h-0 flex-1 pr-3">
            <PersonaPicker
              world={offer.world}
              library={offer.library}
              custom={offer.custom}
              value={choice}
              onChange={setDraft}
            />
          </ScrollArea>
          <DialogFooter className="shrink-0">
            <Button variant="ghost" onClick={() => showPicker(false)}>{t(($) => $.shared.buttons.cancel)}</Button>
            <Button onClick={apply} disabled={disabled || samePersonaRef(choice, current)}>{t(($) => $.play.personaRow.change)}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
