import * as THREE from 'three';
import { ISLANDS, SHOTS, CONFIG } from '../config.js';

const v = (a) => new THREE.Vector3(...a);

/**
 * Scroll-driven camera: a Catmull-Rom flight path through one "shot" per chapter, with
 * cloud-skimming fly-overs in between. Scroll progress lingers at chapters (eased plateaus),
 * the camera damps toward the target, and the mouse / device tilt adds a subtle look offset.
 */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    const pos = [], look = [];
    const n = ISLANDS.length;
    for (let i = 0; i < n; i++) {
      const base = v(ISLANDS[i].pos);
      const P = base.clone().add(v(SHOTS[i].cam));
      const L = base.clone().add(v(SHOTS[i].look));
      pos.push(P); look.push(L);
      if (i < n - 1) {
        const nb = v(ISLANDS[i + 1].pos);
        const P2 = nb.clone().add(v(SHOTS[i + 1].cam));
        const L2 = nb.clone().add(v(SHOTS[i + 1].look));
        const side = i % 2 ? 1 : -1;
        // swoop down toward the cloud tops, then up to the next island
        const M = P.clone().lerp(P2, 0.5).add(new THREE.Vector3(side * 7, -6, 0));
        pos.push(M);
        look.push(L.clone().lerp(L2, 0.62).add(new THREE.Vector3(0, -2, 0)));
      }
    }
    this.posCurve = new THREE.CatmullRomCurve3(pos, false, 'centripetal', 0.5);
    this.lookCurve = new THREE.CatmullRomCurve3(look, false, 'centripetal', 0.5);
    this.chapters = n;
    this.u = 0; this.target = 0;
    this.mouse = new THREE.Vector2(); this.mouseS = new THREE.Vector2();
    this.tilt = new THREE.Vector2();
    this._p = new THREE.Vector3(); this._l = new THREE.Vector3(); this._right = new THREE.Vector3(); this._up = new THREE.Vector3();
    this.update(0, 1);
  }

  /** Map linear scroll 0..1 to curve parameter with plateaus at every chapter. */
  ease(p) {
    const segs = this.chapters - 1;
    const x = p * segs;
    const i = Math.min(Math.floor(x), segs - 1);
    const f = x - i;
    // plateau: hold ~30% around each chapter, smooth flight between
    const hold = 0.16;
    let g;
    if (f < hold) g = 0; else if (f > 1 - hold) g = 1; else { const k = (f - hold) / (1 - 2 * hold); g = k * k * (3 - 2 * k); }
    return (i + g) / segs;
  }

  setProgress(p) { this.target = this.ease(THREE.MathUtils.clamp(p, 0, 1)); }

  update(dt, snap = 0) {
    const k = snap || 1 - Math.exp(-dt * CONFIG.camera.smoothing);
    this.u += (this.target - this.u) * k;
    this.mouseS.lerp(this.mouse, 1 - Math.exp(-dt * 3));
    this.posCurve.getPoint(this.u, this._p);
    this.lookCurve.getPoint(this.u, this._l);
    const cam = this.camera;
    // subtle breathing
    const t = performance.now() / 1000;
    this._p.y += Math.sin(t * 0.6) * 0.08;
    cam.position.copy(this._p);
    cam.lookAt(this._l);
    // mouse / tilt look offset in camera space
    cam.rotateY(-(this.mouseS.x + this.tilt.x) * CONFIG.camera.mouseYaw);
    cam.rotateX((this.mouseS.y + this.tilt.y) * CONFIG.camera.mousePitch);
    // gentle bank while flying between islands
    const d = this.posCurve.getTangent(Math.min(0.999, this.u + 0.001));
    cam.rotateZ(THREE.MathUtils.clamp(-d.x * 0.08, -0.06, 0.06) * this.flight());
  }

  /** 0 when sitting at a chapter, 1 mid-flight. */
  flight() {
    const x = this.u * (this.chapters - 1);
    return Math.sin((x - Math.floor(x)) * Math.PI);
  }

  /** Continuous chapter index (0..n-1). */
  chapterFloat() { return this.u * (this.chapters - 1); }
}
