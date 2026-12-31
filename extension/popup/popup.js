const $ = id => document.getElementById(id);
const RANGE = Math.log(160);
let data = DEFAULTS, speed = 1, host = '', tabId, duration = 0, locked = false, choice;

const fmt = s => {
  const m = Math.round(s / 60);
  return s < 60 ? Math.round(s) + ' s' : m < 60 ? m + ' min' : `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}`;
};

let presets = [], shown = '';
function buildPresets() {
  if (shown === String(data.presets)) return;
  shown = String(data.presets);
  presets = [...data.presets].sort((a, b) => a - b).map(v => {
    const b = document.createElement('button');
    b.textContent = v + '×';
    b.dataset.speed = v;
    b.onclick = () => set(v);
    return b;
  });
  $('presets').replaceChildren(...presets);
}

function render(v) {
  speed = v;
  const pos = Math.log(v / 0.1) / RANGE;
  $('value').textContent = v + '×';
  $('slider').value = pos * 1000;
  $('dial').style.setProperty('--p', pos * 270 + 'deg');
  presets.forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.speed) === v));
  $('length').textContent = locked ? 'This player controls its own speed' : !duration ? 'Length not available'
    : v === 1 ? `${fmt(duration)} video` : `${fmt(duration / v)} at ${v}× · ${fmt(duration)} video`;
  const on = host in data.sites;
  $('remember').setAttribute('aria-checked', on);
  $('remember').disabled = !host;
  $('site').textContent = !host ? 'Not available on this page' : on ? `${host} stays at ${v}×` : 'Using shared speed';
}

// Runs in the page: reads the video length and also sets tabs that weren't refreshed.
function inPage(v) {
  let duration = 0, locked = false;
  const walk = root => root.querySelectorAll('*').forEach(el => {
    if (el instanceof HTMLMediaElement) {
      if (v) el.playbackRate = v;
      if (el.dataset.pscLocked) locked = true;
      if (Number.isFinite(el.duration)) duration = Math.max(duration, el.duration);
    }
    if (el.shadowRoot) walk(el.shadowRoot);
  });
  walk(document);
  return { duration, locked };
}
async function probe(v) {
  try {
    const res = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: inPage, args: [v] });
    duration = Math.max(0, ...res.map(r => r.result?.duration || 0));
    locked = res.some(r => r.result?.locked);
  } catch { duration = 0; locked = false; }
  render(speed);
}

function pop() {
  $('value').classList.remove('pop');
  void $('value').offsetWidth; // restart the animation
  $('value').classList.add('pop');
}
async function set(v) {
  v = clampSpeed(v);
  render(v);
  pop();
  await saveSpeed(host, v);
  await probe(v);
  setTimeout(() => probe(0), 500);
}

async function refresh() {
  data = await chrome.storage.local.get(DEFAULTS);
  buildPresets();
  render(speedFor(host, data));
  renderSettings();
}

const frames = new WeakMap();
function showTotal(el, minutes, animate) {
  cancelAnimationFrame(frames.get(el));
  const write = m => { el.textContent = m ? fmt(m * 60) : '0 min'; };
  if (!animate || matchMedia('(prefers-reduced-motion:reduce)').matches) return write(minutes);
  const start = performance.now();
  const tick = now => {
    const t = Math.min(1, Math.max(0, now - start) / 700);
    write(Math.round(minutes * (1 - (1 - t) ** 3)));
    if (t < 1) frames.set(el, requestAnimationFrame(tick));
  };
  tick(start);
}
function renderStats({ stats = {}, total = sumStats(stats) }, animate) {
  const now = new Date();
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const sites = {};
  const perDay = days.map((name, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7 + i);
    return Object.entries(stats[dayKey(date)] || {}).reduce((sum, [h, s]) => {
      sites[h] = (sites[h] || 0) + s;
      return sum + s;
    }, 0);
  });
  const today = Object.values(stats[dayKey(now)] || {}).reduce((a, b) => a + b, 0);
  const mins = s => Math.floor(s / 60);
  showTotal($('today'), mins(today), animate);
  showTotal($('week'), mins(perDay.reduce((a, b) => a + b, 0)), animate);
  $('total').textContent = mins(total) ? fmt(mins(total) * 60) : '0 min';
  $('line').textContent = lineFor(mins(today));
  const max = Math.max(60, ...perDay);
  if (!$('bars').children.length) {
    $('bars').append(...days.map((name, i) => {
      const col = document.createElement('div');
      col.style.setProperty('--i', i);
      col.append(document.createElement('b'), document.createElement('i'), name);
      return col;
    }));
  }
  [...$('bars').children].forEach((col, i) => {
    const [label, bar] = col.children;
    label.textContent = mins(perDay[i]) || '';
    bar.style.height = Math.max(2, perDay[i] / max * 90) + 'px';
    bar.style.background = perDay[i] ? '' : 'var(--line)';
  });
  $('sites').replaceChildren(...Object.entries(sites).sort((a, b) => b[1] - a[1]).map(([h, s], i) => {
    const row = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span');
    row.style.setProperty('--i', Math.min(i, 6));
    a.textContent = h;
    b.textContent = mins(s) ? fmt(mins(s) * 60) : '<1 min';
    row.append(a, b);
    return row;
  }));
}
function enter(screen) {
  [...screen.children].forEach((el, i) => el.style.setProperty('--i', i));
  screen.classList.add('enter');
  setTimeout(() => screen.classList.remove('enter'), 1100);
}
enter($('home'));
const readStats = () => chrome.storage.local.get(['stats', 'total']);
async function show(name) {
  if (name === 'stats') renderStats(await readStats(), true);
  stopWaiting();
  $('note').textContent = '';
  for (const id of ['home', 'stats', 'settings']) $(id).hidden = id !== name;
  if (name !== 'home') enter($(name));
  else { $('home').classList.remove('enter'); $('home').classList.add('back'); }
}

