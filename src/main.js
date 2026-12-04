import './style.css';
import * as THREE from 'three';
import Lenis from 'lenis';
import gsap from 'gsap';
import { CONFIG, ISLANDS } from './config.js';
import { Assets } from './core/Assets.js';
import { CameraRig } from './core/CameraRig.js';
import { Post } from './core/Post.js';
import { Ambience } from './core/Audio.js';
import { World } from './world/World.js';
import { StoneInteraction } from './world/Stones.js';
import { grassUniforms } from './world/Grass.js';
import { particleUniforms } from './world/Particles.js';
import { UI, Veil, renderProfile } from './ui/UI.js';
import { PROFILES, detectTier } from './core/Quality.js';

history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

renderProfile();
const canvas = document.getElementById('webgl');
const loaderEl = document.getElementById('loader');
const touch = matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------- renderer / scene
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = CONFIG.renderer.exposure;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;   // shadows are re-rendered only when something that casts them moves
const tier = detectTier(renderer);
const Q = PROFILES[tier];
document.documentElement.dataset.quality = tier;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(CONFIG.fog.color, CONFIG.fog.density);
scene.background = new THREE.Color(CONFIG.fog.color);

const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, innerWidth / innerHeight, CONFIG.camera.near, CONFIG.camera.far);

const sun = new THREE.DirectionalLight(CONFIG.sun.color, CONFIG.sun.intensity);
const sunDir = new THREE.Vector3(...CONFIG.sun.dir).normalize();
sun.castShadow = true;
sun.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
sun.shadow.camera.left = sun.shadow.camera.bottom = -24;
sun.shadow.camera.right = sun.shadow.camera.top = 24;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 140;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight('#dfe9f5', '#7a6a4f', 0.22);
scene.add(hemi);

let pixelScale = 1;
function maxPR() { return Math.min(devicePixelRatio || 1, touch ? CONFIG.renderer.maxPixelRatioTouch : CONFIG.renderer.maxPixelRatio, Q.maxPR); }

// ---------------------------------------------------------------- loading
const bar = loaderEl.querySelector('.loader__bar span');
const pct = loaderEl.querySelector('.loader__pct');
const assets = new Assets(renderer, (f) => { bar.style.width = `${f * 100}%`; pct.textContent = `${Math.round(f * 100)}%`; });

let world, rig, post, lenis, ui, stones;
const audio = new Ambience();
const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();
const pointer = { ndc: new THREE.Vector2(9, 9), uv: new THREE.Vector2(0.5, 0.5), active: false, speed: 0, lastX: 0, lastY: 0 };
const groundHit = new THREE.Vector3();

async function boot() {
  await assets.loadAll();

  // sky: HDRI background + image-based lighting
  const hdri = assets.textures.hdri;
  scene.background = hdri;
  scene.environment = hdri;
  scene.backgroundIntensity = 1.0;
  scene.environmentIntensity = 0.62;
  scene.backgroundRotation.y = scene.environmentRotation.y = 1.9;

  world = new World(scene, assets, Q);
  rig = new CameraRig(camera);
  post = new Post(renderer, scene, camera, Q);
  stones = new StoneInteraction(world.arch.stones, { onImpact: (g) => audio.chime(g) });
  ui = new UI({ onChapter: (i) => lenis.scrollTo(chapterScroll(i), { duration: 2.6, easing: (t) => 1 - Math.pow(1 - t, 3) }) });

  if (import.meta.env.DEV) window.__app = { renderer, scene, camera, post, world, rig, sun, THREE };
  resize();
  // compile every shader up front so the first scroll never hitches
  renderer.shadowMap.needsUpdate = true;
  renderer.compile(scene, camera);
  post.render(0);

  lenis = new Lenis({ lerp: CONFIG.scroll.lerp, wheelMultiplier: CONFIG.scroll.wheelMultiplier, touchMultiplier: CONFIG.scroll.touchMultiplier, smoothWheel: true });
  lenis.stop();
  lenis.on('scroll', onScroll);
  if (import.meta.env.DEV) window.__app.lenis = lenis;

  loaderEl.classList.add('is-ready');
  loaderEl.querySelector('.loader__enter').addEventListener('click', enter, { once: true });
  renderer.setAnimationLoop(tick);

  // dev helper: ?ch=2.5 skips the gate and parks the camera at that chapter
  const ch = new URLSearchParams(location.search).get('ch');
  if (import.meta.env.DEV && ch !== null) {
    loaderEl.style.display = 'none';
    document.body.classList.remove('is-loading');
    rig.jump(Number(ch));
    window.__go = (v) => rig.jump(Number(v));
  }
}

