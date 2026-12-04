// Rewrites one ConvTranspose layer of an ONNX model as zero insertion plus a plain Conv, with equal output.
// Some graphics drivers compute Kokoro's second upsampling layer wrong under WebGPU; the Conv form is correct there.

/** The output of the Kokoro layer that needs the rewrite. */
export const KOKORO_UPSAMPLE_OUTPUT = '/decoder/decoder/generator/ups.1/ConvTranspose_output_0'

const utf8 = new TextDecoder()
const toBytes = new TextEncoder()

function readVarint(buf, pos) {
  let value = 0
  let scale = 1
  let byte
  do {
    byte = buf[pos++]
    value += (byte & 0x7f) * scale
    scale *= 128
  } while (byte & 0x80)
  return [value, pos]
}

/** The protobuf fields of one message, by position; nested messages stay unparsed. */
function* fields(buf, start, end) {
  let pos = start
  while (pos < end) {
    const fieldStart = pos
    let key
    ;[key, pos] = readVarint(buf, pos)
    const field = Math.floor(key / 8)
    const wire = key % 8
    let from = pos
    let value
    if (wire === 0) [value, pos] = readVarint(buf, pos)
    else if (wire === 2) {
      let length
      ;[length, pos] = readVarint(buf, pos)
      from = pos
      pos += length
    } else if (wire === 5) pos += 4
    else if (wire === 1) pos += 8
    else throw new Error(`Unreadable model file (wire type ${wire} at byte ${fieldStart})`)
    yield { field, wire, fieldStart, from, to: pos, value }
  }
}

const text = (buf, f) => utf8.decode(buf.subarray(f.from, f.to))

function writeVarint(value) {
  const out = []
  while (value >= 128) {
    out.push((value % 128) | 0x80)
    value = Math.floor(value / 128)
  }
  out.push(value)
  return out
}
const tag = (field, wire) => writeVarint(field * 8 + wire)
const delimited = (field, bytes) => [...tag(field, 2), ...writeVarint(bytes.length), ...bytes]
const string = (field, s) => delimited(field, toBytes.encode(s))
const number = (field, v) => [...tag(field, 0), ...writeVarint(v)]
// AttributeProto: name 1, i 3, ints 8, type 20 (INT 2, INTS 7).
const intsAttr = (name, ints) => [...string(1, name), ...ints.flatMap((v) => number(8, v)), ...number(20, 7)]
const intAttr = (name, v) => [...string(1, name), ...number(3, v), ...number(20, 2)]
// GraphProto.node 1; NodeProto: input 1, output 2, name 3, op_type 4, attribute 5.
const node = (op, name, inputs, outputs, attrs = []) => delimited(1, [
  ...inputs.flatMap((s) => string(1, s)),
  ...outputs.flatMap((s) => string(2, s)),
  ...string(3, name),
  ...string(4, op),
  ...attrs.flatMap((a) => delimited(5, a)),
])
// GraphProto.initializer 5; TensorProto: dims 1, data_type 2 (INT64 7), name 8, raw_data 9.
const int64Tensor = (name, values) => delimited(5, [
  ...number(1, values.length),
  ...number(2, 7),
  ...string(8, name),
  ...delimited(9, new Uint8Array(BigInt64Array.from(values, BigInt).buffer)),
])

function findLayer(buf, outputName) {
  let graph = null
  let opset = 0
  // ModelProto: graph 7, opset_import 8 (domain 1, version 2).
  for (const f of fields(buf, 0, buf.length)) {
    if (f.field === 7 && f.wire === 2) graph = f
    if (f.field === 8 && f.wire === 2) {
      let domain = ''
      let version = 0
      for (const o of fields(buf, f.from, f.to)) {
        if (o.field === 1) domain = text(buf, o)
        if (o.field === 2) version = o.value
      }
      if (domain === '' || domain === 'ai.onnx') opset = version
    }
  }
  if (!graph) throw new Error('The file has no graph; it is not an ONNX model')
  for (const f of fields(buf, graph.from, graph.to)) {
    if (f.field !== 1 || f.wire !== 2) continue
    const layer = { span: f, inputs: [], outputs: [], op: '', attrs: {} }
    for (const p of fields(buf, f.from, f.to)) {
      if (p.field === 1) layer.inputs.push(text(buf, p))
      else if (p.field === 2) layer.outputs.push(text(buf, p))
      else if (p.field === 4) layer.op = text(buf, p)
      else if (p.field === 5) {
        let name = ''
        let single = null
        const ints = []
        for (const a of fields(buf, p.from, p.to)) {
          if (a.field === 1) name = text(buf, a)
          else if (a.field === 3) single = a.value
          else if (a.field === 4) single = text(buf, a)
          else if (a.field === 8 && a.wire === 0) ints.push(a.value)
          else if (a.field === 8 && a.wire === 2) {
            let pos = a.from
            let v
            while (pos < a.to) {
              ;[v, pos] = readVarint(buf, pos)
              ints.push(v)
            }
          }
        }
        layer.attrs[name] = ints.length ? ints : single
      }
    }
    if (layer.outputs[0] === outputName) return { graph, opset, layer }
  }
  throw new Error(`No layer writes "${outputName}"`)
}

