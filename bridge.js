// Runs in the page's own JS world. React keeps props on DOM nodes, so this reads the
// course id behind each Toddle class card and exposes it as a data attribute for content.js.
(() => {
  if (window.__tgcBridge) return;
  window.__tgcBridge = true;
  const ID = /^\d{15,20}$/;

  function scan(props, depth, pid) {
    if (!props || typeof props !== 'object' || depth > 2) return null;
    for (const [k, v] of Object.entries(props)) {
      if (k === 'children' || k === 'style') continue;
      if ((k === 'id' || /courseId$/i.test(k)) && ID.test(String(v)) && String(v) !== pid) return String(v);
      if (v && typeof v === 'object' && !v.$$typeof && !(v instanceof Node)) {
        const r = scan(v, depth + 1, pid);
        if (r) return r;
      }
    }
    return null;
  }

  function courseId(node) {
    const pid = (location.pathname.match(/^\/platform\/(\d+)/) || [])[1];
    const key = Object.keys(node).find((k) => k.startsWith('__reactFiber$'));
    let fiber = key && node[key];
    for (let i = 0; fiber && i < 14; i += 1, fiber = fiber.return) {
      const id = scan(fiber.memoizedProps, 0, pid);
      if (id) return id;
    }
    return null;
  }

  let queued = false;
  function tag() {
    queued = false;
    document.querySelectorAll('[class*="ClassCardV2__container"]:not([data-tgc-course-id])').forEach((el) => {
      el.dataset.tgcCourseId = courseId(el) || '';
    });
  }
  new MutationObserver(() => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(tag);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  tag();
})();
