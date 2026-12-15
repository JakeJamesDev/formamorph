/** Asks one open-item case the way the app does, with its screen, its open item and its world. */
import { stripReasoningLive } from '@/lib/aiResponse';
import { bundledDocsIndex } from '@/lib/docs/bundledDocsIndex';
import { readMarker } from '@/lib/formaquestion/generalKnowledge';
import { HELP_PICK_SYSTEM_PROMPT } from '@/lib/formaquestion/helpPrompt';
import { askHelp } from '@/lib/formaquestion/helpSession';
import { DEFAULT_HELP_SETTINGS } from '@/lib/formaquestion/helpSettings';
import type { HelpTrace } from '@/lib/formaquestion/helpTrace';
import type { OpenWorld } from '@/lib/formaquestion/helpWorld';
import { libraryWorldOf, type LibraryItem } from '@/lib/formaquestion/libraryWorld';
import { toLibraryItem } from '@/lib/librarySources';
import { allPlaceholders } from '@/lib/placeholderHomes';
import type { World } from '@/types';
import { emptyToolSnapshot } from '@/lib/tools/toolSnapshot';
import { noUsage, probeSnapshot, sessionFetch, type ProbeTarget } from './help-probe-shared';
import type { AnswerBody } from './world-question-control';
import { focusOf, openCaseWorld, surfaceOf, type OpenCase } from './world-question-open-cases';

/** The library item a library editor case has open: the world's copy saved to the library, under its world id. */
function libraryItemOf(c: OpenCase, world: World): LibraryItem {
  const available = allPlaceholders(world);
  if (c.editor === 'entityEditor') {
    const entity = world.entities.find(({ id }) => id === c.open?.id)!;
    return { kind: 'entity', entity: { ...toLibraryItem(entity, available, world.locations), id: entity.id } };
  }
  const book = world.dictionaries.find(({ entries }) => entries.some(({ id }) => id === c.open?.id))!;
  return { kind: 'dictionary', book: { ...toLibraryItem(book, available), id: book.id } };
}

/** The world the app has open for the case: the World Editor's world, or a library editor's one-item world. */
function openWorldOf(c: OpenCase): OpenWorld {
  const world = openCaseWorld(c.world);
  if (c.editor === 'worldEditor') return { lean: 'editor', snapshot: emptyToolSnapshot, authored: () => world, world: () => world };
  const library = libraryWorldOf(libraryItemOf(c, world));
  return { lean: 'editor', library: true, snapshot: emptyToolSnapshot, authored: () => library, world: () => library };
}

const isPick = (body: AnswerBody) => String(body.messages[0]?.content).startsWith(HELP_PICK_SYSTEM_PROMPT);

/** The AI Search requests that got no reply. The session answers without them, so the probe has to look. */
const failedPicks = (trace: HelpTrace | null): number =>
  [trace?.search?.pick, trace?.worldSearch?.pick].filter((pick) => pick && !pick.record.response).length;

async function runSession(c: OpenCase, target: ProbeTarget, fetchImpl: typeof fetch): Promise<string> {
  let trace: HelpTrace | null = null;
  let answer = '';
  const asked = {
    question: c.question, settings: DEFAULT_HELP_SETTINGS, snapshot: probeSnapshot(target), index: bundledDocsIndex(),
    surface: surfaceOf(c), focus: focusOf(c), world: openWorldOf(c), fetchImpl,
  };
  for await (const event of askHelp(asked)) {
    if (event.type === 'trace') trace = event.trace;
    if (event.type === 'done') answer = event.text;
  }
  const failed = failedPicks(trace);
  if (failed) throw new Error(`${failed} AI Search request${failed === 1 ? '' : 's'} failed`);
  return answer;
}

/** The app's answer to a case; `onSend` sees its answer request. Throws when a request fails, an AI Search request included. */
export const askOpenCase = (c: OpenCase, target: ProbeTarget, onSend: (body: AnswerBody) => void): Promise<string> =>
  runSession(c, target, sessionFetch(noUsage(), (sent) => {
    if (!isPick(sent as AnswerBody)) onSend(sent as AnswerBody);
  }));

/** The answer request the app builds for a case. AI Search asks the model; the answer request itself never goes out. */
export async function captureAnswerBody(c: OpenCase, target: ProbeTarget, pickFetch: typeof fetch = sessionFetch(noUsage())): Promise<AnswerBody> {
  const captured: AnswerBody[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as AnswerBody;
    if (isPick(body)) return pickFetch(url, init);
    captured.push(body);
    const frame = JSON.stringify({ choices: [{ delta: { content: 'Captured.' }, finish_reason: 'stop' }] });
    return new Response(`data: ${frame}\n\ndata: [DONE]\n\n`, { headers: { 'Content-Type': 'text/event-stream' } });
  }) as typeof fetch;
  await runSession(c, target, fetchImpl);
  if (captured.length !== 1) throw new Error(`${c.id} sent ${captured.length} answer requests`);
  return captured[0];
}

/** A raw reply as the app shows it. Throws on an empty one, as the app does. */
export function shownAnswer(content: string): string {
  const { text } = readMarker(stripReasoningLive(content), { final: true });
  if (!text) throw new Error('The model sent an empty answer');
  return text;
}
