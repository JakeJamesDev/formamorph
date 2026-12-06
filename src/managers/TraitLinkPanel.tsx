import { useMemo, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link2 } from 'lucide-react';
import { originalsOf, useTraitStore } from '@/contexts/TraitStoreContext';
import { Checkbox } from '@/components/ui/checkbox';
import { Section } from '@/components/SettingsRows';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { BlueprintFooter, EditBlueprintButton, FieldReset, LabelRow } from '@/components/editor/BlueprintReset';
import { effectiveLinkTrait, linkTraitState } from '@/lib/blueprints';
import { editLinkTrait, linkedTraits, originalPath, resetLink, resetLinkField, resetLinkTrait, setLinkField } from '@/lib/traitLinks';
import { labelPlaceholders } from '@/lib/placementLetters';
import { fieldFrame } from '@/lib/historyField';
import { linkRowId, type LinkRow } from '@/lib/traitTree';
import type { Entity, Trait, TraitLink } from '@/types';
import TraitManager, { type TraitLinkEdit } from './TraitManager';

/** The line above a link's original: where the original lives. */
export function LinkedFromLine({ originalId }: { originalId: string }) {
  const { t } = useTranslation('editor');
  const store = useTraitStore();
  const path = originalPath(originalsOf(store), originalId).join(' › ');
  return (
    <LinkNotice>
      <Trans
        t={t}
        i18nKey={($) => $.editor.traitLinkPanel.linkedFrom}
        components={{ path: <strong><PlaceholderText text={path} placeholders={store.placeholders} /></strong> }}
      />
    </LinkNotice>
  );
}

/** The dashed box with a link icon that holds a line about a link. */
export function LinkNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-dashed p-2">
      <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <p className="text-label">{children}</p>
    </div>
  );
}

/**
 * The trait panel for one trait a link brings, as that link reads it. Edits write the link's overrides on the
 * owner; the original is untouched.
 */
export function LinkedTraitManager({ owner, link, original, ...panel }: {
  owner: Entity;
  link: TraitLink;
  original: Trait;
} & Omit<Parameters<typeof TraitManager>[0], 'trait' | 'owner' | 'link' | 'detailsHeader' | 'availabilityFooter'>) {
  const store = useTraitStore();
  const { editEntity } = store;
  const originals = originalsOf(store);
  const trait = useMemo(() => effectiveLinkTrait(original, link), [original, link]);
  const { overridden, stale } = useMemo(() => linkTraitState(original, link), [original, link]);
  const edit: TraitLinkEdit = {
    ownerId: owner.id,
    linkId: link.id,
    overridden,
    stale,
    write: (next) => editEntity(owner.id, (e) => editLinkTrait(originals, e, link.id, original.id, next)),
    reset: (field) => editEntity(owner.id, (e) => resetLinkField(e, link.id, original.id, field)),
  };
  return (
    <TraitManager
      {...panel}
      trait={trait}
      link={edit}
      rowId={link.originalId === original.id ? link.id : linkRowId(link.id, original.id)}
      detailsHeader={<LinkedFromLine originalId={original.id} />}
    />
  );
}

/**
 * A linked group's own settings below its original's Details: default-on for each trait the row brings,
 * written as this link's override with a Reset while overridden, and the stat note.
 */
export function ThisLinkSection({ entity, link, originalId }: { entity: Entity; link: TraitLink; originalId: string }) {
  const { t } = useTranslation('editor');
  const store = useTraitStore();
  const { placeholders, editEntity } = store;
  const originals = originalsOf(store);
  const rows = linkedTraits(originals, link, originalId);
  const set = (traitId: string, on: boolean) => editEntity(entity.id, (e) => setLinkField(originals, e, link.id, traitId, 'isDefault', on));
  const reset = (traitId: string) => editEntity(entity.id, (e) => resetLinkField(e, link.id, traitId, 'isDefault'));
  const stateOf = (traitId: string) => {
    const original = originals.traits.find((t) => t.id === traitId);
    return original ? linkTraitState(original, link) : null;
  };

  return (
    <Section title={t(($) => $.editor.traitLinkPanel.thisLink)}>
      {rows.length > 0 && (
        <div className="space-y-2">
          <p className="text-label">{t(($) => $.editor.traitLinkPanel.enabledByDefault)}</p>
          <ul className="space-y-1" aria-label={t(($) => $.editor.traitLinkPanel.enabledByDefault)}>
            {rows.map((row) => {
              const state = stateOf(row.id);
              return (
                <li key={row.id}>
                  <LabelRow
                    reset={state?.overridden.includes('isDefault') && (
                      <FieldReset
                        field={t(($) => $.editor.traitLinkPanel.enabledByDefaultNamed, { name: labelPlaceholders(row.name, placeholders) })}
                        stale={state.stale.includes('isDefault')}
                        onReset={() => reset(row.id)}
                      />
                    )}
                  >
                    {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
                    <label className="flex items-center gap-2 cursor-pointer" {...fieldFrame('links', link.id, row.id, 'isDefault')}>
                      <Checkbox checked={!!row.isDefault} onCheckedChange={(c) => set(row.id, c === true)} />
                      <PlaceholderText text={row.name} placeholders={placeholders} />
                    </label>
                  </LabelRow>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Section>
  );
}

/**
 * The footer actions of a selected link row: Edit Blueprint, where the host can select the original, then
 * Reset to Blueprint. Reset drops every override the link holds on its own row, and one trait's on a row of a
 * linked group's subtree; a subgroup row has nothing of its own to reset.
 */
export function LinkFooter({ owner, row, onEditBlueprint }: {
  owner: Entity;
  row: LinkRow;
  onEditBlueprint?: () => void;
}) {
  const store = useTraitStore();
  const { link, originalId } = row;
  const traitRow = !row.root && originalsOf(store).traits.some((t) => t.id === originalId);
  const canReset = row.root ? !!link.overrides : traitRow && !!link.overrides?.[originalId];
  const onReset = () => store.editEntity(owner.id, (e) => (row.root ? resetLink(e, link.id) : resetLinkTrait(e, link.id, originalId)));
  const edit = onEditBlueprint && <EditBlueprintButton onClick={onEditBlueprint} />;
  if (!row.root && !traitRow) return edit || null;
  return <BlueprintFooter canReset={canReset} onReset={onReset}>{edit}</BlueprintFooter>;
}
