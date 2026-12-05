import {
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
} from '@/components/ui/context-menu';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import type { AvatarThumbnailSource, ModelMetadata } from '@/types';

const sourceLabels: { source: AvatarThumbnailSource; readonly label: string }[] = [
  { source: 'file', get label() { return i18n.t(($) => $.game.library.thumbnailFromFile); } },
  { source: 'generated', get label() { return i18n.t(($) => $.game.library.thumbnailGenerated); } },
];

/** The Avatar tile menu's Thumbnail choice. Renders nothing when the file has no embedded image. */
export function AvatarThumbnailMenuItems({ model, onChange }: {
  model: Pick<ModelMetadata, 'hasFileThumbnail' | 'thumbnailSource'>;
  onChange: (source: AvatarThumbnailSource) => void;
}) {
  const { t } = useTranslation('game');
  if (!model.hasFileThumbnail) return null;
  const active = model.thumbnailSource ?? 'file';
  return (
    <>
      <ContextMenuSeparator />
      <ContextMenuLabel>{t(($) => $.game.library.thumbnail)}</ContextMenuLabel>
      <ContextMenuRadioGroup
        value={active}
        onValueChange={(value) => {
          const picked = sourceLabels.find(({ source }) => source === value)?.source;
          if (picked && picked !== active) onChange(picked);
        }}
      >
        {/* The shared radio item takes its checked state explicitly. */}
        {sourceLabels.map(({ source, label }) => (
          <ContextMenuRadioItem key={source} value={source} checked={active === source}>
            {label}
          </ContextMenuRadioItem>
        ))}
      </ContextMenuRadioGroup>
      <ContextMenuSeparator />
    </>
  );
}
