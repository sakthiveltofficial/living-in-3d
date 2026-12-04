import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { ISLANDS, CONFIG } from '../config.js';
import { mulberry32 } from '../utils/noise.js';
import { Island } from './Island.js';
import { Architecture } from './Architecture.js';
import { createGrass, grassUniforms } from './Grass.js';
import { createCloudSea, createCloudFloor, cloudUniforms } from './Clouds.js';
import { createOrb } from './Orb.js';
import { createFireflies, particleUniforms } from './Particles.js';

export class World {
  constructor(scene, assets, quality) {
    this.q = quality;
    this.scene = scene;
    this.assets = assets;
    this.arch = new Architecture(assets);
    this.islands = ISLANDS.map((def, i) => new Island(assets, def, i * 13.37 + 2));
    this.waters = [];
    this.veins = [];
    this.beams = [];
    this.groundMeshes = [];

    for (const isl of this.islands) {
      scene.add(isl.group);
      this.groundMeshes.push(isl.top);
    }
    this.buildGate(this.islands[0]);
    this.buildMeadow(this.islands[1]);
    this.buildCourtyard(this.islands[2]);
    this.buildColonnade(this.islands[3]);
    this.buildSummit(this.islands[4]);

    this.cloudSea = createCloudSea({ ...CONFIG.clouds, count: Math.round(CONFIG.clouds.count * quality.clouds) });
    this.cloudFloor = createCloudFloor();
    scene.add(this.cloudSea, this.cloudFloor);
  }

  /** Place a GLB model on an island surface, normalised to a target height. */
  prop(name, island, x, z, height, rotY = 0) {
    const src = this.assets.models[name];
    const m = src.clone(true);
    const box = new THREE.Box3().setFromObject(src);
    const size = box.getSize(new THREE.Vector3());
    const s = height / size.y;
    m.scale.setScalar(s);
    m.rotation.y = rotY;
    m.position.set(x, island.heightAt(x, z) - box.min.y * s - 0.05, z);
    island.group.add(m);
    return m;
  }

