import type { Rgb } from './color';
import { distanceField } from './distanceField';
import { MAX_DROPS, PAGE_FRAGMENT, PAGE_VERTEX, PEN_FRAGMENT, PEN_VERTEX } from './inkShaders';
import type { Lettering } from './lettering';

/** The page's width in glyph units at the size the word is fitted for. */
const FIT_WIDTH = 1448;
const FIT_HEIGHT = 380;
/** The most pixels a frame shades, so a 4K screen does not slow a weak graphics card. */
const MAX_PIXELS = 4_500_000;
/** The distance field's longer side. */
const FIELD_CELLS = 640;
/** Page units the field covers past the screen. */
const FIELD_MARGIN = 100;
/** Numbers per piece of a stroke: both ends, both radii, both times, and whether it is colored. */
const PIECE = 9;

export interface InkColors { edge: Rgb; center: Rgb; forma: Rgb; stops: [Rgb, Rgb, Rgb]; dark: boolean }

/** One moment of the page, in glyph units around the word's middle. */
export interface PageMoment {
  time: number;
  /** Pen time written so far. */
  written: number;
  stage: 0 | 1 | 2;
  /** Radius of the growing pool. */
  flood: number;
  /** Height of the draining pool. */
  thick: number;
  pool: [number, number];
  pourWay: number;
  /** Radius of the hole that shows the menu. */
  open: number;
  drops: [x: number, y: number, radius: number][];
}

/** A linked program with its uniforms looked up once. */
function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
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

/** The page under the quill: the word as the pen writes it, and the ink that floods it. */
export class InkStage {
  /** Half the page the screen shows, in glyph units. */
  half: [number, number] = [1, 1];
  /** CSS pixels per glyph unit. */
  scale = 1;
  /** Canvas pixels per CSS pixel. */
  ratio = 1;

