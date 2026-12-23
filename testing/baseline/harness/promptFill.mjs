// Prompt reading and chip filling for the probes that run on plain node. The render is the game's own, bundled from
// src at startup; the probe supplies the chip values. A chip with no value throws, so no request carries a raw tag.
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HARNESS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HARNESS_DIR, "../../..");

const bundled = await build({
  stdin: {
    resolveDir: HARNESS_DIR, loader: "ts",
    contents: `
      export { parsePromptTemplate, renderPromptTemplate } from "@/lib/promptTemplate";
      export { splitToken } from "@/lib/promptVariables";
      export { PLAYER_NAME_HEADER_KEY } from "@/lib/builtinPlaceholders";
      export { lengthGuidance } from "@/lib/outputLength";
      export { markdownGuidance } from "@/components/game/GamePrompts";
      export { leftoverTags } from "./promptTags";`,
  },
  bundle: true, format: "esm", write: false, platform: "node", logLevel: "error",
  alias: { "@": path.join(REPO_ROOT, "src") }, loader: { ".json": "json" },
});
const game = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`);

const ESCAPES = { n: "\n", t: "\t", r: "\r", "\n": "" };

/** The text of one prompt constant in a GamePrompts.ts source, as the game sees it: escapes and line continuations read. */
export function readPrompt(source, name) {
  const at = source.indexOf(`${name} = \``);
  if (at === -1) throw new Error(`missing ${name}`);
  const from = source.indexOf("`", at) + 1;
  const body = /^(?:\\[\s\S]|[^`\\])*/.exec(source.slice(from))[0].replace(/\r\n/g, "\n");
  if (/(?<!\\)\$\{/.test(body)) throw new Error(`${name} is built from other constants, so its source text is not the prompt`);
  return body.replace(/\\([\s\S])/g, (_, c) => ESCAPES[c] ?? c);
}

/** The Markdown guidance the game sends while Markdown output is on. */
export const MARKDOWN_GUIDANCE = game.markdownGuidance(true);

// What the game renders at default settings in a world with no persona, weather, items or effects.
const DEFAULTS = {
  "<LENGTH GUIDANCE>": game.lengthGuidance("auto", 380),
  "<MARKDOWN GUIDANCE>": MARKDOWN_GUIDANCE,
  "<LANGUAGE>": "",
  "<PERSONA>": "", "<PERSONA|name>": "", "<WEATHER>": "", "<INVENTORY>": "", "<EFFECTS>": "",
  "<ENTITIES|known.markdown>": "",
};

// The variant parts that name a different thing. The rest (summary, markdown, presence…) only change how it reads.
const SCOPES = ["before", "sublocations", "reachable", "destinations", "known", "parent", "name"];
const subject = (token) => {
  const parts = game.splitToken(token);
  if (!parts) throw new Error(`${token} is not a prompt chip`);
  const variant = parts.variantId?.split(".") ?? [];
  return `${parts.base}${SCOPES.find((s) => variant.includes(s)) ?? ""}`;
};

/**
 * A prompt with its chips filled. A value answers its own chip, then any chip about the same thing: a value for
 * `<ENTITIES|markdown>` also fills `<ENTITIES|roster.presence.markdown>`, but never `<ENTITIES|reachable.markdown>`.
 * `N/A` or an empty value drops a chip that has a header, as in the game.
 */
export function fillPrompt(template, values = {}) {
  const bySubject = new Map(Object.entries({ ...DEFAULTS, ...values }).filter(([k]) => k !== game.PLAYER_NAME_HEADER_KEY).map(([k, v]) => [subject(k), v]));
  const resolved = { ...values };
  for (const segment of game.parsePromptTemplate(template)) {
    if (segment.type !== "variable") continue;
    const { key } = game.splitToken(segment.token);
    const value = resolved[key] ?? bySubject.get(subject(key));
    if (value !== undefined) resolved[key] = value;
  }
  resolved[game.PLAYER_NAME_HEADER_KEY] ??= bySubject.get("<PERSONA>name") || "Player";
  // Tags are checked on the template alone, so a value may quote one.
  const blank = Object.fromEntries(Object.keys(resolved).map((k) => [k, "x"]));
  const left = game.leftoverTags(game.renderPromptTemplate(template, blank));
  if (left.length) throw new Error(`no value for ${left.join(", ")}`);
  return game.renderPromptTemplate(template, resolved).trimEnd();
}

/**
 * The prompt's own wording around a recorded system message's data: the text before its first chip, the recorded text
 * from `start` to `end`, then the prompt from `end` on.
 */
export function splicePrompt(template, recorded, start, end) {
  const [head] = game.parsePromptTemplate(template);
  const tail = template.indexOf(end);
  const data = [recorded.indexOf(start), recorded.indexOf(end)];
  if (head.type !== "text" || tail === -1 || data.includes(-1)) throw new Error(`cannot splice: "${start}" or "${end}" is missing`);
  return `${head.value.trimEnd()}\n\n${recorded.slice(...data).trimEnd()}\n\n${fillPrompt(template.slice(tail))}`;
}
