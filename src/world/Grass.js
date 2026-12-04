import * as THREE from 'three';
import { mulberry32 } from '../utils/noise.js';
import { GLSL_NOISE } from '../utils/noise.js';

/** Shared uniforms so every grass patch reacts to the same cursor / wind / sun. */
export const grassUniforms = {
  uTime: { value: 0 },
  uCursor: { value: new THREE.Vector3(1e5, 1e5, 1e5) },
  uCursorOn: { value: 0 },
  uRadius: { value: 3.2 },
  uSunDir: { value: new THREE.Vector3(-0.55, 0.62, 0.35).normalize() },
  uSunColor: { value: new THREE.Color('#fff1d6') },
  uGlowColor: { value: new THREE.Color('#ffb04a') },
};

function bladeGeometry(segments = 5) {
  const pos = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    const y = i / segments;
    pos.push(-0.5, y, 0, 0.5, y, 0);
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const vertex = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  ${GLSL_NOISE}
  attribute vec3 aOffset;
  attribute vec4 aParams; // rotY, scale, random, tint
  uniform float uTime, uCursorOn, uRadius, uHeight, uWidth;
  uniform vec3 uCursor;
  varying float vH, vGlow, vRand, vTint;
  varying vec3 vWorld;
  void main(){
    vec3 p = position;
    float h = p.y;
    float s = aParams.y;
    p.x *= uWidth * (1.0 - h * 0.9) * (0.7 + s * 0.5);
    p.y *= uHeight * s;
    float c = cos(aParams.x), sn = sin(aParams.x);
    p = vec3(p.x * c, p.y, p.x * sn);
    vec4 base = modelMatrix * vec4(aOffset, 1.0);
    vec3 wp = base.xyz + p;
    float bend = h * h;
    // wind: large slow gusts + fine flutter
    float gust = vnoise(vec3(base.xz * 0.06 + vec2(uTime * 0.25, uTime * 0.1), 0.0));
    float flutter = sin(uTime * 2.4 + aParams.z * 6.28 + base.x * 0.7 + base.z * 0.5);
    wp.x += (gust * 0.55 + flutter * 0.06) * bend * s;
    wp.z += (gust * 0.25 + flutter * 0.04) * bend * s;
    // cursor push + glow
    vec2 d = base.xz - uCursor.xz;
    float dist = length(d);
    float f = (1.0 - smoothstep(0.0, uRadius, dist)) * uCursorOn * (1.0 - smoothstep(1.5, 4.0, abs(base.y - uCursor.y)));
    wp.xz += normalize(d + 1e-4) * f * bend * 0.85 * s;
    wp.y -= f * bend * 0.25 * s;
    vGlow = f; vH = h; vRand = aParams.z; vTint = aParams.w; vWorld = wp;
    vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragment = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 uSunColor, uGlowColor, uBase, uTip;
  varying float vH, vGlow, vRand, vTint;
  varying vec3 vWorld;
  void main(){
    vec3 col = mix(uBase, uTip, smoothstep(0.0, 1.0, vH));
    col *= 0.82 + vRand * 0.36;
    col = mix(col, col * vec3(1.15, 1.05, 0.7), vTint);
    float ao = mix(0.35, 1.0, smoothstep(0.0, 0.55, vH));
    vec3 lit = col * ao * (0.55 + 0.6 * uSunColor);
    lit += uSunColor * pow(vH, 3.0) * 0.12;                     // sun-catching tips
    lit += uGlowColor * vGlow * (0.4 + vH * 2.6);                // HDR hover glow -> bloom
    gl_FragColor = vec4(lit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

/**
 * Grass for one island. `exclude` = [{x, z, r}] circles kept clear (architecture footprints).
 */
export function createGrass(island, { count = 24000, height = 0.75, width = 0.06, base = '#2f4a1c', tip = '#a9b856', exclude = [], ring = null, seed = 1 } = {}) {
  const rnd = mulberry32(seed * 7919);
  const offsets = new Float32Array(count * 3);
  const params = new Float32Array(count * 4);
  let n = 0, guard = 0;
  while (n < count && guard++ < count * 8) {
    const R = island.R;
    const x = (rnd() * 2 - 1) * R, z = (rnd() * 2 - 1) * R;
    if (!island.inside(x, z, 0.94)) continue;
    const r = Math.hypot(x, z);
    if (ring && (r < ring[0] || r > ring[1])) continue;
    if (exclude.some((e) => Math.hypot(x - e.x, z - e.z) < e.r)) continue;
    offsets.set([x, island.heightAt(x, z) - 0.02, z], n * 3);
    // clumping: scale grows near edges of patches
    params.set([rnd() * Math.PI * 2, 0.55 + rnd() * 0.75, rnd(), rnd() < 0.12 ? 1 : 0], n * 4);
    n++;
  }
  const geo = bladeGeometry();
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets.subarray(0, n * 3), 3));
  geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(params.subarray(0, n * 4), 4));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    side: THREE.DoubleSide,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...grassUniforms,
      uHeight: { value: height },
      uWidth: { value: width },
      uBase: { value: new THREE.Color(base) },
      uTip: { value: new THREE.Color(tip) },
    },
  });
  // instanced blades: give the patch real bounds so off-screen islands are frustum-culled
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height, 0), island.R * 1.12 + height * 2);
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(-island.R * 1.1, -1, -island.R * 1.1), new THREE.Vector3(island.R * 1.1, height * 2 + 1, island.R * 1.1));
  const mesh = new THREE.Mesh(geo, mat);
  return mesh;
}
