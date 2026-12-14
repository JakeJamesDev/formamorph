/**
 * The control arm of the open-item cases: the answer requests that the app sent before the World Editor gaps
 * effort, five for each question, because AI Search changes the request from run to run. The saved file is the
 * only copy of that build's requests. Nothing may rewrite it once a world page changes.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { noUsage, send, type ProbeTarget } from './help-probe-shared';

/** The saved requests for each question; run N sends pass N. */
export const CONTROL_PASSES = 5;
export const CONTROL_FILE = path.resolve('testing/baseline/world-question-control.json');

/** One answer request, as the app built it. */
export interface AnswerBody {
  messages: { role: string; content: string }[];
  [field: string]: unknown;
}

/** An answer request with each message as places in the shared text list. */
interface PackedBody {
  sha256: string;
  body: { messages: { role: string; content: number[] }[]; [field: string]: unknown };
}

export interface ControlFile {
  /** The commit whose build sent the requests. */
  commit: string;
  /** The model that answered the AI Search requests. */
  model: string;
  /** Each text the requests hold, once. */
  texts: string[];
  bodies: PackedBody[];
  /** Case id to the place of its five requests in `bodies`. */
  cases: Record<string, number[]>;
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

/** A message cut before each section, so a section that many requests hold is stored once. */
const cut = (text: string): string[] => text.split(/(?=<section\b)|(?<=<\/section>)/);

/** The place of `value` in `list`, added when it is new. */
function placeOf<T>(list: T[], places: Map<string, number>, key: string, value: () => T): number {
  let at = places.get(key);
  if (at === undefined) {
    at = list.push(value()) - 1;
    places.set(key, at);
  }
  return at;
}

export function packControl(passes: Record<string, AnswerBody[]>, commit: string, model: string): ControlFile {
  const file: ControlFile = { commit, model, texts: [], bodies: [], cases: {} };
  const textPlaces = new Map<string, number>();
  const bodyPlaces = new Map<string, number>();
  for (const [id, bodies] of Object.entries(passes)) {
    file.cases[id] = bodies.map((body) => {
      const hash = sha256(JSON.stringify(body));
      return placeOf(file.bodies, bodyPlaces, hash, () => ({
        sha256: hash,
        body: { ...body, messages: body.messages.map((message) => ({ ...message, content: cut(message.content).map((text) => placeOf(file.texts, textPlaces, text, () => text)) })) },
      }));
    });
  }
  return file;
}

/** The saved requests of one case, in pass order. Throws when a request is not the one that was saved. */
export function controlBodies(file: ControlFile, id: string): AnswerBody[] {
  const places = file.cases[id];
  if (!places) throw new Error(`the control holds no request for ${id}`);
  return places.map((at) => {
    const { sha256: saved, body: packed } = file.bodies[at];
    const body: AnswerBody = { ...packed, messages: packed.messages.map((message) => ({ ...message, content: message.content.map((text) => file.texts[text]).join('') })) };
    if (sha256(JSON.stringify(body)) !== saved) throw new Error(`a control request of ${id} is not the one that was saved`);
    return body;
  });
}

export const readControl = (): ControlFile => JSON.parse(readFileSync(CONTROL_FILE, 'utf8')) as ControlFile;

/** A request with other World Editor rules. A request that reads no world holds none, and stays as it is. */
export const withRules = (body: AnswerBody, from: string, to: string): AnswerBody =>
  ({ ...body, messages: body.messages.map((message) => ({ ...message, content: message.content.replace(from, () => to) })) });

/** Sends one saved request and returns the raw reply. Only the model, streaming and reasoning can differ from the saved request. */
export async function sendControl(target: ProbeTarget, body: AnswerBody): Promise<string> {
  const result = await send(target.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(target.token && { Authorization: `Bearer ${target.token}` }) },
    body: JSON.stringify({ ...body, model: target.model }),
  }, noUsage());
  if (result instanceof Response) throw new Error(`HTTP ${result.status}`);
  return result.choices?.[0]?.message?.content ?? '';
}
