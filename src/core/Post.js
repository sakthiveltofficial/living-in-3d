import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { CONFIG } from '../config.js';

/** Film-finish pass: grain, vignette, slight chromatic fringe, warm cursor bloom, rainbow lens arc. */
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uMouseGlow: { value: 0 },
    uGrain: { value: 0.022 },
    uVignette: { value: 0.35 },
    uAberration: { value: 0.00035 },
    uRainbow: { value: 0.12 },
    uFade: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uMouseGlow, uGrain, uVignette, uAberration, uRainbow, uFade;
    uniform vec2 uRes, uMouse; varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898,78.233))) * 43758.5453); }
    vec3 hue(float h){ return clamp(abs(mod(h*6.0+vec3(0,4,2),6.0)-3.0)-1.0, 0.0, 1.0); }
    void main(){
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * r2 * uAberration * 40.0;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      // rainbow lens arc (sun-flare feel), fades with uRainbow
      vec2 rc = (vUv - vec2(0.5, 0.42)) * vec2(uRes.x / uRes.y, 1.0);
      float ring = length(rc);
      float band = (1.0 - smoothstep(0.0, 0.05, abs(ring - 0.66)));
      col += hue(clamp((ring - 0.61) / 0.1, 0.0, 1.0)) * band * uRainbow * smoothstep(0.1, 0.6, vUv.y);
      // cursor glow
      vec2 mc = (vUv - uMouse) * vec2(uRes.x / uRes.y, 1.0);
      col += vec3(1.0, 0.72, 0.4) * exp(-dot(mc, mc) * 90.0) * 0.09 * uMouseGlow;
      // vignette
      col *= mix(1.0, (1.0 - smoothstep(0.2, 0.85, length(c * vec2(1.0, 0.9)))), uVignette);
      // grain
      col += (rand(vUv * uRes + fract(uTime * 7.0)) - 0.5) * uGrain;
      col = mix(col, vec3(0.957, 0.937, 0.902), uFade);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer;
    this.bloomScale = quality.bloomScale;
    const size = renderer.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality.msaa });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    // safety net: a single NaN/Inf pixel would be smeared over the whole frame by bloom
    this.composer.addPass(new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
        void main(){ vec4 c = texture2D(tDiffuse, vUv);
          bool bad = any(isnan(c)) || any(isinf(c));
          gl_FragColor = bad ? vec4(0.0, 0.0, 0.0, 1.0) : min(c, vec4(64.0)); }`,
    }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), CONFIG.bloom.strength, CONFIG.bloom.radius, CONFIG.bloom.threshold);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.finish = new ShaderPass(FinishShader);
    this.composer.addPass(this.finish);
  }

  setSize(w, h, pr) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w * this.bloomScale, h * this.bloomScale);
    this.finish.uniforms.uRes.value.set(w * pr, h * pr);
  }

  render(t) {
    this.finish.uniforms.uTime.value = t;
    this.composer.render();
  }
}
