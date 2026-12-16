import { useCallback, useEffect, useState } from "react";
import { Trans, useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { cn } from '@/lib/utils';
import { useEntityRuleHost, type RuleHost } from '@/components/editor/ImageRuleCog';
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Hint } from "@/components/ui/typography";
import { KeywordChips } from "@/components/KeywordChips";
import { HintInfo } from '@/components/SettingsRows';
import { HelpButton } from "@/components/HelpButton";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import PlaceholderText from "@/components/prompt/PlaceholderText";
import AiGenerateButton from "@/components/AiGenerateButton";
import PlaceholderField, { PlaceholderNameField } from "@/components/prompt/PlaceholderField";
import { ModelUpload, SoundUpload } from '../lib/UtilityComponents';
import { isMediaRef } from '@/lib/mediaList';
import { MediaSoundSlot } from './MediaSoundSlot';
import { IMAGE_CAPS } from '../lib/imageOptim';
import { galleryLinks } from '../lib/entityImages';
import { useLinkedGallery } from '@/lib/useLinkedGallery';
import { useEntityLookReads } from '@/contexts/RuleSourceContext';
import { ImageGallery, ImageTags, ImageWidget, type GalleryFrameProps } from './ImageTagsField';
import { composedPictures, embeddedGalleryView, relinkEmbeddedGallery, type GalleryMedia } from '@/lib/mediaGallery';
import type { LayeredPicture } from '@/lib/layeredImages';
import { useEditorMode } from '@/lib/editorMode';
import { labelPlaceholders } from '@/lib/placementLetters';
import { randomUUID } from '@/lib/uuid';
import { customPersonaCounts, personaRole, personaRolePatch, unmarkLine, withPersonaRole, type PersonaRole } from '@/lib/customPersona';
import type { RenameFieldHandlers } from '@/lib/useCodeRename';
import type { ReactNode } from 'react';
import type { Entity, GalleryImage, GalleryLink, ModelMetadata, Placeholder, VrmPick } from '@/types';
import { useLibraryAddBlock } from '@/lib/useSupporterCopyBlock';
import { vrmPickFromValue, vrmPickValue } from '@/lib/worldVrmStore';
import { pickLabel } from '@/lib/vrmPickMatch';
import { WorldInput } from '@/components/editor/WorldField';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { QUOTE_SWATCHES, isQuoteSwatch, swatchColor, type QuoteSwatch } from '@/lib/coref/speakerPalette';
import { SelectOptions } from "@/components/SelectOptions";
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { LIBRARY_EDITOR_SHOWS, type LIBRARY_PERSONA_ROLES } from '@/lib/libraryEditorShows';
import { useWorldHistoryStep } from '@/contexts/worldRecorder';
import { fieldFrame } from '@/lib/historyField';
import { SplitNameField, SplitNameRow } from '@/components/editor/SplitNameRow';
import { useMountedRef } from '@/lib/useMountedRef';
import ModelStorageService from '@/services/ModelStorageService';

/** The fields an entity shares with an item, which the description and image editors read. */
/** The ⓘ body beside AI-Facing Summary, shared by every record with a summary. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const aiSummaryInfo = (): string => i18n.t(($) => $.editor.entityFields.aiSummaryInfo);

export type DescribedRecord = Pick<Entity, 'id' | 'name' | 'playerDescription' | 'aiDescription' | 'aiSummary' | 'images' | 'imageTags'>;

/** What a description or image editor needs: the record, a field writer, and the chip vocabulary to offer. */
export interface DescribedFieldGroupProps<T extends DescribedRecord = DescribedRecord> {
  value: T;
  onChange: (field: keyof T & string, value: unknown) => void;
  /** The world's placeholders (World Editor only — a library character has no world to draw them from). */
  placeholders?: Placeholder[];
  /** The entity, as the owner of these fields: its own scoped placeholders read bare here and come first
   *  in every insert menu (World Editor only — a library character owns everything it carries). */
  ownerId?: string;
}

/** What every entity field group needs. */
export type EntityFieldGroupProps = DescribedFieldGroupProps<Entity>;

