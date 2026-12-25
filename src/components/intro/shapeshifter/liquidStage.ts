import type { InkColors, Rgb } from '../color';
import { compile, fitCanvas, makeTexture, openGl, squareMaker, type Program } from '../gl';
import { PAGE_FRAGMENT, PAGE_VERTEX, SHAPE_FRAGMENT, SHAPE_VERTEX } from './liquidShaders';
import { CELL, COLUMNS, FIRST_FORM, ROWS, type Shapes } from './shapes';

/** Numbers per shape: middle, size, turn, cell, swell, form, gradient, its change, and where the text color ends. */
const PIECE = 11;
const MOST_SHAPES = 400;
/** Past any shape's edge, so it takes one color. */
const FAR = 1e4;

/** One moment of the page around the liquid, in page units around the word's middle. */
export interface PageMoment {
  time: number;
  /** How far shapes reach for each other. */
  melt: number;
  /** How far the outline wanders. */
  wobble: number;
  /** 1 shows the menu everywhere outside the liquid. */
  clear: number;
  /** The body's shadow on the ground. */
  floor: { y: number; width: number; dark: number };
  /** Colors the whole liquid as one body. Without it, each shape brings its own color. */
  body: { y: number; size: number; amount: number; reach: number; sort: number; split: number; span: number } | null;
}

/** Draws drops, letters and forms as one liquid. */
export class LiquidStage {
  /** Half the page the screen shows, in page units. */
  half: [number, number] = [1, 1];
  /** CSS pixels per page unit. */
  scale = 1;

  private readonly gl: WebGL2RenderingContext;
  private readonly shape: Program;
  private readonly page: Program;
  private readonly quad: WebGLVertexArrayObject;
  private readonly pieces: WebGLVertexArrayObject;
  private readonly pieceBuffer: WebGLBuffer;
  private readonly sheet: WebGLTexture;
  private readonly field: WebGLTexture;
  private readonly fieldBuffer: WebGLFramebuffer;
  private readonly data = new Float32Array(PIECE * MOST_SHAPES);
  private count = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly shapes: Shapes) {
    const gl = openGl(canvas);
    this.gl = gl;
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('No float buffer');
    this.shape = compile(gl, SHAPE_VERTEX, SHAPE_FRAGMENT);
    this.page = compile(gl, PAGE_VERTEX, PAGE_FRAGMENT);

    const withCorners = squareMaker(gl);
    this.quad = withCorners();
    this.pieces = withCorners();
    this.pieceBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pieceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (const [place, size, from] of [[1, 4, 0], [2, 4, 4], [3, 3, 8]]) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, gl.FLOAT, false, PIECE * 4, from * 4);
      gl.vertexAttribDivisor(place, 1);
    }

    const { distances, width, height } = shapes.sheet;
    this.sheet = makeTexture(gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, width, height, 0, gl.RED, gl.FLOAT, distances);
    this.field = makeTexture(gl);
    this.fieldBuffer = gl.createFramebuffer();
  }

  resize(width: number, height: number) {
    const { gl, canvas } = this;
    fitCanvas(canvas, width, height);
    this.scale = Math.min(Math.min(width * 0.9, 1300) / this.shapes.wordWidth, (height * 0.42) / 260);
    this.half = [width / 2 / this.scale, height / 2 / this.scale];
    gl.bindTexture(gl.TEXTURE_2D, this.field);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, canvas.width, canvas.height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.field, 0);
  }

  private put(...piece: number[]) {
    if (this.count < MOST_SHAPES) this.data.set(piece, this.count++ * PIECE);
  }

  /**
   * Adds a drop of radius `r`, `long` times as long along `turn` and as much thinner across it. It takes the gradient
   * at `u`, which changes by `step` per unit, and the text color left of `split`.
   */
  drop(x: number, y: number, r: number, long: number, turn: number, u: number, step: number, split: number) {
    if (r > 0.3) this.put(x, y, r * long, r / long, turn, -1, 0, 1, u, step, split);
  }

  /** The `split` of a drop in one color. */
  static readonly plain = (colored: boolean) => (colored ? -FAR : FAR);

  /** Adds letter `i`, moved down by `y` and swollen by `grow` units. */
  letter(i: number, y: number, sx: number, sy: number, turn: number, grow: number) {
    const { letters, shade, shadeStep } = this.shapes, { cell, x, colored } = letters[i];
    this.put(x, y, sx, sy, turn, cell, grow, 1, shade(x), shadeStep, LiquidStage.plain(colored));
  }

  /** Adds a form in the middle. It is a ball at `formed` 0. */
  form(cell: number, y: number, sx: number, sy: number, formed: number) {
    this.put(0, y, sx, sy, 0, cell, 0, formed, 0, 0, FAR);
  }

  /** Draws the shapes added since the last call. */
  draw({ time, melt, wobble, clear, floor, body }: PageMoment, colors: InkColors) {
    const { gl, shape, page, canvas } = this;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldBuffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(shape.program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pieceBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * PIECE);
    gl.bindTexture(gl.TEXTURE_2D, this.sheet);
    gl.uniform2fv(shape.uniform('uHalf'), this.half);
    gl.uniform2f(shape.uniform('uGrid'), COLUMNS, ROWS);
    gl.uniform1f(shape.uniform('uCell'), CELL);
    gl.uniform1f(shape.uniform('uFirstForm'), FIRST_FORM);
    gl.uniform1f(shape.uniform('uMelt'), melt);
    gl.bindVertexArray(this.pieces);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.disable(gl.BLEND);
    this.count = 0;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(page.program);
    gl.bindTexture(gl.TEXTURE_2D, this.field);
    gl.uniform2f(page.uniform('uSize'), canvas.width, canvas.height);
    gl.uniform2fv(page.uniform('uHalf'), this.half);
    gl.uniform1f(page.uniform('uMelt'), melt);
    gl.uniform1f(page.uniform('uTime'), time);
    gl.uniform1f(page.uniform('uWobble'), wobble);
    gl.uniform1f(page.uniform('uClear'), clear);
    gl.uniform1f(page.uniform('uDark'), colors.dark ? 1 : 0);
    gl.uniform4f(page.uniform('uFloor'), 0, floor.y, floor.width, floor.dark);
    gl.uniform4f(page.uniform('uBody'), 0, body?.y ?? 0, body?.size ?? 0, body ? 1 : 0);
    if (body) {
      gl.uniform3f(page.uniform('uMarble'), body.amount, body.reach, body.sort);
      gl.uniform2f(page.uniform('uSplit'), body.split, body.span);
    }
    gl.uniform3fv(page.uniform('uEdge'), colors.edge);
    gl.uniform3fv(page.uniform('uCenter'), colors.center);
    gl.uniform3fv(page.uniform('uForma'), colors.forma);
    colors.stops.forEach((stop, i) => gl.uniform3fv(page.uniform(`uStop${i}`), stop));
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Draws one frame that shows nothing, so the graphics driver finishes its compile before the animation. */
  warmUp() {
    const none: Rgb = [0, 0, 0];
    // Off the screen.
    this.drop(FAR, 0, 1, 1, 0, 0, 0, 0);
    this.draw({ time: 0, melt: 1, wobble: 0, clear: 1, floor: { y: 0, width: 1, dark: 0 }, body: null }, { edge: none, center: none, forma: none, stops: [none, none, none], dark: true });
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
