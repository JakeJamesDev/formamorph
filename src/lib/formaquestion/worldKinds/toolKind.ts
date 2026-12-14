import type { Tool } from '@/types';
import { facts, fenced, field, lines } from './pageText';
import type { FocusPlaces, WorldKind } from './worldKind';

function toolBody(tool: Tool): string {
  const { handler } = tool;
  const run = handler.kind === 'lookup'
    ? `**Looks Up:** ${handler.source} by ${handler.param}, ${handler.returns === 'full' ? 'full text' : 'summary'}`
    : handler.kind === 'template'
      ? `**Template:**\n${fenced(handler.body)}`
      : `**Script (${handler.timing ?? 'call'}):**\n${fenced(handler.code)}`;
  return lines(
    facts('World Tool', tool.offeredTo.length > 0 && `Offered To: ${tool.offeredTo.join(', ')}`, tool.callLimit !== undefined && `Call Limit: ${tool.callLimit}`),
    field('Description', tool.description),
    tool.params.length > 0 && `**Parameters:**\n${tool.params.map((param) => `- ${param.name} (${param.type}${param.required ? ', required' : ''}): ${param.description}`).join('\n')}`,
    run,
    field('Empty Result', tool.emptyResult),
  );
}

export const toolKind: WorldKind<FocusPlaces> = {
  name: 'Tool',
  tabs: [],
  focus: { noun: 'World Tool', ledgers: [], tabs: { 'worldEditor.tools': null, 'worldEditor.scripts': null } },
  pages: (page) => (page.world.tools ?? []).map((tool) => page.page('tool', { id: tool.id, name: tool.name, body: toolBody(tool) })),
  open: (id, editor) => {
    editor.showAdvanced();
    editor.select('tools', id);
  },
};
