// Frame-accurate capture of the scroll journey: the page runs on a virtual clock (performance.now, Date.now,
// requestAnimationFrame, timers) that advances exactly 1/FPS per captured frame, so the video is perfectly smooth
// regardless of how long each frame takes to render or screenshot.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';

const [, , mode = 'probe', out = 'journey.mp4', headlessArg = 'true'] = process.argv;
const W = 1920, H = 1080, FPS = 60;
const URL = process.env.URL || 'http://localhost:5173/';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const VIRTUAL = () => {
  let vt = 1000;
  const t0 = Date.now(), realDateNow = Date.now.bind(Date);
  const realST = window.setTimeout.bind(window);
  performance.now = () => vt;
  Date.now = () => t0 + vt;
  let raf = [], rid = 0, timers = [], tid = 1;
  window.requestAnimationFrame = (cb) => { raf.push([++rid, cb]); return rid; };
  window.cancelAnimationFrame = (id) => { raf = raf.filter((e) => e[0] !== id); };
  window.setTimeout = (fn, ms = 0, ...a) => { const id = tid++; timers.push({ id, at: vt + (+ms || 0), fn: () => (typeof fn === 'function' ? fn(...a) : 0) }); return id; };
  window.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); };
  window.setInterval = (fn, ms = 0, ...a) => { const id = tid++; const ev = () => { fn(...a); timers.push({ id, at: vt + Math.max(1, +ms || 0), fn: ev }); }; timers.push({ id, at: vt + Math.max(1, +ms || 0), fn: ev }); return id; };
  window.clearInterval = window.clearTimeout;
  const step = (dt) => {
    const end = vt + dt;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      if (!timers.length || timers[0].at > end) break;
      const t = timers.shift(); vt = Math.max(vt, t.at);
      try { t.fn(); } catch (e) { console.error(e); }
    }
    vt = end;
    const q = raf; raf = [];
    for (const [, cb] of q) { try { cb(vt); } catch (e) { console.error(e); } }
  };
  window.__vclock = { step, manual: false, now: () => vt };
  // free-run while loading so the page behaves normally until capture starts
  const pump = () => { if (window.__vclock.manual) return; step(16.667); realST(pump, 16); };
  realST(pump, 16);
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: headlessArg === 'true',
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu-rasterization', `--window-size=${W},${H + 140}`, '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'],
});
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log('[page]', m.text()); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.evaluateOnNewDocument(VIRTUAL);
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__app && window.__app.lenis && document.querySelector('#loader.is-ready'), { timeout: 180000, polling: 500 });
const gpu = await page.evaluate(() => {
  const gl = __app.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info');
  return { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?', tier: document.documentElement.dataset.quality };
});
console.log('GPU', gpu);
if (mode === 'probe') {
  const t = Date.now();
  await page.evaluate(() => { __vclock.manual = true; for (let i = 0; i < 30; i++) __vclock.step(16.667); });
  console.log('30 frames in', Date.now() - t, 'ms');
  await page.screenshot({ path: 'probe.jpg', type: 'jpeg', quality: 90 });
  await browser.close();
  process.exit(0);
}

// ---------------------------------------------------------------- timeline
const weights = await page.evaluate(() => { const s = __app.rig.stops; return s; });
const PACE = Number(process.env.PACE || 1.4);          // 1 = relaxed reading pace; higher scrolls faster
const PER_UNIT = 8.5 / PACE;                 // seconds of flight per unit of segment weight
const total = 5.25 * PER_UNIT;              // weights sum: 1 + 1 + 1.15 + 1.1 + 1
const INTRO = 1.6, OUTRO = 4.5;
const DUR = INTRO + total + 3 + OUTRO;      // +3 s allowance for the mist climb to finish and trigger the loop
console.log('stops', weights.map((v) => v.toFixed(3)).join(' '), 'duration ~', DUR.toFixed(1), 's');

await page.evaluate(() => {
  __vclock.manual = true;
  const l = document.getElementById('loader');
  l.style.transition = 'none';
  l.querySelectorAll('*').forEach((e) => { e.style.transition = 'none'; });
  document.querySelector('.scroll-hint').style.transition = 'none';
});
const GATE = 0;     // the video opens straight on the first island (no enter screen or block reveal)

// 'log' mode replays the same timeline without capturing, and saves the camera track for the audio render
const LOG = mode === 'log';
const timeline = [];
const ff = LOG ? null : spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });

let wrapped = false, wrapAt = 0, f = 0;
const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
for (;; f++) {
  const t = f / FPS;
  let p;
  if (!wrapped) {
    // gentle start: velocity ramps up over the first second of scrolling
    const s = Math.max(0, t - GATE - INTRO);
    const ramp = s < 1 ? (s * s) / 2 : s - 0.5;
    p = ease(ramp / total);
  } else p = 0;
  const state = await page.evaluate((p, t, hold, gate) => {
    const L = __app.lenis, l = document.getElementById('loader');
    if (t >= gate && !window.__entered) {
      window.__entered = true; document.querySelector('.loader__enter').click();
      if (gate === 0) { l.style.display = 'none'; document.getElementById('veil').style.display = 'none'; }
    }
    if (window.__entered && l.style.display !== 'none') {
      const a = Math.max(0, 1 - (t - gate) / 0.9);
      l.style.opacity = String(a); l.style.visibility = 'visible';
      if (a <= 0) l.style.display = 'none';
    }
    if (!hold) L.scrollTo(p * L.limit, { immediate: true, force: true });
    __app.rig.mouse.set(Math.sin(t * 0.37) * 0.22, Math.sin(t * 0.23 + 1) * 0.12);
    __vclock.step(1000 / 60);
    return { c: __app.rig.c, arrive: __app.rig.arrive, flight: __app.rig.flight(), et: __app.camera && performance.now() / 1000 };
  }, p, t, wrapped, GATE);
  if (!wrapped && state.arrive > 0.5) { wrapped = true; wrapAt = t; console.log('loop at', t.toFixed(2), 's'); }
  timeline.push({ t, c: state.c, flight: state.flight, et: state.et });
  if (!LOG) {
    const buf = await page.screenshot({ type: 'jpeg', quality: 94, optimizeForSpeed: true });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  if (f % 120 === 0) console.log(`frame ${f} t=${t.toFixed(1)} c=${state.c.toFixed(2)}`);
  if (wrapped && t - wrapAt > OUTRO) break;
  if (t > DUR + 10) { console.log('timeout without loop'); break; }
}
if (ff) { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); }
(await import('node:fs')).writeFileSync(out.replace(/\.mp4$/, '') + '.timeline.json', JSON.stringify({ fps: FPS, gate: GATE, frames: timeline }));
console.log('frames', f + 1, '->', out);
await browser.close();
