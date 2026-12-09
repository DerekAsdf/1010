/* 1010 核心邏輯模組：不含任何畫面程式 */
(function (root) {
  'use strict';

  function rect(h, w) {
    const cells = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) cells.push([r, c]);
    return cells;
  }

  // 19 種形狀（不能旋轉，橫豎各算一種）
  const DEFS = [
    { group: '單格', name: '1×1', cells: rect(1, 1) },
    { group: '直條', name: '橫 1×2', cells: rect(1, 2) },
    { group: '直條', name: '橫 1×3', cells: rect(1, 3) },
    { group: '直條', name: '橫 1×4', cells: rect(1, 4) },
    { group: '直條', name: '橫 1×5', cells: rect(1, 5) },
    { group: '直條', name: '豎 2×1', cells: rect(2, 1) },
    { group: '直條', name: '豎 3×1', cells: rect(3, 1) },
    { group: '直條', name: '豎 4×1', cells: rect(4, 1) },
    { group: '直條', name: '豎 5×1', cells: rect(5, 1) },
    { group: '正方形', name: '2×2', cells: rect(2, 2) },
    { group: '大正方形', name: '3×3', cells: rect(3, 3) },
    { group: '小 L', name: '缺右下', cells: [[0, 0], [0, 1], [1, 0]] },
    { group: '小 L', name: '缺左下', cells: [[0, 0], [0, 1], [1, 1]] },
    { group: '小 L', name: '缺右上', cells: [[0, 0], [1, 0], [1, 1]] },
    { group: '小 L', name: '缺左上', cells: [[0, 1], [1, 0], [1, 1]] },
    { group: '大 L', name: '角在左上', cells: [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]] },
    { group: '大 L', name: '角在右上', cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
    { group: '大 L', name: '角在左下', cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] },
    { group: '大 L', name: '角在右下', cells: [[0, 2], [1, 2], [2, 0], [2, 1], [2, 2]] },
  ];

  // 亮色系：19 個色相平均分布，並交錯排列讓相鄰形狀顏色差異大
  function hsl2hex(h, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    const hex = x => Math.round(x * 255).toString(16).padStart(2, '0');
    return '#' + hex(f(0)) + hex(f(8)) + hex(f(4));
  }

  const SHAPES = DEFS.map((d, i) => {
    const h = Math.max(...d.cells.map(c => c[0])) + 1;
    const w = Math.max(...d.cells.map(c => c[1])) + 1;
    const hue = ((i * 7) % 19) * (360 / 19) + 8;
    const rowMasks = new Array(h).fill(0); // 每一列的位元遮罩（給求解器用）
    for (const [r, c] of d.cells) rowMasks[r] |= 1 << c;
    return Object.freeze({
      id: i, group: d.group, name: d.name, cells: d.cells, w, h, rowMasks,
      size: d.cells.length, color: hsl2hex(hue, 92, 60),
    });
  });

  // ---------- 求解器 ----------
  // 判斷能否以「某種順序與位置」把 ids 裡的方塊全部放進棋盤（會考慮放置後的消除）。
  // rows：每列一個 N 位元整數，1 = 已佔用。
  // 搜尋量超過 budget 時視為「可以」，避免誤判結束。
  const BUDGET_HIT = {};
  function canPlaceAll(rows, n, ids, budget = 300000) {
    const full = (1 << n) - 1;
    const order = ids.slice().sort((a, b) => SHAPES[b].size - SHAPES[a].size);
    const memo = new Set();
    let nodes = 0;

    // last：上一步放的方塊索引，且那一步「沒有消除」；否則為 -1。
    // 兩個連續且都沒有消除的放置互換順序結果相同，所以這種情況只搜尋索引遞增的順序。
    function dfs(cur, remain, last) {
      if (remain === 0) return true;
      if (++nodes > budget) throw BUDGET_HIT;
      const key = remain + ':' + last + ':' + cur.join(',');
      if (memo.has(key)) return false;
      const tried = new Set();
      for (let i = 0; i < order.length; i++) {
        if (!(remain & (1 << i))) continue;
        const id = order[i];
        const tk = id * 2 + (i < last ? 1 : 0);
        if (tried.has(tk)) continue; // 相同形狀（在 last 同一側）只試一次
        tried.add(tk);
        const s = SHAPES[id];
        for (let r = 0; r <= n - s.h; r++) {
          for (let c = 0; c <= n - s.w; c++) {
            let ok = true;
            for (let k = 0; k < s.h && ok; k++) ok = (cur[r + k] & (s.rowMasks[k] << c)) === 0;
            if (!ok) continue;
            const next = cur.slice();
            for (let k = 0; k < s.h; k++) next[r + k] |= s.rowMasks[k] << c;
            let colFull = full, rowFull = false;
            for (let k = 0; k < n; k++) { colFull &= next[k]; if (next[k] === full) rowFull = true; }
            const cleared = rowFull || colFull !== 0;
            if (!cleared && i < last) continue; // 可以換成遞增順序，不必重複搜尋
            if (cleared) for (let k = 0; k < n; k++) next[k] = next[k] === full ? 0 : next[k] & ~colFull;
            if (dfs(next, remain & ~(1 << i), cleared ? -1 : i)) return true;
          }
        }
      }
      memo.add(key);
      return false;
    }

    try {
      return dfs(rows, (1 << order.length) - 1, -1);
    } catch (e) {
      if (e === BUDGET_HIT) return true;
      throw e;
    }
  }

  const SHAPE_COUNT = SHAPES.length;
  const DEFAULT_WEIGHTS = Object.freeze(new Array(SHAPE_COUNT).fill(1));

  function scoreForLines(L) {
    return L > 0 ? 10 * L + 3 * (L - 1) : 0;
  }

  // 權重須為長度 19、每個 0~10 的整數，且總和 > 0
  function isValidWeights(w) {
    if (!Array.isArray(w) || w.length !== SHAPE_COUNT) return false;
    let sum = 0;
    for (const x of w) {
      if (!Number.isInteger(x) || x < 0 || x > 10) return false;
      sum += x;
    }
    return sum > 0;
  }

  class Game {
    constructor(n, k, opts = {}) {
      if (!(n >= 6 && n <= 12)) throw new Error('N 必須在 6 到 12 之間');
      if (!(k >= 3 && k <= 6)) throw new Error('K 必須在 3 到 6 之間');
      this.n = n;
      this.k = k;
      this.rng = opts.rng || Math.random;
      this.weights = isValidWeights(opts.weights) ? opts.weights.slice() : DEFAULT_WEIGHTS.slice();
      this.board = new Array(n * n).fill(-1); // -1 = 空格，否則為形狀 id（保留原顏色）
      this.tray = new Array(k).fill(null);
      this.score = 0;
      this.over = false;
      this.history = []; // 本批方塊的放置紀錄（回朔用），補充新方塊時清空
      if (opts.autoRefill !== false) this.refill();
    }

    shapeOf(piece) {
      return typeof piece === 'number' ? SHAPES[piece] : piece;
    }

    get(r, c) {
      return this.board[r * this.n + c];
    }

    set(r, c, v) {
      this.board[r * this.n + c] = v;
    }

    canPlace(piece, row, col) {
      const s = this.shapeOf(piece);
      if (!s) return false;
      const n = this.n;
      for (const [dr, dc] of s.cells) {
        const r = row + dr, c = col + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) return false;
        if (this.board[r * n + c] !== -1) return false;
      }
      return true;
    }

    // 若在此放下，會完成哪些行列（給畫面預覽用）
    wouldClear(piece, row, col) {
      const s = this.shapeOf(piece);
      if (!this.canPlace(s, row, col)) return { rows: [], cols: [] };
      const n = this.n;
      const filled = new Set(s.cells.map(([dr, dc]) => (row + dr) * n + (col + dc)));
      const full = i => this.board[i] !== -1 || filled.has(i);
      const rows = [], cols = [];
      for (let r = 0; r < n; r++) {
        let ok = true;
        for (let c = 0; c < n && ok; c++) ok = full(r * n + c);
        if (ok) rows.push(r);
      }
      for (let c = 0; c < n; c++) {
        let ok = true;
        for (let r = 0; r < n && ok; r++) ok = full(r * n + c);
        if (ok) cols.push(c);
      }
      return { rows, cols };
    }

    // 放置方塊；不合法回傳 null。回傳得分與消除的行列
    place(piece, row, col) {
      const s = this.shapeOf(piece);
      if (!this.canPlace(s, row, col)) return null;
      const n = this.n;
      for (const [dr, dc] of s.cells) this.set(row + dr, col + dc, s.id);

      const rows = [], cols = [];
      for (let r = 0; r < n; r++) {
        let ok = true;
        for (let c = 0; c < n && ok; c++) ok = this.get(r, c) !== -1;
        if (ok) rows.push(r);
      }
      for (let c = 0; c < n; c++) {
        let ok = true;
        for (let r = 0; r < n && ok; r++) ok = this.get(r, c) !== -1;
        if (ok) cols.push(c);
      }

      const cleared = [];
      const mark = new Set();
      const take = (r, c) => {
        const i = r * n + c;
        if (mark.has(i)) return;
        mark.add(i);
        cleared.push({ r, c, id: this.board[i] });
      };
      for (const r of rows) for (let c = 0; c < n; c++) take(r, c);
      for (const c of cols) for (let r = 0; r < n; r++) take(r, c);
      for (const { r, c } of cleared) this.set(r, c, -1);

      const lines = rows.length + cols.length;
      const points = s.size + scoreForLines(lines);
      this.score += points;
      return { points, placed: s.size, lines, rows, cols, cleared };
    }

    // 依權重抽一個形狀 id
    pick(weights) {
      const w = isValidWeights(weights) ? weights : this.weights;
      const total = w.reduce((a, b) => a + b, 0);
      let x = this.rng() * total;
      for (let i = 0; i < SHAPE_COUNT; i++) {
        if (w[i] <= 0) continue;
        x -= w[i];
        if (x < 0) return i;
      }
      for (let i = SHAPE_COUNT - 1; i >= 0; i--) if (w[i] > 0) return i;
      return 0;
    }

    // 一次補滿 K 塊；此時判斷是否「無論怎麼放都會有剩下的方塊」，是的話遊戲結束
    refill(weights) {
      if (isValidWeights(weights)) this.weights = weights.slice();
      for (let i = 0; i < this.k; i++) this.tray[i] = this.pick();
      this.history = [];
      this.over = !this.canFinishTray();
      return this.tray.slice();
    }

    // 棋盤轉成每列一個位元整數
    rows() {
      const n = this.n, rows = new Array(n).fill(0);
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
          if (this.board[r * n + c] !== -1) rows[r] |= 1 << c;
      return rows;
    }

    // 待放區剩下的方塊能否以某種順序全部放完
    canFinishTray(budget) {
      const ids = this.tray.filter(t => t !== null);
      return canPlaceAll(this.rows(), this.n, ids, budget);
    }

    // 保險：補充時的檢查若因搜尋量上限而誤判「放得完」，玩家會在本批卡住、只能一直回朔。
    // 卡住時從本批開頭以更大的上限重新確認；確定放不完就回到本批開頭並結束遊戲。
    confirmStuck(budget = 5000000) {
      if (this.over || this.history.length === 0 || this.hasMove()) return false;
      const start = this.history[0];
      const t = new Game(this.n, this.k, { autoRefill: false });
      t.board = start.board;
      t.tray = start.tray;
      if (t.canFinishTray(budget)) return false;
      this.board = start.board;
      this.tray = start.tray;
      this.score = start.score;
      this.history = [];
      this.over = true;
      return true;
    }

    canUndo() {
      return !this.over && this.history.length > 0;
    }

    // 回朔一步（最多回到本批剛補充完的狀態）
    undo() {
      if (!this.canUndo()) return false;
      const h = this.history.pop();
      this.board = h.board;
      this.tray = h.tray;
      this.score = h.score;
      return true;
    }

    // 待放區剩下的方塊是否至少有一塊能放進棋盤（嘗試所有位置）
    hasMove() {
      for (const id of this.tray) {
        if (id === null) continue;
        if (this.canPlaceAnywhere(id)) return true;
      }
      return false;
    }

    canPlaceAnywhere(piece) {
      const s = this.shapeOf(piece);
      for (let r = 0; r <= this.n - s.h; r++)
        for (let c = 0; c <= this.n - s.w; c++)
          if (this.canPlace(s, r, c)) return true;
      return false;
    }

    // 從待放區第 slot 塊放到 (row, col)；全部放完自動補 K 塊並判斷是否結束。
    // 本批中途卡住（剩下的都放不下）不算結束，玩家可以回朔；res.stuck 標示這種情況。
    playFromTray(slot, row, col) {
      if (this.over) return null;
      const id = this.tray[slot];
      if (id === null || id === undefined) return null;
      const snap = { board: this.board.slice(), tray: this.tray.slice(), score: this.score };
      const res = this.place(id, row, col);
      if (!res) return null;
      this.history.push(snap);
      this.tray[slot] = null;
      res.refilled = false;
      if (this.tray.every(t => t === null)) {
        this.refill();
        res.refilled = true;
      }
      res.over = this.over;
      res.stuck = !this.over && !this.hasMove();
      return res;
    }
  }

  const api = { SHAPES, SHAPE_COUNT, DEFAULT_WEIGHTS, scoreForLines, isValidWeights, canPlaceAll, Game };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Game1010 = api;
})(typeof self !== 'undefined' ? self : this);
