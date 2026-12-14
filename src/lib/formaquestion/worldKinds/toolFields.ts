/** How a World Tool reads on its page: its parameters and one table per kind of handler. */
import { DEFAULT_REPLY } from '@/lib/tools/worldToolTurn';
import type { Tool, ToolHandler, ToolParam, ToolScriptHandler } from '@/types';
import { block, fact, rowText, UNTABBED, variantText, type PlainTable, type RowTable, type VariantTables } from './fieldTable';
import { fenced, field } from './pageText';
import { skip } from './skips';

const PARAM_FIELDS: RowTable<ToolParam> = {
  name: (param) => `- ${param.name} `,
  type: (param) => `(${param.type}${param.required ? ', required' : ''})`,
  required: { in: 'type' },
  description: (param) => (param.description.trim() ? `: ${param.description}` : undefined),
  options: (param) => (param.type === 'enum' && param.options.length ? `\n  - Allowed Values: ${param.options.join(', ')}` : undefined),
};

/** Reply and Stack Calls act only on a script that runs after its call. */
const armed = ({ timing = 'call' }: ToolScriptHandler): boolean => timing !== 'call';

// Each part brings its own separator.
const HANDLER_FIELDS: VariantTables<ToolHandler> = {
  lookup: {
    kind: () => '**Looks Up:** ',
    source: (handler) => handler.source,
    param: (handler) => ` by ${handler.param}`,
    returns: (handler) => `, ${handler.returns === 'full' ? 'full text' : 'summary'}`,
  },
  template: {
    kind: () => '**Template:**\n',
    body: (handler) => fenced(handler.body),
  },
  script: {
    kind: { in: 'timing' },
    timing: (handler) => `**Script (${handler.timing ?? 'call'}):**\n`,
    code: (handler) => fenced(handler.code),
    reply: (handler) => (armed(handler) ? `\n\n**Reply:** ${handler.reply?.trim() ? handler.reply : DEFAULT_REPLY}` : undefined),
    stack: (handler) => (armed(handler) ? `\n\n**Stack Calls:** ${handler.stack ? 'On' : 'Off'}` : undefined),
  },
};

export const TOOL_FIELDS: PlainTable<Tool> = {
  fields: {
    id: skip('An id'),
    name: 'title',
    offeredTo: fact(UNTABBED, 'Offered To', (tool) => tool.offeredTo.join(', ') || undefined),
    callLimit: fact(UNTABBED, 'Call Limit', (tool) => tool.callLimit),
    description: block(UNTABBED, (tool) => field('Description', tool.description)),
    params: block(UNTABBED, (tool, page) => (tool.params.length
      ? `**Parameters:**\n${tool.params.map((param) => rowText(PARAM_FIELDS, param, page, '')).join('\n')}`
      : undefined)),
    handler: block(UNTABBED, (tool, page) => variantText(HANDLER_FIELDS, tool.handler, page, '')),
    emptyResult: block(UNTABBED, (tool) => field('Empty Result', tool.emptyResult)),
    intents: skip('Formaquestion Tools only'),
  },
};
