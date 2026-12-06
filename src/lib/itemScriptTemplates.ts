/**
 * The bundled item script templates. `self` is the item and `instance` the Item Instance the event happened to,
 * so each one reads the event from `args`. None returns a value.
 */
import { i18n } from '@/i18n/instance';
import type { CodeTemplate } from './statCodeTemplates';

export const ITEM_SCRIPT_TEMPLATES: readonly CodeTemplate[] = [
  {
    id: 'builtin-item-gift-raises-stat',
    kind: 'itemScript',
    // eslint-disable-next-line no-restricted-syntax -- timing id
    timings: ['gained'],
    get name() { return i18n.t(($) => $.game.itemScriptTemplates.giftRaisesStat.name); },
    get description() { return i18n.t(($) => $.game.itemScriptTemplates.giftRaisesStat.description); },
    // The stat name is in a template literal in the generated code, so an apostrophe or quote in it is safe.
    // eslint-disable-next-line no-restricted-syntax -- script code
    code: `if (args.from !== persona || args.purchase || args.by === 'script') return;
const stat = owner.stats && owner.stats[\`{{stat:text=Affection}}\`];
if (stat) stat.value += {{amount:number=1}};`,
  },
];
