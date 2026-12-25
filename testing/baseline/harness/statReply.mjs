// The stat pass's reply as the game asks for it and reads it, for the probes that run on plain node.
import { loadSrc } from "./loadSrc.mjs";

const game = await loadSrc(`
  export { createStatRequest, readStatResponse, statRequestSchema } from "@/lib/statRequest";
  export { responseFormat } from "@/lib/aiRequest/responseSchema";
  export { statSchemaCap } from "@/lib/turnPipeline/turnPasses";`);

/** One stat request over a case file's stats, all global: its schema, its token cap, and the reader for its replies. */
export function statReply(stats) {
  const snapshot = game.createStatRequest(stats.map((s) => ({ type: "number", regen: 0, descriptors: [], ...s, id: s.name })));
  return {
    responseFormat: game.responseFormat(game.statRequestSchema(snapshot)),
    maxTokens: game.statSchemaCap(stats.length),
    /** `changes` holds each moved stat's value change by lowercased name; `unknown` the names the game drops. */
    read(raw) {
      const { updates, diagnostics } = game.readStatResponse(raw, snapshot);
      const names = (reason) => diagnostics.filter((d) => d.reason === reason).map((d) => d.name);
      return {
        changes: Object.fromEntries(updates.filter((u) => u.value).map((u) => [u.name.toLowerCase(), u.value])),
        unknown: names("unknown"),
        unreadable: updates.length === 0 && names("invalid").length > 0,
      };
    },
  };
}