/** An entity field's history frame. */
const entityFrame = (field: keyof Entity & string) => fieldFrame(field);

/** The short identity fields beside the picture, with Advanced-only Aliases and Type. */
export const EntityIdentityFields = ({ value, onChange, placeholders = [], ownerId, nameHandlers, home }: EntityFieldGroupProps & {
  /** What reports a committed rename of this entity, so the code that reaches its placeholders by path can
   *  follow. Absent outside the World Editor, where there is no world code to rewrite. */
  nameHandlers?: RenameFieldHandlers;
  /** Where the entity lives. Only a world entity shows the Stranger Name beside Name. */
  home?: EntityHome;
}) => {
  const { t } = useTranslation('editor');
  const { advanced } = useEditorMode();
  return (
    <>
      <SplitNameRow
        name={(
          <SplitNameField historyField="name" label={t(($) => $.editor.entityFields.name)} tourAnchor="entity-name">
            <PlaceholderNameField
              value={value.name || ''}
              onChange={(v) => onChange('name', v)}
              placeholders={placeholders}
              ownerId={ownerId}
              ariaLabel={t(($) => $.editor.entityFields.name)}
              {...nameHandlers}
            />
          </SplitNameField>
        )}
        partner={advanced && (home === 'world' || LIBRARY_EDITOR_SHOWS.strangerName) ? (
          <SplitNameField historyField="strangerName" label={t(($) => $.editor.entityFields.strangerName)} helpTopicId="worldEditor.strangerName">
            <PlaceholderNameField
              value={value.strangerName ?? ''}
              onChange={(v) => onChange('strangerName', v.trim() ? v : undefined)}
              placeholders={placeholders}
              ownerId={ownerId}
              ariaLabel={t(($) => $.editor.entityFields.strangerName)}
              placeholder={t(($) => $.editor.entityFields.strangerNamePlaceholder)}
            />
          </SplitNameField>
        ) : undefined}
      />
      {advanced && (
      <div className="space-y-2" {...entityFrame('aliases')}>
        <div className="flex items-center gap-2">
          <Label>{t(($) => $.editor.entityFields.aliases)}</Label>
          <HelpButton topicId="worldEditor.aliases" className="h-6 w-6" />
        </div>
        <KeywordChips
          keywords={value.aliases ?? []}
          onChange={(aliases) => onChange('aliases', aliases)}
          placeholders={placeholders}
          ownerId={ownerId}
          placeholder={t(($) => $.editor.entityFields.aliasesPlaceholder)}
        />
      </div>
      )}
      <div data-tour-anchor="entity-pronouns" className="space-y-2" {...entityFrame('pronouns')}>
        <Label>{t(($) => $.editor.entityFields.pronouns)}</Label>
        <PlaceholderNameField
          value={value.pronouns || ''}
          onChange={(v) => onChange('pronouns', v)}
          placeholders={placeholders}
          ownerId={ownerId}
          ariaLabel={t(($) => $.editor.entityFields.pronouns)}
          placeholder={t(($) => $.editor.entityFields.pronounsPlaceholder)}
        />
      </div>
      {advanced && <EntityQuoteColorField value={value} onChange={onChange} />}
      {advanced && (
        <div className="space-y-2" {...entityFrame('type')}>
          <Label>{t(($) => $.editor.entityFields.type)}</Label>
          <WorldInput
            value={value.type || ''}
            onChange={(e) => onChange('type', e.target.value)}
            placeholder={t(($) => $.editor.entityFields.typePlaceholder)}
          />
        </div>
      )}
    </>
  );
};

const autoQuoteColor: 'auto' | QuoteSwatch = 'auto';
const QUOTE_COLOR_OPTIONS = QUOTE_SWATCHES.map((key) => ({ key, color: swatchColor(key) }));

