importScripts('/shared/shared.js', '/shared/pip.js');

async function badge() {
  const d = await chrome.storage.local.get(DEFAULTS);
  for (const tab of await chrome.tabs.query({})) {
    const host = hostOf(tab.url);
    const v = host ? speedFor(host, d) : 1;
    chrome.action.setBadgeText({ tabId: tab.id, text: v === 1 ? '' : String(v) }).catch(() => {});
  }
  chrome.action.setBadgeBackgroundColor({ color: '#ffc247' });
}
chrome.tabs.onUpdated.addListener(badge);
chrome.storage.onChanged.addListener(c => { if (c.speed || c.sites) badge(); });

let queue = Promise.resolve(); // one writer, so tabs can't overwrite each other's totals
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const host = hostOf(sender.tab?.url);
  if (msg.type === 'host') reply(host);
  if (msg.type === 'saved' && host) {
    queue = queue.then(async () => {
      const { stats = {}, total = sumStats(stats) } = await chrome.storage.local.get(['stats', 'total']);
      const key = dayKey(new Date());
      stats[key] ??= {};
      stats[key][host] = (stats[key][host] || 0) + msg.seconds;
      for (const old of Object.keys(stats).slice(0, -14)) delete stats[old];
      await chrome.storage.local.set({ stats, total: total + msg.seconds });
    }).catch(() => {});
  }
  if (msg.type === 'clear') {
    queue = queue.then(() => chrome.storage.local.remove(['stats', 'total'])).catch(() => {});
    queue.then(() => reply(true));
    return true; // reply comes later
  }
});

// Alt+P floats the video without opening the popup.
chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'pip' || !tab?.id) return;
  chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pipInPage, args: [true] }).catch(() => {});
});
