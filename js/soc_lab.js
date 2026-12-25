'use strict';
/**
 * PM.SocLab — Interactive SoC Interconnect & Arbitration Lab (PM 2.0 — Feature F5)
 *
 * Covers:
 *   1) 4-Requester Arbiter Simulator (Fixed-Priority, Round-Robin, Weighted RR)
 *      with live starvation detection, grant counters, and SV template preview.
 *   2) 2×2 Crossbar Contention & Parallelism Visualizer (same-slave vs split-slave).
 *   3) AMBA Protocol Selection Matrix (AXI4, AXI4-Lite, AXI4-Stream, AHB-Lite, APB4).
 *
 * Low-RAM Android design: pure deterministic JS, zero background timers, renders lazily.
 * Clearly labeled as a behavioral JS educational model (NOT RTL/NoC simulation).
 */
window.PM = window.PM || {};

PM.SocLab = (function () {
  const S = PM.Sec;
  let subTab = 'arb'; // 'arb' | 'xbar' | 'matrix'

  const DEFAULT_WEIGHTS = [4, 2, 1, 1];

  function createArbState() {
    return {
      mode: 'rr', // 'fixed' | 'rr' | 'wrr'
      reqs: [1, 1, 1, 1],
      weights: DEFAULT_WEIGHTS.slice(),
      ptr: 0,
      wRem: 0,
      wIdx: 0,
      cycle: 0,
      grants: [0, 0, 0, 0],
      wait: [0, 0, 0, 0],
      lastGrant: -1,
      history: []
    };
  }

  /**
   * Pure deterministic single-cycle arbiter step.
   * Returns new state with grant index (-1 if idle) and starvation flags.
   */
  function stepArb(prev) {
    const reqs = prev.reqs.map((v) => (v ? 1 : 0));
    const weights = prev.weights.map((w) => S.clampInt(w, 1, 8, 1));
    const s = {
      mode: prev.mode,
      reqs,
      weights,
      ptr: prev.ptr || 0,
      wRem: prev.wRem || 0,
      wIdx: prev.wIdx || 0,
      cycle: (prev.cycle || 0) + 1,
      grants: prev.grants.slice(),
      wait: prev.wait.slice(),
      lastGrant: -1,
      history: prev.history.slice(-11)
    };

    let win = -1;
    if (s.mode === 'fixed') {
      win = reqs.findIndex((r) => r === 1);
    } else if (s.mode === 'rr') {
      for (let off = 0; off < 4; off++) {
        const idx = (s.ptr + off) & 3;
        if (reqs[idx]) {
          win = idx;
          s.ptr = (idx + 1) & 3;
          break;
        }
      }
    } else {
      // Weighted Round-Robin: stay on current wIdx while req[wIdx]=1 && wRem>0
      if (reqs[s.wIdx] && s.wRem > 0) {
        win = s.wIdx;
        s.wRem -= 1;
      } else {
        for (let off = 1; off <= 4; off++) {
          const idx = (s.wIdx + off) & 3;
          if (reqs[idx]) {
            win = idx;
            s.wIdx = idx;
            s.wRem = weights[idx] - 1;
            break;
          }
        }
      }
    }

    s.lastGrant = win;
    for (let i = 0; i < 4; i++) {
      if (i === win) {
        s.grants[i] += 1;
        s.wait[i] = 0;
      } else if (reqs[i]) {
        s.wait[i] += 1;
      } else {
        s.wait[i] = 0;
      }
    }
    const starved = s.wait.map((w, i) => (reqs[i] && w >= 4 ? i : -1)).filter((i) => i >= 0);
    s.history.push({ c: s.cycle, win, reqs: reqs.slice() });
    s.starved = starved;
    return s;
  }

  function evalCrossbar(m0Dst, m1Dst, m0Qos, m1Qos) {
    const d0 = m0Dst === 1 ? 1 : 0;
    const d1 = m1Dst === 1 ? 1 : 0;
    const q0 = S.clampInt(m0Qos, 0, 15, 4);
    const q1 = S.clampInt(m1Qos, 0, 15, 8);
    if (d0 !== d1) {
      return {
        conflict: false,
        throughput: 2,
        winner: 'BOTH (Parallel)',
        note: `M0 → S${d0} and M1 → S${d1} target distinct subordinates — full 2× concurrent crossbar throughput!`
      };
    }
    const win = q1 > q0 ? 'M1' : 'M0';
    return {
      conflict: true,
      throughput: 1,
      winner: `${win} (QoS ${win === 'M1' ? q1 : q0})`,
      note: `CONTENTION at S${d0}: M0 (QoS ${q0}) and M1 (QoS ${q1}) collide! Crossbar serializes to 1 transfer/cycle; ${win} wins arbitration.`
    };
  }

  const MATRIX = [
    { name: 'AXI4',        ch: '5 (AW/W/B/AR/R)', burst: 'Yes (1–256)', ooo: 'Yes (IDs)', pipe: 'High',     use: 'CPU, DDR, DMA, GPU high-BW SoC backbone' },
    { name: 'AXI4-Lite',   ch: '5 (single beat)', burst: 'No (1 beat)', ooo: 'No',        pipe: 'Moderate', use: 'Control/status registers w/ AXI interface' },
    { name: 'AXI4-Stream', ch: '1 (TVALID/READY)',burst: 'Continuous',  ooo: 'N/A',       pipe: 'Very High','use': 'DSP, video, packet pipelines (no addr)' },
    { name: 'AHB-Lite',    ch: 'Shared addr/data',burst: 'Yes (INCR/WRAP)', ooo: 'No',    pipe: '2-phase',  use: 'MCU cores, on-chip SRAM, mid-BW buses' },
    { name: 'APB4',        ch: 'Non-pipelined',   burst: 'No',          ooo: 'No',        pipe: 'None (2+ cyc)', use: 'UART, SPI, I2C, GPIO low-power CSRs' }
  ];

  const USE_CASES = [
    { id: 'ddr', lbl: 'High-bandwidth DDR / DMA', pick: 'AXI4', why: 'Multiple outstanding bursts, separate read/write channels, and out-of-order ID completion maximize DRAM utilization.' },
    { id: 'stream', lbl: 'Pixel / Packet DSP stream', pick: 'AXI4-Stream', why: 'Point-to-point unidirectional flow with zero address overhead and TLAST/TKEEP framing.' },
    { id: 'csr', lbl: 'Low-power UART / timer CSR', pick: 'APB4', why: 'Minimal gate count, non-pipelined SETUP→ACCESS timing, easy peripheral decode.' },
    { id: 'mcu', lbl: 'Simple Cortex-M style bus', pick: 'AHB-Lite', why: 'Single-manager pipelined address/data phases with lower area than full 5-channel AXI4.' }
  ];

  let arb = createArbState();
  let xb = { m0Dst: 0, m1Dst: 0, m0Qos: 4, m1Qos: 8 };
  let useCaseId = 'ddr';

  function renderArb() {
    const svSnippet = arb.mode === 'fixed'
      ? `// Fixed Priority (R0 highest — R3 can starve!)\nalways_comb begin\n  grant = 4'b0000;\n  if      (req[0]) grant = 4'b0001;\n  else if (req[1]) grant = 4'b0010;\n  else if (req[2]) grant = 4'b0100;\n  else if (req[3]) grant = 4'b1000;\nend`
      : `// Round-Robin mask rotation (starvation-free!)\n// Rotate priority pointer next_ptr = grant_idx + 1 on every accepted grant.`;
    const starved = arb.starved || [];
    return `
      <div class="lab-controls-grid">
        <div class="field"><label for="socMode">Arbitration Policy</label>
          <select class="select" id="socMode">
            <option value="fixed" ${arb.mode === 'fixed' ? 'selected' : ''}>Fixed Priority (R0 highest)</option>
            <option value="rr" ${arb.mode === 'rr' ? 'selected' : ''}>Round-Robin (Fair)</option>
            <option value="wrr" ${arb.mode === 'wrr' ? 'selected' : ''}>Weighted RR (${arb.weights.join(':')})</option>
          </select>
        </div>
        <div class="field"><label>Active Requests (tap)</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${[0, 1, 2, 3].map((i) => `<button type="button" class="pg-bit-btn ${arb.reqs[i] ? 'high' : 'low'}" style="width:auto;padding:0 10px" data-soc-req="${i}">R${i}:${arb.reqs[i]}</button>`).join('')}
          </div>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-sm btn-primary" id="socStep1">Step 1 Cycle</button>
        <button type="button" class="btn btn-sm btn-emerald" id="socStep8">Run 8 Cycles</button>
        <button type="button" class="btn btn-sm btn-ghost" id="socRst">Reset</button>
      </div>

      ${starved.length ? `<div class="rtl-bug-card" style="margin:0"><strong>STARVATION DETECTED:</strong> Requester(s) <strong>${starved.map((i) => 'R' + i).join(', ')}</strong> waited ≥4 cycles with 0 grants! Switch to Round-Robin or Weighted RR to guarantee bounded latency.</div>` : ''}

      <div class="wavesim-strip">
        ${[0, 1, 2, 3].map((i) => `<div class="wavesim-stat"><div class="wavesim-stat-lbl">R${i} Grants (Wait)</div><div class="wavesim-stat-val" style="color:${arb.lastGrant === i ? 'var(--emerald)' : 'var(--text)'}">${arb.grants[i]} (${arb.wait[i]} cyc)</div></div>`).join('')}
      </div>

      ${arb.history.length ? `
        <div class="eng-truth-wrap">
          <table class="eng-truth-table">
            <thead><tr><th>Cycle</th>${arb.history.map((h) => `<th>C${h.c}</th>`).join('')}</tr></thead>
            <tbody><tr><td class="mono" style="font-weight:700">Winner</td>${arb.history.map((h) => `<td class="mono" style="color:${h.win >= 0 ? 'var(--emerald)' : 'var(--text-3)'};font-weight:800">${h.win >= 0 ? 'R' + h.win : 'IDLE'}</td>`).join('')}</tr></tbody>
          </table>
        </div>
      ` : ''}

      <div class="cdclab-code-card fixed">
        <div class="cdclab-code-head"><span>ARBITER RTL SKETCH (TEMPLATE)</span></div>
        <pre><code>${S.esc(svSnippet)}</code></pre>
      </div>
    `;
  }

  function renderCrossbar() {
    const r = evalCrossbar(xb.m0Dst, xb.m1Dst, xb.m0Qos, xb.m1Qos);
    return `
      <div class="lab-controls-grid">
        <div class="field"><label for="xbM0d">Manager M0 Target</label>
          <select class="select" id="xbM0d"><option value="0" ${xb.m0Dst === 0 ? 'selected' : ''}>Slave S0</option><option value="1" ${xb.m0Dst === 1 ? 'selected' : ''}>Slave S1</option></select>
        </div>
        <div class="field"><label for="xbM0q">M0 QoS (0–15)</label><input class="input mono" id="xbM0q" type="number" min="0" max="15" value="${xb.m0Qos}" /></div>
        <div class="field"><label for="xbM1d">Manager M1 Target</label>
          <select class="select" id="xbM1d"><option value="0" ${xb.m1Dst === 0 ? 'selected' : ''}>Slave S0</option><option value="1" ${xb.m1Dst === 1 ? 'selected' : ''}>Slave S1</option></select>
        </div>
        <div class="field"><label for="xbM1q">M1 QoS (0–15)</label><input class="input mono" id="xbM1q" type="number" min="0" max="15" value="${xb.m1Qos}" /></div>
      </div>
      <div class="wavesim-strip">
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Status</div><div class="wavesim-stat-val" style="color:${r.conflict ? 'var(--amber)' : 'var(--emerald)'}">${r.conflict ? 'CONTENTION' : 'PARALLEL'}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Throughput</div><div class="wavesim-stat-val">${r.throughput}× tx/cycle</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Winner</div><div class="wavesim-stat-val">${S.esc(r.winner)}</div></div>
      </div>
      <div class="${r.conflict ? 'rtl-bug-card' : 'rtl-fix-card'}" style="margin:0">${S.esc(r.note)}</div>
    `;
  }

  function renderMatrix() {
    const uc = USE_CASES.find((u) => u.id === useCaseId) || USE_CASES[0];
    return `
      <div class="eng-truth-wrap">
        <table class="eng-truth-table">
          <thead><tr><th style="text-align:left">Protocol</th><th>Channels</th><th>Burst</th><th>Out-of-Order</th><th>Pipeline</th><th style="text-align:left">Best Use Case</th></tr></thead>
          <tbody>
            ${MATRIX.map((m) => `<tr><td class="mono" style="text-align:left;font-weight:800;color:var(--primary)">${S.esc(m.name)}</td><td class="mono">${S.esc(m.ch)}</td><td>${S.esc(m.burst)}</td><td>${S.esc(m.ooo)}</td><td>${S.esc(m.pipe)}</td><td style="text-align:left;white-space:normal">${S.esc(m.use)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="panel" style="padding:12px;background:var(--surface-2);display:flex;flex-direction:column;gap:8px">
        <div class="field"><label for="socUseSel">Quick Selector — What are you connecting?</label>
          <select class="select" id="socUseSel">
            ${USE_CASES.map((u) => `<option value="${u.id}" ${u.id === uc.id ? 'selected' : ''}>${S.esc(u.lbl)}</option>`).join('')}
          </select>
        </div>
        <div style="font-size:0.85rem;color:var(--text-2)">Recommended: <strong style="color:var(--emerald)">${S.esc(uc.pick)}</strong> — ${S.esc(uc.why)}</div>
      </div>
    `;
  }

  function render(mount) {
    if (!mount) return;
    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">SoC Interconnect Lab</span>
              <span class="badge badge-amber">Behavioral JS Model</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">Arbitration, Crossbar Contention &amp; AMBA Bus Selection</h2>
          </div>
          <div class="cdclab-tabs">
            <button type="button" class="cdclab-tab ${subTab === 'arb' ? 'active' : ''}" data-soc-tab="arb">Arbiter (4-Req)</button>
            <button type="button" class="cdclab-tab ${subTab === 'xbar' ? 'active' : ''}" data-soc-tab="xbar">Crossbar &amp; QoS</button>
            <button type="button" class="cdclab-tab ${subTab === 'matrix' ? 'active' : ''}" data-soc-tab="matrix">AMBA Matrix</button>
          </div>
        </div>
        ${subTab === 'arb' ? renderArb() : subTab === 'xbar' ? renderCrossbar() : renderMatrix()}
      </div>
    `;

    mount.querySelectorAll('[data-soc-tab]').forEach((b) => {
      b.addEventListener('click', () => { subTab = b.dataset.socTab; render(mount); });
    });
    const modeSel = mount.querySelector('#socMode');
    if (modeSel) modeSel.addEventListener('change', (e) => {
      const next = e.target.value;
      const keepReqs = arb.reqs.slice();
      arb = createArbState();
      arb.mode = next;
      arb.reqs = keepReqs;
      render(mount);
    });
    mount.querySelectorAll('[data-soc-req]').forEach((b) => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.socReq);
        arb.reqs[i] = arb.reqs[i] ? 0 : 1;
        render(mount);
      });
    });
    const s1 = mount.querySelector('#socStep1');
    if (s1) s1.addEventListener('click', () => { arb = stepArb(arb); render(mount); });
    const s8 = mount.querySelector('#socStep8');
    if (s8) s8.addEventListener('click', () => { for (let k = 0; k < 8; k++) arb = stepArb(arb); render(mount); });
    const rst = mount.querySelector('#socRst');
    if (rst) rst.addEventListener('click', () => { const m = arb.mode; arb = createArbState(); arb.mode = m; render(mount); });

    [['xbM0d', 'm0Dst'], ['xbM1d', 'm1Dst'], ['xbM0q', 'm0Qos'], ['xbM1q', 'm1Qos']].forEach(([id, key]) => {
      const el = mount.querySelector('#' + id);
      if (el) el.addEventListener('change', () => { xb[key] = Number(el.value); render(mount); });
    });
    const uSel = mount.querySelector('#socUseSel');
    if (uSel) uSel.addEventListener('change', (e) => { useCaseId = e.target.value; render(mount); });
  }

  return { createArbState, stepArb, evalCrossbar, MATRIX, render };
})();