function chapterScroll(i) {
  // chapter i rests at the start of its scroll segment (the rig owns the per-segment budget)
  return rig.progressOf(i) * (document.documentElement.scrollHeight - innerHeight);
}

function enter() {
  const veil = new Veil();
  loaderEl.classList.add('is-hidden');
  document.body.classList.remove('is-loading');
  veil.reveal();
  lenis.start();
  if (!touch) audio.toggle(), setSoundLabel();
}

// ---------------------------------------------------------------- scroll + snapping
let progress = 0, snapTimer = 0, looping = false, mist = 0;
function onScroll(e) {
  progress = e.progress || 0;
  rig.setProgress(progress);
  clearTimeout(snapTimer);
  snapTimer = setTimeout(softSnap, CONFIG.scroll.snapDelay);
}
function softSnap() {
  const cf = rig.ease(progress);
  const nearest = Math.round(cf);
  const off = Math.abs(cf - nearest);
  // resting partway into a flight: settle on the nearest chapter (or finish the loop if that is closer)
  if (off > 0.005 && off < 0.35) lenis.scrollTo(chapterScroll(nearest), { duration: 1.4, easing: (t) => 1 - Math.pow(1 - t, 3) });
}

/*
 * Endless journey: the last flight climbs through the summit gate into the mist. Once the mist is opaque the
 * scroll position jumps back to the top and the camera drifts in to the first island as the mist thins.
 */
function loopToStart() {
  looping = true;
  clearTimeout(snapTimer);
  mist = 1;
  lenis.scrollTo(0, { immediate: true, force: true });
  progress = 0;
  rig.jump(0);
  rig.arrive = 1;
  renderer.shadowMap.needsUpdate = true;
  setTimeout(() => { looping = false; }, 600);
}

// ---------------------------------------------------------------- input
addEventListener('pointermove', (e) => {
  pointer.ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  pointer.uv.set(e.clientX / innerWidth, 1 - e.clientY / innerHeight);
  pointer.speed = Math.hypot(e.clientX - pointer.lastX, e.clientY - pointer.lastY);
  pointer.lastX = e.clientX; pointer.lastY = e.clientY;
  pointer.active = true;
  if (rig) rig.mouse.set(pointer.ndc.x, pointer.ndc.y);
});
document.addEventListener('pointerleave', () => { pointer.active = false; });
addEventListener('deviceorientation', (e) => {
  if (!rig || e.gamma == null) return;
  rig.tilt.set(THREE.MathUtils.clamp(e.gamma / 25, -1, 1), THREE.MathUtils.clamp((e.beta - 45) / 25, -1, 1));
});

const soundBtn = document.getElementById('sound-btn');
function setSoundLabel() { soundBtn.querySelector('i').textContent = audio.on ? 'on' : 'off'; soundBtn.setAttribute('aria-pressed', String(audio.on)); }
soundBtn.addEventListener('click', () => { audio.toggle(); setSoundLabel(); });
const about = document.getElementById('about');
document.getElementById('about-btn').addEventListener('click', () => { about.classList.add('is-open'); lenis?.stop(); });
document.getElementById('about-close').addEventListener('click', () => { about.classList.remove('is-open'); lenis?.start(); });

// ---------------------------------------------------------------- resize / adaptive quality
function resize() {
  const w = innerWidth, h = innerHeight;
  const pr = maxPR() * pixelScale;
  camera.aspect = w / h;
  camera.fov = CONFIG.camera.fov * (w < h ? 1.35 : 1);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  post?.setSize(w, h, pr);
  particleUniforms.uPixel.value = pr;
}
addEventListener('resize', resize);
// stop all GPU work while the tab is hidden
document.addEventListener('visibilitychange', () => {
  if (!world) return;
  renderer.setAnimationLoop(document.hidden ? null : tick);
  clock.getDelta();
});

let fpsAcc = 0, fpsFrames = 0, lowCount = 0, highCount = 0, lastAdapt = 0;
function adapt(dt, t) {
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc < 1) return;
  const fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0;
  if (fps < CONFIG.adaptive.minFps) { lowCount++; highCount = 0; } else if (fps > CONFIG.adaptive.recoverFps) { highCount++; lowCount = 0; }
  if (t - lastAdapt < 3) return;
  if (lowCount >= 2 && pixelScale > CONFIG.adaptive.minScale) { pixelScale = Math.max(CONFIG.adaptive.minScale, pixelScale - 0.15); resize(); lastAdapt = t; lowCount = 0; }
  else if (highCount >= 5 && pixelScale < 1) { pixelScale = Math.min(1, pixelScale + 0.1); resize(); lastAdapt = t; highCount = 0; }
}

