/** How far a shape's pull reaches, in melts. */
const REACH = '7.';

/** Each shape is one quad: a round drop, or a cell of the shape sheet. */
export const SHAPE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 a; // middle, size
layout(location=2) in vec4 b; // turn, cell or -1 for a drop, swell, how far a form has left its ball
layout(location=3) in vec3 c; // gradient at the middle, its change per unit, where the text color ends
uniform vec2 uHalf;
uniform float uMelt, uCell;
out vec2 vP;
out float vX;
flat out vec2 vSize;
flat out vec3 vB, vC;
void main(){
  vSize = a.zw; vB = b.yzw; vC = c;
  vec2 h = b.y < 0. ? a.zw + ${REACH} * uMelt : uCell * .5 * a.zw;
  vP = corner * h;
  float s = sin(b.x), k = cos(b.x);
  vec2 turned = mat2(k, s, -s, k) * vP, q = a.xy + turned;
  vX = turned.x;
  gl_Position = vec4(q.x / uHalf.x, -q.y / uHalf.y, 0., 1.);
}`;

/** Adds exp(-distance / melt) to the field, so shapes that come near melt together. */
export const SHAPE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vP;
in float vX;
flat in vec2 vSize;
flat in vec3 vB, vC;
uniform sampler2D uSheet;
uniform vec2 uGrid;
uniform float uMelt, uCell, uFirstForm;
out vec4 o;
const float ROUND = 8.;
void main(){
  float d, fade = 1.;
  if (vB.x < 0.) {
    if (min(vSize.x, vSize.y) < .3) discard;
    float k0 = length(vP / vSize), k1 = length(vP / (vSize * vSize));
    d = k1 > 1e-6 ? k0 * (k0 - 1.) / k1 : -min(vSize.x, vSize.y);
  } else {
    vec2 at = vP / vSize + uCell * .5, cell = vec2(mod(vB.x, uGrid.x), floor(vB.x / uGrid.x));
    if (vB.x < uFirstForm) {
      // The mean distance around a point is the same on a straight edge and larger at a corner, so corners go round.
      float sum = 0.;
      for (int i = 0; i < 8; i++) {
        float turn = float(i) * .7854;
        sum += texture(uSheet, (cell + clamp(at + ROUND * vec2(cos(turn), sin(turn)), vec2(1.), vec2(uCell - 1.)) / uCell) / uGrid).r;
      }
      d = sum / 8.;
    } else {
      d = mix(length(vP / vSize - vec2(0., 15.)) - 100., texture(uSheet, (cell + at / uCell) / uGrid).r, vB.z);
    }
    d = d * min(vSize.x, vSize.y) - vB.y;
    vec2 edge = min(at, uCell - at);
    fade = smoothstep(0., 40., min(edge.x, edge.y));
  }
  float weight = (exp(-max(d, -8. * uMelt) / uMelt) - exp(-${REACH})) * fade;
  if (weight <= 0.) discard;
  float tint = smoothstep(-3., 3., vX - vC.z);
  o = vec4((vC.x + vC.y * vX) * tint, tint, 0., 1.) * weight;
}`;

export const PAGE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
void main(){ gl_Position = vec4(corner, 0., 1.); }`;

/** Cuts the liquid's edge out of the field, colors it, and lays it on the page. */
export const PAGE_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uField;
uniform vec2 uSize, uHalf;
uniform float uMelt, uTime, uWobble, uClear, uDark;
uniform vec4 uFloor;               // middle, half width, how dark
uniform vec4 uBody;                // middle, pattern size, 1 when the body colors the liquid
uniform vec3 uMarble;              // amount, how far along the gradient, 0 marbled to 1 split
uniform vec2 uSplit;               // where the split is, how wide its gradient runs
uniform vec3 uEdge, uCenter, uForma, uStop0, uStop1, uStop2;
out vec4 o;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec3 gradient(float x){ return x < .55 ? mix(uStop0, uStop1, clamp(x / .55, 0., 1.)) : mix(uStop1, uStop2, clamp((x - .55) / .45, 0., 1.)); }
void main(){
  vec2 uv = gl_FragCoord.xy / uSize, p = (uv * 2. - 1.) * uHalf * vec2(1., -1.);
  float unit = uHalf.x * 2. / uSize.x;
  vec4 f = texture(uField, uv);
  float d = -uMelt * log(max(f.a, exp(-${REACH}))) + (noise(p * .02 + uTime * .7) - .5) * uWobble;

  vec3 page = mix(uCenter, uEdge, clamp((length((uv - .5) * vec2(uSize.x / uSize.y, 1.)) - .1) / .85, 0., 1.));
  if (uFloor.w > 0.) {
    float r = length((p - uFloor.xy) / vec2(uFloor.z, uFloor.z * .13));
    page *= 1. - uFloor.w * (1. - smoothstep(.62, .62 + 2. * unit / uFloor.z, r)) * (uDark > .5 ? .3 : .14);
  }

  float tint = f.a > 1e-4 ? clamp(f.g / f.a, 0., 1.) : 0., u = f.g > 1e-5 ? f.r / f.g : 0.;
  if (uBody.w > 0.) {
    vec2 q = (p - uBody.xy) * uBody.z, warp = vec2(noise(q + uTime * .35), noise(q + 7. - uTime * .3)) * 2.2;
    float side = mix(noise(q * 1.1 + warp) - mix(.95, .2, uMarble.x), (p.x - uSplit.x) / 240., uMarble.z);
    tint = smoothstep(-.012, .012, side) * step(.001, uMarble.x);
    u = mix(clamp(noise(q * .8 - warp + 20.) * 1.5 - .25, 0., 1.) * uMarble.y, (p.x - uSplit.x) / uSplit.y, uMarble.z);
  }
  vec3 ink = mix(uForma, gradient(u), smoothstep(.4, .6, tint));

  float cover = 1. - smoothstep(-.75 * unit, .75 * unit, d), alpha = max(1. - uClear, cover);
  o = vec4(mix(page, ink, cover) * alpha, alpha);
}`;
