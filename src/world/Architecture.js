import * as THREE from 'three';
import { mulberry32 } from '../utils/noise.js';

/**
 * Procedural stone architecture with PBR sandstone. Arches are built from individual
 * voussoir blocks so the cursor can push them (see StoneInteraction).
 */
export class Architecture {
  constructor(assets) {
    this.assets = assets;
    this.stone = assets.material('large_sandstone_blocks_01', { repeat: [0.35, 0.35], color: '#f1e4d0' });
    this.stoneDark = assets.material('large_sandstone_blocks_01', { repeat: [0.35, 0.35], color: '#cdb89a' });
    this.stones = [];      // interactive blocks
    this.glows = [];       // emissive materials we animate
  }

  mesh(geo, mat = this.stone) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  block(w, h, d) {
    const g = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
    return g;
  }

  /** Register a mesh as a pushable stone. */
  interactive(mesh, parent) {
    parent.add(mesh);
    mesh.updateMatrix();
    this.stones.push({ mesh, home: mesh.position.clone(), homeRot: mesh.rotation.clone(), off: new THREE.Vector3(), vel: new THREE.Vector3(), glow: 0 });
    return mesh;
  }

  /** Classic pillar: plinth, fluted-ish shaft, capital. */
  pillar(height = 4, radius = 0.42, mat = this.stone) {
    const g = new THREE.Group();
    const plinth = this.mesh(new THREE.BoxGeometry(radius * 2.6, 0.35, radius * 2.6), mat);
    plinth.position.y = 0.175;
    const shaft = this.mesh(new THREE.CylinderGeometry(radius * 0.92, radius, height - 0.8, 20, 1), mat);
    shaft.position.y = 0.35 + (height - 0.8) / 2;
    const cap = this.mesh(new THREE.BoxGeometry(radius * 2.5, 0.45, radius * 2.5), mat);
    cap.position.y = height - 0.225;
    const ring = this.mesh(new THREE.CylinderGeometry(radius * 1.15, radius * 0.95, 0.2, 20), mat);
    ring.position.y = height - 0.55;
    g.add(plinth, shaft, ring, cap);
    return g;
  }

  /** Annular-sector wedge (one voussoir). */
  wedge(r0, r1, a0, a1, depth) {
    const s = new THREE.Shape();
    const seg = 6;
    for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * (i / seg); const p = [Math.cos(a) * r1, Math.sin(a) * r1]; i ? s.lineTo(...p) : s.moveTo(...p); }
    for (let i = seg; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / seg); s.lineTo(Math.cos(a) * r0, Math.sin(a) * r0); }
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -depth / 2);
    return g;
  }

  /**
   * A gate: two block-stacked jambs + semicircular arch of voussoirs with a glowing keystone.
   * Every block is interactive.
   */
  gate({ span = 5.2, jambHeight = 4.2, thickness = 1.0, depth = 1.3, pieces = 13, keystoneGlow = true } = {}) {
    const g = new THREE.Group();
    const r0 = span / 2, r1 = span / 2 + thickness;
    const rows = 5, rowH = jambHeight / rows;
    const rnd = mulberry32(span * 1000);
    for (const side of [-1, 1]) {
      for (let i = 0; i < rows; i++) {
        const w = thickness * (1 + (i % 2) * 0.08);
        const b = this.mesh(this.block(w, rowH - 0.05, depth * (1 + (rnd() - 0.5) * 0.06)), i % 2 ? this.stone : this.stoneDark);
        b.position.set(side * (r0 + thickness / 2), rowH * (i + 0.5), 0);
        this.interactive(b, g);
      }
      const base = this.mesh(this.block(thickness * 1.5, 0.4, depth * 1.4), this.stoneDark);
      base.position.set(side * (r0 + thickness / 2), -0.15, 0);
      g.add(base);
    }
    const gap = 0.025;
    for (let i = 0; i < pieces; i++) {
      const a0 = Math.PI - (i / pieces) * Math.PI - gap, a1 = Math.PI - ((i + 1) / pieces) * Math.PI + gap;
      const key = i === Math.floor(pieces / 2);
      let mat = i % 2 ? this.stone : this.stoneDark;
      if (key && keystoneGlow) {
        mat = this.stone.clone();
        mat.emissive = new THREE.Color('#ffb04a');
        mat.emissiveIntensity = 0.0;
        mat.userData.keep = true;
        this.glows.push({ mat, base: 1.4, speed: 1.2 });
      }
      const geo = this.wedge(r0, key ? r1 + 0.25 : r1, Math.min(a0, a1), Math.max(a0, a1), key ? depth * 1.12 : depth);
      // centre each wedge on its own centroid so it can rotate/push nicely
      geo.computeBoundingBox();
      const c = geo.boundingBox.getCenter(new THREE.Vector3());
      geo.translate(-c.x, -c.y, -c.z);
      const m = this.mesh(geo, mat);
      m.position.set(c.x, jambHeight + c.y, c.z);
      this.interactive(m, g);
    }
    return g;
  }

  /** Solid (non-interactive) arch for repeating colonnades. */
  solidArch({ span = 4, height = 4, thickness = 0.8, depth = 1 } = {}) {
    const w = span / 2 + thickness;
    const s = new THREE.Shape();
    // no repeated points: duplicate vertices give zero-length walls -> NaN normals -> bloom blackout
    const top = height + span / 2 + thickness * 0.9;
    s.moveTo(-w, 0); s.lineTo(-w, top); s.lineTo(w, top); s.lineTo(w, 0);
    s.lineTo(span / 2, 0);
    s.absarc(0, height, span / 2, 0, Math.PI, false);
    s.lineTo(-span / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 24 });
    g.translate(0, 0, -depth / 2);
    return this.mesh(g, this.stone);
  }

  /** Standing stone (menhir) with a rough top. */
  menhir(h, w) {
    const g = new THREE.CylinderGeometry(w * 0.42, w * 0.62, h, 9, 6);
    const p = g.attributes.position;
    const seed = h * 7.3 + w * 3.1;
    const hn = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453; return s - Math.floor(s); };
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = (y + h / 2) / h; // 0 bottom .. 1 top
      const n = hn(Math.round(x * 100), Math.round(y * 100), Math.round(z * 100));
      const sc = 0.88 + n * 0.22;
      p.setXYZ(i, x * sc * (1 - 0.25 * k * k), y + (k > 0.99 ? (n - 0.5) * 0.35 : 0), z * sc * 0.72);
    }
    g.computeVertexNormals();
    g.translate(0, h / 2, 0);
    return this.mesh(g, this.stoneDark);
  }

  /** Emissive vein ring around a pillar (rises and fades in animate()). */
  vein(radius, height) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf85').multiplyScalar(3), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.02, 6, 48), mat);
    m.rotation.x = Math.PI / 2;
    m.userData.vein = { height, phase: Math.random() * 10, speed: 0.25 + Math.random() * 0.15 };
    return m;
  }

  update(t) {
    for (const g of this.glows) g.mat.userData.baseEmissive = g.base * (0.65 + 0.35 * Math.sin(t * g.speed));
  }
}
