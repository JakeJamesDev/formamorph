// @vitest-environment node
import * as ort from 'onnxruntime-web';
import { describe, expect, it } from 'vitest';
import { replaceConvTranspose } from './kokoroLayerPatch.mjs';

// --- A minimal ONNX writer for the fixture models; the runtime is the judge of both models. ---
const enc = new TextEncoder();
function varint(value) {
  const out = [];
  while (value >= 128) {
    out.push((value % 128) | 0x80);
    value = Math.floor(value / 128);
  }
  out.push(value);
  return out;
}
const key = (field, wire) => varint(field * 8 + wire);
const msg = (field, bytes) => [...key(field, 2), ...varint(bytes.length), ...bytes];
const str = (field, s) => msg(field, enc.encode(s));
const num = (field, v) => [...key(field, 0), ...varint(v)];
const ints = (name, values) => msg(5, [...str(1, name), ...values.flatMap((v) => num(8, v)), ...num(20, 7)]);
const int = (name, v) => msg(5, [...str(1, name), ...num(3, v), ...num(20, 2)]);
const floats = (name, dims, data) =>
  msg(5, [...dims.flatMap((d) => num(1, d)), ...num(2, 1), ...str(8, name), ...msg(9, new Uint8Array(Float32Array.from(data).buffer))]);
// ValueInfoProto with a float tensor type and no shape.
const floatValue = (field, name) => msg(field, [...str(1, name), ...msg(2, msg(1, num(1, 1)))]);

const LAYER_OUT = 'up/out';
const series = (count, seed) => Array.from({ length: count }, (_, i) => Math.sin(seed + i * 0.7) * 0.5);

/** x -> ConvTranspose -> `up/out` -> Relu -> y, with `up/out` also a model output. */
function layerModel({ cin = 3, cout = 2, kernel, attrs, bias = true, opset = 20, op = 'ConvTranspose' }) {
  const layerInputs = bias ? ['x', 'w', 'b'] : ['x', 'w'];
  const graph = [
    ...msg(1, [...layerInputs.flatMap((s) => str(1, s)), ...str(2, LAYER_OUT), ...str(3, 'up'), ...str(4, op), ...attrs.flat()]),
    ...msg(1, [...str(1, LAYER_OUT), ...str(2, 'y'), ...str(3, 'relu'), ...str(4, 'Relu')]),
    ...str(2, 'fixture'),
    ...floats('w', [cin, cout, kernel], series(cin * cout * kernel, 1)),
    ...(bias ? floats('b', [cout], series(cout, 2)) : []),
    ...floatValue(11, 'x'),
    ...floatValue(12, 'y'),
    ...floatValue(12, LAYER_OUT),
  ];
  return Uint8Array.from([...num(1, 8), ...msg(7, graph), ...msg(8, [...str(1, ''), ...num(2, opset)])]);
}

async function run(model, length, cin = 3) {
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
  try {
    const out = await session.run({ x: new ort.Tensor('float32', Float32Array.from(series(cin * length, 3)), [1, cin, length]) });
    return { layer: out[LAYER_OUT], y: out.y };
  } finally {
    await session.release();
  }
}

const CASES = [
  { name: "Kokoro's faulty layer settings", kernel: 12, attrs: [ints('kernel_shape', [12]), ints('strides', [6]), ints('pads', [3, 3])] },
  { name: 'a stride of 10', kernel: 20, attrs: [ints('kernel_shape', [20]), ints('strides', [10]), ints('pads', [5, 5])] },
  { name: 'output padding', kernel: 3, attrs: [ints('kernel_shape', [3]), ints('strides', [2]), ints('pads', [1, 1]), ints('output_padding', [1])] },
  { name: 'uneven padding', kernel: 5, attrs: [ints('kernel_shape', [5]), ints('strides', [3]), ints('pads', [2, 0])] },
  { name: 'no stride and no padding attributes', kernel: 4, attrs: [ints('kernel_shape', [4])] },
  { name: 'no bias', kernel: 12, bias: false, attrs: [ints('kernel_shape', [12]), ints('strides', [6]), ints('pads', [3, 3])] },
];

describe('replaceConvTranspose', () => {
  it.each(CASES)('gives the same layer and model output with $name', async ({ kernel, attrs, bias }) => {
    const stock = layerModel({ kernel, attrs, bias });
    const { model: patched } = replaceConvTranspose(stock, LAYER_OUT);

    const want = await run(stock, 7);
    const got = await run(patched, 7);

    expect(got.layer.dims).toEqual(want.layer.dims);
    for (const name of ['layer', 'y']) {
      const diffs = Array.from(want[name].data, (v, i) => Math.abs(v - got[name].data[i]));
      expect(Math.max(...diffs)).toBeLessThan(1e-5);
    }
    // The output is not all zeros, so equal output is not an empty match.
    expect(Math.max(...Array.from(want.layer.data, Math.abs))).toBeGreaterThan(0.1);
  });

  it('leaves no ConvTranspose in the patched model', () => {
    const { model } = replaceConvTranspose(layerModel({ kernel: 12, attrs: [ints('kernel_shape', [12]), ints('strides', [6]), ints('pads', [3, 3])] }), LAYER_OUT);
    expect(new TextDecoder('latin1').decode(model)).not.toContain('ConvTranspose');
  });

  it('reports the padding it gives the Conv', () => {
    const { info } = replaceConvTranspose(layerModel({ kernel: 12, attrs: [ints('kernel_shape', [12]), ints('strides', [6]), ints('pads', [3, 3])] }), LAYER_OUT);
    expect(info).toMatchObject({ kernel: 12, stride: 6, pads: [3, 3], convPads: [8, 3] });
  });

  it.each([
    ['a layer name that is not in the model', layerModel({ kernel: 4, attrs: [ints('kernel_shape', [4])] }), 'missing/out', /No layer writes/],
    ['a layer of another type', layerModel({ kernel: 4, op: 'Conv', attrs: [ints('kernel_shape', [4])] }), LAYER_OUT, /not ConvTranspose/],
    ['a dilated layer', layerModel({ kernel: 4, attrs: [ints('kernel_shape', [4]), ints('dilations', [2])] }), LAYER_OUT, /Dilation and groups/],
    ['a grouped layer', layerModel({ kernel: 4, attrs: [ints('kernel_shape', [4]), int('group', 3)] }), LAYER_OUT, /Dilation and groups/],
    ['an opset below 13', layerModel({ kernel: 4, opset: 11, attrs: [ints('kernel_shape', [4])] }), LAYER_OUT, /below 13/],
    ['padding the kernel cannot cover', layerModel({ kernel: 2, attrs: [ints('kernel_shape', [2]), ints('strides', [4]), ints('pads', [0, 1])] }), LAYER_OUT, /padding is larger/],
    ['a file that is not a model', Uint8Array.from([...num(1, 8)]), LAYER_OUT, /not an ONNX model/],
  ])('refuses %s', (_name, model, output, message) => {
    expect(() => replaceConvTranspose(model, output)).toThrow(message);
  });
});
