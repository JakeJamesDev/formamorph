// Coref model manifest: the publish gate, its report, and the upload folder.
//   node testing/coref/manifest.mjs report --model small --scores <recipe.json> --baseline <scores.json> --current <url|file> [--accept a,b]
//   node testing/coref/manifest.mjs publish … same … --export <dir> --base-url <url> --out <dir>
// --scores is recipe.py's summary; --baseline is score.py run on the published export over the current sets.
// A --current that does not exist yet (HTTP 404, no file) means nothing is published.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MANIFEST_FORMAT = 1;
const MODEL_ARCH = { big: 'lingmess', small: 'fcoref' };
const FILES = { graph_a: 'graph_a.onnx', graph_b: 'graph_b.onnx', tokenizer: 'tokenizer.json', hostConfig: 'host-config.json' };

// Margins sit just above the seed-to-seed swing measured in 2026-11 (litbank about 0.014).
export const GATE = {
  primary: 'narration-test',
  devGuards: { 'litbank-test': -0.015 },
  goldGuards: { real: -0.02, blind: -0.02 },
  reportDev: ['litbank-dev', 'narration-dev'],
  reportGold: ['hard'],
  resamples: 2000,
  rngSeed: 1,
  level: 0.95,
};
const EPS = 1e-9;

const f1 = (pNum, pDen, rNum, rDen) => {
  const p = pDen ? pNum / pDen : 0, r = rDen ? rNum / rDen : 0;
  return p + r ? (2 * p * r) / (p + r) : 0;
};
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const linkF1 = ({ tp, fp, fn }) => f1(tp, tp + fp, tp, tp + fn);

