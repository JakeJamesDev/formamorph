// Makes the Kokoro model file Formamorph hosts: the official ONNX export with one layer rewritten
// (scripts/kokoroLayerPatch.mjs). Usage: node scripts/patchKokoroModel.mjs [--in model.onnx] [--out dir]
// Without --in, the official file is downloaded. Writes <out>/onnx/model.onnx and prints both checksums.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { KOKORO_UPSAMPLE_OUTPUT, replaceConvTranspose } from './kokoroLayerPatch.mjs'

const SOURCE_REPO = 'onnx-community/Kokoro-82M-v1.0-ONNX'
const SOURCE_URL = `https://huggingface.co/${SOURCE_REPO}/resolve/main/onnx/model.onnx`

const args = process.argv.slice(2)
const option = (name) => {
  const at = args.indexOf(name)
  return at < 0 ? undefined : args[at + 1]
}
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

async function download(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Download failed (${response.status}) for ${url}`)
  return new Uint8Array(await response.arrayBuffer())
}

const input = option('--in')
const outDir = option('--out') ?? '.scratch/kokoro-patched'
console.log(input ? `Reading ${input}` : `Downloading ${SOURCE_URL}`)
const stock = input ? new Uint8Array(readFileSync(input)) : await download(SOURCE_URL)
const { model, info } = replaceConvTranspose(stock, KOKORO_UPSAMPLE_OUTPUT)

const outFile = path.join(outDir, 'onnx', 'model.onnx')
mkdirSync(path.dirname(outFile), { recursive: true })
writeFileSync(outFile, model)
console.log(`Layer: ${JSON.stringify(info)}`)
console.log(`Source  ${stock.length} bytes  sha256 ${sha256(stock)}`)
console.log(`Patched ${model.length} bytes  sha256 ${sha256(model)}`)
console.log(`Wrote ${outFile}`)
