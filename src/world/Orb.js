import * as THREE from 'three';
import { GLSL_NOISE } from '../utils/noise.js';

/** Ray-marched volumetric amber orb (glass shell + swirling inner light). Outputs HDR for bloom. */
export function createOrb(radius = 1.6) {
  const uniforms = {
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color('#7a2a00') },
    uHot: { value: new THREE.Color('#ffb24d') },
    uRim: { value: new THREE.Color('#fff2da') },
    uEnergy: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vOrigin; varying vec3 vPos; varying vec3 vNormalW; varying vec3 vWorld;
      void main(){
        vOrigin = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
        vPos = position;
        vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE}
      uniform float uTime, uEnergy; uniform vec3 uDeep, uHot, uRim;
      varying vec3 vOrigin; varying vec3 vPos; varying vec3 vNormalW; varying vec3 vWorld;
      vec2 hitSphere(vec3 ro, vec3 rd){ float b = dot(ro, rd); float c = dot(ro, ro) - 1.0; float h = b*b - c; if(h<0.0) return vec2(-1.0); h = sqrt(h); return vec2(-b-h, -b+h); }
      void main(){
        vec3 ro = vOrigin; vec3 rd = normalize(vPos - vOrigin);
        vec2 t = hitSphere(ro, rd);
        if (t.y < 0.0) discard;
        t.x = max(t.x, 0.0);
        const int STEPS = 36;
        float dt = (t.y - t.x) / float(STEPS);
        vec3 acc = vec3(0.0); float trans = 1.0;
        for (int i = 0; i < STEPS; i++) {
          vec3 p = ro + rd * (t.x + dt * (float(i) + 0.5));
          float r = length(p);
          vec3 q = p * 1.9;
          q += vec3(sin(uTime*0.3+q.y), cos(uTime*0.25+q.z), sin(uTime*0.2+q.x)) * 0.35;  // domain warp
          float n = fbm(q + vec3(0.0, uTime * 0.12, 0.0));
          float dens = smoothstep(0.38, 0.75, n) * (1.0 - r) * 3.4 + (1.0 - smoothstep(0.0, 0.35, r)) * 1.5;
          vec3 c = mix(uDeep, uHot, smoothstep(0.2, 1.2, dens + (1.0 - r) * 0.6)) * (1.0 + 2.2 * (1.0 - r));
          float a = 1.0 - exp(-dens * dt * 2.6);
          acc += trans * a * c * 1.15 * uEnergy;
          trans *= 1.0 - a;
          if (trans < 0.02) break;
        }
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(normalize(vNormalW), V), 0.0), 3.0);
        vec3 col = acc + uRim * fres * 0.9 + uHot * fres * 0.6 * uEnergy;
        float alpha = clamp(1.0 - trans + fres * 0.6, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), mat);
  mesh.scale.setScalar(radius);
  mesh.renderOrder = 5;

  // warm light the orb casts on its surroundings
  const light = new THREE.PointLight('#ffa24a', 18, 16, 1.6);
  const group = new THREE.Group();
  group.add(mesh, light);
  return { group, mesh, light, uniforms };
}
