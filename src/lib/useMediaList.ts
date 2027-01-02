import { useAuthoredWorldOptional } from '@/contexts/authoredWorldStore';
import type { MediaList } from '@/types';

/** The open world's Media List, which gallery links resolve through; none outside a world. */
export const useMediaList = (): MediaList | undefined => useAuthoredWorldOptional('worldOverview')?.mediaList;
