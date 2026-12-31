// Usage: node tests/screenshots.mjs   Saves the README screenshots, using made-up sites and times.
import { mkdirSync, writeFileSync } from 'node:fs';
import { sleep, start } from './browser.mjs';

const folder = new URL('../docs/screenshots/', import.meta.url);
mkdirSync(folder, { recursive: true });
const browser = await start({ seconds: 2700 });
const page = await browser.open(browser.site('video'));
await page.until('a.duration > 0');
const popup = await browser.popup(browser.site('video'), 'https://videos.example/watch');
await popup.call('Emulation.setDeviceMetricsOverride', { width: 320, height: 580, deviceScaleFactor: 2, mobile: false });
await popup.eval(`(async () => {
  const now = new Date(), stats = {}, today = (now.getDay() + 6) % 7;
  [22, 35, 14, 41, 28, 52, 19].slice(0, today + 1).forEach((m, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - today + i);
    stats[dayKey(day)] = { 'videos.example': m * 36, 'courses.example': m * 18, 'podcasts.example': m * 6 };
  });
  await chrome.storage.local.set({ theme: 'dark', stats, total: 45000,
    sites: { 'videos.example': 1.5, 'courses.example': 1.75, 'podcasts.example': 1.25 } });
})()`);
async function shot(name) {
  await sleep(1500); // let the animations finish
  const { data } = await popup.call('Page.captureScreenshot', { format: 'png' });
  writeFileSync(new URL(name + '.png', folder), Buffer.from(data, 'base64'));
}
const click = s => popup.eval(`document.querySelector('${s}').click()`);
await popup.eval('choice = "dark"; paint()');
await click('[data-speed="1.5"]');
await shot('home');
await click('#open'); await shot('time-saved');
await click('#stats .back'); await click('#open-settings'); await shot('settings');
await click('#settings .back'); await click('[data-theme=light]'); await shot('light');
await browser.close();
