import type { InkColors, Rgb } from '../color';
import { compile, fitCanvas, openGl, squareMaker, type Program } from '../gl';
import { beamFrom, unit, viewFrom } from './camera';
import { PAPER_FRAGMENT, PAPER_VERTEX, SHADE_FRAGMENT, SHADE_VERTEX, TABLE_FRAGMENT, TABLE_VERTEX } from './bookShaders';
import type { Quad, Vec3 } from './fold';

/** What a piece is made of. */
export interface Surface {
  /** The flat color. A print replaces it. */
  color?: Rgb;
  print?: WebGLTexture;
  /** Shows only where the print is, from both sides. */
  cut?: boolean;
  /** Drawn in its own colors, with no light or shadow on it. */
  plain?: boolean;
  /** Below 1, the piece is a hole in the drawing that shows the menu. */
  alpha?: number;
}

export interface Piece extends Surface {
  quad: Quad;
  /** Where on its print the piece starts and ends, from left to right. */
  across?: readonly [number, number];
}

const SHADE_SIZE = 2048;
const TO_SUN: Vec3 = [-2.4, 4.6, 3.4], SUN = beamFrom(TO_SUN, [0, 0, 0], 2.6, 1, 12);
/** Numbers per corner: place, normal, and place on the print. */
const CORNER = 8;
const TABLE: Quad = { at: [[-15, 0, 15], [15, 0, 15], [-15, 0, -15], [15, 0, -15]], normal: [0, 1, 0] };

/** Draws flat pieces of paper in the sun. */
export class BookStage {
  aspect = 1;

  private readonly gl: WebGL2RenderingContext;
  private readonly table: Program;
  private readonly paper: Program;
  private readonly shade: Program;
  private readonly square: WebGLVertexArrayObject;
  private readonly corners: WebGLVertexArrayObject;
  private readonly cornerBuffer: WebGLBuffer;
  private readonly shadeMap: WebGLTexture;
  private readonly shadeBuffer: WebGLFramebuffer;
  private readonly sharpness: EXT_texture_filter_anisotropic | null;
  /** Without several samples per pixel, a cut edge is all or nothing. */
  private readonly smoothCuts: boolean;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = openGl(canvas, true);
    this.gl = gl;
    this.smoothCuts = gl.getParameter(gl.SAMPLES) > 1;
    this.sharpness = gl.getExtension('EXT_texture_filter_anisotropic');
    this.table = compile(gl, TABLE_VERTEX, TABLE_FRAGMENT);
    this.paper = compile(gl, PAPER_VERTEX, PAPER_FRAGMENT);
    this.shade = compile(gl, SHADE_VERTEX, SHADE_FRAGMENT);
    this.square = squareMaker(gl)();

    this.corners = gl.createVertexArray();
    this.cornerBuffer = gl.createBuffer();
    gl.bindVertexArray(this.corners);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
    for (const [place, size, from] of [[0, 3, 0], [1, 3, 3], [2, 2, 6]]) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, gl.FLOAT, false, CORNER * 4, from * 4);
    }

    this.shadeMap = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadeMap);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADE_SIZE, SHADE_SIZE);
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    this.shadeBuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadeMap, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
  }

  makePrint(): WebGLTexture {
    return this.gl.createTexture();
  }

  /** Copies a painted canvas onto a print. */
  print(to: WebGLTexture, from: HTMLCanvasElement) {
    const { gl, sharpness } = this;
    gl.bindTexture(gl.TEXTURE_2D, to);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, from);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
    if (sharpness) gl.texParameteri(gl.TEXTURE_2D, sharpness.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  resize(width: number, height: number) {
    fitCanvas(this.canvas, width, height);
    this.aspect = width / height;
  }

  /** `shadow` is how dark the pieces' shadow on the table is. */
  draw(pieces: readonly Piece[], eye: Vec3, target: Vec3, shadow: number, { edge, center }: InkColors) {
    const { gl, canvas, table, paper, shade } = this;
    gl.bindVertexArray(this.corners);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([{ quad: TABLE } as Piece, ...pieces].flatMap(({ quad: { at, normal }, across: [from, to] = [0, 1] }) =>
      at.flatMap((corner, i) => [...corner, ...normal, i % 2 ? to : from, i > 1 ? 1 : 0]))), gl.DYNAMIC_DRAW);
    const piece = (i: number) => gl.drawArrays(gl.TRIANGLE_STRIP, (i + 1) * 4, 4);
    const cullFace = (face: number | null) => {
      if (face === null) gl.disable(gl.CULL_FACE);
      else { gl.enable(gl.CULL_FACE); gl.cullFace(face); }
    };
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    // What the sun sees.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeBuffer);
    gl.viewport(0, 0, SHADE_SIZE, SHADE_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(shade.program);
    gl.uniformMatrix4fv(shade.uniform('uSun'), false, SUN);
    pieces.forEach(({ cut, print }, i) => {
      gl.uniform1i(shade.uniform('uCut'), cut ? 1 : 0);
      if (print) gl.bindTexture(gl.TEXTURE_2D, print);
      cullFace(cut ? null : gl.FRONT);
      piece(i);
    });

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    cullFace(null);
    gl.depthMask(false);
    gl.useProgram(table.program);
    gl.uniform2f(table.uniform('uSize'), canvas.width, canvas.height);
    gl.uniform3fv(table.uniform('uEdge'), edge);
    gl.uniform3fv(table.uniform('uCenter'), center);
    gl.bindVertexArray(this.square);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindVertexArray(this.corners);
    gl.useProgram(paper.program);
    gl.uniformMatrix4fv(paper.uniform('uView'), false, viewFrom(eye, target, this.aspect));
    gl.uniformMatrix4fv(paper.uniform('uSun'), false, SUN);
    gl.uniform3fv(paper.uniform('uToSun'), unit(TO_SUN));
    gl.uniform1f(paper.uniform('uShadeSize'), SHADE_SIZE);
    gl.uniform1f(paper.uniform('uLeast'), this.smoothCuts ? 0.01 : 0.5);
    gl.uniform1i(paper.uniform('uShade'), 1);
    if (shadow > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(paper.uniform('uTable'), 1);
      gl.uniform1f(paper.uniform('uAlpha'), shadow);
      piece(-1);
      gl.disable(gl.BLEND);
    }
    gl.uniform1i(paper.uniform('uTable'), 0);
    gl.depthMask(true);

    pieces.forEach(({ color, print, cut, plain, alpha = 1 }, i) => {
      if (print) gl.bindTexture(gl.TEXTURE_2D, print);
      else if (color) gl.uniform3fv(paper.uniform('uColor'), color);
      gl.uniform1i(paper.uniform('uPrinted'), print ? 1 : 0);
      gl.uniform1i(paper.uniform('uCut'), cut ? 1 : 0);
      gl.uniform1i(paper.uniform('uPlain'), plain ? 1 : 0);
      gl.uniform1f(paper.uniform('uAlpha'), alpha);
      cullFace(cut ? null : gl.BACK);
      if (cut) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      // A cut edge covers part of a pixel. It must not also thin the page behind it.
      gl.colorMask(true, true, true, !cut);
      piece(i);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    });
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