/**
 * The model with the 1-D ConvTranspose that writes `outputName` replaced by Unsqueeze, Pad, Reshape and Conv,
 * the kernel transposed and reversed by graph nodes so the weights stay as they are.
 */
export function replaceConvTranspose(model, outputName) {
  const { graph, opset, layer } = findLayer(model, outputName)
  if (layer.op !== 'ConvTranspose') throw new Error(`"${outputName}" comes from ${layer.op}, not ConvTranspose`)
  // Unsqueeze takes its axes as an input from opset 13.
  if (opset < 13) throw new Error(`Model opset ${opset} is below 13`)
  const a = layer.attrs
  const kernel = a.kernel_shape?.[0]
  const stride = a.strides?.[0] ?? 1
  const [padStart, padEnd] = a.pads ?? [0, 0]
  const outputPadding = a.output_padding?.[0] ?? 0
  if (!kernel || a.kernel_shape.length !== 1) throw new Error('Only a 1-D layer with kernel_shape is supported')
  if ((a.dilations?.[0] ?? 1) !== 1 || (a.group ?? 1) !== 1) throw new Error('Dilation and groups are not supported')
  if (a.auto_pad && a.auto_pad !== 'NOTSET') throw new Error(`auto_pad ${a.auto_pad} is not supported`)
  if (a.output_shape) throw new Error('output_shape is not supported')
  // The inserted zeros after the last sample stand in for stride-1 of the end padding.
  const convPads = [kernel - 1 - padStart, kernel - 1 - padEnd - (stride - 1) + outputPadding]
  if (convPads.some((v) => v < 0)) throw new Error('The layer padding is larger than its kernel allows')

  const [x, w, b] = layer.inputs
  const p = `${outputName}/as_conv/`
  const added = Uint8Array.from([
    ...int64Tensor(`${p}axes3`, [3]),
    ...int64Tensor(`${p}pads`, [0, 0, 0, 0, 0, 0, 0, stride - 1]),
    ...int64Tensor(`${p}shape`, [0, 0, -1]),
    ...int64Tensor(`${p}starts`, [-1]),
    ...int64Tensor(`${p}ends`, [-(2n ** 62n)]),
    ...int64Tensor(`${p}axes2`, [2]),
    ...int64Tensor(`${p}steps`, [-1]),
    // Zero insertion: each sample, then stride-1 zeros.
    ...node('Unsqueeze', `${p}unsqueeze`, [x, `${p}axes3`], [`${p}x4`]),
    ...node('Pad', `${p}pad`, [`${p}x4`, `${p}pads`], [`${p}x4z`]),
    ...node('Reshape', `${p}reshape`, [`${p}x4z`, `${p}shape`], [`${p}xz`]),
    // The kernel as a Conv kernel: channels swapped, taps reversed.
    ...node('Transpose', `${p}transpose`, [w], [`${p}wt`], [intsAttr('perm', [1, 0, 2])]),
    ...node('Slice', `${p}flip`, [`${p}wt`, `${p}starts`, `${p}ends`, `${p}axes2`, `${p}steps`], [`${p}wf`]),
    ...node('Conv', `${p}conv`, b ? [`${p}xz`, `${p}wf`, b] : [`${p}xz`, `${p}wf`], [outputName], [
      intsAttr('kernel_shape', [kernel]),
      intsAttr('strides', [1]),
      intsAttr('pads', convPads),
      intsAttr('dilations', [1]),
      intAttr('group', 1),
    ]),
  ])

  // The graph without the old node, with the new fields appended; the runtime orders nodes itself.
  const before = model.subarray(graph.from, layer.span.fieldStart)
  const after = model.subarray(layer.span.to, graph.to)
  const head = Uint8Array.from([...tag(7, 2), ...writeVarint(before.length + after.length + added.length)])
  const parts = [model.subarray(0, graph.fieldStart), head, before, after, added, model.subarray(graph.to)]
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return { model: out, info: { opset, kernel, stride, pads: [padStart, padEnd], outputPadding, convPads } }
}
