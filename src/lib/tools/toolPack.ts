import { i18n } from '@/i18n/instance';
import type { Tool, ToolEnabledMap } from '@/types';
import { assertReadable } from '@/lib/contentFormat';
import { isSmallKindFile, smallKindStamp } from '@/lib/smallKindFormat';
import { TOOL_NAME_MAX, isRecord, parseTool, sameToolName, toolNameProblem, userCanStore } from './toolValidation';

/** The shared Tool file. Import checks `format`; `appVersion` is the build that wrote it, for a person. */
export interface ToolPack {
  formamorphKind: 'toolPack';
  format: number;
  appVersion: string;
  tools: Tool[];
}

/** A pack of the player's own Tools. */
export function buildToolPack(tools: readonly Tool[], appVersion: string): ToolPack {
  return { ...smallKindStamp('toolPack', appVersion), tools: [...tools] };
}

/** Read a pack file. Throws on text that isn't a pack or is a newer one; a malformed Tool drops with a warning. */
export function parseToolPack(json: string, options: { help?: boolean } = {}): { tools: Tool[]; warnings: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error(i18n.t(($) => $.game.toolPack.notJson));
  }
  const notAPack = () => new Error(i18n.t(($) => $.game.toolPack.notAPack));
  if (!isRecord(parsed) || !isSmallKindFile('toolPack', parsed, typeof parsed.formamorphTools === 'number')) throw notAPack();
  assertReadable('toolPack', parsed);
  if (!Array.isArray(parsed.tools)) throw notAPack();
  return parseToolList(parsed.tools, options);
}

/** Read a list of untrusted Tools. A malformed Tool drops with a warning. */
export function parseToolList(list: readonly unknown[], options: { help?: boolean } = {}): { tools: Tool[]; warnings: string[] } {
  const tools: Tool[] = [];
  const warnings: string[] = [];
  for (const raw of list) {
    const result = parseTool(raw, options);
    if ('tool' in result) tools.push(result.tool);
    else {
      warnings.push(isRecord(raw) && typeof raw.name === 'string'
        ? i18n.t(($) => $.game.toolPack.skippedNamed, { name: raw.name, reason: result.error })
        : i18n.t(($) => $.game.toolPack.skippedUnnamed, { reason: result.error }));
    }
  }
  return { tools, warnings };
}

/**
 * Which imported Tools join the user Tools, each under a fresh id, and which names the list already holds.
 * A name among `reserved`, the caller's fixed functions, is skipped as a held one is.
 */
export function planToolImport(held: readonly Tool[], imported: readonly Tool[], mintId: () => string, reserved: readonly string[] = []): {
  added: Tool[];
  skipped: string[];
  hasScript: boolean;
} {
  const added: Tool[] = [];
  const skipped: string[] = [];
  for (const tool of imported) {
    if (toolNameProblem(tool.name, [...held, ...added], { reserved })) skipped.push(tool.name);
    else added.push({ ...tool, id: mintId() });
  }
  return { added, skipped, hasScript: added.some((t) => t.handler.kind === 'script') };
}

/** Shown when a preset import adds a Script Tool. */
export const presetScriptToolWarning = (): string => i18n.t(($) => $.game.toolPack.presetScriptTool);

/**
 * How a shared preset's embedded Tools join `held`. An unknown name is added under a fresh id; a known name keeps the
 * local Tool. `enabled` switches on whichever Tool each name resolves to.
 */
export function planPresetTools(held: readonly Tool[], embedded: readonly Tool[], mintId: () => string): {
  added: Tool[];
  enabled: ToolEnabledMap;
  hasScript: boolean;
} {
  const added: Tool[] = [];
  const enabled: ToolEnabledMap = {};
  for (const tool of embedded) {
    const local = [...held, ...added].find((t) => sameToolName(t.name, tool.name));
    const target = local ?? { ...tool, id: mintId() };
    if (!local) added.push(target);
    enabled[target.id] = true;
  }
  return { added, enabled, hasScript: added.some((t) => t.handler.kind === 'script') };
}

// eslint-disable-next-line no-restricted-syntax -- an id suffix
const COPY_SUFFIX = '_copy';

/** A copy of `tool` as a new user Tool, named `<name>_copy` (numbered when taken among `held` or `reserved`) so it saves.
 *  Null when a user Tool can't store its handler. */
export function copyTool(tool: Tool, held: readonly Tool[], id: string, reserved: readonly string[] = []): Tool | null {
  if (!userCanStore(tool.handler)) return null;
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? COPY_SUFFIX : `${COPY_SUFFIX}_${n}`;
    const name = tool.name.slice(0, TOOL_NAME_MAX - suffix.length) + suffix;
    if (!toolNameProblem(name, held, { reserved })) return { ...structuredClone(tool), id, name };
  }
}
