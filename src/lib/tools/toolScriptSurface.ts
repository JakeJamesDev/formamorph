/**
 * What a user Tool script can reach, as the code editor reads it: a world script's surface without writes (Q24),
 * with `args` typed from the Tool's parameters. It describes the read-only run in `statCodeExecutor`; it never
 * widens it.
 */
import { i18n } from '@/i18n/instance';
import type { ToolParam } from '@/types';
import { closeSentence, isMethodEntry, type CodeSurface, type SurfaceEntry } from '@/lib/codeSurface';
import { TOOL_GUIDE_LINKS } from '@/lib/codeGuideLinks';
import { CLOCK_MEMBERS, LOCATION_MEMBERS, WORLD_SCRIPT_SURFACE } from '@/lib/statCodeSurface';
import { listOptions, namedParams } from './toolDraft';

const shapeOf = (entries: readonly SurfaceEntry[]) => `{ ${entries.map((entry) => entry.name).join(', ')} }`;

// eslint-disable-next-line no-restricted-syntax -- JavaScript type names, as code shows them
const TYPE_DETAIL: Record<Exclude<ToolParam['type'], 'enum'>, string> = { string: 'string', number: 'number', boolean: 'boolean' };

/** One parameter as a member of `args`. */
export function argEntry(param: ToolParam): SurfaceEntry {
  const detail = param.type === 'enum'
    // eslint-disable-next-line i18next/no-literal-string -- a JavaScript type name, as code shows it
    ? listOptions(param).map((o) => JSON.stringify(o)).join(' | ') || 'string'
    : TYPE_DETAIL[param.type];
  const described = param.description.trim() || argPassedInfo();
  // Two whole sentences: the author's description, then whether the argument can be absent.
  return { name: param.name, detail, info: param.required ? described : `${closeSentence(described)} ${i18n.t(($) => $.game.toolScriptSurface.absentWhenLeftOut)}` };
}

/** The script globals a user Tool reads, in the order an author meets them (spec: Surface). */
/* eslint-disable no-restricted-syntax -- script global names */
const USER_TOOL_GLOBALS = [
  'stats', 'clock', 'turn', 'opening', 'locations', 'location', 'memories', 'notes', 'placeholders', 'traits', 'entities', 'persona', 'dictionaries', 'items', 'currencies', 'effects', 'options', 'world', 'console',
];
/* eslint-enable no-restricted-syntax */

const fieldsOnly = (entries: readonly SurfaceEntry[]) => entries.filter((entry) => !isMethodEntry(entry));

/** A world script's global as a user Tool reads it, where its wording names a write or a place it doesn't have. */
const USER_TOOL_GLOBAL: Readonly<Record<string, Partial<SurfaceEntry>>> = {
  stats: { get info() { return i18n.t(($) => $.game.toolScriptSurface.globals.stats); } },
  clock: { detail: shapeOf(fieldsOnly(CLOCK_MEMBERS)), get info() { return i18n.t(($) => $.game.toolScriptSurface.globals.clock); } },
  turn: { get info() { return i18n.t(($) => $.game.toolScriptSurface.globals.turn); } },
  location: { detail: shapeOf(fieldsOnly(LOCATION_MEMBERS)), get info() { return i18n.t(($) => $.game.toolScriptSurface.globals.location); } },
  memories: { get info() { return i18n.t(($) => $.game.toolScriptSurface.globals.memories); } },
  notes: { get info() { return i18n.t(($) => $.game.toolScriptSurface.globals.notes); } },
  items: { get info() { return i18n.t(($) => $.game.toolScriptSurface.globals.items); } },
  effects: { get info() { return i18n.t(($) => $.game.toolScriptSurface.globals.effects); } },
  currencies: { get info() { return i18n.t(($) => $.game.toolScriptSurface.globals.currencies); } },
  options: {
    access: 'readOnly',
    get info() { return i18n.t(($) => $.game.toolScriptSurface.globals.options); },
  },
};

export const argsInfo = (): string => i18n.t(($) => $.game.toolScriptSurface.argsInfo);
export const toolMissingReturn = (): string => i18n.t(($) => $.game.toolScriptSurface.missingReturn);
export const argPassedInfo = (): string => i18n.t(($) => $.game.toolScriptSurface.argPassed);

/** The new form of each `world` and `scene` read, for the mark on one that load left as written (Q51). */
const RETIRED_READS: CodeSurface['retired'] = {
  world: {
    get entities() { return i18n.t(($) => $.game.toolScriptSurface.retired.entities); },
    get locations() { return i18n.t(($) => $.game.toolScriptSurface.retired.locations); },
    get dictionary() { return i18n.t(($) => $.game.toolScriptSurface.retired.dictionaries); },
  },
  scene: {
    get location() { return i18n.t(($) => $.game.toolScriptSurface.retired.location); },
    get time() { return i18n.t(($) => $.game.toolScriptSurface.retired.clock); },
    get stats() { return i18n.t(($) => $.game.toolScriptSurface.retired.stats); },
    get traits() { return i18n.t(($) => $.game.toolScriptSurface.retired.traits); },
    get persona() { return i18n.t(($) => $.game.toolScriptSurface.retired.personaName); },
    get present() { return i18n.t(($) => $.game.toolScriptSurface.retired.present); },
    get inScene() { return i18n.t(($) => $.game.toolScriptSurface.retired.inScene); },
    get notes() { return i18n.t(($) => $.game.toolScriptSurface.retired.notes); },
  },
};

/** The surface of a script for a user Tool with `params`. */
export function toolScriptSurface(params: readonly ToolParam[]): CodeSurface {
  const argEntries = namedParams(params).map(argEntry);
  const globals = USER_TOOL_GLOBALS.flatMap((name) => {
    const entry = WORLD_SCRIPT_SURFACE.globals.find((global) => global.name === name);
    return entry ? [{ ...entry, ...USER_TOOL_GLOBAL[name] }] : [];
  });
  return {
    ...WORLD_SCRIPT_SURFACE,
    kind: 'tool',
    // eslint-disable-next-line i18next/no-literal-string -- a noun the code checker puts in its own sentence; its owner turns it into a kind
    label: 'a Tool script',
    /* eslint-disable i18next/no-literal-string -- script names and access ids */
    globals: [{ name: 'args', detail: shapeOf(argEntries), info: argsInfo(), access: 'readOnly' }, ...globals],
    members: new Map([...WORLD_SCRIPT_SURFACE.members, ['args', argEntries.map((entry) => ({ ...entry, access: 'readOnly' as const }))]]),
    /* eslint-enable i18next/no-literal-string */
    missingReturn: toolMissingReturn(),
    readOnly: true,
    guide: TOOL_GUIDE_LINKS,
    retired: RETIRED_READS,
  };
}
