import { execFile, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogSnapshot, exportCorrections, languageStatus, missingStrings, readStrings, writeDrafts } from './catalogTools.mjs';

const FIXTURE = 'scripts/fixtures/catalog';
const SERVER_FIXTURE = 'scripts/fixtures/catalog-server';
const CLI = resolve('scripts/catalog/cli.mjs');

type Json = Record<string, unknown>;
type Entry = { text: string } | { forms: Record<string, string> };
type Missing = { namespace: string; key: string; english: string | Record<string, string>; forms?: string[]; terms: { key: string; translation: unknown }[] };

const readJson = (file: string): Json => JSON.parse(readFileSync(file, 'utf8')) as Json;

/** Temp copies of both roots: English and each language as `[client folder, server folder]`; a server folder may not exist. */
const copyOf = (languages: string[]) => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-server-'));
  const catalogs: Record<string, [string, string]> = {};
  for (const language of ['en', ...languages]) {
    const client = join(root, 'client', language);
    const server = join(root, 'server', language);
    cpSync(join(FIXTURE, language), client, { recursive: true });
    if (existsSync(join(SERVER_FIXTURE, language))) cpSync(join(SERVER_FIXTURE, language), server, { recursive: true });
    catalogs[language] = [client, server];
  }
  return catalogs;
};

describe('the server catalog as a second root', () => {
  it('lists a server string with no translation as missing, with the client term list', () => {
    const copy = copyOf(['pl']);
    const missing = missingStrings(copy.en, copy.pl, 'pl') as Missing[];
    const server = missing.filter(({ namespace }) => namespace === 'server');
    expect(server.map(({ key }) => key)).toEqual(['mail.eventEnded', 'mail.votes']);
    expect(server[0].terms).toEqual([{ key: 'world', english: 'world', translation: 'świat' }]);
    expect(server[1].forms).toEqual(['one', 'few', 'many', 'other']);
  });

  it('writes a server draft into the server folder and marks it draft there, leaving the client status alone', () => {
    const copy = copyOf(['pl']);
    const clientStatus = readFileSync(join(copy.pl[0], 'status.json'), 'utf8');
    const { written, failed } = writeDrafts({
      englishFolder: copy.en,
      folder: copy.pl,
      language: 'pl',
      drafts: [{ namespace: 'server', key: 'mail.eventEnded', text: 'Twój świat zajął {{place}} w {{event}}' }],
    }) as { written: unknown[]; failed: unknown[] };
    expect([written.length, failed]).toEqual([1, []]);
    expect(readJson(join(copy.pl[1], 'server.json'))).toEqual({ mail: { verifySubject: 'Potwierdź swój adres e-mail', eventEnded: 'Twój świat zajął {{place}} w {{event}}' } });
    expect(Object.keys(readJson(join(copy.pl[1], 'status.json')))).toEqual(['server']);
    expect(languageStatus(copy.en, copy.pl).server['mail.eventEnded']).toBe('draft');
    expect(readFileSync(join(copy.pl[0], 'status.json'), 'utf8')).toBe(clientStatus);
  });

  it('creates the server folder of a language that has none yet', () => {
    const copy = copyOf(['de']);
    writeDrafts({ englishFolder: copy.en, folder: copy.de, language: 'de', drafts: [{ namespace: 'server', key: 'mail.verifySubject', text: 'Bestätige deine E-Mail-Adresse' }] });
    expect(readStrings(copy.de[1])).toEqual({ server: { 'mail.verifySubject': { text: 'Bestätige deine E-Mail-Adresse' } } });
  });

  it('exports accepted server corrections into the server copy, English first, and marks them reviewed', () => {
    const copy = copyOf(['pl']);
    const clientBefore = readStrings(copy.pl[0]);
    const english: Entry = { text: 'Verify your email address' };
    const report = exportCorrections({
      englishFolder: copy.en,
      folderOf: (language: string) => copy[language] ?? null,
      items: [
        { id: 1, language: 'en', namespace: 'server', key: 'mail.eventEnded', accepted: { text: 'Your world took {{place}} in {{event}}' } },
        { id: 2, language: 'pl', namespace: 'server', key: 'mail.verifySubject', accepted: { text: 'Potwierdź adres e-mail' }, english },
      ],
    }) as { entries: { outcome: string }[] };
    expect(report.entries.map(({ outcome }) => outcome)).toEqual(['changed', 'changed']);
    expect((readJson(join(copy.en[1], 'server.json')).mail as Json).eventEnded).toBe('Your world took {{place}} in {{event}}');
    expect((readJson(join(copy.pl[1], 'server.json')).mail as Json).verifySubject).toBe('Potwierdź adres e-mail');
    expect(languageStatus(copy.en, copy.pl).server['mail.verifySubject']).toBe('reviewed');
    expect(existsSync(join(copy.en[0], 'server.json'))).toBe(false);
    expect(readStrings(copy.pl[0])).toEqual(clientBefore);
  });

  it('carries the server namespace in the snapshot, for English and each language', () => {
    const copy = copyOf(['pl']);
    const body = catalogSnapshot('9.9.9', copy.en, { pl: copy.pl }) as { languages: Record<string, Record<string, Record<string, { text?: string; state?: string }>>> };
    expect(body.languages.en.server['mail.verifySubject']).toEqual({ text: 'Verify your email address' });
    expect(body.languages.pl.server['mail.verifySubject']).toEqual({ text: 'Potwierdź swój adres e-mail', state: 'draft' });
    expect(Object.keys(body.languages.pl).sort()).toEqual(['game', 'server', 'terms']);
  });
});

describe('the CLI finds the server catalog beside the main checkout', () => {
  /** A parent folder holding a client repo with the fixture catalogs, and the server repo when asked. */
  const workspace = (withServer: boolean) => {
    const parent = mkdtempSync(join(tmpdir(), 'catalog-sibling-'));
    const client = join(parent, 'formamorph');
    cpSync(join(FIXTURE, 'en'), join(client, 'src/i18n/locales/en'), { recursive: true });
    cpSync(join(FIXTURE, 'pl'), join(client, 'src/i18n/locales/pl'), { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: client, stdio: 'ignore' });
    if (withServer) {
      mkdirSync(join(parent, 'FormamorphServer'));
      cpSync(SERVER_FIXTURE, join(parent, 'FormamorphServer', 'locales'), { recursive: true });
    }
    return { parent, client };
  };

  const cli = (cwd: string, ...args: string[]) =>
    new Promise<{ code: number; out: string }>((done) => {
      const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('FORMAMORPH_'))) as Record<string, string>;
      execFile(process.execPath, [CLI, ...args], { cwd, env }, (error, stdout, stderr) => done({ code: error ? (typeof error.code === 'number' ? error.code : -1) : 0, out: `${stdout}${stderr}` }));
    });

  it('lists the missing server strings from the sibling folder', async () => {
    const { client } = workspace(true);
    const result = await cli(client, 'missing', 'pl');
    expect(result.code).toBe(0);
    expect((JSON.parse(result.out) as Missing[]).filter(({ namespace }) => namespace === 'server').map(({ key }) => key)).toEqual(['mail.eventEnded', 'mail.votes']);
  });

  it('exits with an error naming the folder when the sibling is missing', async () => {
    const { parent, client } = workspace(false);
    const result = await cli(client, 'summary');
    expect(result.code).toBe(1);
    expect(result.out).toContain(join(parent, 'FormamorphServer', 'locales', 'en'));
  });
});
