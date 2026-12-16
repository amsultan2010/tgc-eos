document.addEventListener('DOMContentLoaded', () => {
  const STORAGE_KEY = 'eagleosEnabled';
  const ASSIGNMENTS_KEY = 'eagleosAssignments';
  const ASSESSMENTS_KEY = 'eagleosCalendarAssessments';
  const PS_SCHEDULE_KEY = 'eagleosSchedule';
  const GCAL_CLASSES_KEY = 'eagleosCalendarClasses';

  const toggleEl = document.getElementById('eagleos-toggle');
  const statusBadge = document.getElementById('status-badge');
  const countAssignments = document.getElementById('count-assignments');
  const countAssessments = document.getElementById('count-assessments');
  const countSchedule = document.getElementById('count-schedule');

  function updateUI(enabled) {
    toggleEl.checked = enabled;
    if (enabled) {
      statusBadge.textContent = 'Active';
      statusBadge.classList.remove('is-disabled');
    } else {
      statusBadge.textContent = 'Disabled';
      statusBadge.classList.add('is-disabled');
    }
  }

  function updateSyncCounts() {
    if (!chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.get(
      [ASSIGNMENTS_KEY, ASSESSMENTS_KEY, PS_SCHEDULE_KEY, GCAL_CLASSES_KEY],
      (res) => {
        const assignCount =
          res && res[ASSIGNMENTS_KEY] && Array.isArray(res[ASSIGNMENTS_KEY].items)
            ? res[ASSIGNMENTS_KEY].items.length
            : 0;
        const assessCount =
          res && res[ASSESSMENTS_KEY] && Array.isArray(res[ASSESSMENTS_KEY].items)
            ? res[ASSESSMENTS_KEY].items.length
            : 0;

        let schedCount = 0;
        if (res && res[PS_SCHEDULE_KEY] && res[PS_SCHEDULE_KEY].days) {
          for (const arr of Object.values(res[PS_SCHEDULE_KEY].days)) {
            if (Array.isArray(arr)) schedCount += arr.length;
          }
        } else if (res && res[GCAL_CLASSES_KEY] && res[GCAL_CLASSES_KEY].days) {
          for (const arr of Object.values(res[GCAL_CLASSES_KEY].days)) {
            if (Array.isArray(arr)) schedCount += arr.length;
          }
        }

        if (countAssignments) countAssignments.textContent = String(assignCount);
        if (countAssessments) countAssessments.textContent = String(assessCount);
        if (countSchedule) countSchedule.textContent = String(schedCount);
      }
    );
  }

  function notifyToddleTabs(enabled) {
    if (!chrome.tabs || !chrome.tabs.query) return;
    chrome.tabs.query({ url: ['https://*.toddleapp.com/*'] }, (tabs) => {
      if (chrome.runtime.lastError || !Array.isArray(tabs)) return;
      for (const tab of tabs) {
        if (typeof tab.id !== 'number') continue;
        try {
          chrome.tabs.sendMessage(
            tab.id,
            { type: 'EAGLEOS_TOGGLE', enabled },
            () => {
              void chrome.runtime.lastError;
            }
          );
        } catch (_) {
          // Ignore tabs where content script is not yet injected
        }
      }
    });
  }

  chrome.storage.sync.get({ [STORAGE_KEY]: true }, (result) => {
    const enabled = result[STORAGE_KEY] !== false;
    updateUI(enabled);
  });

  updateSyncCounts();

  toggleEl.addEventListener('change', () => {
    const enabled = toggleEl.checked;
    updateUI(enabled);
    chrome.storage.sync.set({ [STORAGE_KEY]: enabled }, () => {
      notifyToddleTabs(enabled);
    });
  });
});
