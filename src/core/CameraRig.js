import * as THREE from 'three';
import { ISLANDS, SHOTS, CONFIG } from '../config.js';

const V = (a) => new THREE.Vector3(...a);
const deg = THREE.MathUtils.degToRad;

/*
 * Flight plan. One entry per scroll segment: segment i starts at chapter i's shot and ends at chapter i+1's
 * shot; the last segment is the loop: through the summit gate, up into the mist, then back to chapter 1.
 * Waypoints are island-relative: { at: islandIndex, p: camera, l: look target }. `mid` inserts a dip toward
 * the cloud sea halfway between the previous and next waypoint.
 */
const ring = (at, c, deg0, r, y, look) => ({ at, p: [c[0] + Math.cos(deg(deg0)) * r, y, c[1] + Math.sin(deg(deg0)) * r], l: look });
const FLIGHTS = [
  // 1 -> 2: straight through the gate arch, off the far edge, down over the clouds
  { weight: 1.0, points: [
    { at: 0, p: [1.4, 3.6, 13], l: [0, 3.1, -2] },
    { at: 0, p: [0, 3.0, 3.5], l: [0, 2.9, -8] },
    { at: 0, p: [0, 3.0, -2], l: [0, 2.8, -14] },
    { at: 0, p: [0, 3.3, -9], l: [-1, 1.5, -26] },
    { at: 0, p: [-1, 2.4, -19], l: [-4, 0, -40] },
    { mid: { side: -6, dip: -5 } },
  ] },
  // 2 -> 3: a low orbit around the standing stones, then a crane climb and a high glide down into the courtyard
  { weight: 1.15, points: [
    ring(1, [2, -2], 150, 14, 4.0, [2, 1.6, -2]),
    ring(1, [2, -2], 195, 12.5, 5.2, [2, 1.6, -2]),
    ring(1, [2, -2], 240, 12.5, 7.2, [2, 1.8, -2]),
    ring(1, [2, -2], 285, 14, 10, [4, 2.5, -10]),
    { at: 1, p: [10, 18, -30], l: [14, 6, -60] },
    { at: 2, p: [-5, 16, 36], l: [0, 2.6, 0] },
  ] },
  // 3 -> 4: dive between two pillars, circle the orb up close, leave through the far gap
  { weight: 1.6, points: [
    { at: 2, p: [-1, 5.6, 15], l: [0, 2.6, 0] },
    { at: 2, p: [0, 3.4, 9.6], l: [0, 2.4, 0] },
    ring(2, [0, 0], 90, 5.2, 3.3, [0, 2.3, 0]),
    ring(2, [0, 0], 135, 4.1, 3.1, [0, 2.3, 0]),
    ring(2, [0, 0], 180, 3.5, 2.9, [0, 2.3, 0]),
    ring(2, [0, 0], 225, 4.1, 3.1, [0, 2.3, 0]),
    ring(2, [0, 0], 270, 5.4, 3.3, [0, 2.6, -14]),
    { at: 2, p: [0, 3.4, -9.8], l: [0, 2.6, -24] },
    { at: 2, p: [-0.5, 3.0, -17], l: [-4, 1, -40] },
    { mid: { side: 6, dip: -5 } },
  ] },
  // 4 -> 5: down the axis of the colonnade, through every arch, then up to the summit
  { weight: 1.1, points: [
    { at: 3, p: [0.8, 2.5, 10.5], l: [0, 2.3, 0] },
    { at: 3, p: [0, 2.3, 6], l: [0, 2.3, -6] },
    { at: 3, p: [0, 2.3, -2.4], l: [0, 2.3, -14] },
    { at: 3, p: [0, 2.4, -10.8], l: [0, 2.4, -24] },
    { at: 3, p: [0, 2.9, -16], l: [2, 3, -40] },
    { mid: { side: -5, dip: -4 } },
  ] },
  // 5 -> loop: through the summit gate into the light beam and up into the mist
  { weight: 1.0, loop: true, points: [
    { at: 4, p: [0, 4.6, 12], l: [0, 5.2, -4] },
    { at: 4, p: [0, 4.9, 1.5], l: [0, 5.4, -12] },
    { at: 4, p: [0, 5.3, -4], l: [0, 7, -20] },
    { at: 4, p: [0, 8.5, -14], l: [0, 15, -40] },
    { at: 4, p: [0, 16, -30], l: [0, 24, -60] },
    { at: 4, p: [0, 24, -46], l: [0, 32, -80] },
  ] },
];

