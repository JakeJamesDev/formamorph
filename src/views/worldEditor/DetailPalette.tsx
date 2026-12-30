import { memo, useContext } from 'react';
import { useDerivedWorld } from '@/contexts/authoredWorldStore';
import PlaceholderPaletteBar from '@/components/prompt/PlaceholderPaletteBar';
import { useEditorMode } from '@/lib/editorMode';
import { cn } from '@/lib/utils';
import { PaletteScopeContext } from './editorParts';

/** One palette for the whole panel, the Placeholders tab included: a value is a chip field like any other,
 *  and the palette leaves out whatever would loop back into the value being edited. Over an entity's or
 *  book's panel its own scoped placeholders come first and read bare. `capped` rounds it to the card's corners. */
export function DetailPaletteBody({ capped = false }: { capped?: boolean }) {
  const placeholders = useDerivedWorld('allPlaceholders');
  const { advanced } = useEditorMode();
  const paletteScopeId = useContext(PaletteScopeContext);
  if (!advanced) return null;
  return (
    <PlaceholderPaletteBar
      placeholders={placeholders}
      scopeId={paletteScopeId}
      className={cn('mx-0 mb-0 shrink-0 px-3', capped && 'rounded-t-[calc(var(--radius)-1px)]')}
    />
  );
}
export const DetailPalette = memo(DetailPaletteBody);
