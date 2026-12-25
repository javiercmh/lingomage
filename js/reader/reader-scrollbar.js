// The reader's scrollbar: shows the place in the chapter text while it scrolls, with a tick per bookmark.
// Dragging the handle moves through the text and stops on ticks. Explanations below the text count as its end.

// MIN_RANGE: about two lines. With less text than this off screen there is nothing to find with a scrollbar.
const MIN_RANGE = 96, IDLE = 1400, SNAP = 8, KEY_STEP = .02, PAGE_STEP = .1;

export function createReaderScrollbar({ $, bookmarkPlaces, jumpGap = 14, passageAtTop, readableArea, readerPanel, readerPositionLocked }) {
  const bar = $('reader-scrollbar'), handle = $('reader-scroll-handle'), bubble = $('reader-scroll-bubble');
  let hideTimer = null, grab = null, frame = 0;
  // Scroll offset at which the last line of the text reaches the bottom of the view.
  function scrollRange() {
    const panel = readerPanel(), box = panel.getBoundingClientRect();
    const end = panel.scrollTop + $('reader-story').getBoundingClientRect().bottom - box.bottom;
    return Math.max(0, Math.min(end, panel.scrollHeight - panel.clientHeight));
  }
  const clamp = value => Math.max(0, Math.min(1, value));
  function placeFraction(place, range = scrollRange()) {
    const panel = readerPanel();
    return clamp((panel.scrollTop + $('reader-story').getBoundingClientRect().top + place.y - readableArea().top - jumpGap) / range);
  }
  function updateScrollbar() {
    if (!$('reader-dialog').open) return;
    const panel = readerPanel(), range = scrollRange();
    bar.hidden = !(range >= MIN_RANGE);
    if (bar.hidden) return;
    const value = clamp(panel.scrollTop / range), percent = Math.round(value * 100);
    bar.style.top = `${Math.round(readableArea().top + 12)}px`;
    bar.style.setProperty('--place', String(value));
    handle.setAttribute('aria-valuenow', String(percent)); handle.setAttribute('aria-valuetext', `${percent}%`);
    if (grab) { $('reader-scroll-percent').textContent = `${percent}%`; $('reader-scroll-passage').textContent = passageAtTop(); }
  }
  function renderTicks() {
    if (!$('reader-dialog').open) return;
    const ticks = $('reader-scroll-ticks'), range = scrollRange(); ticks.textContent = '';
    if (range) for (const place of bookmarkPlaces()) {
      const tick = document.createElement('i'); tick.style.setProperty('--place', String(placeFraction(place, range))); ticks.append(tick);
    }
    updateScrollbar();
  }
  function show() {
    bar.classList.add('is-visible'); clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (!grab) bar.classList.remove('is-visible'); }, IDLE);
  }
  function moveTo(value) { readerPanel().scrollTop = clamp(value) * scrollRange(); updateScrollbar(); }
  function drag(clientY) {
    const box = bar.getBoundingClientRect(), length = box.height - grab.height; if (length <= 0) return;
    let value = clamp((clientY - grab.offset - box.top) / length);
    const near = bookmarkPlaces().map(place => placeFraction(place)).sort((a, b) => Math.abs(a - value) - Math.abs(b - value))[0];
    if (near !== undefined && Math.abs(near - value) * length <= SNAP) value = near;
    moveTo(value);
  }
  function release() {
    if (!grab) return;
    grab = null; cancelAnimationFrame(frame); frame = 0; bubble.hidden = true; show();
  }
  handle.addEventListener('pointerdown', event => {
    if (event.button) return;
    event.preventDefault(); handle.setPointerCapture?.(event.pointerId);
    const box = handle.getBoundingClientRect();
    grab = { pointerId: event.pointerId, offset: event.clientY - box.top, height: box.height, y: event.clientY };
    bubble.hidden = false; show(); updateScrollbar();
  });
  handle.addEventListener('pointermove', event => {
    if (!grab || event.pointerId !== grab.pointerId) return;
    grab.y = event.clientY;
    frame ||= requestAnimationFrame(() => { frame = 0; if (grab) drag(grab.y); });
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) handle.addEventListener(type, release);
  handle.addEventListener('keydown', event => {
    const range = scrollRange(), value = range ? readerPanel().scrollTop / range : 0;
    const next = { ArrowDown: value + KEY_STEP, ArrowUp: value - KEY_STEP, PageDown: value + PAGE_STEP, PageUp: value - PAGE_STEP, Home: 0, End: 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault(); moveTo(next);
  });
  readerPanel().addEventListener('scroll', event => {
    if (event.target !== readerPanel()) return;
    updateScrollbar();
    if (!readerPositionLocked()) show(); // a reflow's own scrolling is not reading
  });
  $('reader-dialog').addEventListener('close', () => { release(); clearTimeout(hideTimer); bar.classList.remove('is-visible'); });
  return { renderTicks, updateScrollbar };
}
