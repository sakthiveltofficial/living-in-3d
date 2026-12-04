import * as THREE from 'three';
import { mulberry32, GLSL_NOISE } from '../utils/noise.js';

/** Soft puff sprite painted on a canvas (several overlapping radial blobs). */
function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const rnd = mulberry32(42);
  for (let i = 0; i < 22; i++) {
    const x = 128 + (rnd() - 0.5) * 120, y = 140 + (rnd() - 0.5) * 70;
    const r = 40 + rnd() * 60;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.55)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const cloudUniforms = {
  uTime: { value: 0 },
  uLight: { value: new THREE.Color('#fffaf2') },
  uShade: { value: new THREE.Color('#9fb2c6') },
};

/** Instanced, camera-facing cloud puffs forming the sea of clouds the islands float on. */
export function createCloudSea({ count = 1100, area = [-180, 180, 60, -360], yMin = -14, yMax = -3 } = {}) {
  const rnd = mulberry32(1234);
  const geo = new THREE.InstancedBufferGeometry();
  geo.copy(new THREE.PlaneGeometry(1, 1));
  const off = new Float32Array(count * 3), prm = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = area[0] + rnd() * (area[1] - area[0]);
    const z = area[3] + rnd() * (area[2] - area[3]);
    // a gently rising sea: clouds climb along the journey like the islands do
    const rise = (-z / 360) * 18;
    off.set([x, yMin + rnd() * (yMax - yMin) + rise, z], i * 3);
    prm.set([14 + rnd() * 18, rnd(), 0.4 + rnd() * 0.6], i * 3);
  }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 3));
  geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(prm, 3));
  geo.instanceCount = count;

  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...cloudUniforms, uMap: { value: puffTexture() } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>
      attribute vec3 aOffset; attribute vec3 aParams;
      uniform float uTime;
      varying vec2 vUv; varying float vAlpha, vRand;
      void main(){
        vUv = uv; vRand = aParams.y;
        vec3 c = aOffset;
        c.x = mod(c.x + uTime * (0.4 + aParams.y * 0.5) + 180.0, 360.0) - 180.0;
        c.y += sin(uTime * 0.1 + aParams.y * 30.0) * 0.6;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float s = aParams.x;
        vec3 wp = c + (right * position.x + up * position.y * 0.62) * s;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        float dist = -mvPosition.z;
        vAlpha = aParams.z * smoothstep(3.0, 22.0, dist) * (1.0 - smoothstep(420.0, 620.0, dist));
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform sampler2D uMap; uniform vec3 uLight, uShade;
      varying vec2 vUv; varying float vAlpha, vRand;
      void main(){
        vec4 t = texture2D(uMap, vUv);
        vec3 col = mix(uShade, uLight, smoothstep(0.15, 0.85, vUv.y + vRand * 0.15));
        gl_FragColor = vec4(col, t.a * vAlpha);
        if (gl_FragColor.a < 0.003) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

/** Huge procedural cloud floor far below: fills the void between puffs down to the horizon. */
export function createCloudFloor() {
  const geo = new THREE.PlaneGeometry(3000, 3000, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...cloudUniforms },
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      ${GLSL_NOISE}
      uniform float uTime; uniform vec3 uLight, uShade;
      varying vec3 vW;
      void main(){
        vec2 p = vW.xz * 0.012 + vec2(uTime * 0.004, uTime * 0.002);
        float n = fbm(vec3(p, uTime * 0.01));
        float n2 = fbm(vec3(p * 3.1 + 7.0, uTime * 0.02));
        float d = smoothstep(0.32, 0.72, n * 0.75 + n2 * 0.35);
        vec3 col = mix(uShade, uLight, smoothstep(0.35, 0.9, n2 + d * 0.4));
        float edge = 1.0 - smoothstep(600.0, 1400.0, length(vW.xz - cameraPosition.xz));
        gl_FragColor = vec4(col, (0.55 + d * 0.45) * edge);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = -22;
  m.renderOrder = 1;
  return m;
}
