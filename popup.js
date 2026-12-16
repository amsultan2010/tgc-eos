const DEFAULTS = { enabled: true, theme: 'auto', accent: '#0b57d0', cards: 'color', density: 'comfortable', font: 'google' };
const ACCENTS = ['#0b57d0', '#1e8e3e', '#00687c', '#e37400', '#8430ce', '#c5221f'];

const $ = (s) => document.querySelector(s);
let state = { ...DEFAULTS };

function render() {
  $('#enabled').checked = state.enabled;
  document.body.classList.toggle('off', !state.enabled);
  document.querySelectorAll('.seg').forEach((seg) => {
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === state[seg.dataset.key])));
  });
  document.querySelectorAll('.swatches button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.value === state.accent)));
}

function save(patch) {
  state = { ...state, ...patch };
  chrome.storage.sync.set({ tgc: state });
  render();
}

const swatches = $('.swatches');
ACCENTS.forEach((c) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.value = c;
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-label', c);
  b.style.setProperty('--c', c);
  b.addEventListener('click', () => save({ accent: c }));
  swatches.appendChild(b);
});

document.querySelectorAll('.seg button').forEach((b) =>
  b.addEventListener('click', () => save({ [b.parentElement.dataset.key]: b.dataset.value }))
);
$('#enabled').addEventListener('change', (e) => save({ enabled: e.target.checked }));
$('#reset').addEventListener('click', () => save({ ...DEFAULTS }));

chrome.storage.sync.get('tgc', (r) => {
  state = { ...DEFAULTS, ...(r.tgc || {}) };
  render();
});
