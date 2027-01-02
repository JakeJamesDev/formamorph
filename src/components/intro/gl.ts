/** The most pixels a frame shades, so a 4K screen does not slow a weak graphics card. */
const MAX_PIXELS = 4_500_000;

/** Opens the graphics card. A software renderer cannot keep up with a full-screen shader, so it is refused. */
export function openGl(canvas: HTMLCanvasElement, antialias = false): WebGL2RenderingContext {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias, failIfMajorPerformanceCaveat: true });
  if (!gl) throw new Error('No WebGL2');
  return gl;
}

export type Program = ReturnType<typeof compile>;

/** A linked program with its uniforms looked up once. */
export function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('No shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Shader link failed: ${gl.getProgramInfoLog(program) ?? ''}`);
  const places = new Map<string, WebGLUniformLocation | null>();
  const uniform = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name) ?? null;
  };
  return { program, uniform };
}

/** Makes vertex arrays that hold the corners of a square in attribute 0. */
export function squareMaker(gl: WebGL2RenderingContext): () => WebGLVertexArrayObject {
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  return () => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return array;
  };
}

export function makeTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
  for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
  return texture;
}

/** Sizes a canvas for the screen, up to `most` pixels, and returns its pixels per CSS pixel. */
export function fitCanvas(canvas: HTMLCanvasElement, width: number, height: number, most = MAX_PIXELS): number {
  const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(most / (width * height)));
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  return ratio;
}
