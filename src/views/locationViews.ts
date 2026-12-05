import { List, Map as MapIcon } from 'lucide-react';

import { i18n } from '@/i18n/instance';

/** The Locations tab's two views of one world: the tree that edits a location's fields, and the canvas that
 *  shows how the world connects. Exported as data so the view switch and the dev-router agree on the pair. */
export const LOCATION_VIEWS = [
  { value: 'list', get label() { return i18n.t(($) => $.game.editorTabs.locationViews.list); }, icon: List },
  { value: 'canvas', get label() { return i18n.t(($) => $.game.editorTabs.locationViews.canvas); }, icon: MapIcon },
] as const;

export type LocationView = (typeof LOCATION_VIEWS)[number]['value'];
