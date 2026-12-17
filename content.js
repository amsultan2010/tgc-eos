// TGC by EagleOS: renders a Google Classroom shell (top bar, drawer, home, tabs)
// and drives Toddle underneath it. Toddle stays fully functional; we only proxy clicks.
(() => {
  if (window.__tgcLoaded) return;
  window.__tgcLoaded = true;

  const DEFAULTS = { enabled: true, theme: 'auto', accent: '#0b57d0', cards: 'color', density: 'comfortable' };
  const ext = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome : null;
  const asset = (p) => (ext ? ext.runtime.getURL(p) : `${window.__TGC_BASE__ || ''}${p}`);
  const root = document.documentElement;
  const darkMq = matchMedia('(prefers-color-scheme: dark)');

  let settings = { ...DEFAULTS };
  let data = { classes: [], deadlines: [], links: [], user: null, ids: {}, landing: 'circulars' };
  let R = { page: 'none' };
  let ui = { drawer: localStorage.getItem('tgc-drawer') || (innerWidth < 1100 ? 'mini' : 'full'), enrolledOpen: true, dueOpen: false, menuOpen: false };

  /* ---------- tiny helpers ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const node = (html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  };
  const waitFor = (fn, ms = 8000) =>
    new Promise((res) => {
      const t0 = Date.now();
      (function tick() {
        const v = fn();
        if (v || Date.now() - t0 > ms) return res(v);
        setTimeout(tick, 120);
      })();
    });

  /* Material Symbols (outlined) paths, Apache 2.0 */
  const I = {
    menu: 'M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z',
    home: 'M12 5.69l5 4.5V18h-2v-6H9v6H7v-7.81l5-4.5M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3z',
    calendar: 'M20 3h-1V1h-2v2H7V1H5v2H4c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 18H4V10h16v11zm0-13H4V5h16v3z',
    school: 'M12 3L1 9l4 2.18v6L12 21l7-3.82v-6l2-1.09V17h2V9L12 3zm6.82 6L12 12.72 5.18 9 12 5.28 18.82 9zM17 15.99l-5 2.73-5-2.73v-3.72L12 15l5-2.73v3.72z',
    todo: 'M20 3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H4V5h16v14zM19.41 10.42l-1.42-1.42-3.17 3.17-1.41-1.42L12 12.17 14.82 15zM5 7h5v2H5zm0 4h5v2H5zm0 4h5v2H5z',
    campaign: 'M18 11v2h4v-2h-4zm-2 6.61c.96.71 2.21 1.65 3.2 2.39.4-.53.8-1.07 1.2-1.6-.99-.74-2.24-1.68-3.2-2.4-.4.54-.8 1.08-1.2 1.61zM20.4 5.6c-.4-.53-.8-1.07-1.2-1.6-.99.74-2.24 1.68-3.2 2.4.4.53.8 1.07 1.2 1.6.96-.72 2.21-1.65 3.2-2.4zM4 9c-1.1 0-2 .9-2 2v2c0 1.1.9 2 2 2h1v4h2v-4h1l5 3V6L8 9H4zm5.03 1.71L11 9.53v4.94l-1.97-1.18-.48-.29H4v-2h4.55l.48-.29zM15.5 12c0-1.33-.58-2.53-1.5-3.35v6.69c.92-.81 1.5-2.01 1.5-3.34z',
    settings: 'M19.43 12.98c.04-.32.07-.64.07-.98 0-.34-.03-.66-.07-.98l2.11-1.65c.19-.15.24-.42.12-.64l-2-3.46c-.09-.16-.26-.25-.44-.25-.06 0-.12.01-.17.03l-2.49 1c-.52-.4-1.08-.73-1.69-.98l-.38-2.65C14.46 2.18 14.25 2 14 2h-4c-.25 0-.46.18-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1c-.06-.02-.12-.03-.18-.03-.17 0-.34.09-.43.25l-2 3.46c-.13.22-.07.49.12.64l2.11 1.65c-.04.32-.07.65-.07.98 0 .33.03.66.07.98l-2.11 1.65c-.19.15-.24.42-.12.64l2 3.46c.09.16.26.25.44.25.06 0 .12-.01.17-.03l2.49-1c.52.4 1.08.73 1.69.98l.38 2.65c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.65c.61-.25 1.17-.59 1.69-.98l2.49 1c.06.02.12.03.18.03.17 0 .34-.09.43-.25l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.65zm-1.98-1.71c.04.31.05.52.05.73 0 .21-.02.43-.05.73l-.14 1.13.89.7 1.08.84-.7 1.21-1.27-.51-1.04-.42-.9.68c-.43.32-.84.56-1.25.73l-1.06.43-.16 1.13-.2 1.35h-1.4l-.19-1.35-.16-1.13-1.06-.43c-.43-.18-.83-.41-1.23-.71l-.91-.7-1.06.43-1.27.51-.7-1.21 1.08-.84.89-.7-.14-1.13c-.03-.31-.05-.54-.05-.74s.02-.43.05-.73l.14-1.13-.89-.7-1.08-.84.7-1.21 1.27.51 1.04.42.9-.68c.43-.32.84-.56 1.25-.73l1.06-.43.16-1.13.2-1.35h1.39l.19 1.35.16 1.13 1.06.43c.43.18.83.41 1.23.71l.91.7 1.06-.43 1.27-.51.7 1.21-1.07.85-.89.7.14 1.13zM12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm0 6c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z',
    chevron: 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
    expand: 'M12 8l-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z',
    bell: 'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2zm-2 1H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6z',
    more: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
    assignment: 'M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7-.25c.41 0 .75.34.75.75s-.34.75-.75.75-.75-.34-.75-.75.34-.75.75-.75zM19 19H5V5h14v14zM7 15h7v2H7zm0-4h10v2H7zm0-4h10v2H7z',
    work: 'M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7-.25c.41 0 .75.34.75.75s-.34.75-.75.75-.75-.34-.75-.75.34-.75.75-.75zM12 6c1.65 0 3 1.35 3 3s-1.35 3-3 3-3-1.35-3-3 1.35-3 3-3zm6 12H6v-1.4c0-2 4-3.1 6-3.1s6 1.1 6 3.1V18z',
    folder: 'M9.17 6l2 2H20v10H4V6h5.17M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z',
    doc: 'M8 16h8v2H8zm0-4h8v2H8zm6-10H6c-1.1 0-2 .9-2 2v16c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm4 18H6V4h7v5h5v11z',
    link: 'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
    book: 'M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM9 4h2v5l-1-.75L9 9V4zm9 16H6V4h1v9l3-2.25L13 13V4h5v16z',
    logout: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
    person: 'M12 6c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2m0 10c2.7 0 5.8 1.29 6 2H6c.23-.72 3.31-2 6-2m0-12C9.79 4 8 5.79 8 8s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm0 10c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
    language: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95c-.32-1.25-.78-2.45-1.38-3.56 1.84.63 3.37 1.91 4.33 3.56zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56-1.84-.63-3.37-1.9-4.33-3.56zm2.95-8H5.08c.96-1.66 2.49-2.93 4.33-3.56C8.81 5.55 8.35 6.75 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95c-.96 1.65-2.49 2.93-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z',
    palette: 'M12 22C6.49 22 2 17.51 2 12S6.49 2 12 2s10 4.04 10 9c0 3.31-2.69 6-6 6h-1.77c-.28 0-.5.22-.5.5 0 .12.05.23.13.33.41.47.64 1.06.64 1.67A2.5 2.5 0 0 1 12 22zm0-18c-4.41 0-8 3.59-8 8s3.59 8 8 8c.28 0 .5-.22.5-.5a.54.54 0 0 0-.14-.35c-.41-.46-.63-1.05-.63-1.65a2.5 2.5 0 0 1 2.5-2.5H16c2.21 0 4-1.79 4-4 0-3.86-3.59-7-8-7z',
    fullscreen: 'M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z',
    collapse: 'M7.41 18.59L8.83 20 12 16.83 15.17 20l1.41-1.41L12 14l-4.59 4.59zm9.18-13.18L15.17 4 12 7.17 8.83 4 7.41 5.41 12 10l4.59-4.59z'
  };
  const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;

  /* ---------- class themes (banner + color) ---------- */
  const THEMES = [
    ['math', '#1967d2', /math|calcul|algebra|geometr|statist/i],
    ['science', '#0b8043', /bio|chem|physic|scien|environment|\bess\b|sehs|sport/i],
    ['economics', '#00687c', /econ|business|account|financ|manage/i],
    ['languages', '#8430ce', /english|french|spanish|arabic|german|chinese|mandarin|\blang|literat|ab initio|writing/i],
    ['history', '#a52714', /histor|geograph|global|politic|social|\btok\b|knowledge|philosoph|psycholog|islam|quran|relig|ethic/i],
    ['arts', '#e37400', /\bart|music|theat|drama|film|design|visual|dance|photo/i],
    ['computing', '#3c4043', /comput|\bit\b|tech|robot|program|coding|digital/i]
  ];
  function theme(name) {
    const t = THEMES.find(([, , re]) => re.test(name)) || ['general', '#1e6e4e'];
    return { img: asset(`banners/${t[0]}.jpg`), color: t[1] };
  }
  const initial = (s) => (s.match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase();

  /* ---------- settings ---------- */
  function applySettings() {
    root.toggleAttribute('data-tgc', settings.enabled);
    root.dataset.tgcTheme = settings.theme === 'auto' ? (darkMq.matches ? 'dark' : 'light') : settings.theme;
    root.dataset.tgcCards = settings.cards;
    root.dataset.tgcDensity = settings.density;
    root.toggleAttribute('data-tgc-accent-default', settings.accent.toLowerCase() === DEFAULTS.accent);
    root.style.setProperty('--tgc-accent', settings.accent);
    homeKey = '';
    sync();
  }

  const face = document.createElement('style');
  // Classroom only ever renders Google Sans at 400 and 500 (plus 700 for bold rich text).
  // Toddle asks for 500/600 in many places, so 451-650 resolves to a pinned Medium instance.
  const faces = [
    ['GoogleSans', '100 450', 'normal'], ['GoogleSans-Medium', '451 650', 'normal'], ['GoogleSans', '651 1000', 'normal'],
    ['GoogleSans-Italic', '100 450', 'italic'], ['GoogleSans-Italic-Medium', '451 650', 'italic'], ['GoogleSans-Italic', '651 1000', 'italic']
  ];
  face.textContent = faces
    .map(([f, w, st]) => `@font-face{font-family:'Google Sans';src:url("${asset(`fonts/${f}.woff2`)}") format('woff2');font-weight:${w};font-style:${st};font-display:swap}`)
    .join('');
  root.appendChild(face);

  /* ---------- persistence ---------- */
  const saveData = () => {
    if (ext) ext.storage.local.set({ tgcData: data });
    else localStorage.setItem('tgc-data', JSON.stringify(data));
  };
  function load() {
    if (!ext) {
      data = { ...data, ...JSON.parse(localStorage.getItem('tgc-data') || '{}') };
      settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('tgc-settings') || '{}') };
      return applySettings();
    }
    ext.storage.sync.get('tgc', (r) => {
      settings = { ...DEFAULTS, ...(r.tgc || {}) };
      ext.storage.local.get('tgcData', (d) => {
        data = { ...data, ...(d.tgcData || {}) };
        applySettings();
      });
    });
    ext.storage.onChanged.addListener((c, area) => {
      if (area === 'sync' && c.tgc) {
        settings = { ...DEFAULTS, ...c.tgc.newValue };
        applySettings();
      }
    });
  }
  darkMq.addEventListener('change', applySettings);

  /* ---------- routing ---------- */
  function readRoute() {
    const m = location.pathname.match(/^\/platform\/([^/]+)(\/.*)?$/);
    if (!m) return { page: 'none' };
    const base = `/platform/${m[1]}`;
    const rest = m[2] || '/';
    let cm;
    if (/^\/courses\/?$/.test(rest)) return { base, page: 'home' };
    if (/^\/courses\/my-calendar/.test(rest)) return { base, page: 'calendar' };
    if ((cm = rest.match(/^\/courses\/(\d+)(?:\/([^/?]+))?/))) return { base, page: 'course', courseId: cm[1], tab: cm[2] || '' };
    if (/^\/todos/.test(rest)) return { base, page: 'todos' };
    if (/^\/circulars/.test(rest)) return { base, page: 'announcements' };
    if (/^\/notification-preferences/.test(rest)) return { base, page: 'settings' };
    if (/^\/student-profile/.test(rest)) return { base, page: 'profile' };
    return { base, page: 'other' };
  }

  function go(path) {
    if (location.pathname === path) return;
    const title = document.title;
    const from = R.page;
    history.pushState(history.state, '', path);
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    // If Toddle's router ignored the synthetic popstate, fall back to a normal page load.
    setTimeout(() => {
      if (location.pathname === path && document.title === title && readRoute().page !== from) location.assign(path);
    }, 1800);
  }

  // Run an action that needs an element only Toddle's home renders (cards, menus, quick links).
  async function viaHome(find, then) {
    let el = find();
    if (!el) {
      go(`${R.base}/courses`);
      el = await waitFor(find);
    }
    if (el) {
      el.click();
      if (then) then();
    }
  }

  /* ---------- scraping Toddle ---------- */
  function parseDue(s) {
    let t = s.replace(/^.*?due\s*(on)?\s*/i, '').replace(/(\d+)(st|nd|rd|th)\b/gi, '$1').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    const d = new Date();
    const time = t.match(/(\d{1,2}):(\d{2})\s*([ap]m)/i);
    if (/^today/i.test(t) || /^tomorrow/i.test(t)) {
      if (/^tomorrow/i.test(t)) d.setDate(d.getDate() + 1);
      if (time) d.setHours((+time[1] % 12) + (/p/i.test(time[3]) ? 12 : 0), +time[2], 0, 0);
      else d.setHours(23, 59, 0, 0);
      return d.getTime();
    }
    t = t.replace(/(\d{1,2}:\d{2})\s*([ap]m)/i, (_, a, b) => `${a} ${b.toUpperCase()}`);
    let ms = Date.parse(t);
    if (Number.isNaN(ms)) ms = Date.parse(`${t} ${d.getFullYear()}`);
    return Number.isNaN(ms) ? null : ms;
  }

  function scrapeHome() {
    const cards = $$('[class*="ClassCardV2__container"]');
    if (cards.length) {
      data.classes = cards.map((c) => {
        const name = txt($('[class*="ClassCardV2__label"]', c));
        const sub = txt($('[class*="ClassCardV2__subText"]', c));
        const id = c.dataset.tgcCourseId || data.ids[sub] || data.ids[name] || '';
        if (id) data.ids[sub || name] = id;
        const ini = txt($('[class*="AvatarClass"] span, [class*="ProfileImageAvatar"] span', c)).slice(0, 2);
        return { name, sub, id, ini };
      });
    }
    const items = $$('[class*="ConsolidatedDeadlinesWidget__item"]');
    if (items.length) {
      data.deadlines = items.map((el, i) => {
        const title = txt($('[class*="ConsolidatedDeadlinesWidget__heading"]', el));
        const meta = txt($('[class*="FeedItem__subHeader"]', el));
        const [cls, ...rest] = meta.split('•').map((p) => p.trim());
        const dueText = rest.join(' ') || meta;
        return { i, title, cls: rest.length ? cls : '', dueText, due: parseDue(dueText) };
      });
    }
    const links = $$('[class*="ButtonCard__container"]').map((el) => txt($('[class*="ButtonCard__label___"]', el))).filter(Boolean);
    if (links.length) data.links = links;
    const name = txt($('[class*="UserMenuButton__username"]'));
    if (name) data.user = { name };
  }

  function learnCourse() {
    const sub = $('[class*="SideBar__courseSwitcherTabContainer"]')?.getAttribute('aria-label') || '';
    if (sub && R.courseId && data.ids[sub] !== R.courseId) {
      data.ids[sub] = R.courseId;
      const c = data.classes.find((x) => x.sub === sub);
      if (c) c.id = R.courseId;
      saveData();
    }
    return sub;
  }

  function courseName() {
    const sub = learnCourse();
    const c = data.classes.find((x) => x.id === R.courseId) || data.classes.find((x) => x.sub === sub);
    return c?.name || txt($('[class*="TopHeader__textSecondary"]')) || sub || 'Class';
  }

  /* ---------- shell ---------- */
  const shell = node(`
    <div id="tgc-shell">
      <header id="tgc-top">
        <button class="tgc-ib" data-act="menu" aria-label="Main menu">${ic('menu')}</button>
        <a class="tgc-brand" href="#" data-act="home"><img alt="" src="${asset('icons/icon48.png')}"><span>Classroom</span></a>
        <div class="tgc-crumb"></div>
        <div class="tgc-top-right">
          <button class="tgc-ib" data-act="bell" aria-label="Notifications" title="Notifications">${ic('bell')}</button>
          <button class="tgc-avatar" data-act="avatar" aria-label="Account"></button>
        </div>
      </header>
      <nav id="tgc-drawer" aria-label="Main navigation"></nav>
      <div id="tgc-tabs"></div>
      <main id="tgc-home"></main>
      <div id="tgc-menu" role="menu"></div>
      <div id="tgc-cmenu" role="menu" hidden></div>
    </div>`);
  const sub = node('<div id="tgc-sub"></div>');

  function mountShell() {
    if (!document.body) return;
    if (!shell.isConnected) document.body.appendChild(shell);
    const r = document.getElementById('root');
    if (r && r.firstChild !== sub) r.insertBefore(sub, r.firstChild);
  }

  function drawerItem(act, icon, label, active, extra = '') {
    return `<a href="#" class="tgc-di${active ? ' is-active' : ''}" data-act="${act}" title="${esc(label)}">
      <span class="tgc-di-icon">${icon}</span><span class="tgc-di-label">${esc(label)}${extra}</span></a>`;
  }

  let drawerKey = '';
  function renderDrawer() {
    const key = JSON.stringify([R.page, R.courseId, data.classes, data.links, ui.enrolledOpen]);
    if (key === drawerKey) return;
    drawerKey = key;
    const classes = data.classes
      .map((c, i) => {
        const t = theme(c.name);
        const av = `<span class="tgc-di-av" style="--c:${t.color}">${esc(c.ini || initial(c.name))}</span>`;
        const subl = c.sub ? `<small>${esc(c.sub)}</small>` : '';
        return drawerItem(`class:${i}`, av, c.name, R.page === 'course' && c.id === R.courseId, subl);
      })
      .join('');
    const links = data.links
      .filter((l) => !/^calendar$/i.test(l))
      .map((l) => {
        const icon = /announce/i.test(l) ? 'campaign' : /polic|resource/i.test(l) ? 'doc' : /creativity|project|cas/i.test(l) ? 'book' : 'link';
        const act = /announce/i.test(l) ? 'announcements' : `link:${data.links.indexOf(l)}`;
        return drawerItem(act, ic(icon), l, act === 'announcements' && R.page === 'announcements');
      })
      .join('');
    $('#tgc-drawer', shell).innerHTML = `
      <div class="tgc-dsec">
        ${drawerItem('home', ic('home'), 'Home', R.page === 'home')}
        ${drawerItem('calendar', ic('calendar'), 'Calendar', R.page === 'calendar')}
      </div>
      <div class="tgc-dsec">
        <button class="tgc-dhead${ui.enrolledOpen ? ' is-open' : ''}" data-act="enrolled">
          <span class="tgc-di-icon">${ic('school')}</span><span class="tgc-di-label">Enrolled</span><span class="tgc-dchev">${ic('expand')}</span>
        </button>
        <div class="tgc-dgroup"${ui.enrolledOpen ? '' : ' hidden'}>
          ${drawerItem('todo', ic('todo'), 'To-do', R.page === 'todos')}
          ${classes}
        </div>
      </div>
      ${links ? `<div class="tgc-dsec">${links}</div>` : ''}
      <div class="tgc-dsec">${drawerItem('settings', ic('settings'), 'Settings', R.page === 'settings')}</div>`;
  }

  let crumbKey = '';
  function renderTop() {
    const label = { calendar: 'Calendar', todos: 'To-do', announcements: 'Announcements', settings: 'Settings', profile: 'Profile' }[R.page] || (R.page === 'course' ? courseName() : '');
    const key = `${label}|${data.user?.name}`;
    if (key === crumbKey) return;
    crumbKey = key;
    $('.tgc-crumb', shell).innerHTML = label ? `${ic('chevron')}<span>${esc(label)}</span>` : '';
    const n = data.user?.name || '';
    const av = $('.tgc-avatar', shell);
    av.textContent = n ? n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() : '';
    av.title = n;
  }

  /* ---------- tabs (course pages and To-do) ---------- */
  const COURSE_TABS = { ANNOUNCEMENT: 'Stream', CLASS_ROOM: 'Classwork', COURSE_PLAN: 'Course plan', DP_SUBJECT_JOURNAL: 'Portfolio', RECORD_OF_EXPERIMENTAL_PROGRAMMES: 'Experiments' };
  const TODO_TABS = { TODO: 'Assigned', OVERDUE: 'Missing', COMPLETED: 'Done', ALL: 'All', PENDING: 'Pending', NOT_SUBMITTED: 'Not submitted', SCHEDULED: 'Scheduled' };
  const humanize = (k) => k.charAt(0) + k.slice(1).toLowerCase().replace(/_/g, ' ');

  function tiers(scope) {
    return $$(`[data-test-id^="${scope}"][data-test-id*="sideNavigation-tier1-"]`).map((el) => ({
      el,
      key: el.dataset.testId.split('-tier1-')[1],
      label: txt($('.truncate', el)) || txt(el),
      count: txt($('[class*="countPill"]', el)),
      active: el.classList.contains('border-active') || el.getAttribute('aria-current') === 'page'
    }));
  }

  let tabItems = [];
  let tabsKey = '';
  function renderTabs() {
    let items = [];
    if (R.page === 'course') {
      const order = Object.keys(COURSE_TABS);
      items = $$('[data-test-id^="course-sidebar-menu-item-"]')
        .map((el) => {
          const key = el.dataset.testId.replace('course-sidebar-menu-item-', '');
          return { el, key, label: COURSE_TABS[key] || humanize(key), active: /activeTab/.test(el.className) };
        })
        .sort((a, b) => (order.indexOf(a.key) + 99) % 99 - (order.indexOf(b.key) + 99) % 99);
    } else if (R.page === 'todos') {
      const order = Object.keys(TODO_TABS);
      items = tiers('todos')
        .filter((t) => ['TODO', 'OVERDUE', 'COMPLETED'].includes(t.key))
        .map((t) => ({ ...t, label: TODO_TABS[t.key] || t.label }))
        .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    }
    tabItems = items;
    root.toggleAttribute('data-tgc-tabs', items.length > 0);
    const key = JSON.stringify(items.map((t) => [t.key, t.label, t.active]));
    if (key === tabsKey) return;
    tabsKey = key;
    $('#tgc-tabs', shell).innerHTML = items.length
      ? `<div class="tgc-tablist" role="tablist">${items
          .map((t, i) => `<button role="tab" class="tgc-tab${t.active ? ' is-active' : ''}" aria-selected="${t.active}" data-act="tab:${i}">${esc(t.label)}</button>`)
          .join('')}</div>
         <div class="tgc-tabs-right">${R.page === 'course' ? `<button class="tgc-ib" data-act="calendar" title="Calendar" aria-label="Calendar">${ic('calendar')}</button>` : ''}</div>`
      : '';
  }

  /* ---------- area above Toddle content (stream banner, classwork filters) ---------- */
  let subKey = '';
  let subTiers = [];
  function renderSub() {
    let html = '';
    let key = R.page;
    if (R.page === 'course' && R.tab === 'circulars') {
      const name = courseName();
      const c = data.classes.find((x) => x.id === R.courseId);
      const t = theme(name);
      const now = Date.now();
      const up = c ? data.deadlines.filter(forClass(c)).filter((d) => d.due && d.due >= now).sort((a, b) => a.due - b.due).slice(0, 3) : [];
      key += name + JSON.stringify(up);
      html = `<div class="tgc-banner" style="--c:${t.color};--img:url('${t.img}')"><div class="tgc-banner-text"><h1>${esc(name)}</h1>${c?.sub ? `<p>${esc(c.sub)}</p>` : ''}</div></div>
        <div class="tgc-stream-row"><aside class="tgc-upcoming">
          <h2>Upcoming</h2>
          ${up.length ? up.map((d) => `<a href="#" class="tgc-up-item" data-act="due:${d.i}"><small>${esc(dueLabel(d.due))}</small><span>${esc(d.title)}</span></a>`).join('') : '<p>Woohoo, no work due soon!</p>'}
          <a href="#" class="tgc-link" data-act="todo">View all</a>
        </aside></div>`;
    } else if (R.page === 'course' && R.tab === 'classroom') {
      subTiers = tiers('assignments');
      key += JSON.stringify(subTiers.map((t) => [t.key, t.count, t.active]));
      if (subTiers.length) {
        const cur = subTiers.find((t) => t.active) || subTiers[0];
        const lab = (t) => `${esc(t.label)}${t.count ? ` (${esc(t.count)})` : ''}`;
        key += ui.cwOpen;
        html = `<div class="tgc-cw-bar">
          <div class="tgc-field${ui.cwOpen ? ' is-open' : ''}"><span class="tgc-field-label">Status filter</span>
            <button class="tgc-field-btn" data-act="cwopen" aria-haspopup="listbox" aria-expanded="${!!ui.cwOpen}">${lab(cur)}</button>
            <div class="tgc-field-menu" role="listbox"${ui.cwOpen ? '' : ' hidden'}>${subTiers
              .map((t, i) => `<button role="option" aria-selected="${t.active}" data-act="cwpick:${i}">${lab(t)}</button>`)
              .join('')}</div>
          </div>
          <button class="tgc-btn-outline" data-act="todo">${ic('work')}<span>View your work</span></button>
        </div>`;
      }
    }
    sub.hidden = !html;
    root.toggleAttribute('data-tgc-sub', !!html);
    if (key === subKey) return;
    subKey = key;
    sub.innerHTML = html;
  }

  /* ---------- Classroom home ---------- */
  function dueLabel(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    const day = new Date(d).setHours(0, 0, 0, 0);
    const today = new Date().setHours(0, 0, 0, 0);
    const diff = Math.round((day - today) / 864e5);
    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (diff === 0) return `Due today, ${time}`;
    if (diff === 1) return `Due tomorrow, ${time}`;
    if (diff > 1 && diff < 7) return `Due ${d.toLocaleDateString([], { weekday: 'long' })}, ${time}`;
    return `Due ${d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}`;
  }
  const stripNum = (s) => s.replace(/^\d+\s*-\s*/, '').toLowerCase();
  const forClass = (c) => (d) => d.cls && (stripNum(d.cls).startsWith(stripNum(c.name).slice(0, 18)) || (c.sub && stripNum(d.cls).startsWith(stripNum(c.sub).slice(0, 18))));

  let homeKey = '';
  function renderHome() {
    const key = JSON.stringify([data.classes, data.deadlines, ui.dueOpen, settings.cards]);
    if (key === homeKey) return;
    homeKey = key;
    const now = Date.now();
    const upcoming = data.deadlines.filter((d) => d.due && d.due >= now).sort((a, b) => a.due - b.due);
    const missing = data.deadlines.filter((d) => d.due && d.due < now);
    const dueList = upcoming.slice(0, 8);
    const due = `
      <section class="tgc-due${ui.dueOpen ? ' is-open' : ''}">
        <button class="tgc-due-head" data-act="due" aria-expanded="${ui.dueOpen}">
          <span>Due soon</span>${upcoming.length ? `<span class="tgc-due-count">${upcoming.length}</span>` : ''}
          <span class="tgc-due-icon">${ic(ui.dueOpen ? 'collapse' : 'fullscreen')}</span>
        </button>
        ${
          ui.dueOpen
            ? `<div class="tgc-due-body">
            ${dueList.length ? dueList.map((d) => dueRow(d)).join('') : '<p class="tgc-empty">Woohoo, no work due soon!</p>'}
            ${missing.length ? `<p class="tgc-due-missing">${missing.length} missing</p>` : ''}
            <a href="#" class="tgc-link" data-act="todo">View all</a>
          </div>`
            : ''
        }
      </section>`;
    const cards = data.classes
      .map((c, i) => {
        const t = theme(c.name);
        const items = data.deadlines.filter(forClass(c)).filter((d) => d.due && d.due >= now).sort((a, b) => a.due - b.due).slice(0, 2);
        return `
        <li class="tgc-card" style="--c:${t.color};--img:url('${t.img}')">
          <div class="tgc-card-head" data-act="card:${i}">
            <a href="#" class="tgc-card-title" data-act="card:${i}">${esc(c.name)}</a>
            ${c.sub ? `<div class="tgc-card-sub">${esc(c.sub)}</div>` : ''}
          </div>
          <div class="tgc-card-av" data-act="card:${i}">${esc(c.ini || initial(c.name))}</div>
          <div class="tgc-card-body">
            ${items.map((d) => `<a href="#" class="tgc-card-due" data-act="due:${d.i}"><small>${esc(dueLabel(d.due))}</small><span>${esc(d.title)}</span></a>`).join('')}
          </div>
          <div class="tgc-card-foot">
            <button class="tgc-ib" data-act="classwork:${i}" title="Open classwork for &quot;${esc(c.name)}&quot;" aria-label="Classwork">${ic('work')}</button>
            <button class="tgc-ib" data-act="plan:${i}" title="Open course plan for &quot;${esc(c.name)}&quot;" aria-label="Course plan">${ic('folder')}</button>
            <button class="tgc-ib" data-act="more:${i}" title="More options" aria-label="More options">${ic('more')}</button>
          </div>
        </li>`;
      })
      .join('');
    $('#tgc-home', shell).innerHTML = `
      <div class="tgc-home-inner">
        ${due}
        <section class="tgc-classes">
          <header><h2>Classes</h2></header>
          ${cards ? `<ul class="tgc-cards">${cards}</ul>` : '<div class="tgc-loading"><span></span></div>'}
        </section>
      </div>`;
  }
  function dueRow(d) {
    const t = theme(d.cls || d.title);
    return `<a href="#" class="tgc-row" data-act="due:${d.i}">
      <span class="tgc-row-ic" style="--c:${t.color}">${ic('assignment')}</span>
      <span class="tgc-row-main"><span class="tgc-row-title">${esc(d.title)}</span><small>${esc(d.cls)}</small></span>
      <span class="tgc-row-meta">${esc(dueLabel(d.due))}</span></a>`;
  }

  /* ---------- account menu ---------- */
  function renderMenu() {
    const m = $('#tgc-menu', shell);
    m.classList.toggle('is-open', ui.menuOpen);
    if (!ui.menuOpen) return;
    m.innerHTML = `
      <div class="tgc-menu-head"><span class="tgc-avatar is-big">${esc($('.tgc-avatar', shell).textContent)}</span><strong>${esc(data.user?.name || 'Toddle account')}</strong></div>
      <button role="menuitem" data-act="um:profile_settings">${ic('person')}<span>My profile</span></button>
      <button role="menuitem" data-act="um:language_and_timezone_settings">${ic('language')}<span>Language and timezone</span></button>
      <button role="menuitem" data-act="settings">${ic('bell')}<span>Notification settings</span></button>
      <button role="menuitem" data-act="classic">${ic('palette')}<span>Show original Toddle</span></button>
      <button role="menuitem" data-act="um:logout">${ic('logout')}<span>Log out</span></button>`;
  }

  /* ---------- actions ---------- */
  const findCard = (c) => $$('[class*="ClassCardV2__container"]').find((el) => txt($('[class*="ClassCardV2__label"]', el)) === c.name);

  async function openClass(c, tabKey) {
    if (c.id) {
      if (tabKey) go(`${R.base}/courses/${c.id}/${tabKey === 'CLASS_ROOM' ? 'classroom' : 'course-plan'}`);
      else go(`${R.base}/courses/${c.id}/${data.landing || 'circulars'}`);
      return;
    }
    await viaHome(() => findCard(c));
    if (tabKey) (await waitFor(() => $(`[data-test-id="course-sidebar-menu-item-${tabKey}"]`)))?.click();
  }

  function act(a) {
    const [name, arg] = a.split(':');
    const c = data.classes[+arg];
    switch (name) {
      case 'menu':
        ui.drawer = ui.drawer === 'full' ? 'mini' : 'full';
        localStorage.setItem('tgc-drawer', ui.drawer);
        root.dataset.tgcDrawer = ui.drawer;
        break;
      case 'home': return go(`${R.base}/courses`);
      case 'calendar': return go(`${R.base}/courses/my-calendar`);
      case 'todo': return go(`${R.base}/todos`);
      case 'announcements': return go(`${R.base}/circulars`);
      case 'settings':
        ui.menuOpen = false;
        renderMenu();
        return go(`${R.base}/notification-preferences`);
      case 'enrolled':
        ui.enrolledOpen = !ui.enrolledOpen;
        return renderDrawer();
      case 'class': return c && openClass(c);
      case 'card': return c && (findCard(c) ? findCard(c).click() : openClass(c));
      case 'classwork': return c && openClass(c, 'CLASS_ROOM');
      case 'plan': return c && openClass(c, 'COURSE_PLAN');
      case 'link': {
        const label = data.links[+arg];
        return viaHome(() => $$('[class*="ButtonCard__container"]').find((x) => txt($('[class*="ButtonCard__label___"]', x)) === label));
      }
      case 'due': {
        const d = data.deadlines.find((x) => x.i === +arg);
        const item = $$('[class*="ConsolidatedDeadlinesWidget__item"]')[+arg];
        if (item && (!d || item.innerText.includes(d.title))) return item.click();
        return go(`${R.base}/todos`);
      }
      case 'tab': return tabItems[+arg]?.el.click();
      case 'bell': return viaHome(() => $('[data-test-id="courses-header-openNotifications-button"], [aria-label="Notification"]'));
      case 'avatar':
        ui.menuOpen = !ui.menuOpen;
        return renderMenu();
      case 'um':
        ui.menuOpen = false;
        renderMenu();
        root.setAttribute('data-tgc-proxy', '');
        return viaHome(
          () => $('[data-test-id="userMenuButton-userMenu-open-button"]'),
          async () => {
            (await waitFor(() => $(`[data-focus-id="${arg}"]`), 3000))?.click();
            setTimeout(() => root.removeAttribute('data-tgc-proxy'), 400);
          }
        );
      case 'classic':
        ui.menuOpen = false;
        renderMenu();
        settings.enabled = false;
        if (ext) ext.storage.sync.set({ tgc: settings });
        return applySettings();
      default:
    }
  }

  shell.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'SELECT') return;
    e.preventDefault();
    const a = el.dataset.act;
    const cm = $('#tgc-cmenu', shell);
    if (a.startsWith('more:')) {
      const i = a.split(':')[1];
      const r = el.getBoundingClientRect();
      cm.innerHTML = `<button role="menuitem" data-act="class:${i}">Open class</button><button role="menuitem" data-act="classwork:${i}">Classwork</button><button role="menuitem" data-act="plan:${i}">Course plan</button>`;
      cm.style.cssText = `top:${Math.min(r.bottom, innerHeight - 160)}px;right:${Math.max(8, innerWidth - r.right)}px`;
      cm.hidden = false;
      return e.stopPropagation();
    }
    cm.hidden = true;
    if (a === 'due') {
      ui.dueOpen = !ui.dueOpen;
      return renderHome();
    }
    act(a);
  });
  sub.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const [a, arg] = el.dataset.act.split(':');
    e.preventDefault();
    if (a === 'todo') go(`${R.base}/todos`);
    if (a === 'due') act(el.dataset.act);
    if (a === 'cwpick') subTiers[+arg]?.el.click();
    ui.cwOpen = a === 'cwopen' ? !ui.cwOpen : false;
    renderSub();
  });
  document.addEventListener('click', () => ($('#tgc-cmenu', shell).hidden = true));
  document.addEventListener('click', (e) => {
    if (ui.cwOpen && !e.target.closest('.tgc-field')) {
      ui.cwOpen = false;
      renderSub();
    }
    if (ui.menuOpen && !e.target.closest('#tgc-menu, [data-act="avatar"]')) {
      ui.menuOpen = false;
      renderMenu();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.menuOpen) {
      ui.menuOpen = false;
      renderMenu();
    }
  });

  /* ---------- Classroom wording and colors on Toddle's own nodes ---------- */
  const STATUS = { Overdue: 'Missing', Pending: 'Assigned', Submitted: 'Turned in', 'Submitted late': 'Turned in late', Evaluated: 'Graded' };
  const HEADINGS = { Overdue: 'Missing', Pending: 'Assigned' };
  function retext(el, map) {
    const t = [...el.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim());
    const v = t && map[t.nodeValue.trim()];
    if (v) t.nodeValue = v;
    return txt(el);
  }
  function decorate() {
    $$('[class*="StudentAssignmentFeedItem__statusValue"], [class*="StudentAssignmentStatus__label"]').forEach((el) => {
      el.dataset.tgcStatus = retext(el, STATUS);
    });
    $$('[class*="FeedList__heading"], [class*="FeedContainer__feedGroupDateText"]').forEach((el) => retext(el, HEADINGS));
    const courseColor = R.page === 'course' ? theme(courseName()).color : '';
    root.style.setProperty('--tgc-course', courseColor || 'var(--p)');
    $$('[class*="StudentAssignmentFeedItem__feedItem"]:not([data-tgc-c])').forEach((row) => {
      const cls = txt($('[class*="StudentAssignmentFeedItem__subText"]', row)).split(/\s*[•·]\s*/)[0];
      const c = courseColor || (cls && data.classes.some((x) => x.name === cls || stripNum(x.sub) === cls.toLowerCase()) ? theme(cls).color : '');
      row.dataset.tgcC = '1';
      if (c) row.style.setProperty('--c', c);
    });
    const status = $('[class*="StudentAssignmentStatus__label"]');
    const resp = $('[class*="StudentAssignmentV2__responsesContainer"]');
    if (resp) resp.dataset.tgcStatus = status ? txt(status) : '';
    const preview = $('[class*="FeedAndPreviewWrapper__mainContent"]');
    root.toggleAttribute('data-tgc-preview', !!preview && !/No announcement selected/i.test(preview.textContent));
  }

  /* ---------- main loop ---------- */
  let lastPath = '';
  function sync() {
    if (!settings.enabled) {
      root.removeAttribute('data-tgc-shell');
      return;
    }
    if (window.top !== window) return;
    const prev = R;
    R = readRoute();
    if (R.page === 'none') {
      root.removeAttribute('data-tgc-shell');
      return;
    }
    if (location.pathname !== lastPath) {
      if (prev.page === 'home' && R.page === 'course' && R.tab) {
        data.landing = R.tab;
        saveData();
      }
      lastPath = location.pathname;
      ui.menuOpen = false;
      renderMenu();
    }
    mountShell();
    root.setAttribute('data-tgc-shell', '');
    root.dataset.tgcPage = R.page;
    root.dataset.tgcTab = R.tab || '';
    root.dataset.tgcDrawer = ui.drawer;
    if (R.page === 'home') {
      const before = JSON.stringify([data.classes, data.deadlines, data.links, data.user]);
      scrapeHome();
      if (JSON.stringify([data.classes, data.deadlines, data.links, data.user]) !== before) saveData();
      renderHome();
    }
    decorate();
    renderDrawer();
    renderTop();
    renderTabs();
    renderSub();
  }

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      sync();
    }, 120);
  };
  new MutationObserver((records) => {
    if (records.some((r) => !shell.contains(r.target) && !sub.contains(r.target))) schedule();
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-label'] });
  addEventListener('popstate', schedule);
  setInterval(() => location.pathname !== lastPath && sync(), 300);

  load();
})();
