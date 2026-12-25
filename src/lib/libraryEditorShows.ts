/**
 * The fields a world has a control for and a library editor may not. The library editors read these marks, and so
 * do Formaquestion's library pages, so a page holds only what its editor shows. Hidden tabs have their own mark,
 * `worldOnly` on the tab definition.
 */
import type { PersonaRole } from '@/lib/customPersona';

export type LibraryEditorField = 'strangerName' | 'strangerDescription' | 'relationships' | 'bookEnabled';

export const LIBRARY_EDITOR_SHOWS: Record<LibraryEditorField, boolean> = {
  strangerName: false,
  strangerDescription: false,
  relationships: false,
  bookEnabled: false,
};

/** The Persona roles a library editor offers. A library entity can carry a world's role; neither editor nor page shows it. */
// eslint-disable-next-line no-restricted-syntax -- role ids
export const LIBRARY_PERSONA_ROLES = ['cast', 'playable'] as const satisfies readonly PersonaRole[];