/** CoNLL F1 over the named documents (repeats allowed): each metric's counts summed, then the mean of three F1s. */
export function conll(docs, keys) {
  const totals = [0, 1, 2].map(() => [0, 0, 0, 0]);
  for (const k of keys) docs[k].forEach((counts, m) => counts.forEach((n, i) => (totals[m][i] += n)));
  return mean(totals.map((t) => f1(...t)));
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Paired document bootstrap of (mean over seeds of candidate F1) − baseline F1: the change and its one-sided lower bound. */
export function bootstrap(baseDocs, seedDocs, { resamples, rngSeed, level } = GATE) {
  const keys = Object.keys(baseDocs).sort();
  for (const d of seedDocs) {
    if (Object.keys(d).sort().join('\n') !== keys.join('\n')) throw new Error('the baseline and candidate scored different documents');
  }
  const change = (sample) => mean(seedDocs.map((d) => conll(d, sample))) - conll(baseDocs, sample);
  const next = mulberry32(rngSeed);
  const deltas = [];
  for (let i = 0; i < resamples; i++) deltas.push(change(keys.map(() => keys[Math.floor(next() * keys.length)])));
  deltas.sort((a, b) => a - b);
  return { change: change(keys), lower: deltas[Math.floor((1 - level) * resamples)] };
}

/** One dev or gold set across baseline and seeds: a report row, or why it cannot be compared. */
function compare(kind, set, base, seeds) {
  if (!base) return { problem: `${set}: missing from the baseline scores` };
  if (seeds.some((s) => !s)) return { problem: `${set}: missing from a candidate seed's scores` };
  if (seeds.some((s) => s.sha256 !== base.sha256)) return { problem: `${set}: the baseline and candidate scored different files; rescore both on the current corpus` };
  if (kind === 'dev' && [base, ...seeds].some((s) => !s.docs)) return { problem: `${set}: no per-document counts; rescore with the current score.py` };
  const score = kind === 'dev' ? (s) => conll(s.docs, Object.keys(s.docs)) : (s) => linkF1(s.links);
  const baseline = score(base), candidate = mean(seeds.map(score));
  return { row: { set, kind, baseline, candidate, change: candidate - baseline } };
}

/** The ship verdict for a recipe against the rescored published model. Only checks the published model passed can block. */
export function gate(recipe, baseline, accept = [], rules = GATE) {
  const reasons = [], rows = [];
  const runs = recipe.seeds.map((s) => recipe.runs[String(s)]);
  const sets = [
    ...[rules.primary, ...Object.keys(rules.devGuards), ...rules.reportDev].map((set) => ['dev', set]),
    ...[...Object.keys(rules.goldGuards), ...rules.reportGold].map((set) => ['gold', set]),
  ];
  for (const [kind, set] of sets) {
    const gated = set === rules.primary || set in (kind === 'dev' ? rules.devGuards : rules.goldGuards);
    const { row, problem } = compare(kind, set, baseline[kind]?.[set], runs.map((r) => r[kind]?.[set]));
    if (problem) {
      if (gated) reasons.push(problem);
      rows.push({ set, kind, problem });
      continue;
    }
    rows.push(row);
    if (set === rules.primary) {
      const { lower } = bootstrap(baseline.dev[set].docs, runs.map((r) => r.dev[set].docs), rules);
      row.lower = lower;
      if (!(lower > 0)) reasons.push(`${set}: the change's ${rules.level * 100}% lower bound is ${lower.toFixed(4)}, not above 0`);
    } else if (gated) {
      const margin = (kind === 'dev' ? rules.devGuards : rules.goldGuards)[set];
      if (row.change < margin - EPS) reasons.push(`${set}: ${row.change.toFixed(4)} is below the allowed ${margin}`);
    }
  }

  const base = baseline.gold?.checks, mine = recipe.runs[String(recipe.chosen)].gold?.checks;
  let failed = [], regressed = [];
  if (!base || !mine) reasons.push(`checks: missing from the ${base ? 'candidate' : 'baseline'} scores`);
  else if (base.sha256 !== mine.sha256) reasons.push('checks: the baseline and candidate scored different files; rescore both on the current checks');
  else {
    failed = Object.keys(mine.results).filter((n) => !mine.results[n]).sort();
    regressed = failed.filter((n) => base.results[n]);
    for (const n of regressed.filter((n) => !accept.includes(n))) reasons.push(`check ${n}: passes on the published model, fails on seed ${recipe.chosen}`);
    for (const n of accept.filter((n) => !regressed.includes(n))) reasons.push(`--accept ${n}: not a check this candidate newly fails`);
  }
  return { ok: reasons.length === 0, reasons, rows, failed, accepted: accept.filter((n) => regressed.includes(n)) };
}

function devScores(scores) {
  return Object.fromEntries(Object.entries(scores.dev).map(([set, s]) => [set, { f1: s.f1, sha256: s.sha256 }]));
}

function fileInfo(path) {
  return { size: statSync(path).size, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') };
}

/** Why the baseline is not the published export, or null when its graph and tokenizer files match the manifest. */
function baselineMismatch(baseline, published) {
  if (!published) return null;
  const dir = baseline.model?.export;
  if (!dir) return 'the baseline was not scored from an export; run score.py --export on the published one';
  const differs = ['graph_a', 'graph_b', 'tokenizer'].filter((role) => {
    const path = join(dir, FILES[role]);
    return !existsSync(path) || fileInfo(path).sha256 !== published.files?.[role]?.sha256;
  });
  return differs.length ? `the baseline export ${dir} is not published version ${published.version} (${differs.join(', ')} differ)` : null;
}

/** The manifest with one model's entry replaced; other models keep their published entries. */
function withModel(current, model, entry) {
  return { format: MANIFEST_FORMAT, models: { ...(current?.models ?? {}), [model]: entry } };
}

/** The published manifest, or null when there is none yet (HTTP 404 or no file). */
async function readCurrent(source) {
  if (/^https?:\/\//.test(source)) {
    const res = await fetch(source, { cache: 'no-store' });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${source}: HTTP ${res.status}`);
    return res.json();
  }
  return existsSync(source) ? JSON.parse(readFileSync(source, 'utf8')) : null;
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const opts = { command };
  for (let i = 0; i < rest.length; i++) opts[rest[i].replace(/^--/, '')] = rest[++i];
  return opts;
}

function need(opts, ...keys) {
  const missing = keys.filter((k) => !opts[k]);
  if (missing.length) throw new Error(`missing --${missing.join(', --')}`);
}

const fmt = (x) => (x === undefined ? '-' : x.toFixed(4));

export async function main(argv, log = console.log) {
  const opts = parseArgs(argv);
  if (!['report', 'publish'].includes(opts.command)) throw new Error('usage: manifest.mjs report|publish --model big|small …');
  need(opts, 'model', 'scores', 'baseline', 'current');
  const arch = MODEL_ARCH[opts.model];
  if (!arch) throw new Error(`--model is big or small, not ${opts.model}`);
  const recipe = JSON.parse(readFileSync(opts.scores, 'utf8'));
  if (!recipe.runs) throw new Error(`${opts.scores} is not a recipe summary; run recipe.py`);
  const baseline = JSON.parse(readFileSync(opts.baseline, 'utf8'));
  for (const [what, a] of [['the recipe', recipe.arch], ['the baseline', baseline.model?.arch]]) {
    if (a !== arch) throw new Error(`the ${opts.model} model is ${arch}; ${what} is ${a}`);
  }
  const current = await readCurrent(opts.current);
  if (!current) log(`no manifest at ${opts.current}`);
  const published = current?.models?.[opts.model] ?? null;

  const verdict = gate(recipe, baseline, opts.accept ? opts.accept.split(',').map((s) => s.trim()).filter(Boolean) : []);
  const mismatch = baselineMismatch(baseline, published);
  if (mismatch) verdict.reasons.unshift(mismatch), (verdict.ok = false);
  if (!published) Object.assign(verdict, { ok: true, reasons: [] });

  log(`recipe ${recipe.recipe}: seeds ${recipe.seeds.join(', ')}; ships seed ${recipe.chosen}`);
  for (const r of verdict.rows) {
    const line = r.problem ?? `baseline ${fmt(r.baseline)}  candidate ${fmt(r.candidate)}  ${r.change >= 0 ? '+' : ''}${fmt(r.change)}`;
    log(`${`${r.kind} ${r.set}`.padEnd(22)} ${line}${r.lower === undefined ? '' : `  lower bound ${fmt(r.lower)}`}`);
  }
  if (verdict.failed.length) log(`failed checks: ${verdict.failed.join(', ')}`);
  const why = published ? verdict.reasons.join('; ') : 'first publish';
  log(`${verdict.ok ? 'publishable' : 'refused'}${why ? `: ${why}` : ''}`);
  if (opts.command === 'report') return verdict;
  if (!verdict.ok) throw new Error(`not published: ${verdict.reasons.join('; ')}`);

  need(opts, 'export', 'base-url', 'out');
  const exportDir = resolve(opts.export);
  const shipped = recipe.runs[String(recipe.chosen)];
  if (!shipped.model.export || resolve(shipped.model.export) !== exportDir) {
    throw new Error(`seed ${recipe.chosen} was scored from ${shipped.model.export}; pass that as --export`);
  }
  const hostConfig = JSON.parse(readFileSync(join(exportDir, FILES.hostConfig), 'utf8'));
  if (hostConfig.architecture !== arch) throw new Error(`${exportDir} holds a ${hostConfig.architecture} export`);
  const version = (published?.version ?? 0) + 1;
  const folder = join(opts.out, opts.model, String(version));
  mkdirSync(folder, { recursive: true });
  const files = {};
  for (const [role, name] of Object.entries(FILES)) {
    const src = join(exportDir, name);
    if (!existsSync(src)) throw new Error(`${src} is missing`);
    copyFileSync(src, join(folder, name));
    files[role] = { url: `${opts['base-url'].replace(/\/$/, '')}/${opts.model}/${version}/${name}`, ...fileInfo(src) };
  }
  const entry = {
    version, architecture: hostConfig.architecture, minHostVersion: hostConfig.graphContract,
    recipe: recipe.recipe, seed: recipe.chosen, scores: devScores(shipped), means: recipe.means, accepted: verdict.accepted, files,
  };
  const manifest = withModel(current, opts.model, entry);
  writeFileSync(join(opts.out, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  log(`wrote ${join(opts.out, 'manifest.json')} with ${opts.model} version ${version}; upload ${folder} first`);
  return manifest;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
