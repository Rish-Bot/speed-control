let speed = 1, host = '', remembered = false, keys = DEFAULTS.keys, keysOn = false, toast, timer, labelled = '';
const alive = () => !!chrome.runtime?.id;

function push() {
  const root = document.documentElement;
  if (!root) return;
  root.dataset.pscSpeed = speed;
  document.dispatchEvent(new Event('psc-speed'));
}

async function load() {
  if (!alive()) return;
  const d = await chrome.storage.local.get(DEFAULTS);
  speed = speedFor(host, d);
  remembered = host in d.sites;
  keys = d.keys;
  keysOn = !d.keysOff[host];
  push();
}
chrome.runtime.sendMessage({ type: 'host' }).then(h => { host = h || ''; load(); }).catch(() => {});
chrome.storage.onChanged.addListener(c => { if (c.speed || c.sites || c.keys || c.keysOff) load(); });

function label(text) {
  if (!toast) {
    toast = document.createElement('div');
    toast.style.cssText = 'position:fixed;top:16px;left:16px;z-index:2147483647;padding:8px 14px;border-radius:8px;background:#111c2b;color:#ffc247;font:600 16px system-ui;pointer-events:none';
  }
  (document.fullscreenElement || document.documentElement).appendChild(toast);
  toast.textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => toast.remove(), 1400);
}

document.addEventListener('psc-playing', () => {
  const key = location.href + speed;
  if (speed !== 1 && key !== labelled) label(speed + '×' + (remembered ? ' · saved for ' + host : ''));
  labelled = key;
});
document.addEventListener('psc-locked', () => label('This player controls its own speed'));
document.addEventListener('psc-user', () => {
  speed = clampSpeed(Number(document.documentElement.dataset.pscSpeed));
  if (alive()) saveSpeed(host, speed);
});
document.addEventListener('psc-saved', e => {
  if (alive()) chrome.runtime.sendMessage({ type: 'saved', seconds: Number(e.detail) || 0 }).catch(() => {});
});

window.addEventListener('keydown', e => {
  if (!keysOn || e.ctrlKey || e.metaKey || e.altKey || !alive()) return;
  const el = e.composedPath()[0];
  if (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
  const action = actionFor(e.code, keys);
  if (!action || !document.querySelector('video, audio, iframe')) return;
  // Stop the site acting on the same key when the video is in this frame.
  if (document.querySelector('video, audio')) { e.preventDefault(); e.stopImmediatePropagation(); }
  speed = speedAfter(action, speed);
  push();
  label(speed + '×');
  saveSpeed(host, speed);
}, true);
