// Renders the site's procedural soundtrack (src/core/Audio.js) offline, in sync with a recorded video, from the
// camera timeline that tools/record-video.mjs saves next to the video. The real Ambience class runs on an
// OfflineAudioContext whose clock is stepped frame by frame, so wind gusts and chapter chords land exactly where
// they did in the browser.
//   node tools/render-audio.mjs docs/journey.timeline.json out.wav
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const [, , timelinePath, out = 'journey.wav'] = process.argv;
const URL = process.env.URL || 'http://localhost:5173/';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf8'));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(new globalThis.URL('/robots.txt', URL).href);   // any lightweight page on the dev server's origin

const b64 = await page.evaluate(async ({ fps, gate, frames }) => {
  const { Ambience } = await import('/src/core/Audio.js');
  const SR = 48000, N = 5;
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * (frames.length / fps + 0.25)), SR);
  let now = 0;
  Object.defineProperty(ctx, 'currentTime', { get: () => now });   // Ambience schedules everything at "now"
  ctx.resume = () => Promise.resolve();
  window.AudioContext = function () { return ctx; };

  const a = new Ambience();
  let chapter = -1, on = false;
  for (const f of frames) {
    now = f.t;
    if (!on && f.t >= gate) { a.toggle(); on = true; }   // the site turns sound on when Enter is clicked (desktop)
    const ch = Math.round(f.c) % N;
    if (ch !== chapter) { a.setChapter(ch); chapter = ch; }
    a.update(f.flight, f.et);
  }
  const buf = await ctx.startRendering();

  // 16-bit PCM WAV
  const ch0 = buf.getChannelData(0), ch1 = buf.getChannelData(1), n = ch0.length;
  const dv = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, SR, true); dv.setUint32(28, SR * 4, true);
  dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 4, true);
  for (let i = 0, o = 44; i < n; i++, o += 4) {
    dv.setInt16(o, Math.max(-1, Math.min(1, ch0[i])) * 32767, true);
    dv.setInt16(o + 2, Math.max(-1, Math.min(1, ch1[i])) * 32767, true);
  }
  const bytes = new Uint8Array(dv.buffer); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}, timeline);

fs.writeFileSync(out, Buffer.from(b64, 'base64'));
console.log('wrote', out);
await browser.close();
