/* 1010 畫面、輸入、主畫面/暫停/結算/機率頁 */
(function () {
  'use strict';
  const G = window.Game1010;
  const SH = G.SHAPES;
  const $ = id => document.getElementById(id);

  // ---------- 儲存 ----------
  const store = {
    get(key, def) {
      try { const v = localStorage.getItem(key); return v == null ? def : JSON.parse(v); }
      catch (e) { return def; }
    },
    set(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 忽略 */ } },
  };
  const KEY_SETTINGS = '1010.settings';
  const KEY_WEIGHTS = '1010.weights';
  const hiKey = (n, k) => `1010.hi.${n}x${k}`;
  const getHi = (n, k) => { const v = store.get(hiKey(n, k), 0); return Number.isFinite(v) ? v : 0; };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const saved = store.get(KEY_SETTINGS, {}) || {};
  let N = clamp(Number.isInteger(saved.n) ? saved.n : 10, 6, 12);
  let K = clamp(Number.isInteger(saved.k) ? saved.k : 3, 3, 6);
  let weights = store.get(KEY_WEIGHTS, null);
  if (!G.isValidWeights(weights)) weights = G.DEFAULT_WEIGHTS.slice();

  // ---------- 畫面切換 ----------
  let current = 'home';
  function show(id) {
    current = id;
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  }
  const ov = (id, on) => $(id).classList.toggle('show', on);

  // ---------- 主畫面 ----------
  function renderHome() {
    $('nVal').textContent = `${N}×${N}`;
    $('kVal').textContent = K;
    $('nMinus').disabled = N <= 6;
    $('nPlus').disabled = N >= 12;
    $('kMinus').disabled = K <= 3;
    $('kPlus').disabled = K >= 6;
    $('homeBest').textContent = getHi(N, K);
  }
  function changeSetting(dn, dk) {
    N = clamp(N + dn, 6, 12);
    K = clamp(K + dk, 3, 6);
    store.set(KEY_SETTINGS, { n: N, k: K });
    renderHome();
  }
  $('nMinus').onclick = () => changeSetting(-1, 0);
  $('nPlus').onclick = () => changeSetting(1, 0);
  $('kMinus').onclick = () => changeSetting(0, -1);
  $('kPlus').onclick = () => changeSetting(0, 1);
  $('startBtn').onclick = () => startGame();
  $('probBtn').onclick = () => { renderProb(); show('prob'); };

  function goHome() {
    ['pauseOv', 'resultOv'].forEach(id => ov(id, false));
    state = 'idle';
    renderHome();
    show('home');
  }

  // ---------- 方塊機率頁 ----------
  const PRESETS = {
    equal: () => SH.map(() => 1),
    // 格數越少權重越高
    easy: () => SH.map(s => ({ 1: 6, 2: 5, 3: 4, 4: 3, 5: 2, 9: 1 })[s.size]),
    // 格數越多權重越高
    hard: () => SH.map(s => ({ 1: 1, 2: 1, 3: 2, 4: 3, 5: 4, 9: 5 })[s.size]),
    nobig: () => SH.map(s => (s.size === 9 ? 0 : 1)),
  };
  const probCards = [];
  let toastTimer = 0;

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 1600);
  }

  function drawShapePreview(canvas, s) {
    const dpr = window.devicePixelRatio || 1;
    const size = 50;
    canvas.width = size * dpr; canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cs = Math.min(13, (size - 4) / Math.max(s.w, s.h));
    const ox = (size - s.w * cs) / 2, oy = (size - s.h * cs) / 2;
    for (const [r, c] of s.cells) drawBlock(ctx, ox + c * cs, oy + r * cs, cs, s.color);
  }

  function buildProb() {
    const list = $('probList');
    list.innerHTML = '';
    const groups = [];
    for (const s of SH) {
      let g = groups.find(x => x.name === s.group);
      if (!g) groups.push(g = { name: s.group, items: [] });
      g.items.push(s);
    }
    for (const g of groups) {
      const title = document.createElement('div');
      title.className = 'group-title';
      title.innerHTML = `<span>${g.name}</span><span class="gsum"></span>`;
      g.sumEl = title.querySelector('.gsum');
      list.appendChild(title);
      const cards = document.createElement('div');
      cards.className = 'cards';
      for (const s of g.items) {
        const card = document.createElement('div');
        card.className = 'pcard';
        card.innerHTML =
          `<canvas></canvas><div class="pinfo"><div class="pname">${s.name}</div>` +
          `<div class="pctl"><button class="minus" aria-label="減少">−</button><span class="w"></span>` +
          `<button class="plus" aria-label="增加">+</button></div>` +
          `<div class="bar"><i style="background:${s.color}"></i></div><div class="pct"></div></div>`;
        drawShapePreview(card.querySelector('canvas'), s);
        card.querySelector('.minus').onclick = () => setWeight(s.id, weights[s.id] - 1);
        card.querySelector('.plus').onclick = () => setWeight(s.id, weights[s.id] + 1);
        probCards[s.id] = {
          card, w: card.querySelector('.w'), bar: card.querySelector('.bar i'),
          pct: card.querySelector('.pct'), minus: card.querySelector('.minus'), plus: card.querySelector('.plus'),
        };
        cards.appendChild(card);
      }
      list.appendChild(cards);
    }
    buildProb.groups = groups;
  }

  function setWeight(id, v) {
    v = clamp(v, 0, 10);
    if (v === weights[id]) return;
    const next = weights.slice();
    next[id] = v;
    if (!next.some(x => x > 0)) { toast('至少要有一種形狀的權重大於 0'); return; }
    weights = next;
    store.set(KEY_WEIGHTS, weights);
    renderProb();
  }

  function renderProb() {
    if (!probCards.length) buildProb();
    const total = weights.reduce((a, b) => a + b, 0);
    const maxW = Math.max(...weights);
    $('probTotal').textContent = total;
    SH.forEach((s, i) => {
      const p = probCards[i];
      const pct = (weights[i] / total) * 100;
      p.w.textContent = weights[i];
      p.pct.textContent = pct.toFixed(1) + '%';
      p.bar.style.width = (maxW ? (pct / ((maxW / total) * 100)) * 100 : 0) + '%';
      p.card.classList.toggle('zero', weights[i] === 0);
      p.minus.disabled = weights[i] <= 0;
      p.plus.disabled = weights[i] >= 10;
    });
    for (const g of buildProb.groups) {
      const sum = g.items.reduce((a, s) => a + weights[s.id], 0);
      g.sumEl.textContent = `合計 ${((sum / total) * 100).toFixed(1)}%`;
    }
  }

  document.querySelectorAll('[data-preset]').forEach(b => {
    b.onclick = () => {
      weights = PRESETS[b.dataset.preset]();
      store.set(KEY_WEIGHTS, weights);
      renderProb();
      toast(`已套用「${b.textContent}」`);
    };
  });
  $('probBack').onclick = () => { renderHome(); show('home'); };

  // ---------- 遊戲 ----------
  const cv = $('cv');
  const ctx = cv.getContext('2d');
  let game = null;
  let state = 'idle'; // idle | play | paused | over | done
  let hi = 0;
  let stuck = false;  // 本批中途卡住（剩下的都放不下），需要回朔
  let L = null;       // 版面
  let drag = null;    // { slot, id, x, y, offset, pointerId, preview }
  let returns = [];   // 彈回動畫
  let flashes = [];   // 消除閃爍
  let pops = [];      // 得分飄字
  let overAt = 0;
  let raf = 0;

  const COLORS = { boardBg: '#686b70', empty: '#75787d', red: 'rgba(255,55,55,0.6)' };
  const FLASH_MS = 200, RETURN_MS = 160;

  function startGame() {
    ['pauseOv', 'resultOv'].forEach(id => ov(id, false));
    game = new G.Game(N, K, { weights });
    hi = getHi(N, K);
    drag = null; returns = []; flashes = []; pops = [];
    state = game.over ? 'over' : 'play';
    overAt = performance.now();
    show('game');
    layout();
    updateHud();
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function updateHud() {
    $('score').textContent = game.score;
    $('best').textContent = Math.max(hi, game.score);
    stuck = !game.over && !game.hasMove();
    const undoBtn = $('undoBtn');
    undoBtn.disabled = state !== 'play' || !game.canUndo();
    undoBtn.classList.toggle('pulse', stuck && !undoBtn.disabled);
  }

  function layout() {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const pad = 12;
    // 棋盤寬度與 N 無關；下方保留約 0.42 倍棋盤高度給待放區
    const boardW = Math.min(w - pad * 2, (h - pad * 3) / 1.42, 560);
    const cell = boardW / N;
    const bx = (w - boardW) / 2;
    // 整體（棋盤 + 待放區）在剩餘空間中略偏上置中
    const block = boardW * 1.45 + pad * 1.5;
    const by = pad + Math.max(0, (h - pad * 2 - block) * 0.35);
    const trayY = by + boardW + pad * 1.5;
    const trayH = Math.max(40, Math.min(h - trayY - pad, boardW * 0.45));
    const trayX = Math.max(pad, (w - Math.max(boardW, Math.min(w - pad * 2, 560))) / 2);
    const trayW = w - trayX * 2;
    L = { w, h, dpr, cell, bx, by, boardW, trayY, trayH, trayX, trayW, slotW: trayW / K };
  }

  // 待放區第 i 塊的位置與縮放（大方塊以較小比例顯示）
  function trayGeom(i, id) {
    const s = SH[id];
    const tc = Math.min(L.cell * 0.62, (L.slotW * 0.84) / s.w, (L.trayH * 0.84) / s.h);
    const cx = L.trayX + L.slotW * (i + 0.5);
    const cy = L.trayY + L.trayH / 2;
    return { x: cx - (s.w * tc) / 2, y: cy - (s.h * tc) / 2, s: tc };
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawBlock(c, x, y, size, color, alpha, flat) {
    const g = Math.max(1, size * 0.06);
    const r = size * 0.18;
    c.globalAlpha = alpha == null ? 1 : alpha;
    c.fillStyle = color;
    roundRect(c, x + g, y + g, size - 2 * g, size - 2 * g, r);
    c.fill();
    if (flat) { c.globalAlpha = 1; return; }
    // 上緣一點亮光
    c.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(c, x + g, y + g, size - 2 * g, (size - 2 * g) * 0.35, r);
    c.fill();
    c.globalAlpha = 1;
  }

  function drawPiece(c, id, x, y, size, alpha) {
    const s = SH[id];
    for (const [r, q] of s.cells) drawBlock(c, x + q * size, y + r * size, size, s.color, alpha);
  }

  // 拖曳中方塊左上角（方塊在手指上方約 1.5 格）
  function dragPos(d) {
    const s = SH[d.id];
    return {
      x: d.x - (s.w * L.cell) / 2,
      y: d.y - d.offset * L.cell - s.h * L.cell,
    };
  }

  function computePreview(d) {
    const s = SH[d.id];
    const p = dragPos(d);
    const col = Math.round((p.x - L.bx) / L.cell);
    const row = Math.round((p.y - L.by) / L.cell);
    const touches = row + s.h > 0 && row < N && col + s.w > 0 && col < N;
    if (!touches) return null;
    const ok = game.canPlace(d.id, row, col);
    return { row, col, ok, clear: ok ? game.wouldClear(d.id, row, col) : null };
  }

  function frame(t) {
    raf = 0;
    if (current !== 'game' || !game) return;
    draw(t);
    if (state === 'over' && t - overAt > FLASH_MS + 1000) finishGame();
    raf = requestAnimationFrame(frame);
  }

  function draw(t) {
    if (!L) layout();
    if (!L) return;
    const { cell, bx, by, boardW } = L;
    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    ctx.clearRect(0, 0, L.w, L.h);

    // 棋盤
    ctx.fillStyle = COLORS.boardBg;
    roundRect(ctx, bx - 5, by - 5, boardW + 10, boardW + 10, 12);
    ctx.fill();

    const pv = drag && drag.preview;
    const hlRows = new Set(pv && pv.clear ? pv.clear.rows : []);
    const hlCols = new Set(pv && pv.clear ? pv.clear.cols : []);
    const hlColor = drag ? SH[drag.id].color : null;

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const id = game.get(r, c);
        const x = bx + c * cell, y = by + r * cell;
        if (id < 0) {
          drawBlock(ctx, x, y, cell, COLORS.empty, 1, true);
        } else if (hlRows.has(r) || hlCols.has(c)) {
          drawBlock(ctx, x, y, cell, hlColor); // 即將消除的行列用拖曳方塊的顏色預告
        } else {
          drawBlock(ctx, x, y, cell, SH[id].color);
        }
      }
    }

    // 預計落點（半透明；不能放為紅色）
    if (pv) {
      const s = SH[drag.id];
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, by, boardW, boardW);
      ctx.clip();
      for (const [dr, dc] of s.cells) {
        const r = pv.row + dr, c = pv.col + dc;
        if (r < 0 || c < 0 || r >= N || c >= N) continue;
        const x = bx + c * cell, y = by + r * cell;
        if (pv.ok) drawBlock(ctx, x, y, cell, s.color, 0.5);
        else drawBlock(ctx, x, y, cell, COLORS.red, 1, true);
      }
      ctx.restore();
    }

    // 消除閃爍（約 0.2 秒）
    flashes = flashes.filter(f => t - f.t0 < FLASH_MS);
    for (const f of flashes) {
      const e = (t - f.t0) / FLASH_MS;
      const on = Math.floor(e * 4) % 2 === 0;
      const size = cell * (1 - e * 0.5);
      const x = bx + f.c * cell + (cell - size) / 2, y = by + f.r * cell + (cell - size) / 2;
      drawBlock(ctx, x, y, size, on ? '#ffffff' : SH[f.id].color, 1 - e * 0.6);
    }

    // 待放區
    returns = returns.filter(a => t - a.t0 < RETURN_MS);
    const busy = new Set(returns.map(a => a.slot));
    if (drag) busy.add(drag.slot);
    for (let i = 0; i < K; i++) {
      const id = game.tray[i];
      if (id === null || busy.has(i)) continue;
      const g = trayGeom(i, id);
      const fits = game.canPlaceAnywhere(id);
      drawPiece(ctx, id, g.x, g.y, g.s, fits ? 1 : 0.35);
    }
    for (const a of returns) {
      const e = easeOut((t - a.t0) / RETURN_MS);
      const g = trayGeom(a.slot, a.id);
      drawPiece(ctx, a.id, lerp(a.x, g.x, e), lerp(a.y, g.y, e), lerp(a.s, g.s, e));
    }

    // 拖曳中方塊（與棋盤格子同大）
    if (drag) {
      const p = dragPos(drag);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      drawPiece(ctx, drag.id, p.x, p.y, cell);
      ctx.restore();
    }

    // 得分飄字
    pops = pops.filter(p => t - p.t0 < 800);
    for (const p of pops) {
      const e = (t - p.t0) / 800;
      ctx.globalAlpha = 1 - e;
      ctx.fillStyle = '#fff';
      ctx.font = `800 ${Math.round(cell * 0.9)}px -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.strokeText(p.text, p.x, p.y - e * cell * 1.2);
      ctx.fillText(p.text, p.x, p.y - e * cell * 1.2);
      ctx.globalAlpha = 1;
    }

    // 本批中途卡住：提示回朔
    if (stuck && state === 'play') {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const tw = Math.min(L.w - 24, 300), th = 40;
      const tx = (L.w - tw) / 2, ty = L.trayY + L.trayH - th / 2 - 4;
      roundRect(ctx, tx, ty, tw, th, 12);
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.font = '700 17px -apple-system, "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('放不下了！請按 ↶ 回朔', L.w / 2, ty + th / 2);
    }

    // GAME OVER
    if (state === 'over' && t - overAt > FLASH_MS) {
      const e = Math.min(1, (t - overAt - FLASH_MS) / 250);
      ctx.globalAlpha = e;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      roundRect(ctx, bx - 5, by - 5, boardW + 10, boardW + 10, 12);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(boardW * 0.13)}px -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GAME OVER', bx + boardW / 2, by + boardW / 2);
      ctx.globalAlpha = 1;
    }
  }

  const lerp = (a, b, e) => a + (b - a) * e;
  const easeOut = e => 1 - Math.pow(1 - Math.min(1, e), 3);

  // ---------- 拖曳輸入（Pointer Events） ----------
  function localXY(e) {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  cv.addEventListener('pointerdown', e => {
    if (state !== 'play' || drag || !L) return;
    const { x, y } = localXY(e);
    if (y < L.trayY - L.cell * 0.5 || x < L.trayX || x > L.trayX + L.trayW) return;
    const slot = Math.floor((x - L.trayX) / L.slotW);
    if (slot < 0 || slot >= K) return;
    const id = game.tray[slot];
    if (id === null || returns.some(a => a.slot === slot)) return;
    e.preventDefault();
    const offset = e.pointerType === 'mouse' ? 0.6 : 1.5;
    drag = { slot, id, x, y, offset, pointerId: e.pointerId, preview: null };
    drag.preview = computePreview(drag);
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
  });

  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    const { x, y } = localXY(e);
    drag.x = x; drag.y = y;
    drag.preview = computePreview(drag);
  });

  function cancelDrag() {
    if (!drag) return;
    const p = dragPos(drag);
    returns.push({ slot: drag.slot, id: drag.id, x: p.x, y: p.y, s: L.cell, t0: performance.now() });
    drag = null;
  }

  cv.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { x, y } = localXY(e);
    drag.x = x; drag.y = y;
    const pv = computePreview(drag);
    if (state === 'play' && pv && pv.ok) {
      const d = drag;
      drag = null;
      const res = game.playFromTray(d.slot, pv.row, pv.col);
      if (res) { onPlaced(res, d, pv); return; }
      drag = d;
    }
    cancelDrag();
  });
  cv.addEventListener('pointercancel', e => {
    if (drag && e.pointerId === drag.pointerId) cancelDrag();
  });
  // iOS 保險：阻止畫布上的預設觸控行為
  cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  cv.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  function onPlaced(res, d, pv) {
    const now = performance.now();
    for (const c of res.cleared) flashes.push({ r: c.r, c: c.c, id: c.id, t0: now });
    const s = SH[d.id];
    pops.push({
      text: '+' + res.points,
      x: L.bx + (pv.col + s.w / 2) * L.cell,
      y: L.by + (pv.row + s.h / 2) * L.cell,
      t0: now,
    });
    if (res.over) {
      state = 'over';
      overAt = now;
    } else if (res.stuck && game.confirmStuck()) {
      // 本批其實怎麼放都放不完：回到本批開頭並結束
      flashes = []; pops = [];
      state = 'over';
      overAt = now - FLASH_MS;
    }
    updateHud();
  }

  function finishGame() {
    if (state !== 'over') return;
    state = 'done';
    const score = game.score;
    const isNew = score > hi;
    if (isNew) { hi = score; store.set(hiKey(N, K), score); }
    $('resScore').textContent = score;
    $('resBest').textContent = hi;
    $('resCfg').textContent = `${N}×${N}・${K} 塊`;
    $('newRec').classList.toggle('show', isNew);
    ov('resultOv', true);
  }

  // ---------- 回朔 ----------
  function undo() {
    if (state !== 'play' || !game.canUndo()) return;
    drag = null;
    returns = []; flashes = []; pops = [];
    game.undo();
    updateHud();
  }

  // ---------- 暫停 ----------
  function pause() {
    if (state !== 'play') return;
    cancelDrag();
    state = 'paused';
    ov('pauseOv', true);
    updateHud();
  }
  function resume() {
    if (state !== 'paused') return;
    ov('pauseOv', false);
    state = 'play';
    updateHud();
  }

  $('undoBtn').onclick = undo;
  $('pauseBtn').onclick = pause;
  $('resumeBtn').onclick = resume;
  $('restartBtn').onclick = () => startGame();
  $('homeBtn').onclick = goHome;          // 中途離開不計入高分
  $('againBtn').onclick = () => startGame();
  $('resHomeBtn').onclick = goHome;

  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('resize', () => { if (current === 'game') layout(); });

  // ---------- 啟動 ----------
  renderHome();
  show('home');

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