// Settings: shortcut keys, presets and remembered sites.
const save = change => chrome.storage.local.set(change);
let waiting = '';
function stopWaiting() { waiting = ''; renderKeys(); }
function renderKeys() {
  const { slower, faster, reset } = data.keys;
  $('hint').textContent = `${slower.label} slower · ${faster.label} faster · ${reset.label} reset · T theme · P float`;
  for (const b of $('keys').children) {
    b.classList.toggle('waiting', b.dataset.name === waiting);
    b.firstChild.textContent = b.dataset.name === waiting ? 'Press a key' : data.keys[b.dataset.name].label;
  }
}
$('keys').append(...['slower', 'faster', 'reset'].map(name => {
  const b = document.createElement('button');
  b.dataset.name = name;
  b.append(document.createElement('b'), name[0].toUpperCase() + name.slice(1));
  b.onclick = () => { waiting = waiting === name ? '' : name; $('note').textContent = ''; renderKeys(); };
  return b;
}));
async function chooseKey(e) {
  e.preventDefault();
  if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
  const name = waiting, used = actionFor(e.code, data.keys);
  let problem = '';
  if (e.key !== 'Escape') {
    if (e.key.length !== 1 || e.key === ' ' || e.ctrlKey || e.metaKey || e.altKey) problem = 'Choose a single letter, number or symbol';
    else if (['KeyT', 'KeyP'].includes(e.code)) problem = 'T and P are already used in this popup';
    else if (used && used !== name) problem = `${e.key.toUpperCase()} is already used for ${used}`;
    else {
      data.keys = { ...data.keys, [name]: { code: e.code, label: e.key.toUpperCase() } };
      await save({ keys: data.keys });
    }
  }
  $('note').textContent = problem;
  stopWaiting();
}
const numberInput = (label, onSave) => {
  const input = document.createElement('input');
  Object.assign(input, { type: 'number', min: 0.1, max: 16, step: 0.05, onchange: () => onSave(input) });
  input.setAttribute('aria-label', label);
  return input;
};
const readSpeed = input => Number(input.value) > 0 ? clampSpeed(Number(input.value)) : null;
$('preset-inputs').append(...DEFAULTS.presets.map((_, i) => numberInput('Preset ' + (i + 1), async input => {
  const v = readSpeed(input), repeated = data.presets.some((p, j) => j !== i && p === v);
  $('note').textContent = v === null ? 'Enter a speed from 0.1 to 16' : repeated ? `${v}× is already a preset` : '';
  if (v === null || repeated) { input.value = data.presets[i]; return; }
  input.value = v;
  data.presets = data.presets.map((p, j) => j === i ? v : p);
  await save({ presets: data.presets });
})));
async function changeSite(site, v) {
  const { sites } = await chrome.storage.local.get(DEFAULTS);
  if (v === null) delete sites[site]; else sites[site] = v;
  await save({ sites });
  await refresh();
  if (site === host) probe(speed);
}
function renderSettings() {
  renderKeys();
  $('keys-on').disabled = !host;
  $('keys-on').setAttribute('aria-checked', !!host && !data.keysOff[host]);
  $('keys-site').textContent = !host ? 'Not available on this page' : `${host}: ${data.keysOff[host] ? 'off' : 'on'}`;
  // Keep the field being edited as it is.
  const fill = (input, v) => { if (input !== document.activeElement) input.value = v; };
  [...$('preset-inputs').children].forEach((input, i) => fill(input, data.presets[i]));
  const names = Object.keys(data.sites).sort();
  const rows = [...$('remembered').children];
  if (names.length && rows.map(r => r.dataset.site).join() === names.join()) {
    rows.forEach(r => fill(r.querySelector('input'), data.sites[r.dataset.site]));
    return;
  }
  $('remembered').replaceChildren(...names.map(site => {
    const row = document.createElement('div'), text = document.createElement('span'), remove = document.createElement('button');
    const input = numberInput('Speed for ' + site, el => {
      const v = readSpeed(el);
      if (v === null) el.value = data.sites[site];
      else { el.value = v; changeSite(site, v); }
    });
    row.dataset.site = site;
    text.textContent = text.title = site;
    input.value = data.sites[site];
    remove.className = 'square';
    remove.textContent = '✕';
    remove.setAttribute('aria-label', 'Forget ' + site);
    remove.onclick = () => changeSite(site, null);
    row.append(text, input, remove);
    return row;
  }));
  if (!names.length) {
    const empty = document.createElement('p');
    empty.className = 'mute';
    empty.textContent = 'None yet. Turn on “Remember for this site” to add one.';
    $('remembered').append(empty);
  }
}
$('keys-on').onclick = async () => {
  const { keysOff } = await chrome.storage.local.get(DEFAULTS);
  if (keysOff[host]) delete keysOff[host]; else keysOff[host] = true;
  await save({ keysOff });
};
$('reset-presets').onclick = async () => { $('note').textContent = ''; await save({ presets: DEFAULTS.presets }); };

