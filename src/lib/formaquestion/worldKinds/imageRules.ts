/** The gallery pictures that carry a Visibility rule, one line each. */
import type { ClauseHost } from '@/lib/traitGates';
import type { GalleryLink, MediaList } from '@/types';
import type { PageContext } from './pageContext';
import { bullets } from './pageText';

/** A gallery picture's name, else its position. */
export const imageName = (link: GalleryLink, index: number, media: MediaList | undefined): string =>
  nameOf(link, media)?.trim() || `Image ${index + 1}`;

const nameOf = (link: GalleryLink, media: MediaList | undefined): string | undefined =>
  ('mediaId' in link ? media?.[link.mediaId]?.name : 'layered' in link ? link.layered.name : link.name);

/** `links` in gallery order; a picture with no name reads by its position. Variant rules stay on the Media List. */
export function imageRules(links: readonly GalleryLink[], host: ClauseHost, page: PageContext): string | undefined {
  const media = page.world.worldOverview?.mediaList;
  const ruled = links.flatMap((link, index) => (link.requires?.length
    ? [`${imageName(link, index, media)}: ${page.conditions.requirements(host, link.requires)}`]
    : []));
  const list = bullets(ruled);
  return list && `**Visibility Rules:**\n${list}`;
}
