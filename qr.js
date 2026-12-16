// A small QR encoder for the card: byte mode, error correction level M, versions 1-20 (up to 666 bytes),
// the mask with the lowest penalty. toastQR(text) gives a square matrix of booleans (true = dark), or null
// when the text does not fit; toastQRPath(matrix, style) draws it as one SVG path in module units.
(() => {
  // per version, level M: [EC codewords per block, blocks in group 1, data codewords each, blocks in group 2, data each]
  const EC_M = [null,
    [10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27], [18, 4, 31], [22, 2, 38, 2, 39],
    [22, 3, 36, 2, 37], [26, 4, 43, 1, 44], [30, 1, 50, 4, 51], [22, 6, 36, 2, 37], [22, 8, 37, 1, 38],
    [24, 4, 40, 5, 41], [24, 5, 41, 5, 42], [28, 7, 45, 3, 46], [28, 10, 46, 1, 47], [26, 9, 43, 4, 44],
    [26, 3, 44, 11, 45], [26, 3, 41, 13, 42]];
  const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46],
    [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74],
    [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90]];

  // GF(256) over x^8 + x^4 + x^3 + x^2 + 1
  const EXP = new Array(512), LOG = new Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  function rsRemainder(data, n) {
    let gen = [1];
    for (let i = 0; i < n; i++) { // (x - a^i)
      const next = new Array(gen.length + 1).fill(0);
      gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, EXP[i]); });
      gen = next;
    }
    const rem = new Array(n).fill(0);
    for (const d of data) {
      const f = d ^ rem.shift();
      rem.push(0);
      for (let j = 0; j < n; j++) rem[j] ^= mul(gen[j + 1], f);
    }
    return rem;
  }

  const dataCodewords = (v) => { const e = EC_M[v]; return e[1] * e[2] + (e[3] || 0) * (e[4] || 0); };

  // the smallest version that holds this many bytes, or 0
  const versionFor = (n) => { for (let v = 1; v <= 20; v++) if (4 + (v < 10 ? 8 : 16) + n * 8 <= dataCodewords(v) * 8) return v; return 0; };

  function encode(bytes) {
    const v = versionFor(bytes.length);
    if (!v) return null;
    const cap = dataCodewords(v) * 8, bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
    for (const b of bytes) put(b, 8);
    put(0, Math.min(4, cap - bits.length));
    while (bits.length % 8) bits.push(0);
    for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
    const words = [];
    for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));

    // split into blocks, add error correction, interleave
    const [ec, b1, d1, b2 = 0, d2 = 0] = EC_M[v], blocks = [];
    let at = 0;
    for (let i = 0; i < b1 + b2; i++) { const n = i < b1 ? d1 : d2; blocks.push(words.slice(at, at + n)); at += n; }
    const ecs = blocks.map((b) => rsRemainder(b, ec)), out = [];
    for (let i = 0; i < Math.max(d1, d2); i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
    for (let i = 0; i < ec; i++) for (const e of ecs) out.push(e[i]);
    return { v, codewords: out };
  }

  function build(v, codewords) {
    const n = v * 4 + 17;
    const m = Array.from({ length: n }, () => new Array(n).fill(false));
    const fn = Array.from({ length: n }, () => new Array(n).fill(false)); // function modules, not data
    const set = (x, y, dark) => { m[y][x] = dark; fn[y][x] = true; };
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && y >= 0 && x < n && y < n) set(x, y, d !== 2 && d !== 4);
      }
    };
    finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
    for (let i = 8; i < n - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
    const al = ALIGN[v];
    for (const ay of al) for (const ax of al) {
      if ((ax === 6 && ay === 6) || (ax === 6 && ay === al[al.length - 1]) || (ax === al[al.length - 1] && ay === 6)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    // reserve the format and version areas (written after masking) and the dark module
    for (let i = 0; i < 9; i++) { fn[8][i] = fn[i][8] = true; }
    for (let i = 0; i < 8; i++) { fn[8][n - 1 - i] = fn[n - 1 - i][8] = true; }
    set(8, n - 8, true);
    if (v >= 7) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { fn[n - 11 + j][i] = fn[i][n - 11 + j] = true; }

    // data in the zigzag, two columns at a time from the bottom right, skipping the timing column
    let bit = 0;
    const total = codewords.length * 8;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const up = ((right + 1) & 2) === 0;
      for (let k = 0; k < n; k++) {
        const y = up ? n - 1 - k : k;
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          if (fn[y][x]) continue;
          m[y][x] = bit < total && ((codewords[bit >> 3] >> (7 - (bit & 7))) & 1) === 1;
          bit++;
        }
      }
    }
    return { m, fn, n };
  }

  const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
    (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0];

  function bch(value, gen, genBits) {
    let r = value << (genBits - 1);
    for (let i = 31; i >= genBits - 1; i--) if ((r >> i) & 1) r ^= gen << (i - genBits + 1);
    return r;
  }

  function finish({ m, fn, n }, v, mask) {
    const g = m.map((row, y) => row.map((d, x) => (fn[y][x] ? d : d !== MASKS[mask](x, y))));
    const format = (((0 << 3) | mask) << 10 | bch((0 << 3) | mask, 0x537, 11)) ^ 0x5412; // level M = 00
    const f = (i) => ((format >> i) & 1) === 1;
    for (let i = 0; i < 6; i++) g[i][8] = f(i);
    g[7][8] = f(6); g[8][8] = f(7); g[8][7] = f(8);
    for (let i = 9; i < 15; i++) g[8][14 - i] = f(i);
    for (let i = 0; i < 8; i++) g[8][n - 1 - i] = f(i);
    for (let i = 8; i < 15; i++) g[n - 15 + i][8] = f(i);
    g[n - 8][8] = true;
    if (v >= 7) {
      const info = v << 12 | bch(v, 0x1f25, 13);
      for (let i = 0; i < 18; i++) {
        const d = ((info >> i) & 1) === 1, a = Math.floor(i / 3), b = n - 11 + (i % 3);
        g[b][a] = d; g[a][b] = d;
      }
    }
    return g;
  }

  function penalty(g) {
    const n = g.length;
    let p = 0;
    const lines = (get) => {
      for (let i = 0; i < n; i++) {
        let run = 1;
        for (let j = 1; j < n; j++) {
          if (get(i, j) === get(i, j - 1)) { run++; if (j === n - 1 && run >= 5) p += run - 2; }
          else { if (run >= 5) p += run - 2; run = 1; }
        }
        for (let j = 0; j + 10 < n + 1; j++) { // 1:1:3:1:1 finder-like runs with 4 light modules on a side
          const s = Array.from({ length: 11 }, (_, k) => (j + k < n ? get(i, j + k) : false));
          const core = s[0] && !s[1] && s[2] && s[3] && s[4] && !s[5] && s[6];
          if (core && !s[7] && !s[8] && !s[9] && !s[10]) p += 40;
          const rev = !s[0] && !s[1] && !s[2] && !s[3] && s[4] && !s[5] && s[6] && s[7] && s[8] && !s[9] && s[10];
          if (rev) p += 40;
        }
      }
    };
    lines((i, j) => g[i][j]);
    lines((i, j) => g[j][i]);
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
      const c = g[y][x];
      if (c === g[y][x + 1] && c === g[y + 1][x] && c === g[y + 1][x + 1]) p += 3;
    }
    const dark = g.flat().filter(Boolean).length;
    p += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    return p;
  }

  // One rule for the editor and the toast: the text is trimmed (a link with a space at the end is the link, spaces alone are nothing), and the
  // same function says whether it fits. A QR is made of bytes: Cyrillic takes two a letter.
  window.toastQRText = (t) => String(t ?? '').trim();
  const MAX = (() => { let n = 0; while (versionFor(n + 1)) n++; return n; })();
  // {empty} · {tooLong, bytes, max} · {bytes, version, modules}
  window.toastQRInfo = (text) => {
    const t = window.toastQRText(text);
    if (!t) return { empty: true, bytes: 0, max: MAX };
    const bytes = new TextEncoder().encode(t).length, version = versionFor(bytes);
    return version ? { bytes, version, modules: version * 4 + 17, max: MAX } : { tooLong: true, bytes, max: MAX };
  };
  // the side of the QR as the page draws it, before OBS scales the source: the card in the capsule style with text takes 0.6 of the size set
  window.toastQRSide = (s) => (s.cardStyle === 'capsule' && ((s.cardTitleOn && s.cardTitle) || (s.cardTextOn && s.cardText)) ? Math.round(s.cardQR * 0.6) : s.cardQR);
  window.toastQR = (text) => {
    const t = window.toastQRText(text);
    if (!t) return null;
    const e = encode([...new TextEncoder().encode(t)]);
    if (!e) return null;
    const base = build(e.v, e.codewords);
    let best = null, bestP = Infinity;
    for (let k = 0; k < 8; k++) {
      const g = finish(base, e.v, k), p = penalty(g);
      if (p < bestP) { best = g; bestP = p; }
    }
    return best;
  };

  // one SVG path, in module units with no quiet zone: squares, or dots with solid finder eyes
  window.toastQRPath = (g, style = 'square') => {
    const n = g.length, eye = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (!g[y][x] || (style === 'dots' && eye(x, y))) continue;
      d += style === 'dots' ? `M${x + 0.5} ${y + 0.08}a.42 .42 0 1 1 0 .84a.42 .42 0 1 1 0-.84z` : `M${x} ${y}h1v1h-1z`;
    }
    if (style === 'dots') { // round finder eyes: ring and centre
      for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
        d += `M${x + 2} ${y}h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zm0 1a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1z`;
        d += `M${x + 2.9} ${y + 2}h1.2a.9 .9 0 0 1 .9 .9v1.2a.9 .9 0 0 1-.9 .9h-1.2a.9 .9 0 0 1-.9-.9v-1.2a.9 .9 0 0 1 .9-.9z`;
      }
    }
    return d;
  };
})();
