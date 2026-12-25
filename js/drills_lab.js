'use strict';
/**
 * PM.DrillsLab — Guided Engineering Problem Solver & Practice Log (PM 2.0 — Feature F10)
 *
 * 8 multi-step semiconductor engineering calculation drills with progressive hints,
 * deterministic tolerance grading, worked step-by-step solutions, and additive
 * persistent completion tracking (state.labProgress.drillsDone).
 *
 * Low-RAM Android design: pure deterministic JS, zero background timers, renders lazily.
 */
window.PM = window.PM || {};

PM.DrillsLab = (function () {
  const S = PM.Sec;
  let curIdx = 0;
  let hintOpen = false;
  let showSol = false;
  let lastResult = null;
  let draftVal = '';

  const DRILLS = [
    {
      id: 'drill_fifo_depth',
      topic: 'FIFO Sizing',
      difficulty: 'INTERMEDIATE',
      title: 'Minimum FIFO Depth for Bursty Producer',
      prompt: 'A producer writes a 64-word burst at f_wr = 200 MHz (1 word/cycle). A consumer reads continuously at f_rd = 100 MHz (1 word/cycle). What is the minimum FIFO depth (in words, before sync margin)?',
      unit: 'words',
      answer: 32,
      tol: 0.5,
      hint: 'Burst time = 64 / 200 MHz. Subtract words drained during that burst time: Burst × (f_rd / f_wr).',
      steps: [
        'Burst duration = 64 / 200 MHz = 0.32 µs.',
        'Words read during burst = 0.32 µs × 100 MHz = 32 words.',
        'Minimum depth = 64 − 32 = 32 words (add +2..+4 margin for async Gray pointer sync).'
      ]
    },
    {
      id: 'drill_setup_slack',
      topic: 'STA Setup',
      difficulty: 'BEGINNER',
      title: 'Single-Cycle Setup Slack Calculation',
      prompt: 'Given T_clk = 2.0 ns, positive skew = +0.05 ns, t_su = 0.15 ns, setup uncertainty = 0.10 ns, t_cq_max = 0.25 ns, and t_comb_max = 1.25 ns. Compute setup slack (in ns).',
      unit: 'ns',
      answer: 0.3,
      tol: 0.01,
      hint: 'Setup Slack = (T_clk + t_skew − t_su − t_unc) − (t_cq_max + t_comb_max).',
      steps: [
        'Required time = 2.0 + 0.05 − 0.15 − 0.10 = 1.80 ns.',
        'Arrival time = 0.25 + 1.25 = 1.50 ns.',
        'Setup slack = 1.80 − 1.50 = +0.30 ns (MET).'
      ]
    },
    {
      id: 'drill_hold_slack',
      topic: 'STA Hold',
      difficulty: 'BEGINNER',
      title: 'Single-Cycle Hold Slack Calculation',
      prompt: 'Given t_cq_min = 0.12 ns, t_comb_min = 0.35 ns, t_skew = +0.05 ns, t_h = 0.08 ns, and hold uncertainty = 0.05 ns. Compute hold slack (in ns).',
      unit: 'ns',
      answer: 0.29,
      tol: 0.01,
      hint: 'Hold Slack = (t_cq_min + t_comb_min) − (t_skew + t_h + t_unc_h). Note T_clk is NOT used!',
      steps: [
        'Hold arrival = 0.12 + 0.35 = 0.47 ns.',
        'Hold required = 0.05 + 0.08 + 0.05 = 0.18 ns.',
        'Hold slack = 0.47 − 0.18 = +0.29 ns (MET).'
      ]
    },
    {
      id: 'drill_fmax',
      topic: 'STA Fmax',
      difficulty: 'INTERMEDIATE',
      title: 'Maximum Achievable Clock Frequency (Fmax)',
      prompt: 'With zero skew, t_cq_max = 0.2 ns, t_comb_max = 1.5 ns, t_su = 0.2 ns, and setup uncertainty = 0.1 ns, what is Fmax (in MHz)?',
      unit: 'MHz',
      answer: 500,
      tol: 1,
      hint: 'Compute T_min = t_cq_max + t_comb_max + t_su + t_unc, then Fmax (MHz) = 1000 / T_min (ns).',
      steps: [
        'T_min = 0.2 + 1.5 + 0.2 + 0.1 = 2.0 ns.',
        'Fmax = 1000 / 2.0 ns = 500 MHz.'
      ]
    },
    {
      id: 'drill_axi_bytes',
      topic: 'AMBA AXI4',
      difficulty: 'BEGINNER',
      title: 'AXI4 Total Burst Size (Bytes)',
      prompt: 'An AXI4 burst specifies AxLEN = 7 and AxSIZE = 3. How many total bytes are transferred in the burst?',
      unit: 'bytes',
      answer: 64,
      tol: 0.1,
      hint: 'Beats = AxLEN + 1. Bytes per beat = 2^AxSIZE.',
      steps: [
        'Number of beats = 7 + 1 = 8 beats.',
        'Bytes per beat = 2³ = 8 bytes/beat.',
        'Total burst size = 8 × 8 = 64 bytes.'
      ]
    },
    {
      id: 'drill_gray_ptr',
      topic: 'CDC / FIFO',
      difficulty: 'INTERMEDIATE',
      title: '4-Bit Binary to Gray Code (Decimal Value)',
      prompt: 'Convert binary 8 (4’b1000) to Gray code, then enter the resulting 4-bit Gray code value in DECIMAL.',
      unit: 'dec',
      answer: 12,
      tol: 0.1,
      hint: 'Gray = bin ^ (bin >> 1). Shift 1000 right by 1 to get 0100, then XOR.',
      steps: [
        'bin = 1000 (8), bin >> 1 = 0100 (4).',
        'Gray = 1000 XOR 0100 = 1100.',
        '1100 in decimal = 8 + 4 = 12.'
      ]
    },
    {
      id: 'drill_apb_cyc',
      topic: 'AMBA APB4',
      difficulty: 'BEGINNER',
      title: 'APB4 Transfer Cycle Count w/ Wait States',
      prompt: 'A single APB4 register transfer experiences exactly 2 PREADY=0 wait states during ACCESS. How many total PCLK cycles does this transfer take (SETUP + ACCESS)?',
      unit: 'cycles',
      answer: 4,
      tol: 0.1,
      hint: 'Base APB4 transfer is 2 cycles (1 SETUP + 1 completing ACCESS), plus each wait cycle.',
      steps: [
        'T1: SETUP (PSEL=1, PENABLE=0).',
        'T2–T3: ACCESS wait states (PENABLE=1, PREADY=0).',
        'T4: ACCESS completes (PENABLE=1, PREADY=1) → 4 cycles total.'
      ]
    },
    {
      id: 'drill_cache_set',
      topic: 'Microarch',
      difficulty: 'INTERMEDIATE',
      title: 'Direct-Mapped Cache Set Index',
      prompt: 'In a 4-set direct-mapped cache (set = addr mod 4), which set index (0–3) does block address 13 map to?',
      unit: 'set',
      answer: 1,
      tol: 0.1,
      hint: 'Compute 13 mod 4 (or inspect the lowest 2 binary bits of 13 = 1101).',
      steps: [
        '13 = 3 × 4 + 1.',
        'Set index = 13 mod 4 = 1 (binary lower 2 bits: 01).'
      ]
    }
  ];

  function gradeDrill(drill, rawInput) {
    const cleaned = S.safeStr(rawInput, 40, '').replace(/[+\s,a-zA-Zµ]+$/g, '').trim();
    if (!cleaned || cleaned === '-') return { ok: false, msg: 'Enter a numeric answer first.' };
    const val = Number(cleaned);
    if (!Number.isFinite(val)) return { ok: false, msg: 'Please enter a valid number.' };
    const diff = Math.abs(val - drill.answer);
    const ok = diff <= drill.tol;
    return {
      ok,
      parsed: val,
      msg: ok
        ? `✓ Exact/within tolerance! (${drill.answer} ${drill.unit})`
        : `✗ Got ${val}, expected ${drill.answer} ${drill.unit}. Use Hint or check the worked steps.`
    };
  }

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    const doneSet = new Set(Array.isArray(labState.drillsDone) ? labState.drillsDone : []);
    const d = DRILLS[curIdx % DRILLS.length];
    const isDone = doneSet.has(d.id);

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-emerald">Guided Problem Solver</span>
              <span class="badge badge-diff-${S.safeDifficulty(d.difficulty)}">${S.esc(d.difficulty)}</span>
              <span class="badge badge-neutral">${S.esc(d.topic)}</span>
              ${isDone ? '<span class="badge badge-emerald">✓ Solved</span>' : ''}
            </div>
            <h2 style="margin:0 0 4px;font-size:1.1rem">${curIdx + 1}/${DRILLS.length}: ${S.esc(d.title)}</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Practice log: <strong class="mono" style="color:var(--emerald)">${doneSet.size}/${DRILLS.length}</strong> drills solved (saved offline in IndexedDB).</p>
          </div>
          <select class="select" id="drSel" style="width:auto;max-width:240px;font-size:0.78rem" aria-label="Select drill">
            ${DRILLS.map((x, i) => `<option value="${i}" ${i === curIdx ? 'selected' : ''}>${doneSet.has(x.id) ? '✓ ' : ''}${i + 1}. ${S.esc(x.topic)}: ${S.esc(x.title)}</option>`).join('')}
          </select>
        </div>

        <div class="panel" style="padding:14px;background:var(--surface-2);font-size:0.9rem;line-height:1.55">
          ${S.esc(d.prompt)}
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <input class="input mono" id="drIn" type="text" inputmode="decimal" maxlength="32" placeholder="Answer (${S.esc(d.unit)})" value="${S.esc(draftVal)}" style="width:170px" />
          <button type="button" class="btn btn-sm btn-primary" id="drCheckBtn">Check Answer</button>
          <button type="button" class="btn btn-sm" id="drHintBtn">${hintOpen ? 'Hide Hint' : 'Hint'}</button>
          <button type="button" class="btn btn-sm" id="drSolBtn">${showSol ? 'Hide Steps' : 'Worked Solution'}</button>
          <button type="button" class="btn btn-sm btn-ghost" id="drPrevBtn">← Prev</button>
          <button type="button" class="btn btn-sm btn-ghost" id="drNextBtn">Next →</button>
        </div>

        ${hintOpen ? `<div class="cdclab-tip" style="margin:0"><strong>Hint:</strong> ${S.esc(d.hint)}</div>` : ''}
        ${lastResult ? `<div class="${lastResult.ok ? 'rtl-fix-card' : 'rtl-bug-card'}" style="margin:0">${S.esc(lastResult.msg)}</div>` : ''}
        ${showSol ? `
          <div class="panel" style="padding:12px;background:var(--surface-2)">
            <div class="iv-filter-group-lbl" style="margin-bottom:6px">Worked Step-by-Step Solution</div>
            <ol style="margin:0;padding-left:20px;font-size:0.84rem;color:var(--text-2)">
              ${d.steps.map((s) => `<li style="margin-bottom:4px">${S.esc(s)}</li>`).join('')}
            </ol>
          </div>
        ` : ''}
      </div>
    `;

    const resetLocal = () => { hintOpen = false; showSol = false; lastResult = null; draftVal = ''; };
    mount.querySelector('#drSel').addEventListener('change', (e) => { curIdx = Number(e.target.value) || 0; resetLocal(); render(mount, opts); });
    const inp = mount.querySelector('#drIn');
    inp.addEventListener('input', (e) => { draftVal = e.target.value; });
    mount.querySelector('#drCheckBtn').addEventListener('click', () => {
      draftVal = inp.value;
      lastResult = gradeDrill(d, draftVal);
      if (lastResult.ok && labState) {
        if (!Array.isArray(labState.drillsDone)) labState.drillsDone = [];
        if (!labState.drillsDone.includes(d.id)) labState.drillsDone.push(d.id);
        onSave();
      }
      render(mount, opts);
    });
    mount.querySelector('#drHintBtn').addEventListener('click', () => { hintOpen = !hintOpen; render(mount, opts); });
    mount.querySelector('#drSolBtn').addEventListener('click', () => { showSol = !showSol; render(mount, opts); });
    mount.querySelector('#drPrevBtn').addEventListener('click', () => { curIdx = (curIdx - 1 + DRILLS.length) % DRILLS.length; resetLocal(); render(mount, opts); });
    mount.querySelector('#drNextBtn').addEventListener('click', () => { curIdx = (curIdx + 1) % DRILLS.length; resetLocal(); render(mount, opts); });
  }

  return { DRILLS, gradeDrill, render };
})();
