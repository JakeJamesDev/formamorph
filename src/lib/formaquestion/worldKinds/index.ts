/** The kind registry: every kind of world item, in pick-list order. A new kind fails typecheck until it has its record. */
import type { WorldItemKind } from '../helpWorldSource';
import { bookKind } from './bookKind';
import { dictionaryKind } from './dictionaryKind';
import { effectKind } from './effectKind';
import { entityKind } from './entityKind';
import { equipmentKind } from './equipmentKind';
import { itemKind } from './itemKind';
import { locationKind } from './locationKind';
import { optionKind } from './optionKind';
import { placeholderKind } from './placeholderKind';
import { promptKind } from './promptKind';
import { scriptKind } from './scriptKind';
import { skillKind } from './skillKind';
import { statKind } from './statKind';
import { toolKind } from './toolKind';
import { traitKind } from './traitKind';
import { worldDetailsKind } from './worldDetailsKind';
import type { FocusPlaces, WorldKind } from './worldKind';

export const WORLD_KINDS: { [K in WorldItemKind]: WorldKind<FocusPlaces> } = {
  entity: entityKind,
  location: locationKind,
  item: itemKind,
  effect: effectKind,
  skill: skillKind,
  placeholder: placeholderKind,
  trait: traitKind,
  option: optionKind,
  stat: statKind,
  script: scriptKind,
  tool: toolKind,
  book: bookKind,
  dictionary: dictionaryKind,
  prompt: promptKind,
  details: worldDetailsKind,
  equipment: equipmentKind,
};