  private readonly gl: WebGL2RenderingContext;
  private readonly pen: ReturnType<typeof compile>;
  private readonly page: ReturnType<typeof compile>;
  private readonly quad: WebGLVertexArrayObject;
  private readonly pieces: WebGLVertexArrayObject;
  private readonly pieceCount: number;
  private readonly ink: WebGLTexture;
  private readonly inkBuffer: WebGLFramebuffer;
  private readonly field: WebGLTexture;
  private fieldBox: [number, number, number, number] = [0, 0, 1, 1];
  /** Pen time the ink texture holds, or -1 when it is stale. */
  private drawnInk = -1;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly word: Lettering) {
    // A software renderer cannot keep up with a full-screen shader, so such a machine gets the blobs.
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, failIfMajorPerformanceCaveat: true });
    if (!gl) throw new Error('No WebGL2');
    this.gl = gl;
    this.pen = compile(gl, PEN_VERTEX, PEN_FRAGMENT);
    this.page = compile(gl, PAGE_VERTEX, PAGE_FRAGMENT);

    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const withCorners = () => {
      const array = gl.createVertexArray();
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, corners);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      return array;
    };
    this.quad = withCorners();
    this.pieces = withCorners();
    const pieces = word.strokes.flatMap(({ samples, colored }) => samples.slice(1).flatMap((b, i) => {
      const a = samples[i];
      return [a.x, a.y, b.x, b.y, a.w / 2, b.w / 2, a.t, b.t, colored ? 1 : 0];
    }));
    this.pieceCount = pieces.length / PIECE;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pieces), gl.STATIC_DRAW);
    for (const [place, size, from] of [[1, 4, 0], [2, 4, 4], [3, 1, 8]]) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, gl.FLOAT, false, PIECE * 4, from * 4);
      gl.vertexAttribDivisor(place, 1);
    }

    this.ink = this.makeTexture();
    this.field = this.makeTexture();
    this.inkBuffer = gl.createFramebuffer();
  }

  private makeTexture() {
    const { gl } = this, texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
    return texture;
  }

  resize(width: number, height: number) {
    const { gl, canvas } = this;
    this.ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (width * height)));
    canvas.width = Math.max(1, Math.round(width * this.ratio));
    canvas.height = Math.max(1, Math.round(height * this.ratio));
    this.scale = Math.min(Math.min(width * 0.9, 1200) / FIT_WIDTH, (height * 0.5) / FIT_HEIGHT);
    this.half = [width / 2 / this.scale, height / 2 / this.scale];

    gl.bindTexture(gl.TEXTURE_2D, this.ink);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.inkBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.ink, 0);
    this.drawnInk = -1;
    this.buildField();
  }

  /** Measures the page's distance to the finished word, which the draining pool follows. */
  private buildField() {
    const { gl } = this, [hx, hy] = this.half;
    const wide = (hx + FIELD_MARGIN) * 2, high = (hy + FIELD_MARGIN) * 2, cells = Math.min(1, FIELD_CELLS / Math.max(wide, high));
    const raster = document.createElement('canvas');
    raster.width = Math.ceil(wide * cells);
    raster.height = Math.ceil(high * cells);
    const g = raster.getContext('2d', { willReadFrequently: true });
    if (!g) throw new Error('No 2D canvas');
    g.setTransform(cells, 0, 0, cells, (wide / 2) * cells, (high / 2) * cells);
    g.lineCap = 'round';
    for (const { samples } of this.word.strokes) for (let i = 1; i < samples.length; i++) {
      g.lineWidth = Math.max(samples[i].w, 2 / cells);
      g.beginPath();
      g.moveTo(samples[i - 1].x, samples[i - 1].y);
      g.lineTo(samples[i].x, samples[i].y);
      g.stroke();
    }
    const pixels = g.getImageData(0, 0, raster.width, raster.height).data;
    const distances = distanceField((cell) => pixels[cell * 4 + 3] > 127, raster.width, raster.height).map((d) => d / cells);
    gl.bindTexture(gl.TEXTURE_2D, this.field);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, raster.width, raster.height, 0, gl.RED, gl.FLOAT, distances);
    this.fieldBox = [-wide / 2, -high / 2, raster.width / cells, raster.height / cells];
  }

  private drawInk(written: number) {
    if (written === this.drawnInk) return;
    this.drawnInk = written;
    const { gl, pen } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.inkBuffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pen.program);
    // Overlapping pieces keep the darkest one, so a crossing never doubles.
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    gl.uniform2fv(pen.uniform('uHalf'), this.half);
    gl.uniform1f(pen.uniform('uPixel'), 1 / (this.scale * this.ratio));
    gl.uniform1f(pen.uniform('uNow'), written);
    gl.bindVertexArray(this.pieces);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.pieceCount);
    gl.disable(gl.BLEND);
  }

  draw(moment: PageMoment, colors: InkColors) {
    const { gl, page, canvas } = this;
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.drawInk(moment.written);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(page.program);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.field);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.ink);
    gl.uniform1i(page.uniform('uInk'), 0);
    gl.uniform1i(page.uniform('uField'), 1);
    gl.uniform4fv(page.uniform('uFieldBox'), this.fieldBox);
    gl.uniform2f(page.uniform('uSize'), canvas.width, canvas.height);
    gl.uniform2fv(page.uniform('uHalf'), this.half);
    gl.uniform2fv(page.uniform('uMorph'), this.word.morph);
    gl.uniform1f(page.uniform('uDark'), colors.dark ? 1 : 0);
    gl.uniform3fv(page.uniform('uEdge'), colors.edge);
    gl.uniform3fv(page.uniform('uCenter'), colors.center);
    gl.uniform3fv(page.uniform('uForma'), colors.forma);
    colors.stops.forEach((stop, i) => gl.uniform3fv(page.uniform(`uStop${i}`), stop));
    gl.uniform1f(page.uniform('uTime'), moment.time);
    gl.uniform1i(page.uniform('uStage'), moment.stage);
    gl.uniform1f(page.uniform('uFlood'), moment.flood);
    gl.uniform1f(page.uniform('uThick'), moment.thick);
    gl.uniform2fv(page.uniform('uPool'), moment.pool);
    gl.uniform1f(page.uniform('uPourWay'), moment.pourWay);
    gl.uniform1f(page.uniform('uOpen'), moment.open);
    const drops = new Float32Array(MAX_DROPS * 3);
    moment.drops.forEach((drop, i) => drops.set(drop, i * 3));
    gl.uniform3fv(page.uniform('uDrops'), drops);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Draws one frame that shows nothing, so the graphics driver finishes its compile before the animation. */
  warmUp(moment: PageMoment) {
    const none: Rgb = [0, 0, 0];
    this.draw({ ...moment, written: this.word.end, open: 1e6 }, { edge: none, center: none, forma: none, stops: [none, none, none], dark: true });
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
