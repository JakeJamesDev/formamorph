/** One instance per piece of a stroke: a capsule with a round end, cut at the moment `uNow` of the pen. */
export const PEN_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 ends;
layout(location=2) in vec4 radiusAndTime;
layout(location=3) in float colored;
uniform vec2 uHalf; uniform float uPixel, uNow;
out vec2 vAt; flat out vec2 vA; flat out vec2 vB; flat out vec2 vRadius; flat out float vColored;
void main(){
  vA = ends.xy; vB = ends.zw; vRadius = radiusAndTime.xy; vColored = colored;
  vec2 time = radiusAndTime.zw;
  if (uNow <= time.x) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (uNow < time.y) { float u = (uNow - time.x) / (time.y - time.x); vB = mix(vA, vB, u); vRadius.y = mix(vRadius.x, vRadius.y, u); }
  vec2 d = vB - vA; float l = length(d); d = l > 0. ? d / l : vec2(1., 0.);
  float r = max(vRadius.x, vRadius.y) + 2. * uPixel;
  vAt = (corner.x < 0. ? vA - d * r : vB + d * r) + vec2(-d.y, d.x) * corner.y * r;
  gl_Position = vec4(vAt.x / uHalf.x, -vAt.y / uHalf.y, 0., 1.);
}`;

/** Red: ink that takes the logo gradient. Alpha: all ink. */
export const PEN_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt; flat in vec2 vA; flat in vec2 vB; flat in vec2 vRadius; flat in float vColored;
uniform float uPixel;
out vec4 o;
void main(){
  vec2 ab = vB - vA, ap = vAt - vA; float l2 = dot(ab, ab);
  float u = l2 > 0. ? clamp(dot(ap, ab) / l2, 0., 1.) : 0.;
  float cover = clamp((mix(vRadius.x, vRadius.y, u) - length(ap - ab * u)) / uPixel + .5, 0., 1.);
  if (cover <= 0.) discard;
  o = vec4(vColored * cover, 0., 0., cover);
}`;

export const PAGE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
void main(){ gl_Position = vec4(corner, 0., 1.); }`;

/** Drops the splash can hold. */
export const MAX_DROPS = 7;

/** The page: paper, the written word, the pool that floods it and drains onto "morph", and the hole that opens on the menu. */
export const PAGE_FRAGMENT = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uSize, uHalf;
uniform float uTime, uDark;
uniform vec3 uEdge, uCenter, uForma, uStop0, uStop1, uStop2;
/** Left and right edge of "morph". */
uniform vec2 uMorph;
uniform sampler2D uInk, uField;
uniform vec4 uFieldBox;
/** 0 before the spill, 1 while the pool grows, 2 while it drains. */
uniform int uStage;
uniform float uFlood, uThick, uPourWay, uOpen;
uniform vec2 uPool;
uniform vec3 uDrops[${MAX_DROPS}];

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
float wobble(vec2 p, float scale, float seed){ return noise(p * scale + seed) * .65 + noise(p * scale * 2.1 + seed * 1.7) * .35 - .5; }
/** Two shapes that melt together where they come near. */
float melt(float a, float b, float k){ float q = max(k - abs(a - b), 0.) / k; return min(a, b) - q * q * k * .25; }

vec3 gradient(vec2 p){
  float x = (p.x - uMorph.x) / (uMorph.y - uMorph.x);
  return x < .55 ? mix(uStop0, uStop1, clamp(x / .55, 0., 1.)) : mix(uStop1, uStop2, clamp((x - .55) / .45, 0., 1.));
}
vec3 paper(vec2 p, vec2 uv){
  // The same light as the overlay's own backdrop, so the paper takes its place unseen.
  float d = clamp((length((uv - .5) * vec2(uSize.x / uSize.y, 1.)) - .1) / .85, 0., 1.);
  float fiber = (noise(p * .9) - .5) * .5 + (noise(p * vec2(.12, .9)) - .5) * .5;
  return mix(uCenter, uEdge, d) + fiber * (uDark > .5 ? .014 : -.022);
}
/** Loose ink: swirls, a deeper middle and a lit edge. */
vec3 pool(vec2 p, float d){
  float s = fbm(p * .0034 + vec2(uTime * .1, -uTime * .06) + fbm(p * .006 - uTime * .05) * 1.5);
  vec3 c = gradient(p + vec2((s - .47) * 800., 0.)) * (.84 + .2 * clamp(-d / 60., 0., 1.));
  c += exp(-pow((d + 9.) / 5., 2.)) * (uDark > .5 ? .26 : .34);
  return c + pow(max(0., fbm(p * .009 + s + uTime * .09) - .52), 2.) * 1.2;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uSize, p = (uv * 2. - 1.) * uHalf * vec2(1., -1.);
  float hole = uOpen > 0. ? length(p - vec2(0., 20.)) - uOpen * (1. + wobble(p, .0045, 5.) * .5) : 1e4;
  if (hole < -1.5) { o = vec4(0.); return; }

  vec4 ink = texture(uInk, uv);
  float colored = smoothstep(.35, .65, ink.r / max(ink.a, .001));
  vec3 sheet = paper(p, uv);
  float d = 1e4;
  if (uStage == 1) {
    vec2 q = p - uPool, way = vec2(cos(uPourWay), sin(uPourWay));
    // Young ink runs the way it poured.
    q = vec2(dot(q, way) * mix(.72, 1., smoothstep(60., 420., uFlood)), dot(q, vec2(-way.y, way.x)));
    d = length(q) - uFlood * (1. + wobble(p, .0042, 3.) * .75 * smoothstep(20., 300., uFlood));
    for (int i = 0; i < ${MAX_DROPS}; i++) if (uDrops[i].z > 0.) d = melt(d, length(p - uDrops[i].xy) - uDrops[i].z, 34.);
  }
  float thick = uThick - max(0., uMorph.y - p.x) * .16;
  if (uStage == 2) {
    // What is left clings to "morph", and runs dry from the left.
    float word = texture(uField, (p - uFieldBox.xy) / uFieldBox.zw).r + max(0., uMorph.x + 30. - p.x) * .8;
    d = word - max(-14., thick) * (1. + wobble(p + uTime * 12., .0065, 9.) * .7);
  }

  // Written ink lies flat in the paper. Only the loose pool has height.
  vec3 c = mix(sheet, mix(uForma, gradient(p), uStage == 2 ? colored : 0.), ink.a);
  float wet = 1. - smoothstep(-1.1, 1.1, d);
  if (wet > 0.) {
    // Under the pool the word stays bare paper, until "morph" has drunk the ink around it.
    float drunk = uStage == 2 ? 1. - smoothstep(4., 58., thick) : 0.;
    c = mix(c, mix(pool(p, d), mix(sheet, gradient(p), colored * drunk), ink.a), wet);
  }
  // The hole's rim glows in the logo colors.
  if (uOpen > 0.) c = mix(c, gradient(p), exp(-max(hole, 0.) / 16.));
  float shown = smoothstep(-1.5, 1.5, hole);
  o = vec4(c * shown, shown);
}`;
