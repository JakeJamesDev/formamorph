import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bootstrap, conll, gate, main } from "./manifest.mjs";

// A document whose MUC, B³ and CEAFe precision and recall all equal f.
const doc = (f: number) => [0, 1, 2].map(() => [f * 100, 100, f * 100, 100]);
const docs = (fs: number[]) => Object.fromEntries(fs.map((f, i) => [`d${String(i).padStart(2, "0")}`, doc(f)]));
const dev = (fs: number[], sha256: string) => ({ f1: 0, sha256, docs: docs(fs) });
const links = (f: number) => ({ sha256: "g", links: { tp: f * 100, fp: 100 - f * 100, fn: 100 - f * 100 } });
const N = (f: number, n = 20) => Array<number>(n).fill(f);

interface Opts { test?: number[]; lit?: number[]; narrationDev?: number[]; real?: number; blind?: number; checks?: Record<string, boolean>; checksSha?: string; testSha?: string; exportDir?: string }
const scores = (o: Opts = {}) => ({
  model: { arch: "fcoref", export: o.exportDir },
  dev: {
    "narration-test": dev(o.test ?? N(0.6), o.testSha ?? "t"), "litbank-test": dev(o.lit ?? N(0.5), "l"),
    "litbank-dev": dev(N(0.5), "ld"), "narration-dev": dev(o.narrationDev ?? N(0.7), "nd"),
  },
  gold: { real: links(o.real ?? 0.9), blind: links(o.blind ?? 0.6), hard: links(0.8), checks: { sha256: o.checksSha ?? "c", results: o.checks ?? {} } },
});
const recipe = (seeds: ReturnType<typeof scores>[], chosen = 1) => ({
  recipe: "small-r", arch: "fcoref", seeds: seeds.map((_, i) => i + 1), chosen, means: { dev: { "narration-test": 0.7 } },
  runs: Object.fromEntries(seeds.map((s, i) => [String(i + 1), s])),
});
const BASE = scores();
const BETTER = { test: N(0.7) };
const NOISY = N(0.6).map((_, i) => (i % 2 ? 0.92 : 0.3));

describe("conll", () => {
  it("sums each metric's counts over the documents before taking F1", () => {
    expect(conll(docs([0.5, 1]), ["d00", "d01"])).toBeCloseTo(0.75, 12);
    expect(conll(docs([0.5, 1]), ["d00", "d00", "d01"])).toBeCloseTo(2 / 3, 12);
  });
});

describe("bootstrap", () => {
  it("is deterministic and bounds a uniform gain at the gain", () => {
    const a = bootstrap(docs(N(0.6)), [docs(N(0.7))]);
    expect(a).toEqual(bootstrap(docs(N(0.6)), [docs(N(0.7))]));
    expect(a.lower).toBeCloseTo(0.1, 12);
  });

  it("puts the lower bound below zero for a gain that rests on a few documents", () => {
    const r = bootstrap(docs(N(0.6)), [docs(NOISY)]);
    expect(r.change).toBeGreaterThan(0);
    expect(r.lower).toBeLessThan(0);
  });

  it("measures the mean of the seeds, not one seed", () => {
    const r = bootstrap(docs(N(0.6)), [docs(N(0.7)), docs(N(0.4))]);
    expect(r.change).toBeCloseTo(-0.05, 12);
    expect(r.lower).toBeCloseTo(-0.05, 12);
  });

  it("refuses documents that differ between baseline and candidate", () => {
    expect(() => bootstrap(docs(N(0.6, 3)), [docs(N(0.6, 4))])).toThrow(/different documents/);
  });
});