/**
 * Scroll-driven camera. Each segment is its own Catmull-Rom flight between two chapter shots, sampled by arc
 * length so speed stays even through tight orbits. Scroll progress lingers at each chapter (eased plateaus),
 * the camera damps toward the target, and the mouse / device tilt adds a subtle look offset.
 */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    const n = ISLANDS.length;
    const world = (at, a) => V(ISLANDS[at].pos).add(V(a));
    const shot = (i) => ({ p: world(i, SHOTS[i].cam), l: world(i, SHOTS[i].look) });

    this.segments = FLIGHTS.map((f, i) => {
      const P = [], L = [];
      const start = shot(i);
      P.push(start.p); L.push(start.l);
      const end = f.loop ? null : shot(i + 1);
      const pts = f.points;
      pts.forEach((w, k) => {
        if (w.mid) {
          const nxt = pts[k + 1] ? { p: world(pts[k + 1].at, pts[k + 1].p), l: world(pts[k + 1].at, pts[k + 1].l) } : end;
          const a = P[P.length - 1], al = L[L.length - 1];
          P.push(a.clone().lerp(nxt.p, 0.5).add(new THREE.Vector3(w.mid.side, w.mid.dip, 0)));
          L.push(al.clone().lerp(nxt.l, 0.6).add(new THREE.Vector3(0, -2, 0)));
        } else { P.push(world(w.at, w.p)); L.push(world(w.at, w.l)); }
      });
      if (end) { P.push(end.p); L.push(end.l); }
      const pc = new THREE.CatmullRomCurve3(P, false, 'centripetal', 0.5);
      const lc = new THREE.CatmullRomCurve3(L, false, 'centripetal', 0.5);
      // pacing: each span gets time ~ length^0.38, so close-up detail (tight orbits, arch passes) is savoured
      // while long cloud crossings move briskly, without the speed jumps of per-point timing
      const spans = P.length - 1, w = [];
      for (let k = 0; k < spans; k++) {
        let len = 0; const a = new THREE.Vector3(), b = new THREE.Vector3();
        pc.getPoint(k / spans, a);
        for (let j = 1; j <= 24; j++) { pc.getPoint((k + j / 24) / spans, b); len += a.distanceTo(b); a.copy(b); }
        w.push(Math.pow(len, 0.38));
      }
      const W = w.reduce((x, y) => x + y, 0);
      return { pc, lc, w, W, spans };
    });

    // scroll budget per segment (longer flights get more scroll)
    const total = FLIGHTS.reduce((s, f) => s + f.weight, 0);
    let acc = 0;
    this.stops = [0, ...FLIGHTS.map((f) => (acc += f.weight) / total)];

    this.chapters = n;
    this.c = 0; this.target = 0;  // continuous chapter index, 0..n (n = end of the loop flight)
    this.arrive = 0;              // >0 right after the loop: camera glides in from the mist
    this.mouse = new THREE.Vector2(); this.mouseS = new THREE.Vector2();
    this.tilt = new THREE.Vector2();
    this._p = new THREE.Vector3(); this._l = new THREE.Vector3(); this._q = new THREE.Vector3();
    this.update(0, 1);
  }

  /** Scroll progress (0..1) at which chapter i rests. */
  progressOf(i) { return this.stops[Math.max(0, Math.min(this.stops.length - 1, i))]; }

  /** Map linear scroll 0..1 to a chapter float with plateaus at every chapter. */
  ease(p) {
    const s = this.stops;
    let i = 0;
    while (i < s.length - 2 && p >= s[i + 1]) i++;
    const f = THREE.MathUtils.clamp((p - s[i]) / (s[i + 1] - s[i]), 0, 1);
    const hold = 0.16;
    let g;
    if (f < hold) g = 0; else if (f > 1 - hold) g = 1; else { const k = (f - hold) / (1 - 2 * hold); g = k * k * (3 - 2 * k); }
    return i + g;
  }

  /** Inverse-ish of ease for snapping: nearest resting chapter for a scroll progress. */
  nearestChapter(p) {
    let best = 0;
    this.stops.forEach((s, i) => { if (Math.abs(s - p) < Math.abs(this.stops[best] - p)) best = i; });
    return best;
  }

  setProgress(p) { this.target = this.ease(THREE.MathUtils.clamp(p, 0, 1)); }

  /** Jump without damping (used by the loop). */
  jump(c) { this.c = this.target = c; }

  sample(c, outP, outL) {
    const segs = this.segments;
    const i = Math.min(Math.floor(c), segs.length - 1);
    const f = THREE.MathUtils.clamp(c - i, 0, 1);
    const { pc, lc, w, W, spans } = segs[i];
    let T = f * W, k = 0;
    while (k < spans - 1 && T > w[k]) { T -= w[k]; k++; }
    const t = (k + Math.min(1, T / w[k])) / spans;
    pc.getPoint(t, outP);
    lc.getPoint(t, outL);
  }

  update(dt, snap = 0) {
    const k = snap || 1 - Math.exp(-dt * CONFIG.camera.smoothing);
    this.c += (this.target - this.c) * k;
    this.mouseS.lerp(this.mouse, 1 - Math.exp(-dt * 3));
    this.sample(this.c, this._p, this._l);
    // after the loop the camera drifts in out of the mist instead of popping into place
    if (this.arrive > 0.0005) {
      const a = this.arrive * this.arrive * (3 - 2 * this.arrive);
      this._p.add(this._q.set(0, 3.5 * a, 22 * a));
      this.arrive *= Math.exp(-dt * 0.75);
    } else this.arrive = 0;
    const cam = this.camera;
    const t = performance.now() / 1000;
    this._p.y += Math.sin(t * 0.6) * 0.08;   // subtle breathing
    cam.position.copy(this._p);
    cam.lookAt(this._l);
    cam.rotateY(-(this.mouseS.x + this.tilt.x) * CONFIG.camera.mouseYaw);
    cam.rotateX((this.mouseS.y + this.tilt.y) * CONFIG.camera.mousePitch);
    // gentle bank into turns while flying
    this.sample(Math.min(this.chapters - 0.001, this.c + 0.01), this._q, this._l);
    this._q.sub(cam.position).applyQuaternion(cam.quaternion.clone().invert());
    cam.rotateZ(THREE.MathUtils.clamp(-this._q.x * 0.04, -0.07, 0.07) * this.flight());
  }

  /** 0 when sitting at a chapter, 1 mid-flight. */
  flight() { return Math.sin((this.c - Math.floor(this.c)) * Math.PI); }

  /** Continuous chapter index (0..n, where n is the end of the loop flight). */
  chapterFloat() { return this.c; }
}