  scatter(island, names, n, { minR = 0, maxR = 0.9, h = [0.6, 1.4], seed = 1, avoid = [] } = {}) {
    const rnd = mulberry32(seed);
    let placed = 0, guard = 0;
    while (placed < n && guard++ < n * 40) {
      const a = rnd() * Math.PI * 2, r = (minR + rnd() * (maxR - minR)) * island.R;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!island.inside(x, z, 0.9) || avoid.some((e) => Math.hypot(x - e.x, z - e.z) < e.r)) continue;
      this.prop(names[Math.floor(rnd() * names.length)], island, x, z, h[0] + rnd() * (h[1] - h[0]), rnd() * 6.28);
      placed++;
    }
  }

  grass(island, opts) {
    const o = { count: CONFIG.grass.bladesPerIsland, height: CONFIG.grass.height, width: CONFIG.grass.width, ...opts };
    o.count = Math.round(o.count * this.q.grass);
    const g = createGrass(island, o);
    (island.grass ||= []).push(g);
    island.group.add(g);
    return g;
  }

  fireflies(island, opts) {
    const f = createFireflies(island, opts);
    island.group.add(f);
  }

  // ---------------------------------------------------------------- chapter 1
  buildGate(isl) {
    const gate = this.arch.gate({ span: 5.2, jambHeight: 4.2, thickness: 1.0, depth: 1.3 });
    gate.position.set(0, isl.heightAt(0, -2) + 0.1, -2);
    isl.group.add(gate);
    // stepping stones leading to the gate
    for (let i = 0; i < 6; i++) {
      const s = this.arch.mesh(new THREE.CylinderGeometry(0.65, 0.7, 0.18, 9), this.arch.stoneDark);
      const z = 9 - i * 1.8, x = Math.sin(i * 1.3) * 0.5;
      s.position.set(x, isl.heightAt(x, z) + 0.02, z);
      s.rotation.y = i;
      isl.group.add(s);
    }
    const avoid = [{ x: 0, z: -2, r: 4.6 }, { x: 0, z: 4, r: 1.6 }];
    this.prop('island_tree_01', isl, -8.5, -5, 9.5, 0.6);
    this.prop('island_tree_01', isl, 9, -7.5, 7.5, 2.2);
    this.scatter(isl, ['shrub_01'], 9, { minR: 0.45, h: [0.8, 1.6], seed: 11, avoid });
    this.scatter(isl, ['rock_moss_set_01', 'boulder_01'], 6, { minR: 0.55, h: [0.4, 1.1], seed: 12, avoid });
    this.grass(isl, { exclude: [{ x: -2.6, z: -2, r: 0.9 }, { x: 2.6, z: -2, r: 0.9 }, { x: 0, z: 4, r: 0.0 }], seed: 1 });
    this.fireflies(isl, { count: 70, seed: 1 });
  }

  // ---------------------------------------------------------------- chapter 2
  buildMeadow(isl) {
    const cx = 2, cz = -2, R = 6.2, N = 9;
    const ring = new THREE.Group();
    ring.position.set(cx, 0, cz);
    isl.group.add(ring);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + 0.3;
      const h = 2.2 + ((i * 37) % 10) / 10 * 2.2, w = 0.9 + ((i * 53) % 7) / 10;
      const m = this.arch.menhir(h, w);
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      m.position.set(x, isl.heightAt(cx + x, cz + z) - 0.15, z);
      m.rotation.y = -a;
      this.arch.interactive(m, ring);
    }
    const avoid = [{ x: cx, z: cz, r: R + 1.4 }];
    this.prop('island_tree_01', isl, 10, 3, 8.5, 1.1);
    this.scatter(isl, ['boulder_01', 'namaqualand_boulder_02'], 7, { minR: 0.5, h: [0.9, 2.2], seed: 21, avoid });
    this.scatter(isl, ['fern_02', 'shrub_01'], 16, { minR: 0.2, h: [0.6, 1.3], seed: 22, avoid });
    this.grass(isl, { height: 1.05, base: '#2b4419', tip: '#c2c86a', count: 34000, seed: 2 });
    this.fireflies(isl, { count: 160, seed: 2 });
  }

  // ---------------------------------------------------------------- chapter 3
  buildCourtyard(isl) {
    const g = new THREE.Group();
    isl.group.add(g);
    // pool rim
    const rimShape = new THREE.Shape(); rimShape.absarc(0, 0, 6.3, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.absarc(0, 0, 5.6, 0, Math.PI * 2, true); rimShape.holes.push(hole);
    const rimGeo = new THREE.ExtrudeGeometry(rimShape, { depth: 0.5, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, curveSegments: 64 });
    rimGeo.rotateX(-Math.PI / 2);
    const rim = this.arch.mesh(rimGeo, this.arch.stone);
    rim.position.y = 0.05;
    g.add(rim);
    // reflective water
    const water = new Water(new THREE.CircleGeometry(5.65, 64), {
      textureWidth: this.q.waterRes, textureHeight: this.q.waterRes, waterNormals: this.assets.textures.waterNormals,
      sunDirection: new THREE.Vector3(...CONFIG.sun.dir).normalize(), sunColor: 0xfff1d6, waterColor: 0x4d6b74, distortionScale: 1.4, fog: true,
    });
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.38;
    water.material.uniforms.size.value = 2.5;
    g.add(water);
    this.waters.push(water);
    // pillars in a ring + entablature ring
    const N = 8, PR = 8.6, PH = 5.2;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.PI / N;
      const p = this.arch.pillar(PH, 0.45);
      p.position.set(Math.cos(a) * PR, isl.heightAt(Math.cos(a) * PR, Math.sin(a) * PR), Math.sin(a) * PR);
      g.add(p);
      for (let k = 0; k < 3; k++) {
        const v = this.arch.vein(0.5, PH - 0.8);
        v.position.copy(p.position); v.userData.vein.base = p.position.y + 0.4; v.userData.vein.phase += k * 2.1;
        g.add(v); this.veins.push(v);
      }
    }
    const ringShape = new THREE.Shape(); ringShape.absarc(0, 0, PR + 0.75, 0, Math.PI * 2, false);
    const h2 = new THREE.Path(); h2.absarc(0, 0, PR - 0.75, 0, Math.PI * 2, true); ringShape.holes.push(h2);
    const entGeo = new THREE.ExtrudeGeometry(ringShape, { depth: 0.7, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, curveSegments: 96 });
    entGeo.rotateX(-Math.PI / 2);
    const ent = this.arch.mesh(entGeo, this.arch.stoneDark);
    ent.position.y = PH + 0.25;
    g.add(ent);
    // the orb
    this.orb = createOrb(1.25);
    this.orb.group.position.set(0, 2.3, 0);
    g.add(this.orb.group);
    this.prop('island_tree_01', isl, -11, -6, 7.5, 0.3);
    this.scatter(isl, ['shrub_01'], 8, { minR: 0.72, h: [0.8, 1.4], seed: 31 });
    this.grass(isl, { ring: [10.2, 99], count: 14000, seed: 3 });
    this.fireflies(isl, { count: 90, seed: 3, color: '#ffb057' });
  }

  // ---------------------------------------------------------------- chapter 4
  buildColonnade(isl) {
    const g = new THREE.Group();
    isl.group.add(g);
    const N = 5;
    for (let i = 0; i < N; i++) {
      const z = 6 - i * 4.2;
      const a = this.arch.solidArch({ span: 3.6, height: 3.6, thickness: 0.7, depth: 0.9 });
      a.position.set(0, isl.heightAt(0, z) - 0.05, z);
      g.add(a);
      for (const sx of [-1, 1]) {
        const v = this.arch.vein(0.62, 3.6);
        v.scale.set(1, 1, 0.75);
        v.position.set(sx * 2.15, isl.heightAt(0, z), z);
        v.userData.vein.base = v.position.y + 0.2; v.userData.vein.phase = i * 0.9 + (sx > 0 ? 0.4 : 0);
        g.add(v); this.veins.push(v);
      }
    }
    // floor slabs under the colonnade
    for (let i = 0; i < 12; i++) {
      const z = 8 - i * 1.7;
      const s = this.arch.mesh(new THREE.BoxGeometry(3.2, 0.16, 1.6), i % 2 ? this.arch.stone : this.arch.stoneDark);
      s.position.set(0, isl.heightAt(0, z) + 0.02, z);
      g.add(s);
    }
    const avoid = [{ x: 0, z: -2, r: 0 }];
    this.prop('island_tree_01', isl, 8, -4, 8, 2.8);
    this.prop('island_tree_01', isl, -8, 2, 6.5, 4.1);
    this.scatter(isl, ['shrub_01', 'fern_02'], 12, { minR: 0.35, h: [0.7, 1.4], seed: 41, avoid });
    // keep the colonnade path clear of grass
    this.grass(isl, { exclude: Array.from({ length: 14 }, (_, i) => ({ x: 0, z: 9 - i * 1.6, r: 2.1 })), seed: 4 });
    this.fireflies(isl, { count: 80, seed: 4 });
  }

  // ---------------------------------------------------------------- chapter 5
  buildSummit(isl) {
    const gate = this.arch.gate({ span: 6.4, jambHeight: 6.2, thickness: 1.5, depth: 1.8, pieces: 15 });
    gate.position.set(0, isl.heightAt(0, -4) + 1.2, -4);
    isl.group.add(gate);
    // stepped plinth
    for (let i = 0; i < 4; i++) {
      const w = 13 - i * 2, d = 7 - i * 1.2;
      const s = this.arch.mesh(new THREE.BoxGeometry(w, 0.32, d), i % 2 ? this.arch.stone : this.arch.stoneDark);
      s.position.set(0, isl.heightAt(0, -4) + 0.16 + i * 0.3, -4 + i * 0.05);
      isl.group.add(s);
    }
    // light beam through the gate
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#ffd28a') } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
        void main(){ float a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.6) * smoothstep(0.0, 0.5, vUv.x) * (1.0 - smoothstep(0.5, 1.0, vUv.x));
        a *= 0.55 + 0.45 * sin(vUv.y * 18.0 - uTime * 1.5) * 0.3 + 0.3; gl_FragColor = vec4(uColor * 0.45 * a, a * 0.5); }`,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 14, 32, 1, true), beamMat);
    beam.position.set(0, isl.heightAt(0, -4) + 8.4, -4);
    isl.group.add(beam);
    this.beams.push(beamMat);
    const avoid = [{ x: 0, z: -4, r: 7.5 }];
    this.prop('island_tree_01', isl, 9.5, -9, 12, 1.4);
    this.prop('island_tree_01', isl, -10, -7, 10, 5.2);
    this.prop('island_tree_01', isl, -6, 9, 6.5, 3.3);
    this.scatter(isl, ['shrub_01', 'fern_02'], 14, { minR: 0.45, h: [0.8, 1.6], seed: 51, avoid });
    this.scatter(isl, ['boulder_01', 'rock_moss_set_01'], 6, { minR: 0.6, h: [0.6, 1.6], seed: 52, avoid });
    this.grass(isl, { exclude: avoid, count: 32000, tip: '#d1c46a', seed: 5 });
    this.fireflies(isl, { count: 180, seed: 5, height: 7, color: '#ffd08a' });
  }

  update(t, dt, camera) {
    grassUniforms.uTime.value = t;
    cloudUniforms.uTime.value = t;
    particleUniforms.uTime.value = t;
    this.arch.update(t);
    if (this.orb) this.orb.uniforms.uTime.value = t;
    for (const b of this.beams) b.uniforms.uTime.value = t;
    for (const w of this.waters) {
      w.material.uniforms.time.value = t * 0.35;
      const wp = w.getWorldPosition(new THREE.Vector3());
      w.visible = wp.distanceTo(camera.position) < 80;
    }
    for (const v of this.veins) {
      const d = v.userData.vein;
      const k = ((t * d.speed + d.phase) % 4) / 4;   // 0..1 cycle
      v.position.y = d.base + k * d.height;
      v.material.opacity = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.9;
    }
  }
}
