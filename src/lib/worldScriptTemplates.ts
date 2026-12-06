/**
 * The bundled world script templates. A world script has no stat or trait of its own, so `self` and `owner`
 * are empty and each one names what it reads and writes through slots. None returns a value.
 */
import { i18n } from '@/i18n/instance';
import type { CodeTemplate } from './statCodeTemplates';

/* eslint-disable no-restricted-syntax -- template ids and timing ids; names and descriptions are in the catalog */
export const WORLD_SCRIPT_TEMPLATES: readonly CodeTemplate[] = [
  {
    id: 'builtin-world-opening-location',
    kind: 'worldScript',
    timings: ['start'],
    get name() { return i18n.t(($) => $.game.worldScriptTemplates.openingLocation.name); },
    get description() { return i18n.t(($) => $.game.worldScriptTemplates.openingLocation.description); },
    code: 'location.move({{place:location}});',
  },
  {
    id: 'builtin-world-time-while-trait',
    kind: 'worldScript',
    timings: ['before', 'after'],
    get name() { return i18n.t(($) => $.game.worldScriptTemplates.timeWhileTrait.name); },
    get description() { return i18n.t(($) => $.game.worldScriptTemplates.timeWhileTrait.description); },
    code: `if (traits[{{trait:trait}}].enabled) clock.advance({{minutes:number=30}});`,
  },
  {
    id: 'builtin-world-leave-when-empty',
    kind: 'worldScript',
    timings: ['after'],
    get name() { return i18n.t(($) => $.game.worldScriptTemplates.leaveWhenEmpty.name); },
    get description() { return i18n.t(($) => $.game.worldScriptTemplates.leaveWhenEmpty.description); },
    code: `const stat = stats[{{stat:stat}}];
if (stat.value <= stat.min) location.move({{place:location}});`,
  },
  {
    id: 'builtin-world-placeholder-by-daypart',
    kind: 'worldScript',
    timings: ['before', 'start'],
    get name() { return i18n.t(($) => $.game.worldScriptTemplates.placeholderByDaypart.name); },
    get description() { return i18n.t(($) => $.game.worldScriptTemplates.placeholderByDaypart.description); },
    code: `const target = placeholders[{{placeholder:placeholder}}];
const value = target.values[{{position:number=1}} - 1];
if (clock.daypart === {{when:daypart=night}} && value !== undefined) target.pin(value);`,
  },
  {
    id: 'builtin-world-memory-on-trait',
    kind: 'worldScript',
    timings: ['switch'],
    get name() { return i18n.t(($) => $.game.worldScriptTemplates.memoryOnTrait.name); },
    get description() { return i18n.t(($) => $.game.worldScriptTemplates.memoryOnTrait.description); },
    // The line is in a template literal in the generated code, so an apostrophe or quote in it is safe.
    code: `if (trait.name !== {{trait:trait}} || !trait.enabled) return;
memories.pin(\`{{line:text=A change took hold.}}\`);`,
  },
  {
    id: 'builtin-world-diary-on-trait',
    kind: 'worldScript',
    timings: ['switch'],
    get name() { return i18n.t(($) => $.game.worldScriptTemplates.diaryOnTrait.name); },
    get description() { return i18n.t(($) => $.game.worldScriptTemplates.diaryOnTrait.description); },
    code: `if (trait.name !== {{trait:trait}} || !trait.enabled) return;
entities[{{entity:entity}}].diary(\`{{line:text=Something changed today.}}\`);`,
  },
  {
    id: 'builtin-world-replace-word',
    kind: 'worldScript',
    timings: ['output'],
    get name() { return i18n.t(($) => $.game.worldScriptTemplates.replaceWord.name); },
    get description() { return i18n.t(($) => $.game.worldScriptTemplates.replaceWord.description); },
    // The word is in a template literal in the generated code, so an apostrophe or quote in it is safe.
    code: `narration.sentence = narration.sentence.split(\`{{word:text=door}}\`).join(\`{{replacement:text=[redacted]}}\`);`,
  },
  {
    id: 'builtin-world-entity-follows-stat',
    kind: 'worldScript',
    timings: ['before', 'after'],
    get name() { return i18n.t(($) => $.game.worldScriptTemplates.entityFollowsStat.name); },
    get description() { return i18n.t(($) => $.game.worldScriptTemplates.entityFollowsStat.description); },
    code: `entities[{{who:entity}}].stats[{{target:stat(who)}}].value = stats[{{source:stat}}].value;`,
  },
];
/* eslint-enable no-restricted-syntax */
