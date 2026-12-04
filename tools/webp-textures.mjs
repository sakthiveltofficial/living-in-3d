// Convert public/textures/*/{diff,nor_gl,arm}.jpg -> .webp (high quality), keep jpg out of the build.
import sharp from 'sharp';
import { readdirSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
const root = 'public/textures';
let before = 0, after = 0;
for (const dir of readdirSync(root)) {
  const d = join(root, dir);
  if (!statSync(d).isDirectory()) continue;
  for (const f of readdirSync(d).filter((f) => f.endsWith('.jpg'))) {
    const src = join(d, f), out = src.replace(/\.jpg$/, '.webp');
    const q = f.startsWith('nor') ? 94 : 90;   // normals need more bits
    await sharp(src).webp({ quality: q, effort: 6 }).toFile(out);
    before += statSync(src).size; after += statSync(out).size;
    unlinkSync(src);
  }
}
console.log(`textures: ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
