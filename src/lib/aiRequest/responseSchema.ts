import { AiStreamError } from './aiStream';
import { parseJsonReply } from './jsonReply';

/** The JSON Schema subset a response format may use. It names no `uniqueItems`, which the cloud server rejects. */
export type ResponseSchemaNode =
  | { type: 'integer'; minimum?: number; maximum?: number }
  | { type: 'string'; enum?: string[] }
  | { type: 'array'; items: ResponseSchemaNode; maxItems?: number }
  | { type: 'object'; properties: Record<string, ResponseSchemaNode>; required: string[]; additionalProperties: false }
  | { type?: undefined; anyOf: ResponseSchemaNode[] };

/** A schema the reply must follow, and the name the request gives it. */
export interface ResponseSchema {
  name: string;
  schema: ResponseSchemaNode;
  /** A reply that leaves out object keys still reads. The server is still asked for every key. */
  sparse?: true;
  /** A reply written without the schema stands only when every number in it is 0; any other is asked again under the schema. */
  confirmNonzero?: true;
}

/** The chat-completions `response_format` that carries a schema. */
export interface ResponseFormat {
  type: 'json_schema';
  json_schema: { name: string; strict: true; schema: ResponseSchemaNode };
}

export const responseFormat = ({ name, schema }: ResponseSchema): ResponseFormat =>
  ({ type: 'json_schema', json_schema: { name, strict: true, schema } });

function followsNode(value: unknown, node: ResponseSchemaNode, sparse: boolean): boolean {
  if (node.type === undefined) return node.anyOf.some((option) => followsNode(value, option, sparse));
  if (node.type === 'integer') {
    return Number.isInteger(value) && (node.minimum === undefined || (value as number) >= node.minimum)
      && (node.maximum === undefined || (value as number) <= node.maximum);
  }
  if (node.type === 'string') return typeof value === 'string' && (!node.enum || node.enum.includes(value));
  if (node.type === 'array') {
    return Array.isArray(value) && (node.maxItems === undefined || value.length <= node.maxItems)
      && value.every((entry) => followsNode(entry, node.items, sparse));
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return (sparse || node.required.every((key) => keys.includes(key)))
    && keys.every((key) => key in node.properties && followsNode((value as Record<string, unknown>)[key], node.properties[key], sparse));
}

/**
 * Whether `text` is one JSON value that follows `schema`, as a strict server would have forced it. A code fence
 * around it counts. `sparse` lets an object leave out keys.
 */
export function followsResponseSchema(text: string, schema: ResponseSchemaNode, sparse = false): boolean {
  const parsed = parseJsonReply(text);
  return parsed !== undefined && followsNode(parsed, schema, sparse);
}

/** Whether a JSON reply holds a number other than 0 at any depth. */
export function holdsNonzero(text: string): boolean {
  const nonzero = (value: unknown): boolean => (typeof value === 'number' ? value !== 0
    : value !== null && typeof value === 'object' && Object.values(value).some(nonzero));
  return nonzero(parseJsonReply(text));
}

/** A schema request the endpoint refused with a client error, before a text-pass answer proves the schema was why. */
export class SchemaRefused extends Error {
  override name = 'SchemaRefused';
  constructor(readonly target: { url: string; model: string }, cause: unknown) {
    // eslint-disable-next-line i18next/no-literal-string -- developer error; the transport catches it and retries without the schema
    super('The endpoint refused the response schema.', { cause });
  }
}

/** A call that may carry a schema, and what it sends instead when the schema is refused. */
export interface SchemaCall<TFallback> {
  responseSchema?: ResponseSchema;
  textFallback?: TFallback;
  signal?: AbortSignal;
}

/**
 * Sends `args`, and on a {@link SchemaRefused} sends its text fallback once. Only that answer proves the
 * schema was the cause, so only it calls `onRefused`; a failed or stopped retry marks nothing.
 */
export async function withTextFallback<A extends SchemaCall<Partial<A>>>(
  args: A,
  send: (args: A) => Promise<string>,
  onRefused: (target: SchemaRefused['target']) => void,
): Promise<string> {
  try {
    return await send(args);
  } catch (error) {
    if (!(error instanceof SchemaRefused) || !args.textFallback) throw error;
    const answer = await send({ ...args, ...args.textFallback, responseSchema: undefined, textFallback: undefined });
    if (!args.signal?.aborted) onRefused(error.target);
    return answer;
  }
}

/** Parameter names a server gives when it refuses the response format itself. */
const SCHEMA_PARAMETER = /response_format|json_schema|guided/i;

/**
 * Whether a failed schema request may be the endpoint refusing the schema: a client error that names no
 * other parameter. The caller proves it by retrying without the schema.
 */
export function schemaRejected(error: unknown): boolean {
  if (!(error instanceof AiStreamError) || error.kind !== 'http') return false;
  if (error.status !== 400 && error.status !== 422) return false;
  const parameter = error.serverError?.parameter;
  return !parameter || SCHEMA_PARAMETER.test(parameter);
}
