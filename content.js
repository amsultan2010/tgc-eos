(() => {
  if (window.__EAGLEOS_LOADED__) return;
  window.__EAGLEOS_LOADED__ = true;

  const SYNC_ENABLED_KEY = 'eagleosEnabled';
  const ASSIGNMENTS_KEY = 'eagleosAssignments';
  const ASSESSMENTS_KEY = 'eagleosCalendarAssessments';
  const GCAL_CLASSES_KEY = 'eagleosCalendarClasses';
  const PS_SCHEDULE_KEY = 'eagleosSchedule';

  const NAVBAR_ID = 'eagleos-navbar';
  const CLASS_TABS_ID = 'eagleos-class-tabs';
  const COURSE_ASSIGNMENTS_ID = 'eagleos-course-assignments';
  const OVERLAY_ID = 'eagleos-view-overlay';
  const TOAST_ID = 'eagleos-toast';

  const ACCENTS = ['#1e8e3e', '#1967d2', '#007b83', '#e37400', '#7b1fa2', '#d93025'];
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const SCHEDULE_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

  const EXCLUDE_ASSESSMENT_RE =
    /\b(class\s*meeting|google\s*meet|advisory|lunch|winter\s*break|offices\s*closed|no\s*school|holiday|30\s*min\s*with|booking|office\s*hours)\b/i;

  let isEnabled = true;
  let activeOverlayView = null; // null | 'assignments' | 'calendar' | 'timetable'
  let activeClassSubtab = 'course-plan'; // 'stream' | 'course-plan'
  let calendarDisplayMode = 'month'; // 'month' | 'list'
  let calendarMonthDate = new Date();
  let assignmentSearch = '';
  let assignmentClassFilter = 'ALL';
  let assignmentStatusFilter = 'ALL';
  let courseAssignmentsCollapsed = false;
  let autoClickedAllOnPath = '';

  let observer = null;
  let enhanceTimer = null;
  let enhanceRaf = null;
  let toastTimer = null;

  let cachedData = {
    assignments: [],
    assessments: [],
    assessmentsSyncedAt: 0,
    psSchedule: null,
    gcalClasses: null
  };

  const ICONS = {
    classes:
      '<svg class="eagleos-nav-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H8V4h12v12z"/></svg>',
    assignments:
      '<svg class="eagleos-nav-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm-2 14l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/></svg>',
    calendar:
      '<svg class="eagleos-nav-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z"/></svg>',
    timetable:
      '<svg class="eagleos-nav-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/></svg>',
    taskBadge:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>'
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function hashAccentIndex(name) {
    let hash = 0;
    const s = String(name || '');
    for (let i = 0; i < s.length; i += 1) {
      hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
    }
    return hash % ACCENTS.length;
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isInsideEagleOS(el) {
    return Boolean(
      el &&
        el.closest &&
        el.closest(`#${NAVBAR_ID}, #${CLASS_TABS_ID}, #${COURSE_ASSIGNMENTS_ID}, #${OVERLAY_ID}, #${TOAST_ID}`)
    );
  }

  function getCoursesUrl() {
    const match = window.location.pathname.match(/^(\/platform\/[^/]+)/);
    if (match) {
      return `${window.location.origin}${match[1]}/courses`;
    }
    return `${window.location.origin}/`;
  }

  function isInsideClassPage() {
    return /\/platform\/[^/]+\/(?:courses|classes)\/[^/]+/i.test(window.location.pathname);
  }

  function showToast(message) {
    if (!document.body || !isEnabled) return;
    let toast = document.getElementById(TOAST_ID);
    if (!toast) {
      toast = document.createElement('div');
      toast.id = TOAST_ID;
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 3200);
  }

  function parseDueDateMs(dueStr) {
    if (!dueStr) return Number.POSITIVE_INFINITY;
    let clean = dueStr
      .replace(/^due\s*/i, '')
      .replace(/(\d+)(st|nd|rd|th)\b/gi, '$1')
      .replace(/,/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (/^today/i.test(clean)) {
      const d = new Date();
      return d.getTime();
    }
    if (/^tomorrow/i.test(clean)) {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      return d.getTime();
    }

    // Normalize "9:45pm" -> "9:45 PM" for Date.parse reliability
    clean = clean.replace(/(\d{1,2}:\d{2})\s*([ap]m)/i, (_, t, mer) => `${t} ${mer.toUpperCase()}`);
    const parsed = Date.parse(clean);
    if (!Number.isNaN(parsed)) return parsed;

    // Try adding current year if year is missing
    const withYear = Date.parse(`${clean} ${new Date().getFullYear()}`);
    if (!Number.isNaN(withYear)) return withYear;

    return Number.POSITIVE_INFINITY;
  }

  function getCurrentClassTitleFromDom() {
    const candidates = document.querySelectorAll('h1, h2, [class*="Header__"] span, [class*="Header__"] div');
    for (const el of candidates) {
      if (isInsideEagleOS(el) || !isElementVisible(el)) continue;
      const text = (el.innerText || '').trim();
      if (
        text &&
        text.length >= 3 &&
        text.length <= 80 &&
        !/^(home|courses|classes|toddle|stream|course plan|assignments)$/i.test(text)
      ) {
        return text;
      }
    }
    return '';
  }

  function findAssignmentsPanel() {
    const headings = document.querySelectorAll('h1, h2, h3, h4, div, span');
    for (const el of headings) {
      if (isInsideEagleOS(el)) continue;
      const txt = (el.textContent || '').trim();
      if (/^Assignments and deadlines$/i.test(txt)) {
        let container = el.parentElement;
        for (let i = 0; i < 6 && container && container !== document.body; i += 1) {
          const cText = container.innerText || '';
          if (/\bAll\b/.test(cText) && (/\bTo-do\b/i.test(cText) || /\bDue\b/i.test(cText))) {
            return container;
          }
          container = container.parentElement;
        }
      }
    }
    return null;
  }

  function ensureAllAssignmentsTabClicked(panel) {
    if (!panel) return false;
    if (autoClickedAllOnPath === window.location.pathname) return false;

    const tabs = panel.querySelectorAll('button, [role="tab"], [role="button"], div, span');
    for (const tab of tabs) {
      if (!isElementVisible(tab)) continue;
      const label = (tab.innerText || tab.textContent || '').trim();
      if (/^All$/i.test(label) && tab.children.length <= 2) {
        autoClickedAllOnPath = window.location.pathname;
        tab.click();
        return true;
      }
    }
    return false;
  }

  function scrapeAssignmentsFromDom() {
    const scraped = [];
    const seen = new Set();

    const panel = findAssignmentsPanel();
    if (panel) {
      // Find rows that look like assignment cards (contain a bullet "•" or "Due ")
      const rows = panel.querySelectorAll('a, button, [role="button"], [role="listitem"], div');
      for (const row of rows) {
        if (!isElementVisible(row)) continue;
        const text = (row.innerText || '').trim();
        if (!text || text.length > 260) continue;
        const lines = text
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length < 2 || lines.length > 4) continue;

        // Avoid parent wrappers that contain multiple assignment cards
        const metaLine = lines.find((l) => /•/.test(l) || /\bDue\b/i.test(l));
        if (!metaLine) continue;
        if (lines.filter((l) => /•/.test(l)).length > 1) continue;

        const title = lines[0];
        if (!title || /^(All|To-do|Done|Scheduled|Overdue|Upcoming)/i.test(title)) continue;

        let className = 'General';
        let dueText = '';
        if (metaLine.includes('•')) {
          const parts = metaLine.split('•').map((p) => p.trim());
          className = parts[0] || 'General';
          dueText = parts.slice(1).join(' • ');
        } else {
          dueText = metaLine;
        }

        const anchor = row.closest('a') || row.querySelector('a');
        const href = anchor ? anchor.getAttribute('href') : '';
        const resolvedUrl = href ? new URL(href, window.location.href).href : '';

        let status = 'Assigned';
        const sectionParent = row.closest('[class*="accordion" i], div');
        const nearbyText = sectionParent ? (sectionParent.innerText || '').slice(0, 80) : '';
        if (/^Overdue/i.test(nearbyText)) status = 'Overdue';
        else if (/^Done/i.test(nearbyText)) status = 'Done';

        const dueMs = parseDueDateMs(dueText);
        const id = `${className.toLowerCase()}::${title.toLowerCase()}`;
        if (seen.has(id)) continue;
        seen.add(id);

        scraped.push({
          id,
          title,
          className,
          dueText: dueText || 'No due date',
          dueMs,
          status,
          url: resolvedUrl
        });
      }
    }

    // Also scrape native class assignments view if inside a class
    if (isInsideClassPage()) {
      const currentClass = getCurrentClassTitleFromDom() || 'Current Class';
      const classLinks = document.querySelectorAll('a[href*="assignment" i], [class*="Assignment" i]');
      for (const el of classLinks) {
        if (isInsideEagleOS(el) || !isElementVisible(el)) continue;
        const text = (el.innerText || '').trim();
        if (!text || text.length > 220) continue;
        const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length === 0) continue;
        const title = lines[0];
        if (/^(assignments|to-do|all|done|due)/i.test(title)) continue;
        const dueLine = lines.find((l) => /\b(due|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(l)) || '';
        const anchor = el.closest('a') || el.querySelector('a');
        const href = anchor ? anchor.getAttribute('href') : '';
        const resolvedUrl = href ? new URL(href, window.location.href).href : '';
        const id = `${currentClass.toLowerCase()}::${title.toLowerCase()}`;
        if (seen.has(id)) continue;
        seen.add(id);

        scraped.push({
          id,
          title,
          className: currentClass,
          dueText: dueLine || 'No due date',
          dueMs: parseDueDateMs(dueLine),
          status: 'Assigned',
          url: resolvedUrl
        });
      }
    }

    return scraped;
  }

  function syncAssignments(forceClickAll = false) {
    const panel = findAssignmentsPanel();
    if (panel) {
      if (forceClickAll) {
        autoClickedAllOnPath = '';
      }
      const clicked = ensureAllAssignmentsTabClicked(panel);
      if (clicked) {
        setTimeout(() => syncAssignments(false), 450);
        return;
      }
    }

    const fresh = scrapeAssignmentsFromDom();
    if (fresh.length === 0) return;

    if (!chrome || !chrome.storage || !chrome.storage.local) {
      cachedData.assignments = fresh;
      return;
    }

    chrome.storage.local.get([ASSIGNMENTS_KEY], (res) => {
      const prev =
        res && res[ASSIGNMENTS_KEY] && Array.isArray(res[ASSIGNMENTS_KEY].items)
          ? res[ASSIGNMENTS_KEY].items
          : [];
      const byId = new Map();
      for (const item of prev) {
        if (item && item.id) byId.set(item.id, item);
      }
      for (const item of fresh) {
        const existing = byId.get(item.id);
        byId.set(item.id, {
          ...(existing || {}),
          ...item,
          url: item.url || (existing && existing.url) || ''
        });
      }
      const merged = Array.from(byId.values());
      cachedData.assignments = merged;
      chrome.storage.local.set({
        [ASSIGNMENTS_KEY]: {
          items: merged,
          syncedAt: Date.now()
        }
      });
      if (activeOverlayView === 'assignments') {
        renderOverlayContent();
      }
      if (isInsideClassPage()) {
        renderCourseAssignmentsPanel();
      }
    });
  }

  function loadLocalData(callback) {
    if (!chrome || !chrome.storage || !chrome.storage.local) {
      if (callback) callback();
      return;
    }
    chrome.storage.local.get(
      [ASSIGNMENTS_KEY, ASSESSMENTS_KEY, GCAL_CLASSES_KEY, PS_SCHEDULE_KEY],
      (res) => {
        if (res && res[ASSIGNMENTS_KEY] && Array.isArray(res[ASSIGNMENTS_KEY].items)) {
          cachedData.assignments = res[ASSIGNMENTS_KEY].items;
        }
        if (res && res[ASSESSMENTS_KEY] && Array.isArray(res[ASSESSMENTS_KEY].items)) {
          cachedData.assessments = res[ASSESSMENTS_KEY].items.filter(
            (item) => item && !EXCLUDE_ASSESSMENT_RE.test(item.title || '')
          );
          cachedData.assessmentsSyncedAt = res[ASSESSMENTS_KEY].syncedAt || 0;
        }
        if (res && res[PS_SCHEDULE_KEY]) {
          cachedData.psSchedule = res[PS_SCHEDULE_KEY];
        }
        if (res && res[GCAL_CLASSES_KEY]) {
          cachedData.gcalClasses = res[GCAL_CLASSES_KEY];
        }
        if (callback) callback();
      }
    );
  }

  function openOverlayView(viewName) {
    activeOverlayView = viewName;
    updateNavbarActiveState();
    loadLocalData(() => {
      renderOverlayView();
    });
    if (viewName === 'assignments') {
      syncAssignments(true);
    }
  }

  function closeOverlayView() {
    activeOverlayView = null;
    const overlay = document.getElementById(OVERLAY_ID);
    if (overlay) overlay.remove();
    updateNavbarActiveState();
  }

  function openAssignmentInToddle(item) {
    if (item && item.url) {
      closeOverlayView();
      window.location.assign(item.url);
      return;
    }

    // Try finding matching element in the live Toddle DOM
    const panel = findAssignmentsPanel();
    if (panel && item && item.title) {
      const candidates = panel.querySelectorAll('a, button, [role="button"], div');
      for (const el of candidates) {
        if (!isElementVisible(el)) continue;
        const txt = (el.innerText || '').trim();
        if (txt.startsWith(item.title)) {
          closeOverlayView();
          el.click();
          return;
        }
      }
    }

    closeOverlayView();
    if (!/\/courses\/?$/i.test(window.location.pathname)) {
      window.location.assign(getCoursesUrl());
    } else {
      showToast(`Locate "${item.title}" inside ${item.className}.`);
    }
  }

  function renderAssignmentsHtml() {
    const allItems = cachedData.assignments || [];
    const classesSet = new Set(allItems.map((a) => a.className || 'General'));
    const classNames = Array.from(classesSet).sort((a, b) => a.localeCompare(b));

    const filtered = allItems.filter((item) => {
      if (assignmentClassFilter !== 'ALL' && item.className !== assignmentClassFilter) {
        return false;
      }
      if (assignmentStatusFilter !== 'ALL' && item.status !== assignmentStatusFilter) {
        return false;
      }
      if (assignmentSearch) {
        const q = assignmentSearch.toLowerCase();
        if (
          !(item.title || '').toLowerCase().includes(q) &&
          !(item.className || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    // Group by class
    const grouped = new Map();
    for (const item of filtered) {
      const cls = item.className || 'General';
      if (!grouped.has(cls)) grouped.set(cls, []);
      grouped.get(cls).push(item);
    }

    const sortedGroups = Array.from(grouped.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    for (const [, items] of sortedGroups) {
      items.sort((a, b) => {
        const am = typeof a.dueMs === 'number' ? a.dueMs : Number.POSITIVE_INFINITY;
        const bm = typeof b.dueMs === 'number' ? b.dueMs : Number.POSITIVE_INFINITY;
        if (am !== bm) return am - bm;
        return (a.title || '').localeCompare(b.title || '');
      });
    }

    const classOptions = classNames
      .map(
        (cls) =>
          `<option value="${escapeHtml(cls)}" ${
            assignmentClassFilter === cls ? 'selected' : ''
          }>${escapeHtml(cls)}</option>`
      )
      .join('');

    let bodyHtml = '';
    if (sortedGroups.length === 0) {
      bodyHtml = `
        <div class="eagleos-empty">
          <h3>No assignments synced yet</h3>
          <p>Visit your Toddle Home dashboard (or click "Sync from Toddle" below while on Home) so EagleOS can read all assigned work across your classes.</p>
          <button type="button" class="eagleos-btn eagleos-btn-primary" id="eagleos-sync-assign-empty">Sync from Toddle</button>
        </div>
      `;
    } else {
      bodyHtml = sortedGroups
        .map(([cls, items]) => {
          const accent = ACCENTS[hashAccentIndex(cls)];
          const rows = items
            .map((item) => {
              const statusCls =
                item.status === 'Done'
                  ? 'is-done'
                  : item.status === 'Overdue'
                  ? 'is-overdue'
                  : 'is-todo';
              return `
                <div class="eagleos-assign-row" data-assign-id="${escapeHtml(item.id)}" role="button" tabindex="0">
                  <div class="eagleos-assign-left">
                    <span class="eagleos-assign-icon" style="background:${accent}">${ICONS.taskBadge}</span>
                    <span class="eagleos-assign-name">${escapeHtml(item.title)}</span>
                  </div>
                  <div class="eagleos-assign-meta">
                    <span>${escapeHtml(item.dueText || 'No due date')}</span>
                    <span class="eagleos-status-pill ${statusCls}">${escapeHtml(item.status || 'Assigned')}</span>
                  </div>
                </div>
              `;
            })
            .join('');

          return `
            <section class="eagleos-class-group" style="--group-accent:${accent}">
              <header class="eagleos-class-group-header">
                <h2 class="eagleos-class-group-title">${escapeHtml(cls)}</h2>
                <span class="eagleos-class-group-count">${items.length} assignment${
            items.length === 1 ? '' : 's'
          }</span>
              </header>
              <div>${rows}</div>
            </section>
          `;
        })
        .join('');
    }

    return `
      <div class="eagleos-page-narrow">
        <div class="eagleos-page-header">
          <div>
            <h1 class="eagleos-page-title">All Assignments</h1>
            <p class="eagleos-page-subtitle">Grouped by class and sorted chronologically by due date</p>
          </div>
          <div class="eagleos-toolbar">
            <input type="search" id="eagleos-assign-search" class="eagleos-input" placeholder="Search assignments..." value="${escapeHtml(
              assignmentSearch
            )}" />
            <select id="eagleos-assign-class" class="eagleos-select">
              <option value="ALL">All classes (${classNames.length})</option>
              ${classOptions}
            </select>
            <select id="eagleos-assign-status" class="eagleos-select">
              <option value="ALL" ${assignmentStatusFilter === 'ALL' ? 'selected' : ''}>All statuses</option>
              <option value="Assigned" ${assignmentStatusFilter === 'Assigned' ? 'selected' : ''}>Assigned</option>
              <option value="Overdue" ${assignmentStatusFilter === 'Overdue' ? 'selected' : ''}>Overdue</option>
              <option value="Done" ${assignmentStatusFilter === 'Done' ? 'selected' : ''}>Done</option>
            </select>
            <button type="button" id="eagleos-sync-assign" class="eagleos-btn">Sync Now</button>
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function renderCalendarHtml() {
    const items = (cachedData.assessments || []).filter(
      (item) => item && !EXCLUDE_ASSESSMENT_RE.test(item.title || '')
    );

    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();
    const monthLabel = calendarMonthDate.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric'
    });

    const eventsByDate = new Map();
    for (const item of items) {
      if (!item.dateISO) continue;
      if (!eventsByDate.has(item.dateISO)) eventsByDate.set(item.dateISO, []);
      eventsByDate.get(item.dateISO).push(item);
    }

    let contentHtml = '';
    if (items.length === 0) {
      contentHtml = `
        <div class="eagleos-empty">
          <h3>No assessments synced from Google Calendar yet</h3>
          <p>Switch to your open <strong>Google Calendar</strong> tab for a second (or refresh it) so EagleOS can read your tests, exams, and summatives automatically—filtering out regular class meetings.</p>
          <a href="https://calendar.google.com" target="_blank" rel="noopener" class="eagleos-btn eagleos-btn-primary">Open Google Calendar</a>
        </div>
      `;
    } else if (calendarDisplayMode === 'list') {
      const sorted = [...items].sort((a, b) => (a.dateISO || '').localeCompare(b.dateISO || ''));
      contentHtml = `
        <section class="eagleos-class-group" style="--group-accent:#7b1fa2">
          <header class="eagleos-class-group-header">
            <h2 class="eagleos-class-group-title">Assessments, Tests &amp; Exams</h2>
            <span class="eagleos-class-group-count">${sorted.length} total</span>
          </header>
          <div>
            ${sorted
              .map(
                (ev) => `
              <div class="eagleos-assign-row" style="cursor:default">
                <div class="eagleos-assign-left">
                  <span class="eagleos-assign-icon" style="background:#7b1fa2">${ICONS.calendar}</span>
                  <span class="eagleos-assign-name">${escapeHtml(ev.title)}</span>
                </div>
                <div class="eagleos-assign-meta">
                  <span>${escapeHtml(ev.dateLabel || ev.dateISO)}</span>
                  <span class="eagleos-status-pill">${escapeHtml(ev.timeLabel || 'All day')}</span>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </section>
      `;
    } else {
      const firstDayOfMonth = new Date(year, month, 1);
      const startOffset = firstDayOfMonth.getDay();
      const gridStart = new Date(year, month, 1 - startOffset);
      const todayISO = new Date().toISOString().slice(0, 10);

      const cells = [];
      for (let i = 0; i < 42; i += 1) {
        const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        const isOutside = d.getMonth() !== month;
        const isToday = iso === todayISO;
        const dayEvents = eventsByDate.get(iso) || [];

        cells.push(`
          <div class="eagleos-cal-cell ${isOutside ? 'is-outside' : ''} ${isToday ? 'is-today' : ''}">
            <div class="eagleos-cal-daynum">${d.getDate()}</div>
            ${dayEvents
              .map(
                (ev) =>
                  `<div class="eagleos-cal-event" title="${escapeHtml(
                    `${ev.title} (${ev.timeLabel || 'All day'})`
                  )}">${escapeHtml(ev.title)}</div>`
              )
              .join('')}
          </div>
        `);
      }

      contentHtml = `
        <div class="eagleos-cal-controls">
          <div class="eagleos-toolbar">
            <button type="button" id="eagleos-cal-prev" class="eagleos-btn">&lsaquo; Prev</button>
            <button type="button" id="eagleos-cal-today" class="eagleos-btn">Today</button>
            <button type="button" id="eagleos-cal-next" class="eagleos-btn">Next &rsaquo;</button>
          </div>
          <h2 class="eagleos-cal-month-title">${escapeHtml(monthLabel)}</h2>
        </div>
        <div class="eagleos-cal-grid">
          ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
            .map((d) => `<div class="eagleos-cal-dow">${d}</div>`)
            .join('')}
          ${cells.join('')}
        </div>
      `;
    }

    const syncedLabel = cachedData.assessmentsSyncedAt
      ? `Synced ${new Date(cachedData.assessmentsSyncedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit'
        })}`
      : 'Waiting for Google Calendar tab';

    return `
      <div class="eagleos-page">
        <div class="eagleos-page-header">
          <div>
            <h1 class="eagleos-page-title">Assessment Calendar</h1>
            <p class="eagleos-page-subtitle">Assessments, tests, and exams only &bull; ${escapeHtml(
              syncedLabel
            )}</p>
          </div>
          <div class="eagleos-toolbar">
            <div class="eagleos-pill-group">
              <button type="button" id="eagleos-cal-mode-month" class="eagleos-pill-btn ${
                calendarDisplayMode === 'month' ? 'is-active' : ''
              }">Month</button>
              <button type="button" id="eagleos-cal-mode-list" class="eagleos-pill-btn ${
                calendarDisplayMode === 'list' ? 'is-active' : ''
              }">List</button>
            </div>
            <a href="https://calendar.google.com" target="_blank" rel="noopener" class="eagleos-btn">Open Google Calendar</a>
          </div>
        </div>
        ${contentHtml}
      </div>
    `;
  }

  function renderTimetableHtml() {
    const psDays = cachedData.psSchedule && cachedData.psSchedule.days ? cachedData.psSchedule.days : null;
    const gcalDays =
      cachedData.gcalClasses && cachedData.gcalClasses.days ? cachedData.gcalClasses.days : null;

    const mergedDays = {};
    let totalCount = 0;

    for (const day of SCHEDULE_DAYS) {
      const psList = psDays && Array.isArray(psDays[day]) ? psDays[day] : [];
      const gcalList = gcalDays && Array.isArray(gcalDays[day]) ? gcalDays[day] : [];
      const chosen = psList.length > 0 ? psList : gcalList;
      mergedDays[day] = chosen;
      totalCount += chosen.length;
    }

    const visibleDays = SCHEDULE_DAYS.filter((day) => {
      if (day === 'Friday') return mergedDays[day].length > 0;
      return true;
    });

    const todayName = WEEKDAYS[new Date().getDay()];
    const sourceLabel = psDays
      ? 'Synced from PowerSchool'
      : gcalDays
      ? 'Backup from Google Calendar'
      : 'Waiting for PowerSchool tab';

    let bodyHtml = '';
    if (totalCount === 0) {
      bodyHtml = `
        <div class="eagleos-empty">
          <h3>No weekly schedule synced yet</h3>
          <p>Visit your open <strong>PowerSchool My Schedule</strong> tab (<code>ps.ais-r.edu.sa/guardian/myschedule.html</code>) or refresh it so EagleOS can read your weekly timetable automatically.</p>
          <a href="https://ps.ais-r.edu.sa/guardian/myschedule.html" target="_blank" rel="noopener" class="eagleos-btn eagleos-btn-primary">Open PowerSchool Schedule</a>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="eagleos-tt-grid">
          ${visibleDays
            .map((day) => {
              const classes = mergedDays[day] || [];
              const isToday = day === todayName;
              return `
                <section class="eagleos-tt-col ${isToday ? 'is-today' : ''}">
                  <header class="eagleos-tt-dayhead">
                    <span>${day}</span>
                    ${isToday ? '<span class="eagleos-status-pill is-todo">Today</span>' : ''}
                  </header>
                  <div class="eagleos-tt-cards">
                    ${
                      classes.length === 0
                        ? '<div style="font-size:12.5px;color:#5f6368;padding:8px 4px;">No classes</div>'
                        : classes
                            .map((c) => {
                              const accent = ACCENTS[hashAccentIndex(c.title)];
                              const timeRange = c.endTime
                                ? `${c.startTime} – ${c.endTime}`
                                : c.startTime || '';
                              return `
                                <div class="eagleos-tt-card" style="--tt-accent:${accent}">
                                  <div class="eagleos-tt-time">${escapeHtml(timeRange)}</div>
                                  <div class="eagleos-tt-title">${escapeHtml(c.title)}</div>
                                  ${
                                    c.teacher || c.room
                                      ? `<div class="eagleos-tt-meta">
                                          ${c.teacher ? `<span>${escapeHtml(c.teacher)}</span>` : ''}
                                          ${c.room ? `<span class="eagleos-tt-room">${escapeHtml(c.room)}</span>` : ''}
                                        </div>`
                                      : ''
                                  }
                                </div>
                              `;
                            })
                            .join('')
                    }
                  </div>
                </section>
              `;
            })
            .join('')}
        </div>
      `;
    }

    return `
      <div class="eagleos-page">
        <div class="eagleos-page-header">
          <div>
            <h1 class="eagleos-page-title">Weekly Timetable</h1>
            <p class="eagleos-page-subtitle">${escapeHtml(sourceLabel)}</p>
          </div>
          <div class="eagleos-toolbar">
            <a href="https://ps.ais-r.edu.sa/guardian/myschedule.html" target="_blank" rel="noopener" class="eagleos-btn">Open PowerSchool</a>
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function wireOverlayEvents(overlay) {
    if (activeOverlayView === 'assignments') {
      const searchEl = overlay.querySelector('#eagleos-assign-search');
      const classEl = overlay.querySelector('#eagleos-assign-class');
      const statusEl = overlay.querySelector('#eagleos-assign-status');
      const syncBtn = overlay.querySelector('#eagleos-sync-assign') || overlay.querySelector('#eagleos-sync-assign-empty');

      if (searchEl) {
        searchEl.addEventListener('input', (e) => {
          assignmentSearch = e.target.value;
          renderOverlayContent();
          const nextSearch = overlay.querySelector('#eagleos-assign-search');
          if (nextSearch) {
            nextSearch.focus();
            nextSearch.setSelectionRange(nextSearch.value.length, nextSearch.value.length);
          }
        });
      }
      if (classEl) {
        classEl.addEventListener('change', (e) => {
          assignmentClassFilter = e.target.value;
          renderOverlayContent();
        });
      }
      if (statusEl) {
        statusEl.addEventListener('change', (e) => {
          assignmentStatusFilter = e.target.value;
          renderOverlayContent();
        });
      }
      if (syncBtn) {
        syncBtn.addEventListener('click', () => {
          syncAssignments(true);
          showToast('Syncing assignments from Toddle...');
        });
      }

      overlay.querySelectorAll('.eagleos-assign-row[data-assign-id]').forEach((row) => {
        row.addEventListener('click', () => {
          const id = row.getAttribute('data-assign-id');
          const found = (cachedData.assignments || []).find((a) => a.id === id);
          if (found) openAssignmentInToddle(found);
        });
      });
    } else if (activeOverlayView === 'calendar') {
      const prevBtn = overlay.querySelector('#eagleos-cal-prev');
      const todayBtn = overlay.querySelector('#eagleos-cal-today');
      const nextBtn = overlay.querySelector('#eagleos-cal-next');
      const modeMonth = overlay.querySelector('#eagleos-cal-mode-month');
      const modeList = overlay.querySelector('#eagleos-cal-mode-list');

      if (prevBtn) {
        prevBtn.addEventListener('click', () => {
          calendarMonthDate = new Date(
            calendarMonthDate.getFullYear(),
            calendarMonthDate.getMonth() - 1,
            1
          );
          renderOverlayContent();
        });
      }
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          calendarMonthDate = new Date(
            calendarMonthDate.getFullYear(),
            calendarMonthDate.getMonth() + 1,
            1
          );
          renderOverlayContent();
        });
      }
      if (todayBtn) {
        todayBtn.addEventListener('click', () => {
          calendarMonthDate = new Date();
          renderOverlayContent();
        });
      }
      if (modeMonth) {
        modeMonth.addEventListener('click', () => {
          calendarDisplayMode = 'month';
          renderOverlayContent();
        });
      }
      if (modeList) {
        modeList.addEventListener('click', () => {
          calendarDisplayMode = 'list';
          renderOverlayContent();
        });
      }
    }
  }

  function renderOverlayContent() {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay || !activeOverlayView) return;

    if (activeOverlayView === 'assignments') {
      overlay.innerHTML = renderAssignmentsHtml();
    } else if (activeOverlayView === 'calendar') {
      overlay.innerHTML = renderCalendarHtml();
    } else if (activeOverlayView === 'timetable') {
      overlay.innerHTML = renderTimetableHtml();
    }
    wireOverlayEvents(overlay);
  }

  function renderOverlayView() {
    if (!document.body || !isEnabled || !activeOverlayView) return;
    let overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = OVERLAY_ID;
      document.body.appendChild(overlay);
    }
    renderOverlayContent();
  }

  function handleNavAction(action) {
    if (action === 'classes') {
      closeOverlayView();
      if (!/\/courses\/?$/i.test(window.location.pathname)) {
        const homeIcon = document.querySelector('[aria-label="Go to homepage"], [class*="Header__toddleIcon"]');
        if (homeIcon && isElementVisible(homeIcon)) {
          homeIcon.click();
        } else {
          window.location.assign(getCoursesUrl());
        }
      }
      return;
    }

    if (activeOverlayView === action) {
      closeOverlayView();
      return;
    }
    openOverlayView(action);
  }

  function updateNavbarActiveState() {
    const navbar = document.getElementById(NAVBAR_ID);
    if (!navbar) return;

    const activeKey = activeOverlayView || 'classes';
    const buttons = navbar.querySelectorAll('.eagleos-nav-btn[data-nav]');
    for (const btn of buttons) {
      btn.classList.toggle('is-active', btn.getAttribute('data-nav') === activeKey);
    }
  }

  function createNavbar() {
    if (!document.body || document.getElementById(NAVBAR_ID)) return;

    const nav = document.createElement('nav');
    nav.id = NAVBAR_ID;
    nav.setAttribute('aria-label', 'EagleOS Classroom Navigation');

    const brand = document.createElement('div');
    brand.className = 'eagleos-brand';
    brand.innerHTML =
      '<span class="eagleos-brand-badge"><span class="eagleos-brand-dot"></span>EagleOS</span>';

    const list = document.createElement('div');
    list.className = 'eagleos-nav-list';

    const items = [
      { key: 'classes', label: 'Classes', icon: ICONS.classes },
      { key: 'assignments', label: 'Assignments', icon: ICONS.assignments },
      { key: 'calendar', label: 'Calendar', icon: ICONS.calendar },
      { key: 'timetable', label: 'Timetable', icon: ICONS.timetable }
    ];

    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'eagleos-nav-btn';
      btn.setAttribute('data-nav', item.key);
      btn.innerHTML = `${item.icon}<span>${item.label}</span>`;
      btn.addEventListener('click', () => handleNavAction(item.key));
      list.appendChild(btn);
    }

    const rightSpacer = document.createElement('div');
    rightSpacer.className = 'eagleos-nav-right';

    nav.appendChild(brand);
    nav.appendChild(list);
    nav.appendChild(rightSpacer);
    document.body.appendChild(nav);
    updateNavbarActiveState();
  }

  function findToddleClassTab(pattern) {
    const candidates = document.querySelectorAll('a, button, [role="tab"], [role="button"], [role="menuitem"]');
    for (const el of candidates) {
      if (isInsideEagleOS(el) || !isElementVisible(el)) continue;
      const text = (el.innerText || el.textContent || '').trim();
      const aria = el.getAttribute('aria-label') || '';
      if (pattern.test(text) || pattern.test(aria)) {
        return el;
      }
    }
    return null;
  }

  function handleClassSubtabClick(tabName) {
    activeClassSubtab = tabName;
    updateClassSubtabsUI();

    if (tabName === 'stream') {
      const target = findToddleClassTab(/\b(announcements?|stream|feed)\b/i);
      if (target) {
        target.click();
      } else {
        showToast('Open the class Announcements tab in Toddle to view the Stream.');
      }
      const cwPanel = document.getElementById(COURSE_ASSIGNMENTS_ID);
      if (cwPanel) cwPanel.remove();
    } else {
      const target = findToddleClassTab(/\b(course\s*plan|units?|learning\s*experiences?|overview)\b/i);
      if (target) target.click();
      renderCourseAssignmentsPanel();
    }
  }

  function updateClassSubtabsUI() {
    const bar = document.getElementById(CLASS_TABS_ID);
    if (!bar) return;
    bar.querySelectorAll('.eagleos-subtab-btn[data-subtab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-subtab') === activeClassSubtab);
    });
  }

  function renderCourseAssignmentsPanel() {
    const existing = document.getElementById(COURSE_ASSIGNMENTS_ID);
    if (!isEnabled || !isInsideClassPage() || activeClassSubtab !== 'course-plan' || activeOverlayView) {
      if (existing) existing.remove();
      return;
    }

    const classTitle = getCurrentClassTitleFromDom();
    const normalizedTitle = classTitle.toLowerCase();
    const matching = (cachedData.assignments || [])
      .filter((a) => {
        if (!normalizedTitle) return true;
        const c = (a.className || '').toLowerCase();
        return c.includes(normalizedTitle) || normalizedTitle.includes(c);
      })
      .sort((a, b) => {
        const am = typeof a.dueMs === 'number' ? a.dueMs : Number.POSITIVE_INFINITY;
        const bm = typeof b.dueMs === 'number' ? b.dueMs : Number.POSITIVE_INFINITY;
        return am - bm;
      });

    let panel = existing;
    if (!panel) {
      panel = document.createElement('aside');
      panel.id = COURSE_ASSIGNMENTS_ID;
      document.body.appendChild(panel);
    }
    panel.classList.toggle('is-collapsed', courseAssignmentsCollapsed);

    const accent = ACCENTS[hashAccentIndex(classTitle || 'Class')];
    const rowsHtml =
      matching.length === 0
        ? '<div style="padding:14px;font-size:12.5px;color:#5f6368;">No assignments synced for this class yet. Visit Home or click Assignments above.</div>'
        : matching
            .map(
              (item) => `
              <div class="eagleos-assign-row" data-cw-id="${escapeHtml(item.id)}" style="padding:10px 14px;">
                <div class="eagleos-assign-left">
                  <span class="eagleos-assign-icon" style="width:28px;height:28px;background:${accent}">${ICONS.taskBadge}</span>
                  <span class="eagleos-assign-name" style="font-size:13px;">${escapeHtml(item.title)}</span>
                </div>
                <div class="eagleos-assign-meta" style="font-size:11.5px;">
                  <span>${escapeHtml(item.dueText || 'No due date')}</span>
                </div>
              </div>
            `
            )
            .join('');

    panel.innerHTML = `
      <div class="eagleos-cw-header" id="eagleos-cw-toggle">
        <div class="eagleos-cw-title">
          <span>Classwork &amp; Assignments</span>
          <span class="eagleos-cw-count">${matching.length}</span>
        </div>
        <span style="font-size:12px;color:#5f6368;">${courseAssignmentsCollapsed ? 'Expand' : 'Collapse'}</span>
      </div>
      <div class="eagleos-cw-list">${rowsHtml}</div>
    `;

    const toggleHeader = panel.querySelector('#eagleos-cw-toggle');
    if (toggleHeader) {
      toggleHeader.addEventListener('click', () => {
        courseAssignmentsCollapsed = !courseAssignmentsCollapsed;
        panel.classList.toggle('is-collapsed', courseAssignmentsCollapsed);
        const label = toggleHeader.querySelector('span:last-child');
        if (label) label.textContent = courseAssignmentsCollapsed ? 'Expand' : 'Collapse';
      });
    }

    panel.querySelectorAll('.eagleos-assign-row[data-cw-id]').forEach((row) => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-cw-id');
        const found = matching.find((a) => a.id === id);
        if (found) openAssignmentInToddle(found);
      });
    });
  }

  function syncClassLayout() {
    const inClass = isInsideClassPage();
    document.documentElement.classList.toggle('eagleos-in-class', isEnabled && inClass);

    if (!isEnabled || !inClass) {
      const tabs = document.getElementById(CLASS_TABS_ID);
      if (tabs) tabs.remove();
      const cw = document.getElementById(COURSE_ASSIGNMENTS_ID);
      if (cw) cw.remove();
      return;
    }

    if (!document.getElementById(CLASS_TABS_ID) && document.body) {
      const bar = document.createElement('div');
      bar.id = CLASS_TABS_ID;
      bar.setAttribute('role', 'tablist');
      bar.setAttribute('aria-label', 'Class sections');

      const streamBtn = document.createElement('button');
      streamBtn.type = 'button';
      streamBtn.className = 'eagleos-subtab-btn';
      streamBtn.setAttribute('data-subtab', 'stream');
      streamBtn.textContent = 'Stream';
      streamBtn.addEventListener('click', () => handleClassSubtabClick('stream'));

      const planBtn = document.createElement('button');
      planBtn.type = 'button';
      planBtn.className = 'eagleos-subtab-btn';
      planBtn.setAttribute('data-subtab', 'course-plan');
      planBtn.textContent = 'Course Plan';
      planBtn.addEventListener('click', () => handleClassSubtabClick('course-plan'));

      bar.appendChild(streamBtn);
      bar.appendChild(planBtn);
      document.body.appendChild(bar);
    }

    // Detect active tab from URL if user navigated natively
    if (/announcement|stream|feed/i.test(window.location.pathname)) {
      activeClassSubtab = 'stream';
    } else if (/course-?plan|unit|learning/i.test(window.location.pathname)) {
      activeClassSubtab = 'course-plan';
    }
    updateClassSubtabsUI();
    renderCourseAssignmentsPanel();
  }

  function tagHeader() {
    const toddleIcon = document.querySelector('[class*="Header__toddleIcon"], [aria-label="Go to homepage"]');
    if (!toddleIcon) return;

    let current = toddleIcon.parentElement;
    for (let depth = 0; depth < 5 && current && current !== document.body; depth += 1) {
      const rect = current.getBoundingClientRect();
      if (rect.width >= window.innerWidth * 0.75 && rect.height >= 48 && rect.height <= 120) {
        current.setAttribute('data-eagleos-header', 'true');
        return;
      }
      current = current.parentElement;
    }
  }

  function tagCardsAndGrids() {
    const courseCards = document.querySelectorAll('[class*="ClassCardV2__container"]');
    const courseParents = new Map();

    courseCards.forEach((card, idx) => {
      card.setAttribute('data-eagleos-course-card', 'true');
      card.setAttribute('data-eagleos-accent', String(idx % 6));
      if (card.parentElement) {
        courseParents.set(card.parentElement, (courseParents.get(card.parentElement) || 0) + 1);
      }
    });

    for (const [parent, count] of courseParents.entries()) {
      if (count >= 2) {
        parent.setAttribute('data-eagleos-course-grid', 'true');
      }
    }

    const buttonCards = document.querySelectorAll('[class*="ButtonCard__container"]');
    const buttonParents = new Map();

    buttonCards.forEach((card) => {
      card.setAttribute('data-eagleos-button-card', 'true');
      const cardText = (card.innerText || card.textContent || '').trim();
      if (/\bschool\s+announcements?\b/i.test(cardText)) {
        card.setAttribute('data-eagleos-dashboard-announcement', 'true');
      }
      if (card.parentElement) {
        buttonParents.set(card.parentElement, (buttonParents.get(card.parentElement) || 0) + 1);
      }
    });

    for (const [parent, count] of buttonParents.entries()) {
      if (count >= 2) {
        parent.setAttribute('data-eagleos-button-grid', 'true');
      }
    }
  }

  function applyEnhancements() {
    if (!isEnabled || !document.body) return;
    createNavbar();
    tagHeader();
    tagCardsAndGrids();
    syncClassLayout();
    updateNavbarActiveState();
    syncAssignments(false);
  }

  function scheduleEnhancements() {
    if (!isEnabled) return;
    if (enhanceRaf) cancelAnimationFrame(enhanceRaf);
    if (enhanceTimer) clearTimeout(enhanceTimer);

    enhanceRaf = requestAnimationFrame(() => {
      enhanceTimer = setTimeout(() => {
        applyEnhancements();
      }, 120);
    });
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.target && isInsideEagleOS(m.target)) {
          continue;
        }
        scheduleEnhancements();
        break;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function teardown() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (enhanceRaf) {
      cancelAnimationFrame(enhanceRaf);
      enhanceRaf = null;
    }
    if (enhanceTimer) {
      clearTimeout(enhanceTimer);
      enhanceTimer = null;
    }
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }

    activeOverlayView = null;
    document.documentElement.classList.remove('eagleos-in-class');

    [NAVBAR_ID, CLASS_TABS_ID, COURSE_ASSIGNMENTS_ID, OVERLAY_ID, TOAST_ID].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });

    const tagged = document.querySelectorAll(
      '[data-eagleos-header], [data-eagleos-course-card], [data-eagleos-accent], [data-eagleos-course-grid], [data-eagleos-button-card], [data-eagleos-button-grid], [data-eagleos-dashboard-announcement]'
    );
    for (const el of tagged) {
      el.removeAttribute('data-eagleos-header');
      el.removeAttribute('data-eagleos-course-card');
      el.removeAttribute('data-eagleos-accent');
      el.removeAttribute('data-eagleos-course-grid');
      el.removeAttribute('data-eagleos-button-card');
      el.removeAttribute('data-eagleos-button-grid');
      el.removeAttribute('data-eagleos-dashboard-announcement');
    }
  }

  function waitForBody(callback) {
    if (document.body) {
      callback();
      return;
    }
    const onReady = () => {
      if (document.body) {
        callback();
      } else {
        requestAnimationFrame(onReady);
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
    } else {
      requestAnimationFrame(onReady);
    }
  }

  function setEnabledState(nextEnabled) {
    isEnabled = Boolean(nextEnabled);
    document.documentElement.classList.toggle('eagleos-enabled', isEnabled);

    if (isEnabled) {
      loadLocalData(() => {
        waitForBody(() => {
          if (!isEnabled) return;
          applyEnhancements();
          startObserver();
        });
      });
    } else {
      teardown();
    }
  }

  // Same-tab link interception for Toddle links
  document.addEventListener(
    'click',
    (event) => {
      if (!isEnabled) return;
      const anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      if (!anchor || isInsideEagleOS(anchor)) return;
      const target = (anchor.getAttribute('target') || '').toLowerCase();
      if (target !== '_blank') return;

      try {
        const resolved = new URL(anchor.getAttribute('href'), window.location.href);
        if (
          resolved.origin === window.location.origin ||
          /(^|\.)toddleapp\.com$/i.test(resolved.hostname)
        ) {
          anchor.setAttribute('target', '_self');
        }
      } catch (_) {
        // Ignore invalid href
      }
    },
    true
  );

  window.addEventListener('popstate', () => {
    if (isEnabled) scheduleEnhancements();
  });

  window.addEventListener('hashchange', () => {
    if (isEnabled) scheduleEnhancements();
  });

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'sync' && changes[SYNC_ENABLED_KEY]) {
        setEnabledState(changes[SYNC_ENABLED_KEY].newValue !== false);
      }
      if (
        areaName === 'local' &&
        (changes[ASSIGNMENTS_KEY] ||
          changes[ASSESSMENTS_KEY] ||
          changes[GCAL_CLASSES_KEY] ||
          changes[PS_SCHEDULE_KEY])
      ) {
        loadLocalData(() => {
          if (activeOverlayView) renderOverlayContent();
          if (isInsideClassPage()) renderCourseAssignmentsPanel();
        });
      }
    });
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message && message.type === 'EAGLEOS_TOGGLE') {
        setEnabledState(Boolean(message.enabled));
        sendResponse({ ok: true, enabled: isEnabled });
      }
    });
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get({ [SYNC_ENABLED_KEY]: true }, (result) => {
      setEnabledState(result[SYNC_ENABLED_KEY] !== false);
    });
  } else {
    setEnabledState(true);
  }
})();
