'use strict';
/**
 * PM.AxiLab — Configurable AXI4 Transaction, Burst, 4KB Boundary & Handshake Lab (Roadmap #2)
 * Extends PM.WaveSim with exact ARM AMBA AXI4 (IHI 0022) address-calculation rules.
 */
window.PM = window.PM || {};

PM.AxiLab = (function () {
  const S = PM.Sec;
  let cfg = {
    dir: 'WRITE',
    addrHex: '0x00001FF8',
    len: 3,       // AxLEN (0..15 -> 1..16 beats)
    sizeExp: 2,   // AxSIZE: 2 => 4 bytes/beat
    burst: 'INCR' // FIXED | INCR | WRAP
  };

  function parseHexAddr(str) {
    const clean = String(str || '').trim().replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '');
    if (!clean) return 0;
    const val = parseInt(clean.slice(0, 8), 16);
    return Number.isFinite(val) ? (val >>> 0) : 0;
  }

  function hex32(v) {
    return '0x' + (v >>> 0).toString(16).toUpperCase().padStart(8, '0');
  }

  function computeBurst(c) {
    const startAddr = parseHexAddr(c.addrHex);
    const numBytes = 1 << S.clampInt(c.sizeExp, 0, 4, 2); // 1,2,4,8,16 B
    const burstLen = S.clampInt(c.len, 0, 15, 3) + 1;
    const burst = ['FIXED', 'INCR', 'WRAP'].includes(c.burst) ? c.burst : 'INCR';
    const alignedAddr = Math.floor(startAddr / numBytes) * numBytes;
    const totalBytes = numBytes * burstLen;
    const errors = [];

    if (burst === 'WRAP') {
      if (![2, 4, 8, 16].includes(burstLen)) {
        errors.push(`WRAP bursts require legal beat count 2, 4, 8, or 16 (AxLEN=1,3,7,15). Got ${burstLen} beats.`);
      }
      if (startAddr % numBytes !== 0) {
        errors.push(`WRAP start address ${hex32(startAddr)} must be aligned to AxSIZE (${numBytes}B).`);
      }
    }

    const wrapBoundary = Math.floor(startAddr / totalBytes) * totalBytes;
    const upperWrap = wrapBoundary + totalBytes;
    const beats = [];
    let cur = startAddr;
    const startPage = Math.floor(startAddr / 4096);
    let crosses4k = false;

    for (let i = 0; i < burstLen; i++) {
      const beatStart = (i === 0) ? startAddr : cur;
      const laneStart = beatStart % numBytes;
      const laneEnd = numBytes - 1;
      const strbMask = Array.from({ length: numBytes }, (_, b) => (b >= laneStart && b <= laneEnd ? '1' : '0')).reverse().join('');
      const alignedBase = Math.floor(beatStart / numBytes) * numBytes;
      const endByte = alignedBase + numBytes - 1;
      const beatPage = Math.floor(endByte / 4096);
      const is4kBad = beatPage !== startPage;
      if (is4kBad) crosses4k = true;

      beats.push({
        idx: i,
        addr: beatStart,
        alignedBase,
        strb: `${numBytes}'b${strbMask}`,
        last: i === burstLen - 1,
        is4kBad
      });

      if (burst === 'FIXED') {
        cur = startAddr;
      } else if (burst === 'INCR') {
        cur = (i === 0) ? (alignedAddr + numBytes) : (cur + numBytes);
      } else {
        // WRAP
        cur = ((i === 0 ? alignedAddr : cur) + numBytes) >>> 0;
        if (cur >= upperWrap) cur = wrapBoundary;
      }
    }

    if (crosses4k) {
      errors.push(`4KB BOUNDARY VIOLATION: Burst starts in 4KB page ${hex32(startPage * 4096)} and crosses into ${hex32((startPage + 1) * 4096)} (illegal per AXI4 IHI 0022 A3.4.1).`);
    }

    return { startAddr, numBytes, burstLen, burst, totalBytes, wrapBoundary, upperWrap, beats, errors, crosses4k };
  }

  function buildTimelineSvg(res, dir) {
    const n = res.beats.length;
    const cw = Math.max(54, Math.min(76, Math.floor(680 / Math.max(1, n + 2))));
    const padL = 88;
    const W = padL + (n + 2) * cw + 16;
    const H = 166;
    const chAddr = dir === 'WRITE' ? 'AW' : 'AR';
    const chData = dir === 'WRITE' ? 'W' : 'R';

    let body = '';
    // Header cycle labels
    for (let i = 0; i < n + 2; i++) {
      const x = padL + i * cw;
      body += `<line x1="${x}" y1="16" x2="${x}" y2="144" stroke="rgba(148,163,184,0.18)" stroke-dasharray="3 3"/>`;
      body += `<text x="${x + cw / 2}" y="158" fill="#94a3b8" font-size="9.5" font-family="monospace" text-anchor="middle">T${i}</text>`;
    }
    body += `<text x="10" y="42" fill="#38bdf8" font-size="11" font-family="monospace" font-weight="800">${chAddr} CH</text>`;
    body += `<text x="10" y="88" fill="#34d399" font-size="11" font-family="monospace" font-weight="800">${chData} CH</text>`;
    body += `<text x="10" y="130" fill="#fbbf24" font-size="11" font-family="monospace" font-weight="800">${dir === 'WRITE' ? 'B CH' : 'RLAST'}</text>`;

    // AW/AR box at T0
    body += `<rect x="${padL + 3}" y="22" width="${cw - 6}" height="28" rx="5" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" stroke-width="1.6"/>`;
    body += `<text x="${padL + cw / 2}" y="40" fill="#38bdf8" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">${S.escXml(res.burst)}</text>`;

    // Data beats T1..Tn
    res.beats.forEach((b, i) => {
      const x = padL + (i + 1) * cw + 3;
      const col = b.is4kBad ? '#fb7185' : '#34d399';
      const fill = b.is4kBad ? 'rgba(251,113,133,0.22)' : 'rgba(52,211,153,0.16)';
      body += `<rect x="${x}" y="68" width="${cw - 6}" height="28" rx="5" fill="${fill}" stroke="${col}" stroke-width="1.6"/>`;
      body += `<text x="${x + (cw - 6) / 2}" y="86" fill="${col}" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">${b.is4kBad ? '4K!' : 'D' + i}</text>`;
      if (b.last && dir === 'READ') {
        body += `<rect x="${x}" y="110" width="${cw - 6}" height="26" rx="5" fill="rgba(251,191,36,0.18)" stroke="#fbbf24" stroke-width="1.6"/>`;
        body += `<text x="${x + (cw - 6) / 2}" y="127" fill="#fbbf24" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">LAST</text>`;
      }
    });

    if (dir === 'WRITE') {
      const bx = padL + (n + 1) * cw + 3;
      body += `<rect x="${bx}" y="110" width="${cw - 6}" height="26" rx="5" fill="rgba(251,191,36,0.18)" stroke="#fbbf24" stroke-width="1.6"/>`;
      body += `<text x="${bx + (cw - 6) / 2}" y="127" fill="#fbbf24" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">OKAY</text>`;
    }

    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="AXI4 Transaction Channel Timeline">${body}</svg>`;
  }

  function render(mount) {
    if (!mount) return;
    const res = computeBurst(cfg);

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:4px">
              <span class="badge badge-primary">AXI4 Transaction Builder</span>
              <span class="badge badge-amber">Spec Rule Calculator</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">Burst Address, WSTRB &amp; 4KB Boundary Analyzer</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.86rem">Configure AxADDR, AxLEN, AxSIZE, and AxBURST to inspect every beat address, narrow byte lane, and AXI4 4KB legality.</p>
          </div>
          <span class="badge ${res.errors.length ? 'badge-rose' : 'badge-emerald'} mono">${res.errors.length ? 'SPEC VIOLATION' : 'LEGAL BURST ✓'}</span>
        </div>

        <div class="lab-controls-grid">
          <div class="field">
            <label for="axiDirSel">Channel Direction</label>
            <select class="select" id="axiDirSel">
              <option value="WRITE" ${cfg.dir === 'WRITE' ? 'selected' : ''}>Write (AW → W → B)</option>
              <option value="READ" ${cfg.dir === 'READ' ? 'selected' : ''}>Read (AR → R)</option>
            </select>
          </div>
          <div class="field">
            <label for="axiAddrIn">Start Address (Hex)</label>
            <input class="input mono" id="axiAddrIn" type="text" maxlength="12" value="${S.esc(cfg.addrHex)}" />
          </div>
          <div class="field">
            <label for="axiBurstSel">AxBURST Type</label>
            <select class="select" id="axiBurstSel">
              <option value="INCR" ${cfg.burst === 'INCR' ? 'selected' : ''}>INCR (2’b01)</option>
              <option value="WRAP" ${cfg.burst === 'WRAP' ? 'selected' : ''}>WRAP (2’b10)</option>
              <option value="FIXED" ${cfg.burst === 'FIXED' ? 'selected' : ''}>FIXED (2’b00)</option>
            </select>
          </div>
          <div class="field">
            <label for="axiLenSel">AxLEN (Beats = LEN+1)</label>
            <select class="select" id="axiLenSel">
              ${Array.from({ length: 16 }, (_, l) => `<option value="${l}" ${Number(cfg.len) === l ? 'selected' : ''}>${l} (${l + 1} beat${l ? 's' : ''})</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="axiSizeSel">AxSIZE (Bytes/Beat)</label>
            <select class="select" id="axiSizeSel">
              ${[[0, '1B'], [1, '2B'], [2, '4B'], [3, '8B'], [4, '16B']].map(([e, lbl]) => `<option value="${e}" ${Number(cfg.sizeExp) === e ? 'selected' : ''}>${e} (${lbl})</option>`).join('')}
            </select>
          </div>
        </div>

        ${res.errors.length ? `
          <div class="rtl-bug-card" style="margin:0">
            <strong>AXI4 Protocol Rule Violation(s) Detected:</strong>
            <ul style="margin:6px 0 0;padding-left:18px">
              ${res.errors.map((e) => `<li>${S.esc(e)}</li>`).join('')}
            </ul>
          </div>
        ` : `
          <div class="rtl-fix-card" style="margin:0">
            <strong>Burst Summary:</strong> ${res.burstLen} beats × ${res.numBytes}B = <strong>${res.totalBytes}B</strong> total · Start <code>${hex32(res.startAddr)}</code>${res.burst === 'WRAP' ? ` · Wrap Range <code>[${hex32(res.wrapBoundary)} .. ${hex32(res.upperWrap - 1)}]</code>` : ''} · 4KB Boundary Safe ✓
          </div>
        `}

        <div class="wavesim-svg-wrap">${buildTimelineSvg(res, cfg.dir)}</div>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead><tr><th>Beat</th><th>Address</th><th>Aligned Base</th><th>${cfg.dir === 'WRITE' ? 'WSTRB' : 'Byte Lanes'}</th><th>Flags</th></tr></thead>
            <tbody>
              ${res.beats.map((b) => `
                <tr>
                  <td class="mono">${b.idx}/${res.burstLen - 1}</td>
                  <td class="mono">${hex32(b.addr)}</td>
                  <td class="mono">${hex32(b.alignedBase)}</td>
                  <td class="mono">${S.esc(b.strb)}</td>
                  <td>
                    ${b.last ? `<span class="badge badge-primary">${cfg.dir === 'WRITE' ? 'WLAST' : 'RLAST'}</span>` : ''}
                    ${b.is4kBad ? `<span class="badge badge-rose">4KB CROSS</span>` : `<span class="badge badge-emerald">OK</span>`}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="lab-honesty-note">
          <strong>Deadlock Reminder:</strong> On every AXI4 channel, <code>*VALID</code> must never wait on <code>*READY</code>. <em>(Protocol rule calculator — not a formal bus verification VIP.)</em>
        </div>
      </div>
    `;

    mount.querySelector('#axiDirSel').addEventListener('change', (e) => { cfg.dir = e.target.value; render(mount); });
    mount.querySelector('#axiBurstSel').addEventListener('change', (e) => { cfg.burst = e.target.value; render(mount); });
    mount.querySelector('#axiLenSel').addEventListener('change', (e) => { cfg.len = S.clampInt(e.target.value, 0, 15, 3); render(mount); });
    mount.querySelector('#axiSizeSel').addEventListener('change', (e) => { cfg.sizeExp = S.clampInt(e.target.value, 0, 4, 2); render(mount); });
    mount.querySelector('#axiAddrIn').addEventListener('change', (e) => { cfg.addrHex = hex32(parseHexAddr(e.target.value)); render(mount); });
  }

  return { computeBurst, render };
})();
