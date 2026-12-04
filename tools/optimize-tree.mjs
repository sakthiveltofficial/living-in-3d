// Simplify only trunk/branch primitives of a Poly Haven tree; keep leaf cards intact.
// usage: node tools/optimize-tree.mjs <in.gltf> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplifyPrimitive, dedup, prune, textureCompress, reorder, quantize, meshopt as meshoptFn } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [, , input, output] = process.argv;
const KEEP = 0.33, GROW = 1.45;

/** Keep a random subset of leaf "islands" (connected components), enlarged about their centroid. */
function thinLeaves(prim, keep, grow) {
  const idx = prim.getIndices().getArray();
  const pos = prim.getAttribute('POSITION');
  const n = pos.getCount();
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let i = 0; i < idx.length; i += 3) { const a = find(idx[i]), b = find(idx[i + 1]), c = find(idx[i + 2]); parent[b] = a; parent[c] = a; }
  // deterministic hash per component root
  const keepRoot = (r) => ((Math.imul(r, 2654435761) >>> 0) / 4294967296) < keep;
  const out = [];
  const centroid = new Map();
  const v = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const r = find(i); if (!keepRoot(r)) continue;
    pos.getElement(i, v);
    const c = centroid.get(r) || [0, 0, 0, 0]; c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; c[3]++; centroid.set(r, c);
  }
  for (let i = 0; i < idx.length; i += 3) if (keepRoot(find(idx[i]))) out.push(idx[i], idx[i + 1], idx[i + 2]);
  for (let i = 0; i < n; i++) {
    const c = centroid.get(find(i)); if (!c) continue;
    pos.getElement(i, v);
    const cx = c[0] / c[3], cy = c[1] / c[3], cz = c[2] / c[3];
    pos.setElement(i, [cx + (v[0] - cx) * grow, cy + (v[1] - cy) * grow, cz + (v[2] - cz) * grow]);
  }
  const Arr = n > 65535 ? Uint32Array : Uint16Array;
  prim.getIndices().setArray(new Arr(out));
  console.log('leaf components kept:', centroid.size, 'tris', out.length / 3);
}
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
await doc.transform(weld(), dedup());
for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const name = prim.getMaterial()?.getName() || '';
    const tris = (prim.getIndices()?.getCount() || 0) / 3;
    const isLeaf = /leaf|leaves/i.test(name);
    console.log(name, tris, isLeaf ? 'keep' : 'simplify');
    if (!isLeaf) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: 0.06, error: 0.01 });
    else { thinLeaves(prim, KEEP, GROW); simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: 0.3, error: 0.004 }); }
  }
}
await doc.transform(
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024] }),
  reorder({ encoder: MeshoptEncoder }),
  quantize(),
  meshoptFn({ encoder: MeshoptEncoder }),
);
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) console.log('after', p.getMaterial()?.getName(), (p.getIndices()?.getCount() || 0) / 3);
await io.write(output, doc);
