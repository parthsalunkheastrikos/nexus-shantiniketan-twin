import type { MeshStandardMaterial } from 'three'
import { baked, bakedUniforms } from './baked'
import { levelUniforms, shared } from './materials'
import { FRAG_FADE, VERT_HIDE } from './shaders'

/** Same behaviour as the plan geometry (fade, wall cut, tint, dim) on top of the Blender materials. */
export function patchDetail(m: MeshStandardMaterial, key: string, lightmapped = true) {
  const u = levelUniforms(key), bake = bakedUniforms(key), lit = /^(light_|em_|screen)/.test(m.name)
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, u, bake, baked)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aObj; attribute vec2 aLm; varying vec2 vLm; uniform sampler2D uState; uniform float uCut, uSel; varying vec4 vTint; varying vec3 vFlags; varying float vCutTop;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = texelFetch(uState, ivec2(int(aObj + 0.5), 0), 0); vFlags = texelFetch(uState, ivec2(int(aObj + 0.5), 1), 0).rgb;
        vLm = aLm;
        vCutTop = aObj > 0.5 && abs(aObj - uSel) < 0.5 ? -1.0 : transformed.y - uCut;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_HIDE}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uFade, uGlow, uLmScale, uBaked; uniform sampler2D uLm; varying vec2 vLm; uniform vec3 uPaper; varying vec4 vTint; varying vec3 vFlags; varying float vCutTop;
        float bayer4(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); int i = q.x + q.y * 4; int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(m[i]) + 0.5) / 16.0; }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FRAG_FADE}\nif (vCutTop > 0.0) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb * (0.55 + 0.6 * dot(diffuseColor.rgb, vec3(0.333))), vTint.a * 0.85);
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(uPaper, vec3(lum), 0.45), vFlags.r * 0.78);
`)
      .replace('#include <lights_fragment_end>', lightmapped ? `#include <lights_fragment_end>
        // baked light replaces the live diffuse light; reflections stay
        float bakedOn = uLmScale > 0.0 ? uBaked : 0.0;
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, diffuseColor.rgb * texture2D(uLm, vLm).rgb * uLmScale, bakedOn);
        reflectedLight.directDiffuse *= 1.0 - bakedOn; reflectedLight.directSpecular *= 1.0 - bakedOn;` : '#include <lights_fragment_end>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${lit ? 'totalEmissiveRadiance *= (0.35 + uGlow * 0.65) * (1.0 - vFlags.r * 0.7);' : ''}`)
  }
  m.customProgramCacheKey = () => `twin-detail-${lit ? 1 : 0}${lightmapped ? 'b' : ''}`
}
