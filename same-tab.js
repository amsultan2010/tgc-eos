(() => {
  if (window.__EAGLEOS_SAME_TAB__) return;
  window.__EAGLEOS_SAME_TAB__ = true;

  const originalOpen = window.open;

  function isToddleUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
      const resolved = new URL(rawUrl, window.location.href);
      return (
        resolved.origin === window.location.origin ||
        /(^|\.)toddleapp\.com$/i.test(resolved.hostname)
      );
    } catch (_) {
      return false;
    }
  }

  window.open = function eagleosSameTabOpen(url, target, features) {
    try {
      const enabled = document.documentElement.classList.contains('eagleos-enabled');
      if (enabled && isToddleUrl(url)) {
        const resolved = new URL(url, window.location.href).href;
        window.location.assign(resolved);
        return window;
      }
    } catch (_) {
      // Fall back to native window.open
    }
    return originalOpen.apply(window, arguments);
  };
})();
