// Starts a temporary Chrome with the extension loaded, plus a small site with an audio player.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EXTENSION = fileURLToPath(new URL('../extension', import.meta.url));
const CHROME = process.env.CHROME_PATH || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);

export const sleep = ms => new Promise(r => setTimeout(r, ms));

function silence(seconds) {
  const rate = 3000, size = rate * seconds, wav = Buffer.alloc(44 + size, 128);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + size, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34);
  wav.write('data', 36); wav.writeUInt32LE(size, 40);
  return wav;
}

export async function start({ seconds = 120 } = {}) {
  if (!CHROME) throw new Error('Chrome not found. Set CHROME_PATH.');
  const wav = silence(seconds);
  const server = http.createServer((req, res) => {
    const audio = req.url === '/a.wav';
    res.setHeader('content-type', audio ? 'audio/wav' : 'text/html');
    res.end(audio ? wav : '<!doctype html><body><audio id="a" src="/a.wav" controls></audio>');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const site = name => `http://${name}.localhost:${server.address().port}/`;

  const profile = mkdtempSync(path.join(os.tmpdir(), 'speed-control-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
    '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required',
    '--user-data-dir=' + profile, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const exited = new Promise(r => chrome.on('exit', r));

  let id = 0, buffer = '';
  const calls = new Map(), errors = [];
  chrome.stdio[3].on('error', () => {});
  chrome.stdio[4].on('data', chunk => {
    buffer += chunk;
    for (let end; (end = buffer.indexOf('\0')) >= 0; buffer = buffer.slice(end + 1)) {
      const msg = JSON.parse(buffer.slice(0, end));
      if (msg.id) {
        const [resolve, reject] = calls.get(msg.id);
        calls.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        errors.push(d.exception?.description || d.text);
      }
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    calls.set(++id, [resolve, reject]);
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
  exited.then(() => calls.forEach(([, reject]) => reject(new Error('Chrome closed'))));

  async function open(url, setup, newWindow = false) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    await call('Runtime.enable');
    await call('Page.enable');
    if (setup) await call('Page.addScriptToEvaluateOnNewDocument', { source: setup });
    await call('Page.navigate', { url });
    const page = {
      call,
      async eval(expression) {
        const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      async key(letter) {
        await call('Page.bringToFront');
        const key = { key: letter.toLowerCase(), code: 'Key' + letter.toUpperCase(), windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0) };
        await call('Input.dispatchKeyEvent', { type: 'keyDown', text: key.key, ...key });
        await call('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
      },
      // Waits until the expression is true, or gives up after 10 seconds.
      async until(expression) {
        for (const stop = Date.now() + 10000; Date.now() < stop; await sleep(100)) {
          if (await page.eval(expression).catch(() => false)) return true;
        }
        return false;
      },
    };
    await page.until(`location.href !== 'about:blank' && document.readyState === 'complete'`);
    return page;
  }

  const { id: extension } = await send('Extensions.loadUnpacked', { path: EXTENSION });
  return {
    open, site, errors,
    // Opens the popup in a tab, acting on the tab whose address starts with `url`.
    popup: async (url = 'none:', shownUrl) => {
      const page = await open(`chrome-extension://${extension}/popup/popup.html`, `{
        const query = chrome.tabs.query.bind(chrome.tabs);
        chrome.tabs.query = async q => !q.active ? query(q) : (await query({}))
          .filter(t => t.url?.startsWith(${JSON.stringify(url)}))
          .map(t => ({ ...t, url: ${JSON.stringify(shownUrl || '')} || t.url }));
      }`);
      await page.until(`document.documentElement.classList.contains('ready')`);
      return page;
    },
    async close() {
      chrome.kill();
      await exited;
      server.closeAllConnections();
      server.close();
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
    },
  };
}
