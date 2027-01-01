// Usage: node tests/run.mjs [group ...]   Groups run at the same time, each in its own Chrome.
import { sleep, start } from './browser.mjs';

const seed = o => `chrome.storage.local.set(${JSON.stringify(o)})`;
const text = id => `document.getElementById('${id}').textContent`;
const click = s => `document.querySelector(${JSON.stringify(s)}).click()`;
const change = (s, v) => `{ const i = document.querySelector(${JSON.stringify(s)}); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('change')); }`;
const stored = key => `(await chrome.storage.local.get('${key}')).${key}`;

const groups = {
  async basics(b, check) {
    const page = await b.open(b.site('video'));
    await page.eval('a.play()');
    check('starts at 1×', await page.until('a.playbackRate === 1 && document.documentElement.dataset.pscSpeed === "1"'));
    await sleep(300);
    await page.key('d'); check('D goes faster', await page.until('a.playbackRate === 1.25'));
    await page.key('s'); check('S goes slower', await page.until('a.playbackRate === 1'));
    await page.key('d'); await page.until('a.playbackRate === 1.25');
    await page.key('r'); check('R resets', await page.until('a.playbackRate === 1'));
    const popup = await b.popup(b.site('video'));
    check('popup shows the speed', await popup.until(`${text('value')} === '1×'`));
    check('popup styles and icon load', await popup.eval(`getComputedStyle(document.body).width === '320px' && document.querySelector('h1 img').naturalWidth === 48`));
    check('popup fits its height', await popup.eval(`document.getElementById('home').scrollHeight <= 580`));
    await popup.eval(click('[data-speed="2"]'));
    check('a preset reaches the page', await page.until('a.playbackRate === 2'));
    check('badge shows the speed', await popup.until(`(async () => {
      const tab = (await chrome.tabs.query({})).find(t => t.url?.startsWith('http'));
      return await chrome.action.getBadgeText({ tabId: tab.id }) === '2'; })()`));
    await page.eval('location.reload()');
    check('speed stays after a reload', await page.until('performance.getEntriesByType("navigation")[0].type === "reload" && a.playbackRate === 2'));
  },

  async keys(b, check) {
    const page = await b.open(b.site('game')), other = await b.open(b.site('other'));
    for (const p of [page, other]) await p.eval(`window.heard = []; addEventListener('keydown', e => heard.push(e.code))`);
    const popup = await b.popup(b.site('game'));
    await popup.eval(click('#open-settings'));
    check('settings fit the popup', await popup.eval(`document.getElementById('settings').scrollHeight <= 580`));
    check('keys start on', await popup.eval(`document.getElementById('keys-on').getAttribute('aria-checked') === 'true'`));
    await page.key('d');
    check('when on, the site does not get the key', await page.until('a.playbackRate === 1.25') && await page.eval('heard.length === 0'));
    await popup.eval(click('#keys-on'));
    check('switch turns off', await popup.until(`document.getElementById('keys-on').getAttribute('aria-checked') === 'false'`));
    await sleep(300);
    await page.key('d');
    check('when off, the site gets the key', await page.until(`heard.includes('KeyD')`));
    check('when off, the speed stays', await page.eval('a.playbackRate === 1.25'));
    await other.key('d');
    check('other sites keep their keys', await other.until('a.playbackRate === 1.5'));

    await popup.call('Page.bringToFront');
    await popup.eval(click('[data-name=faster]'));
    await popup.key('s'); check('a used key is refused', await popup.until(`${text('note')}.includes('already used for slower')`));
    await popup.eval(click('[data-name=faster]'));
    await popup.key('t'); check('popup keys are refused', await popup.until(`${text('note')}.includes('already used in this popup')`));
    await popup.eval(click('[data-name=faster]'));
    await popup.key('g'); check('a new key is saved', await popup.until(`(async () => ${stored('keys')}.faster.code === 'KeyG')()`));
    check('hint shows the new key', await popup.until(`${text('hint')}.includes('G faster')`));
    await sleep(300);
    await other.key('g'); check('new key works', await other.until('a.playbackRate === 1.75'));
    await other.key('d'); check('old key goes to the site', await other.until(`heard.includes('KeyD')`) && await other.eval('a.playbackRate === 1.75'));
  },

  async stats(b, check) {
    const popup = await b.popup();
    // Older versions had no all-time total, so it starts from the saved history.
    await popup.eval(seed({ speed: 2, stats: { '2020-1-1': { 'old.example': 600 } } }));
    const setups = {
      normal: '', muted: 'a.muted = true;',
      live: `Object.defineProperty(a, 'duration', { get: () => Infinity });`,
      growing: `{ const t = performance.now(); Object.defineProperty(a, 'duration', { get: () => 100 + (performance.now() - t) / 1000 }); }`,
      background: 'a.muted = a.loop = true;',
    };
    // Each in its own window, because Chrome pauses muted audio in hidden tabs.
    const pages = [];
    for (const [name, code] of Object.entries(setups)) {
      const page = await b.open(b.site(name), '', true);
      pages.push(page);
      await page.eval(code + 'a.play(); 0');
      check(`${name} test audio plays`, await page.until('!a.paused && a.currentTime > 0 && a.playbackRate === 2'));
    }
    const saved = async () => {
      const days = Object.values(await popup.eval(`(async () => ${stored('stats')})()`));
      return Object.assign({}, ...days);
    };
    await sleep(7000);
    const first = await saved();
    await sleep(6000);
    const then = await saved();
    for (const [i, name] of Object.keys(setups).entries()) {
      const state = await pages[i].eval('[a.paused, a.playbackRate, a.currentTime > 20, document.visibilityState].join()');
      check(`${name} audio played throughout (${state})`, state === 'false,2,true,visible');
    }
    check('normal playback counts', then['normal.localhost'] > first['normal.localhost']);
    check('muted playback you chose counts', then['muted.localhost'] > 0);
    check('live streams do not count', !then['live.localhost']);
    check('growing live streams stop counting', (then['growing.localhost'] || 0) <= 5 && then['growing.localhost'] === first['growing.localhost']);
    check('silent background videos do not count', !then['background.localhost']);
    check('all-time total includes old history', await popup.eval(`(async () => { const { stats, total } = await chrome.storage.local.get(['stats', 'total']); return total > 600 && Math.abs(total - sumStats(stats)) < 0.01; })()`));

    await popup.eval(click('#open'));
    check('stats screen shows the total', await popup.until(`/^1[01] min$/.test(${text('total')})`));
    check('stats fit the popup', await popup.eval(`document.getElementById('stats').scrollHeight <= 580`));
    await popup.eval(click('#clear'));
    check('first click only asks', await popup.eval(`(async () => ${text('clear')} === 'Clear everything?' && ${stored('total')} > 600)()`));
    await popup.eval(click('#clear'));
    check('second click clears', await popup.until(`(async () => !((${stored('total')}) > 60))()`) && await popup.until(`${text('total')} === '0 min'`));
  },

  // Streaming players that put their own speed back, like the ones used for series.
  async players(b, check) {
    const popup = await b.popup();
    await popup.eval(seed({ speed: 2 }));
    const open = async (name, code) => {
      const page = await b.open(b.site(name), '', true);
      await page.eval(`document.body.insertAdjacentHTML('beforeend', '<div id="player" style="width:300px;height:200px;background:#ccc"></div><div id="seek" role="slider" aria-valuetext="1:20 of 24:00" class="css-1dbjc4n r-1xcajam" style="width:300px;height:30px;background:#aaa"></div><button id="menu">1.5x</button>'); ${code}; a.play(); 0`);
      await page.until('a.playbackRate === 2');
      await sleep(3200); // past the start
      return page;
    };
    const mouse = async (page, id, hold = 0) => {
      await page.call('Page.bringToFront');
      const [x, y] = await page.eval(`(() => { const r = document.getElementById('${id}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      const at = { x, y, button: 'left', clickCount: 1 };
      await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', ...at });
      await sleep(hold);
      const during = await page.eval('a.playbackRate');
      await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at });
      return during;
    };
    const shared = () => popup.eval(`(async () => ${stored('speed')})()`);

    const seek = await open('seek', 'seek.onclick = () => { a.playbackRate = 1; }');
    await mouse(seek, 'seek'); await sleep(700);
    check('clicking the seek bar keeps the speed', await seek.eval('a.playbackRate === 2') && await shared() === 2);
    await popup.eval(seed({ speed: 2 }));

    const clicks = await open('clicks', 'player.onclick = () => { a.playbackRate = 1; }');
    for (let i = 0; i < 8; i++) { await mouse(clicks, 'player'); await sleep(50); }
    await sleep(1500);
    check('clicking the player many times keeps the speed', await clicks.eval('a.playbackRate === 2'));

    const strict = await open('strict', `a.addEventListener('ratechange', () => { if (a.playbackRate !== 1) a.playbackRate = 1; })`);
    await mouse(strict, 'player'); await sleep(1500);
    check('a player that insists on 1× keeps the speed', await strict.eval('a.playbackRate === 2'));
    for (let i = 1; i <= 3; i++) {
      await strict.eval(`a.src = '/a.wav#' + ${i}; a.playbackRate = 1; a.play(); 0`);
      await sleep(1500);
      check(`episode ${i + 1} keeps the speed`, await strict.eval('!a.paused && a.playbackRate === 2'));
    }
    const fresh = await open('fresh', '');
    await fresh.eval(`a.remove(); window.n = new Audio('/a.wav'); n.defaultPlaybackRate = 1; n.addEventListener('ratechange', () => { if (n.playbackRate !== 1) n.playbackRate = 1; }); n.play(); 0`);
    await sleep(1500);
    check('a new player for the next episode keeps the speed', await fresh.eval('!n.paused && n.playbackRate === 2'));

    const menu = await open('menu', `menu.onclick = () => { a.playbackRate = 1.5; }; player.onpointerdown = () => { window.t = setTimeout(() => { a.playbackRate = 2; }, 500); }; player.onpointerup = () => { clearTimeout(t); a.playbackRate = 1; }`);
    await mouse(menu, 'menu');
    check('the site speed menu still works', await menu.until('a.playbackRate === 1.5') && await popup.until(`(async () => ${stored('speed')} === 1.5)()`));
    await sleep(1200);
    check('hold for 2× still works', await mouse(menu, 'player', 900) === 2);
    check('letting go returns to your speed', await menu.until('a.playbackRate === 1.5'));
  },

  async settings(b, check) {
    const page = await b.open(b.site('video'));
    const popup = await b.popup(b.site('video'));
    await popup.eval(click('#remember'));
    check('a site can be remembered', await popup.until(`!!document.querySelector('[data-site="video.localhost"]')`));
    await popup.eval(click('#open-settings'));
    await popup.eval(change('[data-site="video.localhost"] input', '3'));
    check('its speed can be edited', await page.until('a.playbackRate === 3'));
    const other = await b.open(b.site('other'));
    check('other sites keep the shared speed', await other.until('a.playbackRate === 1 && document.documentElement.dataset.pscSpeed === "1"'));
    await popup.eval(click('[data-site="video.localhost"] button'));
    check('it can be removed', await page.until('a.playbackRate === 1') && await popup.eval(`(async () => !Object.keys(${stored('sites')}).length)()`));

    await popup.eval(change('#preset-inputs input', '3'));
    check('a preset can be changed', await popup.until(`!!document.querySelector('#presets [data-speed="3"]') && !document.querySelector('#presets [data-speed="0.5"]')`));
    await popup.eval(change('#preset-inputs input', '4'));
    check('repeated presets are refused', await popup.eval(`${text('note')}.includes('already a preset') && document.querySelector('#preset-inputs input').value === '3'`));
    await popup.eval(change('#preset-inputs input', ''));
    check('empty presets are refused', await popup.eval(`document.querySelector('#preset-inputs input').value === '3'`));
    await popup.eval(click('#reset-presets'));
    check('presets can be reset', await popup.until(`!!document.querySelector('#presets [data-speed="0.5"]')`));
  },
};

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(groups);
const results = await Promise.all(names.map(async name => {
  const lines = [];
  let failed = 0, browser;
  const check = (label, ok) => { if (!ok) failed++; lines.push(`${ok ? 'PASS' : 'FAIL'}  ${label}`); };
  try {
    browser = await start();
    let timer;
    const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Took longer than 50 seconds')), 50000); });
    await Promise.race([groups[name](browser, check), limit]).finally(() => clearTimeout(timer));
    check('no errors ' + browser.errors.join(' | '), !browser.errors.length);
  } catch (e) { check(e.message, false); }
  await browser?.close();
  console.log(`\n${name}\n${lines.join('\n')}`);
  return failed;
}));
const failed = results.reduce((a, b) => a + b, 0);
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
