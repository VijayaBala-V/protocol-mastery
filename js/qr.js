window.PM = window.PM || {};
  PM.QR = (function () {
    const EXP = new Uint8Array(512);
    const LOG = new Uint8Array(256);
    (function initGF() {
      let x = 1;
      for (let i = 0; i < 255; i++) {
        EXP[i] = x;
        LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
      }
      for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    })();

    function gfMul(a, b) {
      if (a === 0 || b === 0) return 0;
      return EXP[LOG[a] + LOG[b]];
    }

    function polyMul(p, q) {
      const out = new Uint8Array(p.length + q.length - 1);
      for (let i = 0; i < p.length; i++) {
        for (let j = 0; j < q.length; j++) out[i + j] ^= gfMul(p[i], q[j]);
      }
      return out;
    }

    function rsEC(data, ecLen) {
      let gen = new Uint8Array([1]);
      for (let i = 0; i < ecLen; i++) gen = polyMul(gen, new Uint8Array([1, EXP[i]]));
      const buf = new Uint8Array(data.length + ecLen);
      buf.set(data, 0);
      for (let i = 0; i < data.length; i++) {
        const coef = buf[i];
        if (coef !== 0) {
          for (let j = 0; j < gen.length; j++) buf[i + j] ^= gfMul(gen[j], coef);
        }
      }
      return buf.slice(data.length);
    }

    function encodeBytes(text) {
      const clean = String(text || '').slice(0, 78);
      const bytes = [];
      for (let i = 0; i < clean.length; i++) {
        const c = clean.charCodeAt(i);
        bytes.push(c < 128 ? c : 63);
      }
      // Version 4-L: 80 data codewords (640 bits) + 20 EC codewords
      const bits = [];
      const pushBits = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
      pushBits(0b0100, 4);        // Byte mode
      pushBits(bytes.length, 8);  // Count
      bytes.forEach((b) => pushBits(b, 8));
      const maxBits = 80 * 8;
      for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
      while (bits.length % 8 !== 0) bits.push(0);
      const data = new Uint8Array(80);
      let idx = 0;
      for (let i = 0; i < bits.length && idx < 80; i += 8) {
        let v = 0;
        for (let k = 0; k < 8; k++) v = (v << 1) | (bits[i + k] || 0);
        data[idx++] = v;
      }
      const pads = [0xec, 0x11];
      let p = 0;
      while (idx < 80) data[idx++] = pads[p++ & 1];
      const ec = rsEC(data, 20);
      const full = new Uint8Array(100);
      full.set(data, 0);
      full.set(ec, 80);
      return full;
    }

    function makeMatrix(text) {
      const N = 33; // Version 4
      const mod = Array.from({ length: N }, () => new Uint8Array(N));
      const res = Array.from({ length: N }, () => new Uint8Array(N));

      const setMod = (r, c, v, isFunc = true) => {
        if (r < 0 || c < 0 || r >= N || c >= N) return;
        mod[r][c] = v ? 1 : 0;
        if (isFunc) res[r][c] = 1;
      };

      const drawFinder = (r0, c0) => {
        for (let r = -1; r <= 7; r++) {
          for (let c = -1; c <= 7; c++) {
            const rr = r0 + r, cc = c0 + c;
            if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue;
            const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
            const dark = inOuter && (
              r === 0 || r === 6 || c === 0 || c === 6 ||
              (r >= 2 && r <= 4 && c >= 2 && c <= 4)
            );
            setMod(rr, cc, dark ? 1 : 0, true);
          }
        }
      };

      drawFinder(0, 0);
      drawFinder(0, N - 7);
      drawFinder(N - 7, 0);

      // Alignment pattern (Version 4 center at 26,26)
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const dark = Math.max(Math.abs(r), Math.abs(c)) === 2 || (r === 0 && c === 0);
          setMod(26 + r, 26 + c, dark ? 1 : 0, true);
        }
      }

      // Timing patterns
      for (let i = 8; i < N - 8; i++) {
        setMod(6, i, (i % 2 === 0) ? 1 : 0, true);
        setMod(i, 6, (i % 2 === 0) ? 1 : 0, true);
      }

      // Dark module
      setMod(N - 8, 8, 1, true);

      // Reserve format info areas
      for (let i = 0; i < 9; i++) {
        if (!res[8][i]) setMod(8, i, 0, true);
        if (!res[i][8]) setMod(i, 8, 0, true);
      }
      for (let i = 0; i < 8; i++) {
        setMod(8, N - 1 - i, 0, true);
        if (i < 7) setMod(N - 1 - i, 8, 0, true);
      }

      // Place data + EC bits in zigzag columns
      const codewords = encodeBytes(text);
      let bitIdx = 0;
      const totalBits = codewords.length * 8;
      let up = true;
      for (let col = N - 1; col > 0; col -= 2) {
        if (col === 6) col -= 1;
        for (let step = 0; step < N; step++) {
          const r = up ? (N - 1 - step) : step;
          for (let dx = 0; dx < 2; dx++) {
            const c = col - dx;
            if (res[r][c]) continue;
            let bit = 0;
            if (bitIdx < totalBits) {
              bit = (codewords[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            // Mask 0: invert when (r + c) % 2 === 0
            if ((r + c) % 2 === 0) bit ^= 1;
            mod[r][c] = bit;
          }
        }
        up = !up;
      }

      // Format info for Level L, Mask 0: 0x77C4 (111011111000100), MSB first
      const fmt = 0x77C4;
      const fbit = (i) => (fmt >>> i) & 1;
      for (let i = 0; i <= 5; i++) setMod(8, i, fbit(14 - i), true);
      setMod(8, 7, fbit(8), true);
      setMod(8, 8, fbit(7), true);
      setMod(7, 8, fbit(6), true);
      for (let i = 0; i <= 5; i++) setMod(5 - i, 8, fbit(5 - i), true);

      for (let i = 0; i < 8; i++) setMod(8, N - 1 - i, fbit(i), true);
      for (let i = 0; i < 7; i++) setMod(N - 1 - i, 8, fbit(14 - i), true);

      return mod;
    }

    function toSvg(text, sizePx = 92) {
      const m = makeMatrix(text);
      const N = m.length;
      const q = 4; // ISO/IEC 18004 4-module quiet zone for reliable scanning
      const total = N + q * 2;
      let path = '';
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (m[r][c]) path += `M${c + q},${r + q}h1v1h-1z`;
        }
      }
      return `<svg viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline certificate verification QR code" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${path}" fill="#0b1930"/></svg>`;
    }

    return { toSvg, makeMatrix };
  })();

