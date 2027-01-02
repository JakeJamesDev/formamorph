/** The table and everything behind the book. It matches the overlay's backdrop, so the start shows no change. */
export const TABLE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
void main(){ gl_Position = vec4(corner, 0., 1.); }`;

export const TABLE_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec3 uEdge, uCenter;
out vec4 o;
void main(){
  vec2 p = (gl_FragCoord.xy / uSize - .5) * vec2(uSize.x / uSize.y, 1.);
  o = vec4(mix(uCenter, uEdge, clamp((length(p) - .1) / .85, 0., 1.)), 1.);
}`;

export const PAPER_VERTEX = `#version 300 es
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aUv;
uniform mat4 uView, uSun;
out vec3 vNormal, vSun;
out vec2 vUv;
void main(){
  vNormal = aNormal; vUv = aUv;
  // Read a little off the surface, so paper does not shade itself.
  vSun = (uSun * vec4(aAt + aNormal * .012, 1.)).xyz * .5 + .5 - vec3(0., 0., .0006);
  gl_Position = uView * vec4(aAt, 1.);
}`;

export const PAPER_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uSheet;
uniform highp sampler2DShadow uShade;
uniform vec3 uColor, uToSun;
uniform bool uPrinted, uCut, uPlain, uTable;
uniform float uAlpha, uLeast, uShadeSize;
in vec3 vNormal, vSun;
in vec2 vUv;
out vec4 o;
/** How much sun gets here: a box of 3 x 3 shadow pixels, read as four smooth samples. */
float sun(){
  if (any(greaterThan(abs(vSun - .5), vec3(.5)))) return 1.;
  vec2 at = vSun.xy * uShadeSize - .5, f = fract(at), base = floor(at) + .5;
  vec2 low = 2. - f, high = 1. + f, a = base - 1. + 1. / low, b = base + 1. + f / high;
  vec4 lit = vec4(
    texture(uShade, vec3(a, 0.) / uShadeSize + vec3(0., 0., vSun.z)), texture(uShade, vec3(b.x, a.y, 0.) / uShadeSize + vec3(0., 0., vSun.z)),
    texture(uShade, vec3(a.x, b.y, 0.) / uShadeSize + vec3(0., 0., vSun.z)), texture(uShade, vec3(b, 0.) / uShadeSize + vec3(0., 0., vSun.z)));
  return dot(lit, vec4(low.x * low.y, high.x * low.y, low.x * high.y, high.x * high.y)) / 9.;
}
vec3 light(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 screen(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main(){
  if (uTable) { o = vec4(0., 0., 0., uAlpha * (1. - sun())); return; }
  vec4 paper = uPrinted ? texture(uSheet, vUv) : vec4(light(uColor), 1.);
  if (uCut && paper.a < uLeast) discard;
  if (!uPlain) {
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
    paper.rgb *= (1.5 + 1.9 * max(dot(n, uToSun), 0.) * sun()) / 3.14159265;
  }
  o = vec4(screen(clamp(paper.rgb, 0., 1.)) * uAlpha, uCut ? paper.a : uAlpha);
}`;

export const SHADE_VERTEX = `#version 300 es
layout(location=0) in vec3 aAt;
layout(location=2) in vec2 aUv;
uniform mat4 uSun;
out vec2 vUv;
void main(){ vUv = aUv; gl_Position = uSun * vec4(aAt, 1.); }`;

export const SHADE_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uSheet;
uniform bool uCut;
in vec2 vUv;
void main(){ if (uCut && texture(uSheet, vUv).a < .5) discard; }`;
