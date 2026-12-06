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
  // eslint-disable-next-line i18next/no-literal-string -- the names of server params
  needs: ['count'],
  // `needs` guarantees a finite number before the sentence runs.
  sentence: (values) => sentence(values.count as number),
});

/** An entry whose sentence needs no value. */
const fixed = (sentence: () => string): KnownCode => ({ needs: [], sentence });

/** An entry whose sentence needs the named values. */
const valued = (needs: readonly string[], sentence: (values: ErrorValues) => string): KnownCode => ({ needs, sentence });

// One static selector per code: the test selector finds a key's sources by its written name.
/* eslint-disable no-restricted-syntax -- server codes and the names of their params */
const KNOWN_CODES = new Map<string, KnownCode>([
  ['NEW_PASSWORD_TOO_SHORT', counted((count) => i18n.t(($) => $.errors.NEW_PASSWORD_TOO_SHORT, { count }))],
  ['PASSWORD_TOO_SHORT', counted((count) => i18n.t(($) => $.errors.PASSWORD_TOO_SHORT, { count }))],
  ['ADDRESS_BLOCKED', fixed(() => i18n.t(($) => $.errors.ADDRESS_BLOCKED))],
  ['TRANSLATION_LANGUAGE_UNKNOWN', valued(['language'], (v) => i18n.t(($) => $.errors.TRANSLATION_LANGUAGE_UNKNOWN, { language: v.language }))],
  ['TRANSLATION_STRING_UNKNOWN', valued(['namespace', 'key'], (v) => i18n.t(($) => $.errors.TRANSLATION_STRING_UNKNOWN, { namespace: v.namespace, key: v.key }))],
  ['TRANSLATION_STATE_INVALID', valued(['state'], (v) => i18n.t(($) => $.errors.TRANSLATION_STATE_INVALID, { state: v.state }))],
  ['CORRECTION_ALREADY_PENDING', fixed(() => i18n.t(($) => $.errors.CORRECTION_ALREADY_PENDING))],
  ['CORRECTION_NOTE_INVALID', fixed(() => i18n.t(($) => $.errors.CORRECTION_NOTE_INVALID))],
  ['CORRECTION_NOTE_TOO_LONG', counted((count) => i18n.t(($) => $.errors.CORRECTION_NOTE_TOO_LONG, { count }))],
  ['CORRECTION_TEXT_REQUIRED', fixed(() => i18n.t(($) => $.errors.CORRECTION_TEXT_REQUIRED))],
  ['CORRECTION_FORMS_REQUIRED', fixed(() => i18n.t(($) => $.errors.CORRECTION_FORMS_REQUIRED))],
  ['CORRECTION_UNKNOWN_FORM', valued(['form'], (v) => i18n.t(($) => $.errors.CORRECTION_UNKNOWN_FORM, { form: v.form }))],
  ['CORRECTION_FORM_MISSING', valued(['form'], (v) => i18n.t(($) => $.errors.CORRECTION_FORM_MISSING, { form: v.form }))],
  ['CORRECTION_TOO_LONG', counted((count) => i18n.t(($) => $.errors.CORRECTION_TOO_LONG, { count }))],
  ['CORRECTION_PLACEHOLDER_MISSING', valued(['placeholder'], (v) => i18n.t(($) => $.errors.CORRECTION_PLACEHOLDER_MISSING, { placeholder: v.placeholder }))],
  ['CORRECTION_FORM_PLACEHOLDER_MISSING', valued(['placeholder', 'form'], (v) => i18n.t(($) => $.errors.CORRECTION_FORM_PLACEHOLDER_MISSING, { placeholder: v.placeholder, form: v.form }))],
  ['CORRECTION_UNCHANGED', fixed(() => i18n.t(($) => $.errors.CORRECTION_UNCHANGED))],
  ['CORRECTION_DUPLICATE', fixed(() => i18n.t(($) => $.errors.CORRECTION_DUPLICATE))],
  ['CORRECTION_RATE_LIMITED', fixed(() => i18n.t(($) => $.errors.CORRECTION_RATE_LIMITED))],
  ['CORRECTION_NOT_FOUND', fixed(() => i18n.t(($) => $.errors.CORRECTION_NOT_FOUND))],
  ['CORRECTION_NOT_YOURS', fixed(() => i18n.t(($) => $.errors.CORRECTION_NOT_YOURS))],
  ['CORRECTION_NOT_PENDING', valued(['status'], (v) => i18n.t(($) => $.errors.CORRECTION_NOT_PENDING, { status: v.status }))],
  ['CORRECTION_VOTE_INVALID', fixed(() => i18n.t(($) => $.errors.CORRECTION_VOTE_INVALID))],
  ['CORRECTION_OWN_VOTE', fixed(() => i18n.t(($) => $.errors.CORRECTION_OWN_VOTE))],
  ['CORRECTION_VOTE_RATE_LIMITED', fixed(() => i18n.t(($) => $.errors.CORRECTION_VOTE_RATE_LIMITED))],
  ['AGREEMENT_REQUIRED', fixed(() => i18n.t(($) => $.errors.AGREEMENT_REQUIRED))],
  ['AGREEMENT_VERSION_OUTDATED', valued(['version'], (v) => i18n.t(($) => $.errors.AGREEMENT_VERSION_OUTDATED, { version: v.version }))],
  ['AGREEMENT_TEXT_CHANGED', fixed(() => i18n.t(($) => $.errors.AGREEMENT_TEXT_CHANGED))],
  ['REVIEWER_REQUIRED', fixed(() => i18n.t(($) => $.errors.REVIEWER_REQUIRED))],
  ['REVIEWER_ACCOUNT_UNKNOWN', fixed(() => i18n.t(($) => $.errors.REVIEWER_ACCOUNT_UNKNOWN))],
  ['STRING_ALREADY_ACCEPTED', fixed(() => i18n.t(($) => $.errors.STRING_ALREADY_ACCEPTED))],
  ['STRING_NOT_REVIEWABLE', fixed(() => i18n.t(($) => $.errors.STRING_NOT_REVIEWABLE))],
  ['STRING_NOTHING_PENDING', fixed(() => i18n.t(($) => $.errors.STRING_NOTHING_PENDING))],
  ['DECISION_REASON_REQUIRED', fixed(() => i18n.t(($) => $.errors.DECISION_REASON_REQUIRED))],
  ['DECISION_REASON_INVALID', fixed(() => i18n.t(($) => $.errors.DECISION_REASON_INVALID))],
  ['DECISION_REASON_TOO_LONG', counted((count) => i18n.t(($) => $.errors.DECISION_REASON_TOO_LONG, { count }))],
  ['DECISION_NOT_FOUND', fixed(() => i18n.t(($) => $.errors.DECISION_NOT_FOUND))],
  ['DECISION_SHIPPED', fixed(() => i18n.t(($) => $.errors.DECISION_SHIPPED))],
  ['DECISION_NOT_YOURS', fixed(() => i18n.t(($) => $.errors.DECISION_NOT_YOURS))],
  ['CORRECTION_BLOCKED', fixed(() => i18n.t(($) => $.errors.CORRECTION_BLOCKED))],
  ['FLAG_SELF', fixed(() => i18n.t(($) => $.errors.FLAG_SELF))],
  ['FLAG_ACCOUNT_UNKNOWN', fixed(() => i18n.t(($) => $.errors.FLAG_ACCOUNT_UNKNOWN))],
  ['FLAG_NO_CORRECTION', fixed(() => i18n.t(($) => $.errors.FLAG_NO_CORRECTION))],
  ['BLOCK_ACCOUNT_UNKNOWN', fixed(() => i18n.t(($) => $.errors.BLOCK_ACCOUNT_UNKNOWN))],
  ['CREDIT_CHOICE_INVALID', fixed(() => i18n.t(($) => $.errors.CREDIT_CHOICE_INVALID))],
]);
/* eslint-enable no-restricted-syntax */

