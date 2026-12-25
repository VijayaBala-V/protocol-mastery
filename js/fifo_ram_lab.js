'use strict';
/**
 * PM.MemLab — Interactive FIFO & RAM Visualizers (Roadmap #4)
 * Includes:
 *   1) Synchronous FIFO (Push / Pop / Simultaneous RW, wrap-MSB full/empty, overflow/underflow)
 *   2) Asynchronous Gray-Code FIFO (independent wr_clk / rd_clk step + 2-FF sync delay pipeline)
 *   3) FIFO Depth Sizing Calculator
 *   4) 1P / SDP / TDP RAM Visualizer (Byte Enables & Read-During-Write collision detection)
 *
 * Clearly labeled as a deterministic JS behavioral model (not RTL simulation).
 */
window.PM = window.PM || {};

PM.MemLab = (function () {
  const S = PM.Sec;
  let subTab = 'sync_fifo';

  // --- Sync FIFO (depth 8, 3-bit addr, 4-bit pointer) ---
  const SF_DEPTH = 8;
  let sf = { mem: Array(SF_DEPTH).fill(null), wrPtr: 0, rdPtr: 0, seq: 1, lastMsg: 'Ready. Push, Pop, or run Simultaneous R/W.' };

  // --- Async Gray FIFO (depth 8) ---
  let af = {
    mem: Array(8).fill(null),
    wrBin: 0, rdBin: 0,
    wrGray: 0, rdGray: 0,
    wrGraySync: [0, 0], // rd_clk domain 2-FF pipeline
    rdGraySync: [0, 0], // wr_clk domain 2-FF pipeline
    seq: 1,
    lastMsg: 'Step wr_clk and rd_clk independently to watch Gray pointer 2-FF sync latency!'
  };

  // --- Depth Sizer ---
  let dz = { fWr: 200, fRd: 100, burst: 64, idleRd: 0 };

  // --- RAM Visualizer (8 words × 4 bytes) ---
  let ram = {
    mode: 'TDP', // '1P' | 'SDP' | 'TDP'
    rdw: 'OLD_DATA', // 'OLD_DATA' | 'NEW_DATA' | 'NO_CHANGE'
    mem: Array.from({ length: 8 }, (_, i) => [0x10 + i, 0x20 + i, 0x30 + i, 0x40 + i]),
    addrA: 2, weA: true, dinA: '0xAABBCCDD', beA: [1, 1, 1, 1],
    addrB: 2, reB: true, doutA: '—', doutB: '—',
    lastMsg: 'Configure Port A/B to inspect byte enables and same-address RW conflicts.'
  };

  function bin2gray(n) { return (n ^ (n >>> 1)) & 0xF; }
  function fmtBin(n, w = 4) { return (n >>> 0).toString(2).padStart(w, '0'); }
  function hexByte(b) { return (b & 0xFF).toString(16).toUpperCase().padStart(2, '0'); }
  function hexWord(arr) { return '0x' + arr.map(hexByte).join(''); }

  function sfFlags() {
    const count = sf.wrPtr - sf.rdPtr;
    const empty = count === 0;
    const full = count === SF_DEPTH;
    return { count, empty, full, almostFull: count >= SF_DEPTH - 2, almostEmpty: count <= 2 };
  }

  function afFlags() {
    // Compare 4-bit Gray pointers using Cummings equations
    const gWr = af.wrGray;
    const gRdSync = af.rdGraySync[1];
    const gRd = af.rdGray;
    const gWrSync = af.wrGraySync[1];
    const fullMask = ((gRdSync ^ 0b1100) & 0xF);
    const full = gWr === fullMask;
    const empty = gRd === gWrSync;
    return { full, empty, occReal: (af.wrBin - af.rdBin) & 0x1F };
  }

  function renderSyncFifo() {
    const fl = sfFlags();
    const cells = sf.mem.map((v, i) => {
      const isWr = (sf.wrPtr & 7) === i;
      const isRd = (sf.rdPtr & 7) === i;
      return `
        <div class="mem-slot ${v != null ? 'filled' : ''} ${isWr ? 'ptr-wr' : ''} ${isRd ? 'ptr-rd' : ''}">
          <div class="mem-idx">[${i}]</div>
          <div class="mem-val mono">${v != null ? S.esc(v) : '—'}</div>
          <div class="mem-ptrs">${isWr ? '<span class="badge badge-primary">WR</span>' : ''}${isRd ? '<span class="badge badge-emerald">RD</span>' : ''}</div>
        </div>
      `;
    }).join('');
    return `
      <div class="wavesim-strip">
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">wr_ptr [3:0]</div><div class="wavesim-stat-val">${fmtBin(sf.wrPtr & 15)} (${sf.wrPtr & 7})</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">rd_ptr [3:0]</div><div class="wavesim-stat-val">${fmtBin(sf.rdPtr & 15)} (${sf.rdPtr & 7})</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Occupancy</div><div class="wavesim-stat-val">${fl.count}/${SF_DEPTH}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Flags</div><div class="wavesim-stat-val" style="font-size:0.74rem">${fl.full ? 'FULL ' : ''}${fl.empty ? 'EMPTY ' : ''}${fl.almostFull && !fl.full ? 'AF ' : ''}${fl.almostEmpty && !fl.empty ? 'AE' : ''}</div></div>
      </div>
      <div class="mem-grid">${cells}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-primary" data-sf-act="push" type="button">Push (Write)</button>
        <button class="btn btn-emerald" data-sf-act="pop" type="button">Pop (Read)</button>
        <button class="btn" data-sf-act="rw" type="button">Simultaneous R+W</button>
        <button class="btn btn-ghost" data-sf-act="reset" type="button">Reset</button>
      </div>
      <div class="cdclab-tip">${S.esc(sf.lastMsg)}</div>
    `;
  }

  function renderAsyncFifo() {
    const fl = afFlags();
    const cells = af.mem.map((v, i) => {
      const isWr = (af.wrBin & 7) === i;
      const isRd = (af.rdBin & 7) === i;
      return `
        <div class="mem-slot ${v != null ? 'filled' : ''} ${isWr ? 'ptr-wr' : ''} ${isRd ? 'ptr-rd' : ''}">
          <div class="mem-idx">[${i}]</div>
          <div class="mem-val mono">${v != null ? S.esc(v) : '—'}</div>
          <div class="mem-ptrs">${isWr ? '<span class="badge badge-primary">W</span>' : ''}${isRd ? '<span class="badge badge-emerald">R</span>' : ''}</div>
        </div>
      `;
    }).join('');
    return `
      <div class="wavesim-strip">
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">wr_gray (live)</div><div class="wavesim-stat-val">${fmtBin(af.wrGray)}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">wr→rd 2-FF</div><div class="wavesim-stat-val">${fmtBin(af.wrGraySync[0])} → ${fmtBin(af.wrGraySync[1])}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">rd_gray (live)</div><div class="wavesim-stat-val">${fmtBin(af.rdGray)}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">rd→wr 2-FF</div><div class="wavesim-stat-val">${fmtBin(af.rdGraySync[0])} → ${fmtBin(af.rdGraySync[1])}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Status</div><div class="wavesim-stat-val" style="color:${fl.full ? 'var(--rose)' : fl.empty ? 'var(--amber)' : 'var(--emerald)'}">${fl.full ? 'FULL (safe)' : fl.empty ? 'EMPTY (safe)' : `LIVE (${fl.occReal})`}</div></div>
      </div>
      <div class="mem-grid">${cells}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-primary" data-af-act="wr" type="button">wr_clk Tick + Write</button>
        <button class="btn" data-af-act="wr_sync" type="button">wr_clk Tick (Sync Only)</button>
        <button class="btn btn-emerald" data-af-act="rd" type="button">rd_clk Tick + Read</button>
        <button class="btn" data-af-act="rd_sync" type="button">rd_clk Tick (Sync Only)</button>
        <button class="btn btn-ghost" data-af-act="reset" type="button">Reset</button>
      </div>
      <div class="cdclab-tip">${S.esc(af.lastMsg)}</div>
      <p style="margin:0;font-size:0.8rem;color:var(--text-3)">Observe how <strong>FULL</strong> and <strong>EMPTY</strong> can stay asserted conservatively until the opponent domain’s Gray pointer clears the 2-FF synchronizer — never false-deasserted!</p>
    `;
  }

  function renderDepthSizer() {
    const fWr = S.clampNum(dz.fWr, 1, 10000, 200);
    const fRd = S.clampNum(dz.fRd, 1, 10000, 100);
    const burst = S.clampInt(dz.burst, 1, 65536, 64);
    const idleRd = S.clampInt(dz.idleRd, 0, 1000, 0);
    const wrTime = burst / fWr; // us if MHz
    const wordsRead = wrTime * (fRd / (1 + idleRd));
    const minDepth = Math.max(1, Math.ceil(burst - wordsRead));
    let pow2 = 1;
    while (pow2 < minDepth && pow2 < 1048576) pow2 <<= 1;
    const ptrBits = Math.max(2, Math.ceil(Math.log2(pow2)) + 1);
    return `
      <div class="lab-controls-grid">
        <div class="field"><label for="dzFwr">Write Clock (MHz)</label><input class="input mono" id="dzFwr" type="number" min="1" max="10000" value="${fWr}" /></div>
        <div class="field"><label for="dzFrd">Read Clock (MHz)</label><input class="input mono" id="dzFrd" type="number" min="1" max="10000" value="${fRd}" /></div>
        <div class="field"><label for="dzBurst">Max Write Burst (Words)</label><input class="input mono" id="dzBurst" type="number" min="1" max="65536" value="${burst}" /></div>
        <div class="field"><label for="dzIdle">Read Idle Cycles / Beat</label><input class="input mono" id="dzIdle" type="number" min="0" max="1000" value="${idleRd}" /></div>
      </div>
      <div class="wavesim-strip">
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Minimum Depth</div><div class="wavesim-stat-val" style="color:var(--primary)">${minDepth} words</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Power-of-2 (Gray)</div><div class="wavesim-stat-val" style="color:var(--emerald)">${pow2} words</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Pointer Width</div><div class="wavesim-stat-val">${ptrBits} bits [${ptrBits - 1}:0]</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Drained During Burst</div><div class="wavesim-stat-val">${wordsRead.toFixed(1)} words</div></div>
      </div>
      <div class="cdclab-tip">Formula: <code>Depth = ceil(Burst - (Burst / f_wr) × f_rd_eff)</code>. Add +2..+4 margin for Async FIFO Gray pointer synchronization latency.</div>
    `;
  }

  function renderRam() {
    const conflict = ram.mode === 'TDP' && ram.weA && ram.reB && ram.addrA === ram.addrB;
    const rows = ram.mem.map((bytes, idx) => `
      <tr class="${idx === ram.addrA ? 'ram-hl-a' : ''} ${ram.mode !== '1P' && idx === ram.addrB ? 'ram-hl-b' : ''}">
        <td class="mono" style="font-weight:700">[${idx}]</td>
        ${bytes.map((b, bi) => `<td class="mono">0x${hexByte(b)}${idx === ram.addrA && ram.beA[bi] ? '•' : ''}</td>`).join('')}
        <td class="mono">${hexWord(bytes)}</td>
      </tr>
    `).join('');
    return `
      <div class="lab-controls-grid">
        <div class="field"><label for="ramMode">RAM Architecture</label>
          <select class="select" id="ramMode">
            <option value="1P" ${ram.mode === '1P' ? 'selected' : ''}>Single-Port (1P)</option>
            <option value="SDP" ${ram.mode === 'SDP' ? 'selected' : ''}>Simple Dual-Port (SDP)</option>
            <option value="TDP" ${ram.mode === 'TDP' ? 'selected' : ''}>True Dual-Port (TDP)</option>
          </select>
        </div>
        <div class="field"><label for="ramRdw">RDW Mode</label>
          <select class="select" id="ramRdw">
            <option value="OLD_DATA" ${ram.rdw === 'OLD_DATA' ? 'selected' : ''}>READ_FIRST (Old Data)</option>
            <option value="NEW_DATA" ${ram.rdw === 'NEW_DATA' ? 'selected' : ''}>WRITE_FIRST (New Data)</option>
            <option value="NO_CHANGE" ${ram.rdw === 'NO_CHANGE' ? 'selected' : ''}>NO_CHANGE (Hold)</option>
          </select>
        </div>
        <div class="field"><label for="ramAddrA">Port A Addr (0–7)</label><input class="input mono" id="ramAddrA" type="number" min="0" max="7" value="${ram.addrA}" /></div>
        <div class="field"><label for="ramDinA">Port A Data (32b Hex)</label><input class="input mono" id="ramDinA" type="text" maxlength="12" value="${S.esc(ram.dinA)}" /></div>
        ${ram.mode !== '1P' ? `<div class="field"><label for="ramAddrB">Port B Read Addr (0–7)</label><input class="input mono" id="ramAddrB" type="number" min="0" max="7" value="${ram.addrB}" /></div>` : ''}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <span class="mono" style="font-size:0.78rem;color:var(--text-3)">Byte Enables (BE[3:0]):</span>
        ${[0, 1, 2, 3].map((bi) => `<button type="button" class="btn btn-sm ${ram.beA[bi] ? 'btn-primary' : ''}" data-ram-be="${bi}">B${3 - bi}: ${ram.beA[bi]}</button>`).join('')}
        <button type="button" class="btn btn-emerald btn-sm" id="ramClockBtn">Clock Edge ▶</button>
      </div>
      ${conflict ? `<div class="rtl-bug-card" style="margin:0"><strong>Same-Address Write/Read Conflict:</strong> Port A writes <code>[${ram.addrA}]</code> while Port B reads <code>[${ram.addrB}]</code>. Result depends on macro RDW behavior (<code>${S.esc(ram.rdw)}</code>) — avoid on async TDP macros!</div>` : ''}
      <div class="wavesim-strip">
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Port A dout</div><div class="wavesim-stat-val">${S.esc(ram.doutA)}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Port B dout</div><div class="wavesim-stat-val">${S.esc(ram.doutB)}</div></div>
      </div>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead><tr><th>Addr</th><th>B3 (MSB)</th><th>B2</th><th>B1</th><th>B0 (LSB)</th><th>32b Word</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="cdclab-tip">${S.esc(ram.lastMsg)}</div>
    `;
  }

  function render(mount) {
    if (!mount) return;
    const tabs = [
      ['sync_fifo', 'Sync FIFO'],
      ['async_fifo', 'Async Gray FIFO'],
      ['depth_sizer', 'FIFO Depth Sizer'],
      ['ram', '1P / SDP / TDP RAM']
    ];
    let body = '';
    if (subTab === 'sync_fifo') body = renderSyncFifo();
    else if (subTab === 'async_fifo') body = renderAsyncFifo();
    else if (subTab === 'depth_sizer') body = renderDepthSizer();
    else body = renderRam();

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-emerald">FIFO &amp; RAM Interactive Visualizers</span>
              <span class="badge badge-amber">Behavioral JS Demo</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">Memory Pointers, Gray-Code CDC &amp; RDW Behavior</h2>
          </div>
          <div class="cdclab-tabs">
            ${tabs.map(([id, lbl]) => `<button type="button" class="cdclab-tab ${subTab === id ? 'active' : ''}" data-mem-tab="${id}">${S.esc(lbl)}</button>`).join('')}
          </div>
        </div>
        ${body}
      </div>
    `;

    mount.querySelectorAll('[data-mem-tab]').forEach((b) => {
      b.addEventListener('click', () => { subTab = b.dataset.memTab; render(mount); });
    });

    // Sync FIFO events
    mount.querySelectorAll('[data-sf-act]').forEach((b) => {
      b.addEventListener('click', () => {
        const act = b.dataset.sfAct;
        const fl = sfFlags();
        if (act === 'reset') {
          sf = { mem: Array(SF_DEPTH).fill(null), wrPtr: 0, rdPtr: 0, seq: 1, lastMsg: 'FIFO reset: wr_ptr=0, rd_ptr=0, empty=1.' };
        } else if (act === 'push') {
          if (fl.full) sf.lastMsg = 'OVERFLOW BLOCKED: FIFO is FULL (wr_ptr[3] != rd_ptr[3] && lower bits match).';
          else {
            const val = 'D' + sf.seq++;
            sf.mem[sf.wrPtr & 7] = val;
            sf.wrPtr = (sf.wrPtr + 1) & 15;
            sf.lastMsg = `Pushed ${val} at slot [${(sf.wrPtr - 1) & 7}].`;
          }
        } else if (act === 'pop') {
          if (fl.empty) sf.lastMsg = 'UNDERFLOW BLOCKED: FIFO is EMPTY (wr_ptr == rd_ptr).';
          else {
            const idx = sf.rdPtr & 7;
            const val = sf.mem[idx];
            sf.mem[idx] = null;
            sf.rdPtr = (sf.rdPtr + 1) & 15;
            sf.lastMsg = `Popped ${val} from slot [${idx}].`;
          }
        } else if (act === 'rw') {
          if (fl.empty) {
            const val = 'D' + sf.seq++;
            sf.mem[sf.wrPtr & 7] = val;
            sf.wrPtr = (sf.wrPtr + 1) & 15;
            sf.lastMsg = `Was EMPTY: Push accepted (${val}), Pop blocked.`;
          } else if (fl.full) {
            const idx = sf.rdPtr & 7;
            const val = sf.mem[idx];
            sf.mem[idx] = null;
            sf.rdPtr = (sf.rdPtr + 1) & 15;
            sf.lastMsg = `Was FULL: Pop accepted (${val}), Push blocked.`;
          } else {
            const rIdx = sf.rdPtr & 7;
            const popped = sf.mem[rIdx];
            sf.mem[rIdx] = null;
            sf.rdPtr = (sf.rdPtr + 1) & 15;
            const wIdx = sf.wrPtr & 7;
            const pushed = 'D' + sf.seq++;
            sf.mem[wIdx] = pushed;
            sf.wrPtr = (sf.wrPtr + 1) & 15;
            sf.lastMsg = `Simultaneous R+W: popped ${popped}, pushed ${pushed} — occupancy unchanged!`;
          }
        }
        render(mount);
      });
    });

    // Async FIFO events
    mount.querySelectorAll('[data-af-act]').forEach((b) => {
      b.addEventListener('click', () => {
        const act = b.dataset.afAct;
        if (act === 'reset') {
          af = { mem: Array(8).fill(null), wrBin: 0, rdBin: 0, wrGray: 0, rdGray: 0, wrGraySync: [0, 0], rdGraySync: [0, 0], seq: 1, lastMsg: 'Async FIFO reset cleanly.' };
        } else if (act === 'wr' || act === 'wr_sync') {
          af.rdGraySync = [af.rdGray, af.rdGraySync[0]];
          if (act === 'wr') {
            if (afFlags().full) af.lastMsg = 'wr_clk: FULL asserted (conservative) — write held. Try rd_clk + wr_clk sync ticks.';
            else {
              const val = 'A' + af.seq++;
              af.mem[af.wrBin & 7] = val;
              af.wrBin = (af.wrBin + 1) & 15;
              af.wrGray = bin2gray(af.wrBin);
              af.lastMsg = `wr_clk: wrote ${val}, wr_gray=${fmtBin(af.wrGray)} (1-bit Gray transition).`;
            }
          } else {
            af.lastMsg = `wr_clk sync tick: rd→wr 2-FF pipeline shifted to ${fmtBin(af.rdGraySync[1])}.`;
          }
        } else if (act === 'rd' || act === 'rd_sync') {
          af.wrGraySync = [af.wrGray, af.wrGraySync[0]];
          if (act === 'rd') {
            if (afFlags().empty) af.lastMsg = 'rd_clk: EMPTY asserted until wr_gray clears 2-FF sync! Tick rd_clk (Sync Only).';
            else {
              const idx = af.rdBin & 7;
              const val = af.mem[idx];
              af.mem[idx] = null;
              af.rdBin = (af.rdBin + 1) & 15;
              af.rdGray = bin2gray(af.rdBin);
              af.lastMsg = `rd_clk: read ${val}, rd_gray=${fmtBin(af.rdGray)}.`;
            }
          } else {
            af.lastMsg = `rd_clk sync tick: wr→rd 2-FF pipeline shifted to ${fmtBin(af.wrGraySync[1])}.`;
          }
        }
        render(mount);
      });
    });

    // Depth Sizer events
    ['dzFwr', 'dzFrd', 'dzBurst', 'dzIdle'].forEach((id) => {
      const el = mount.querySelector('#' + id);
      if (!el) return;
      el.addEventListener('change', () => {
        dz.fWr = S.clampNum(mount.querySelector('#dzFwr').value, 1, 10000, 200);
        dz.fRd = S.clampNum(mount.querySelector('#dzFrd').value, 1, 10000, 100);
        dz.burst = S.clampInt(mount.querySelector('#dzBurst').value, 1, 65536, 64);
        dz.idleRd = S.clampInt(mount.querySelector('#dzIdle').value, 0, 1000, 0);
        render(mount);
      });
    });

    // RAM events
    const rm = mount.querySelector('#ramMode');
    if (rm) rm.addEventListener('change', (e) => { ram.mode = e.target.value; render(mount); });
    const rw = mount.querySelector('#ramRdw');
    if (rw) rw.addEventListener('change', (e) => { ram.rdw = e.target.value; render(mount); });
    const aa = mount.querySelector('#ramAddrA');
    if (aa) aa.addEventListener('change', (e) => { ram.addrA = S.clampInt(e.target.value, 0, 7, 0); render(mount); });
    const da = mount.querySelector('#ramDinA');
    if (da) da.addEventListener('change', (e) => { ram.dinA = S.safeStr(e.target.value, 12, '0x0'); });
    const ab = mount.querySelector('#ramAddrB');
    if (ab) ab.addEventListener('change', (e) => { ram.addrB = S.clampInt(e.target.value, 0, 7, 0); render(mount); });
    mount.querySelectorAll('[data-ram-be]').forEach((b) => {
      b.addEventListener('click', () => {
        const bi = Number(b.dataset.ramBe);
        ram.beA[bi] = ram.beA[bi] ? 0 : 1;
        render(mount);
      });
    });
    const clkBtn = mount.querySelector('#ramClockBtn');
    if (clkBtn) {
      clkBtn.addEventListener('click', () => {
        const cleanHex = String(ram.dinA || '').replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '').padStart(8, '0').slice(-8);
        const newBytes = [0, 2, 4, 6].map((off) => parseInt(cleanHex.slice(off, off + 2), 16) || 0);
        const oldA = ram.mem[ram.addrA].slice();
        const oldB = ram.mem[ram.addrB].slice();
        const updatedA = oldA.map((b, i) => (ram.beA[i] ? newBytes[i] : b));
        ram.mem[ram.addrA] = updatedA;
        if (ram.rdw === 'OLD_DATA') ram.doutA = hexWord(oldA);
        else if (ram.rdw === 'NEW_DATA') ram.doutA = hexWord(updatedA);
        else ram.doutA = ram.doutA; // NO_CHANGE
        if (ram.mode !== '1P') {
          ram.doutB = (ram.addrA === ram.addrB && ram.rdw === 'NEW_DATA') ? hexWord(updatedA) : hexWord(oldB);
        } else {
          ram.doutB = 'N/A (1P)';
        }
        ram.lastMsg = `Clock edge: wrote masked bytes to [${ram.addrA}] (${hexWord(updatedA)}).`;
        render(mount);
      });
    }
  }

  return { render };
})();
