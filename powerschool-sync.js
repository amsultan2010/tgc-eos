(() => {
  if (window.__EAGLEOS_PS_SYNC__) return;
  window.__EAGLEOS_PS_SYNC__ = true;

  const SCHEDULE_KEY = 'eagleosSchedule';
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  const TIME_RANGE_RE = /(\d{1,2}:\d{2}\s*[AP]M)\s*-\s*(\d{1,2}:\d{2}\s*[AP]M)/i;
  const EXCLUDE_CELL_RE = /\b(winter\s*break|offices\s*closed|no\s*school|holiday)\b/i;

  let scanTimer = null;
  let observer = null;

  function timeToMinutes(timeStr) {
    const m = timeStr.match(/(\d{1,2}):(\d{2})\s*([AP]M)/i);
    if (!m) return 0;
    let h = Number(m[1]);
    const min = Number(m[2]);
    const mer = m[3].toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    return h * 60 + min;
  }

  function detectDayFromHeaderText(text) {
    if (!text) return null;
    for (const day of WEEKDAYS) {
      if (new RegExp(`\\b${day}\\b`, 'i').test(text)) {
        return day;
      }
    }
    return null;
  }

  function findScheduleTable() {
    const tables = document.querySelectorAll('table');
    for (const table of tables) {
      const rows = table.querySelectorAll('tr');
      for (let r = 0; r < Math.min(rows.length, 4); r += 1) {
        const rowText = rows[r].innerText || '';
        const matchedDays = WEEKDAYS.filter((d) => new RegExp(`\\b${d}\\b`, 'i').test(rowText));
        if (matchedDays.length >= 3) {
          return { table, headerRowIndex: r };
        }
      }
    }
    return null;
  }

  function parseCellDetails(cell) {
    const rawText = (cell.innerText || cell.textContent || '').trim();
    if (!rawText || EXCLUDE_CELL_RE.test(rawText)) return null;

    const timeMatch = rawText.match(TIME_RANGE_RE);
    if (!timeMatch) return null;

    const startTime = timeMatch[1].replace(/\s+/g, ' ').toUpperCase();
    const endTime = timeMatch[2].replace(/\s+/g, ' ').toUpperCase();
    const startMinutes = timeToMinutes(startTime);

    const lines = rawText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .filter((l) => !TIME_RANGE_RE.test(l));

    // PowerSchool cell pattern:
    // Course Title (can wrap across 1-2 lines, or <b>/<strong>)
    // Teacher ("Last, First")
    // Room ("G128", "*I002/I003", "F114", etc.)
    let room = '';
    let teacher = '';
    const titleLines = [];

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const isLast = i === lines.length - 1;
      const isSecondLast = i === lines.length - 2;

      if (isLast && /^[*A-Z]{0,3}\d{2,4}(?:\/[*A-Z]{0,3}\d{2,4})?[A-Z]?$/i.test(line)) {
        room = line;
        continue;
      }
      if ((isSecondLast || isLast) && /^[A-Za-zÀ-ÖØ-öø-ÿ'-]+,\s+[A-Za-zÀ-ÖØ-öø-ÿ'-]+/.test(line)) {
        teacher = line;
        continue;
      }
      titleLines.push(line);
    }

    const title = titleLines.join(' ').replace(/\s+/g, ' ').trim();
    if (!title) return null;

    const bg = window.getComputedStyle(cell).backgroundColor || '';
    return {
      title,
      teacher,
      room,
      startTime,
      endTime,
      startMinutes,
      color: bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' ? bg : '',
      source: 'PowerSchool'
    };
  }

  function parsePowerSchoolSchedule() {
    const found = findScheduleTable();
    if (!found) return null;

    const { table, headerRowIndex } = found;
    const rows = Array.from(table.querySelectorAll('tr'));
    const dayByCol = {};

    // Build occupancy grid so rowSpan / colSpan map every cell to its true column index
    const occupied = [];
    for (let r = 0; r < rows.length; r += 1) {
      if (!occupied[r]) occupied[r] = [];
      let colCursor = 0;
      const cells = Array.from(rows[r].children).filter(
        (el) => el.tagName === 'TD' || el.tagName === 'TH'
      );

      for (const cell of cells) {
        while (occupied[r][colCursor]) {
          colCursor += 1;
        }
        const rowSpan = Math.max(1, Number(cell.getAttribute('rowspan')) || 1);
        const colSpan = Math.max(1, Number(cell.getAttribute('colspan')) || 1);

        for (let rr = r; rr < r + rowSpan; rr += 1) {
          if (!occupied[rr]) occupied[rr] = [];
          for (let cc = colCursor; cc < colCursor + colSpan; cc += 1) {
            occupied[rr][cc] = cell;
          }
        }

        if (r === headerRowIndex) {
          const day = detectDayFromHeaderText(cell.innerText || cell.textContent || '');
          if (day) {
            for (let cc = colCursor; cc < colCursor + colSpan; cc += 1) {
              dayByCol[cc] = day;
            }
          }
        }

        colCursor += colSpan;
      }
    }

    if (Object.keys(dayByCol).length === 0) return null;

    const days = {
      Sunday: [],
      Monday: [],
      Tuesday: [],
      Wednesday: [],
      Thursday: [],
      Friday: []
    };
    const seenPerDay = {
      Sunday: new Set(),
      Monday: new Set(),
      Tuesday: new Set(),
      Wednesday: new Set(),
      Thursday: new Set(),
      Friday: new Set()
    };

    for (let r = headerRowIndex + 1; r < occupied.length; r += 1) {
      const rowCols = occupied[r] || [];
      for (let c = 0; c < rowCols.length; c += 1) {
        const day = dayByCol[c];
        const cell = rowCols[c];
        if (!day || !cell || cell.__eagleosParsed) continue;
        cell.__eagleosParsed = true;

        const details = parseCellDetails(cell);
        if (!details) continue;

        const key = `${details.startTime}::${details.title}`;
        if (!seenPerDay[day].has(key)) {
          seenPerDay[day].add(key);
          days[day].push(details);
        }
      }
    }

    // Clear temporary flag so future re-scans work if DOM mutates
    table.querySelectorAll('td, th').forEach((cell) => {
      delete cell.__eagleosParsed;
    });

    let totalClasses = 0;
    for (const day of WEEKDAYS) {
      days[day].sort((a, b) => a.startMinutes - b.startMinutes);
      totalClasses += days[day].length;
    }

    if (totalClasses === 0) return null;
    return { days, totalClasses };
  }

  function syncSchedule() {
    if (!chrome || !chrome.storage || !chrome.storage.local) return;
    const result = parsePowerSchoolSchedule();
    if (!result) return;

    chrome.storage.local.set({
      [SCHEDULE_KEY]: {
        days: result.days,
        totalClasses: result.totalClasses,
        syncedAt: Date.now(),
        source: 'PowerSchool'
      }
    });
  }

  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(syncSchedule, 400);
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver(() => scheduleScan());
    observer.observe(document.body, { childList: true, subtree: true });
  }

  scheduleScan();
  startObserver();
})();
