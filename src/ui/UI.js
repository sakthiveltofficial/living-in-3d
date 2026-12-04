import gsap from 'gsap';
import { CHAPTERS, PROFILE } from '../config.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const link = (l) => `<a href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`;

/** Fill the About panel and footer from PROFILE (single source of truth in config.js). */
export function renderProfile() {
  const q = (k) => document.querySelector(`[data-profile="${k}"]`);
  q('role').textContent = PROFILE.role;
  q('name').textContent = PROFILE.name;
  q('bio').textContent = PROFILE.bio;
  q('skills').innerHTML = PROFILE.skills.map((s) => `<li>${esc(s)}</li>`).join('');
  q('links').innerHTML = PROFILE.links.map(link).join('');
  document.getElementById('socials').innerHTML = PROFILE.links.slice(0, 3).map(link).join('');
}

/** Chapter titles, progress rail, block veil and about panel. */
export class UI {
  constructor({ onChapter }) {
    this.root = document.getElementById('chapters');
    this.rail = document.getElementById('rail');
    this.hint = document.getElementById('scroll-hint');
    this.current = -1;
    this.items = CHAPTERS.map((c, i) => {
      const el = document.createElement('article');
      el.className = `chapter ${c.align}`;
      el.innerHTML = `
        <p class="chapter__label">${c.label}</p>
        <h2 class="chapter__title">${c.title.map((l) => `<span class="line"><span>${l}</span></span>`).join('')}</h2>
        <p class="chapter__sub">${c.sub}</p>
        ${c.cta ? `<div class="chapter__cta">${c.cta.map((i) => link(PROFILE.links[i])).join('')}</div>` : ''}`;
      gsap.set(el, { autoAlpha: 0 });
      this.root.appendChild(el);
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `${c.label}: ${c.title.join(' ')}`);
      b.innerHTML = `<span>${c.title.join(' ')}</span>`;
      b.addEventListener('click', () => onChapter(i));
      this.rail.appendChild(b);
      return { el, btn: b, lines: el.querySelectorAll('.line > span'), label: el.querySelector('.chapter__label'), sub: el.querySelectorAll('.chapter__sub, .chapter__cta') };
    });
  }

  /** chapterFloat: continuous chapter index from the camera; shows a chapter when the camera rests there. */
  update(chapterFloat, scrollProgress) {
    const nearest = Math.round(chapterFloat) % this.items.length;
    const show = Math.abs(chapterFloat - Math.round(chapterFloat)) < 0.12 && chapterFloat < this.items.length - 0.5 ? nearest : -1;
    if (show !== this.current) {
      if (this.current >= 0) this.hide(this.items[this.current]);
      if (show >= 0) this.show(this.items[show]);
      this.current = show;
    }
    this.items.forEach((it, i) => it.btn.classList.toggle('is-active', i === nearest));
    this.hint.style.opacity = scrollProgress < 0.02 ? 1 : 0;
  }

  show(it) {
    gsap.killTweensOf([it.el, it.lines, it.label, it.sub]);
    gsap.set(it.el, { autoAlpha: 1 });
    gsap.fromTo(it.label, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out' });
    gsap.fromTo(it.lines, { yPercent: 110 }, { yPercent: 0, duration: 1.25, ease: 'expo.out', stagger: 0.09, delay: 0.05 });
    gsap.fromTo(it.sub, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 1.1, ease: 'power3.out', delay: 0.3 });
  }

  hide(it) {
    gsap.killTweensOf([it.el, it.lines, it.label, it.sub]);
    gsap.to(it.lines, { yPercent: -110, duration: 0.6, ease: 'power3.in', stagger: 0.04 });
    gsap.to([it.label, it.sub], { autoAlpha: 0, duration: 0.4 });
    gsap.to(it.el, { autoAlpha: 0, duration: 0.2, delay: 0.55 });
  }
}

/** Pixel-block veil that dissolves in a random stagger with amber edge blocks. */
export class Veil {
  constructor() {
    this.el = document.getElementById('veil');
    const cols = window.innerWidth < 760 ? 10 : 22;
    const size = window.innerWidth / cols;
    const rows = Math.ceil(window.innerHeight / size);
    this.el.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    this.el.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    this.blocks = [];
    for (let i = 0; i < cols * rows; i++) { const b = document.createElement('i'); this.el.appendChild(b); this.blocks.push(b); }
  }

  reveal() {
    const shuffled = gsap.utils.shuffle([...this.blocks]);
    const tl = gsap.timeline({ onComplete: () => { this.el.style.display = 'none'; } });
    tl.to(shuffled, { keyframes: [{ backgroundColor: '#f2a65a', duration: 0.12 }, { opacity: 0, scale: 0.6, duration: 0.5 }], ease: 'power2.out', stagger: { each: 2.2 / shuffled.length } });
    return tl;
  }
}
