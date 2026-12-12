// Serves the user's blind sample of a run and saves each choice into the run folder. Stop it with Ctrl+C.
import { createServer } from 'node:http';
import { BLIND_SEED, scenePairs } from '../blind';
import { loadEntries, readChoices, readPage, runDir, writeChoices, writePage } from '../blindFiles';
import type { ModeArgs } from '../mode';
import { pageItems, pickPairs, samplePage } from '../samplePage';
import { defaultPairs, parsePairs, sidesId, type PageChoice } from '../score';

export const summary = "--run <folder> [--pairs a:b,c:d] [--count 20] [--port 5340]: the user's blind sample page; saves each choice";

const CHOICES: readonly PageChoice[] = ['first', 'second', 'none'];

export async function run(args: ModeArgs) {
  const { opt } = args;
  const dir = runDir(args);
  const { entries, sides } = loadEntries(dir);
  const pairs = opt('--pairs') ? parsePairs(opt('--pairs')!, sides) : defaultPairs(sides);
  const key = readPage(dir);
  // A comparison keeps the pairs it was first given, so a second start never changes what was already chosen.
  const missing = pairs.filter((p) => !Object.values(key).some((k) => sidesId(k.sides) === sidesId(p)));
  if (missing.length) {
    const moods = new Map(entries.map((e) => [e.planned.turn.id, e.planned.turn.mood]));
    const count = Math.ceil((Number(opt('--count') ?? 20) * missing.length) / pairs.length);
    Object.assign(key, pickPairs(scenePairs(entries, missing).found, missing, (t) => moods.get(t)!, { count, seed: Number(opt('--seed') ?? BLIND_SEED), startAt: Object.keys(key).length }));
    writePage(dir, key);
  }
  const shown = Object.fromEntries(Object.entries(key).filter(([, k]) => pairs.some((p) => sidesId(k.sides) === sidesId(p))));
  const items = pageItems(shown, entries);
  const port = Number(opt('--port') ?? 5340);
  const server = createServer((req, res) => {
    const send = (status: number, type: string, body: string) => { res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' }); res.end(body); };
    if (req.method === 'GET' && req.url === '/') { send(200, 'text/html', samplePage(items, readChoices(dir))); return; }
    if (req.method !== 'POST' || req.url !== '/choice' || !req.headers['content-type']?.startsWith('application/json')) { send(404, 'text/plain', 'Not found'); return; }
    let body = '';
    req.on('data', (chunk: Buffer) => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        const { id, choice } = JSON.parse(body) as { id: string; choice: PageChoice };
        if (!shown[id] || !CHOICES.includes(choice)) { send(400, 'text/plain', 'No such pair or choice'); return; }
        writeChoices(dir, { ...readChoices(dir), [id]: choice });
        send(200, 'text/plain', 'Saved');
      } catch (error) {
        send(500, 'text/plain', error instanceof Error ? error.message : String(error));
      }
    });
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject).listen(port, '127.0.0.1', resolve); });
  console.log(`${items.length} pairs: http://localhost:${port}/`);
}
