import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { Label } from "@/components/ui/label";
import { TokenAutocomplete } from "@/components/TokenAutocomplete";
import { useDanbooruTags } from "@/lib/useDanbooruTags";
import { LinkedImageUpload, useSinglePlacement } from './MediaPicker';
import { coverSubject, storedCover } from '@/lib/mediaImages';
import { MediaSoundSlot } from './MediaSoundSlot';
import { musicSubject, storedMusic } from '@/lib/mediaSounds';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { IMAGE_CAPS } from '../lib/imageOptim';
import { GenerateImageButton } from '../components/GenerateImageButton';
import { useEditorMode } from '@/lib/editorMode';
import { worldStartPersona } from '@/lib/personaPick';
import { customPersonaEntity } from '@/lib/blueprints';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { WorldWeatherFields } from './WorldWeatherFields';

/** The ⓘ behind Starting Persona. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const startPersonaInfo = (): string => i18n.t(($) => $.editor.worldOverviewManager.startPersonaInfo);

// eslint-disable-next-line no-restricted-syntax -- Select sentinel value, not text
const PLAYER_DEFAULT = 'default';
// eslint-disable-next-line no-restricted-syntax -- Select sentinel value, not text
const NONE = 'none';

/** The persona a new player starts on. Advanced only; the player's default writes no field. */
const StartPersonaField = () => {
  const { t } = useTranslation('editor');
  const worldOverview = useAuthoredWorld('worldOverview');
  const entities = useAuthoredWorld('entities');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { updateWorldOverview } = useWorldActions();
  const start = worldStartPersona(worldOverview);
  const personas = useMemo(() => entities.filter((entity) => entity.persona === true), [entities]);
  const custom = useMemo(() => customPersonaEntity(entities), [entities]);

  const options = useMemo(() => [
    { value: PLAYER_DEFAULT, label: t(($) => $.editor.worldOverviewManager.playersDefault) },
    {
      value: NONE,
      label: custom ? custom.name || t(($) => $.editor.worldOverviewManager.customPersona) : t(($) => $.editor.worldOverviewManager.none),
    },
    ...personas.map((entity) => ({ value: entity.id, label: entity.name || t(($) => $.editor.worldOverviewManager.unnamed) })),
  ], [custom, personas, t]);
  // A stale pick reads as the player's default.
  const stored = start?.source === 'world' ? start.entityId : start ? NONE : PLAYER_DEFAULT;
  const selected = options.some((o) => o.value === stored) ? stored : PLAYER_DEFAULT;
  const writeStart = (v: string) => updateWorldOverview({
    startPersona: v === PLAYER_DEFAULT ? undefined : v === NONE ? { source: 'none' } : { source: 'world', entityId: v },
  });

  return (
    <div className="space-y-2" {...fieldFrame('startPersona')}>
      <InfoLabel htmlFor="start-persona" field={t(($) => $.editor.worldOverviewManager.startPersona)} info={startPersonaInfo()} />
      <Select value={selected} onValueChange={writeStart}>
        <SelectTrigger id="start-persona" className="w-64 max-w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}><PlaceholderText text={o.label} placeholders={placeholders} /></SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

const WorldOverviewManager = () => {
  const { t } = useTranslation('editor');
  const worldOverview = useAuthoredWorld('worldOverview');
  const { updateWorldOverview } = useWorldActions();
  const placeCover = useSinglePlacement(coverSubject());
  const { advanced } = useEditorMode();
  const tagOptions = useDanbooruTags();

  return (
    // The listing fields first, then the music: the library card's name, author, tags and image read as one block.
    <div className="space-y-4">
      <div
        className="space-y-2"
        data-tour-anchor="world-name"
        // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
        {...fieldFrame('name')}
      >
        <Label htmlFor="worldName">{t(($) => $.editor.worldOverviewManager.worldName)}</Label>
        <WorldInput
          id="worldName"
          value={worldOverview.name}
          onChange={(e) => updateWorldOverview({ name: e.target.value })}
        />
      </div>
      <div
        className="space-y-2"
        // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
        {...fieldFrame('author')}
      >
        <Label htmlFor="worldAuthor">{t(($) => $.editor.worldOverviewManager.author)}</Label>
        <WorldInput
          id="worldAuthor"
          value={worldOverview.author}
          onChange={(e) => updateWorldOverview({ author: e.target.value })}
        />
      </div>
      <div className="space-y-2">
        <Label>{t(($) => $.editor.worldOverviewManager.tags)}</Label>
        <TokenAutocomplete
          values={worldOverview.tags || []}
          onChange={(tags) => updateWorldOverview({ tags })}
          options={tagOptions}
          preserveOrder
          reorderable
          editable
          placeholder={t(($) => $.editor.worldOverviewManager.addTags)}
        />
      </div>
      <div className="space-y-2" data-tour-anchor="world-thumbnail" {...targetAttribute('worldEditor.overview', 'thumbnail')}>
        <Label htmlFor="image-upload-thumbnail">{t(($) => $.editor.worldOverviewManager.thumbnail)}</Label>
        {/* The frame and its Generate button share one box, so the button is as wide as the picture it
            makes rather than centered under it. */}
        <div className="mx-auto w-full max-w-[400px] space-y-2">
          <LinkedImageUpload
            id="thumbnail"
            value={worldOverview.thumbnail}
            subject={coverSubject()}
            onChange={(link) => updateWorldOverview({ thumbnail: storedCover(link) })}
            cap={IMAGE_CAPS.thumbnail}
            objectFit="cover"
            previewClassName="w-full aspect-video relative rounded-md"
          />
          <GenerateImageButton
            subject={{ description: worldOverview.description || worldOverview.systemPrompt || '', kind: 'world' }}
            cap={IMAGE_CAPS.thumbnail}
            onChange={(v) => placeCover(v, undefined, (link) => updateWorldOverview({ thumbnail: storedCover(link) }))}
            className="w-full"
          />
        </div>
      </div>
      {advanced && <StartPersonaField />}
      <WorldWeatherFields />
      <div className="space-y-2" {...targetAttribute('worldEditor.overview', 'background-music')}>
        <Label htmlFor="sound-import-world-bgm">{t(($) => $.editor.worldOverviewManager.backgroundMusic)}</Label>
        <MediaSoundSlot
          id="world-bgm"
          value={worldOverview.bgm}
          subject={musicSubject()}
          onChange={(next) => updateWorldOverview({ bgm: storedMusic(next) })}
        />
      </div>
    </div>
  );
};

export default WorldOverviewManager;
