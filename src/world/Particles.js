import * as THREE from 'three';
import { mulberry32 } from '../utils/noise.js';

export const particleUniforms = { uTime: { value: 0 }, uPixel: { value: 1 } };

/** Warm fireflies / floating motes around an island (additive, HDR -> bloom). */
export function createFireflies(island, { count = 140, color = '#ffc070', height = 4, size = 7, seed = 3 } = {}) {
  const rnd = mulberry32(seed * 31);
  const pos = new Float32Array(count * 3), rand = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let x, z;
    do { x = (rnd() * 2 - 1) * island.R; z = (rnd() * 2 - 1) * island.R; } while (!island.inside(x, z, 0.95));
    pos.set([x, island.heightAt(x, z) + 0.3 + rnd() * height, z], i * 3);
    rand[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...particleUniforms, uColor: { value: new THREE.Color(color) }, uSize: { value: size } },
    vertexShader: /* glsl */ `
      attribute float aRand; uniform float uTime, uPixel, uSize; varying float vA;
      void main(){
        vec3 p = position;
        p.x += sin(uTime * (0.3 + aRand * 0.4) + aRand * 40.0) * 0.8;
        p.y += sin(uTime * (0.5 + aRand * 0.3) + aRand * 13.0) * 0.5;
        p.z += cos(uTime * (0.25 + aRand * 0.4) + aRand * 21.0) * 0.8;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vA = 0.35 + 0.65 * pow(clamp(0.5 + 0.5 * sin(uTime * (1.0 + aRand * 2.0) + aRand * 60.0), 0.0, 1.0), 3.0);
        gl_PointSize = uSize * uPixel * (0.6 + aRand * 0.8) * (30.0 / -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = (1.0 - smoothstep(0.0, 0.5, d)); a *= a; gl_FragColor = vec4(uColor * 3.0 * a * vA, a * vA); }`,
  });
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), island.R + height + 2);
  const pts = new THREE.Points(geo, mat);
  return pts;
}
