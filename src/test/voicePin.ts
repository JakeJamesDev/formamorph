/** A voice model pin with small files, in place of the 310 MB one. */
export default {
  repo: 'Fixture/Voice',
  revision: 'abc123',
  files: [{ path: 'config.json', size: 40 }, { path: 'onnx/model.onnx', size: 4000 }],
};
