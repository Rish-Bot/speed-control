const clampSpeed = v => Math.min(16, Math.max(0.1, Math.round(v * 100) / 100));
const stepSpeed = (v, dir) => clampSpeed(v + dir * ((dir < 0 ? v <= 1 : v < 1) ? 0.1 : (dir < 0 ? v <= 4 : v < 4) ? 0.25 : 1));
const hostOf = url => { try { const u = new URL(url); return /^(https?|file):$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
const DEFAULTS = { speed: 1, sites: {} };
const speedFor = (host, d) => d.sites[host] ?? d.speed;
async function saveSpeed(host, v) {
  const d = await chrome.storage.local.get(DEFAULTS);
  if (host in d.sites) await chrome.storage.local.set({ sites: { ...d.sites, [host]: v } });
  else await chrome.storage.local.set({ speed: v });
}
const dayKey = date => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
