// Loads game modules into a probe that runs on plain node: the entry's exports, bundled from src at startup.
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HARNESS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HARNESS_DIR, "../../..");

export async function loadSrc(contents) {
  const bundled = await build({
    stdin: { resolveDir: HARNESS_DIR, loader: "ts", contents },
    bundle: true, format: "esm", write: false, platform: "node", logLevel: "error",
    alias: { "@": path.join(REPO_ROOT, "src") }, loader: { ".json": "json" },
    // The build constants that vite.config.js supplies; plain node has none.
    define: {
      "import.meta.env": JSON.stringify({ MODE: "probe", DEV: false, PROD: true }),
      __APP_VERSION__: '"probe"', __BUILD_TARGET__: '""', __AVATAR_SET__: '""',
    },
  });
  return import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`);
}