/** A quote swatch's name in the Quote Color list. */
const quoteSwatchLabel = (key: QuoteSwatch): string => {
  switch (key) {
    case 'amber': return i18n.t(($) => $.editor.entityFields.quoteSwatches.amber);
    case 'green': return i18n.t(($) => $.editor.entityFields.quoteSwatches.green);
    case 'violet': return i18n.t(($) => $.editor.entityFields.quoteSwatches.violet);
    case 'rose': return i18n.t(($) => $.editor.entityFields.quoteSwatches.rose);
    case 'ocean': return i18n.t(($) => $.editor.entityFields.quoteSwatches.ocean);
    case 'gold': return i18n.t(($) => $.editor.entityFields.quoteSwatches.gold);
    case 'lime': return i18n.t(($) => $.editor.entityFields.quoteSwatches.lime);
    case 'indigo': return i18n.t(($) => $.editor.entityFields.quoteSwatches.indigo);
    case 'red': return i18n.t(($) => $.editor.entityFields.quoteSwatches.red);
    case 'coral': return i18n.t(($) => $.editor.entityFields.quoteSwatches.coral);
    case 'brown': return i18n.t(($) => $.editor.entityFields.quoteSwatches.brown);
    case 'olive': return i18n.t(($) => $.editor.entityFields.quoteSwatches.olive);
    case 'emerald': return i18n.t(($) => $.editor.entityFields.quoteSwatches.emerald);
    case 'teal': return i18n.t(($) => $.editor.entityFields.quoteSwatches.teal);
    case 'sky': return i18n.t(($) => $.editor.entityFields.quoteSwatches.sky);
    case 'blue': return i18n.t(($) => $.editor.entityFields.quoteSwatches.blue);
    case 'plum': return i18n.t(($) => $.editor.entityFields.quoteSwatches.plum);
    case 'magenta': return i18n.t(($) => $.editor.entityFields.quoteSwatches.magenta);
    case 'pink': return i18n.t(($) => $.editor.entityFields.quoteSwatches.pink);
    case 'slate': return i18n.t(($) => $.editor.entityFields.quoteSwatches.slate);
    case 'grass': return i18n.t(($) => $.editor.entityFields.quoteSwatches.grass);
    case 'purple': return i18n.t(($) => $.editor.entityFields.quoteSwatches.purple);
    case 'raspberry': return i18n.t(($) => $.editor.entityFields.quoteSwatches.raspberry);
    case 'lavender': return i18n.t(($) => $.editor.entityFields.quoteSwatches.lavender);
    case 'mulberry': return i18n.t(($) => $.editor.entityFields.quoteSwatches.mulberry);
    case 'brick': return i18n.t(($) => $.editor.entityFields.quoteSwatches.brick);
    case 'heather': return i18n.t(($) => $.editor.entityFields.quoteSwatches.heather);
    case 'azure': return i18n.t(($) => $.editor.entityFields.quoteSwatches.azure);
    case 'orchid': return i18n.t(($) => $.editor.entityFields.quoteSwatches.orchid);
    case 'grape': return i18n.t(($) => $.editor.entityFields.quoteSwatches.grape);
    case 'crimson': return i18n.t(($) => $.editor.entityFields.quoteSwatches.crimson);
    case 'iris': return i18n.t(($) => $.editor.entityFields.quoteSwatches.iris);
  }
};

