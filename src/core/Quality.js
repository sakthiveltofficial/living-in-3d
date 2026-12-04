/**
 * GPU quality tier (low/medium/high profiles). Desktop discrete GPUs get the full
 * look; integrated / mobile GPUs keep every effect but at lighter budgets. `?q=low|medium|high`
 * forces a tier.
 */
export const PROFILES = {
  high:   { grass: 1.0,  shadowMap: 2048, waterRes: 1024, bloomScale: 0.5,  maxPR: 1.75, msaa: 4, clouds: 1.0 },
  medium: { grass: 0.7,  shadowMap: 2048, waterRes: 512,  bloomScale: 0.5,  maxPR: 1.5,  msaa: 4, clouds: 0.85 },
  low:    { grass: 0.45, shadowMap: 1024, waterRes: 256,  bloomScale: 0.35, maxPR: 1.0,  msaa: 0, clouds: 0.6 },
};

export function detectTier(renderer) {
  const forced = new URLSearchParams(location.search).get('q');
  if (forced && PROFILES[forced]) return forced;
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '').toLowerCase();
  const touch = matchMedia('(pointer: coarse)').matches;
  const mem = navigator.deviceMemory || 8;
  if (/swiftshader|basic render|llvmpipe|software/.test(gpu)) return 'low';
  if (touch) return /apple gpu|adreno \(tm\) 7|mali-g7|xclipse/.test(gpu) && mem >= 6 ? 'medium' : 'low';
  if (/nvidia|geforce|rtx|gtx|radeon rx|radeon pro|apple m[1-9]|arc/.test(gpu)) return 'high';
  if (/intel|uhd|iris|radeon\(tm\) graphics|vega/.test(gpu)) return 'medium';
  return 'high';
}
