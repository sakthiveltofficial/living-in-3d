// Single source of truth for the whole experience.

// Who this journey belongs to. Sprinkled through the chapters, About panel and footer.
export const PROFILE = {
  name: 'Sakthivel Thangaraj',
  short: 'SAKTHIVEL',
  role: 'AI Systems & Infrastructure Architect',
  bio: 'I design the systems that intelligent products stand on: agents, retrieval, model infrastructure and the platforms that run them, from cloud to on-premises.',
  skills: ['AI Systems Architecture', 'Agentic AI', 'RAG & Retrieval', 'LLM Infrastructure', 'Full-Stack Engineering', 'Cloud & On-Prem Platforms'],
  links: [
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/sakthivel-thangaraj/' },
    { label: 'GitHub', href: 'https://github.com/sakthiveltofficial' },
    { label: 'Instagram', href: 'https://www.instagram.com/sakthi.io/' },
    { label: 'Instagram · Personal', href: 'https://www.instagram.com/_itz_s_a_k_t_h_i_/' },
  ],
};

export const CHAPTERS = [
  {
    label: 'Chapter 01 · Sakthivel Thangaraj',
    title: ['Architect of', 'Intelligent Systems'],
    sub: 'I build the ground AI products stand on, above the noise, where the clouds end.',
    align: 'left',
  },
  {
    label: 'Chapter 02 · Foundations',
    title: ['Every System', 'Starts Small'],
    sub: 'Full-stack roots: one well-placed stone decides the shape of everything built on top.',
    align: 'right',
  },
  {
    label: 'Chapter 03 · Retrieval',
    title: ['Knowledge,', 'Held Still'],
    sub: 'Retrieval and memory designed like still water: grounded, clear, reflecting only what is true.',
    align: 'center',
  },
  {
    label: 'Chapter 04 · Agents',
    title: ['Agents That', 'Open Doors'],
    sub: 'Agentic workflows with guardrails: each step frames the next, and every threshold is safe to cross.',
    align: 'right',
  },
  {
    label: 'Chapter 05 · Infrastructure',
    title: ['Built to Run', 'Anywhere'],
    sub: 'From the cloud to on-premises, model infrastructure made to last. Let’s build above the clouds.',
    align: 'center',
    cta: [0, 1],   // indexes into PROFILE.links
  },
];

// Floating islands, one per chapter. Positions in world units (metres).
export const ISLANDS = [
  { pos: [0, 0, 0], radius: 15, depth: 16, kind: 'gate', ground: 'grass' },
  { pos: [-10, 5, -70], radius: 17, depth: 18, kind: 'meadow', ground: 'grass' },
  { pos: [12, 10, -140], radius: 15, depth: 16, kind: 'courtyard', ground: 'marble' },
  { pos: [-6, 15, -210], radius: 14, depth: 15, kind: 'colonnade', ground: 'grass' },
  { pos: [2, 22, -285], radius: 19, depth: 20, kind: 'summit', ground: 'grass' },
];

// Camera "shots" per chapter: where the camera sits and what it looks at (island-relative).
export const SHOTS = [
  { cam: [3.5, 4.2, 24], look: [0, 4.2, 0] },
  { cam: [-9, 3.4, 15], look: [2, 2.2, -2] },
  { cam: [-3, 8.5, 23], look: [0, 2.6, 0] },
  { cam: [2.2, 3.0, 16], look: [-0.4, 2.3, -6] },
  { cam: [0, 4.5, 26], look: [0, 7.5, -4] },
];

export const CONFIG = {
  renderer: { maxPixelRatio: 1.75, maxPixelRatioTouch: 1.25, exposure: 1.0 },
  camera: { fov: 38, near: 0.1, far: 2000, smoothing: 3.2, mouseYaw: 0.06, mousePitch: 0.035 },
  scroll: { lerp: 0.085, wheelMultiplier: 0.55, touchMultiplier: 1.4, snapDelay: 900 },
  fog: { color: '#e9dfcf', density: 0.0026 },
  sun: { color: '#fff1d6', intensity: 4.6, dir: [-0.55, 0.62, 0.35] },
  sunsetSun: { color: '#ffb26b', intensity: 2.6 },
  hdri: '/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr',
  grass: { bladesPerIsland: 22000, height: 0.75, width: 0.06 },
  clouds: { count: 1100, area: [-180, 180, 60, -360], yMin: -14, yMax: -3 },
  bloom: { strength: 0.55, radius: 0.6, threshold: 0.95 },
  adaptive: { minFps: 42, recoverFps: 57, minScale: 0.6 },
};
