// Runs in the page's own world so it can reach players in shadow DOM or not attached to the page.
(() => {
  const seen = new Set();
  const wanted = () => Number(document.documentElement?.dataset.pscSpeed) || 0;
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
  // A speed change is saved only if the viewer just used a speed control. Any other change is the site's.
  let intent = null, pressedAt = 0;
  const speedChoice = path => {
    for (const el of path.slice(0, 4)) {
      if (!(el instanceof Element)) continue;
      if (el.matches('input[type=range], [role=slider]')) {
        const name = el.getAttribute('aria-label') + ' ' + el.getAttribute('aria-valuetext') + ' ' + el.className;
        if (/speed|rate|\d\s*[x×]/i.test(name)) return 'any';
      }
      const text = (el.innerText || el.getAttribute('aria-label') || '').trim();
      if (text.length > 12) continue;
      if (/^normal$/i.test(text)) return 1;
      const menu = el.closest('[role^=menuitem], [role=option], [role=radio]');
      const m = text.match(/^(\d{0,2}(?:\.\d+)?)\s*([x×])?$/i);
      if (m && m[1] && (m[2] || m[1].includes('.') || menu)) return Number(m[1]);
    }
    return null;
  };
  const note = e => {
    if (!e.isTrusted) return;
    let value = null;
    if (e.type === 'keydown' && (e.key === '<' || e.key === '>')) value = 'any';
    else if (e.type !== 'keydown' || e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) value = speedChoice(e.composedPath());
    intent = value === null ? null : { value, at: Date.now() };
  };
  for (const t of ['click', 'pointerup', 'keydown', 'input']) window.addEventListener(t, note, true);
  window.addEventListener('pointerdown', () => { pressedAt = Date.now(); }, true);
  for (const t of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(t, () => { pressedAt = 0; setTimeout(() => seen.forEach(apply), 100); }, true);
  // Leave "hold for 2x" alone while the pointer is held down.
  const holding = m => pressedAt && Date.now() - pressedAt > 300 && m.playbackRate === 2;
  // At most 5 tries in 3 seconds, then leave the player alone until a new episode or a new choice.
  const tries = new WeakMap();
  const release = m => { tries.delete(m); delete m.dataset.pscLocked; };
  const apply = m => {
    const v = wanted();
    if (!v || m.playbackRate === v || holding(m) || m.dataset.pscLocked) return;
    const now = Date.now(), recent = (tries.get(m) || []).filter(t => now - t < 3000);
    if (recent.length >= 5) {
      m.dataset.pscLocked = '1';
      emit('psc-locked');
      return;
    }
    tries.set(m, [...recent, now]);
    try { m.playbackRate = v; } catch {}
  };
  const changed = m => {
    const rate = m.playbackRate;
    const chosen = intent && Date.now() - intent.at < 1000 && (intent.value === 'any' || Math.abs(intent.value - rate) < 0.001);
    if (chosen && wanted() && rate !== wanted() && rate >= 0.1) {
      document.documentElement.dataset.pscSpeed = rate;
      emit('psc-user');
    } else apply(m);
  };
  const track = m => {
    if (!(m instanceof HTMLMediaElement)) return;
    if (!seen.has(m)) {
      seen.add(m);
      m.addEventListener('loadstart', () => { growth.delete(m); release(m); apply(m); });
      m.addEventListener('loadedmetadata', () => apply(m));
      m.addEventListener('playing', () => { apply(m); emit('psc-playing'); });
      m.addEventListener('ratechange', () => changed(m));
    }
    apply(m);
  };
  const walk = root => root.querySelectorAll('*').forEach(el => {
    track(el);
    if (el.shadowRoot) walk(el.shadowRoot);
  });
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    track(this);
    return play.apply(this, args);
  };
  for (const t of ['loadstart', 'loadedmetadata', 'play', 'playing']) document.addEventListener(t, e => track(e.target), true);
  document.addEventListener('psc-speed', () => { walk(document); seen.forEach(m => { release(m); apply(m); }); });

  // Live streams can't be watched ahead of time. Their length is infinite or keeps growing.
  const growth = new WeakMap();
  const isLive = m => {
    const g = growth.get(m) || { length: m.duration, times: 0 };
    if (m.duration > g.length) g.times++;
    g.length = m.duration;
    growth.set(m, g);
    return m.duration === Infinity || g.times >= 3;
  };
  const isBackground = m => (m.muted || !m.volume) && (m.loop || m.autoplay);

  // Time saved: each real second at rate r saves (r - 1) seconds. Clips under 30s are ignored.
  let last = performance.now(), saved = 0, ticks = 0;
  setInterval(() => {
    const now = performance.now(), gap = Math.min(2, (now - last) / 1000);
    last = now;
    seen.forEach(apply);
    let rate = 1;
    seen.forEach(m => {
      const live = isLive(m);
      if (!m.paused && !m.ended && !m.seeking && m.readyState > 2 && m.duration >= 30 && !live && !isBackground(m)) rate = Math.max(rate, m.playbackRate);
    });
    saved += (rate - 1) * gap;
    if (++ticks % 5 === 0 && saved > 0) { emit('psc-saved', saved); saved = 0; }
  }, 1000);
})();
