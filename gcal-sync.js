(() => {
  if (window.__EAGLEOS_GCAL_SYNC__) return;
  window.__EAGLEOS_GCAL_SYNC__ = true;

  const ASSESSMENTS_KEY = 'eagleosCalendarAssessments';
  const CLASSES_KEY = 'eagleosCalendarClasses';

  const EXCLUDE_ASSESSMENT_RE =
    /\b(class\s*meeting|google\s*meet|advisory|lunch|winter\s*break|offices\s*closed|no\s*school|holiday|30\s*min\s*with|booking|office\s*hours)\b/i;

  const INCLUDE_ASSESSMENT_RE =
    /\b(test|exam|quiz|summative|summat|assessment|unit\s*\d+|mid\s*unit|midterm|final|lab|written|essay|oral|presentation|project|benchmark|concert|portfolio|block\s+[a-h]\b|im\s*[23]\b|imii|is10|social\s*studies|science|english|french|arabic|islamic)\b/i;

  const WEEKDAYS = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday'
  ];

  const MONTHS = {
    january: 0, jan: 0,
    february: 1, feb: 1,
    march: 2, mar: 2,
    april: 3, apr: 3,
    may: 4,
    june: 5, jun: 5,
    july: 6, jul: 6,
    august: 7, aug: 7,
    september: 8, sep: 8, sept: 8,
    october: 9, oct: 9,
    november: 10, nov: 10,
    december: 11, dec: 11
  };

  let scanTimer = null;
  let observer = null;

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function decodeDateKey(dateKeyStr) {
    const key = Number(dateKeyStr);
    if (!Number.isFinite(key) || key <= 0) return null;
    const year = Math.floor(key / 512) + 1970;
    const rem = key % 512;
    const month = Math.floor(rem / 32) - 1;
    const day = rem % 32;
    if (year < 2000 || year > 2100 || month < 0 || month > 11 || day < 1 || day > 31) {
      return null;
    }
    return new Date(year, month, day);
  }

  function toDateISO(d) {
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function formatDateLabel(d) {
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function parseDateFromText(text) {
    if (!text) return null;
    // Matches "December 15, 2026" or "Dec 15, 2026" or "15 December 2026"
    const mdy = text.match(
      /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+(\d{1,2}),?\s+(20\d{2})\b/i
    );
    if (mdy) {
      const month = MONTHS[mdy[1].toLowerCase()];
      const day = Number(mdy[2]);
      const year = Number(mdy[3]);
      if (month !== undefined) return new Date(year, month, day);
    }

    const dmy = text.match(
      /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+(20\d{2})\b/i
    );
    if (dmy) {
      const day = Number(dmy[1]);
      const month = MONTHS[dmy[2].toLowerCase()];
      const year = Number(dmy[3]);
      if (month !== undefined) return new Date(year, month, day);
    }

    // Fallback without year: infer from current URL /view/year or current year
    const urlYearMatch = window.location.pathname.match(/\/(20\d{2})\//);
    const fallbackYear = urlYearMatch ? Number(urlYearMatch[1]) : new Date().getFullYear();
    const mdNoYear = text.match(
      /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+(\d{1,2})\b/i
    );
    if (mdNoYear) {
      const month = MONTHS[mdNoYear[1].toLowerCase()];
      const day = Number(mdNoYear[2]);
      if (month !== undefined) return new Date(fallbackYear, month, day);
    }

    return null;
  }

  function timeToMinutes(timeStr) {
    const m = timeStr.match(/(\d{1,2})(?::(\d{2}))?\s*([ap]m)/i);
    if (!m) return 0;
    let h = Number(m[1]);
    const min = Number(m[2] || 0);
    const mer = m[3].toLowerCase();
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    return h * 60 + min;
  }

  function normalizeTimeLabel(timeStr) {
    const m = timeStr.match(/(\d{1,2})(?::(\d{2}))?\s*([ap]m)/i);
    if (!m) return timeStr.trim();
    const h = Number(m[1]);
    const min = m[2] ? m[2] : '00';
    const mer = m[3].toUpperCase();
    return `${h}:${min} ${mer}`;
  }

  function extractTimeRange(text) {
    if (!text) return null;
    const rangeMatch = text.match(
      /(\d{1,2}(?::\d{2})?\s*[ap]m)\s*(?:to|-|–)\s*(\d{1,2}(?::\d{2})?\s*[ap]m)/i
    );
    if (rangeMatch) {
      const startTime = normalizeTimeLabel(rangeMatch[1]);
      const endTime = normalizeTimeLabel(rangeMatch[2]);
      return {
        timeLabel: `${startTime} - ${endTime}`,
        startTime,
        endTime,
        startMinutes: timeToMinutes(rangeMatch[1])
      };
    }

    const singleMatch = text.match(/\b(\d{1,2}(?::\d{2})?\s*[ap]m)\b/i);
    if (singleMatch) {
      const startTime = normalizeTimeLabel(singleMatch[1]);
      return {
        timeLabel: startTime,
        startTime,
        endTime: '',
        startMinutes: timeToMinutes(singleMatch[1])
      };
    }
    return null;
  }

  function cleanEventTitle(rawAria, rawText, el) {
    // Google Calendar chips often put the title in a child span or before the first comma in aria-label
    if (rawText) {
      const lines = rawText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const filtered = lines.filter(
        (l) => !/^\d{1,2}(?::\d{2})?\s*[ap]m$/i.test(l) && !/^\d+\s+more$/i.test(l)
      );
      if (filtered.length > 0) {
        // Strip leading time prefix like "8:30am "
        const joined = filtered[0].replace(/^\d{1,2}(?::\d{2})?\s*[ap]m\s+/i, '').trim();
        if (joined) return joined;
      }
    }

    if (rawAria) {
      const parts = rawAria.split(',').map((p) => p.trim()).filter(Boolean);
      for (const part of parts) {
        if (
          /^(all\s*day|no\s*location|calendar:|accepted|declined|tentative|needs\s*action)/i.test(part) ||
          /^\d{1,2}(?::\d{2})?\s*[ap]m/i.test(part) ||
          parseDateFromText(part)
        ) {
          continue;
        }
        return part;
      }
    }

    if (el) {
      const text = (el.textContent || '').trim();
      if (text) return text.slice(0, 120);
    }
    return '';
  }

  function findDateFromAncestors(el) {
    let cur = el;
    for (let i = 0; i < 8 && cur; i += 1) {
      if (cur.getAttribute) {
        const dk = cur.getAttribute('data-datekey');
        if (dk) {
          const decoded = decodeDateKey(dk);
          if (decoded) return decoded;
        }
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function parseCalendarDom() {
    const chips = document.querySelectorAll(
      '[data-eventchip], [data-eventid], [role="button"][data-eventid]'
    );
    const seenIds = new Set();
    const assessments = [];
    const classesByDay = {
      Sunday: [],
      Monday: [],
      Tuesday: [],
      Wednesday: [],
      Thursday: [],
      Friday: [],
      Saturday: []
    };

    chips.forEach((chip) => {
      const aria = chip.getAttribute('aria-label') || '';
      const text = (chip.innerText || chip.textContent || '').trim();
      if (!aria && !text) return;
      if (/^\d+\s+more$/i.test(text)) return;

      const title = cleanEventTitle(aria, text, chip);
      if (!title || title.length < 2) return;

      const dateObj = parseDateFromText(aria) || findDateFromAncestors(chip);
      if (!dateObj) return;

      const dateISO = toDateISO(dateObj);
      const dateLabel = formatDateLabel(dateObj);
      const weekday = WEEKDAYS[dateObj.getDay()];
      const allDay = /\ball\s*day\b/i.test(aria) || (!extractTimeRange(`${aria} ${text}`));
      const timeInfo = allDay ? null : extractTimeRange(`${aria} ${text}`);
      const timeLabel = allDay ? 'All day' : timeInfo ? timeInfo.timeLabel : '';

      const eventId =
        chip.getAttribute('data-eventid') ||
        `${dateISO}::${title.toLowerCase()}::${timeLabel}`;
      const uniqueKey = `${eventId}::${dateISO}`;
      if (seenIds.has(uniqueKey)) return;
      seenIds.add(uniqueKey);

      const combined = `${title} ${aria}`;

      if (!EXCLUDE_ASSESSMENT_RE.test(combined) && (allDay || INCLUDE_ASSESSMENT_RE.test(combined))) {
        assessments.push({
          id: uniqueKey,
          title,
          dateISO,
          dateLabel,
          timeLabel,
          allDay
        });
      } else if (
        !allDay &&
        timeInfo &&
        /\bclass\s*meeting\b/i.test(combined) &&
        classesByDay[weekday]
      ) {
        classesByDay[weekday].push({
          title,
          teacher: '',
          room: '',
          startTime: timeInfo.startTime,
          endTime: timeInfo.endTime,
          startMinutes: timeInfo.startMinutes,
          source: 'Google Calendar'
        });
      }
    });

    return { assessments, classesByDay };
  }

  function mergeAndSave() {
    if (!chrome || !chrome.storage || !chrome.storage.local) return;
    const { assessments, classesByDay } = parseCalendarDom();
    if (assessments.length === 0 && Object.values(classesByDay).every((arr) => arr.length === 0)) {
      return;
    }

    chrome.storage.local.get([ASSESSMENTS_KEY, CLASSES_KEY], (existing) => {
      const prevItems =
        existing && existing[ASSESSMENTS_KEY] && Array.isArray(existing[ASSESSMENTS_KEY].items)
          ? existing[ASSESSMENTS_KEY].items
          : [];

      const byId = new Map();
      for (const item of prevItems) {
        if (item && item.id && !EXCLUDE_ASSESSMENT_RE.test(item.title || '')) {
          byId.set(item.id, item);
        }
      }
      for (const item of assessments) {
        byId.set(item.id, item);
      }

      const mergedAssessments = Array.from(byId.values()).sort((a, b) =>
        (a.dateISO || '').localeCompare(b.dateISO || '')
      );

      const payload = {
        [ASSESSMENTS_KEY]: {
          items: mergedAssessments,
          syncedAt: Date.now()
        }
      };

      const prevDays =
        existing && existing[CLASSES_KEY] && existing[CLASSES_KEY].days
          ? existing[CLASSES_KEY].days
          : {};
      const mergedDays = {};
      for (const day of WEEKDAYS) {
        const map = new Map();
        for (const c of prevDays[day] || []) {
          map.set(`${c.startTime}::${c.title}`, c);
        }
        for (const c of classesByDay[day] || []) {
          map.set(`${c.startTime}::${c.title}`, c);
        }
        mergedDays[day] = Array.from(map.values()).sort(
          (a, b) => (a.startMinutes || 0) - (b.startMinutes || 0)
        );
      }

      payload[CLASSES_KEY] = {
        days: mergedDays,
        syncedAt: Date.now()
      };

      chrome.storage.local.set(payload);
    });
  }

  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(mergeAndSave, 500);
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver(() => {
      scheduleScan();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.addEventListener('popstate', scheduleScan);
  window.addEventListener('hashchange', scheduleScan);

  scheduleScan();
  startObserver();
})();