const isValue = (name: string, value: unknown): value is string | number =>
  name === 'count'
    ? typeof value === 'number' && Number.isFinite(value)
    : typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));

/** The catalog sentence for a known code whose `params` hold every value it needs, else undefined. */
function translatedReason(code: unknown, params: unknown): string | undefined {
  const known = typeof code === 'string' ? KNOWN_CODES.get(code) : undefined;
  // A worker has no started instance; the server's sentence stands there.
  if (!known || !i18n.isInitialized) return undefined;
  // A sentence with no value reads the same whether or not the body sent `params`.
  if (known.needs.length > 0 && (typeof params !== 'object' || params === null)) return undefined;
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

// eslint-disable-next-line no-restricted-syntax -- body field names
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
    /* eslint-disable i18next/no-literal-string -- Error Details field lines stay English: staff read them */
    `Route: ${response.url ? redactUrl(response.url) : 'unknown'}`,
    `Status: ${[response.status, response.statusText].filter(Boolean).join(' ')}`,
    '',
    'Response:',
    /* eslint-enable i18next/no-literal-string */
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

/** A failed response's error with the server's refusal `code` and its flat `params`. */
export type CodedError = DetailedError & { code?: string; params?: Readonly<Record<string, unknown>> };

/** A {@link responseError} that also carries the server's refusal `code` and `params`, for callers that branch on them. */
export async function codedResponseError(response: Response, fallback: string, fields = ERROR_FIRST): Promise<CodedError> {
  const { body, message, details } = await readFailure(response, fallback, fields);
  const failure: CodedError = new DetailedError(message, details, response.status);
  if (typeof body.code === 'string' && body.code) failure.code = body.code;
  if (typeof body.params === 'object' && body.params !== null && !Array.isArray(body.params)) {
    failure.params = body.params as Record<string, unknown>;
  }
  return failure;
}