/** The swatch the entity's quotes take in narration. Each option shows in its own color, like the Font list. */
const EntityQuoteColorField = ({ value, onChange }: Pick<EntityFieldGroupProps, 'value' | 'onChange'>) => {
  const { t } = useTranslation('editor');
  return (
    <div className="space-y-2" {...fieldFrame('quoteColor')}>
      <Label htmlFor="entity-quote-color">{t(($) => $.editor.entityFields.quoteColor)}</Label>
      <Select
        value={isQuoteSwatch(value.quoteColor) ? value.quoteColor : autoQuoteColor}
        onValueChange={(v) => onChange('quoteColor', v === autoQuoteColor ? undefined : v)}
      >
        <SelectTrigger id="entity-quote-color" className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={autoQuoteColor}>{t(($) => $.editor.entityFields.quoteColorAuto)}</SelectItem>
          {QUOTE_COLOR_OPTIONS.map((o) => (
            <SelectItem key={o.key} value={o.key} style={{ color: o.color }}>{quoteSwatchLabel(o.key)}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

/** What the player reads before meeting the entity, for `afterPlayer` on the Descriptions tab. Advanced only; see `LIBRARY_EDITOR_SHOWS`. */
export const EntityStrangerDescriptionField = ({ value, onChange, placeholders = [], ownerId, home }: EntityFieldGroupProps & { home: EntityHome }) => {
  const { t } = useTranslation('editor');
  const { advanced } = useEditorMode();
  if (!advanced || (home !== 'world' && !LIBRARY_EDITOR_SHOWS.strangerDescription)) return null;
  return (
    <PlaceholderField
      label={t(($) => $.editor.entityFields.strangerDescription)}
      ariaLabel={t(($) => $.editor.entityFields.strangerDescription)}
      historyField="strangerDescription"
      labelAside={<HelpButton topicId="worldEditor.strangerDescription" className="h-6 w-6" />}
      value={value.strangerDescription ?? ''}
      onChange={(v) => onChange('strangerDescription', v.trim() ? v : undefined)}
      placeholders={placeholders}
      ownerId={ownerId}
      ownerName={value.name}
      resizable
    />
  );
};

/** Where an entity lives, which decides what its Persona mark means. */
export type EntityHome = 'world' | 'library';

type RoleChoice<Role extends PersonaRole> = { value: Role; readonly label: string; readonly hint: string };
const PERSONA_ROLES: { world: RoleChoice<PersonaRole>[]; library: RoleChoice<(typeof LIBRARY_PERSONA_ROLES)[number]>[] } = {
  world: [
    { value: 'cast', get label() { return i18n.t(($) => $.editor.entityFields.roles.world.castLabel); }, get hint() { return i18n.t(($) => $.editor.entityFields.roles.world.castHint); } },
    { value: 'playable', get label() { return i18n.t(($) => $.editor.entityFields.roles.world.playableLabel); }, get hint() { return i18n.t(($) => $.editor.entityFields.roles.world.playableHint); } },
    { value: 'only', get label() { return i18n.t(($) => $.editor.entityFields.roles.world.onlyLabel); }, get hint() { return i18n.t(($) => $.editor.entityFields.roles.world.onlyHint); } },
    { value: 'custom', get label() { return i18n.t(($) => $.editor.entityFields.roles.world.customLabel); }, get hint() { return i18n.t(($) => $.editor.entityFields.roles.world.customHint); } },
  ],
  library: [
    { value: 'cast', get label() { return i18n.t(($) => $.editor.entityFields.roles.library.castLabel); }, get hint() { return i18n.t(($) => $.editor.entityFields.roles.library.castHint); } },
    { value: 'playable', get label() { return i18n.t(($) => $.editor.entityFields.roles.library.playableLabel); }, get hint() { return i18n.t(($) => $.editor.entityFields.roles.library.playableHint); } },
  ],
};

/** Run an entity edit; when it leaves the Custom Persona with a pick, drop the legacy fallback in the same Step. */
const useSpendFallback = () => {
  const gameData = useGameDataOptional();
  const asStep = useWorldHistoryStep();
  return (label: string, customPersonaPicks: boolean, run: () => void) => {
    if (!customPersonaPicks || !gameData?.worldOverview.legacyVrmFallback) return run();
    asStep(label, () => { run(); gameData.updateWorldOverview({ legacyVrmFallback: undefined }); });
  };
};

/** The Persona role. Advanced only in the World Editor; the library editor is always Advanced. Leaving the
 *  Custom Persona role asks first when the entity carries links, traits or copies. */
export const EntityPersonaField = ({ value, onChange, placeholders = [], home, customPersonaEntityName }: EntityFieldGroupProps & {
  home: EntityHome;
  /** The name of another entity holding the Custom Persona mark, which keeps the role off this one. */
  customPersonaEntityName?: string;
}) => {
  const { t } = useTranslation('editor');
  const { advanced } = useEditorMode();
  const spendFallback = useSpendFallback();
  const [pending, setPending] = useState<{ role: PersonaRole; line: string } | null>(null);
  if (!advanced) return null;
  const roles = PERSONA_ROLES[home];
  const role = personaRole(value);
  // One History Step: the marks, the converted start places and the dropped routine fields land together.
  const apply = (next: PersonaRole) => spendFallback(i18n.t(($) => $.editor.entityFields.setPersonaStep), next === 'custom' && !!value.vrmPick, () => {
    // Indexed by field name so every changed or dropped field is written through `onChange`.
    const converted = withPersonaRole(value, next, randomUUID) as unknown as Record<string, unknown>;
    const before = value as unknown as Record<string, unknown>;
    const marks = Object.keys(personaRolePatch(next));
    for (const field of new Set([...marks, ...Object.keys(before), ...Object.keys(converted)])) {
      if (marks.includes(field) || before[field] !== converted[field]) onChange(field as keyof Entity & string, converted[field]);
    }
  });
  const pick = (next: PersonaRole) => {
    const line = role === 'custom' ? unmarkLine(customPersonaCounts(value)) : null;
    if (line) setPending({ role: next, line });
    else apply(next);
  };
  return (
    <div className="space-y-2 [container-type:inline-size]" {...entityFrame('persona')}>
      <Label id={`entity-persona-${value.id}`}>{t(($) => $.editor.entityFields.persona)}</Label>
      <ToggleGroup
        type="single"
        value={role}
        aria-labelledby={`entity-persona-${value.id}`}
        // A single ToggleGroup clears its value when the active item is clicked again; a role is always set.
        onValueChange={(v) => { if (v) pick(v as PersonaRole); }}
        // The world's four go across only once the column clears the widest label on each; two-up below that.
        className={cn('grid w-full', home === 'world' ? 'h-auto grid-cols-2 [@container(min-width:32rem)]:grid-cols-4' : 'grid-cols-2')}
      >
        {roles.map((r) => (
          <ToggleGroupItem key={r.value} value={r.value} disabled={r.value === 'custom' && !!customPersonaEntityName}>
            {r.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {/* Hints stacked in one cell so switching roles doesn't reflow the layout. */}
      <div className="grid">
        {roles.map((r) => (
          <Hint key={r.value} className={`col-start-1 row-start-1${r.value === role ? '' : ' invisible'}`}>{r.hint}</Hint>
        ))}
      </div>
      {customPersonaEntityName && (
        <Hint>
          <Trans
            t={t}
            i18nKey={($) => $.editor.entityFields.customPersonaTaken}
            components={{ name: <strong><PlaceholderText text={customPersonaEntityName} placeholders={placeholders} /></strong> }}
          />
        </Hint>
      )}
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title={t(($) => $.editor.entityFields.removeCustomPersonaTitle, { name: labelPlaceholders(value.name, placeholders) })}
        description={pending?.line}
        onConfirm={() => {
          if (pending) apply(pending.role);
          setPending(null);
        }}
      />
    </div>
  );
};

/** The three prose fields with their AI-generate controls. The summary is Advanced only. */
export const EntityDescriptionFields = ({ value, onChange, placeholders = [], ownerId, afterPlayer }: DescribedFieldGroupProps & {
  /** The replacement description, rendered directly under Player-Facing Description. */
  afterPlayer?: ReactNode;
}) => {
  const { t } = useTranslation('editor');
  const { advanced } = useEditorMode();
  return (
    <>
      <PlaceholderField
        label={t(($) => $.editor.entityFields.playerFacingDescription)}
        historyField="playerDescription"
        labelAside={(
          <AiGenerateButton
            mode="playerDesc"
            source={value.aiDescription}
            onChange={(s) => onChange('playerDescription', s)}
            kind="character"
          />
        )}
        value={value.playerDescription || ''}
        onChange={(v) => onChange('playerDescription', v)}
        placeholders={placeholders}
        ownerId={ownerId}
        ownerName={value.name}
        resizable
        tourAnchor="entity-player-description"
      />
      {afterPlayer}
      <PlaceholderField
        label={t(($) => $.editor.entityFields.aiFacingDescription)}
        historyField="aiDescription"
        labelAside={(
          <AiGenerateButton
            mode="aiDesc"
            source={value.playerDescription}
            onChange={(s) => onChange('aiDescription', s)}
            kind="character"
          />
        )}
        value={value.aiDescription || ''}
        onChange={(v) => onChange('aiDescription', v)}
        placeholders={placeholders}
        ownerId={ownerId}
        ownerName={value.name}
        resizable
        tourAnchor="entity-ai-description"
      />
      {advanced && (
        <PlaceholderField
          label={t(($) => $.editor.entityFields.aiFacingSummary)}
          historyField="aiSummary"
          labelAside={(
            <AiGenerateButton
              mode="summary"
              source={value.aiDescription}
              onChange={(s) => onChange('aiSummary', s)}
            />
          )}
          info={<HintInfo field={t(($) => $.editor.entityFields.aiFacingSummary)}>{aiSummaryInfo()}</HintInfo>}
          value={value.aiSummary || ''}
          onChange={(v) => onChange('aiSummary', v)}
          placeholders={placeholders}
          ownerId={ownerId}
          ownerName={value.name}
          resizable
        />
      )}
    </>
  );
};

/**
 * The entity's picture widget with neither piece placed: a host draws `ImageGallery` and `ImageTags` where
 * its own layout wants them and both still write this entity. `EntityGalleryField` is the one-box version.
 */
type EntityImageWidgetProps = DescribedFieldGroupProps & {
  children: ReactNode;
  /** A host that shows the framed image's details controls the frame. */
  frame?: GalleryFrameProps;
  /** The file inputs' id, unique per rendered widget. */
  imageId?: string;
  /** Absent = the record is an entity, and its rules read it. */
  ruleHost?: RuleHost;
  /** The record is a world entity, whose gallery links the world's Media List. */
  linked?: boolean;
};

export const EntityImageWidget = ({ linked, ...props }: EntityImageWidgetProps) =>
  (linked ? <LinkedEntityImageWidget {...props} /> : <EmbeddedEntityImageWidget {...props} />);

/** The entity whose starting values the widget's Layered Images read: none for another host, such as an item. */
const lookEntityId = ({ ruleHost, value }: Omit<EntityImageWidgetProps, 'linked'>): string | undefined =>
  (ruleHost ? (ruleHost.kind === 'entity' ? ruleHost.id : undefined) : value.id);

const EmbeddedEntityImageWidget = (props: Omit<EntityImageWidgetProps, 'linked'>) => {
  const reads = useEntityLookReads(lookEntityId(props));
  return (
    <EntityImageBody
      {...props}
      images={embeddedGalleryView(galleryLinks(props.value))}
      pictures={composedPictures(galleryLinks(props.value), undefined, reads)}
      onImagesChange={(list) => props.onChange('images', relinkEmbeddedGallery(galleryLinks(props.value), list))}
    />
  );
};

const LinkedEntityImageWidget = (props: Omit<EntityImageWidgetProps, 'linked'>) => {
  const { value, onChange, placeholders = [] } = props;
  const write = useCallback((links: GalleryLink[]) => onChange('images', links), [onChange]);
  const reads = useEntityLookReads(lookEntityId(props));
  // Entity galleries take Layered Images.
  const gallery = useLinkedGallery(galleryLinks(value), write, labelPlaceholders(value.name, placeholders), { layered: true, reads });
  return <EntityImageBody {...props} {...gallery} />;
};

const EntityImageBody = ({
  value, onChange, placeholders = [], ownerId, children, frame, imageId = `entity-image-${value.id}`, ruleHost, images, onImagesChange, media, pictures,
}: Omit<EntityImageWidgetProps, 'linked'> & {
  images: GalleryImage[]; onImagesChange: (next: GalleryImage[]) => void; media?: GalleryMedia; pictures?: ReadonlyMap<string, LayeredPicture>;
}) => {
  const { t } = useTranslation('editor');
  const entityHost = useEntityRuleHost(value.id);
  return (
    <ImageWidget
      label={t(($) => $.editor.entityFields.image)}
      tourAnchor={ruleHost ? undefined : 'entity-image'}
      images={images}
      onImagesChange={onImagesChange}
      media={media}
      pictures={pictures}
      slots={Infinity}
      imageId={imageId}
      cap={IMAGE_CAPS.entity}
      description={value.aiDescription || value.playerDescription}
      kind="character"
      fileSubject={labelPlaceholders(value.name, placeholders)}
      tags={value.imageTags}
      onTagsChange={(tags) => onChange('imageTags', tags)}
      placeholders={placeholders}
      ownerId={ownerId}
      ruleHost={ruleHost ?? entityHost}
      {...frame}
    >
      {children}
    </ImageWidget>
  );
};

/** The picture gallery with its tags and generate controls, in one box. */
export const EntityGalleryField = (props: EntityFieldGroupProps) => (
  <EntityImageWidget {...props}>
    <ImageGallery tagsSlot={<ImageTags />} />
  </EntityImageWidget>
);

/** The entity's sound, played from its card. Advanced only. A library entity keeps its file embedded (Q41). */
export const EntitySoundField = ({ value, onChange, placeholders = [], home }: EntityFieldGroupProps & { home: EntityHome }) => {
  const { t } = useTranslation('editor');
  const { advanced } = useEditorMode();
  if (!advanced) return null;
  const id = `entity-${value.id}`;
  return (
    <div className="space-y-2" {...entityFrame('sound')}>
      <Label htmlFor={home === 'world' ? `sound-import-${id}` : `sound-upload-${id}`}>{t(($) => $.editor.entityFields.sound)}</Label>
      {home === 'world'
        ? <MediaSoundSlot id={id} value={value.sound} subject={labelPlaceholders(value.name, placeholders)} onChange={(next) => onChange('sound', next)} />
        : <SoundUpload id={id} value={isMediaRef(value.sound) ? undefined : value.sound} onChange={(next) => onChange('sound', next)} />}
    </div>
  );
};

/** The 3D model slot. Advanced only. */
export const EntityModelField = ({ value, onChange }: EntityFieldGroupProps) => {
  const { t } = useTranslation('editor');
  const { advanced } = useEditorMode();
  if (!advanced) return null;
  return (
    <div className="space-y-2">
      <Label>{t(($) => $.editor.entityFields.model3d)}</Label>
      <ModelUpload
        model={value.model}
        onModelChange={(model) => onChange('model', model)}
        uniqueId={`entity-${value.id}`}
      />
    </div>
  );
};

/** The Avatar dropdown both entity editors share. None and User's Default lead, `named` follows, and a stored
 *  pick that matches no option reads as None. */
const AvatarPickField = ({ entityId, addHint, named, stored, onPick }: {
  entityId: string;
  /** Where to add an Avatar, while the editor has none. */
  addHint?: ReactNode;
  /** The editor's own Avatars, as option values from `vrmPickValue`. */
  named: { value: string; label: string; blockedReason?: string | null }[];
  stored: string;
  onPick: (pick: VrmPick | undefined) => void;
}) => {
  const { t } = useTranslation('editor');
  const none = vrmPickValue(undefined);
  const options = [
    { value: none, label: t(($) => $.editor.entityFields.none) },
    { value: vrmPickValue({ kind: 'default' }), label: t(($) => $.editor.entityFields.usersDefault) },
    ...named,
  ];
  const selected = options.some((o) => o.value === stored) ? stored : none;
  return (
    <div className="space-y-2" {...fieldFrame('vrmPick')}>
      <Label htmlFor={`entity-vrm-${entityId}`}>{t(($) => $.editor.entityFields.avatar)}</Label>
      {addHint}
      <Select value={selected} onValueChange={(v) => onPick(vrmPickFromValue(v))}>
        <SelectTrigger id={`entity-vrm-${entityId}`} className="w-64 max-w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectOptions options={options} />
        </SelectContent>
      </Select>
    </div>
  );
};

/** The entity's Avatar: none, the player's default, or one of the world's. World Editor, Simple and Advanced. */
export const EntityVrmPickField = ({ value, onChange }: EntityFieldGroupProps) => {
  const { t } = useTranslation('editor');
  const spendFallback = useSpendFallback();
  const store = useGameDataOptional()?.worldOverview?.vrmStore;
  const pick = (next: VrmPick | undefined) =>
    spendFallback(i18n.t(($) => $.editor.entityFields.setAvatarStep), !!next && !!value.customPersona, () => onChange('vrmPick', next));
  const named = Object.entries(store ?? {}).map(([id, vrm]) => ({ value: vrmPickValue({ kind: 'world', id }), label: vrm.name || t(($) => $.editor.entityFields.unnamed) }));
  return <AvatarPickField entityId={value.id} addHint={named.length === 0 && <Hint><Trans t={t} i18nKey={($) => $.editor.entityFields.addAvatarsMedia} components={{ b: <b /> }} /></Hint>} named={named} stored={vrmPickValue(value.vrmPick)} onPick={pick} />;
};

/** A library entity's Avatar: none, the player's default, or one from the player's Avatar library. */
export const LibraryEntityVrmPickField = ({ value, onChange }: EntityFieldGroupProps) => {
  const { t } = useTranslation('editor');
  const [library, setLibrary] = useState<ModelMetadata[] | undefined>();
  const mounted = useMountedRef();
  const addBlock = useLibraryAddBlock();
  useEffect(() => {
    ModelStorageService.getModelMetadata()
      .then((models) => { if (mounted.current) setLibrary(models); })
      .catch(() => { /* An unreadable library offers None and User's Default only. */ });
  }, [mounted]);
  // A library Avatar saved from a Supporter Copy would ride into this entity's export, so it stays out of reach here.
  const named: { value: string; label: string; blockedReason?: string | null }[] = (library ?? []).map((model) => ({
    value: vrmPickValue({ kind: 'library', id: model.id }), label: model.name || t(($) => $.editor.entityFields.unnamed), blockedReason: addBlock(model),
  }));
  const stored = vrmPickValue(value.vrmPick);
  // Once the library is read, a library id it lacks keeps its own option, named as the link review names it.
  if (library && value.vrmPick?.kind === 'library' && !named.some((o) => o.value === stored)) {
    named.push({ value: stored, label: pickLabel(value.vrmPick, { world: new Map(), library: new Map() }) });
  }
  return <AvatarPickField entityId={value.id} addHint={library?.length === 0 && <Hint><Trans t={t} i18nKey={($) => $.editor.entityFields.addAvatarsLibrary} components={{ b: <b /> }} /></Hint>} named={named} stored={stored} onPick={(next) => onChange('vrmPick', next)} />;
};

/**
 * The Profile tab of both entity editors: the picture beside the short identity fields and its tags, then the
 * Persona mark, `locations` (see `LIBRARY_EDITOR_SHOWS.relationships`), the Avatar and the model at full width. The Stranger Name sits beside Name.
 * `columnsClassName` sets when the header splits into two columns, since each host's pane widens differently.
 */
export const EntityProfileFields = ({ columnsClassName, nameHandlers, locations, home, customPersonaEntityName, ...props }: EntityFieldGroupProps & {
  columnsClassName: string;
  nameHandlers?: RenameFieldHandlers;
  locations?: ReactNode;
  home: EntityHome;
  /** See {@link EntityPersonaField}. */
  customPersonaEntityName?: string;
}) => (
  <>
    <EntityImageWidget {...props} linked={home === 'world'}>
      <div className={`grid gap-4 ${columnsClassName}`}>
        <ImageGallery />
        <div className="space-y-4">
          <EntityIdentityFields {...props} nameHandlers={nameHandlers} home={home} />
          <ImageTags />
        </div>
      </div>
    </EntityImageWidget>
    <EntityPersonaField {...props} home={home} customPersonaEntityName={customPersonaEntityName} />
    {locations}
    {home === 'world' ? <EntityVrmPickField {...props} /> : <LibraryEntityVrmPickField {...props} />}
    <EntitySoundField {...props} home={home} />
    <EntityModelField {...props} />
  </>
);
