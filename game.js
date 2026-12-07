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
    return Object.freeze({
      id: i, group: d.group, name: d.name, cells: d.cells, w, h,
      size: d.cells.length, color: hsl2hex(hue, 92, 60),
    });
  });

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

    // 一次補滿 K 塊
    refill(weights) {
      if (isValidWeights(weights)) this.weights = weights.slice();
      for (let i = 0; i < this.k; i++) this.tray[i] = this.pick();
      this.over = !this.hasMove();
      return this.tray.slice();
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

    // 從待放區第 slot 塊放到 (row, col)；全部放完自動補 K 塊；並檢查是否結束
    playFromTray(slot, row, col) {
      if (this.over) return null;
      const id = this.tray[slot];
      if (id === null || id === undefined) return null;
      const res = this.place(id, row, col);
      if (!res) return null;
      this.tray[slot] = null;
      res.refilled = false;
      if (this.tray.every(t => t === null)) {
        this.refill();
        res.refilled = true;
      }
      this.over = !this.hasMove();
      res.over = this.over;
      return res;
    }
  }

  const api = { SHAPES, SHAPE_COUNT, DEFAULT_WEIGHTS, scoreForLines, isValidWeights, Game };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Game1010 = api;
})(typeof self !== 'undefined' ? self : this);
