'use strict';
/**
 * PM.DftLab — Interactive DFT Basics Lab (PM 2.0 — Feature F8)
 *
 * Covers:
 *   1) 4-FF MUX-D Scan Chain Simulator (SE=1 Shift-In/Out vs SE=0 Functional Capture)
 *   2) IEEE 1149.1 JTAG TAP Controller 16-State FSM Stepper (exact TMS transitions)
 *   3) MBIST March C- 6-Element Algorithm Walkthrough & Fault Coverage Guide
 *
 * Low-RAM Android design: pure deterministic JS, zero background timers, renders lazily.
 * Clearly labeled as an educational model (NOT ATPG / TetraMAX / Tessent sign-off).
 */
window.PM = window.PM || {};

PM.DftLab = (function () {
  const S = PM.Sec;
  let subTab = 'scan'; // 'scan' | 'jtag' | 'mbist'

  // --- 1) 4-FF MUX-D Scan Chain ---
  function stepScanChain(ff, inp) {
    const cur = Array.isArray(ff) ? ff.slice(0, 4).map((v) => (v ? 1 : 0)) : [0, 0, 0, 0];
    const se = inp && inp.se ? 1 : 0;
    const si = inp && inp.si ? 1 : 0;
    const d = (inp && Array.isArray(inp.d)) ? inp.d.map((v) => (v ? 1 : 0)) : [1, 0, 1, 0];
    if (se) {
      return { ff: [si, cur[0], cur[1], cur[2]], so: cur[3], mode: 'SHIFT' };
    }
    return { ff: d.slice(0, 4), so: cur[3], mode: 'CAPTURE' };
  }

  // --- 2) IEEE 1149.1 JTAG TAP Controller (16 States) ---
  const TAP_NEXT = {
    TEST_LOGIC_RESET: ['RUN_TEST_IDLE', 'TEST_LOGIC_RESET'],
    RUN_TEST_IDLE:    ['RUN_TEST_IDLE', 'SELECT_DR_SCAN'],
    SELECT_DR_SCAN:   ['CAPTURE_DR',    'SELECT_IR_SCAN'],
    CAPTURE_DR:       ['SHIFT_DR',      'EXIT1_DR'],
    SHIFT_DR:         ['SHIFT_DR',      'EXIT1_DR'],
    EXIT1_DR:         ['PAUSE_DR',      'UPDATE_DR'],
    PAUSE_DR:         ['PAUSE_DR',      'EXIT2_DR'],
    EXIT2_DR:         ['SHIFT_DR',      'UPDATE_DR'],
    UPDATE_DR:        ['RUN_TEST_IDLE', 'SELECT_DR_SCAN'],
    SELECT_IR_SCAN:   ['CAPTURE_IR',    'TEST_LOGIC_RESET'],
    CAPTURE_IR:       ['SHIFT_IR',      'EXIT1_IR'],
    SHIFT_IR:         ['SHIFT_IR',      'EXIT1_IR'],
    EXIT1_IR:         ['PAUSE_IR',      'UPDATE_IR'],
    PAUSE_IR:         ['PAUSE_IR',      'EXIT2_IR'],
    EXIT2_IR:         ['SHIFT_IR',      'UPDATE_IR'],
    UPDATE_IR:        ['RUN_TEST_IDLE', 'SELECT_DR_SCAN']
  };

  function stepTap(stateName, tms) {
    const tbl = TAP_NEXT[stateName] || TAP_NEXT.TEST_LOGIC_RESET;
    return tbl[tms ? 1 : 0];
  }

  // --- 3) MBIST March C- ---
  const MARCH_C = [
    { step: 'M0', dir: '⇑ (0→N-1)', ops: 'w0',     faults: 'Initializes entire SRAM array to 0.' },
    { step: 'M1', dir: '⇑ (0→N-1)', ops: 'r0, w1', faults: 'Catches Stuck-At-1 (SAF1), rising Transition (TF↑), Coupling.' },
    { step: 'M2', dir: '⇑ (0→N-1)', ops: 'r1, w0', faults: 'Catches Stuck-At-0 (SAF0), falling Transition (TF↓), Coupling.' },
    { step: 'M3', dir: '⇓ (N-1→0)', ops: 'r0, w1', faults: 'Reverse sweep catches reverse-order Coupling & Address Decoder (AF).' },
    { step: 'M4', dir: '⇓ (N-1→0)', ops: 'r1, w0', faults: 'Reverse sweep verifies 1→0 transitions & downward address faults.' },
    { step: 'M5', dir: '⇕ (any)',   ops: 'r0',     faults: 'Final read-0 check confirms last write persisted cleanly.' }
  ];

  let scanSt = { ff: [0, 0, 0, 0], so: 0, se: 1, si: 1, d: [1, 0, 1, 0], cycles: 0, mode: 'READY' };
  let tapState = 'TEST_LOGIC_RESET';
  let tapHist = ['TEST_LOGIC_RESET'];
  let mbistIdx = 0;

  function renderScan() {
    return `
      <div class="lab-controls-grid">
        <div class="field"><label>Scan Enable (SE)</label>
          <button type="button" class="btn btn-sm ${scanSt.se ? 'btn-primary' : 'btn-emerald'}" id="dftSeBtn">${scanSt.se ? 'SE=1 (Scan Shift)' : 'SE=0 (Func Capture)'}</button>
        </div>
        <div class="field"><label>Scan In (SI)</label>
          <button type="button" class="btn btn-sm ${scanSt.si ? 'btn-primary' : ''}" id="dftSiBtn">SI = ${scanSt.si}</button>
        </div>
        <div class="field"><label>Functional D[3:0]</label>
          <div style="display:flex;gap:4px">
            ${[0, 1, 2, 3].map((i) => `<button type="button" class="pg-bit-btn ${scanSt.d[i] ? 'high' : 'low'}" data-dft-d="${i}">${scanSt.d[i]}</button>`).join('')}
          </div>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-sm btn-primary" id="dftClkBtn">Pulse TCK / CLK ↑</button>
        <button type="button" class="btn btn-sm btn-ghost" id="dftRstBtn">Reset Chain</button>
      </div>
      <div class="wavesim-strip">
        ${scanSt.ff.map((v, i) => `<div class="wavesim-stat"><div class="wavesim-stat-lbl">SFF${i} (Q)</div><div class="wavesim-stat-val" style="color:${v ? 'var(--primary)' : 'var(--text-3)'}">${v}</div></div>`).join('')}
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">SO (Out)</div><div class="wavesim-stat-val" style="color:var(--emerald)">${scanSt.so}</div></div>
      </div>
      <div class="cdclab-tip" style="margin:0"><strong>Cycle ${scanSt.cycles} (${S.esc(scanSt.mode)}):</strong> Use <code>SE=1</code> to shift a test pattern into SFF0..SFF3, switch to <code>SE=0</code> for 1 capture clock (loads <code>D[3:0]</code>), then return to <code>SE=1</code> to shift out via <code>SO</code>!</div>
      <details class="eng-faq-item">
        <summary>Interview Question: Why are latches/asynchronous resets tricky during scan shift?</summary>
        <p>ATPG requires full controllability and observability on one shift clock. Uncontrolled async resets can wipe shifted patterns mid-shift, and transparent latches blur cycle boundaries — so DFT wraps resets in scan-mode bypasses.</p>
      </details>
    `;
  }

  function renderJtag() {
    const n0 = stepTap(tapState, 0);
    const n1 = stepTap(tapState, 1);
    const isDr = tapState.includes('_DR');
    const isIr = tapState.includes('_IR');
    return `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button type="button" class="btn btn-sm btn-emerald" id="dftTms0">TCK w/ TMS=0 → ${S.esc(n0)}</button>
        <button type="button" class="btn btn-sm btn-primary" id="dftTms1">TCK w/ TMS=1 → ${S.esc(n1)}</button>
        <button type="button" class="btn btn-sm btn-ghost" id="dftTapRst">5× TMS=1 (Soft Reset)</button>
      </div>
      <div class="wavesim-strip">
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Current TAP State</div><div class="wavesim-stat-val" style="color:var(--primary)">${S.esc(tapState)}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Active Path</div><div class="wavesim-stat-val">${isIr ? 'Instruction (IR)' : isDr ? 'Data (DR)' : 'Control / Idle'}</div></div>
      </div>
      <div class="cdclab-tip" style="margin:0"><strong>Recent Path:</strong> <span class="mono">${tapHist.map((s) => S.esc(s)).join(' → ')}</span></div>
      <details class="eng-faq-item">
        <summary>Interview Question: How do you guarantee a JTAG TAP resets without relying on TRSTn?</summary>
        <p>Hold TMS=1 for at least 5 consecutive rising TCK edges. From ANY of the 16 IEEE 1149.1 states, 5 clocks with TMS=1 always land deterministically in TEST_LOGIC_RESET.</p>
      </details>
    `;
  }

  function renderMbist() {
    const m = MARCH_C[mbistIdx % MARCH_C.length];
    return `
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-sm" id="dftMbPrev" ${mbistIdx === 0 ? 'disabled' : ''}>◀ Prev Element</button>
        <button type="button" class="btn btn-sm btn-primary" id="dftMbNext" ${mbistIdx >= MARCH_C.length - 1 ? 'disabled' : ''}>Next Element ▶</button>
      </div>
      <div class="eng-truth-wrap">
        <table class="eng-truth-table">
          <thead><tr><th>El</th><th>Address Sweep</th><th>Operations</th><th style="text-align:left">Fault Coverage</th></tr></thead>
          <tbody>
            ${MARCH_C.map((row, i) => `
              <tr class="${i === mbistIdx ? 'eng-row-active' : ''}" data-dft-mb="${i}" style="cursor:pointer">
                <td class="mono" style="font-weight:800">${S.esc(row.step)}</td>
                <td class="mono">${S.esc(row.dir)}</td>
                <td class="mono" style="color:var(--primary);font-weight:700">${S.esc(row.ops)}</td>
                <td style="text-align:left;white-space:normal">${S.esc(row.faults)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="cdclab-tip" style="margin:0"><strong>${S.esc(m.step)} (${S.esc(m.ops)}):</strong> Complexity is <code>10N</code> (linear in memory depth N — fast enough for at-speed SRAM production test!).</div>
    `;
  }

  function render(mount) {
    if (!mount) return;
    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">DFT Basics Lab</span>
              <span class="badge badge-amber">Interactive Model</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">Scan Chain, IEEE 1149.1 JTAG TAP &amp; MBIST March C-</h2>
          </div>
          <div class="cdclab-tabs">
            <button type="button" class="cdclab-tab ${subTab === 'scan' ? 'active' : ''}" data-dft-tab="scan">Scan Chain</button>
            <button type="button" class="cdclab-tab ${subTab === 'jtag' ? 'active' : ''}" data-dft-tab="jtag">JTAG TAP (16)</button>
            <button type="button" class="cdclab-tab ${subTab === 'mbist' ? 'active' : ''}" data-dft-tab="mbist">MBIST March C-</button>
          </div>
        </div>
        ${subTab === 'scan' ? renderScan() : subTab === 'jtag' ? renderJtag() : renderMbist()}
      </div>
    `;

    mount.querySelectorAll('[data-dft-tab]').forEach((b) => {
      b.addEventListener('click', () => { subTab = b.dataset.dftTab; render(mount); });
    });
    const seB = mount.querySelector('#dftSeBtn');
    if (seB) seB.addEventListener('click', () => { scanSt.se = scanSt.se ? 0 : 1; render(mount); });
    const siB = mount.querySelector('#dftSiBtn');
    if (siB) siB.addEventListener('click', () => { scanSt.si = scanSt.si ? 0 : 1; render(mount); });
    mount.querySelectorAll('[data-dft-d]').forEach((b) => {
      b.addEventListener('click', () => { const i = Number(b.dataset.dftD); scanSt.d[i] = scanSt.d[i] ? 0 : 1; render(mount); });
    });
    const clkB = mount.querySelector('#dftClkBtn');
    if (clkB) clkB.addEventListener('click', () => {
      const nxt = stepScanChain(scanSt.ff, { se: scanSt.se, si: scanSt.si, d: scanSt.d });
      scanSt.ff = nxt.ff; scanSt.so = nxt.so; scanSt.mode = nxt.mode; scanSt.cycles += 1;
      render(mount);
    });
    const rstB = mount.querySelector('#dftRstBtn');
    if (rstB) rstB.addEventListener('click', () => { scanSt = { ff: [0,0,0,0], so: 0, se: 1, si: 1, d: [1,0,1,0], cycles: 0, mode: 'READY' }; render(mount); });

    const pushTap = (next) => { tapState = next; tapHist = tapHist.slice(-5).concat(next); render(mount); };
    const t0 = mount.querySelector('#dftTms0');
    if (t0) t0.addEventListener('click', () => pushTap(stepTap(tapState, 0)));
    const t1 = mount.querySelector('#dftTms1');
    if (t1) t1.addEventListener('click', () => pushTap(stepTap(tapState, 1)));
    const tr = mount.querySelector('#dftTapRst');
    if (tr) tr.addEventListener('click', () => {
      let s = tapState;
      for (let i = 0; i < 5; i++) s = stepTap(s, 1);
      pushTap(s);
    });

    const mp = mount.querySelector('#dftMbPrev');
    if (mp) mp.addEventListener('click', () => { mbistIdx = Math.max(0, mbistIdx - 1); render(mount); });
    const mn = mount.querySelector('#dftMbNext');
    if (mn) mn.addEventListener('click', () => { mbistIdx = Math.min(MARCH_C.length - 1, mbistIdx + 1); render(mount); });
    mount.querySelectorAll('[data-dft-mb]').forEach((row) => {
      row.addEventListener('click', () => { mbistIdx = Number(row.dataset.dftMb) || 0; render(mount); });
    });
  }

  return { TAP_NEXT, MARCH_C, stepScanChain, stepTap, render };
})();
