// Usage: node analyze.mjs <baseline.json> <tester.json>
// Lists the steps where the tester's card differs from the processor far more than a healthy card does.
import { readFileSync } from "fs";
const [basePath, testPath] = process.argv.slice(2);
const base = JSON.parse(readFileSync(basePath, "utf8")), test = JSON.parse(readFileSync(testPath, "utf8"));
const healthy = new Map(base.steps.map((s) => [s.out, s]));
const flagged = [];
for (const s of test.steps) {
  const h = healthy.get(s.out);
  if (!h) continue;
  const bad = s.shape || (s.bad ?? 0) > (h.bad ?? 0) || s.rel > Math.max(10 * h.rel, h.rel + 0.05);
  if (bad) flagged.push({ ...s, healthy: h.rel });
}
console.log(`card: ${test.adapter}`);
console.log(`final audio error: normal ${test.plain?.rel?.toFixed(4)} (healthy ${base.plain.rel.toFixed(4)}), test model ${test.instrumented?.rel?.toFixed(4)} (healthy ${base.instrumented.rel.toFixed(4)})`);
console.log(`steps: ${test.steps.length} compared, ${flagged.length} flagged`);
for (const s of flagged.slice(0, 12)) console.log(`  #${s.node} ${s.op} ${s.out} dims=${s.dims} rel=${s.shape ?? s.rel.toFixed(4)} healthy=${s.healthy.toFixed(6)} bad=${s.bad ?? 0}`);
const byOp = {};
for (const s of flagged) byOp[s.op] = (byOp[s.op] ?? 0) + 1;
console.log("flagged by step type:", JSON.stringify(byOp));
