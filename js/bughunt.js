'use strict';
/**
 * PM.BugHunt — Expanded RTL / CDC / Protocol Debugging Environment (Module 3)
 *
 * Covers all 20 requested bug categories (+ existing SDC bonus) across
 * Beginner, Intermediate, Advanced, and Expert difficulty levels:
 *   - Design intention, clickable buggy RTL lines, root-cause selector
 *   - Interactive fix code editor with client-side heuristic draft checker
 *   - Hints, corrected RTL, explanation of why the fix works
 *   - Before/After timing waveforms via reusable PM.WaveformEngine.mountMiniPlayer
 *   - Related interview questions & persistent challenge scoring
 *   - CDC Sign-Off Triage & MTBF Sensitivity Estimator (preserved)
 *
 * Preserves all 7 original challenge IDs so existing IndexedDB progress stays intact.
 * Clearly distinguishes heuristic checks from actual RTL compilation/simulation.
 */
window.PM = window.PM || {};

PM.BugHunt = (function () {
  const S = PM.Sec;
  let tab = 'hunt';
  let diffFilter = 'ALL';
  let curIdx = 0;
  let selectedLine = -1;
  let selectedCat = '';
  let hintOpen = false;
  let revealed = false;
  let feedback = null;
  let draftCode = '';
  let draftResult = null;
  let loadedId = '';
  let miniPlayer = null;

  function stop() {
    if (miniPlayer && typeof miniPlayer.stop === 'function') {
      miniPlayer.stop();
      miniPlayer = null;
    }
  }

  const CATEGORIES = [
    'Combinational Logic',
    'Sequential Logic',
    'Blocking/NBA Race',
    'Sensitivity List',
    'Unintended Latch',
    'Multiple Drivers',
    'Width Mismatch',
    'Signedness Mismatch',
    'Parameterization Bug',
    'Reset Bug',
    'FIFO Full/Empty',
    'Pointer Wraparound',
    'CDC Violation',
    'AXI Rule',
    'APB Rule',
    'FSM Deadlock',
    'Counter Overflow',
    'Clock Enable Bug',
    'Race Condition',
    'State Transition Bug',
    'SDC Error'
  ];

  // Reusable compact before/after waveforms for challenges not sharing a main scenario ID
  const WF_LATCH = {
    id: 'bh_wf_latch',
    title: 'Missing Branch: Clean Default vs Inferred Latch',
    protocol: 'Comb RTL',
    periodNs: 4,
    validSig: '',
    readySig: '',
    correct: {
      label: 'Fixed (Default) ✓',
      notes: ['T0: sel=00 → a (0).', 'T1: sel=01 → b (1).', 'T2: sel=10 → c (0).', 'T3: sel=11 → explicit default 0.'],
      signals: [
        { name: 'sel', kind: 'bus', role: 'Mux select', color: '#a78bfa', vals: ['00','01','10','11'] },
        { name: 'out', kind: 'bit', role: 'Comb output', color: '#34d399', vals: [0,1,0,0] }
      ]
    },
    incorrect: {
      label: 'Buggy (Latch) ✗',
      notes: ['T0: sel=00 → a (0).', 'T1: sel=01 → b (1).', 'T2: sel=10 → c (0).', 'T3: sel=11 omitted — holds prior value (latch)!'],
      signals: [
        { name: 'sel', kind: 'bus', role: 'Mux select', color: '#a78bfa', vals: ['00','01','10','11'] },
        { name: 'out', kind: 'bit', role: 'Latched output!', color: '#fb7185', vals: [0,1,0,1], badIdx: [3] }
      ]
    }
  };

  const WF_NBA = {
    id: 'bh_wf_nba',
    title: '2-FF Shift Register: NBA (<=) vs Blocking (=)',
    protocol: 'Seq RTL',
    periodNs: 4,
    validSig: '',
    readySig: '',
    correct: {
      label: 'Fixed (<=) ✓',
      notes: ['T0: d=0, q1=0, q2=0.', 'T1: d=1 → q1=1, q2=0 (old q1).', 'T2: d=0 → q1=0, q2=1 (1-cycle shift!).', 'T3: d=0 → q1=0, q2=0.'],
      signals: [
        { name: 'clk', kind: 'clk', role: 'Clock', color: '#e2e8f0', vals: [0,1,0,1] },
        { name: 'd',   kind: 'bit', role: 'Input', color: '#38bdf8', vals: [0,1,0,0] },
        { name: 'q1',  kind: 'bit', role: 'Stage 1', color: '#fbbf24', vals: [0,1,0,0] },
        { name: 'q2',  kind: 'bit', role: 'Stage 2', color: '#34d399', vals: [0,0,1,0] }
      ]
    },
    incorrect: {
      label: 'Buggy (=) ✗',
      notes: ['T0: d=0, q1=0, q2=0.', 'T1: d=1 → q1=1 IMMEDIATELY, q2=1 same edge!', 'T2: d=0 → both drop to 0 (stage collapsed!).', 'T3: d=0, q1=0, q2=0.'],
      signals: [
        { name: 'clk', kind: 'clk', role: 'Clock', color: '#e2e8f0', vals: [0,1,0,1] },
        { name: 'd',   kind: 'bit', role: 'Input', color: '#38bdf8', vals: [0,1,0,0] },
        { name: 'q1',  kind: 'bit', role: 'Stage 1', color: '#fbbf24', vals: [0,1,0,0] },
        { name: 'q2',  kind: 'bit', role: 'Collapsed!', color: '#fb7185', vals: [0,1,0,0], badIdx: [1,2] }
      ]
    }
  };

  const WF_WIDTH = {
    id: 'bh_wf_width',
    title: 'Accumulator Width Truncation vs Extended Sum',
    protocol: 'Arithmetic',
    periodNs: 4,
    validSig: '',
    readySig: '',
    correct: {
      label: 'Fixed (9-bit sum) ✓',
      notes: ['T0: a=200, b=100.', 'T1: 9-bit sum = 300 (0x12C) — carry preserved!', 'T2: Overflow flag detects > 255.', 'T3: Downstream saturates cleanly.'],
      signals: [
        { name: 'clk', kind: 'clk', role: 'Clock', color: '#e2e8f0', vals: [0,1,0,1] },
        { name: 'sum', kind: 'bus', role: 'Sum[8:0]', color: '#34d399', vals: ['0x000','0x12C','0x12C','0x0FF'] }
      ]
    },
    incorrect: {
      label: 'Buggy (8-bit wrap) ✗',
      notes: ['T0: a=200, b=100.', 'T1: Truncated to 8 bits → 44 (0x2C)! Silent wrap!', 'T2: Wrong result propagated.', 'T3: Silent arithmetic corruption.'],
      signals: [
        { name: 'clk', kind: 'clk', role: 'Clock', color: '#e2e8f0', vals: [0,1,0,1] },
        { name: 'sum', kind: 'bus', role: 'Truncated [7:0]!', color: '#fb7185', vals: ['0x00','0x2C!','0x2C!','0x2C!'], badIdx: [1,2,3] }
      ]
    }
  };

  const CHALLENGES = [
    // --- Preserved Original 7 IDs ---
    {
      id: 'bh_blocking_seq',
      title: 'Pipeline Shift Register Collapsing in Sim & Synth',
      domain: 'RTL',
      difficulty: 'BEGINNER',
      bugCat: 'Blocking/NBA Race',
      cats: ['Blocking/NBA Race', 'Unintended Latch', 'CDC Violation', 'AXI Rule'],
      intention: 'Build a 2-stage flip-flop pipeline that delays d_in by exactly 2 rising clock edges (q1 = 1 cyc, q2 = 2 cyc).',
      hint: 'Look at the assignment operator inside the posedge clk block.',
      code: [
        'always_ff @(posedge clk or negedge rst_n) begin',
        "  if (!rst_n) {q2, q1} <= 2'b00;",
        '  else begin',
        '    q1 = d_in;',
        '    q2 <= q1;',
        '  end',
        'end'
      ],
      correctLine: 4,
      fixCode: '    q1 <= d_in;\n    q2 <= q1;',
      fixMust: ['q1 <=', 'q2 <='],
      fixForbid: ['q1 = d_in'],
      explain: 'Mixing blocking (=) on q1 with q2 <= q1 updates q1 immediately in the Active region, so q2 captures the NEW d_in on the same clock edge — collapsing 2 pipeline stages into 1.',
      wave: WF_NBA,
      interview: { q: 'Why use non-blocking (<=) strictly inside always_ff?', a: 'All RHS expressions evaluate using pre-edge register values before any LHS updates, matching physical flip-flop behavior and preventing race conditions across blocks.' }
    },
    {
      id: 'bh_latch_comb',
      title: 'Unexpected Level-Sensitive Latch After Synthesis',
      domain: 'Lint',
      difficulty: 'BEGINNER',
      bugCat: 'Unintended Latch',
      cats: ['Blocking/NBA Race', 'Unintended Latch', 'Width Mismatch', 'Reset Bug'],
      intention: 'Implement a purely combinational 4:1 multiplexer with zero storage elements.',
      hint: 'What value does mux_out get when sel is 2’b11?',
      code: [
        'always_comb begin',
        '  case (sel)',
        "    2'b00: mux_out = a;",
        "    2'b01: mux_out = b;",
        "    2'b10: mux_out = c;",
        '  endcase',
        'end'
      ],
      correctLine: 2,
      fixCode: "always_comb begin\n  mux_out = '0; // Safe default\n  case (sel)\n    2'b00: mux_out = a;\n    2'b01: mux_out = b;\n    2'b10: mux_out = c;\n    default: mux_out = d;\n  endcase\nend",
      fixMust: ['default'],
      fixForbid: [],
      explain: 'Missing the 2’b11 / default branch forces synthesis to retain the previous value of mux_out, inferring an unintended latch. Assign a safe default at the top of always_comb or include default.',
      wave: WF_LATCH,
      interview: { q: 'Why are unintended latches dangerous in synchronous ASIC flows?', a: 'They complicate STA (time borrowing/transparency), hurt DFT scan coverage, and pass glitches whenever the enable condition is active.' }
    },
    {
      id: 'bh_cdc_glitch',
      title: 'Glitch Hazard Entering 2-FF Synchronizer',
      domain: 'CDC',
      difficulty: 'INTERMEDIATE',
      bugCat: 'CDC Violation',
      cats: ['CDC Violation', 'Reset Bug', 'SDC Error', 'Unintended Latch'],
      intention: 'Safely cross a qualified enable flag from clk_a into asynchronous clk_b.',
      hint: 'Never place combinational gates right before sync_ff1.',
      code: [
        'wire launch_sig = en_a_q & valid_a_q;',
        'always_ff @(posedge clk_b or negedge rst_b_n) begin',
        "  if (!rst_b_n) {s2, s1} <= 2'b00;",
        '  else begin',
        '    s1 <= launch_sig;',
        '    s2 <= s1;',
        '  end',
        'end'
      ],
      correctLine: 1,
      fixCode: 'always_ff @(posedge clk_a or negedge rst_a_n)\n  if (!rst_a_n) launch_q <= 1\'b0;\n  else          launch_q <= en_a_q & valid_a_q;\n// Feed launch_q into clk_b 2-FF synchronizer!',
      fixMust: ['always_ff', 'clk_a'],
      fixForbid: [],
      explain: 'Combinational logic (en_a_q & valid_a_q) can glitch due to routing skew, multiplying transition rate into sync FF1 and slashing MTBF. Register launch_q in clk_a first.',
      waveId: 'cdc_2ff',
      interview: { q: 'Why must signals crossing a clock domain be registered in the source domain?', a: 'To eliminate combinational glitches between edges that can falsely trigger sync FF1 or degrade metastability MTBF.' }
    },
    {
      id: 'bh_cdc_ff1_fanout',
      title: 'Metastable Fanout from First Synchronizer Stage',
      domain: 'CDC',
      difficulty: 'ADVANCED',
      bugCat: 'CDC Violation',
      cats: ['CDC Violation', 'Blocking/NBA Race', 'SDC Error', 'AXI Rule'],
      intention: 'Synchronize req_a_q into clk_b before masking it to assert irq_fire.',
      hint: 'Which synchronizer stage is safe for downstream clk_dst logic to tap?',
      code: [
        'always_ff @(posedge clk_b or negedge rst_b_n) begin',
        "  if (!rst_b_n) {s2, s1} <= 2'b00;",
        '  else begin',
        '    s1 <= req_a_q;',
        '    s2 <= s1;',
        '  end',
        'end',
        'assign irq_fire = s1 & irq_mask;'
      ],
      correctLine: 8,
      fixCode: 'assign irq_fire = s2 & irq_mask; // Tap settled FF2 only!',
      fixMust: ['s2'],
      fixForbid: ['s1 & irq_mask'],
      explain: 'Line 8 taps s1 (sync FF1) directly, reducing settling time to near zero and allowing a metastable voltage to fork into conflicting 0/1 logic downstream.',
      waveId: 'cdc_2ff',
      interview: { q: 'What breaks if two destination gates read sync_ff1 directly?', a: 'Metastable intermediate voltage resolves differently across gates due to varying thresholds — one branch sees 0 while another sees 1.' }
    },
    {
      id: 'bh_gray_sdc',
      title: 'Silent FIFO Corruption in Silicon Only (Clean RTL Sim)',
      domain: 'STA',
      difficulty: 'EXPERT',
      bugCat: 'SDC Error',
      cats: ['SDC Error', 'Unintended Latch', 'Width Mismatch', 'Reset Bug'],
      intention: 'Bound Gray-code pointer skew across async wr_clk → rd_clk so multi-bit transit stays within 1 launch period.',
      hint: 'How tightly must Gray-code pointer skew be bounded?',
      code: [
        'create_clock -name clk_wr -period 4.0 [get_ports clk_wr]',
        'create_clock -name clk_rd -period 10.0 [get_ports clk_rd]',
        'set_false_path -from [get_cells wr_gray_q*] -to [get_cells rd_s1_q*]'
      ],
      correctLine: 3,
      fixCode: 'set_max_delay -datapath_only 4.0 -from [get_cells wr_gray_q*] -to [get_cells rd_s1_q*]',
      fixMust: ['set_max_delay', 'datapath_only'],
      fixForbid: ['set_false_path'],
      explain: 'Blind set_false_path removes ALL skew bounds on the Gray pointer bus, letting the router stretch one bit past 1 source period so two increments overlap in flight.',
      waveId: 'async_fifo_cdc',
      interview: { q: 'Why use set_max_delay -datapath_only instead of set_false_path on Gray pointers?', a: 'Because Gray code only guarantees 1-bit transition if every bit arrives within 1 launch clock period (bounded bus skew).' }
    },
    {
      id: 'bh_axi_valid_ready',
      title: 'AXI4 Interconnect Deadlock Under Backpressure',
      domain: 'AXI4',
      difficulty: 'ADVANCED',
      bugCat: 'AXI Rule',
      cats: ['AXI Rule', 'CDC Violation', 'Reset Bug', 'Unintended Latch'],
      intention: 'Drive AXI4 read data valid whenever the response FIFO holds data, independent of downstream backpressure.',
      hint: 'Check the ARM AMBA AXI4 VALID/READY dependency rule.',
      code: [
        '// Subordinate R channel output driver',
        'assign rvalid = r_fifo_not_empty & rready;',
        'assign rdata  = r_fifo_dout;'
      ],
      correctLine: 2,
      fixCode: 'assign rvalid = r_fifo_not_empty; // VALID must NOT wait for READY!',
      fixMust: ['r_fifo_not_empty'],
      fixForbid: ['& rready'],
      explain: 'Driving rvalid from rready creates a combinational dependency loop if the manager waits for rvalid before asserting rready — instant deadlock!',
      waveId: 'axi_read_bp',
      interview: { q: 'Can READY wait for VALID on AXI4?', a: 'Yes, READY may wait for VALID, assert before VALID, or stay HIGH. Only VALID is forbidden from waiting on READY.' }
    },
    {
      id: 'bh_reset_sens',
      title: 'Async Reset Ignored Until Next Clock Edge in Sim',
      domain: 'Reset',
      difficulty: 'INTERMEDIATE',
      bugCat: 'Reset Bug',
      cats: ['Reset Bug', 'Blocking/NBA Race', 'Unintended Latch', 'Width Mismatch'],
      intention: 'Clear done_q immediately when active-low async reset rst_n asserts, even if clk is stopped.',
      hint: 'Compare the sensitivity list against the if (!rst_n) branch.',
      code: [
        'always_ff @(posedge clk) begin',
        "  if (!rst_n) done_q <= 1'b0;",
        '  else        done_q <= start_pulse;',
        'end'
      ],
      correctLine: 1,
      fixCode: 'always_ff @(posedge clk or negedge rst_n) begin',
      fixMust: ['negedge rst_n'],
      fixForbid: [],
      explain: 'If async reset is intended, negedge rst_n must be in the sensitivity list. Leaving it out silently turns rst_n into a synchronous reset (fails when clk is stopped).',
      waveId: 'reset_bridge',
      interview: { q: 'What happens in synthesis if you put async reset logic without negedge rst_n?', a: 'Synthesis builds a synchronous reset using D-input mux logic instead of the flip-flop async clear pin.' }
    },

    // --- New Challenges Covering All Remaining Requested Categories ---
    {
      id: 'bh_comb_prio',
      title: 'Inverted Priority Order in Combinational Arbiter',
      domain: 'RTL',
      difficulty: 'BEGINNER',
      bugCat: 'Combinational Logic',
      cats: ['Combinational Logic', 'Sequential Logic', 'Unintended Latch', 'Width Mismatch'],
      intention: 'Grant request 3 highest priority (MSB wins: req[3] > req[2] > req[1] > req[0]).',
      hint: 'Trace what happens when req = 4’b1001.',
      code: [
        'always_comb begin',
        "  grant = 4'b0000;",
        "  if      (req[0]) grant = 4'b0001;",
        "  else if (req[1]) grant = 4'b0010;",
        "  else if (req[2]) grant = 4'b0100;",
        "  else if (req[3]) grant = 4'b1000;",
        'end'
      ],
      correctLine: 3,
      fixCode: "  if      (req[3]) grant = 4'b1000;\n  else if (req[2]) grant = 4'b0100;\n  else if (req[1]) grant = 4'b0010;\n  else if (req[0]) grant = 4'b0001;",
      fixMust: ['if', 'req[3]'],
      fixForbid: [],
      explain: 'Checking req[0] first gives LSB highest priority. For MSB-priority arbitration, test req[3] first down to req[0].',
      wave: WF_LATCH,
      interview: { q: 'How do you make a priority encoder fair across requesters?', a: 'Rotate the priority pointer each grant cycle (round-robin arbiter) so no requester starves.' }
    },
    {
      id: 'bh_seq_en',
      title: 'Sequential Register Drops Value When Enable Is Low',
      domain: 'RTL',
      difficulty: 'BEGINNER',
      bugCat: 'Sequential Logic',
      cats: ['Sequential Logic', 'Blocking/NBA Race', 'Clock Enable Bug', 'Reset Bug'],
      intention: 'Hold the previous value of cfg_q when wr_en is 0.',
      hint: 'Look at the else branch when wr_en is inactive.',
      code: [
        'always_ff @(posedge clk or negedge rst_n) begin',
        "  if (!rst_n)     cfg_q <= 8'h00;",
        '  else if (wr_en) cfg_q <= wr_data;',
        "  else            cfg_q <= 8'h00;",
        'end'
      ],
      correctLine: 4,
      fixCode: "  else            cfg_q <= cfg_q; // Or omit else to hold value",
      fixMust: ['cfg_q'],
      fixForbid: ["else            cfg_q <= 8'h00"],
      explain: 'The else branch clears cfg_q to 0 every cycle wr_en=0, wiping out the stored configuration register instead of holding it.',
      wave: WF_NBA,
      interview: { q: 'Should you write else q <= q; or omit else in always_ff?', a: 'Both infer a recirculating hold/clock-enable flip-flop; omitting else is idiomatic and maps cleanly to clock gating.' }
    },
    {
      id: 'bh_sens_incomp',
      title: 'Incomplete Sensitivity List Causes Sim/Synth Mismatch',
      domain: 'Verilog',
      difficulty: 'BEGINNER',
      bugCat: 'Sensitivity List',
      cats: ['Sensitivity List', 'Unintended Latch', 'Combinational Logic', 'Race Condition'],
      intention: 'Compute combinational bitwise OR y = a | b in Verilog-2001/SV.',
      hint: 'Which signal change fails to re-trigger the always block in simulation?',
      code: [
        'always @(a) begin',
        '  y = a | b;',
        'end'
      ],
      correctLine: 1,
      fixCode: 'always_comb begin // Or always @(*) in Verilog-2001\n  y = a | b;\nend',
      fixMust: ['always_comb|always @(*)'],
      fixForbid: ['always @(a)'],
      explain: 'Missing b in @(a) means changes to b do not update y in RTL simulation, yet synthesis builds a plain OR gate — classic sim/synth mismatch.',
      wave: WF_LATCH,
      interview: { q: 'Why prefer always_comb over always @(*)?', a: 'always_comb executes once at time 0, forbids multiple drivers, checks sensitivity inside called functions, and alerts lint tools to latches.' }
    },
    {
      id: 'bh_multi_drv',
      title: 'Multiple Drivers Fighting on Same Net',
      domain: 'RTL',
      difficulty: 'INTERMEDIATE',
      bugCat: 'Multiple Drivers',
      cats: ['Multiple Drivers', 'Combinational Logic', 'Blocking/NBA Race', 'Reset Bug'],
      intention: 'Drive status_led cleanly from a single procedural owner.',
      hint: 'Count how many blocks assign to status_led.',
      code: [
        'always_ff @(posedge clk) begin',
        '  if (err_flag) status_led <= 1\'b1;',
        'end',
        'assign status_led = init_done;'
      ],
      correctLine: 4,
      fixCode: '// Single owner inside always_ff:\nalways_ff @(posedge clk or negedge rst_n) begin\n  if (!rst_n) status_led <= 1\'b0;\n  else        status_led <= err_flag | init_done;\nend',
      fixMust: ['always_ff'],
      fixForbid: ['assign status_led'],
      explain: 'Driving status_led from both always_ff and continuous assign creates multi-driven contention (X in simulation, illegal/shorted net in synthesis).',
      wave: WF_LATCH,
      interview: { q: 'Why does SystemVerilog logic catch multiple drivers earlier than wire?', a: 'logic is a single-driver variable; compilers flag an error if two procedural blocks or assigns drive it simultaneously.' }
    },
    {
      id: 'bh_width_trunc',
      title: 'Silent MSB Truncation on 8-Bit Addition',
      domain: 'Lint',
      difficulty: 'INTERMEDIATE',
      bugCat: 'Width Mismatch',
      cats: ['Width Mismatch', 'Signedness Mismatch', 'Counter Overflow', 'Parameterization Bug'],
      intention: 'Capture the full 9-bit sum of two 8-bit unsigned operands without dropping the carry bit.',
      hint: 'Check the LHS width and expression context width of a + b.',
      code: [
        'logic [7:0] a, b;',
        'logic [7:0] full_sum;',
        'always_comb begin',
        '  full_sum = a + b;',
        'end'
      ],
      correctLine: 2,
      fixCode: 'logic [8:0] full_sum;\nassign full_sum = {1\'b0, a} + {1\'b0, b};',
      fixMust: ['[8:0]'],
      fixForbid: [],
      explain: 'Assigning an 8-bit + 8-bit result into an 8-bit target silently drops bit [8] (carry). Widen full_sum to [8:0] and zero-extend operands.',
      wave: WF_WIDTH,
      interview: { q: 'How does Verilog determine expression bit width?', a: 'Self-determined operands use their own widths, while context-determined arithmetic widens to max(LHS, RHS operands).' }
    },
    {
      id: 'bh_signed_mix',
      title: 'Signed/Unsigned Mixing Breaks Negative Comparison',
      domain: 'SV',
      difficulty: 'ADVANCED',
      bugCat: 'Signedness Mismatch',
      cats: ['Signedness Mismatch', 'Width Mismatch', 'Combinational Logic', 'Parameterization Bug'],
      intention: 'Check whether signed delta (-5) is less than unsigned threshold (10).',
      hint: 'What happens in SystemVerilog when ONE operand in a comparison is unsigned?',
      code: [
        'logic signed [7:0] delta; // = -5',
        'logic        [7:0] thresh; // = 10',
        'assign below_th = (delta < thresh);'
      ],
      correctLine: 3,
      fixCode: "assign below_th = (delta < $signed({1'b0, thresh}));",
      fixMust: ['$signed'],
      fixForbid: [],
      explain: 'If ANY operand in a Verilog comparison is unsigned, the ENTIRE expression becomes unsigned! So -5 (8’hFB = 251) evaluates as GREATER than 10.',
      wave: WF_WIDTH,
      interview: { q: 'How do you safely compare an 8-bit signed value against an 8-bit unsigned value?', a: 'Zero-extend the unsigned value to 9 bits and cast with $signed({1’b0, u_val}) so both operands are explicitly signed with full range.' }
    },
    {
      id: 'bh_param_width',
      title: 'Hardcoded Bit Width Ignores Module Parameter',
      domain: 'RTL',
      difficulty: 'INTERMEDIATE',
      bugCat: 'Parameterization Bug',
      cats: ['Parameterization Bug', 'Width Mismatch', 'Counter Overflow', 'Reset Bug'],
      intention: 'Build a reusable parameterizable counter that resets to 0 for any WIDTH.',
      hint: 'Look at the width literal in the reset branch.',
      code: [
        'module cnt #(parameter int WIDTH = 16) (',
        '  input logic clk, rst_n, output logic [WIDTH-1:0] q',
        ');',
        '  always_ff @(posedge clk or negedge rst_n)',
        "    if (!rst_n) q <= 8'd0;",
        "    else        q <= q + 1'b1;",
        'endmodule'
      ],
      correctLine: 5,
      fixCode: "    if (!rst_n) q <= '0; // Scales automatically to WIDTH!",
      fixMust: ["'0"],
      fixForbid: ["8'd0"],
      explain: 'Hardcoding 8’d0 breaks when WIDTH differs (width-mismatch warnings or truncation bugs). Use SystemVerilog fill literal ’0 or {{WIDTH}{1’b0}}.',
      wave: WF_WIDTH,
      interview: { q: 'Why prefer ’0 and ’1 over integer literals in parameterized RTL?', a: 'Unsized fill literals automatically match the exact target width regardless of parameter overrides.' }
    },
    {
      id: 'bh_fifo_cnt',
      title: 'FIFO Count Drifts on Simultaneous Push and Pop',
      domain: 'FIFO',
      difficulty: 'INTERMEDIATE',
      bugCat: 'FIFO Full/Empty',
      cats: ['FIFO Full/Empty', 'Pointer Wraparound', 'Sequential Logic', 'Clock Enable Bug'],
      intention: 'Maintain exact FIFO occupancy even when wr_en and rd_en are asserted on the exact same cycle.',
      hint: 'Trace cnt when wr_en=1, !full=1, rd_en=1, !empty=1 simultaneously.',
      code: [
        'always_ff @(posedge clk or negedge rst_n) begin',
        "  if (!rst_n)               cnt <= '0;",
        '  else if (wr_en && !full)  cnt <= cnt + 1;',
        '  else if (rd_en && !empty) cnt <= cnt - 1;',
        'end'
      ],
      correctLine: 3,
      fixCode: "  case ({wr_en && !full, rd_en && !empty})\n    2'b10:   cnt <= cnt + 1'b1;\n    2'b01:   cnt <= cnt - 1'b1;\n    default: cnt <= cnt;\n  endcase",
      fixMust: ['case'],
      fixForbid: [],
      explain: 'Using else-if ignores rd_en whenever wr_en is also HIGH, falsely incrementing cnt by +1 on every simultaneous push+pop cycle.',
      waveId: 'fifo_push_pop',
      interview: { q: 'How do you handle occupancy when push and pop happen on the same cycle?', a: 'Keep count unchanged (do not prioritize write over read), while advancing both wr_ptr and rd_ptr.' }
    },
    {
      id: 'bh_ptr_wrap',
      title: 'FIFO Full Flag Never Asserts (Missing Extra Pointer MSB)',
      domain: 'FIFO',
      difficulty: 'ADVANCED',
      bugCat: 'Pointer Wraparound',
      cats: ['Pointer Wraparound', 'FIFO Full/Empty', 'Width Mismatch', 'Counter Overflow'],
      intention: 'Distinguish FULL from EMPTY inside an 8-entry power-of-2 FIFO using wr_ptr and rd_ptr.',
      hint: 'Compare the pointer bit width against the FIFO depth (8).',
      code: [
        'logic [2:0] wr_ptr, rd_ptr; // Depth = 8',
        'assign empty = (wr_ptr == rd_ptr);',
        'assign full  = (wr_ptr == rd_ptr);'
      ],
      correctLine: 1,
      fixCode: 'logic [3:0] wr_ptr, rd_ptr; // Extra MSB [3]!\nassign empty = (wr_ptr == rd_ptr);\nassign full  = (wr_ptr[3] != rd_ptr[3]) && (wr_ptr[2:0] == rd_ptr[2:0]);',
      fixMust: ['[3:0]'],
      fixForbid: ['full  = (wr_ptr == rd_ptr)'],
      explain: 'With only 3-bit pointers for depth 8, FULL and EMPTY wrap to the exact same value (wr_ptr == rd_ptr). Add 1 extra MSB bit to disambiguate.',
      waveId: 'fifo_ovf_unf',
      interview: { q: 'How do Gray-code pointers detect FULL in an async FIFO?', a: 'The top TWO MSBs are inverted while the remaining lower bits match: wr_gray == {~rd_gray_sync[N:N-1], rd_gray_sync[N-2:0]}.' }
    },
    {
      id: 'bh_apb_wait',
      title: 'APB4 Subordinate Drops Write Data During Wait State',
      domain: 'APB4',
      difficulty: 'INTERMEDIATE',
      bugCat: 'APB Rule',
      cats: ['APB Rule', 'AXI Rule', 'Sequential Logic', 'Clock Enable Bug'],
      intention: 'Latch PWDATA into reg0 strictly on the completing cycle of an APB4 ACCESS phase.',
      hint: 'Is PSEL && PENABLE alone enough to complete an APB4 transfer?',
      code: [
        'always_ff @(posedge PCLK or negedge PRESETn) begin',
        "  if (!PRESETn) reg0 <= '0;",
        '  else if (PSEL && PENABLE && PWRITE)',
        '    reg0 <= PWDATA;',
        'end'
      ],
      correctLine: 3,
      fixCode: '  else if (PSEL && PENABLE && PWRITE && PREADY)',
      fixMust: ['PREADY'],
      fixForbid: [],
      explain: 'Without checking PREADY, the register latches data on every wait cycle (or before peripheral data is valid). APB4 completes only when PSEL && PENABLE && PREADY.',
      waveId: 'apb_wait_err',
      interview: { q: 'Which signals must stay constant while PREADY=0 in APB4 ACCESS phase?', a: 'PSEL, PENABLE, PADDR, PWRITE, PWDATA, PSTRB, and PPROT must all remain strictly unchanged until PREADY samples HIGH.' }
    },
    {
      id: 'bh_fsm_deadlock',
      title: 'FSM Permanently Deadlocks on Illegal State Glitch',
      domain: 'FSM',
      difficulty: 'ADVANCED',
      bugCat: 'FSM Deadlock',
      cats: ['FSM Deadlock', 'State Transition Bug', 'Unintended Latch', 'Reset Bug'],
      intention: 'Recover cleanly to IDLE if an SEU or glitch forces state_q into unused encoding 2’b11.',
      hint: 'Check what next_state becomes when state_q = 2’b11.',
      code: [
        'always_comb begin',
        '  case (state_q)',
        '    IDLE: next_state = go ? RUN : IDLE;',
        '    RUN:  next_state = done ? FIN : RUN;',
        '    FIN:  next_state = IDLE;',
        '  endcase',
        'end'
      ],
      correctLine: 2,
      fixCode: '    default: next_state = IDLE; // Safe illegal-state recovery',
      fixMust: ['default', 'IDLE'],
      fixForbid: [],
      explain: 'Without a default branch, an unused encoding (2’b11) traps the FSM indefinitely (and infers a latch on next_state). Add default: next_state = IDLE.',
      waveId: 'fsm_transitions',
      interview: { q: 'How do high-reliability designs ensure unused FSM states recover?', a: 'Include explicit default recovery to reset state, enable synthesis safe-FSM pragmas/attributes where needed, and verify unreachable states formally.' }
    },
    {
      id: 'bh_cnt_ovf',
      title: 'Modulo-10 Counter Never Wraps (Counts Past 9 to 15)',
      domain: 'RTL',
      difficulty: 'BEGINNER',
      bugCat: 'Counter Overflow',
      cats: ['Counter Overflow', 'Width Mismatch', 'Sequential Logic', 'Clock Enable Bug'],
      intention: 'Count cleanly 0 → 1 → … → 9 → 0 repeatedly.',
      hint: 'What value does cnt reach when checking == 4’d10?',
      code: [
        'always_ff @(posedge clk or negedge rst_n) begin',
        "  if (!rst_n)          cnt <= 4'd0;",
        "  else if (cnt == 4'd10) cnt <= 4'd0;",
        "  else                 cnt <= cnt + 4'd1;",
        'end'
      ],
      correctLine: 3,
      fixCode: "  else if (cnt == 4'd9) cnt <= 4'd0; // Wrap at N-1!",
      fixMust: ["4'd9"],
      fixForbid: ["4'd10"],
      explain: 'Testing cnt == 10 allows cnt to display 10 for a full cycle (11 total states: 0..10). A mod-10 counter must wrap at N - 1 = 9.',
      wave: WF_WIDTH,
      interview: { q: 'Why is >= (N-1) often safer than == (N-1) for terminal-count wraps?', a: 'If a glitch or bad load places cnt above N-1, >= catches and recovers it on the next cycle instead of running to full binary rollover.' }
    },
    {
      id: 'bh_clk_en_bug',
      title: 'Glitchy Gated Clock Instead of Clean Clock Enable',
      domain: 'Clocking',
      difficulty: 'INTERMEDIATE',
      bugCat: 'Clock Enable Bug',
      cats: ['Clock Enable Bug', 'CDC Violation', 'Sequential Logic', 'Reset Bug'],
      intention: 'Gate updates to data_q when en=1 without creating a glitchy ripple/AND clock.',
      hint: 'Look at the always_ff clock edge expression.',
      code: [
        'wire gclk = clk & en;',
        'always_ff @(posedge gclk or negedge rst_n) begin',
        "  if (!rst_n) data_q <= '0;",
        '  else        data_q <= d_in;',
        'end'
      ],
      correctLine: 1,
      fixCode: "always_ff @(posedge clk or negedge rst_n) begin\n  if (!rst_n)  data_q <= '0;\n  else if (en) data_q <= d_in;\nend",
      fixMust: ['posedge clk', 'if (en)'],
      fixForbid: ['clk & en'],
      explain: 'ANDing clk directly with combinational en produces narrow clock glitches and skew that break STA/hold closure. Use a synchronous clock-enable (or an ICG cell).',
      waveId: 'reset_bridge',
      interview: { q: 'How do ASICs save dynamic clock power safely without raw AND gates?', a: 'By inserting foundry-verified Integrated Clock Gating (ICG) cells with a negative-edge latch inside the clock tree.' }
    },
    {
      id: 'bh_race_tb',
      title: 'Simulation Race Between Two Blocks on Same Clock Edge',
      domain: 'SV Sim',
      difficulty: 'EXPERT',
      bugCat: 'Race Condition',
      cats: ['Race Condition', 'Blocking/NBA Race', 'Sequential Logic', 'Sensitivity List'],
      intention: 'Sample the pre-edge value of a deterministically across simulators.',
      hint: 'Check what operator writes a in the first posedge block.',
      code: [
        'always @(posedge clk) a = d_in; // Block 1',
        'always @(posedge clk) b = a;    // Block 2 (RACE!)'
      ],
      correctLine: 1,
      fixCode: 'always_ff @(posedge clk) a <= d_in;\nalways_ff @(posedge clk) b <= a;',
      fixMust: ['<= d_in', '<= a'],
      fixForbid: [],
      explain: 'IEEE 1800 allows simulators to run Block 1 and Block 2 in ANY order at posedge clk. Blocking (=) causes simulator-dependent results (b gets old a or new d_in).',
      wave: WF_NBA,
      interview: { q: 'Which IEEE 1800 event region prevents posedge inter-block races?', a: 'The Non-Blocking Assignment (NBA) update region evaluates all RHS in Active first, then commits all LHS updates together.' }
    },
    {
      id: 'bh_fsm_trans',
      title: 'FSM Skips Handshake Wait and Jumps Straight to DONE',
      domain: 'FSM',
      difficulty: 'INTERMEDIATE',
      bugCat: 'State Transition Bug',
      cats: ['State Transition Bug', 'FSM Deadlock', 'AXI Rule', 'APB Rule'],
      intention: 'Remain in REQ until ready=1, then advance to BUSY before completing at DONE.',
      hint: 'Check the transition condition inside the REQ state.',
      code: [
        'always_comb begin',
        '  next_state = state_q;',
        '  case (state_q)',
        '    IDLE: if (start) next_state = REQ;',
        '    REQ:  if (ready || start) next_state = BUSY;',
        '    BUSY: if (last)  next_state = DONE;',
        '    DONE: next_state = IDLE;',
        '  endcase',
        'end'
      ],
      correctLine: 5,
      fixCode: '    REQ:  if (ready) next_state = BUSY;',
      fixMust: ['if (ready)'],
      fixForbid: ['ready || start'],
      explain: 'Testing (ready || start) bypasses the target ready handshake while start is still asserted, advancing prematurely and dropping the request!',
      waveId: 'fsm_transitions',
      interview: { q: 'Why separate next-state logic from registered state update in a 2-process FSM?', a: 'It cleanly isolates combinational transition checks (easy latch/default review) from flip-flop reset behavior.' }
    }
  ];

  // CDC Triage Exercises (Real Bug vs Setup False Positive vs Justifiable Narrow Waiver)
  const TRIAGE = [
    {
      id: 'tr_1',
      title: 'Scan-Mode Clock Mux Crossing Reported During Functional Run',
      detail: 'Static CDC flags test_clk crossing into functional clk_core through a DFT mux, even though scan_mode=0 disables test_clk in mission mode.',
      answer: 'SETUP_FP',
      explain: 'Missing mode constraint! Set scan_mode=0 for functional CDC analysis and run a separate scan-mode CDC check — do NOT silently waive.'
    },
    {
      id: 'tr_2',
      title: 'Two Separate 2-FF Syncs Recombine in Destination AND Gate',
      detail: 'enable_a_q and mode_a_q launch on clk_a, each passes through its own 2-FF sync in clk_b, then combine in (en_s2 & mode_s2).',
      answer: 'REAL_BUG',
      explain: 'Real RTL coherency bug (reconvergence). Independent metastability resolution creates ±1 cycle skew. Fix using DMUX, MCP req/ack, or Async FIFO.'
    },
    {
      id: 'tr_3',
      title: 'Boot-Time Static CSR Version Register Read by clk_dma',
      detail: 'csr_cfg_reg is programmed strictly once during boot while DMA is held in reset and guaranteed constant during active traffic (formally reviewed).',
      answer: 'WAIVER',
      explain: 'Acceptable narrow, peer-reviewed quasi-static exception/waiver documenting exact signal, boot-only invariant, owner, and review date.'
    }
  ];

  let mtbf = { fClkMHz: 250, fDataMHz: 20, trPs: 400, tauPs: 25, t0Ps: 50 };

  function getFiltered() {
    if (diffFilter === 'ALL') return CHALLENGES;
    const f = CHALLENGES.filter((c) => c.difficulty === diffFilter);
    return f.length ? f : CHALLENGES;
  }

  function checkDraft(ch, userText) {
    const clean = S.safeStr(userText, 4000, '').replace(/\/\/.*$/gm, '');
    if (!clean.trim()) return { ok: false, msg: 'Enter a fix in the editor first.' };
    const norm = clean.replace(/\s+/g, ' ');
    const forbidHit = (ch.fixForbid || []).find((pat) => norm.includes(pat));
    if (forbidHit) {
      return { ok: false, msg: `Buggy pattern still detected ("${forbidHit}"). Try removing or replacing it.` };
    }
    const mustList = ch.fixMust || [];
    const matched = mustList.filter((tok) => tok.split('|').some((alt) => norm.includes(alt)));
    if (mustList.length && matched.length === 0) {
      return { ok: false, msg: `Draft does not yet include the expected fix structure (hint: ${ch.hint}).` };
    }
    if (matched.length < mustList.length) {
      return { ok: false, msg: `Partial match (${matched.length}/${mustList.length} key patterns). Compare against the corrected RTL after checking.` };
    }
    return { ok: true, msg: 'Draft matches all key fix patterns! (Heuristic check only — verify in a real simulator/linter.)' };
  }

  function renderHunt(mount, labState) {
    const list = getFiltered();
    if (curIdx >= list.length) curIdx = 0;
    const ch = list[curIdx];
    if (loadedId !== ch.id) {
      draftCode = ch.code.join('\n');
      draftResult = null;
      loadedId = ch.id;
    }

    const solved = new Set((labState && labState.bugHuntSolved) || []);
    const isSolved = solved.has(ch.id);
    const showAns = Boolean(feedback || revealed);

    const codeLines = ch.code.map((ln, i) => {
      const lnum = i + 1;
      const sel = selectedLine === lnum;
      const cls = showAns && lnum === ch.correctLine ? 'correct' : (sel ? 'selected' : '');
      return `<button type="button" class="bh-line ${cls}" data-bh-line="${lnum}"><span class="bh-ln">${lnum}</span><span class="bh-txt">${S.esc(ln)}</span></button>`;
    }).join('');

    return `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-rose">Bug Hunter (${CHALLENGES.length})</span>
              <span class="badge badge-diff-${S.safeDifficulty(ch.difficulty)}">${S.esc(ch.difficulty)}</span>
              <span class="badge badge-neutral">${S.esc(ch.domain)}</span>
              <span class="badge badge-primary">${S.esc(ch.bugCat)}</span>
              ${isSolved ? '<span class="badge badge-emerald">✓ Solved</span>' : ''}
            </div>
            <h2 style="margin:0 0 4px;font-size:1.1rem">${curIdx + 1}/${list.length}: ${S.esc(ch.title)}</h2>
            <p style="margin:0;font-size:0.84rem;color:var(--text-2)"><strong>Design Intention:</strong> ${S.esc(ch.intention)}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <select class="select" id="bhDiffSel" style="width:auto;padding:5px 8px;font-size:0.78rem" aria-label="Filter difficulty">
              ${['ALL', 'BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'].map((d) => `<option value="${d}" ${diffFilter === d ? 'selected' : ''}>${d === 'ALL' ? 'All Levels' : d}</option>`).join('')}
            </select>
            <div class="mono" style="font-size:0.8rem;color:var(--emerald)">Solved: ${solved.size}/${CHALLENGES.length}</div>
          </div>
        </div>

        <div class="bh-code-box">${codeLines}</div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <select class="select" id="bhCatSel" style="width:auto;min-width:190px" aria-label="Root cause category">
            <option value="">Select root cause…</option>
            ${ch.cats.map((c) => `<option value="${S.esc(c)}" ${selectedCat === c ? 'selected' : ''}>${S.esc(c)}</option>`).join('')}
          </select>
          <button class="btn btn-primary btn-sm" id="bhCheckBtn" type="button">Check Line &amp; Cause</button>
          <button class="btn btn-sm" id="bhHintBtn" type="button">${hintOpen ? 'Hide Hint' : 'Hint'}</button>
          <button class="btn btn-sm" id="bhRevealBtn" type="button">${revealed ? 'Hide Solution' : 'Reveal Fix'}</button>
          <button class="btn btn-ghost btn-sm" id="bhPrevBtn" type="button">← Prev</button>
          <button class="btn btn-ghost btn-sm" id="bhNextBtn" type="button">Next →</button>
        </div>

        ${hintOpen ? `<div class="cdclab-tip" style="margin:0"><strong>Hint:</strong> ${S.esc(ch.hint)}</div>` : ''}

        <div class="panel" style="padding:12px;background:var(--surface-2);display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <strong style="font-size:0.85rem">Interactive Fix Editor <span class="badge badge-amber" style="margin-left:4px">Heuristic Check</span></strong>
            <div style="display:flex;gap:6px">
              <button class="btn btn-sm btn-emerald" id="bhCheckDraftBtn" type="button">Check My Fix</button>
              <button class="btn btn-sm btn-ghost" id="bhResetDraftBtn" type="button">Reset Draft</button>
            </div>
          </div>
          <textarea class="textarea mono" id="bhDraftIn" maxlength="4000" style="min-height:110px;background:var(--code-bg);color:var(--code-text)">${S.esc(draftCode)}</textarea>
          ${draftResult ? `<div class="${draftResult.ok ? 'rtl-fix-card' : 'rtl-bug-card'}" style="margin:0;font-size:0.82rem">${S.esc(draftResult.msg)}</div>` : ''}
        </div>

        ${showAns ? `
          <div class="${feedback && feedback.ok ? 'rtl-fix-card' : 'rtl-bug-card'}" style="margin:0">
            <strong>${feedback ? (feedback.ok ? '✓ Spot On!' : '✗ Not quite — review below:') : 'Solution & Explanation:'}</strong>
            <div style="margin-top:4px;font-size:0.85rem">Buggy line: <strong>Line ${ch.correctLine}</strong> · Root cause: <strong>${S.esc(ch.bugCat)}</strong></div>
            <p style="margin:6px 0 8px;font-size:0.85rem">${S.esc(ch.explain)}</p>
            <div class="iv-filter-group-lbl" style="margin-bottom:4px">Corrected Synthesizable RTL / Constraint</div>
            <pre class="code-block" style="margin:0">${S.esc(ch.fixCode)}</pre>
          </div>
        ` : ''}

        <div>
          <div class="iv-filter-group-lbl" style="margin-bottom:6px">Expected Waveform — Before vs After Correction</div>
          <div id="bhWaveMount"></div>
        </div>

        ${ch.interview ? `
          <details class="eng-faq-item">
            <summary>Related Interview Question: ${S.esc(ch.interview.q)}</summary>
            <p>${S.esc(ch.interview.a)}</p>
          </details>
        ` : ''}
      </div>
    `;
  }

  function renderTriage(labState) {
    const solved = new Set((labState && labState.cdcTriageSolved) || []);
    return `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <span class="badge badge-primary">CDC Verification Sign-Off Triage</span>
            <h2 style="margin:6px 0 4px;font-size:1.1rem">Real Bug vs. Setup False Positive vs. Narrow Waiver</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Practice real ASIC/FPGA sign-off triage decisions. <em>(Tool-neutral methodology — not live commercial tool output.)</em></p>
          </div>
          <span class="mono" style="font-size:0.8rem;color:var(--emerald)">Triage: ${solved.size}/${TRIAGE.length}</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px">
          ${TRIAGE.map((t) => `
            <div class="panel" style="background:var(--surface-2);padding:14px">
              <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px">
                <strong>${S.esc(t.title)}</strong>
                ${solved.has(t.id) ? '<span class="badge badge-emerald">✓ Verified</span>' : ''}
              </div>
              <p style="margin:0 0 10px;font-size:0.85rem;color:var(--text-2)">${S.esc(t.detail)}</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-sm" data-tr-id="${S.esc(t.id)}" data-tr-pick="REAL_BUG">Real RTL Bug</button>
                <button type="button" class="btn btn-sm" data-tr-id="${S.esc(t.id)}" data-tr-pick="SETUP_FP">Setup / Mode False Positive</button>
                <button type="button" class="btn btn-sm" data-tr-id="${S.esc(t.id)}" data-tr-pick="WAIVER">Narrow Reviewed Waiver</button>
              </div>
              <div id="tr-fb-${S.esc(t.id)}" style="margin-top:8px;font-size:0.82rem;color:var(--text-2)">${solved.has(t.id) ? S.esc(t.explain) : ''}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderMtbf() {
    const fClk = S.clampNum(mtbf.fClkMHz, 1, 10000, 250) * 1e6;
    const fData = S.clampNum(mtbf.fDataMHz, 0.001, 10000, 20) * 1e6;
    const tr = S.clampNum(mtbf.trPs, 10, 50000, 400);
    const tau = S.clampNum(mtbf.tauPs, 1, 500, 25);
    const t0 = S.clampNum(mtbf.t0Ps, 1, 1000, 50) * 1e-12;
    const calcYears = (effTr) => {
      const expo = effTr / tau;
      if (expo > 100) return '> 10²⁰ years (astronomically safe)';
      const sec = Math.exp(expo) / (t0 * fClk * fData);
      const yrs = sec / (365.25 * 86400);
      if (!Number.isFinite(yrs) || yrs > 1e15) return '> 10¹⁵ years';
      if (yrs >= 1) return `${yrs.toExponential(2)} years`;
      return `${(sec / 86400).toExponential(2)} days`;
    };
    const res2 = calcYears(tr);
    const res3 = calcYears(tr + (1e6 / mtbf.fClkMHz));

    return `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <span class="badge badge-violet">MTBF Sensitivity Estimator</span>
            <h2 style="margin:6px 0 4px;font-size:1.1rem">Metastability Mean Time Between Failures</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem"><code>MTBF = exp(t_r / tau) / (T_0 × f_clk × f_data)</code> — educational model using illustrative silicon parameters.</p>
          </div>
        </div>
        <div class="lab-controls-grid">
          <div class="field"><label for="mFclk">f_clk (MHz)</label><input class="input mono" id="mFclk" type="number" min="1" max="10000" value="${mtbf.fClkMHz}" /></div>
          <div class="field"><label for="mFdata">f_data (MHz)</label><input class="input mono" id="mFdata" type="number" min="0.01" max="10000" value="${mtbf.fDataMHz}" /></div>
          <div class="field"><label for="mTr">Resolution t_r (ps)</label><input class="input mono" id="mTr" type="number" min="10" max="50000" value="${mtbf.trPs}" /></div>
          <div class="field"><label for="mTau">tau (ps)</label><input class="input mono" id="mTau" type="number" min="1" max="500" value="${mtbf.tauPs}" /></div>
          <div class="field"><label for="mT0">T_0 (ps)</label><input class="input mono" id="mT0" type="number" min="1" max="1000" value="${mtbf.t0Ps}" /></div>
        </div>
        <div class="wavesim-strip">
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">2-FF MTBF Estimate</div><div class="wavesim-stat-val" style="color:var(--primary)">${S.esc(res2)}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">3-FF MTBF (+1 T_clk)</div><div class="wavesim-stat-val" style="color:var(--emerald)">${S.esc(res3)}</div></div>
        </div>
      </div>
    `;
  }

  function resetNavState() {
    selectedLine = -1;
    selectedCat = '';
    hintOpen = false;
    revealed = false;
    feedback = null;
    draftResult = null;
    loadedId = '';
  }

  function render(mount, opts) {
    if (!mount) return;
    stop();
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};

    mount.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px">
        <div class="cdclab-tabs">
          <button type="button" class="cdclab-tab ${tab === 'hunt' ? 'active' : ''}" data-bh-tab="hunt">Bug Hunter (${CHALLENGES.length})</button>
          <button type="button" class="cdclab-tab ${tab === 'triage' ? 'active' : ''}" data-bh-tab="triage">CDC Sign-Off Triage (${TRIAGE.length})</button>
          <button type="button" class="cdclab-tab ${tab === 'mtbf' ? 'active' : ''}" data-bh-tab="mtbf">MTBF Calculator</button>
        </div>
        ${tab === 'hunt' ? renderHunt(mount, labState) : tab === 'triage' ? renderTriage(labState) : renderMtbf()}
      </div>
    `;

    // Mount reusable before/after waveform player inside Bug Hunter
    if (tab === 'hunt' && PM.WaveformEngine && PM.WaveformEngine.mountMiniPlayer) {
      const list = getFiltered();
      const ch = list[curIdx] || list[0];
      const wm = mount.querySelector('#bhWaveMount');
      if (wm && ch) {
        miniPlayer = PM.WaveformEngine.mountMiniPlayer(wm, ch.wave || ch.waveId || 'axi_write_bp', {
          initialVariant: (feedback && feedback.ok) || revealed ? 'correct' : 'incorrect',
          zoom: 0.85
        });
      }
    }

    mount.querySelectorAll('[data-bh-tab]').forEach((b) => {
      b.addEventListener('click', () => { tab = b.dataset.bhTab; render(mount, opts); });
    });
    const diffSel = mount.querySelector('#bhDiffSel');
    if (diffSel) diffSel.addEventListener('change', (e) => { diffFilter = e.target.value; curIdx = 0; resetNavState(); render(mount, opts); });

    mount.querySelectorAll('[data-bh-line]').forEach((b) => {
      b.addEventListener('click', () => { selectedLine = Number(b.dataset.bhLine); render(mount, opts); });
    });
    const catSel = mount.querySelector('#bhCatSel');
    if (catSel) catSel.addEventListener('change', (e) => { selectedCat = e.target.value; });
    const draftTa = mount.querySelector('#bhDraftIn');
    if (draftTa) draftTa.addEventListener('input', (e) => { draftCode = e.target.value; });
    const chkDraftBtn = mount.querySelector('#bhCheckDraftBtn');
    if (chkDraftBtn) chkDraftBtn.addEventListener('click', () => {
      const ch = getFiltered()[curIdx];
      draftResult = checkDraft(ch, draftTa ? draftTa.value : draftCode);
      render(mount, opts);
    });
    const rstDraftBtn = mount.querySelector('#bhResetDraftBtn');
    if (rstDraftBtn) rstDraftBtn.addEventListener('click', () => {
      const ch = getFiltered()[curIdx];
      draftCode = ch.code.join('\n');
      draftResult = null;
      render(mount, opts);
    });
    const hintBtn = mount.querySelector('#bhHintBtn');
    if (hintBtn) hintBtn.addEventListener('click', () => { hintOpen = !hintOpen; render(mount, opts); });
    const revBtn = mount.querySelector('#bhRevealBtn');
    if (revBtn) revBtn.addEventListener('click', () => { revealed = !revealed; render(mount, opts); });
    const prevBtn = mount.querySelector('#bhPrevBtn');
    if (prevBtn) prevBtn.addEventListener('click', () => {
      const len = getFiltered().length;
      curIdx = (curIdx - 1 + len) % len;
      resetNavState();
      render(mount, opts);
    });
    const nextBtn = mount.querySelector('#bhNextBtn');
    if (nextBtn) nextBtn.addEventListener('click', () => {
      const len = getFiltered().length;
      curIdx = (curIdx + 1) % len;
      resetNavState();
      render(mount, opts);
    });
    const checkBtn = mount.querySelector('#bhCheckBtn');
    if (checkBtn) {
      checkBtn.addEventListener('click', () => {
        const ch = getFiltered()[curIdx];
        const ok = selectedLine === ch.correctLine && selectedCat === ch.bugCat;
        feedback = { ok };
        if (labState) {
          labState.bugHuntAttempts = (labState.bugHuntAttempts || 0) + 1;
          if (ok) {
            labState.bugHuntCorrect = (labState.bugHuntCorrect || 0) + 1;
            if (!Array.isArray(labState.bugHuntSolved)) labState.bugHuntSolved = [];
            if (!labState.bugHuntSolved.includes(ch.id)) labState.bugHuntSolved.push(ch.id);
          }
          onSave();
        }
        render(mount, opts);
      });
    }

    mount.querySelectorAll('[data-tr-id]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = TRIAGE.find((x) => x.id === b.dataset.trId);
        if (!item) return;
        const ok = b.dataset.trPick === item.answer;
        const fb = mount.querySelector('#tr-fb-' + S.cssEsc(item.id));
        if (fb) {
          fb.textContent = (ok ? '✓ Correct! ' : '✗ Incorrect. ') + item.explain;
          fb.style.color = ok ? 'var(--emerald)' : 'var(--rose)';
        }
        if (ok && labState) {
          if (!Array.isArray(labState.cdcTriageSolved)) labState.cdcTriageSolved = [];
          if (!labState.cdcTriageSolved.includes(item.id)) labState.cdcTriageSolved.push(item.id);
          onSave();
        }
      });
    });

    ['mFclk', 'mFdata', 'mTr', 'mTau', 'mT0'].forEach((id) => {
      const el = mount.querySelector('#' + id);
      if (!el) return;
      el.addEventListener('change', () => {
        mtbf.fClkMHz = S.clampNum(mount.querySelector('#mFclk').value, 1, 10000, 250);
        mtbf.fDataMHz = S.clampNum(mount.querySelector('#mFdata').value, 0.01, 10000, 20);
        mtbf.trPs = S.clampNum(mount.querySelector('#mTr').value, 10, 50000, 400);
        mtbf.tauPs = S.clampNum(mount.querySelector('#mTau').value, 1, 500, 25);
        mtbf.t0Ps = S.clampNum(mount.querySelector('#mT0').value, 1, 1000, 50);
        render(mount, opts);
      });
    });
  }

  return { CHALLENGES, TRIAGE, CATEGORIES, checkDraft, stop, render };
})();
