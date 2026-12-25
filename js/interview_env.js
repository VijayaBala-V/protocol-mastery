'use strict';
/**
 * PM.InterviewEnv — Interactive Semiconductor Engineering Interview Environment
 *
 * Independent feature covering:
 *   - ALL 14 Categories: Verilog RTL, SystemVerilog, FSM, FIFO, RAM, CDC, AXI,
 *     APB, UFS/UniPro, STA, Low Power, Verification, RTL Debugging, Lint
 *   - ALL 6 Modes: Technical (A), RTL Coding (B), Debugging (C), Timing (D),
 *     Architecture Design (E), Progressive Mock Interview (F)
 *   - ALL 7 Transparent Rubric Dimensions: Functional, RTL Quality,
 *     Synthesizability, Protocol, Edge Cases, Timing, Explanation
 *   - Persistent local attempt history (state.labProgress.ivEnvHistory, max 100)
 *     + topic-wise analytics & improvement recommendations
 *
 * Honesty notice:
 *   - NO automated Verilog/SystemVerilog compiler runs in the browser.
 *   - Free-text answers are NOT objectively auto-verified; learners score
 *     themselves transparently using curated senior-engineer rubrics.
 */
window.PM = window.PM || {};

PM.InterviewEnv = (function () {
  const S = PM.Sec;
  const MAX_HIST = 100;

  const CATEGORIES = [
    'Verilog RTL Design',
    'SystemVerilog',
    'FSM Design',
    'FIFO Architecture',
    'RAM Design',
    'CDC Verification',
    'AXI Protocol',
    'APB Protocol',
    'UFS and UniPro',
    'STA Fundamentals',
    'Low Power RTL',
    'Design Verification',
    'RTL Debugging',
    'Lint and Coding Guidelines'
  ];

  const MODES = [
    { id: 'A', label: 'A: Technical Qs', desc: 'Conceptual Qs + curated rubrics' },
    { id: 'B', label: 'B: RTL Coding', desc: 'Spec + Verilog/SV editor' },
    { id: 'C', label: 'C: Debugging', desc: 'Spot & fix buggy RTL' },
    { id: 'D', label: 'D: Timing Analysis', desc: 'SVG waveform violations' },
    { id: 'E', label: 'E: Architecture', desc: 'FIFOs, arbiters & bridges' },
    { id: 'F', label: 'F: Mock Loop', desc: 'Progressive 4-Q interview' }
  ];

  const DIMENSIONS = [
    { id: 'func',  label: 'Functional correctness' },
    { id: 'qual',  label: 'RTL coding quality' },
    { id: 'synth', label: 'Synthesizability' },
    { id: 'proto', label: 'Protocol understanding' },
    { id: 'edge',  label: 'Edge-case handling' },
    { id: 'time',  label: 'Timing awareness' },
    { id: 'expl',  label: 'Explanation quality' }
  ];

  const TIMING_AXI_SVG = `<svg viewBox="0 0 600 112" role="img" aria-label="AXI VALID dropped while READY low violation">
    <text x="12" y="24" fill="var(--text-2)" font-size="9.5" font-weight="700">CLK</text>
    <polyline points="60,30 100,30 100,12 180,12 180,30 260,30 260,12 340,12 340,30 420,30 420,12 500,12 500,30 570,30" fill="none" stroke="var(--primary)" stroke-width="2"/>
    <text x="12" y="56" fill="var(--amber)" font-size="9.5" font-weight="700">VALID</text>
    <polyline points="60,62 120,62 120,42 290,42 290,62 570,62" fill="none" stroke="var(--amber)" stroke-width="2.2"/>
    <text x="12" y="88" fill="var(--emerald)" font-size="9.5" font-weight="700">READY</text>
    <polyline points="60,94 380,94 380,74 520,74 520,94 570,94" fill="none" stroke="var(--emerald)" stroke-width="2.2"/>
    <rect x="260" y="38" width="55" height="28" fill="var(--rose)" opacity="0.22" stroke="var(--rose)" stroke-dasharray="3 2"/>
    <text x="290" y="106" text-anchor="middle" fill="var(--rose)" font-size="9" font-weight="700">Inspect Cycle 3 transition!</text>
  </svg>`;

  const TIMING_APB_SVG = `<svg viewBox="0 0 600 112" role="img" aria-label="APB PENABLE asserted without SETUP phase">
    <text x="12" y="24" fill="var(--text-2)" font-size="9.5" font-weight="700">PCLK</text>
    <polyline points="60,30 100,30 100,12 180,12 180,30 260,30 260,12 340,12 340,30 420,30 420,12 500,12 500,30 570,30" fill="none" stroke="var(--primary)" stroke-width="2"/>
    <text x="12" y="56" fill="var(--amber)" font-size="9.5" font-weight="700">PSEL</text>
    <polyline points="60,62 120,62 120,42 420,42 420,62 570,62" fill="none" stroke="var(--amber)" stroke-width="2.2"/>
    <text x="12" y="88" fill="var(--rose)" font-size="9.5" font-weight="700">PEN</text>
    <polyline points="60,94 120,94 120,74 420,74 420,94 570,94" fill="none" stroke="var(--rose)" stroke-width="2.2"/>
    <text x="270" y="106" text-anchor="middle" fill="var(--rose)" font-size="9" font-weight="700">PSEL &amp; PENABLE rose on the exact same cycle!</text>
  </svg>`;

  const TIMING_STA_SVG = `<svg viewBox="0 0 600 108" role="img" aria-label="Short path hold risk near capture edge">
    <text x="12" y="26" fill="var(--text-2)" font-size="9.5" font-weight="700">CLK</text>
    <polyline points="60,32 140,32 140,12 280,12 280,32 420,32 420,12 560,12" fill="none" stroke="var(--primary)" stroke-width="2"/>
    <text x="12" y="66" fill="var(--emerald)" font-size="9.5" font-weight="700">D_cap</text>
    <rect x="160" y="50" width="16" height="22" fill="var(--rose)" opacity="0.3" stroke="var(--rose)"/>
    <text x="260" y="65" fill="var(--rose)" font-size="9" font-weight="700">Data flips 0.05 ns after edge (T_h = 0.12 ns!)</text>
    <text x="300" y="96" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Check whether slowing clock frequency fixes this violation.</text>
  </svg>`;

  const QUESTIONS = [
    // Mode A — Technical Questions
    { id: 'ie_a1', mode: 'A', cat: 'Verilog RTL Design', diff: 'BEGINNER', title: 'Blocking vs Non-Blocking Event Scheduling', prompt: 'Explain the exact difference between `=` and `<=` in Verilog/SystemVerilog and why using `=` inside `always_ff` causes race conditions across modules.', solution: 'Blocking (`=`) updates immediately in the Active region, collapsing pipelines and creating execution-order races across `always` blocks. Non-blocking (`<=`) evaluates all RHS expressions first and schedules LHS updates in the NBA region, faithfully modeling parallel flip-flops.', hint: 'Reference Active vs NBA scheduling regions.' },
    { id: 'ie_a2', mode: 'A', cat: 'SystemVerilog', diff: 'INTERMEDIATE', title: '4-State vs 2-State & OOP Polymorphism', prompt: 'Why should RTL ports use `logic` instead of `bit`, and why is `virtual` required on overridden base-class methods in verification environments?', solution: '`bit` coerces `X`/`Z` to `0`, hiding uninitialized reset bugs at DUT boundaries. Without `virtual`, method dispatch uses the static handle type (`base_pkt`) rather than the runtime subclass object (`err_pkt`).', hint: 'Think about X-propagation and static vs dynamic dispatch.' },
    { id: 'ie_a3', mode: 'A', cat: 'CDC Verification', diff: 'ADVANCED', title: 'Multi-Bit CDC & Reconvergence', prompt: 'Why can you NOT synchronize an 8-bit counter by placing eight independent 2-FF synchronizers on each bit, and what happens if two independently synchronized single-bit flags reconverge?', solution: 'Skew causes some bits to capture the old value and others the new value (corrupt mixed code). Even valid 1-bit syncs can resolve 1 cycle apart, producing transient glitches/illegal states if they reconverge in combinational logic.', hint: 'Consider `0111 -> 1000` skew and ±1 cycle uncertainty.' },
    { id: 'ie_a4', mode: 'A', cat: 'UFS and UniPro', diff: 'ADVANCED', title: 'UFS UPIU Write Flow & UniPro Layers', prompt: 'Trace the 4 UPIU packets of a UFS Write command and explain the distinct responsibilities of MIPI UniPro L2 vs MIPI M-PHY.', solution: 'UFS Write: Host sends `COMMAND` → Device sends `RTT` (Ready-To-Transfer) → Host sends `DATA OUT` → Device sends `RESPONSE`. UniPro L2 guarantees reliable frame delivery (CRC, seq#, NAC/ACK replay, credits); M-PHY handles physical serial gears (PWM/HS) and Hibern8 sleep.', hint: 'Why must the host wait for RTT?' },
    { id: 'ie_a5', mode: 'A', cat: 'Low Power RTL', diff: 'INTERMEDIATE', title: 'Isolation Clamp Polarity & SRFF Ordering', prompt: 'Why must isolation cells be powered by an always-on rail, and what is the exact safe sequence for entering and exiting deep sleep with retention flops?', solution: 'If powered by `VVDD`, the ISO cell shuts off too and floats! Power-down: Gate Clock → Assert ISO → Pulse SAVE → Power OFF. Power-up: Power ON & wait `ack` → Pulse RESTORE → Release ISO → Ungate Clock.', hint: 'Watch active-low signals (clamp 1) vs active-high (clamp 0).' },
    { id: 'ie_a6', mode: 'A', cat: 'Design Verification', diff: 'EXPERT', title: 'Vacuous SVA & Coverage Closure', prompt: 'Explain how an assertion suite can report 100% pass while missing a fatal backpressure bug, and how functional coverage closes that gap.', solution: 'If antecedent `(valid && !ready)` never happens in random sim, `|=>` passes vacuously! Pair assertions with `cover property` and `covergroup` cross bins (`burst × len × backpressure`) to verify antecedents actually fired.', hint: 'Check non-vacuous hits and cross coverage.' },

    // Mode B — RTL Coding
    { id: 'ie_b1', mode: 'B', cat: 'Verilog RTL Design', diff: 'BEGINNER', title: 'Parameterizable Synchronous Shift Register', prompt: 'Write synthesizable SystemVerilog for a parameterizable `DEPTH`-stage shift register with active-low async reset, `en` clock-enable, and `din -> dout`.', starter: 'module shift_reg #(parameter int DEPTH = 4, W = 8) (\n  input  logic         clk, rst_n, en,\n  input  logic [W-1:0] din,\n  output logic [W-1:0] dout\n);\n  // Write your RTL here\nendmodule', solution: 'logic [W-1:0] pipe [0:DEPTH-1];\nalways_ff @(posedge clk or negedge rst_n) begin\n  if (!rst_n) for (int i=0; i<DEPTH; i++) pipe[i] <= \'0;\n  else if (en) begin\n    pipe[0] <= din;\n    for (int i=1; i<DEPTH; i++) pipe[i] <= pipe[i-1];\n  end\nend\nassign dout = pipe[DEPTH-1];', hint: 'Handle `DEPTH == 1` edge case cleanly and use `<=` inside `always_ff`.' },
    { id: 'ie_b2', mode: 'B', cat: 'FSM Design', diff: 'INTERMEDIATE', title: 'Sequence Detector FSM (1011 Overlapping)', prompt: 'Write a synthesizable Moore FSM detecting overlapping serial bit pattern `1011` on `din` with synchronous reset and registered glitch-free output `hit`.', starter: 'module seq1011 (\n  input  logic clk, rst, din,\n  output logic hit\n);\n  typedef enum logic [2:0] {S0, S1, S10, S101, S1011} st_e;\n  // Complete next-state + output logic\nendmodule', solution: 'Use `unique case (st_q)` with safe `default: st_d = S0;`. Key overlapping edge: from `S1011`, `din==1` goes to `S1` (reuses trailing `1`), `din==0` goes to `S10` (reuses trailing `10`!). Drive `hit <= (st_d == S1011);`.', hint: 'Check transition out of `S1011` for BOTH `din=0` and `din=1`!' },
    { id: 'ie_b3', mode: 'B', cat: 'RAM Design', diff: 'INTERMEDIATE', title: '1R1W SRAM Wrapper with Write-First Bypass', prompt: 'Write synthesizable RTL wrapping a 1-cycle SDP SRAM macro (`sram_rdata`) so simultaneous read & write to the same address returns the new `wdata` instead of unknown collision data.', starter: '// Inputs: clk, we, waddr, wdata, re, raddr\n// Macro output: sram_rdata (1-cycle latency)\n// Output: rdata (Write-First guaranteed)', solution: 'logic byp_q; logic [W-1:0] wdata_q;\nalways_ff @(posedge clk) begin\n  byp_q   <= (re && we && (raddr == waddr));\n  wdata_q <= wdata;\nend\nassign rdata = byp_q ? wdata_q : sram_rdata;', hint: 'Register BOTH the match flag and `wdata` by 1 cycle to align with SRAM `rdata`!' },

    // Mode C — Debugging
    { id: 'ie_c1', mode: 'C', cat: 'RTL Debugging', diff: 'INTERMEDIATE', title: 'Find & Fix: Mixed Signedness & Truncation Bug', prompt: 'The module below should compute signed `sum = a + b` (`a` in `-128..127`, `b` in `0..15`). Explain why `a = -5, b = 3` outputs `254` and fix the code.', starter: 'module mix_add(\n  input  logic signed [7:0] a,\n  input  logic        [3:0] b,\n  output logic signed [8:0] sum\n);\n  assign sum = a + b; // BUG!\nendmodule', solution: 'Mixing signed `a` with unsigned `b` forces unsigned evaluation: `a` (`-5` = `8\'hFB`) zero-extends to `251`, giving `254`! Fix: `assign sum = a + $signed({1\'b0, b});`.', hint: 'Review IEEE 1800 signedness promotion rules for binary operators.' },
    { id: 'ie_c2', mode: 'C', cat: 'Lint and Coding Guidelines', diff: 'BEGINNER', title: 'Find & Fix: Inferred Latch & Multi-Driver', prompt: 'Identify the two lint/synthesis hazards in the snippet below and rewrite it cleanly.', starter: 'always_comb begin\n  if (en) begin\n    if (sel) y = a;\n    else     y = b;\n  end\nend\nassign y = force_zero ? 1\'b0 : y; // BUG 2!', solution: 'Bug 1: missing `else y = 1\'b0;` when `en == 0` infers an unintended latch. Bug 2: `y` has BOTH procedural and continuous drivers (combinational loop + multi-driver!). Fix: single `always_comb` with default `y = 1\'b0;` and `if (!force_zero && en) y = sel ? a : b;`.', hint: 'Check uncovered branches and driver counts on `y`.' },
    { id: 'ie_c3', mode: 'C', cat: 'FIFO Architecture', diff: 'ADVANCED', title: 'Find & Fix: Full/Empty Ambiguity Bug', prompt: 'In this depth-8 FIFO (`ADDR_W=3`), explain why the 8th write silently overwrites slot 0 and breaks `empty`!', starter: 'logic [2:0] wptr, rptr;\nassign empty = (wptr == rptr);\nassign full  = (wptr == rptr); // BUG: ambiguous!', solution: '3-bit pointers cannot distinguish 0 items from 8 items. Fix: extend BOTH pointers to 4 bits (`[3:0]`), keep `empty = (wptr == rptr)`, and set `full = (wptr[3] != rptr[3]) && (wptr[2:0] == rptr[2:0])`.', hint: 'Add one extra wrap MSB bit!' },

    // Mode D — Timing Analysis
    { id: 'ie_d1', mode: 'D', cat: 'AXI Protocol', diff: 'INTERMEDIATE', title: 'Timing Violation: AXI VALID/READY Waveform', prompt: 'Inspect the AXI waveform below. Identify the exact protocol violation on Cycle 3 and explain its downstream failure impact.', svg: TIMING_AXI_SVG, solution: '`VALID` deasserted while `READY` was still LOW — illegal in AXI! Once `VALID` asserts, it must remain HIGH (with stable payload) until `VALID && READY` handshake occurs. Dropping `VALID` silently loses or corrupts transactions.', hint: 'Check `VALID` stability before `READY` rises.' },
    { id: 'ie_d2', mode: 'D', cat: 'APB Protocol', diff: 'BEGINNER', title: 'Timing Violation: APB Phase Waveform', prompt: 'Inspect the APB waveform below. What required protocol phase is missing on Cycle 1?', svg: TIMING_APB_SVG, solution: 'The `SETUP` phase (`PSEL=1, PENABLE=0`) was skipped! `PSEL` and `PENABLE` must NOT assert on the same rising clock edge — `PSEL` asserts first for 1 cycle (`SETUP`), then `PENABLE` asserts on the next cycle (`ACCESS`).', hint: 'Compare Cycle 1 values of `PSEL` and `PENABLE`.' },
    { id: 'ie_d3', mode: 'D', cat: 'STA Fundamentals', diff: 'INTERMEDIATE', title: 'Timing Violation: Post-Edge Data Transition', prompt: 'Inspect the capture-flop waveform below. Name the timing violation, verify whether slowing `CLK` fixes it, and state two valid silicon fixes.', svg: TIMING_STA_SVG, solution: 'HOLD violation (`0.05 ns < T_h = 0.12 ns`)! Slowing `CLK` does NOT fix single-cycle hold (`T_clk` cancels out). Valid fixes: (1) insert HVT delay buffer on the short data path, (2) reduce positive clock skew (`T_cap - T_launch`).', hint: 'Compare arrival vs `T_h` immediately after the launch/capture edge.' },

    // Mode E — Architecture Design
    { id: 'ie_e1', mode: 'E', cat: 'FIFO Architecture', diff: 'EXPERT', title: 'Architect an Async FIFO (200 MHz → 125 MHz)', prompt: 'Design the block architecture of an asynchronous FIFO transferring 32-bit bursts across unrelated clocks. Specify pointer encoding, depth rounding, synchronizer placement, reset strategy, and flag pessimism.', solution: 'Power-of-2 depth, `(ADDR_W+1)` binary + registered Gray pointers, 2-FF synchronizers (`ASYNC_REG`) crossing Gray pointers, safe pessimistic `full`/`empty` generation, and async-assert / sync-deassert reset per domain (draining/resetting both sides cleanly).', hint: 'Cover Gray registration, wrap bits, reset, and CDC pessimism.' },
    { id: 'ie_e2', mode: 'E', cat: 'AXI Protocol', diff: 'EXPERT', title: 'Architect a Multi-Master AXI4 Interconnect Bridge', prompt: 'Sketch a 4-master × 4-slave AXI4 crossbar architecture supporting out-of-order responses, unmapped addresses, QoS arbitration, and deadlock prevention.', solution: 'Split read/write crossbars; prepend 2-bit master-port index to `AxID` downstream and strip on `B`/`R` return; mutually exclusive power-of-2 address decoder + default error slave (`DECERR`); rotating RR/WRR arbiter locking until `WLAST`; separate request/response VCs/FIFOs to prevent cyclic deadlock.', hint: 'Include ID tagging, default `DECERR` slave, locking & VC separation.' },

    // Mode F — Progressive Mock Interview (4 fixed progressive stages)
    { id: 'ie_f1', mode: 'F', cat: 'FSM Design', diff: 'BEGINNER', title: 'Mock Round 1: Safe Reset & FSM Encoding', prompt: 'Compare One-Hot vs Binary FSM encoding for FPGA vs ASIC and explain why a `default` branch is mandatory even when all named states appear covered.', solution: 'One-Hot uses more FFs but simpler decode logic (faster, ideal for FPGA/high-speed ASIC). Binary minimizes FF area. A `default` branch guarantees recovery from illegal/SEU/X states and avoids latches.', hint: 'Think about flip-flops vs combinational decode depth.' },
    { id: 'ie_f2', mode: 'F', cat: 'FIFO Architecture', diff: 'INTERMEDIATE', title: 'Mock Round 2: Simultaneous Push & Pop on Full FIFO', prompt: 'What should happen when `wr_en && rd_en` occur simultaneously on a FULL synchronous FIFO? Handle the boundary condition cleanly.', solution: 'Because 1 word exits while 1 arrives, count remains unchanged (no overflow!). Allow the push when `(wr_en && (!full || rd_en))` ONLY if your design permits combinational `rd_en -> wr_en` timing (watch timing closure!).', hint: 'Check both functional count preservation AND timing path tradeoff.' },
    { id: 'ie_f3', mode: 'F', cat: 'CDC Verification', diff: 'ADVANCED', title: 'Mock Round 3: Reset Release & Static Sign-Off', prompt: 'Explain the difference between CDC and RDC, and describe how you would sign off a reset crossing between two unrelated clock domains.', solution: 'CDC checks data/control crossing between asynchronous clocks; RDC checks reset-asserted flops feeding flops reset by a different/unsynchronized reset (metastability on reset release!). Fix with isolation, synchronous reset gating, or reset bridges, then verify with static RDC checks.', hint: 'Think about reset assertion vs deassertion.' },
    { id: 'ie_f4', mode: 'F', cat: 'STA Fundamentals', diff: 'EXPERT', title: 'Mock Round 4: Closure Trade-Offs at Tape-Out', prompt: 'Post-route STA shows 1 setup failure (`−0.06 ns`) and 40 hold failures (`−0.04 ns`) at FF corner. Describe your exact minimal-perturbation fix strategy and sign-off verification checks.', solution: 'Fix setup via same-footprint Vt swap (`SVT→LVT`) on 1–2 bottleneck cells (zero routing rip-up). Fix hold via small HVT spare delay buffers near capture FFs (or bounded negative skew). Re-run MCMM STA/SI, DRC/LVS, IR/EM, and **LEC** equivalence before GDSII release.', hint: 'Avoid full re-route; remember LEC after ECOs!' }
  ];

  const SCALE = [
    { v: 0, lbl: '0' },
    { v: 1, lbl: '1' },
    { v: 2, lbl: '2' },
    { v: 3, lbl: '3' }
  ];

  let activeMode = 'A'; // A | B | C | D | E | F | ANALYTICS
  let filterCat = 'ALL';
  let activeQIdx = 0;
  let mockIdx = 0;
  let drafts = {};
  let hintOpen = false;
  let revealed = false;
  let dimScores = {}; // dimId -> 0..3

  function computeAnalytics(history) {
    const hist = Array.isArray(history) ? history : [];
    const byCat = S.safeDict();
    const byDim = S.safeDict();
    DIMENSIONS.forEach((d) => { byDim[d.id] = { label: d.label, sum: 0, cnt: 0 }; });

    let totalPct = 0;
    hist.forEach((h) => {
      if (!h) return;
      const pct = S.clampPct(h.pct, 0);
      totalPct += pct;
      const cat = S.safeStr(h.cat, 60, 'General');
      if (S.safeKeys({ [cat]: 1 }).length) {
        if (!byCat[cat]) byCat[cat] = { cat, sum: 0, cnt: 0 };
        byCat[cat].sum += pct;
        byCat[cat].cnt += 1;
      }
      if (S.isPlainObject(h.dims)) {
        DIMENSIONS.forEach((d) => {
          const v = h.dims[d.id];
          if (typeof v === 'number' && Number.isFinite(v)) {
            byDim[d.id].sum += S.clampInt(v, 0, 3, 0);
            byDim[d.id].cnt += 1;
          }
        });
      }
    });

    const catRows = Object.keys(byCat).map((k) => ({
      cat: k,
      attempts: byCat[k].cnt,
      avgPct: Math.round(byCat[k].sum / Math.max(1, byCat[k].cnt))
    })).sort((a, b) => a.avgPct - b.avgPct);

    const dimRows = DIMENSIONS.map((d) => ({
      id: d.id,
      label: d.label,
      avg: byDim[d.id].cnt ? Math.round((byDim[d.id].sum / byDim[d.id].cnt) * 10) / 10 : 0,
      cnt: byDim[d.id].cnt
    })).sort((a, b) => a.avg - b.avg);

    return {
      attempts: hist.length,
      avgPct: hist.length ? Math.round(totalPct / hist.length) : 0,
      catRows,
      dimRows,
      weakCats: catRows.filter((c) => c.avgPct < 70).slice(0, 3),
      weakDims: dimRows.filter((d) => d.cnt > 0 && d.avg < 2.0).slice(0, 3)
    };
  }

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    const onToast = (opts && typeof opts.onToast === 'function') ? opts.onToast : () => {};
    if (!Array.isArray(labState.ivEnvHistory)) labState.ivEnvHistory = [];

    const modeTabs = MODES.map((m) => `<button type="button" class="cdclab-tab ${activeMode === m.id ? 'active' : ''}" data-ie-mode="${m.id}">${S.esc(m.label)}</button>`).join('') +
      `<button type="button" class="cdclab-tab ${activeMode === 'ANALYTICS' ? 'active' : ''}" data-ie-mode="ANALYTICS">Analytics (${labState.ivEnvHistory.length})</button>`;

    if (activeMode === 'ANALYTICS') {
      const an = computeAnalytics(labState.ivEnvHistory);
      mount.innerHTML = `
        <div class="lab-card">
          <div class="lab-head">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                <span class="badge badge-violet">Interview Prep Environment</span>
                <span class="badge badge-emerald mono">${an.attempts} attempt(s) saved</span>
              </div>
              <h1 class="page-title" style="margin:2px 0 4px;font-size:1.3rem">Interview Performance &amp; Improvement Plan</h1>
              <p style="margin:0;color:var(--text-2);font-size:0.84rem">All self-evaluated attempts are stored locally in IndexedDB — previous results are preserved.</p>
            </div>
          </div>
          <div class="cdclab-tabs" role="tablist">${modeTabs}</div>
          <div class="iv-kpi-grid">
            <div class="iv-kpi-card"><div class="iv-kpi-lbl">Attempts</div><div class="iv-kpi-val" style="color:var(--primary)">${an.attempts}</div></div>
            <div class="iv-kpi-card"><div class="iv-kpi-lbl">Avg Score</div><div class="iv-kpi-val" style="color:${an.avgPct >= 75 ? 'var(--emerald)' : 'var(--amber)'}">${an.attempts ? an.avgPct + '%' : '—'}</div></div>
            <div class="iv-kpi-card"><div class="iv-kpi-lbl">Categories Covered</div><div class="iv-kpi-val" style="color:var(--violet)">${an.catRows.length}/${CATEGORIES.length}</div></div>
            <div class="iv-kpi-card"><div class="iv-kpi-lbl">Weak Categories</div><div class="iv-kpi-val" style="color:var(--rose)">${an.weakCats.length}</div></div>
          </div>

          ${an.attempts === 0
            ? '<div class="empty-state" style="padding:20px">Complete any interview question in Modes A–F and save your rubric rating to populate analytics!</div>'
            : `
              <div class="dash-grid-2">
                <div class="panel" style="padding:14px;background:var(--surface-2)">
                  <strong style="font-size:0.9rem">7 Evaluation Dimensions (0–3 scale)</strong>
                  <div class="cat-bar-list" style="margin-top:8px">
                    ${an.dimRows.map((d) => `
                      <div class="cat-bar-row">
                        <div class="cat-bar-top"><span>${S.esc(d.label)}</span><span class="mono">${d.avg}/3 (${d.cnt})</span></div>
                        <div class="progress-track"><div class="progress-fill" style="width:${Math.round((d.avg / 3) * 100)}%"></div></div>
                      </div>
                    `).join('')}
                  </div>
                </div>
                <div class="panel" style="padding:14px;background:var(--surface-2)">
                  <strong style="font-size:0.9rem">Topic-Wise Performance</strong>
                  <div class="cat-bar-list" style="margin-top:8px">
                    ${an.catRows.map((c) => `
                      <div class="cat-bar-row">
                        <div class="cat-bar-top"><span>${S.esc(c.cat)} (${c.attempts})</span><span class="mono">${c.avgPct}%</span></div>
                        <div class="progress-track"><div class="progress-fill" style="width:${c.avgPct}%"></div></div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              </div>
              ${(an.weakCats.length || an.weakDims.length) ? `
                <div class="panel" style="padding:13px;background:var(--surface-2);border-left:4px solid var(--amber)">
                  <strong style="font-size:0.9rem">Improvement Recommendations</strong>
                  <ul style="margin:6px 0 0;padding-left:18px;font-size:0.84rem;color:var(--text-2);line-height:1.5">
                    ${an.weakCats.map((c) => `<li>Focus on <strong>${S.esc(c.cat)}</strong> (current avg: ${c.avgPct}%). Practice matching Labs &amp; Academies.</li>`).join('')}
                    ${an.weakDims.map((d) => `<li>Strengthen <strong>${S.esc(d.label)}</strong> (avg ${d.avg}/3) before moving to harder prompts.</li>`).join('')}
                  </ul>
                </div>
              ` : ''}
            `}
        </div>
      `;
      mount.querySelectorAll('[data-ie-mode]').forEach((b) => {
        b.addEventListener('click', () => { activeMode = b.dataset.ieMode; hintOpen = false; revealed = false; dimScores = {}; render(mount, opts); });
      });
      return;
    }

    // Active Interview Mode (A..F)
    let pool = QUESTIONS.filter((q) => q.mode === activeMode);
    if (activeMode !== 'F' && filterCat !== 'ALL') {
      const narrowed = pool.filter((q) => q.cat === filterCat);
      if (narrowed.length) pool = narrowed;
    }
    const idx = activeMode === 'F' ? Math.min(mockIdx, pool.length - 1) : Math.min(activeQIdx, Math.max(0, pool.length - 1));
    const q = pool[idx] || pool[0] || QUESTIONS[0];
    const modeMeta = MODES.find((m) => m.id === activeMode) || MODES[0];
    const allRated = DIMENSIONS.every((d) => dimScores[d.id] != null);
    const curSum = DIMENSIONS.reduce((s, d) => s + (dimScores[d.id] != null ? dimScores[d.id] : 0), 0);
    const curPct = Math.round((curSum / (DIMENSIONS.length * 3)) * 100);

    const draftVal = drafts[q.id] != null ? drafts[q.id] : (q.starter || '');

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">Interview Prep Environment</span>
              <span class="badge badge-neutral mono">14 Categories · 6 Modes</span>
            </div>
            <h1 class="page-title" style="margin:2px 0 4px;font-size:1.3rem">Interactive Semiconductor Interview Lab</h1>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">${S.esc(modeMeta.desc)} · Transparent 7-dimension rubric self-evaluation.</p>
          </div>
          ${activeMode !== 'F' ? `
            <select class="select" id="ieCatSel" style="width:auto;min-width:190px" aria-label="Filter category">
              <option value="ALL" ${filterCat === 'ALL' ? 'selected' : ''}>All 14 Categories</option>
              ${CATEGORIES.map((c) => `<option value="${S.esc(c)}" ${filterCat === c ? 'selected' : ''}>${S.esc(c)}</option>`).join('')}
            </select>
          ` : `<span class="badge badge-amber mono">Mock Round ${idx + 1}/${pool.length}</span>`}
        </div>

        <div class="cdclab-tabs" role="tablist" aria-label="Interview modes">${modeTabs}</div>

        <div class="lab-honesty-note" style="margin:0"><strong>Honesty Notice:</strong> No automated Verilog/SystemVerilog compiler runs in the browser, and free-text responses are <strong>not</strong> objectively auto-verified. Score yourself honestly against the curated reference solution and 7-dimension rubric.</div>

        <div class="rev-list" role="tablist" aria-label="Prompts in current mode">
          ${pool.map((item, i) => `<button type="button" class="eng-lab-pill ${i === idx ? 'active' : ''}" data-ie-q="${i}">${S.esc(item.diff.slice(0, 3))} · ${S.esc(item.title)}</button>`).join('')}
        </div>

        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <span class="badge badge-primary">${S.esc(q.cat)}</span>
            <span class="badge badge-neutral">${S.esc(q.diff)}</span>
            <span class="badge badge-violet">Mode ${S.esc(q.mode)}</span>
          </div>
          <h2 style="margin:0;font-size:1.06rem">${S.esc(q.title)}</h2>
          <p style="margin:0;font-size:0.9rem;line-height:1.55">${S.esc(q.prompt)}</p>

          ${q.svg ? `<div class="eng-svg-box">${q.svg}</div>` : ''}

          <textarea class="textarea mono" id="ieDraft" placeholder="${activeMode === 'B' || activeMode === 'C' ? 'Write your synthesizable Verilog/SystemVerilog solution here…' : 'Write your explanation, design diagram notes, or equations here…'}" style="min-height:130px;background:var(--code-bg);color:var(--code-text)">${S.esc(draftVal)}</textarea>

          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm" id="ieHintBtn">${hintOpen ? 'Hide Hint' : 'Show Hint'}</button>
            <button type="button" class="btn btn-primary btn-sm" id="ieRevealBtn">${revealed ? 'Hide Solution & Rubric' : 'Reveal Solution & 7-Dimension Rubric'}</button>
          </div>
          ${hintOpen ? `<div class="rev-hint"><strong>Hint:</strong> ${S.esc(q.hint)}</div>` : ''}
        </div>

        ${revealed ? `
          <div class="panel" style="padding:14px;background:var(--surface-2);border-left:4px solid var(--emerald);display:flex;flex-direction:column;gap:12px">
            <div>
              <strong style="font-size:0.9rem">Curated Reference Solution</strong>
              <pre class="code-block" style="margin:6px 0 0;white-space:pre-wrap"><code>${S.esc(q.solution)}</code></pre>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px">
                <strong style="font-size:0.9rem">7-Dimension Self-Evaluation Rubric (0–3 each)</strong>
                <span class="badge ${curPct >= 75 ? 'badge-emerald' : curPct >= 50 ? 'badge-amber' : 'badge-neutral'} mono">${curSum}/${DIMENSIONS.length * 3} (${curPct}%)</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px">
                ${DIMENSIONS.map((d) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;border-radius:6px;background:var(--surface);border:1px solid var(--border);flex-wrap:wrap">
                    <span style="font-size:0.84rem;font-weight:600">${S.esc(d.label)}</span>
                    <div style="display:flex;gap:4px">
                      ${SCALE.map((sc) => `<button type="button" class="btn btn-sm ${dimScores[d.id] === sc.v ? 'btn-primary' : ''}" data-ie-dim="${d.id}" data-ie-val="${sc.v}" style="min-width:34px">${sc.lbl}</button>`).join('')}
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-emerald btn-sm" id="ieSaveAttempt" ${allRated ? '' : 'disabled'}>Save Attempt Locally${activeMode === 'F' && idx < pool.length - 1 ? ' & Next Round →' : ''}</button>
              <button type="button" class="btn btn-sm" id="ieViewAn">View Analytics →</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    const dEl = mount.querySelector('#ieDraft');
    if (dEl) dEl.addEventListener('input', () => { drafts[q.id] = dEl.value; });

    const catSel = mount.querySelector('#ieCatSel');
    if (catSel) catSel.addEventListener('change', (e) => { filterCat = e.target.value; activeQIdx = 0; hintOpen = false; revealed = false; dimScores = {}; render(mount, opts); });

    mount.querySelectorAll('[data-ie-mode]').forEach((b) => {
      b.addEventListener('click', () => { activeMode = b.dataset.ieMode; activeQIdx = 0; hintOpen = false; revealed = false; dimScores = {}; render(mount, opts); });
    });
    mount.querySelectorAll('[data-ie-q]').forEach((b) => {
      b.addEventListener('click', () => {
        if (activeMode === 'F') mockIdx = Number(b.dataset.ieQ);
        else activeQIdx = Number(b.dataset.ieQ);
        hintOpen = false; revealed = false; dimScores = {};
        render(mount, opts);
      });
    });
    mount.querySelector('#ieHintBtn').addEventListener('click', () => { hintOpen = !hintOpen; render(mount, opts); });
    mount.querySelector('#ieRevealBtn').addEventListener('click', () => { revealed = !revealed; render(mount, opts); });
    mount.querySelectorAll('[data-ie-dim]').forEach((b) => {
      b.addEventListener('click', () => { dimScores[b.dataset.ieDim] = Number(b.dataset.ieVal); render(mount, opts); });
    });
    const saveBtn = mount.querySelector('#ieSaveAttempt');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        if (!allRated) return;
        const dimsCopy = {};
        DIMENSIONS.forEach((d) => { dimsCopy[d.id] = S.clampInt(dimScores[d.id], 0, 3, 0); });
        labState.ivEnvHistory.unshift({
          id: q.id,
          date: new Date().toISOString().slice(0, 10),
          mode: q.mode,
          cat: q.cat,
          diff: q.diff,
          pct: curPct,
          dims: dimsCopy
        });
        if (labState.ivEnvHistory.length > MAX_HIST) labState.ivEnvHistory.length = MAX_HIST;
        onSave();
        onToast(`Attempt saved (${curPct}%). Previous results preserved.`, 'success');
        dimScores = {}; revealed = false; hintOpen = false;
        if (activeMode === 'F' && idx < pool.length - 1) mockIdx += 1;
        render(mount, opts);
      });
    }
    const anBtn = mount.querySelector('#ieViewAn');
    if (anBtn) anBtn.addEventListener('click', () => { activeMode = 'ANALYTICS'; render(mount, opts); });
  }

  return { CATEGORIES, MODES, DIMENSIONS, QUESTIONS, computeAnalytics, render };
})();
