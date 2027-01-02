// Under vitest, every import of a bundled world, `?raw` or JSON, gets the world with its images stripped.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { stripValue } from './stripWorldImages.mjs'

const WORLD = /[\\/]defaultworlds[\\/][^\\/?]+\.json(\?raw)?$/
// Each suffix keeps the `raw` query so vite's JSON plugin leaves the module alone.
const AS_TEXT = { suffix: '?raw&stripped', render: (text) => `export default ${JSON.stringify(text)}` }
const AS_JSON = { suffix: '?raw&stripped-json', render: (text) => `export default JSON.parse(${JSON.stringify(text)})` }

/** A bundled world's text with every image stripped, as a test's seeder reads it. */
export const strippedWorldText = (source) => JSON.stringify(stripValue(JSON.parse(source)))

const CACHE_DIR = path.resolve(import.meta.dirname, '../node_modules/.cache/formamorph-stripped-worlds')
const RULE = readFileSync(path.resolve(import.meta.dirname, 'stripWorldImages.mjs'), 'utf8')

/** A bundled world file's {@link strippedWorldText}, kept on disk until the file or the strip rule changes. */
export function strippedWorldFile(file, cacheDir = CACHE_DIR) {
  const { mtimeMs, size } = statSync(file)
  const stamp = createHash('sha256').update(JSON.stringify([mtimeMs, size, RULE])).digest('hex')
  // One entry per checkout and world, so an edit replaces its own.
  const entry = path.join(cacheDir, createHash('sha256').update(path.resolve(file)).digest('hex'))
  try {
    const kept = readFileSync(entry, 'utf8')
    if (kept.startsWith(stamp)) return kept.slice(stamp.length)
  } catch {
    // Not kept yet.
  }
  const text = strippedWorldText(readFileSync(file, 'utf8'))
  mkdirSync(cacheDir, { recursive: true })
  // A rename is atomic, so a parallel reader never sees half a file.
  const temp = `${entry}.${process.pid}.tmp`
  writeFileSync(temp, stamp + text)
  renameSync(temp, entry)
  return text
}

/** Marks an id as virtual. Vitest keys its module cache on such a module's own text, not on the whole world file. */
export const VIRTUAL = '\0'

/** @returns {import('vite').Plugin} */
export function stripSeededWorlds() {
  return {
    name: 'strip-seeded-worlds',
    enforce: 'pre',
    apply: (_, { command }) => !!process.env.VITEST && command === 'serve',
    async resolveId(source, importer) {
      const match = importer ? WORLD.exec(source) : null
      if (!match) return null
      const resolved = await this.resolve(source, importer, { skipSelf: true })
      if (!resolved) return null
      const isRaw = !!match[1]
      return VIRTUAL + resolved.id.split('?')[0] + (isRaw ? AS_TEXT : AS_JSON).suffix
    },
    load(id) {
      const mode = [AS_TEXT, AS_JSON].find(({ suffix }) => id.endsWith(suffix))
      if (!mode) return null
      const file = id.slice(VIRTUAL.length, -mode.suffix.length)
      this.addWatchFile(file)
      return mode.render(strippedWorldFile(file))
    },
  }
}
