(() => {
  const DEFAULTS = { enabled: true, theme: 'auto', accent: '#0b57d0', cards: 'color', density: 'comfortable', font: 'google' };
  const root = document.documentElement;
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let s = { ...DEFAULTS };

  function apply() {
    root.toggleAttribute('data-tgc', s.enabled);
    const theme = s.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : s.theme;
    root.dataset.tgcTheme = theme;
    root.dataset.tgcCards = s.cards;
    root.dataset.tgcDensity = s.density;
    root.dataset.tgcFont = s.font;
    root.style.setProperty('--tgc-accent', s.accent);
  }

  const fontUrl = chrome.runtime.getURL('fonts/GoogleSans.ttf');
  root.style.setProperty('--tgc-font-url', `url("${fontUrl}")`);
  const face = document.createElement('style');
  face.textContent = `@font-face{font-family:'Google Sans';src:url("${fontUrl}") format('truetype');font-weight:400 700;font-display:swap}`;
  root.appendChild(face);

  apply();
  chrome.storage.sync.get('tgc', (r) => {
    s = { ...DEFAULTS, ...(r.tgc || {}) };
    apply();
  });
  chrome.storage.onChanged.addListener((c, area) => {
    if (area === 'sync' && c.tgc) {
      s = { ...DEFAULTS, ...c.tgc.newValue };
      apply();
    }
  });
  dark.addEventListener('change', apply);

  // Per-course colors for Classroom-style card headers.
  const PALETTE = ['#1e6e4e', '#00687c', '#1967d2', '#8430ce', '#c5221f', '#e37400', '#3c4043', '#a52714', '#0b8043', '#4e342e'];
  function hash(str) {
    let h = 0;
    for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h;
  }
  function colorCards() {
    document.querySelectorAll('[class*="ClassCardV2__container"]:not([data-tgc-c])').forEach((card) => {
      const name = card.querySelector('[class*="ClassCardV2__labelV2"]')?.textContent.trim() || card.textContent.trim();
      card.dataset.tgcC = '1';
      card.style.setProperty('--tgc-card', PALETTE[hash(name) % PALETTE.length]);
    });
  }
  new MutationObserver(colorCards).observe(root, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', colorCards);
})();