// ---------------------------------------------------------------- frame loop
const sunColA = new THREE.Color(CONFIG.sun.color), sunColB = new THREE.Color(CONFIG.sunsetSun.color);
const lookTmp = new THREE.Vector3();
let lastChapter = -1;

function tick(now) {
  lenis?.raf(now);   // Lenis 1.3 has no internal RAF: drive it from the render loop so scroll and camera stay in sync
  const dt = Math.min(clock.getDelta(), 1 / 20);
  const t = clock.elapsedTime;

  rig.update(dt);
  const N = ISLANDS.length;
  const cf = rig.chapterFloat();
  const chapter = Math.round(cf) % N;   // the end of the loop flight already counts as chapter 1

  // mist: thickens on the climb out of the summit, hides the jump, then thins as chapter 1 drifts in
  const climb = THREE.MathUtils.smoothstep(cf, N - 0.62, N - 0.1);
  if (!looping && climb > 0.985 && rig.target > N - 0.02) loopToStart();
  mist = Math.max(climb, mist * Math.exp(-dt * 0.9));
  scene.fog.density = CONFIG.fog.density * (1 + mist * 14);
  post.finish.uniforms.uHaze.value = mist;
  if (chapter !== lastChapter) { audio.setChapter(chapter); lastChapter = chapter; }

  // golden hour toward the summit
  const late = THREE.MathUtils.smoothstep(cf, 2.6, 4) * (1 - THREE.MathUtils.smoothstep(cf, N - 0.3, N));
  sun.color.copy(sunColA).lerp(sunColB, late);
  sun.intensity = THREE.MathUtils.lerp(CONFIG.sun.intensity, CONFIG.sunsetSun.intensity, late);
  grassUniforms.uSunColor.value.copy(sun.color);
  scene.environmentIntensity = 0.62 - late * 0.1;

  // shadow camera follows the island in view
  camera.getWorldDirection(lookTmp).multiplyScalar(18).add(camera.position);
  const isl = world.islands[Math.max(0, Math.min(ISLANDS.length - 1, chapter))].group.position;
  if (!sun.target.position.equals(isl)) {
    sun.target.position.copy(isl);
    sun.position.copy(isl).addScaledVector(sunDir, 70);
    renderer.shadowMap.needsUpdate = true;
  }

  // cursor -> ground hit (grass push/glow) and stone push
  raycaster.setFromCamera(pointer.ndc, camera);
  let onGround = 0;
  if (pointer.active) {
    const hit = raycaster.intersectObjects(world.groundMeshes, false)[0];
    if (hit) { groundHit.copy(hit.point); onGround = 1; }
  }
  grassUniforms.uCursor.value.lerp(groundHit, onGround ? 0.25 : 0);
  grassUniforms.uCursorOn.value += ((onGround ? 1 : 0) - grassUniforms.uCursorOn.value) * Math.min(1, dt * 4);
  stones.setRay(raycaster, pointer.active, pointer.speed);
  pointer.speed *= 0.9;
  stones.update(dt);
  if (stones.moving) renderer.shadowMap.needsUpdate = true;

  // draw only islands near the camera's chapter (far ones are hidden by fog/clouds anyway)
  world.islands.forEach((it, i) => {
    const d = Math.abs(i - cf);
    it.group.visible = d < 2.2;
    // grass is sub-pixel detail on distant islands: draw it only on the islands you are near
    if (it.grass) for (const g of it.grass) g.visible = d < 1.25;
  });
  world.update(t, dt, camera);
  audio.update(rig.flight(), t);
  ui.update(cf, progress);

  const f = post.finish.uniforms;
  f.uMouse.value.lerp(pointer.uv, 0.15);
  f.uMouseGlow.value += ((pointer.active ? 1 : 0) - f.uMouseGlow.value) * 0.05;
  f.uRainbow.value = 0.055 * (1 - THREE.MathUtils.smoothstep(cf, 0, 0.6));

  post.render(t);
  adapt(dt, t);
}

boot().catch((e) => {
  console.error(e);
  pct.textContent = 'Failed to load. Please refresh.';
});
