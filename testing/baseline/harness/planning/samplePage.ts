// The user's blind sample: which pairs it shows, and the page itself. Nothing in the page names an arm.
import { shuffled } from '../narrationAb';
import { storySheet } from './blind';
import { secondOf, type Entry, type PageChoice, type PageKey, type PairKey, type SidePair } from './score';

export interface PageItem { id: string; story: string; first: string; second: string }

/**
 * Picks pairs for the page: as many for each comparison, slow and tense turns by turns, and a new turn each time
 * while one is left. The side shown first alternates.
 */
export function pickPairs(found: readonly Omit<PairKey, 'first'>[], sidePairs: readonly SidePair[], moodOf: (turn: string) => 'slow' | 'tense', { count, seed, startAt = 0 }: { count: number; seed: number; startAt?: number }): PageKey {
  const seen = new Set<string>();
  const picked: PairKey[] = [];
  const lists = sidePairs.map((sides, i) => {
    const mine = shuffled(found.filter((p) => p.sides.join() === sides.join()), seed + i);
    return { slow: mine.filter((p) => moodOf(p.turn) === 'slow'), tense: mine.filter((p) => moodOf(p.turn) === 'tense') };
  });
  const taken = new Set<Omit<PairKey, 'first'>>();
  for (let n = 0; picked.length < count; n++) {
    const [at, round] = [n % lists.length, Math.floor(n / lists.length)];
    const list = lists[at];
    // Both alternate over the comparisons and over the rounds, so a page that stops mid-round is balanced too.
    const mood = (at + round) % 2 ? 'tense' as const : 'slow' as const;
    const lead = (Math.floor(at / 2) + Math.floor(round / 2)) % 2;
    const left = [list[mood], list[mood === 'slow' ? 'tense' : 'slow']].map((l) => l.filter((p) => !taken.has(p)));
    const pool = left[0].length ? left[0] : left[1];
    const next = pool.find((p) => !seen.has(p.turn)) ?? pool[0];
    if (next) {
      taken.add(next);
      seen.add(next.turn);
      picked.push({ ...next, first: next.sides[lead] });
    } else if (lists.every((l) => [...l.slow, ...l.tense].every((p) => taken.has(p)))) break;
  }
  return Object.fromEntries(shuffled(picked, seed).map((p, i) => [`u${String(startAt + i + 1).padStart(3, '0')}`, p]));
}

/** The page's items in id order, as the reader sees them. */
export function pageItems(key: PageKey, entries: readonly Entry[]): PageItem[] {
  const entryAt = ({ turn, run }: PairKey, side: string) => {
    const hit = entries.find((e) => e.planned.turn.id === turn && e.run === run && e.side === side);
    if (!hit?.planned.narration) throw new Error(`the run holds no ${side} scene for ${turn} run ${run}`);
    return hit;
  };
  return Object.entries(key).map(([id, k]) => {
    const [first, second] = [k.first, secondOf(k)].map((side) => entryAt(k, side));
    return { id, story: storySheet(first.planned.turn), first: first.planned.narration!.trim(), second: second.planned.narration!.trim() };
  });
}

const inScript = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/** The whole page. Every region has a fixed size, so no choice or pair moves a button. */
export const samplePage = (items: readonly PageItem[], choices: Readonly<Record<string, PageChoice>>) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Blind Sample</title>
<style>
  :root { color-scheme: dark; --bg:#101216; --panel:#181b21; --line:#2c313a; --text:#e3e6eb; --dim:#98a1af; --accent:#7fb2ff; }
  * { box-sizing: border-box; }
  body { margin:0; height:100vh; display:grid; grid-template-rows:56px 30vh minmax(0,1fr) 72px; gap:12px; padding:0 20px; background:var(--bg); color:var(--text); font:16px/1.6 system-ui,sans-serif; }
  header, footer { display:grid; align-items:center; gap:12px; }
  header { grid-template-columns:1fr 120px 120px; }
  footer { grid-template-columns:repeat(3,1fr); }
  #status { color:var(--dim); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-variant-numeric:tabular-nums; }
  section { min-height:0; display:grid; grid-template-rows:32px minmax(0,1fr); background:var(--panel); border:1px solid var(--line); border-radius:8px; }
  h2 { margin:0; padding:6px 16px 0; font-size:13px; font-weight:600; color:var(--dim); }
  .text { overflow-y:scroll; padding:4px 16px 16px; white-space:pre-wrap; }
  .scenes { min-height:0; display:grid; grid-template-columns:1fr 1fr; gap:12px; }
  button { height:44px; width:100%; border:1px solid var(--line); border-radius:8px; background:var(--panel); color:var(--text); font:600 15px system-ui,sans-serif; cursor:pointer; }
  button:hover:not(:disabled) { border-color:var(--accent); }
  button:focus-visible { outline:2px solid var(--accent); outline-offset:-4px; }
  button:disabled { opacity:.4; cursor:default; }
  button[aria-pressed=true] { background:#24436e; border-color:var(--accent); }
</style></head><body>
<header><div id="status" role="status"></div><button id="previous">Previous</button><button id="next">Next</button></header>
<section><h2>The Story So Far</h2><div class="text" id="story" tabindex="0"></div></section>
<div class="scenes">
  <section><h2>First Scene</h2><div class="text" id="first" tabindex="0"></div></section>
  <section><h2>Second Scene</h2><div class="text" id="second" tabindex="0"></div></section>
</div>
<footer><button data-choice="first">First Is Better</button><button data-choice="none">No Difference</button><button data-choice="second">Second Is Better</button></footer>
<script>
const items = ${inScript(items)};
const choices = ${inScript(choices)};
const $ = (id) => document.getElementById(id);
const buttons = [...document.querySelectorAll('[data-choice]')];
let at = Math.max(0, items.findIndex((i) => !choices[i.id]));
let problem = '';
function status() {
  const done = items.filter((i) => choices[i.id]).length;
  $('status').textContent = 'Pair ' + (at + 1) + ' of ' + items.length + ' · ' + done + ' chosen' + (problem ? ' · ' + problem : '');
  for (const b of buttons) b.setAttribute('aria-pressed', String(choices[items[at].id] === b.dataset.choice));
  $('previous').disabled = at === 0;
  $('next').disabled = at === items.length - 1;
}
function show() {
  const item = items[at];
  for (const id of ['story', 'first', 'second']) { $(id).textContent = item[id]; $(id).scrollTop = 0; }
  $('story').scrollTop = $('story').scrollHeight;
  status();
}
async function choose(choice) {
  const { id } = items[at];
  const before = choices[id];
  choices[id] = choice; problem = ''; status();
  try {
    const res = await fetch('/choice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, choice }) });
    if (!res.ok) throw new Error(await res.text());
  } catch {
    if (before) choices[id] = before; else delete choices[id];
    problem = 'Your last choice was not saved. Start the command again and reload.'; status();
  }
}
for (const b of buttons) b.addEventListener('click', () => choose(b.dataset.choice));
$('previous').addEventListener('click', () => { at--; show(); });
$('next').addEventListener('click', () => { at++; show(); });
show();
</script></body></html>
`;
