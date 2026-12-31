const clampSpeed = v => Math.min(16, Math.max(0.1, Math.round(v * 100) / 100));
const stepSpeed = (v, dir) => clampSpeed(v + dir * ((dir < 0 ? v <= 1 : v < 1) ? 0.1 : (dir < 0 ? v <= 4 : v < 4) ? 0.25 : 1));
const hostOf = url => { try { const u = new URL(url); return /^(https?|file):$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
const DEFAULTS = {
  speed: 1,
  sites: {},
  keysOff: {}, // sites where the shortcut keys are turned off
  keys: { slower: { code: 'KeyS', label: 'S' }, faster: { code: 'KeyD', label: 'D' }, reset: { code: 'KeyR', label: 'R' } },
  presets: [0.5, 1, 1.25, 1.5, 1.75, 2, 4, 16],
};
const actionFor = (code, keys) => Object.keys(keys).find(name => keys[name].code === code);
const speedAfter = (action, v) => action === 'reset' ? 1 : stepSpeed(v, action === 'faster' ? 1 : -1);
const sumStats = stats => Object.values(stats).flatMap(day => Object.values(day)).reduce((a, b) => a + b, 0);
const speedFor = (host, d) => d.sites[host] ?? d.speed;
async function saveSpeed(host, v) {
  const d = await chrome.storage.local.get(DEFAULTS);
  if (host in d.sites) await chrome.storage.local.set({ sites: { ...d.sites, [host]: v } });
  else await chrome.storage.local.set({ speed: v });
}
const dayKey = date => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
