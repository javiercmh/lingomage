// The selection's pending animation while an AI note or explanation is written: the selected words glow and
// their dotted underline draws itself in. Shared by Define and Explain.
import { canonicalRange } from './reader-player.js';

const root = () => document.getElementById('reader-story');

  // While the note is written, the selected words glow and their dotted underline draws itself in; the layer
  // sits over the story text, has no text of its own, and disappears with the next story render.
  export function markDefinePending(passage, variant = '') {
    clearDefinePending();
    const host = root();
    let range = null;
    try { range = canonicalRange(host, passage.start, passage.end); } catch { /* the animation is decorative */ }
    if (!range) return;
    const origin = host.getBoundingClientRect(), layer = document.createElement('div'), seen = new Set();
    layer.className = variant ? `define-pending-layer ${variant}` : 'define-pending-layer'; layer.setAttribute('aria-hidden', 'true');
    for (const rect of range.getClientRects()) {
      const key = [rect.left, rect.top, rect.width, rect.height].map(Math.round).join();
      if (!rect.width || seen.has(key)) continue;
      seen.add(key);
      const mark = document.createElement('span'); mark.className = 'define-pending';
      Object.assign(mark.style, { left: `${rect.left - origin.left}px`, top: `${rect.top - origin.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      layer.append(mark);
    }
    host.append(layer);
  }
  export function clearDefinePending() { document.querySelectorAll('.define-pending-layer').forEach(layer => layer.remove()); }
  // The underline finishes drawing before the saved note replaces it.
  export function completeDefinePending() {
    const layer = document.querySelector('.define-pending-layer');
    if (!layer || matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
    layer.classList.add('complete');
    return new Promise(resolve => setTimeout(resolve, 200));
  }