// Clearing needs a second click within 3 seconds.
let clearTimer = 0;
const resetClear = () => { clearTimeout(clearTimer); clearTimer = 0; $('clear').textContent = 'Clear'; };
$('clear').onclick = async () => {
  if (!clearTimer) {
    $('clear').textContent = 'Clear everything?';
    clearTimer = setTimeout(resetClear, 3000);
    return;
  }
  resetClear();
  await chrome.runtime.sendMessage({ type: 'clear' });
};

// The theme follows the browser until the viewer picks one.
const media = matchMedia('(prefers-color-scheme: light)');
function paint() {
  const theme = choice || (media.matches ? 'light' : 'dark');
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('#theme button').forEach(b => b.setAttribute('aria-pressed', b.dataset.theme === theme));
}
function pick(theme) { choice = theme; chrome.storage.local.set({ theme }); paint(); }
paint();
media.addEventListener('change', paint);
document.querySelectorAll('#theme button').forEach(b => b.onclick = () => pick(b.dataset.theme));

$('down').onclick = () => set(stepSpeed(speed, -1));
$('up').onclick = () => set(stepSpeed(speed, 1));
$('slider').oninput = e => render(clampSpeed(0.1 * Math.exp(RANGE * e.target.value / 1000)));
$('slider').onchange = () => set(speed);
$('open').onclick = () => show('stats');
$('open-settings').onclick = () => show('settings');
document.querySelectorAll('.back').forEach(b => b.onclick = () => show('home'));
$('remember').onclick = async () => {
  const sites = { ...data.sites };
  if (host in sites) delete sites[host]; else sites[host] = speed;
  await chrome.storage.local.set({ sites });
  await refresh();
  probe(speed);
};
document.addEventListener('keydown', e => {
  if (waiting) return chooseKey(e);
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input[type=number]')) return;
  const action = actionFor(e.code, data.keys);
  if (action) set(speedAfter(action, speed));
  if (e.code === 'KeyP' && !e.repeat) togglePip();
  if (e.code === 'KeyT') pick(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
});
chrome.storage.onChanged.addListener(c => {
  if (c.speed || c.sites || c.keys || c.keysOff || c.presets) refresh();
  if (c.stats && !$('stats').hidden) readStats().then(s => renderStats(s));
});

// Find the frame with the biggest video ahead of time, so the click can act at once.
let pipFrame;
async function findVideo() {
  try {
    const res = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: pipInPage, args: [false] });
    const floating = res.find(r => r.result?.floating);
    const best = floating || res.filter(r => r.result).sort((a, b) => b.result.area - a.result.area)[0];
    pipFrame = best?.frameId;
    $('pip').textContent = floating ? '⧉ Bring video back' : '⧉ Picture in picture';
  } catch { pipFrame = undefined; }
  $('pip').disabled = pipFrame === undefined;
}
async function togglePip() {
  if (pipFrame === undefined) return;
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId, frameIds: [pipFrame] }, func: pipInPage, args: [true] });
    if (res.result?.error) $('length').textContent = 'This player blocks picture in picture';
    else findVideo();
  } catch { $('length').textContent = 'This player blocks picture in picture'; }
}
$('pip').onclick = togglePip;

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id;
  host = hostOf(tab?.url);
  choice = (await chrome.storage.local.get('theme')).theme;
  paint();
  await refresh();
  probe(0);
  findVideo();
  document.documentElement.classList.add('ready');
})();
