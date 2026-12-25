'use strict';
/**
 * PM.StaLab — Interactive STA Timing Slack & SDC Constraint Playground
 *
 * Computes setup slack, hold slack, arrival/required times, and Fmax in pure JS
 * using standard single-cycle launch-to-capture equations, plus generates live
 * SDC constraint templates. (Educational calculator — NOT PrimeTime/Tempus.)
 */
window.PM = window.PM || {};

PM.StaLab = (function () {
  const S = PM.Sec;

  const PRESETS = {
    clean: {
      label: 'Clean 500 MHz Path',
      tClk: 2.0, tSkew: 0.05, tUncSu: 0.1, tUncH: 0.05,
      tCqMax: 0.25, tCqMin: 0.12, tCombMax: 1.25, tCombMin: 0.35, tSu: 0.15, tH: 0.08
    },
    setup_fail: {
      label: 'Setup Violation (Deep Comb)',
      tClk: 2.0, tSkew: -0.08, tUncSu: 0.12, tUncH: 0.05,
      tCqMax: 0.28, tCqMin: 0.14, tCombMax: 1.78, tCombMin: 0.45, tSu: 0.18, tH: 0.08
    },
    hold_fail: {
      label: 'Hold Violation (Fast Path + Skew)',
      tClk: 5.0, tSkew: 0.28, tUncSu: 0.1, tUncH: 0.08,
      tCqMax: 0.3, tCqMin: 0.09, tCombMax: 0.85, tCombMin: 0.08, tSu: 0.15, tH: 0.12
    },
    neg_skew: {
      label: 'Negative Skew (Hurts Setup)',
      tClk: 2.5, tSkew: -0.25, tUncSu: 0.1, tUncH: 0.05,
      tCqMax: 0.25, tCqMin: 0.12, tCombMax: 1.85, tCombMin: 0.4, tSu: 0.15, tH: 0.08
    }
  };

  let cfg = Object.assign({}, PRESETS.clean);
  let activePreset = 'clean';
  let subTab = 'single'; // single | mcp | genio | sdc_check
  let mcpCfg = { nSetup: 3, nHold: 2, tClk: 2.0, tCombMax: 4.9, tCombMin: 0.25, tCq: 0.2, tSu: 0.15, tH: 0.08 };
  let genCfg = { masterPeriod: 2.0, divideBy: 4, inExtMax: 0.65, outExtMax: 0.55, tCq: 0.22, tSu: 0.15 };
  let sdcDraft = `# Paste SDC constraints to check for common mistakes\ncreate_clock -name clk_wr -period 4.0 [get_ports clk_wr]\nset_false_path -from [get_cells wr_gray_q*] -to [get_cells rd_s1_q*]\nset_multicycle_path 3 -setup -from [get_cells mult_a*] -to [get_cells mult_y*]`;
  let ocvLatePct = 0;
  let ocvEarlyPct = 0;

  function round3(v) {
    return Math.round(v * 1000) / 1000;
  }

  function computeSta(raw) {
    const tClk = S.clampNum(raw.tClk, 0.2, 100, 2.0);
    const tSkew = S.clampNum(raw.tSkew, -5, 5, 0);
    const tUncSu = S.clampNum(raw.tUncSu, 0, 5, 0.1);
    const tUncH = S.clampNum(raw.tUncH, 0, 5, 0.05);
    const tCqMax = S.clampNum(raw.tCqMax, 0, 20, 0.25);
    const tCqMin = S.clampNum(raw.tCqMin, 0, tCqMax, Math.min(0.12, tCqMax));
    const tCombMax = S.clampNum(raw.tCombMax, 0, 100, 1.25);
    const tCombMin = S.clampNum(raw.tCombMin, 0, tCombMax, Math.min(0.35, tCombMax));
    const tSu = S.clampNum(raw.tSu, 0, 5, 0.15);
    const tH = S.clampNum(raw.tH, 0, 5, 0.08);
    const latePct = S.clampNum(raw.ocvLatePct != null ? raw.ocvLatePct : 0, 0, 25, 0);
    const earlyPct = S.clampNum(raw.ocvEarlyPct != null ? raw.ocvEarlyPct : 0, 0, 25, 0);

    const lateFactor = 1 + (latePct / 100);
    const earlyFactor = 1 - (earlyPct / 100);

    const setupArrival = (tCqMax + tCombMax) * lateFactor;
    const setupRequired = tClk + tSkew - tSu - tUncSu;
    const setupSlack = setupRequired - setupArrival;

    const holdArrival = (tCqMin + tCombMin) * earlyFactor;
    const holdRequired = tSkew + tH + tUncH;
    const holdSlack = holdArrival - holdRequired;

    const minPeriod = ((tCqMax + tCombMax) * lateFactor) + tSu + tUncSu - tSkew;
    const fMaxMHz = minPeriod > 0.05 ? (1000 / minPeriod) : 0;
    const targetMHz = 1000 / tClk;

    const tips = [];
    if (setupSlack < 0) {
      tips.push(`Setup VIOLATED by ${round3(Math.abs(setupSlack))} ns: pipeline/retime logic, reduce fanout/comb depth, use faster VT cells, or increase T_clk to ≥ ${round3(minPeriod)} ns.`);
    }
    if (holdSlack < 0) {
      tips.push(`Hold VIOLATED by ${round3(Math.abs(holdSlack))} ns: add delay buffers on the fast path or reduce positive clock skew. Note: slowing down T_clk does NOT fix hold violations!`);
    }
    if (setupSlack >= 0 && holdSlack >= 0) {
      tips.push('Both Setup and Hold checks PASS for this single-cycle launch-to-capture path (verify across all PVT corners in STA sign-off).');
    }

    return {
      tClk: round3(tClk), targetMHz: round3(targetMHz),
      tSkew: round3(tSkew), tUncSu: round3(tUncSu), tUncH: round3(tUncH),
      tCqMax: round3(tCqMax), tCqMin: round3(tCqMin),
      tCombMax: round3(tCombMax), tCombMin: round3(tCombMin),
      tSu: round3(tSu), tH: round3(tH),
      ocvLatePct: round3(latePct), ocvEarlyPct: round3(earlyPct),
      setupArrival: round3(setupArrival), setupRequired: round3(setupRequired), setupSlack: round3(setupSlack),
      holdArrival: round3(holdArrival), holdRequired: round3(holdRequired), holdSlack: round3(holdSlack),
      minPeriod: round3(minPeriod), fMaxMHz: round3(fMaxMHz),
      setupOk: setupSlack >= 0, holdOk: holdSlack >= 0, tips
    };
  }

  function computeMulticycle(raw) {
    const nSetup = S.clampInt(raw.nSetup, 2, 8, 3);
    const nHold = S.clampInt(raw.nHold, 0, nSetup, nSetup - 1);
    const tClk = S.clampNum(raw.tClk, 0.2, 100, 2.0);
    const tCombMax = S.clampNum(raw.tCombMax, 0, 200, 4.9);
    const tCombMin = S.clampNum(raw.tCombMin, 0, tCombMax, 0.25);
    const tCq = S.clampNum(raw.tCq, 0, 20, 0.2);
    const tSu = S.clampNum(raw.tSu, 0, 5, 0.15);
    const tH = S.clampNum(raw.tH, 0, 5, 0.08);

    const setupEdge = nSetup * tClk;
    const holdEdge = (nSetup - 1 - nHold) * tClk;
    const setupSlack = (setupEdge - tSu) - (tCq + tCombMax);
    const holdSlack = (tCq + tCombMin) - (holdEdge + tH);
    const holdBug = nHold !== (nSetup - 1);

    const sdc = `set_multicycle_path ${nSetup} -setup -from [get_cells launch_q*] -to [get_cells capture_q*]\nset_multicycle_path ${nHold} -hold  -from [get_cells launch_q*] -to [get_cells capture_q*]`;
    return {
      nSetup, nHold, tClk: round3(tClk),
      setupEdge: round3(setupEdge), holdEdge: round3(holdEdge),
      setupSlack: round3(setupSlack), holdSlack: round3(holdSlack),
      setupOk: setupSlack >= 0, holdOk: holdSlack >= 0,
      holdBug, sdc
    };
  }

  function computeGenIo(raw) {
    const masterPeriod = S.clampNum(raw.masterPeriod, 0.2, 100, 2.0);
    const divideBy = S.clampInt(raw.divideBy, 2, 16, 4);
    const inExtMax = S.clampNum(raw.inExtMax, 0, 50, 0.65);
    const outExtMax = S.clampNum(raw.outExtMax, 0, 50, 0.55);
    const tCq = S.clampNum(raw.tCq, 0, 20, 0.22);
    const tSu = S.clampNum(raw.tSu, 0, 5, 0.15);

    const genPeriod = masterPeriod * divideBy;
    const genFreqMHz = 1000 / genPeriod;
    const inBudget = genPeriod - inExtMax - tSu;
    const outBudget = genPeriod - outExtMax - tCq;
    const sdc = `# Generated clock & I/O timing budget template
create_clock -name clk_root -period ${round3(masterPeriod)} [get_ports clk_root]
create_generated_clock -name clk_div${divideBy} -source [get_ports clk_root] -divide_by ${divideBy} [get_pins u_div/clk_q]
set_clock_groups -asynchronous -group {clk_root clk_div${divideBy}} -group {clk_ext}
set_input_delay  -clock clk_div${divideBy} -max ${round3(inExtMax)}  [get_ports data_in*]
set_output_delay -clock clk_div${divideBy} -max ${round3(outExtMax)} [get_ports data_out*]`;

    return {
      masterPeriod: round3(masterPeriod), divideBy,
      genPeriod: round3(genPeriod), genFreqMHz: round3(genFreqMHz),
      inBudget: round3(inBudget), outBudget: round3(outBudget),
      inOk: inBudget >= 0, outOk: outBudget >= 0,
      sdc
    };
  }

  function inspectSdc(rawText) {
    const text = S.safeStr(rawText, 8000, '');
    const findings = [];
    if (!/\bcreate_clock\b/i.test(text)) {
      findings.push({ sev: 'WARNING', rule: 'SDC-NOCLK', msg: 'No create_clock definition found — register paths may remain unconstrained.' });
    }
    if (/set_false_path[^\n]*gray/i.test(text)) {
      findings.push({ sev: 'ERROR', rule: 'SDC-FP-GRAY', msg: 'Blind set_false_path on a Gray pointer removes bus-skew bounds! Prefer set_max_delay -datapath_only < 1 launch period.' });
    }
    if (/set_false_path[^\n]*get_clocks/i.test(text)) {
      findings.push({ sev: 'WARNING', rule: 'SDC-FP-CLK', msg: 'Broad set_false_path between clocks hides skew & CDC structure errors; prefer set_clock_groups -asynchronous and inspect real CDC hardware.' });
    }
    const mcpSetup = /set_multicycle_path[^\n]*-setup/i.test(text);
    const mcpHold = /set_multicycle_path[^\n]*-hold/i.test(text);
    if (mcpSetup && !mcpHold) {
      findings.push({ sev: 'ERROR', rule: 'SDC-MCP-NOHOLD', msg: 'set_multicycle_path -setup found without matching -hold (N-1)! Default hold check shifts forward and causes massive hold violations.' });
    }
    if (/create_generated_clock/i.test(text) && !/-source\b/i.test(text)) {
      findings.push({ sev: 'ERROR', rule: 'SDC-GEN-MISS', msg: 'create_generated_clock is missing required -source reference pin/port.' });
    }
    if (!/set_input_delay|set_output_delay/i.test(text)) {
      findings.push({ sev: 'INFO', rule: 'SDC-NOIO', msg: 'No set_input_delay / set_output_delay found (confirm whether block is core-only or missing I/O budgets).' });
    }
    return findings;
  }

  function buildSdc(r) {
    const half = round3(r.tClk / 2);
    const maxDelay = round3(Math.min(r.tClk, 5.0));
    return `# Educational SDC Template (verify units & object names in PrimeTime / Tempus / Vivado)
create_clock -name clk_core -period ${r.tClk} -waveform {0 ${half}} [get_ports clk_core]
set_clock_uncertainty -setup ${r.tUncSu} [get_clocks clk_core]
set_clock_uncertainty -hold  ${r.tUncH}  [get_clocks clk_core]

# Example async domain isolation (never substitute for real CDC hardware!)
set_clock_groups -asynchronous -group {clk_core} -group {clk_aux}

# Bound Gray-pointer bus skew (< 1 launch period) instead of blind set_false_path
set_max_delay -datapath_only ${maxDelay} -from [get_cells wr_gray_q*] -to [get_cells rd_sync1_q*]`;
  }

  function buildPathSvg(r) {
    const suCol = r.setupOk ? '#34d399' : '#fb7185';
    const hdCol = r.holdOk ? '#34d399' : '#fb7185';
    return `
      <svg viewBox="0 0 700 185" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="STA Launch to Capture Timing Path">
        <defs>
          <marker id="staArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/>
          </marker>
        </defs>
        <rect x="26" y="34" width="110" height="72" rx="10" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" stroke-width="2"/>
        <text x="81" y="64" fill="currentColor" font-size="12" font-family="monospace" font-weight="800" text-anchor="middle">LAUNCH FF</text>
        <text x="81" y="84" fill="#38bdf8" font-size="9.5" font-family="monospace" text-anchor="middle">t_cq ${r.tCqMin}/${r.tCqMax}ns</text>

        <rect x="220" y="34" width="210" height="72" rx="12" fill="rgba(167,139,250,0.14)" stroke="#a78bfa" stroke-width="2"/>
        <text x="325" y="64" fill="currentColor" font-size="12" font-family="monospace" font-weight="800" text-anchor="middle">COMBINATIONAL LOGIC</text>
        <text x="325" y="84" fill="#a78bfa" font-size="9.5" font-family="monospace" text-anchor="middle">min ${r.tCombMin}ns · max ${r.tCombMax}ns</text>

        <rect x="520" y="34" width="146" height="72" rx="10" fill="rgba(52,211,153,0.12)" stroke="${suCol}" stroke-width="2"/>
        <text x="593" y="64" fill="currentColor" font-size="12" font-family="monospace" font-weight="800" text-anchor="middle">CAPTURE FF</text>
        <text x="593" y="84" fill="#94a3b8" font-size="9.5" font-family="monospace" text-anchor="middle">t_su ${r.tSu} · t_h ${r.tH}ns</text>

        <line x1="136" y1="70" x2="218" y2="70" stroke="#38bdf8" stroke-width="2.4" marker-end="url(#staArr)"/>
        <line x1="430" y1="70" x2="518" y2="70" stroke="#38bdf8" stroke-width="2.4" marker-end="url(#staArr)"/>

        <path d="M81,148 L81,108" fill="none" stroke="#fbbf24" stroke-width="2" marker-end="url(#staArr)"/>
        <path d="M81,148 L593,148 L593,108" fill="none" stroke="#fbbf24" stroke-width="2" marker-end="url(#staArr)"/>
        <text x="337" y="140" fill="#fbbf24" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">T_clk = ${r.tClk} ns (${r.targetMHz} MHz) · Skew = ${r.tSkew >= 0 ? '+' : ''}${r.tSkew} ns</text>

        <rect x="148" y="158" width="190" height="22" rx="11" fill="rgba(15,23,42,0.55)" stroke="${suCol}" stroke-width="1.3"/>
        <text x="243" y="173" fill="${suCol}" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">SETUP: ${r.setupSlack >= 0 ? '+' : ''}${r.setupSlack} ns</text>

        <rect x="362" y="158" width="190" height="22" rx="11" fill="rgba(15,23,42,0.55)" stroke="${hdCol}" stroke-width="1.3"/>
        <text x="457" y="173" fill="${hdCol}" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">HOLD: ${r.holdSlack >= 0 ? '+' : ''}${r.holdSlack} ns</text>
      </svg>
    `;
  }

  function render(mount, opts) {
    if (!mount) return;
    const tabs = [
      ['single', 'Single-Cycle & OCV'],
      ['mcp', 'Multicycle Path'],
      ['genio', 'Gen Clock & I/O'],
      ['sdc_check', 'SDC Checker']
    ];
    let bodyHtml = '';
    let copyText = '';

    if (subTab === 'single') {
      const r = computeSta(Object.assign({}, cfg, { ocvLatePct, ocvEarlyPct }));
      const sdc = buildSdc(r);
      copyText = sdc;
      const fields = [
        ['tClk', 'Clock Period T_clk (ns)', 0.2, 100, 0.1],
        ['tSkew', 'Clock Skew (t_cap - t_lau, ns)', -5, 5, 0.01],
        ['tUncSu', 'Setup Uncertainty (ns)', 0, 5, 0.01],
        ['tUncH', 'Hold Uncertainty (ns)', 0, 5, 0.01],
        ['tCqMax', 't_cq Max (ns)', 0, 20, 0.01],
        ['tCqMin', 't_cq Min (ns)', 0, 20, 0.01],
        ['tCombMax', 't_comb Max (ns)', 0, 100, 0.05],
        ['tCombMin', 't_comb Min (ns)', 0, 100, 0.01],
        ['tSu', 'Setup Time t_su (ns)', 0, 5, 0.01],
        ['tH', 'Hold Time t_h (ns)', 0, 5, 0.01]
      ];
      bodyHtml = `
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${Object.keys(PRESETS).map((k) => `<button type="button" class="cdclab-tab ${activePreset === k ? 'active' : ''}" data-sta-pre="${S.esc(k)}">${S.esc(PRESETS[k].label)}</button>`).join('')}
        </div>
        <div class="wavesim-svg-wrap">${buildPathSvg(r)}</div>
        <div class="wavesim-strip">
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Setup Slack (Max)</div><div class="wavesim-stat-val" style="color:${r.setupOk ? 'var(--emerald)' : 'var(--rose)'}">${r.setupSlack >= 0 ? '+' : ''}${r.setupSlack} ns (${r.setupOk ? 'MET' : 'FAIL'})</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Hold Slack (Min)</div><div class="wavesim-stat-val" style="color:${r.holdOk ? 'var(--emerald)' : 'var(--rose)'}">${r.holdSlack >= 0 ? '+' : ''}${r.holdSlack} ns (${r.holdOk ? 'MET' : 'FAIL'})</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Target / Est. Fmax</div><div class="wavesim-stat-val" style="color:var(--primary)">${r.targetMHz} / ${r.fMaxMHz} MHz</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Setup Arr / Req</div><div class="wavesim-stat-val">${r.setupArrival} / ${r.setupRequired} ns</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Hold Arr / Req</div><div class="wavesim-stat-val">${r.holdArrival} / ${r.holdRequired} ns</div></div>
        </div>
        <div class="${r.setupOk && r.holdOk ? 'rtl-fix-card' : 'rtl-bug-card'}" style="margin:0">
          ${r.tips.map((t) => `<div style="font-size:0.84rem">${S.esc(t)}</div>`).join('')}
        </div>
        <div class="lab-controls-grid">
          ${fields.map(([k, lbl, mn, mx, stp]) => `<div class="field"><label for="sta_${k}">${S.esc(lbl)}</label><input class="input mono" id="sta_${k}" type="number" min="${mn}" max="${mx}" step="${stp}" value="${r[k]}" /></div>`).join('')}
          <div class="field"><label for="sta_ocvLate">OCV Late Derate (%)</label><input class="input mono" id="sta_ocvLate" type="number" min="0" max="25" step="1" value="${ocvLatePct}" /></div>
          <div class="field"><label for="sta_ocvEarly">OCV Early Derate (%)</label><input class="input mono" id="sta_ocvEarly" type="number" min="0" max="25" step="1" value="${ocvEarlyPct}" /></div>
        </div>
        <div class="cdclab-code-card fixed">
          <div class="cdclab-code-head"><span>GENERATED SDC CONSTRAINT TEMPLATE</span><button type="button" class="btn btn-sm btn-ghost" id="staCopySdc" style="padding:2px 8px;font-size:0.68rem">Copy SDC</button></div>
          <pre><code>${S.esc(sdc)}</code></pre>
        </div>
      `;
    } else if (subTab === 'mcp') {
      const m = computeMulticycle(mcpCfg);
      copyText = m.sdc;
      bodyHtml = `
        <p style="margin:0;color:var(--text-2);font-size:0.84rem">Configure <code>-setup N</code> and <code>-hold M</code> to see why forgetting <code>-hold (N-1)</code> shifts the hold check edge to <strong>(N-1) × T_clk</strong> and triggers massive hold violations!</p>
        <div class="lab-controls-grid">
          <div class="field"><label for="mcpN">Setup Multiplier (N)</label><input class="input mono" id="mcpN" type="number" min="2" max="8" value="${m.nSetup}" /></div>
          <div class="field"><label for="mcpH">Hold Multiplier (M)</label><input class="input mono" id="mcpH" type="number" min="0" max="${m.nSetup}" value="${m.nHold}" /></div>
          <div class="field"><label for="mcpT">T_clk (ns)</label><input class="input mono" id="mcpT" type="number" min="0.2" max="100" step="0.1" value="${m.tClk}" /></div>
          <div class="field"><label for="mcpCmax">t_comb Max (ns)</label><input class="input mono" id="mcpCmax" type="number" min="0" max="200" step="0.1" value="${mcpCfg.tCombMax}" /></div>
          <div class="field"><label for="mcpCmin">t_comb Min (ns)</label><input class="input mono" id="mcpCmin" type="number" min="0" max="200" step="0.05" value="${mcpCfg.tCombMin}" /></div>
        </div>
        <div class="wavesim-strip">
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Setup Check Edge</div><div class="wavesim-stat-val">${m.setupEdge} ns</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Hold Check Edge</div><div class="wavesim-stat-val" style="color:${m.holdBug ? 'var(--amber)' : 'var(--emerald)'}">${m.holdEdge} ns</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Setup Slack</div><div class="wavesim-stat-val" style="color:${m.setupOk ? 'var(--emerald)' : 'var(--rose)'}">${m.setupSlack >= 0 ? '+' : ''}${m.setupSlack} ns</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Hold Slack</div><div class="wavesim-stat-val" style="color:${m.holdOk ? 'var(--emerald)' : 'var(--rose)'}">${m.holdSlack >= 0 ? '+' : ''}${m.holdSlack} ns</div></div>
        </div>
        ${m.holdBug ? `<div class="rtl-bug-card" style="margin:0"><strong>Classic MCP Trap:</strong> For <code>-setup ${m.nSetup}</code>, normally pair <code>-hold ${m.nSetup - 1}</code> so hold remains checked at <strong>0 ns</strong> (same launch edge).</div>` : `<div class="rtl-fix-card" style="margin:0"><strong>✓ Proper MCP Pair:</strong> Hold check cleanly anchored at 0 ns while setup relaxes to ${m.setupEdge} ns.</div>`}
        <div class="cdclab-code-card fixed">
          <div class="cdclab-code-head"><span>MULTICYCLE SDC</span><button type="button" class="btn btn-sm btn-ghost" id="staCopySdc" style="padding:2px 8px;font-size:0.68rem">Copy SDC</button></div>
          <pre><code>${S.esc(m.sdc)}</code></pre>
        </div>
      `;
    } else if (subTab === 'genio') {
      const g = computeGenIo(genCfg);
      copyText = g.sdc;
      bodyHtml = `
        <div class="lab-controls-grid">
          <div class="field"><label for="genMp">Master Period (ns)</label><input class="input mono" id="genMp" type="number" min="0.2" max="100" step="0.1" value="${g.masterPeriod}" /></div>
          <div class="field"><label for="genDiv">Divide By</label><input class="input mono" id="genDiv" type="number" min="2" max="16" value="${g.divideBy}" /></div>
          <div class="field"><label for="genIn">Input Ext Max (ns)</label><input class="input mono" id="genIn" type="number" min="0" max="50" step="0.05" value="${genCfg.inExtMax}" /></div>
          <div class="field"><label for="genOut">Output Ext Max (ns)</label><input class="input mono" id="genOut" type="number" min="0" max="50" step="0.05" value="${genCfg.outExtMax}" /></div>
        </div>
        <div class="wavesim-strip">
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Generated Period</div><div class="wavesim-stat-val" style="color:var(--primary)">${g.genPeriod} ns</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Generated Freq</div><div class="wavesim-stat-val">${g.genFreqMHz} MHz</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Internal Input Budget</div><div class="wavesim-stat-val" style="color:${g.inOk ? 'var(--emerald)' : 'var(--rose)'}">${g.inBudget} ns</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Internal Output Budget</div><div class="wavesim-stat-val" style="color:${g.outOk ? 'var(--emerald)' : 'var(--rose)'}">${g.outBudget} ns</div></div>
        </div>
        <div class="cdclab-code-card fixed">
          <div class="cdclab-code-head"><span>GENERATED CLOCK &amp; I/O SDC</span><button type="button" class="btn btn-sm btn-ghost" id="staCopySdc" style="padding:2px 8px;font-size:0.68rem">Copy SDC</button></div>
          <pre><code>${S.esc(g.sdc)}</code></pre>
        </div>
      `;
    } else {
      const hits = inspectSdc(sdcDraft);
      bodyHtml = `
        <textarea class="textarea mono" id="staSdcIn" maxlength="8000" style="min-height:140px;background:var(--code-bg);color:var(--code-text)">${S.esc(sdcDraft)}</textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm btn-primary" id="staRunSdc">Check SDC Heuristics</button>
        </div>
        ${hits.length === 0
          ? `<div class="rtl-fix-card" style="margin:0"><strong>✓ No common SDC anti-patterns flagged.</strong> Still verify with PrimeTime / Tempus / Vivado <code>check_timing</code>.</div>`
          : `<div style="display:flex;flex-direction:column;gap:8px">
              ${hits.map((f) => `
                <div class="panel" style="padding:10px 12px;background:var(--surface-2);border-left:3px solid ${f.sev === 'ERROR' ? 'var(--rose)' : f.sev === 'WARNING' ? 'var(--amber)' : 'var(--primary)'}">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:2px">
                    <span class="badge ${f.sev === 'ERROR' ? 'badge-rose' : f.sev === 'WARNING' ? 'badge-amber' : 'badge-primary'}">${S.esc(f.sev)}</span>
                    <span class="mono" style="font-size:0.74rem;color:var(--text-3)">${S.esc(f.rule)}</span>
                  </div>
                  <div style="font-size:0.84rem;color:var(--text-2)">${S.esc(f.msg)}</div>
                </div>
              `).join('')}
            </div>`}
      `;
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">Advanced STA &amp; SDC Lab</span>
              <span class="badge badge-amber">Equation &amp; Heuristic Model</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">Setup / Hold, OCV, Multicycle, Generated Clocks &amp; SDC Checker</h2>
          </div>
        </div>
        <div class="cdclab-tabs">
          ${tabs.map(([id, lbl]) => `<button type="button" class="cdclab-tab ${subTab === id ? 'active' : ''}" data-sta-tab="${id}">${S.esc(lbl)}</button>`).join('')}
        </div>
        ${bodyHtml}
        <div class="lab-honesty-note">
          <strong>Scope Note:</strong> Educational timing equations &amp; heuristic SDC checks (not PrimeTime, Tempus, or Vivado STA sign-off). Simple flat OCV derating is illustrative; POCV/CRPR/crosstalk require full library sign-off.
        </div>
      </div>
    `;

    mount.querySelectorAll('[data-sta-tab]').forEach((b) => {
      b.addEventListener('click', () => { subTab = b.dataset.staTab; render(mount, opts); });
    });
    mount.querySelectorAll('[data-sta-pre]').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.staPre;
        if (PRESETS[k]) {
          activePreset = k;
          cfg = Object.assign({}, PRESETS[k]);
          render(mount, opts);
        }
      });
    });
    ['tClk', 'tSkew', 'tUncSu', 'tUncH', 'tCqMax', 'tCqMin', 'tCombMax', 'tCombMin', 'tSu', 'tH'].forEach((k) => {
      const inp = mount.querySelector('#sta_' + k);
      if (inp) inp.addEventListener('change', () => { cfg[k] = Number(inp.value); activePreset = 'custom'; render(mount, opts); });
    });
    const ol = mount.querySelector('#sta_ocvLate');
    if (ol) ol.addEventListener('change', () => { ocvLatePct = S.clampNum(ol.value, 0, 25, 0); render(mount, opts); });
    const oe = mount.querySelector('#sta_ocvEarly');
    if (oe) oe.addEventListener('change', () => { ocvEarlyPct = S.clampNum(oe.value, 0, 25, 0); render(mount, opts); });

    [['mcpN', 'nSetup'], ['mcpH', 'nHold'], ['mcpT', 'tClk'], ['mcpCmax', 'tCombMax'], ['mcpCmin', 'tCombMin']].forEach(([id, key]) => {
      const el = mount.querySelector('#' + id);
      if (el) el.addEventListener('change', () => { mcpCfg[key] = Number(el.value); render(mount, opts); });
    });
    [['genMp', 'masterPeriod'], ['genDiv', 'divideBy'], ['genIn', 'inExtMax'], ['genOut', 'outExtMax']].forEach(([id, key]) => {
      const el = mount.querySelector('#' + id);
      if (el) el.addEventListener('change', () => { genCfg[key] = Number(el.value); render(mount, opts); });
    });
    const runSdc = mount.querySelector('#staRunSdc');
    if (runSdc) runSdc.addEventListener('click', () => {
      const ta = mount.querySelector('#staSdcIn');
      sdcDraft = S.safeStr(ta ? ta.value : sdcDraft, 8000, '');
      render(mount, opts);
    });
    const copyBtn = mount.querySelector('#staCopySdc');
    if (copyBtn && copyText) {
      copyBtn.addEventListener('click', () => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(copyText).catch(() => {});
        }
        if (opts && typeof opts.onToast === 'function') opts.onToast('SDC template copied!', 'success');
      });
    }
  }

  return { PRESETS, computeSta, computeMulticycle, computeGenIo, inspectSdc, buildSdc, render };
})();
