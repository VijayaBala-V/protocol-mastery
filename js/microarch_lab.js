'use strict';
/**
 * PM.MicroArchLab — Interactive Microarchitecture & Pipeline Lab (PM 2.0 — Feature F4)
 *
 * Covers:
 *   1) 5-Stage Pipeline (IF / ID / EX / MEM / WB) — RAW data hazards, forwarding vs
 *      stall bubbles, load-use 1-cycle penalty, and taken-branch flush penalty.
 *   2) Cache Architecture Simulator — Direct-Mapped (4×1) vs 2-Way Set-Associative (2×2)
 *      with true LRU replacement, hit/miss rate, and conflict-thrashing demo.
 *
 * Low-RAM Android design: pure deterministic JS, zero background timers, renders lazily.
 * Clearly labeled as an architectural educational model (NOT gem5, Spike, or RTL sim).
 */
window.PM = window.PM || {};

PM.MicroArchLab = (function () {
  const S = PM.Sec;
  let subTab = 'pipe'; // 'pipe' | 'cache'

  const PIPE_PROGRAMS = {
    raw_alu: {
      label: 'Back-to-Back RAW ALU Hazard',
      desc: 'I1 writes R1; I2 reads R1 immediately. Forwarding eliminates all stall bubbles!',
      insns: [
        { text: 'ADD R1, R2, R3', op: 'ALU', dst: 'R1', src: ['R2', 'R3'] },
        { text: 'SUB R4, R1, R5', op: 'ALU', dst: 'R4', src: ['R1', 'R5'] },
        { text: 'AND R6, R4, R7', op: 'ALU', dst: 'R6', src: ['R4', 'R7'] }
      ]
    },
    load_use: {
      label: 'Load-Use Hazard (LW → ADD)',
      desc: 'Even WITH forwarding, LW produces data at end of MEM — requiring 1 mandatory stall bubble!',
      insns: [
        { text: 'LW  R1, 0(R2)',  op: 'LW',  dst: 'R1', src: ['R2'] },
        { text: 'ADD R3, R1, R4', op: 'ALU', dst: 'R3', src: ['R1', 'R4'] },
        { text: 'OR  R5, R3, R6', op: 'ALU', dst: 'R5', src: ['R3', 'R6'] }
      ]
    },
    branch_taken: {
      label: 'Taken Branch Flush Penalty',
      desc: 'BEQ resolves in EX (cycle T2). Not-taken prediction incurs 2 squashed (FLUSH) instructions!',
      insns: [
        { text: 'BEQ R1, R2, L1', op: 'BR',  dst: null, src: ['R1', 'R2'], taken: true },
        { text: 'ADD R3, R4, R5', op: 'ALU', dst: 'R3', src: ['R4', 'R5'], spec: true },
        { text: 'SUB R6, R7, R8', op: 'ALU', dst: 'R6', src: ['R7', 'R8'], spec: true },
        { text: 'L1: OR R9, R1, R2', op: 'ALU', dst: 'R9', src: ['R1', 'R2'] }
      ]
    }
  };

  /**
   * Deterministic 5-stage pipeline schedule calculator.
   * Models classic in-order IF -> ID -> EX -> MEM -> WB timing.
   */
  function simulatePipeline(progKey, opts) {
    const prog = PIPE_PROGRAMS[progKey] || PIPE_PROGRAMS.raw_alu;
    const forwarding = Boolean(opts && opts.forwarding);
    const predictTaken = Boolean(opts && opts.predictTaken);
    const insns = prog.insns;
    const rows = [];
    let prevIf = -1;
    let prevIdEnd = -1;
    let stallsTotal = 0;
    let flushesTotal = 0;
    const producer = {}; // reg -> { op, exCyc, memCyc, wbCyc, idx }

    for (let i = 0; i < insns.length; i++) {
      const ins = insns[i];
      if (ins.spec && !predictTaken) {
        // Speculatively fetched after taken branch, squashed when BEQ resolves at EX
        const fStart = prevIf + 1;
        prevIf = fStart;
        flushesTotal += 1;
        rows.push({
          idx: i, text: ins.text, status: 'FLUSH', stalls: 0, fwd: false,
          stages: [
            { s: 'IF', c: fStart },
            ...(fStart + 1 <= (rows[0] ? rows[0].exCyc : fStart + 2) ? [{ s: 'FL', c: fStart + 1 }] : [])
          ]
        });
        continue;
      }
      if (ins.spec && predictTaken) {
        // Correctly skipped when branch predicted taken
        continue;
      }

      let ifC = prevIf + 1;
      // Branch target fetched after EX resolves if mispredicted not-taken
      if (i > 0 && insns[i - 1] && insns[i - 1].spec && !predictTaken) {
        const brRow = rows.find((r) => insns[r.idx].op === 'BR');
        if (brRow) ifC = Math.max(ifC, brRow.exCyc + 1);
      }

      let idC = Math.max(ifC + 1, prevIdEnd + 1);
      let exC = idC + 1;
      let stalls = 0;
      let usedFwd = false;

      // Check RAW hazards against earlier active instructions
      (ins.src || []).forEach((reg) => {
        const prod = producer[reg];
        if (!prod) return;
        if (forwarding) {
          // ALU result available right after EX; LW result available right after MEM
          const readyAt = prod.op === 'LW' ? (prod.memCyc + 1) : (prod.exCyc + 1);
          if (exC < readyAt) {
            const need = readyAt - exC;
            stalls = Math.max(stalls, need);
            usedFwd = true;
          } else if (prod.wbCyc >= idC) {
            usedFwd = true;
          }
        } else {
          // Without forwarding, consumer waits until WB finishes (simplified write-before-read at WB+1)
          const readyAt = prod.wbCyc + 1;
          if (idC < readyAt) {
            const need = readyAt - idC;
            stalls = Math.max(stalls, need);
          }
        }
      });

      const stages = [{ s: 'IF', c: ifC }];
      if (forwarding) {
        stages.push({ s: 'ID', c: idC });
        for (let k = 0; k < stalls; k++) stages.push({ s: 'ST', c: idC + 1 + k });
        exC = idC + 1 + stalls;
      } else {
        for (let k = 0; k < stalls; k++) stages.push({ s: 'ST', c: idC + k });
        idC += stalls;
        stages.push({ s: 'ID', c: idC });
        exC = idC + 1;
      }
      const memC = exC + 1;
      const wbC = memC + 1;
      stages.push({ s: 'EX', c: exC }, { s: 'ME', c: memC }, { s: 'WB', c: wbC });

      stallsTotal += stalls;
      prevIf = ifC;
      prevIdEnd = forwarding ? (idC + stalls) : idC;
      if (ins.dst) producer[ins.dst] = { op: ins.op, exCyc: exC, memCyc: memC, wbCyc: wbC, idx: i };

      rows.push({
        idx: i, text: ins.text, status: stalls ? 'STALL' : usedFwd ? 'FWD' : 'OK',
        stalls, fwd: usedFwd, exCyc: exC, stages
      });
    }

    const totalCycles = rows.reduce((mx, r) => Math.max(mx, r.stages.reduce((m2, st) => Math.max(m2, st.c + 1), 0)), 1);
    const retired = rows.filter((r) => r.status !== 'FLUSH').length;
    const cpi = retired ? Math.round((totalCycles / retired) * 100) / 100 : 0;

    return { prog, rows, totalCycles, stallsTotal, flushesTotal, retired, cpi };
  }

  /**
   * Deterministic Cache Simulator:
   *  - 'dm': Direct-Mapped (4 sets × 1 way)
   *  - '2way': 2-Way Set-Associative (2 sets × 2 ways, true LRU)
   */
  function simulateCache(addrList, mode) {
    const is2Way = mode === '2way';
    const numSets = is2Way ? 2 : 4;
    const numWays = is2Way ? 2 : 1;
    const sets = Array.from({ length: numSets }, () => Array(numWays).fill(null));
    const trace = [];
    let hits = 0;
    let misses = 0;

    addrList.forEach((rawAddr, step) => {
      const addr = S.clampInt(rawAddr, 0, 255, 0);
      const setIdx = addr % numSets;
      const tag = Math.floor(addr / numSets);
      const ways = sets[setIdx];
      const hitWay = ways.findIndex((w) => w && w.tag === tag);

      if (hitWay >= 0) {
        hits += 1;
        ways[hitWay].lastUsed = step;
        trace.push({ step, addr, setIdx, tag, result: 'HIT', way: hitWay, evicted: null });
      } else {
        misses += 1;
        let victim = ways.findIndex((w) => w === null);
        let evicted = null;
        if (victim < 0) {
          victim = 0;
          for (let wi = 1; wi < numWays; wi++) {
            if (ways[wi].lastUsed < ways[victim].lastUsed) victim = wi;
          }
          evicted = ways[victim].addr;
        }
        ways[victim] = { tag, addr, lastUsed: step };
        trace.push({ step, addr, setIdx, tag, result: 'MISS', way: victim, evicted });
      }
    });

    const total = hits + misses;
    const hitRate = total ? Math.round((hits / total) * 100) : 0;
    return {
      mode: is2Way ? '2-Way Set-Assoc (LRU)' : 'Direct-Mapped',
      numSets, numWays, sets, trace, hits, misses, total, hitRate, missRate: 100 - hitRate
    };
  }

  let pipeKey = 'load_use';
  let fwdOn = true;
  let predTaken = false;
  let cacheMode = 'dm';
  let cacheInput = '0, 4, 0, 4, 0, 4';

  function parseAddrs(str) {
    return String(str || '')
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 24)
      .map((s) => {
        if (/^0x/i.test(s)) return parseInt(s, 16) || 0;
        return parseInt(s, 10) || 0;
      });
  }

  function renderPipe() {
    const res = simulatePipeline(pipeKey, { forwarding: fwdOn, predictTaken: predTaken });
    const cols = Array.from({ length: res.totalCycles }, (_, c) => c);
    return `
      <div class="lab-controls-grid">
        <div class="field"><label for="maProgSel">Instruction Sequence</label>
          <select class="select" id="maProgSel">
            ${Object.entries(PIPE_PROGRAMS).map(([k, v]) => `<option value="${k}" ${pipeKey === k ? 'selected' : ''}>${S.esc(v.label)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Data Forwarding</label>
          <button type="button" class="btn btn-sm ${fwdOn ? 'btn-emerald' : 'btn-danger'}" id="maFwdBtn">Forwarding: ${fwdOn ? 'ON' : 'OFF'}</button>
        </div>
        <div class="field"><label>Branch Predictor</label>
          <button type="button" class="btn btn-sm ${predTaken ? 'btn-primary' : ''}" id="maPredBtn">Predict: ${predTaken ? 'Taken' : 'Not-Taken'}</button>
        </div>
      </div>

      <p style="margin:0;font-size:0.84rem;color:var(--text-2)">${S.esc(res.prog.desc)}</p>

      <div class="wavesim-strip">
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Total Cycles</div><div class="wavesim-stat-val" style="color:var(--primary)">${res.totalCycles}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Stall Bubbles</div><div class="wavesim-stat-val" style="color:${res.stallsTotal ? 'var(--amber)' : 'var(--emerald)'}">${res.stallsTotal}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Flushed Insns</div><div class="wavesim-stat-val" style="color:${res.flushesTotal ? 'var(--rose)' : 'var(--emerald)'}">${res.flushesTotal}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Est. CPI</div><div class="wavesim-stat-val">${res.cpi}</div></div>
      </div>

      <div class="eng-truth-wrap">
        <table class="eng-truth-table">
          <thead><tr><th style="text-align:left">Instruction</th>${cols.map((c) => `<th>C${c}</th>`).join('')}<th>Note</th></tr></thead>
          <tbody>
            ${res.rows.map((r) => `
              <tr>
                <td class="mono" style="text-align:left;font-weight:700">${S.esc(r.text)}</td>
                ${cols.map((c) => {
                  const st = r.stages.find((x) => x.c === c);
                  if (!st) return '<td></td>';
                  const bg = st.s === 'ST' ? 'rgba(251,191,36,0.22)' : st.s === 'FL' ? 'rgba(251,113,133,0.24)' : 'rgba(56,189,248,0.16)';
                  const col = st.s === 'ST' ? 'var(--amber)' : st.s === 'FL' ? 'var(--rose)' : 'var(--primary)';
                  return `<td class="mono" style="background:${bg};color:${col};font-weight:800">${st.s}</td>`;
                }).join('')}
                <td><span class="badge ${r.status === 'FLUSH' ? 'badge-rose' : r.status === 'STALL' ? 'badge-amber' : 'badge-emerald'}">${r.status}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <details class="eng-faq-item">
        <summary>Interview Question: Why can't EX→EX forwarding eliminate the LW→ADD stall?</summary>
        <p>An ALU instruction computes its result at the end of EX, so EX→EX bypass delivers it in time for the next instruction's EX. A load (LW) does not read memory data until the end of MEM, forcing 1 stall bubble unless a compiler schedules an independent instruction between LW and ADD.</p>
      </details>
    `;
  }

  function renderCache() {
    const addrs = parseAddrs(cacheInput);
    const res = simulateCache(addrs, cacheMode);
    return `
      <div class="lab-controls-grid">
        <div class="field"><label for="maCacheMode">Cache Organization</label>
          <select class="select" id="maCacheMode">
            <option value="dm" ${cacheMode === 'dm' ? 'selected' : ''}>Direct-Mapped (4 sets × 1 way)</option>
            <option value="2way" ${cacheMode === '2way' ? 'selected' : ''}>2-Way Set-Assoc (2 sets × 2 ways, LRU)</option>
          </select>
        </div>
        <div class="field"><label for="maCacheIn">Block Addr Stream (comma-sep)</label>
          <input class="input mono" id="maCacheIn" type="text" maxlength="100" value="${S.esc(cacheInput)}" />
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-sm" data-ma-pre="0, 4, 0, 4, 0, 4">Conflict Thrash (0,4,0,4…)</button>
        <button type="button" class="btn btn-sm" data-ma-pre="0, 1, 2, 3, 0, 1, 2, 3">Loop Reuse (0..3×2)</button>
        <button type="button" class="btn btn-sm btn-primary" id="maCacheRun">Run Trace</button>
      </div>

      <div class="wavesim-strip">
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Hits / Misses</div><div class="wavesim-stat-val">${res.hits} / ${res.misses}</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Hit Rate</div><div class="wavesim-stat-val" style="color:${res.hitRate >= 50 ? 'var(--emerald)' : 'var(--rose)'}">${res.hitRate}%</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Miss Rate</div><div class="wavesim-stat-val">${res.missRate}%</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Topology</div><div class="wavesim-stat-val" style="font-size:0.74rem">${S.esc(res.mode)}</div></div>
      </div>

      <div class="eng-truth-wrap">
        <table class="eng-truth-table">
          <thead><tr><th>#</th><th>Addr</th><th>Set</th><th>Tag</th><th>Way</th><th>Result</th><th>Evicted</th></tr></thead>
          <tbody>
            ${res.trace.map((t) => `
              <tr class="${t.result === 'HIT' ? 'eng-row-xfer' : ''}">
                <td class="mono">${t.step + 1}</td>
                <td class="mono">${t.addr}</td>
                <td class="mono">S${t.setIdx}</td>
                <td class="mono">${t.tag}</td>
                <td class="mono">W${t.way}</td>
                <td class="mono" style="color:${t.result === 'HIT' ? 'var(--emerald)' : 'var(--rose)'};font-weight:800">${t.result}</td>
                <td class="mono">${t.evicted == null ? '—' : t.evicted}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <details class="eng-faq-item">
        <summary>Interview Question: Why does 2-way set-associative eliminate thrashing on 0, 4, 0, 4…?</summary>
        <p>In a 4-set direct-mapped cache, blocks 0 and 4 both map to Set 0 and evict each other on every access (0% hits). A 2-way set-associative cache holds both tags simultaneously in Set 0, turning every subsequent access into a HIT.</p>
      </details>
    `;
  }

  function render(mount) {
    if (!mount) return;
    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Microarchitecture Lab</span>
              <span class="badge badge-amber">Architectural JS Model</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">5-Stage Pipeline Hazards &amp; Cache Associativity</h2>
          </div>
          <div class="cdclab-tabs">
            <button type="button" class="cdclab-tab ${subTab === 'pipe' ? 'active' : ''}" data-ma-tab="pipe">5-Stage Pipeline</button>
            <button type="button" class="cdclab-tab ${subTab === 'cache' ? 'active' : ''}" data-ma-tab="cache">Cache &amp; LRU</button>
          </div>
        </div>
        <div class="lab-honesty-note">
          <strong>Scope Note:</strong> Deterministic JavaScript educational model for pipeline scheduling and cache replacement (NOT gem5, Spike, or cycle-accurate RTL simulation).
        </div>
        ${subTab === 'pipe' ? renderPipe() : renderCache()}
      </div>
    `;

    mount.querySelectorAll('[data-ma-tab]').forEach((b) => {
      b.addEventListener('click', () => { subTab = b.dataset.maTab; render(mount); });
    });
    const ps = mount.querySelector('#maProgSel');
    if (ps) ps.addEventListener('change', (e) => { pipeKey = e.target.value; render(mount); });
    const fb = mount.querySelector('#maFwdBtn');
    if (fb) fb.addEventListener('click', () => { fwdOn = !fwdOn; render(mount); });
    const pb = mount.querySelector('#maPredBtn');
    if (pb) pb.addEventListener('click', () => { predTaken = !predTaken; render(mount); });

    const cm = mount.querySelector('#maCacheMode');
    if (cm) cm.addEventListener('change', (e) => { cacheMode = e.target.value; render(mount); });
    const runC = mount.querySelector('#maCacheRun');
    if (runC) runC.addEventListener('click', () => {
      const ci = mount.querySelector('#maCacheIn');
      cacheInput = S.safeStr(ci ? ci.value : cacheInput, 100, '0, 4, 0, 4');
      render(mount);
    });
    mount.querySelectorAll('[data-ma-pre]').forEach((b) => {
      b.addEventListener('click', () => { cacheInput = b.dataset.maPre; render(mount); });
    });
  }

  return { PIPE_PROGRAMS, simulatePipeline, simulateCache, render };
})();
