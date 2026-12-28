/** GLSL pieces injected into the standard materials. Kept as plain strings so they can be read in one place. */

export const VERT_PARS = /* glsl */ `
attribute float aObj;
attribute vec4 aSurf;
uniform sampler2D uState;
uniform float uCut;
uniform float uSink;
uniform float uSel;
varying vec4 vTint;
varying vec3 vFlags;
varying vec3 vSurf;
varying vec3 vWp;
`

/** The selected shop (uSel) keeps its full height. aSurf.w: 0 keep, 0.3 sink shopfronts into the floor, 0.6 lower walls to the section height. */
export const VERT_CUT = /* glsl */ `
if (aSurf.w > 0.45) { if (abs(aObj - uSel) > 0.5) transformed.y = min(transformed.y, uCut); }
else if (aSurf.w > 0.15) transformed.y = max(transformed.y - uSink, min(transformed.y, 0.0));
vTint = texelFetch(uState, ivec2(int(aObj + 0.5), 0), 0);
vFlags = texelFetch(uState, ivec2(int(aObj + 0.5), 1), 0).rgb;
vSurf = aSurf.xyz;
vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
`
export const VERT_HIDE = /* glsl */ `if (vFlags.b > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`

export const FRAG_PARS = /* glsl */ `
uniform float uFade;
uniform float uGlow;
uniform vec3 uPaper;
varying vec4 vTint;
varying vec3 vFlags;
varying vec3 vSurf;
varying vec3 vWp;
float bayer4(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[i]) + 0.5) / 16.0;
}
`
export const FRAG_FADE = /* glsl */ `if (uFade < 0.999 && bayer4(gl_FragCoord.xy) > uFade) discard;`

/** Selected things keep their colour; the rest steps back towards paper. */
export const FRAG_TINT = /* glsl */ `
diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb, vTint.a);
float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
diffuseColor.rgb = mix(diffuseColor.rgb, mix(uPaper, vec3(lum), 0.45), vFlags.r * 0.78);
`

export const FLOOR_PARS = /* glsl */ `
uniform sampler2D uAo;
uniform sampler2D uHeat;
uniform vec4 uHeatRect;   // origin e, origin n, 1/width, 1/height
uniform float uHeatMix;
uniform vec4 uAoRect;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float joint(float c, float w) { float f = fwidth(c); return 1.0 - smoothstep(w, w + f * 1.2, abs(fract(c - 0.5) - 0.5)); }
float keep(vec2 p, float size) { return 1.0 - smoothstep(0.18, 0.55, max(fwidth(p.x), fwidth(p.y)) / size); }
vec3 floorPattern(vec3 base, float fin, vec2 p) {
  int f = int(fin * 16.0 + 0.5);
  vec3 outc = base;
  if (f == 1 || f == 4) { // staggered granite
    float row = floor(p.y / 0.6), x = p.x + h21(vec2(row, 3.0)) * 2.4;
    float col = floor(x / 1.8), r = h21(vec2(col, row));
    float k = keep(p, 0.6), tone = r < 0.18 ? 0.74 : r < 0.5 ? 0.92 : 1.06;
    float line = max(joint(p.y / 0.6, 0.008), joint(x / 1.8, 0.003));
    vec3 c = base * mix(0.97, tone, k * (f == 4 ? 0.8 : 1.0));
    return c * (1.0 - line * 0.22 * k);
  }
  if (f == 2) { // planks
    float row = floor(p.y / 0.18), x = p.x + h21(vec2(row, 9.0)) * 3.0;
    float k = keep(p, 0.18), r = h21(vec2(floor(x / 1.6), row));
    return base * mix(1.0, 0.86 + 0.24 * r, k) * (1.0 - joint(p.y / 0.18, 0.02) * 0.25 * k);
  }
  if (f == 3) { // diagonal black and cream chequer
    vec2 q = vec2(p.x + p.y, p.x - p.y) * 0.7071 / 0.5;
    float k = keep(p, 0.5), c = mod(floor(q.x) + floor(q.y), 2.0);
    return mix(base * 0.82, mix(vec3(0.045), base, c), k);
  }
  if (f == 5) { // hexagons
    vec2 q = p / 0.42; vec2 s = vec2(1.0, 1.732);
    vec2 a = mod(q, s) - s * 0.5, b = mod(q - s * 0.5, s) - s * 0.5;
    vec2 g = dot(a, a) < dot(b, b) ? a : b; float r = h21(floor((q - g) * 3.0 + 0.5));
    return base * mix(1.0, r < 0.4 ? 1.12 : r < 0.7 ? 0.88 : 0.7, keep(p, 0.42));
  }
  if (f == 7) { float k = keep(p, 0.4); return base * (1.0 - max(joint(p.x / 0.4, 0.012), joint(p.y / 0.4, 0.012)) * 0.2 * k); }
  if (f == 8) { // veined marble
    float v = sin(p.x * 1.3 + sin(p.y * 1.9) * 1.7 + sin(p.x * 4.1 + p.y * 2.3) * 0.5);
    return base * (1.0 - smoothstep(0.9, 1.0, v) * 0.2) * (1.0 - max(joint(p.x / 1.2, 0.004), joint(p.y / 1.2, 0.004)) * 0.2 * keep(p, 1.2));
  }
  if (f == 9) return base * (0.86 + 0.28 * mix(0.5, h21(floor(p * 6.0)), keep(p, 0.17)));
  if (f == 6) return base * (0.97 + 0.05 * sin(p.x * 0.7) * sin(p.y * 0.9));
  return outc;
}
vec3 heatRamp(float t) {
  vec3 a = vec3(0.98, 0.85, 0.52), b = vec3(0.91, 0.45, 0.10), c = vec3(0.42, 0.03, 0.12);
  return t < 0.5 ? mix(a, b, t * 2.0) : mix(b, c, t * 2.0 - 1.0);
}
`
export const FLOOR_COLOR = /* glsl */ `
vec2 fp = vec2(vWp.x, -vWp.z);
diffuseColor.rgb = floorPattern(diffuseColor.rgb, vSurf.z, fp);
`
export const FLOOR_AFTER = /* glsl */ `
float ao = texture2D(uAo, (fp - uAoRect.xy) * uAoRect.zw).r;
diffuseColor.rgb *= mix(1.0, ao, 0.75);
if (uHeatMix > 0.001) {
  vec2 huv = (fp - uHeatRect.xy) * uHeatRect.zw;
  if (all(greaterThan(huv, vec2(0.0))) && all(lessThan(huv, vec2(1.0)))) {
    vec2 h = texture2D(uHeat, huv).rg;
    float on = smoothstep(0.02, 0.16, h.r) * smoothstep(0.2, 0.7, h.g);
    diffuseColor.rgb = mix(diffuseColor.rgb, heatRamp(clamp(h.r, 0.0, 1.0)), on * uHeatMix * 0.88);
  }
}
`
