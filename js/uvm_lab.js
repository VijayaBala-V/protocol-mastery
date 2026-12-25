'use strict';
/**
 * PM.UvmLab — Interactive Verification & UVM Architecture Lab (PM 2.0 — Feature F6)
 *
 * Covers:
 *   1) Interactive UVM Testbench Topology & TLM Port/Export Explorer (inline SVG)
 *   2) UVM Phase Execution Stepper (Top-Down vs Bottom-Up vs Parallel run_phase)
 *   3) Code & Functional Coverage Closure Calculator + Gap Diagnosis Matrix
 *
 * Low-RAM Android design: pure deterministic JS, zero background timers, renders lazily.
 * Clearly labeled as an educational verification architecture model (NOT VCS/Questa/Xcelium).
 */
window.PM = window.PM || {};

PM.UvmLab = (function () {
  const S = PM.Sec;
  let subTab = 'topo'; // 'topo' | 'phase' | 'cov'
  let selCompId = 'driver';
  let phaseIdx = 0;

  const COMPONENTS = [
    { id: 'test',       name: 'uvm_test',       base: 'uvm_test',       conn: 'Creates uvm_env; configures uvm_config_db; starts top-level sequence.', trap: 'Never put pin-level driving directly inside uvm_test — keep it in the agent driver.' },
    { id: 'env',        name: 'uvm_env',        base: 'uvm_env',        conn: 'Instantiates agent(s), scoreboard, and coverage subscriber; connects monitor.ap → sb/cov.', trap: 'Make environments reusable across block-level and SoC-level verification.' },
    { id: 'sequencer',  name: 'uvm_sequencer',  base: 'uvm_sequencer',  conn: 'Arbitrates sequences and sends seq_items to driver via seq_item_export (pull model).', trap: 'Driver pulls items via seq_item_port.get_next_item(req) and MUST call item_done().' },
    { id: 'driver',     name: 'uvm_driver',     base: 'uvm_driver',     conn: 'Pulls transactions from sequencer (seq_item_port) and drives DUT pins via virtual interface.', trap: 'Never read DUT response inside driver for checking — let the monitor observe pins independently!' },
    { id: 'monitor',    name: 'uvm_monitor',    base: 'uvm_monitor',    conn: 'Passively samples DUT virtual interface and broadcasts transactions via uvm_analysis_port.', trap: 'Monitors must NEVER drive DUT signals (stay passive so active & passive agents reuse the same monitor).' },
    { id: 'scoreboard', name: 'uvm_scoreboard', base: 'uvm_scoreboard', conn: 'Receives observed items via analysis_imp/fifo; compares against golden reference model.', trap: 'Handle out-of-order IDs (AXI4) using associative queues keyed by transaction ID.' },
    { id: 'coverage',   name: 'uvm_subscriber', base: 'uvm_subscriber', conn: 'Receives monitor analysis_port transactions and calls covergroup.sample().', trap: 'Functional coverage measures WHAT you tested — NOT whether the output was correct!' }
  ];

  const PHASES = [
    { name: 'build_phase',             dir: 'Top-Down',  time: '0 (func)',    doTxt: 'Instantiate child components via factory (::type_id::create), fetch uvm_config_db settings.' },
    { name: 'connect_phase',           dir: 'Bottom-Up', time: '0 (func)',    doTxt: 'Wire TLM ports/exports (driver.seq_item_port.connect(sqr.seq_item_export), monitor.ap.connect(sb.imp)).' },
    { name: 'end_of_elaboration_phase',dir: 'Bottom-Up', time: '0 (func)',    doTxt: 'Finalize topology adjustments, print hierarchy (uvm_top.print_topology()).' },
    { name: 'start_of_simulation_phase',dir:'Bottom-Up', time: '0 (func)',    doTxt: 'Open logs/trace files and initialize banners right before simulation time starts advancing.' },
    { name: 'run_phase',               dir: 'Parallel',  time: 'Consumes #t', doTxt: 'Task phase! All components execute concurrently. Use phase.raise_objection() / drop_objection().' },
    { name: 'extract_phase',           dir: 'Bottom-Up', time: '0 (func)',    doTxt: 'Collect final counters, queues, and coverage metrics after all objections drop.' },
    { name: 'check_phase',             dir: 'Bottom-Up', time: '0 (func)',    doTxt: 'Verify scoreboards are empty (no dangling/unmatched transactions!) and check error counts.' },
    { name: 'report_phase',            dir: 'Bottom-Up', time: '0 (func)',    doTxt: 'Print PASS/FAIL summary and final simulation report.' },
    { name: 'final_phase',             dir: 'Top-Down',  time: '0 (func)',    doTxt: 'Last cleanup hook before simulator exits.' }
  ];

  function computeCoverage(raw) {
    const stmt = S.clampNum(raw.stmt, 0, 100, 92);
    const branch = S.clampNum(raw.branch, 0, 100, 84);
    const toggle = S.clampNum(raw.toggle, 0, 100, 78);
    const fsm = S.clampNum(raw.fsm, 0, 100, 90);
    const func = S.clampNum(raw.func, 0, 100, 72);
    const codeAvg = Math.round(((stmt + branch + toggle + fsm) / 4) * 10) / 10;
    const signoffOk = codeAvg >= 95 && func >= 95;

    let diagnosis = 'Coverage targets MET (≥95% Code & ≥95% Functional) — review waivers before tape-out.';
    if (codeAvg >= 90 && func < 85) {
      diagnosis = 'High Code / Low Functional: You exercised lines, but missed corner scenarios/cross bins! Add targeted constrained-random sequences or directed tests.';
    } else if (codeAvg < 85 && func >= 90) {
      diagnosis = 'Low Code / High Functional: Your functional covergroup may be incomplete, OR dead/unreachable RTL branches remain — inspect unhit branches and review RTL.';
    } else if (!signoffOk) {
      diagnosis = 'Both Code and Functional coverage below 95% sign-off target. Focus first on unhit FSM transitions, error paths (SLVERR/overflow), and cross bins.';
    }

    return { stmt, branch, toggle, fsm, func, codeAvg, signoffOk, diagnosis };
  }

  let covCfg = { stmt: 92, branch: 84, toggle: 78, fsm: 90, func: 72 };

  function buildTopoSvg(activeId) {
    const box = (id, x, y, w, h, lbl, sub) => {
      const act = id === activeId;
      const stroke = act ? '#34d399' : '#38bdf8';
      const fill = act ? 'rgba(52,211,153,0.18)' : 'rgba(56,189,248,0.1)';
      return `
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="${act ? '2.4' : '1.5'}"/>
        <text x="${x + w / 2}" y="${y + h / 2 - 2}" fill="currentColor" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">${S.escXml(lbl)}</text>
        <text x="${x + w / 2}" y="${y + h / 2 + 12}" fill="#94a3b8" font-size="7.5" font-family="monospace" text-anchor="middle">${S.escXml(sub)}</text>
      `;
    };
    return `
      <div class="eng-svg-box">
        <svg viewBox="0 0 700 208" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UVM Testbench Topology">
          <rect x="14" y="10" width="672" height="186" rx="10" fill="none" stroke="#6e83a6" stroke-dasharray="5 4"/>
          <text x="26" y="25" fill="#94a3b8" font-size="9" font-family="monospace" font-weight="700">uvm_test → uvm_env</text>
          ${box('test', 28, 36, 112, 46, 'uvm_test', 'config + seq')}
          ${box('env', 162, 36, 112, 46, 'uvm_env', 'container')}
          ${box('sequencer', 300, 36, 116, 46, 'sequencer', 'seq_item_exp')}
          ${box('driver', 300, 108, 116, 46, 'driver', 'seq_item_port')}
          ${box('monitor', 444, 108, 116, 46, 'monitor', 'analysis_port')}
          ${box('scoreboard', 444, 36, 116, 46, 'scoreboard', 'analysis_imp')}
          ${box('coverage', 576, 36, 98, 46, 'coverage', 'covergroup')}
          <rect x="330" y="168" width="200" height="22" rx="5" fill="rgba(251,191,36,0.16)" stroke="#fbbf24" stroke-width="1.5"/>
          <text x="430" y="182" fill="#fbbf24" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">DUT (via virtual interface)</text>
          <line x1="140" y1="59" x2="162" y2="59" stroke="#38bdf8" stroke-width="1.6"/>
          <line x1="274" y1="59" x2="300" y2="59" stroke="#38bdf8" stroke-width="1.6"/>
          <line x1="358" y1="82" x2="358" y2="108" stroke="#34d399" stroke-width="2"/>
          <line x1="502" y1="108" x2="502" y2="82" stroke="#a78bfa" stroke-width="2"/>
          <line x1="560" y1="59" x2="576" y2="59" stroke="#a78bfa" stroke-width="1.8"/>
          <line x1="358" y1="154" x2="380" y2="168" stroke="#fbbf24" stroke-width="1.8"/>
          <line x1="502" y1="154" x2="480" y2="168" stroke="#fbbf24" stroke-width="1.8"/>
        </svg>
      </div>
    `;
  }

  function renderTopo() {
    const comp = COMPONENTS.find((c) => c.id === selCompId) || COMPONENTS[0];
    return `
      ${buildTopoSvg(comp.id)}
      <div class="cdclab-tabs">
        ${COMPONENTS.map((c) => `<button type="button" class="cdclab-tab ${c.id === comp.id ? 'active' : ''}" data-uv-comp="${S.esc(c.id)}">${S.esc(c.name)}</button>`).join('')}
      </div>
      <div class="panel" style="padding:12px;background:var(--surface-2)">
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">
          <span class="badge badge-primary mono">${S.esc(comp.name)}</span>
          <span class="badge badge-neutral mono">extends ${S.esc(comp.base)}</span>
        </div>
        <div style="font-size:0.86rem;color:var(--text-2);margin-bottom:6px"><strong>Role &amp; TLM Wiring:</strong> ${S.esc(comp.conn)}</div>
        <div style="font-size:0.83rem;color:var(--amber)"><strong>Common Trap:</strong> ${S.esc(comp.trap)}</div>
      </div>
      <details class="eng-faq-item">
        <summary>Interview Question: Why use uvm_analysis_port instead of direct function calls?</summary>
        <p>analysis_port implements a 1-to-many broadcast (observer) pattern. A monitor can stay completely decoupled and connect to 0, 1, or N subscribers (scoreboard, coverage, logger) without modifying monitor code.</p>
      </details>
    `;
  }

  function renderPhase() {
    const p = PHASES[phaseIdx % PHASES.length];
    return `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button type="button" class="btn btn-sm" id="uvPhPrev" ${phaseIdx === 0 ? 'disabled' : ''}>◀ Prev Phase</button>
        <button type="button" class="btn btn-sm btn-primary" id="uvPhNext" ${phaseIdx >= PHASES.length - 1 ? 'disabled' : ''}>Next Phase ▶</button>
        <span class="mono" style="font-size:0.78rem;color:var(--primary)">${phaseIdx + 1}/${PHASES.length} · ${S.esc(p.dir)} · ${S.esc(p.time)}</span>
      </div>
      <div class="eng-truth-wrap">
        <table class="eng-truth-table">
          <thead><tr><th>#</th><th style="text-align:left">Phase</th><th>Order</th><th>Time?</th></tr></thead>
          <tbody>
            ${PHASES.map((ph, i) => `
              <tr class="${i === phaseIdx ? 'eng-row-active' : ''}" data-uv-ph="${i}" style="cursor:pointer">
                <td class="mono">${i + 1}</td>
                <td class="mono" style="text-align:left;font-weight:700">${S.esc(ph.name)}</td>
                <td><span class="badge ${ph.dir === 'Top-Down' ? 'badge-primary' : ph.dir === 'Parallel' ? 'badge-emerald' : 'badge-violet'}">${S.esc(ph.dir)}</span></td>
                <td class="mono">${S.esc(ph.time)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="cdclab-tip" style="margin:0"><strong>${S.esc(p.name)}:</strong> ${S.esc(p.doTxt)}</div>
    `;
  }

  function renderCov() {
    const r = computeCoverage(covCfg);
    const inputs = [
      ['stmt', 'Statement (%)'],
      ['branch', 'Branch (%)'],
      ['toggle', 'Toggle (%)'],
      ['fsm', 'FSM (%)'],
      ['func', 'Functional Covergroup (%)']
    ];
    return `
      <div class="lab-controls-grid">
        ${inputs.map(([k, lbl]) => `<div class="field"><label for="uv_${k}">${S.esc(lbl)}</label><input class="input mono" id="uv_${k}" type="number" min="0" max="100" value="${r[k]}" /></div>`).join('')}
      </div>
      <div class="wavesim-strip">
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Code Avg</div><div class="wavesim-stat-val" style="color:${r.codeAvg >= 95 ? 'var(--emerald)' : 'var(--amber)'}">${r.codeAvg}%</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Functional</div><div class="wavesim-stat-val" style="color:${r.func >= 95 ? 'var(--emerald)' : 'var(--amber)'}">${r.func}%</div></div>
        <div class="wavesim-stat"><div class="wavesim-stat-lbl">Sign-Off</div><div class="wavesim-stat-val" style="color:${r.signoffOk ? 'var(--emerald)' : 'var(--rose)'}">${r.signoffOk ? 'READY ✓' : 'HOLES OPEN'}</div></div>
      </div>
      <div class="${r.signoffOk ? 'rtl-fix-card' : 'rtl-bug-card'}" style="margin:0">${S.esc(r.diagnosis)}</div>
    `;
  }

  function render(mount) {
    if (!mount) return;
    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">Verification &amp; UVM Lab</span>
              <span class="badge badge-amber">Interactive Architecture Guide</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">UVM Topology, Phase Order &amp; Coverage Closure</h2>
          </div>
          <div class="cdclab-tabs">
            <button type="button" class="cdclab-tab ${subTab === 'topo' ? 'active' : ''}" data-uv-tab="topo">Topology &amp; TLM</button>
            <button type="button" class="cdclab-tab ${subTab === 'phase' ? 'active' : ''}" data-uv-tab="phase">Phase Stepper</button>
            <button type="button" class="cdclab-tab ${subTab === 'cov' ? 'active' : ''}" data-uv-tab="cov">Coverage Closure</button>
          </div>
        </div>
        ${subTab === 'topo' ? renderTopo() : subTab === 'phase' ? renderPhase() : renderCov()}
      </div>
    `;

    mount.querySelectorAll('[data-uv-tab]').forEach((b) => {
      b.addEventListener('click', () => { subTab = b.dataset.uvTab; render(mount); });
    });
    mount.querySelectorAll('[data-uv-comp]').forEach((b) => {
      b.addEventListener('click', () => { selCompId = b.dataset.uvComp; render(mount); });
    });
    const pv = mount.querySelector('#uvPhPrev');
    if (pv) pv.addEventListener('click', () => { phaseIdx = Math.max(0, phaseIdx - 1); render(mount); });
    const nx = mount.querySelector('#uvPhNext');
    if (nx) nx.addEventListener('click', () => { phaseIdx = Math.min(PHASES.length - 1, phaseIdx + 1); render(mount); });
    mount.querySelectorAll('[data-uv-ph]').forEach((tr) => {
      tr.addEventListener('click', () => { phaseIdx = Number(tr.dataset.uvPh) || 0; render(mount); });
    });
    ['stmt', 'branch', 'toggle', 'fsm', 'func'].forEach((k) => {
      const inp = mount.querySelector('#uv_' + k);
      if (inp) inp.addEventListener('change', () => { covCfg[k] = S.clampNum(inp.value, 0, 100, 0); render(mount); });
    });
  }

  return { COMPONENTS, PHASES, computeCoverage, render };
})();
