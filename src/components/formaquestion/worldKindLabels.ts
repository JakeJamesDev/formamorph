import { i18n } from '@/i18n/instance';
import type { WorldItemKind } from '@/lib/formaquestion/helpWorldSource';

/** A world item kind as the player reads it under an answer; the kind registry keeps the prompt's English. */
export function worldKindLabel(kind: WorldItemKind): string {
  switch (kind) {
    case 'entity': return i18n.t(($) => $.help.worldKinds.entity);
    case 'location': return i18n.t(($) => $.help.worldKinds.location);
    case 'item': return i18n.t(($) => $.help.worldKinds.item);
    case 'effect': return i18n.t(($) => $.help.worldKinds.effect);
    case 'skill': return i18n.t(($) => $.help.worldKinds.skill);
    case 'trait': return i18n.t(($) => $.help.worldKinds.trait);
    case 'stat': return i18n.t(($) => $.help.worldKinds.stat);
    case 'script': return i18n.t(($) => $.help.worldKinds.script);
    case 'tool': return i18n.t(($) => $.help.worldKinds.tool);
    case 'dictionary': return i18n.t(($) => $.help.worldKinds.dictionary);
    case 'book': return i18n.t(($) => $.help.worldKinds.book);
    case 'prompt': return i18n.t(($) => $.help.worldKinds.prompt);
    case 'option': return i18n.t(($) => $.help.worldKinds.option);
    case 'details': return i18n.t(($) => $.help.worldKinds.details);
    case 'equipment': return i18n.t(($) => $.help.worldKinds.equipment);
    case 'placeholder': return i18n.t(($) => $.help.worldKinds.placeholder);
  }
}
