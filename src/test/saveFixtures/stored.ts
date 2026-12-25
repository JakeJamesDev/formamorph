// The stored fixtures as text: JSON with `undefined` kept, read and written by path.

/** How a stored fixture marks `undefined`, which JSON has no word for. */
const UNDEFINED = { $undefined: true };
const isUndefinedMark = (value: unknown) =>
  !!value && typeof value === 'object' && Object.keys(value).length === 1 && (value as Record<string, unknown>).$undefined === true;

/** `value` as fixture text: JSON with `undefined` kept and functions left out. */
export const encode = (value: unknown): string =>
  `${JSON.stringify(value, (_key, v: unknown) => (v === undefined ? UNDEFINED : v), 2)}\n`;

/** Fixture text read back. An `undefined` property reads as absent, which an equality check treats the same. */
export const decode = <T,>(text: string): T => JSON.parse(text, (_key, v: unknown) => (isUndefinedMark(v) ? undefined : v)) as T;

const stored = import.meta.glob<string>(['./expected/*.json', './written/*.json', './expected/family/*.json', './written/family/*.json'], { query: '?raw', import: 'default', eager: true });
const capturedThisRun = new Map<string, string>();

/** Whether this run writes the fixtures instead of comparing against them. */
export const CAPTURING = process.env.CAPTURE_SAVE_FIXTURES === '1';

/** The stored fixture text at `path` (`expected/<name>.json` or `written/<name>.json`), this run's write first. */
export function storedText(path: string): string {
  const text = capturedThisRun.get(path) ?? stored[`./${path}`];
  if (text === undefined) throw new Error(`No stored fixture ${path}: run once with CAPTURE_SAVE_FIXTURES=1`);
  return text;
}

/** Writes `text` as the fixture at `path`. Capture runs only. */
export async function writeStored(path: string, text: string): Promise<void> {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { dirname, join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  // Not `new URL(path, import.meta.url)`: Vite rewrites that form into an asset lookup.
  const file = join(dirname(fileURLToPath(import.meta.url)), path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  capturedThisRun.set(path, text);
}
