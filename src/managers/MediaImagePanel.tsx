import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Meta } from '@/components/ui/typography';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { ImageRuleEditor, LOCATION_RULE_HOST, useEntityRuleHost } from '@/components/editor/ImageRuleCog';
import { useAuthoredWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { formatMediaBytes, mediaParentKey, totalBytes, type MediaItem, type MediaParent } from '@/lib/mediaIndex';
import { mediaParentSpec } from '@/lib/mediaParents';
import ModelStorageService from '@/services/ModelStorageService';
import type { Entity, Placeholder, Requirement } from '@/types';
import { EntityImageWidget } from './EntityFields';
import { ImageGallery, ImageTags } from './ImageTagsField';
import { LocationImageField } from './LocationImageField';
import { MapBackgroundField } from './MapBackgroundField';
import { useMapBackground } from './useMapBackground';
import { MediaActionRow } from './MediaActionRow';
import { GoToButton, MediaFacts } from './MediaPanels';
import { useMediaItemActions } from './useMediaItemActions';

/** A library Avatar's name, read once the panel shows an entity that picks one. */
function useLibraryAvatarName(id: string | undefined): string | undefined {
  const [read, setRead] = useState<{ id: string; name?: string }>();
  useEffect(() => {
    if (!id) return;
    // A later id or an unmount drops this read.
    let current = true;
    ModelStorageService.getModelMetadata()
      .then((models) => { if (current) setRead({ id, name: models.find((m) => m.id === id)?.name }); })
      .catch(() => { /* An unreadable library leaves the name out. */ });
    return () => { current = false; };
  }, [id]);
  return read && read.id === id ? read.name : undefined;
}

/** The Avatar an entity picks: a world Avatar links to its card; a library Avatar shows its name. */
function PickedAvatar({ entity, avatar, onSelect }: {
  entity: Entity;
  avatar?: MediaItem;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation('editor');
  const pick = entity.vrmPick;
  const libraryName = useLibraryAvatarName(pick?.kind === 'library' ? pick.id : undefined);
  const shown = avatar
    ? <Button variant="link" size="sm" className="h-auto p-0 text-meta" onClick={() => onSelect(avatar.id)}>{avatar.slot}</Button>
    : libraryName && <>{libraryName}</>;
  if (!shown) return null;
  return (
    <Meta className="flex items-center gap-1">
      <Trans t={t} i18nKey={($) => $.editor.mediaImagePanel.pickedAvatar} components={{ avatar: shown }} />
    </Meta>
  );
}

/**
 * One entity's, location's or the Map Background's images: the gallery frames one, and the framed image's size, actions and
 * Visibility rule editor sit below it. `framed` past the last image is the add tile's empty slot.
 */
export function MediaImagePanel({ parent, images, framed, onFrame, avatar, placeholders, onGoTo, onSelect }: {
  parent: MediaParent;
  /** The parent's images in gallery order. */
  images: MediaItem[];
  framed: number;
  onFrame: (index: number) => void;
  /** The world Avatar the entity picks. */
  avatar?: MediaItem;
  placeholders: Placeholder[];
  onGoTo: (parent: MediaParent) => void;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation('editor');
  const entities = useAuthoredWorld('entities');
  const locations = useAuthoredWorld('locations');
  const worldOverview = useAuthoredWorld('worldOverview');
  const { editEntity, updateLocation, updateWorldOverview, addMedia } = useWorldActions();
  const map = useMapBackground({ worldOverview, updateWorldOverview, addMedia, locations });
  const isMap = parent.kind === 'map';
  const { setRules } = useMediaItemActions();
  const entity = parent.kind === 'entity' ? entities.find((e) => e.id === parent.id) : undefined;
  const location = parent.kind === 'location' ? locations.find((l) => l.id === parent.id) : undefined;
  const item = images[framed];

  const editField = (field: string, value: unknown) => {
    if (entity) editEntity(entity.id, (e) => ({ ...e, [field]: value }));
  };
  const setRule = (requirements: Requirement[]) => { if (item) setRules(item, requirements); };
  const entityHost = useEntityRuleHost(entity?.id);
  const hostKind = mediaParentSpec(parent.kind).ruleHost;
  const ruleHost = hostKind === 'location' ? LOCATION_RULE_HOST : hostKind === 'entity' ? entityHost : undefined;

  return (
    <div className="space-y-4" data-media-panel={item?.id ?? ''} data-media-image-panel={mediaParentKey(parent)}>
      <div className="space-y-1">
        <ListDetailFirstRow align="center">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="min-w-0 truncate text-title font-semibold"><PlaceholderText text={parent.name} placeholders={placeholders} /></h2>
            <Meta className="tabular-nums">
              {t(($) => $.editor.mediaImagePanel.imagesSize, { count: images.length, size: formatMediaBytes(totalBytes(images)) })}
            </Meta>
            <span className="ml-auto"><GoToButton parent={parent} placeholders={placeholders} onGoTo={onGoTo} /></span>
          </div>
        </ListDetailFirstRow>
        {entity && <PickedAvatar entity={entity} avatar={avatar} onSelect={onSelect} />}
      </div>

      {entity && (
        <EntityImageWidget
          value={entity}
          onChange={editField}
          placeholders={placeholders}
          ownerId={entity.id}
          imageId={`media-entity-image-${entity.id}`}
          linked
          frame={{ framed, onFramedChange: onFrame, ruleCog: false, editLayers: false }}
        >
          <ImageGallery tagsSlot={<ImageTags />} />
        </EntityImageWidget>
      )}
      {location && (
        <LocationImageField
          location={location}
          onChange={(field, value) => updateLocation({ ...location, [field]: value })}
          placeholders={placeholders}
          imageId={`media-location-image-${location.id}`}
          frame={{ framed, onFramedChange: onFrame, ruleCog: false, editLayers: false }}
        />
      )}

      {isMap && (
        <MapBackgroundField
          overview={worldOverview}
          onImagesChange={(list) => void map.setImages(list)}
          placeholders={placeholders}
          frame={{ framed, onFramedChange: onFrame, ruleCog: false, editLayers: false }}
        />
      )}

      {item && (
        <div className="space-y-3" data-media-framed={item.id}>
          <MediaFacts item={item}>
            <span className="font-medium text-foreground">{item.slot}</span>
            <span aria-hidden>·</span>
          </MediaFacts>
          {/* The gallery's slot owns Import, Choose and removal (Q45). */}
          <MediaActionRow item={item} placeholders={placeholders} />
          {ruleHost && item.galleryIndex !== undefined && <ImageRuleEditor host={ruleHost} requirements={item.rules ?? []} onChange={setRule} />}
        </div>
      )}
    </div>
  );
}
