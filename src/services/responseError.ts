import { i18n } from '@/i18n/instance';
import { DetailedError } from '@/lib/errorDetails';
import { redactUrl } from '@/lib/redactUrl';
import { describeResponseBody } from '@/lib/responseBody';

/** Server error envelope: this API answers with `error`, older handlers elsewhere read `message`. */
export interface ErrorBody {
  error?: string;
  message?: string;
  code?: unknown;
  params?: unknown;
  errors?: unknown;
}

/** The values a coded error's sentence reads, checked against the code's entry. */
type ErrorValues = Readonly<Record<string, string | number>>;

/** A server code the catalog holds a sentence for. */
interface KnownCode {
  /** The values the sentence needs, each checked by {@link isValue}. */
  needs: readonly string[];
  sentence: (values: ErrorValues) => string;
}

/** An entry whose sentence needs `count` only. */
const counted = (sentence: (count: number) => string): KnownCode => ({
  needs: ['count'],
  // `needs` guarantees a finite number before the sentence runs.
  sentence: (values) => sentence(values.count as number),
});

// One static selector per code: the test selector finds a key's sources by its written name.
const KNOWN_CODES = new Map<string, KnownCode>([
  ['NEW_PASSWORD_TOO_SHORT', counted((count) => i18n.t(($) => $.errors.NEW_PASSWORD_TOO_SHORT, { count }))],
  ['PASSWORD_TOO_SHORT', counted((count) => i18n.t(($) => $.errors.PASSWORD_TOO_SHORT, { count }))],
]);

const isValue = (name: string, value: unknown): value is string | number =>
  name === 'count'
    ? typeof value === 'number' && Number.isFinite(value)
    : typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));

/** The catalog sentence for a known code whose `params` hold every value it needs, else undefined. */
function translatedReason(code: unknown, params: unknown): string | undefined {
  const known = typeof code === 'string' ? KNOWN_CODES.get(code) : undefined;
  // A worker has no started instance; the server's sentence stands there.
  if (!known || !i18n.isInitialized || typeof params !== 'object' || params === null) return undefined;
  const values: Record<string, string | number> = {};
  for (const name of known.needs) {
    const value: unknown = (params as Record<string, unknown>)[name];
    if (!isValue(name, value)) return undefined;
    values[name] = value;
  }
  return known.sentence(values);
}

/** The body fields a call site reads its message from, in order. */
export type ReasonFields = readonly ('error' | 'message')[];

const ERROR_FIRST: ReasonFields = ['error', 'message'];

interface Failure {
  body: ErrorBody;
  message: string;
  details: string;
}

/** The body as text, or '' when it can't be read. Read once, so the raw text and any parse agree. */
async function readText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return '';
  }
}

function parseErrorBody(text: string): ErrorBody {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null ? parsed as ErrorBody : {};
  } catch {
    return {};
  }
}

/** Details for a failed response: the redacted route, the status and the body as sent. Headers never enter. */
function responseDetails(response: Response, text: string): string {
  return [
    `Route: ${response.url ? redactUrl(response.url) : 'unknown'}`,
    `Status: ${[response.status, response.statusText].filter(Boolean).join(' ')}`,
    '',
    'Response:',
    describeResponseBody(text),
  ].join('\n');
}

/** The reason of one validation item: its code's sentence when known, else its `msg`. */
function itemReason(entry: unknown): unknown {
  if (typeof entry !== 'object' || entry === null) return undefined;
  const item = entry as { msg?: unknown; code?: unknown; params?: unknown };
  return translatedReason(item.code, item.params) ?? item.msg;
}

/** The validation reasons of an `errors` array, each translated or its `msg`, joined onto one line. */
function validationReasons(errors: unknown): string {
  if (!Array.isArray(errors)) return '';
  return errors
    .map(itemReason)
    .filter((msg): msg is string => typeof msg === 'string' && msg !== '')
    .map((msg) => msg.replace(/[.\s]+$/, ''))
    .join('. ');
}

/** A failed response whose body was already read as `text`: the parsed body, the details, and one message. The message is the catalog sentence of a known `code`, else the first reason in `fields`, else the `errors` reasons, else `fallback`. */
export function failureFromText(response: Response, text: string, fallback: string, fields = ERROR_FIRST): Failure {
  const body = parseErrorBody(text);
  const reason = translatedReason(body.code, body.params) ?? fields.map((field) => body[field]).find((value) => typeof value === 'string' && value);
  return { body, message: reason || validationReasons(body.errors) || fallback, details: responseDetails(response, text) };
}

/** Reads a failed response once; see {@link failureFromText}. */
export async function readFailure(response: Response, fallback: string, fields = ERROR_FIRST): Promise<Failure> {
  return failureFromText(response, await readText(response), fallback, fields);
}

/** The error a community call throws on a failed response. */
export async function responseError(response: Response, fallback: string, fields = ERROR_FIRST): Promise<DetailedError> {
  const { message, details } = await readFailure(response, fallback, fields);
  return new DetailedError(message, details, response.status);
}

/** A {@link responseError} that also carries the server's refusal `code`, for callers that branch on it. */
export async function codedResponseError(response: Response, fallback: string, fields = ERROR_FIRST): Promise<DetailedError & { code?: string }> {
  const { body, message, details } = await readFailure(response, fallback, fields);
  const failure: DetailedError & { code?: string } = new DetailedError(message, details, response.status);
  if (typeof body.code === 'string' && body.code) failure.code = body.code;
  return failure;
}