describe("gate", () => {
  it("passes a recipe that gains on narration test and holds every guard", () => {
    expect(gate(recipe([scores(BETTER), scores(BETTER), scores(BETTER)]), BASE)).toMatchObject({ ok: true, reasons: [] });
  });

  it("refuses a narration-test gain whose lower bound is not above zero", () => {
    const v = gate(recipe([scores({ test: NOISY })]), BASE);
    expect(v.ok).toBe(false);
    expect(v.reasons[0]).toMatch(/^narration-test: the change's 95% lower bound is -/);
  });

  it("holds litbank-test to a drop of 0.015 on the seed mean", () => {
    expect(gate(recipe([scores({ ...BETTER, lit: N(0.48) }), scores({ ...BETTER, lit: N(0.49) })]), BASE).ok).toBe(true);
    expect(gate(recipe([scores({ ...BETTER, lit: N(0.4849) })]), BASE).reasons).toEqual(["litbank-test: -0.0151 is below the allowed -0.015"]);
  });

  it("holds gold real and blind to a drop of 0.02 in link F1", () => {
    expect(gate(recipe([scores({ ...BETTER, real: 0.88, blind: 0.58 })]), BASE).ok).toBe(true);
    expect(gate(recipe([scores({ ...BETTER, real: 0.8799 })]), BASE).reasons).toEqual(["real: -0.0201 is below the allowed -0.02"]);
    expect(gate(recipe([scores({ ...BETTER, blind: 0.5799 })]), BASE).reasons).toEqual(["blind: -0.0201 is below the allowed -0.02"]);
  });

  it("reports litbank-dev, narration-dev and gold hard without gating them", () => {
    const v = gate(recipe([scores({ ...BETTER, narrationDev: N(0.1) })]), BASE);
    expect(v.ok).toBe(true);
    expect(v.rows.map((r: { kind: string; set: string }) => `${r.kind} ${r.set}`)).toEqual([
      "dev narration-test", "dev litbank-test", "dev litbank-dev", "dev narration-dev", "gold real", "gold blind", "gold hard"]);
    expect(v.rows[3].change).toBeCloseTo(-0.6, 12);
  });

  it("refuses a gated set scored from a different file or missing from the baseline", () => {
    expect(gate(recipe([scores({ ...BETTER, testSha: "t2" })]), BASE).reasons[0]).toMatch(/^narration-test: the baseline and candidate scored different files/);
    const bare = scores();
    delete (bare.dev as Record<string, unknown>)["litbank-test"];
    expect(gate(recipe([scores(BETTER)]), bare).reasons).toEqual(["litbank-test: missing from the baseline scores"]);
  });

  describe("checks", () => {
    const base = scores({ checks: { "p/lead-its": true, "p/first-name": true, "p/matron": false } });
    const cand = (checks: Record<string, boolean>, chosen = 1) =>
      recipe([scores({ ...BETTER, checks }), scores({ ...BETTER, checks: { "p/lead-its": true, "p/first-name": true, "p/matron": false } })], chosen);

    it("refuses a check the published model passes and the shipped seed fails", () => {
      const v = gate(cand({ "p/lead-its": false, "p/first-name": true, "p/matron": false }), base);
      expect(v.reasons).toEqual(["check p/lead-its: passes on the published model, fails on seed 1"]);
      expect(v.failed).toEqual(["p/lead-its", "p/matron"]);
    });

    it("judges only the shipped seed's checks", () => {
      expect(gate(cand({ "p/lead-its": false, "p/first-name": true, "p/matron": false }, 2), base).ok).toBe(true);
    });

    it("ships a newly failed check named in --accept and records it", () => {
      const v = gate(cand({ "p/lead-its": false, "p/first-name": true, "p/matron": false }), base, ["p/lead-its"]);
      expect(v).toMatchObject({ ok: true, accepted: ["p/lead-its"] });
    });

    it("never blocks on a check the published model already failed", () => {
      expect(gate(cand({ "p/lead-its": true, "p/first-name": true, "p/matron": false }), base).ok).toBe(true);
    });

    it("refuses an --accept that names no newly failed check", () => {
      const v = gate(cand({ "p/lead-its": true, "p/first-name": true, "p/matron": false }), base, ["p/matron", "p/typo"]);
      expect(v.reasons).toEqual(["--accept p/matron: not a check this candidate newly fails", "--accept p/typo: not a check this candidate newly fails"]);
    });

    it("refuses checks scored from different files or not scored at all", () => {
      expect(gate(recipe([scores({ ...BETTER, checksSha: "c2" })]), base).reasons[0]).toMatch(/^checks: the baseline and candidate scored different files/);
      const bare = scores();
      delete (bare.gold as Record<string, unknown>).checks;
      expect(gate(recipe([scores(BETTER)]), bare).reasons).toEqual(["checks: missing from the baseline scores"]);
    });
  });
});

describe("main", () => {
  let dir: string, exp: string, pub: string, out: string, current: string;
  const write = (path: string, data: unknown) => writeFileSync(path, typeof data === "string" ? data : JSON.stringify(data));
  const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
  const quiet = () => undefined;
  const exportFolder = (path: string, graphA: string) => {
    mkdirSync(path);
    write(join(path, "graph_a.onnx"), graphA);
    write(join(path, "graph_b.onnx"), "graph b");
    write(join(path, "tokenizer.json"), "{}");
    write(join(path, "host-config.json"), { architecture: "fcoref", graphContract: 1 });
  };
  const file = (name: string, data: unknown) => (write(join(dir, name), data), join(dir, name));

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "coref-manifest-"));
    exp = join(dir, "seed1");
    pub = join(dir, "published");
    out = join(dir, "out");
    exportFolder(exp, "candidate graph a");
    exportFolder(pub, "published graph a");
    const files = {
      graph_a: { sha256: sha(join(pub, "graph_a.onnx")) },
      graph_b: { sha256: sha(join(pub, "graph_b.onnx")) },
      tokenizer: { sha256: sha(join(pub, "tokenizer.json")) },
    };
    current = file("current.json", { format: 1, models: { big: { version: 4 }, small: { version: 1, files } } });
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const run = (command: string, r: unknown, base: unknown) =>
    main([command, "--model", "small", "--scores", file("recipe.json", r), "--baseline", file("baseline.json", base), "--current", current,
      "--export", exp, "--base-url", "https://models.example/coref/", "--out", out], quiet);
  const good = () => recipe([scores({ ...BETTER, exportDir: exp }), scores({ ...BETTER, exportDir: join(dir, "seed2") })]);

  it("publishes the shipped seed's export with its recipe, seed, scores and accepted checks", async () => {
    const manifest = await run("publish", good(), scores({ exportDir: pub }));
    const entry = manifest.models.small;
    expect(manifest.models.big).toEqual({ version: 4 });
    expect(entry).toMatchObject({ version: 2, architecture: "fcoref", minHostVersion: 1, recipe: "small-r", seed: 1, accepted: [] });
    expect(entry.scores["narration-test"]).toEqual({ f1: 0, sha256: "t" });
    expect(entry.files.graph_a).toEqual({ url: "https://models.example/coref/small/2/graph_a.onnx", size: 17, sha256: sha(join(exp, "graph_a.onnx")) });
    expect(readFileSync(join(out, "small", "2", "graph_a.onnx"), "utf8")).toBe("candidate graph a");
  });

  it("refuses a baseline that is not the published export", async () => {
    write(join(pub, "graph_a.onnx"), "retrained graph a");
    await expect(run("report", good(), scores({ exportDir: pub }))).resolves.toMatchObject({ ok: false });
    await expect(run("publish", good(), scores({ exportDir: pub }))).rejects.toThrow(/is not published version 1 \(graph_a differ\)/);
  });

  it("refuses a failing gate and writes nothing", async () => {
    await expect(run("publish", recipe([scores({ exportDir: exp })]), scores({ exportDir: pub }))).rejects.toThrow(/lower bound/);
    expect(existsSync(join(out, "manifest.json"))).toBe(false);
  });

  it("refuses an --export other than the shipped seed's", async () => {
    const r = good();
    r.chosen = 2;
    await expect(run("publish", r, scores({ exportDir: pub }))).rejects.toThrow(/seed 2 was scored from .*seed2; pass that as --export/);
  });

  it("passes a first publish, with nothing at --current, whatever the gate says", async () => {
    current = join(dir, "none-yet.json");
    const manifest = await run("publish", recipe([scores({ exportDir: exp })]), scores({ exportDir: pub }));
    expect(manifest.models.small).toMatchObject({ version: 1, seed: 1, accepted: [] });
  });

  it("refuses a single scores file in place of a recipe summary", async () => {
    await expect(run("report", scores(), scores({ exportDir: pub }))).rejects.toThrow(/not a recipe summary/);
  });

  it("needs --baseline", async () => {
    await expect(main(["report", "--model", "small", "--scores", file("recipe.json", good()), "--current", current], quiet)).rejects.toThrow(/missing --baseline/);
  });
});
