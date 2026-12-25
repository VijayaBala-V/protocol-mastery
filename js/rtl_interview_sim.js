'use strict';
/**
 * PM.RtlInterviewSim — RTL Design Engineer Interview Simulator (Feature #22)
 *
 * Simulates a realistic multi-stage semiconductor RTL Design interview loop:
 *   - Choose Experience Level (Junior / Mid / Senior) & Focus Track
 *   - 12 curated real-world whiteboard & RTL coding interview scenarios
 *   - Live per-question countdown timer (Pause / Resume / safe stop() cleanup)
 *   - Freeform RTL/notes scratchpad + progressive interviewer hints
 *   - Honest rubric-based self-evaluation (NO fake AI grading claims!)
 *   - Debrief report with Hire Signal, rubric summary & additive session log
 *     (state.labProgress.rtlInterviewHistory, max 50 runs)
 */
window.PM = window.PM || {};

PM.RtlInterviewSim = (function () {
  const S = PM.Sec;
  const MAX_HIST = 50;

  const TRACKS = [
    { id: 'full', label: 'Full RTL Loop' },
    { id: 'cdc_sta', label: 'CDC & Timing' },
    { id: 'amba_soc', label: 'AMBA & SoC' },
    { id: 'coding', label: 'RTL Coding & Debug' }
  ];

  const SCENARIOS = [
    {
      id: 'ris_edge_det',
      topic: 'RTL',
      tracks: ['full', 'coding'],
      level: 'JUNIOR',
      title: 'Glitch-Free Rising Edge Detector',
      prompt: 'Design a synthesizable rising-edge detector in SystemVerilog producing a single-cycle `rise_pulse` when `sig_in` transitions `0 -> 1`. Discuss synchronous vs combinational output trade-offs.',
      followUp: 'What happens if `sig_in` arrives asynchronously from an external pad?',
      hint: 'Compare `sig_in & ~sig_d` (Mealy, 0-cycle, glitchy on input) vs `sig_d & ~sig_dd` (Moore, registered).',
      rubric: [
        'Registers `sig_in` before comparing previous value',
        'Distinguishes Mealy (0-cycle) vs Moore (registered, glitch-free) output',
        'Addresses async input synchronization (2-FF sync before edge detect)'
      ],
      modelAnswer: 'For synchronous internal signals, `rise_pulse = sig_in & ~sig_d;` gives 0-cycle response, while `rise_pulse_q <= sig_in & ~sig_d;` gives a clean glitch-free registered pulse. For external async signals, ALWAYS pass `sig_in` through a 2-FF synchronizer first!',
      rtl:
`always_ff @(posedge clk or negedge rst_n) begin
  if (!rst_n) begin sig_d <= 1'b0; rise_q <= 1'b0; end
  else begin
    sig_d  <= sig_in;
    rise_q <= sig_in && !sig_d; // Registered 1-cycle pulse
  end
end`
    },
    {
      id: 'ris_fifo_depth',
      topic: 'FIFO/RAM',
      tracks: ['full', 'coding', 'amba_soc'],
      level: 'JUNIOR',
      title: 'Minimum Burst FIFO Depth Sizing',
      prompt: 'A producer writes bursts of 100 words back-to-back at 100 MHz (1 word/cycle, idle between bursts). The consumer reads 1 word every 2 cycles at 100 MHz. Compute the minimum FIFO depth to avoid overflow.',
      followUp: 'How does the answer change if two consecutive bursts arrive with ZERO idle gap?',
      hint: 'Burst duration = 100 cycles. Subtract how many words the consumer drains in those 100 cycles.',
      rubric: [
        'Calculates exact burst duration correctly (100 cycles)',
        'Computes words read during burst (50 words)',
        'States minimum depth = 50 words (and mentions zero-gap = unbounded/backpressure!)'
      ],
      modelAnswer: 'Burst lasts 100 cycles. Consumer reads 100/2 = 50 words during that window. Minimum depth = 100 - 50 = 50 words (often rounded to 64 for power-of-2 pointer wrap). If bursts are back-to-back with no idle gap, write rate exceeds read rate forever — FIFO overflows regardless of depth unless backpressure is applied!',
      rtl:
`// Depth = B - (B * f_rd / f_wr) * (duty_rd)
// 100 - 100 * 0.5 = 50 words -> choose 64 for clean 6-bit pointers`
    },
    {
      id: 'ris_reset_bridge',
      topic: 'CDC',
      tracks: ['full', 'cdc_sta'],
      level: 'MID',
      title: 'Async-Assert / Sync-Deassert Reset Bridge',
      prompt: 'Why is feeding an external asynchronous active-low reset directly to 1,000 flip-flops risky? Draw/code the standard reset synchronizer bridge.',
      followUp: 'Why must you still treat reset release timing carefully in STA (recovery/removal)?',
      hint: 'Think about what happens when `rst_n` rises right near a rising clock edge across many flops.',
      rubric: [
        'Explains recovery/removal violation at deassertion (partial domain wakeup)',
        'Writes 2-FF bridge resetting to `0` asynchronously and shifting in `1`',
        'Notes assertion works even when clock is stopped'
      ],
      modelAnswer: 'Async assertion is safe even without a running clock, but async deassertion near `posedge clk` violates recovery/removal so some flops exit reset on cycle N and others on N+1, corrupting FSMs/counters. A 2-FF reset bridge asserts immediately and synchronizes release cleanly to `clk`.',
      rtl:
`always_ff @(posedge clk or negedge rst_ext_n) begin
  if (!rst_ext_n) {rst_s2_n, rst_s1_n} <= 2'b00;
  else            {rst_s2_n, rst_s1_n} <= {rst_s1_n, 1'b1};
end`
    },
    {
      id: 'ris_axi_skid',
      topic: 'Protocols',
      tracks: ['full', 'amba_soc', 'coding'],
      level: 'SENIOR',
      title: 'AXI4-Stream Full Registered Skid Buffer',
      prompt: 'A simple 1-stage forward register slice breaks `valid/data` timing but leaves a combinational `m_ready -> s_ready` path. Design a full skid buffer that registers BOTH forward and backward paths with zero bubbles.',
      followUp: 'What is the maximum number of beats buffered inside a full skid slice when `m_ready` stalls?',
      hint: 'Keep `s_ready = !skid_valid` and absorb the single in-flight beat into `skid_data` when output stalls.',
      rubric: [
        'Registers `m_valid`, `m_data`, AND derives `s_ready` from a registered `skid_valid`',
        'Handles full-throughput 1 beat/cycle when `m_ready == 1`',
        'Zero dropped or duplicated beats on backpressure transitions'
      ],
      modelAnswer: 'A full skid buffer holds up to 2 beats (`m_data` + `skid_data`). While `m_ready==1`, beats stream through with 0 bubbles. When `m_ready` drops while `s_valid && s_ready`, the incoming beat lands in `skid_data` and `skid_valid` asserts, dropping `s_ready` on the NEXT edge cleanly with zero comb path from `m_ready`.',
      rtl:
`assign s_ready = !skid_valid;
wire accept_in = s_valid && s_ready;
wire send_out  = !m_valid || m_ready;`
    },
    {
      id: 'ris_async_fifo_gray',
      topic: 'CDC',
      tracks: ['full', 'cdc_sta'],
      level: 'SENIOR',
      title: 'Asynchronous FIFO Gray-Code Full/Empty',
      prompt: 'Explain why multi-bit binary pointers fail across async clock domains, and write the exact Gray-code `full` and `empty` comparison equations for a depth-16 async FIFO.',
      followUp: 'What happens if the Gray code output is driven by combinational logic instead of a flop before crossing?',
      hint: 'Binary width = `ADDR_W + 1 = 5`. In reflected Gray code, wrap-around flips BOTH top MSBs!',
      rubric: [
        'Explains multi-bit skew/incoherency when multiple binary bits toggle simultaneously',
        'Specifies pointer width = `ADDR_W + 1` (5 bits for depth 16)',
        'States `full`: top 2 MSBs inverted, lower bits equal; `empty`: all bits equal',
        'Warns Gray pointer MUST be registered before 2-FF synchronizer (no glitches!)'
      ],
      modelAnswer: 'In binary, `0111 -> 1000` flips 4 bits at once; clock skew can capture bogus intermediate addresses like `1111`. Gray code flips exactly 1 bit per increment. For depth-16 (5-bit Gray pointers): `empty = (rgray == wgray_sync)`, `full = (wgray[4:3] == ~rgray_sync[4:3]) && (wgray[2:0] == rgray_sync[2:0])`.',
      rtl:
`assign empty = (rgray == wgray_sync);
assign full  = (wgray[4:3] == ~rgray_sync[4:3]) && (wgray[2:0] == rgray_sync[2:0]);`
    },
    {
      id: 'ris_sta_hold',
      topic: 'STA',
      tracks: ['full', 'cdc_sta'],
      level: 'JUNIOR',
      title: 'Setup vs Hold Violations After Tape-Out',
      prompt: 'A freshly manufactured chip fails a functional test at 10 MHz, passes when you lower voltage slightly, and fails worse when you cool the chip down. Is this likely setup or hold? Justify from the equations.',
      followUp: 'Why does lowering clock frequency from 500 MHz to 10 MHz NOT resolve a hold failure?',
      hint: 'Cooling and higher voltage make silicon FASTER — which check breaks when paths get too fast?',
      rubric: [
        'Identifies HOLD violation (fails worse when faster: cold / high V)',
        'Explains lowering frequency leaves single-cycle hold unchanged (`T_clk` cancels)',
        'Mentions fix: add delay / adjust clock skew (cannot rely on slower clock)'
      ],
      modelAnswer: 'This is a classic HOLD violation! Cold temperature (and higher VDD) accelerates transistor switching, shrinking `T_cq_min + T_comb_min` below `T_h + T_skew`. Dropping frequency does not help because single-cycle hold checks launch edge N against the same capture edge N (`T_clk` is absent from the hold equation).',
      rtl:
`// Hold check: T_cq_min + T_comb_min >= T_h + T_skew + T_unc_h
// Setup check: T_cq_max + T_comb_max + T_su <= T_clk + T_skew - T_unc_su`
    },
    {
      id: 'ris_axi_4kb',
      topic: 'Protocols',
      tracks: ['full', 'amba_soc'],
      level: 'MID',
      title: 'Splitting an AXI4 Burst at a 4 KB Boundary',
      prompt: 'A DMA must write 64 bytes starting at `0x1000_0FE0` over an 8-byte-wide AXI4 bus (`AWSIZE=3\'b011`). Is a single burst legal? If not, how do you split it?',
      followUp: 'Why did ARM specify the 4 KB boundary rule in AXI?',
      hint: 'Bytes remaining before `0x1000_1000` = `0x1000 - 0x0FE0 = 32` bytes.',
      rubric: [
        'Identifies single 64B burst crosses `0x1000_1000` (ILLEGAL!)',
        'Splits into Burst 1: `0x1000_0FE0`, 4 beats (`AWLEN=3`, 32B) and Burst 2: `0x1000_1000`, 4 beats (`AWLEN=3`, 32B)',
        'Explains single-slave decoding / OS page alignment reason'
      ],
      modelAnswer: 'Starting at `0x0FE0`, 64 bytes span `0x0FE0..0x101F`, crossing the 4 KB boundary at `0x1000` — illegal! Split into two 32-byte (`AWLEN=3`, 4-beat) bursts: first at `0x1000_0FE0`, second at `0x1000_1000`.',
      rtl:
`// Burst 1: AWADDR=32'h1000_0FE0, AWLEN=3, AWSIZE=3'b011 (32 B)
// Burst 2: AWADDR=32'h1000_1000, AWLEN=3, AWSIZE=3'b011 (32 B)`
    },
    {
      id: 'ris_clk_div3',
      topic: 'RTL',
      tracks: ['full', 'coding'],
      level: 'MID',
      title: '50% Duty-Cycle Divide-by-3 Clock Divider',
      prompt: 'How do you build a 50% duty-cycle divide-by-3 clock from a 50% input clock? Explain why both rising and falling edges are needed.',
      followUp: 'What timing/STA caution applies to the generated clock and half-cycle path?',
      hint: 'Run a mod-3 counter on `posedge`, latch/register a shifted copy on `negedge`, and OR them together!',
      rubric: [
        'Uses mod-3 counter (states 0, 1, 2)',
        'Combines `posedge` pulse (1 cycle high) with `negedge`-delayed copy via OR',
        'Notes glitch-free output when using clean registered flop inputs & flags half-cycle timing/DCD risk'
      ],
      modelAnswer: 'A single-edge divider can only give 1/3 or 2/3 duty cycle. Register `p_q <= (cnt == 2\'d0)` on `posedge clk` (1 period wide), capture `n_q <= p_q` on `negedge clk` (shifted by 0.5 period), and output `clk_div3 = p_q | n_q` — giving 1.5 high / 1.5 low (exact 50% duty cycle!).',
      rtl:
`always_ff @(posedge clk or negedge rst_n) begin
  if (!rst_n) begin cnt <= 2'd0; p_q <= 1'b0; end
  else begin cnt <= (cnt == 2'd2) ? 2'd0 : cnt + 2'd1; p_q <= (cnt == 2'd0); end
end
always_ff @(negedge clk or negedge rst_n)
  n_q <= (!rst_n) ? 1'b0 : p_q;
assign clk_div3 = p_q | n_q;`
    },
    {
      id: 'ris_pulse_cdc',
      topic: 'CDC',
      tracks: ['full', 'cdc_sta'],
      level: 'MID',
      title: 'Fast-to-Slow Pulse Synchronizer',
      prompt: 'A 1-cycle pulse at 400 MHz must reliably trigger an event in a 100 MHz domain. Why does a plain 2-FF sync fail, and how do you fix it?',
      followUp: 'What happens if two source pulses arrive only 2 fast cycles apart?',
      hint: 'Convert pulse to a level toggle in the source domain, sync with 2-FF, then edge-detect in the destination!',
      rubric: [
        'Explains narrow 2.5 ns pulse falls between 10 ns capture edges',
        'Implements toggle FF in src -> 2-FF sync -> XOR edge detect in dst',
        'Notes back-to-back minimum spacing requirement (or handshake/async FIFO if back-to-back!)'
      ],
      modelAnswer: 'Convert the fast pulse to a toggle (`if (pulse_in) tog_q <= ~tog_q;`), pass `tog_q` through a 2-FF synchronizer in the slow domain, and edge-detect (`sync_s2 ^ sync_s3`). If fast pulses can arrive back-to-back faster than ~2 slow cycles, use a req/ack handshake or async FIFO instead so pulses never cancel!',
      rtl:
`// Src: if (pulse_in) tog_q <= ~tog_q;
// Dst: {s3, s2, s1} <= {s2, s1, tog_q}; pulse_out = s2 ^ s3;`
    },
    {
      id: 'ris_rr_arb',
      topic: 'AMBA/SoC',
      tracks: ['full', 'amba_soc', 'coding'],
      level: 'SENIOR',
      title: 'Single-Cycle Round-Robin Arbiter',
      prompt: 'Design a synthesizable 4-master Round-Robin arbiter with zero starvation and explain how it handles multi-beat burst locking.',
      followUp: 'How do you modify it to support Weighted Round-Robin (WRR)?',
      hint: 'Use a rotating mask (`req & mask_q`) plus lowest-set-bit isolation `x & (~x + 1)`.',
      rubric: [
        'Uses rotating mask priority pointer avoiding fixed-priority starvation',
        'Guarantees `$onehot0(gnt)` every cycle',
        'Locks grant/mask update until burst `last && handshake` completes'
      ],
      modelAnswer: 'Maintain a 4-bit `mask_q` marking masters above the last winner. Arbitrate `req & mask_q` first; if zero, wrap around to raw `req`. Update `mask_q` only when a beat finishes (or on `WLAST && WVALID && WREADY` for burst locking).',
      rtl:
`wire [3:0] rm = req & mask_q;
wire [3:0] gm = rm & (~rm + 4'd1);
wire [3:0] gu = req & (~req + 4'd1);
assign gnt = (|rm) ? gm : gu;`
    },
    {
      id: 'ris_icg_lp',
      topic: 'Low Power',
      tracks: ['full', 'coding'],
      level: 'MID',
      title: 'Glitch-Free Clock Gating & DFT Bypass',
      prompt: 'Why is `assign gclk = clk & en;` forbidden in ASIC design? Show the correct ICG structure and explain what happens if `test_en` is missing.',
      followUp: 'When would you choose power gating instead of clock gating?',
      hint: 'Sample `en | test_en` inside a negative-level latch (`!clk`) before ANDing with `clk`.',
      rubric: [
        'Explains runt pulse glitch when `en` toggles while `clk==1`',
        'Shows negative-level latch + AND gate structure',
        'Explains `test_en` bypass for DFT scan shift & clock gating vs power gating (leakage)'
      ],
      modelAnswer: 'A raw AND gate passes glitches on `en` straight onto `gclk` whenever `clk` is high. Latching `en || test_en` while `clk==0` keeps the AND input completely static during `clk==1`. Without `test_en`, DFT scan chains cannot shift flops whose functional enable is low.',
      rtl:
`always_latch if (!clk) en_lat = en || test_en;
assign gclk = clk && en_lat;`
    },
    {
      id: 'ris_sta_mcp',
      topic: 'STA',
      tracks: ['full', 'cdc_sta'],
      level: 'SENIOR',
      title: 'Multicycle Path (-setup / -hold) Pair',
      prompt: 'A heavy combinational multiplier takes 2 clock cycles and its destination flop is enabled only every 2nd cycle. What SDC constraints are required, and what goes wrong if you omit `-hold`?',
      followUp: 'Does `-hold 1` check the exact launch edge `0`?',
      hint: 'For same-clock MCP `N = 2`: pair `-setup 2` with `-hold (N - 1) = 1`.',
      rubric: [
        'Specifies BOTH `set_multicycle_path 2 -setup` AND `set_multicycle_path 1 -hold`',
        'Explains omitting `-hold` shifts default hold check forward to edge 1!',
        'Notes RTL must actually guarantee 2-cycle stability via enable control'
      ],
      modelAnswer: 'Setting `-setup 2` pushes capture edge from 1 to 2 — which automatically moves the default hold edge from 0 to 1! That would wrongly require `T_comb_min > 1 full cycle` unless you add `-hold 1` to pull hold back to launch edge 0.',
      rtl:
`set_multicycle_path 2 -setup -from [get_cells u_src*] -to [get_cells u_dst*]
set_multicycle_path 1 -hold  -from [get_cells u_src*] -to [get_cells u_dst*]`
    }
  ];

  const RUBRIC_OPTS = [
    { val: 0, label: 'Missed', cls: 'badge-rose' },
    { val: 1, label: 'Partial', cls: 'badge-amber' },
    { val: 2, label: 'Strong', cls: 'badge-primary' },
    { val: 3, label: 'Hire-Ready', cls: 'badge-emerald' }
  ];

  // Runtime session state
  let selTrack = 'full';
  let selLevel = 'ALL'; // ALL | JUNIOR | MID | SENIOR
  let session = null; // { trackLabel, level, items, idx, secsLeft, paused, timerId, revealed, hintShown, drafts, ratings, done }

  function stop() {
    if (session && session.timerId) {
      clearInterval(session.timerId);
      session.timerId = null;
    }
  }

  function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function pickQuestions(trackId, level, count) {
    const n = S.clampInt(count, 1, 6, 4);
    let pool = SCENARIOS.filter((s) => trackId === 'full' || s.tracks.includes(trackId));
    if (level && level !== 'ALL') {
      const exact = pool.filter((s) => s.level === level);
      if (exact.length >= 2) pool = exact;
    }
    return pool.slice(0, n);
  }

  function computeHireSignal(ratings, total) {
    const maxPts = Math.max(1, total * 3);
    const pts = Object.keys(ratings || {}).reduce((s, k) => s + S.clampInt(ratings[k], 0, 3, 0), 0);
    const pct = Math.round((pts / maxPts) * 100);
    let signal = 'Prep More';
    let cls = 'badge-rose';
    if (pct >= 83) { signal = 'Strong Hire'; cls = 'badge-emerald'; }
    else if (pct >= 65) { signal = 'Hire'; cls = 'badge-primary'; }
    else if (pct >= 45) { signal = 'Leaning No Hire'; cls = 'badge-amber'; }
    return { pts, maxPts, pct, signal, cls };
  }

  function startTimer(mount, opts) {
    stop();
    if (!session || session.done) return;
    session.timerId = setInterval(() => {
      if (!session || session.paused || session.done) return;
      session.secsLeft = Math.max(0, session.secsLeft - 1);
      const tEl = mount.querySelector('#risTimer');
      if (tEl) tEl.textContent = fmtMMSS(session.secsLeft);
      if (session.secsLeft === 0) {
        session.paused = true;
        stop();
        const pBtn = mount.querySelector('#risPauseBtn');
        if (pBtn) pBtn.textContent = 'Time Up';
      }
    }, 1000);
  }

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    if (!Array.isArray(labState.rtlInterviewHistory)) labState.rtlInterviewHistory = [];

    // Setup Lobby
    if (!session) {
      const hist = labState.rtlInterviewHistory.slice(0, 8);
      mount.innerHTML = `
        <div class="lab-card">
          <div class="lab-head">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                <span class="badge badge-violet">Feature #22</span>
                <span class="badge badge-neutral mono">${SCENARIOS.length} scenarios</span>
              </div>
              <h2 style="margin:2px 0 4px;font-size:1.25rem">RTL Design Engineer Interview Simulator</h2>
              <p style="margin:0;color:var(--text-2);font-size:0.84rem">Realistic timed multi-question RTL whiteboard loops with hints, follow-ups, code scratchpad, and honest rubric self-evaluation.</p>
            </div>
          </div>

          <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:12px">
            <div class="lab-controls-grid">
              <div class="field"><label for="risTrack">Interview Focus</label>
                <select class="select" id="risTrack">
                  ${TRACKS.map((t) => `<option value="${S.esc(t.id)}" ${t.id === selTrack ? 'selected' : ''}>${S.esc(t.label)}</option>`).join('')}
                </select>
              </div>
              <div class="field"><label for="risLevel">Experience Level</label>
                <select class="select" id="risLevel">
                  <option value="ALL" ${selLevel === 'ALL' ? 'selected' : ''}>Mixed (All Levels)</option>
                  <option value="JUNIOR" ${selLevel === 'JUNIOR' ? 'selected' : ''}>Junior (0–2 yrs)</option>
                  <option value="MID" ${selLevel === 'MID' ? 'selected' : ''}>Mid-Level (2–5 yrs)</option>
                  <option value="SENIOR" ${selLevel === 'SENIOR' ? 'selected' : ''}>Senior (5+ yrs)</option>
                </select>
              </div>
            </div>
            <div><button type="button" class="btn btn-primary btn-sm" id="risStartBtn">Start 4-Question Interview Loop →</button></div>
          </div>

          <div class="panel" style="padding:14px;background:var(--surface-2)">
            <div style="font-weight:700;font-size:0.9rem;margin-bottom:8px">Recent Interview Loops (${labState.rtlInterviewHistory.length})</div>
            ${hist.length === 0
              ? '<p style="margin:0;color:var(--text-2);font-size:0.84rem">No mock loops completed yet. Start your first timed session above!</p>'
              : `<div class="data-table-wrap">
                  <table class="data-table">
                    <thead><tr><th>Date</th><th>Track</th><th>Score</th><th>Signal</th></tr></thead>
                    <tbody>
                      ${hist.map((h) => `
                        <tr>
                          <td class="mono" style="font-size:0.78rem">${S.esc(h.date)}</td>
                          <td>${S.esc(h.track)}</td>
                          <td class="mono">${h.pct}% (${h.pts}/${h.maxPts})</td>
                          <td><span class="badge ${h.pct >= 83 ? 'badge-emerald' : h.pct >= 65 ? 'badge-primary' : h.pct >= 45 ? 'badge-amber' : 'badge-rose'}">${S.esc(h.signal)}</span></td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>`}
          </div>
          <div class="lab-honesty-note"><strong>Self-Evaluation Note:</strong> This simulator uses structured senior-engineer rubrics and model RTL answers — there is no fake AI auto-grader. Score yourself honestly for accurate debrief tracking.</div>
        </div>
      `;
      mount.querySelector('#risTrack').addEventListener('change', (e) => { selTrack = e.target.value; });
      mount.querySelector('#risLevel').addEventListener('change', (e) => { selLevel = e.target.value; });
      mount.querySelector('#risStartBtn').addEventListener('click', () => {
        const items = pickQuestions(selTrack, selLevel, 4);
        const tObj = TRACKS.find((t) => t.id === selTrack) || TRACKS[0];
        session = { trackLabel: tObj.label, level: selLevel, items, idx: 0, secsLeft: 180, paused: false, timerId: null, revealed: false, hintShown: false, drafts: {}, ratings: {}, done: false };
        render(mount, opts);
      });
      return;
    }

    // Debrief Report
    if (session.done) {
      stop();
      const sig = computeHireSignal(session.ratings, session.items.length);
      mount.innerHTML = `
        <div class="lab-card">
          <div class="lab-head">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                <span class="badge badge-violet">Interview Debrief</span>
                <span class="badge ${sig.cls} mono">${S.esc(sig.signal)} (${sig.pct}%)</span>
              </div>
              <h2 style="margin:2px 0 4px;font-size:1.25rem">${S.esc(session.trackLabel)} — Loop Summary</h2>
              <p style="margin:0;color:var(--text-2);font-size:0.84rem">Rubric score: <strong>${sig.pts}/${sig.maxPts}</strong> across ${session.items.length} questions.</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="risDoneBtn">Back to Lobby</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${session.items.map((it) => {
              const rVal = session.ratings[it.id] != null ? session.ratings[it.id] : 0;
              const rMeta = RUBRIC_OPTS.find((x) => x.val === rVal) || RUBRIC_OPTS[0];
              return `
                <div class="panel" style="padding:12px;background:var(--surface-2);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                  <div>
                    <div style="display:flex;gap:6px;margin-bottom:3px"><span class="badge badge-neutral">${S.esc(it.topic)}</span><span class="badge badge-neutral">${S.esc(it.level)}</span></div>
                    <strong style="font-size:0.9rem">${S.esc(it.title)}</strong>
                  </div>
                  <span class="badge ${rMeta.cls}">${S.esc(rMeta.label)} (${rVal}/3)</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
      mount.querySelector('#risDoneBtn').addEventListener('click', () => { session = null; render(mount, opts); });
      return;
    }

    // Active Interview Question
    const q = session.items[session.idx];
    const curRating = session.ratings[q.id] != null ? session.ratings[q.id] : null;
    const isLast = session.idx === session.items.length - 1;

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary mono">Q${session.idx + 1}/${session.items.length}</span>
              <span class="badge badge-neutral">${S.esc(q.topic)}</span>
              <span class="badge badge-neutral">${S.esc(q.level)}</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.18rem">${S.esc(q.title)}</h2>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span class="badge badge-amber mono" id="risTimer">${fmtMMSS(session.secsLeft)}</span>
            <button type="button" class="btn btn-sm" id="risPauseBtn">${session.paused ? 'Resume' : 'Pause'}</button>
            <button type="button" class="btn btn-sm btn-ghost" id="risExitBtn">Exit</button>
          </div>
        </div>

        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div style="font-size:0.92rem;line-height:1.55"><strong>Interviewer Prompt:</strong> ${S.esc(q.prompt)}</div>
          <div style="font-size:0.84rem;color:var(--text-2)"><strong>Follow-Up:</strong> ${S.esc(q.followUp)}</div>
          <textarea class="textarea mono" id="risDraft" placeholder="Draft your architecture notes, equations, or SystemVerilog RTL here…" style="min-height:115px;background:var(--code-bg);color:var(--code-text)">${S.esc(session.drafts[q.id] || '')}</textarea>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm" id="risHintBtn">${session.hintShown ? 'Hide Hint' : 'Show Hint'}</button>
            <button type="button" class="btn btn-primary btn-sm" id="risRevealBtn">${session.revealed ? 'Hide Model Answer' : 'Reveal Rubric & Model Answer'}</button>
          </div>
          ${session.hintShown ? `<div class="rev-hint"><strong>Interviewer Hint:</strong> ${S.esc(q.hint)}</div>` : ''}
        </div>

        ${session.revealed ? `
          <div class="panel" style="padding:14px;background:var(--surface-2);border-left:4px solid var(--emerald);display:flex;flex-direction:column;gap:10px">
            <div>
              <strong style="font-size:0.88rem">Evaluation Rubric Checklist:</strong>
              <ul style="margin:6px 0 0;padding-left:18px;font-size:0.84rem;color:var(--text-2);line-height:1.5">
                ${q.rubric.map((r) => `<li>${S.esc(r)}</li>`).join('')}
              </ul>
            </div>
            <div style="font-size:0.86rem;line-height:1.5"><strong>Model Senior Answer:</strong> ${S.esc(q.modelAnswer)}</div>
            <pre class="code-block" style="margin:0"><code>${S.esc(q.rtl)}</code></pre>
            <div>
              <div style="font-size:0.8rem;font-weight:700;margin-bottom:6px">Rate Your Answer:</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${RUBRIC_OPTS.map((ro) => `<button type="button" class="btn btn-sm ${curRating === ro.val ? 'btn-primary' : ''}" data-ris-rate="${ro.val}">${S.esc(ro.label)} (${ro.val})</button>`).join('')}
              </div>
            </div>
            <div>
              <button type="button" class="btn btn-emerald btn-sm" id="risNextBtn" ${curRating === null ? 'disabled' : ''}>${isLast ? 'Finish & View Debrief →' : 'Next Question →'}</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    startTimer(mount, opts);

    const draftEl = mount.querySelector('#risDraft');
    if (draftEl) draftEl.addEventListener('input', () => { session.drafts[q.id] = draftEl.value; });

    mount.querySelector('#risPauseBtn').addEventListener('click', () => {
      if (session.secsLeft === 0) return;
      session.paused = !session.paused;
      render(mount, opts);
    });
    mount.querySelector('#risExitBtn').addEventListener('click', () => {
      stop();
      session = null;
      render(mount, opts);
    });
    mount.querySelector('#risHintBtn').addEventListener('click', () => {
      session.hintShown = !session.hintShown;
      render(mount, opts);
    });
    mount.querySelector('#risRevealBtn').addEventListener('click', () => {
      session.revealed = !session.revealed;
      render(mount, opts);
    });
    mount.querySelectorAll('[data-ris-rate]').forEach((b) => {
      b.addEventListener('click', () => {
        session.ratings[q.id] = Number(b.dataset.risRate);
        render(mount, opts);
      });
    });
    const nextBtn = mount.querySelector('#risNextBtn');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (curRating === null) return;
        if (isLast) {
          stop();
          session.done = true;
          const sig = computeHireSignal(session.ratings, session.items.length);
          labState.rtlInterviewHistory.unshift({
            date: new Date().toISOString().slice(0, 10),
            track: session.trackLabel,
            pts: sig.pts,
            maxPts: sig.maxPts,
            pct: sig.pct,
            signal: sig.signal
          });
          if (labState.rtlInterviewHistory.length > MAX_HIST) labState.rtlInterviewHistory.length = MAX_HIST;
          onSave();
        } else {
          session.idx += 1;
          session.secsLeft = 180;
          session.paused = false;
          session.revealed = false;
          session.hintShown = false;
        }
        render(mount, opts);
      });
    }
  }

  return { TRACKS, SCENARIOS, pickQuestions, computeHireSignal, stop, render };
})();
