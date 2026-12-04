import * as THREE from 'three';
import { fbm3, noise3 } from '../utils/noise.js';

/** A floating rock island: domed top surface + jagged stalactite underside. */
export class Island {
  constructor(assets, def, seed) {
    this.def = def;
    this.seed = seed;
    this.R = def.radius;
    this.group = new THREE.Group();
    this.group.position.set(...def.pos);

    const groundMat = def.ground === 'marble'
      ? assets.material('marble_01', { repeat: [1, 1], color: '#f3ece2' })
      : assets.material('grassy_cobblestone', { repeat: [1, 1], color: '#a7b07a' });
    const rockMat = assets.material('castle_wall_slates', { repeat: [8, 3], color: '#f2dfc4', normalScale: 2.0, extra: { envMapIntensity: 2.0 } });

    this.top = new THREE.Mesh(this.buildTop(), groundMat);
    this.top.receiveShadow = true;
    this.under = new THREE.Mesh(this.buildUnder(), rockMat);
    this.under.castShadow = true; this.under.receiveShadow = true;
    this.group.add(this.top, this.under);
  }

  rim(theta) {
    const s = this.seed;
    return this.R * (1 + 0.09 * noise3(Math.cos(theta) * 1.6 + s, Math.sin(theta) * 1.6, s * 0.7)
      + 0.04 * noise3(Math.cos(theta) * 5 + s, Math.sin(theta) * 5, 3.1));
  }

  /** Local surface height at (x, z); 0 at centre, small dome, bevel at the rim. */
  heightAt(x, z) {
    const r = Math.hypot(x, z);
    const k = r / this.rim(Math.atan2(z, x));
    const dome = 0.35 * (1 - k * k);
    const bevel = k > 0.93 ? -(((k - 0.93) / 0.07) ** 2) * 0.6 : 0;
    return dome + bevel + 0.05 * noise3(x * 0.4, 0, z * 0.4);
  }

  /** True if (x, z) is safely inside the walkable top. */
  inside(x, z, margin = 0.9) {
    return Math.hypot(x, z) < this.rim(Math.atan2(z, x)) * margin;
  }

  buildTop() {
    const K = 40, S = 128;
    const pos = [], uv = [], idx = [];
    for (let k = 0; k <= K; k++) {
      for (let s = 0; s <= S; s++) {
        const th = (s / S) * Math.PI * 2;
        const r = this.rim(th) * (k / K);
        const x = Math.cos(th) * r, z = Math.sin(th) * r;
        pos.push(x, this.heightAt(x, z), z);
        uv.push(x / 6, z / 6);
      }
    }
    for (let k = 0; k < K; k++) for (let s = 0; s < S; s++) {
      const a = k * (S + 1) + s, b = a + S + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return this.finish(pos, uv, idx);
  }

  buildUnder() {
    const H = 36, S = 128, D = this.def.depth, sd = this.seed;
    const pos = [], uv = [], idx = [];
    for (let h = 0; h <= H; h++) {
      const t = h / H;
      for (let s = 0; s <= S; s++) {
        const th = (s / S) * Math.PI * 2;
        const cx = Math.cos(th), sz = Math.sin(th);
        const n = fbm3(cx * 1.8 + sd, t * 3.2, sz * 1.8, 5) + 0.35 * fbm3(cx * 7 + sd, t * 1.5, sz * 7, 3);
        const profile = Math.pow(1 - t, 0.9) * (1 - 0.15 * Math.sin(t * Math.PI));
        const r = this.rim(th) * profile * (1 + 0.34 * n * Math.min(1, t * 4)) + 0.25;
        const y = this.heightAt(cx * this.rim(th) * 0.999, sz * this.rim(th) * 0.999) * (1 - Math.min(1, t * 8)) - t * D * (1 + 0.25 * n);
        pos.push(cx * r, y, sz * r);
        uv.push(s / S, t);
      }
    }
    for (let h = 0; h < H; h++) for (let s = 0; s < S; s++) {
      const a = h * (S + 1) + s, b = a + S + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return this.finish(pos, uv, idx);
  }

  finish(pos, uv, idx) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
}
