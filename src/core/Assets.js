import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { CONFIG } from '../config.js';

const PBR_SETS = ['large_sandstone_blocks_01', 'marble_01', 'grassy_cobblestone', 'castle_wall_slates'];
const MODELS = ['island_tree_01', 'shrub_01', 'boulder_01', 'namaqualand_boulder_02', 'rock_moss_set_01', 'fern_02'];

export class Assets {
  constructor(renderer, onProgress) {
    this.renderer = renderer;
    this.manager = new THREE.LoadingManager();
    this.manager.onProgress = (_url, loaded, total) => onProgress?.(loaded / total);
    this.tex = new THREE.TextureLoader(this.manager);
    this.gltf = new GLTFLoader(this.manager).setMeshoptDecoder(MeshoptDecoder);
    this.hdr = new HDRLoader(this.manager);
    this.textures = {};
    this.models = {};
    this.pbr = {};
  }

  loadTexture(url, srgb = false) {
    return new Promise((res, rej) => this.tex.load(url, (t) => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      res(t);
    }, undefined, rej));
  }

  async loadAll() {
    const jobs = [];
    jobs.push(new Promise((res, rej) => this.hdr.load(CONFIG.hdri, (t) => { t.mapping = THREE.EquirectangularReflectionMapping; this.textures.hdri = t; res(); }, undefined, rej)));
    for (const set of PBR_SETS) {
      jobs.push(Promise.all([
        this.loadTexture(`/textures/${set}/diff.webp`, true),
        this.loadTexture(`/textures/${set}/nor_gl.webp`),
        this.loadTexture(`/textures/${set}/arm.webp`),
      ]).then(([map, normal, arm]) => { this.pbr[set] = { map, normal, arm }; }));
    }
    jobs.push(this.loadTexture('/textures/waternormals.jpg').then((t) => { this.textures.waterNormals = t; }));
    for (const m of MODELS) {
      jobs.push(new Promise((res, rej) => this.gltf.load(`/glb/${m}.glb`, (g) => {
        g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        this.models[m] = g.scene; res();
      }, undefined, rej)));
    }
    await Promise.all(jobs);
  }

  /** PBR material from a Poly Haven texture set (diff / nor_gl / arm packed AO-Rough-Metal). */
  material(set, { repeat = [1, 1], color = '#ffffff', normalScale = 1, extra = {} } = {}) {
    const s = this.pbr[set];
    const clone = (t) => { const c = t.clone(); c.repeat.set(...repeat); c.needsUpdate = true; return c; };
    const arm = clone(s.arm);
    return new THREE.MeshStandardMaterial({
      map: clone(s.map), normalMap: clone(s.normal), normalScale: new THREE.Vector2(normalScale, normalScale),
      aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1, color, ...extra,
    });
  }
}
