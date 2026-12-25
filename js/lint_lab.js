'use strict';
/**
 * PM.LintLab — Expanded RTL Lint Academy (18 Rules) & Heuristic Inspector (Module 4)
 *
 * Uses strictly TOOL-NEUTRAL educational rule IDs (e.g., RTL-LATCH-01, RTL-NBA-MULTI).
 * Does NOT invent proprietary SpyGlass or STARC rule IDs.
 * Clearly distinguished as client-side educational pattern checks
 * (NOT a full IEEE 1800 parser, Verilator, SpyGlass Lint, or VC Lint engine).
 */
window.PM = window.PM || {};

PM.LintLab = (function () {
  const S = PM.Sec;
  const MAX_CODE_LEN = 12000;
  let subTab = 'academy'; // 'academy' | 'inspector'
  let curRuleIdx = 0;
  let showAnswer = false;
  let challengeDrafts = {};
  let challengeFeedback = {};
  let miniPlayer = null;

  function stop() {
    if (miniPlayer && typeof miniPlayer.stop === 'function') {
      miniPlayer.stop();
      miniPlayer = null;
    }
  }

  // Reusable compact before/after waveforms for key Lint Academy rules
  const WF_COMB_LOOP = {
    id: 'lint_wf_cloop',
    title: 'Combinational Loop Oscillation vs Registered Path',
    protocol: 'Lint / Synth',
    periodNs: 4,
    validSig: '',
    readySig: '',
    correct: {
      label: 'Fixed (Registered) ✓',
      notes: ['T0: cnt=0.', 'T1: posedge clk increments cnt→1.', 'T2: posedge clk increments cnt→2.', 'T3: Deterministic glitch-free progression.'],
      signals: [
        { name: 'clk', kind: 'clk', role: 'Clock', color: '#e2e8f0', vals: [0,1,0,1] },
        { name: 'cnt', kind: 'bus', role: 'Registered cnt', color: '#34d399', vals: ['0','1','2','3'] }
      ]
    },
    incorrect: {
      label: 'Buggy (Comb Loop) ✗',
      notes: ['T0: a = ~a feeds back with zero flip-flop!', 'T1: Simulator hangs at delta-cycle limit!', 'T2: Silicon oscillates unpredictably (ring osc).', 'T3: STA cannot close timing on loops.'],
      signals: [
        { name: 'clk', kind: 'clk', role: 'Clock', color: '#e2e8f0', vals: [0,1,0,1] },
        { name: 'a',   kind: 'bus', role: 'Zero-delay loop!', color: '#fb7185', vals: ['0/1!','HANG!','OSC!','X!'], badIdx: [0,1,2,3] }
      ]
    }
  };

  const WF_MULTI_NBA = {
    id: 'lint_wf_mnba',
    title: 'Multiple Non-Blocking Assignments (Last Wins Silently)',
    protocol: 'Lint / Seq',
    periodNs: 4,
    validSig: '',
    readySig: '',
    correct: {
      label: 'Fixed (if/else) ✓',
      notes: ['T0: rst_n=0 clears q=0.', 'T1: en=1 updates q=1.', 'T2: hold=1 keeps q=1.', 'T3: clr=1 clears q=0 cleanly.'],
      signals: [
        { name: 'clk', kind: 'clk', role: 'Clock', color: '#e2e8f0', vals: [0,1,0,1] },
        { name: 'q',   kind: 'bit', role: 'Clean FF out', color: '#34d399', vals: [0,1,1,0] }
      ]
    },
    incorrect: {
      label: 'Buggy (Overwrite) ✗',
      notes: ['T0: q<=d sets NBA.', 'T1: Second unconditional q<=0 overwrites it!', 'T2: First assignment silently dead.', 'T3: Stuck at wrong value.'],
      signals: [
        { name: 'clk', kind: 'clk', role: 'Clock', color: '#e2e8f0', vals: [0,1,0,1] },
        { name: 'q',   kind: 'bit', role: 'Overwritten!', color: '#fb7185', vals: [0,0,0,0], badIdx: [1,2] }
      ]
    }
  };

  const WF_LATCH = {
    id: 'lint_wf_latch',
    title: 'Inferred Latch Holding Stale Value vs Default Assignment',
    protocol: 'Lint / Comb',
    periodNs: 4,
    validSig: '',
    readySig: '',
    correct: {
      label: 'Fixed (Default) ✓',
      notes: ['T0: en=0 → out_sig=0 (default).', 'T1: en=1, data_in=1 → out_sig=1.', 'T2: en=0 → out_sig=0 immediately.', 'T3: Zero latches inferred.'],
      signals: [
        { name: 'en',      kind: 'bit', role: 'Enable', color: '#38bdf8', vals: [0,1,0,0] },
        { name: 'out_sig', kind: 'bit', role: 'Clean comb out', color: '#34d399', vals: [0,1,0,0] }
      ]
    },
    incorrect: {
      label: 'Buggy (Latch) ✗',
      notes: ['T0: en=0 → retains unknown/old state.', 'T1: en=1 → transparent out_sig=1.', 'T2: en=0 → LATCH holds stale 1!', 'T3: Hurts STA & DFT scan.'],
      signals: [
        { name: 'en',      kind: 'bit', role: 'Enable', color: '#38bdf8', vals: [0,1,0,0] },
        { name: 'out_sig', kind: 'bit', role: 'Latched stale 1!', color: '#fb7185', vals: [0,1,1,1], badIdx: [2,3] }
      ]
    }
  };

  const RULES = [
    {
      id: 'lint_multi_nba',
      ruleId: 'RTL-NBA-MULTI',
      sev: 'ERROR',
      category: 'Multiple Nonblocking Assignments',
      badCode: `always_ff @(posedge clk) begin\n  q <= d_in;\n  if (clr) q <= 1'b0;\n  q <= mode_val; // Overwrites BOTH above!\nend`,
      goodCode: `always_ff @(posedge clk) begin\n  if (clr)      q <= 1'b0;\n  else if (en)  q <= mode_val;\n  else          q <= d_in;\nend`,
      violation: 'Assigning the same signal multiple times unconditionally (or in overlapping branches) with <= causes the last NBA in source order to silently overwrite earlier assignments.',
      synthesis: 'Synthesis drops the earlier assignment logic completely (dead gates) and may silently eliminate reset or enable priority.',
      wave: WF_MULTI_NBA,
      challenge: 'Rewrite the sequential update so clr has priority over d_in with exactly ONE executed NBA per clock edge.',
      starter: `always_ff @(posedge clk) begin\n  q <= d_in;\n  q <= 1'b0;\nend`,
      must: ['if', 'else', 'q <='],
      forbid: [],
      answer: 'Use mutually exclusive if (clr) q <= 1\'b0; else q <= d_in; so intent and priority are explicit.'
    },
    {
      id: 'lint_incomp_case',
      ruleId: 'RTL-CASE-INCOMP',
      sev: 'WARNING',
      category: 'Incomplete Case Statements',
      badCode: `always_comb begin\n  case (op)\n    2'b00: y = a + b;\n    2'b01: y = a - b;\n  endcase\nend`,
      goodCode: `always_comb begin\n  y = '0;\n  case (op)\n    2'b00:   y = a + b;\n    2'b01:   y = a - b;\n    default: y = '0;\n  endcase\nend`,
      violation: 'Missing case items (2’b10, 2’b11) and no default branch leave y unassigned for valid encodings.',
      synthesis: 'Infers level-sensitive latches holding stale values and hurts DFT scan testability.',
      waveId: 'fsm_transitions',
      challenge: 'Fix the case statement so all encodings of op assign a defined value to y.',
      starter: `always_comb begin\n  case (op)\n    2'b00: y = a;\n  endcase\nend`,
      must: ['default'],
      forbid: [],
      answer: "Add a default branch (e.g., default: y = '0;) and/or assign y = '0; at the top of always_comb."
    },
    {
      id: 'lint_func_ret',
      ruleId: 'RTL-FUNC-RET',
      sev: 'ERROR',
      category: 'Incomplete Function Return Assignments',
      badCode: `function automatic logic [3:0] decode_prio(input logic [1:0] s);\n  if (s == 2'b01) return 4'b0010;\n  // Missing return for 00, 10, 11!\nendfunction`,
      goodCode: `function automatic logic [3:0] decode_prio(input logic [1:0] s);\n  decode_prio = 4'b0000; // Default return\n  case (s)\n    2'b01:   decode_prio = 4'b0010;\n    2'b10:   decode_prio = 4'b0100;\n    default: decode_prio = 4'b0000;\n  endcase\nendfunction`,
      violation: 'A combinational function returns without assigning its return value on every path.',
      synthesis: 'Returns X in simulation and produces undefined hardware or unintended hold behavior.',
      wave: null,
      challenge: 'Add a safe default return value for all paths in the function.',
      starter: `function automatic logic [1:0] f(input logic en);\n  if (en) f = 2'b11;\nendfunction`,
      must: ['else|default|f = 2\'b00'],
      forbid: [],
      answer: "Assign a default (e.g., f = 2'b00;) before the if, or include an explicit else branch."
    },
    {
      id: 'lint_latch',
      ruleId: 'RTL-LATCH-01',
      sev: 'WARNING',
      category: 'Inferred Latches',
      badCode: `always_comb begin\n  if (en) out_sig = data_in;\nend`,
      goodCode: `always_comb begin\n  out_sig = '0; // Pure combinational default\n  if (en) out_sig = data_in;\nend`,
      violation: 'When en=0, out_sig has no assignment inside always_comb, forcing retention of the previous value.',
      synthesis: 'Synthesizes a transparent latch (not an FF), complicating STA timing closure, glitch propagation, and scan.',
      wave: WF_LATCH,
      challenge: 'Eliminate the inferred latch by ensuring out_sig is assigned on every branch.',
      starter: `always_comb begin\n  if (en) out_sig = data_in;\nend`,
      must: ['else|out_sig = 0|out_sig = \'0'],
      forbid: [],
      answer: "Assign out_sig = '0; at the top of always_comb (or add an else branch). Use always_latch only if a latch is genuinely intended."
    },
    {
      id: 'lint_unused',
      ruleId: 'RTL-UNUSED-01',
      sev: 'INFO',
      category: 'Unused Signals',
      badCode: `logic [7:0] debug_cnt;\nlogic       tmp_flag; // Never read anywhere\nassign out_bus = in_bus;`,
      goodCode: `// Remove dead wires or tie off explicitly when required:\nassign out_bus = in_bus;`,
      violation: 'Declared signals or module inputs are assigned or declared but never read by any downstream logic.',
      synthesis: 'Synthesis optimizes away dead flops/nets — often masking a real hookup typo (e.g., writing sig_a while reading sig_b).',
      wave: null,
      challenge: 'Remove the unused dbg_sig declaration while keeping assign y = a & b;.',
      starter: `logic dbg_sig;\nassign y = a & b;`,
      must: ['assign y = a & b'],
      forbid: ['logic dbg_sig;'],
      answer: 'Delete unused declarations after confirming they are not missing connections, or explicitly wire them into output/status.'
    },
    {
      id: 'lint_undriven',
      ruleId: 'RTL-UNDRIVEN-01',
      sev: 'ERROR',
      category: 'Undriven Signals',
      badCode: `logic ready_int;\nassign out_valid = req_q & ready_int; // ready_int never driven!`,
      goodCode: `logic ready_int;\nassign ready_int = ~fifo_full;\nassign out_valid = req_q & ready_int;`,
      violation: 'A net or variable is read by downstream logic without any driver assigning it.',
      synthesis: 'Simulates as X/Z (propagation disaster) and ties to 0/constant in synthesis, silently disabling logic.',
      wave: null,
      challenge: 'Drive ready_int explicitly before using it in out_valid.',
      starter: `logic ready_int;\nassign out_valid = req_q & ready_int;`,
      must: ['ready_int ='],
      forbid: [],
      answer: 'Assign ready_int from its intended source (e.g., assign ready_int = ~fifo_full;).'
    },
    {
      id: 'lint_multi_drv',
      ruleId: 'RTL-MDRV-01',
      sev: 'ERROR',
      category: 'Multiple Drivers',
      badCode: `assign bus_en = mode_a;\nassign bus_en = mode_b; // Two drivers!`,
      goodCode: `assign bus_en = mode_a | mode_b; // Single owner`,
      violation: 'Two separate continuous assigns or procedural blocks drive the same non-tristate net.',
      synthesis: 'Causes X-contention in simulation and illegal shorted-driver errors in ASIC/FPGA implementation.',
      wave: null,
      challenge: 'Combine both conditions into a single driver for bus_en.',
      starter: `assign bus_en = mode_a;\nassign bus_en = mode_b;`,
      must: ['mode_a', 'mode_b', '|'],
      forbid: [],
      answer: 'Merge logic under a single owner (e.g., assign bus_en = mode_a | mode_b;).'
    },
    {
      id: 'lint_width',
      ruleId: 'RTL-WIDTH-01',
      sev: 'WARNING',
      category: 'Width Mismatch',
      badCode: `logic [7:0] a, b;\nlogic [3:0] sum;\nassign sum = a + b; // Upper 5 bits truncated!`,
      goodCode: `logic [7:0] a, b;\nlogic [8:0] sum;\nassign sum = {1'b0, a} + {1'b0, b};`,
      violation: 'LHS and RHS bit widths do not match, silently truncating MSBs or zero-extending operands.',
      synthesis: 'Drops carry/overflow bits silently without runtime exceptions in silicon.',
      wave: null,
      challenge: 'Fix sum width so the full 9-bit sum of two 8-bit operands fits cleanly.',
      starter: `logic [3:0] sum;\nassign sum = a + b; // a,b are 8-bit`,
      must: ['[8:0]'],
      forbid: ['[3:0]'],
      answer: "Declare logic [8:0] sum; and zero-extend operands: {1'b0, a} + {1'b0, b}."
    },
    {
      id: 'lint_range_sel',
      ruleId: 'RTL-RANGE-01',
      sev: 'ERROR',
      category: 'Inappropriate Range Select',
      badCode: `logic [7:0] data;\nassign hi_bit = data[8]; // Out-of-bounds index!`,
      goodCode: `logic [7:0] data;\nassign hi_bit = data[7]; // Valid MSB index`,
      violation: 'Indexing outside a vector’s declared [MSB:LSB] bounds (e.g., data[8] on an 8-bit bus).',
      synthesis: 'Reads X in simulation and gets tied to 0 or dropped in synthesis.',
      wave: null,
      challenge: 'Correct the MSB selection on 8-bit vector data [7:0].',
      starter: `assign hi_bit = data[8];`,
      must: ['data[7]'],
      forbid: ['data[8]'],
      answer: 'Use data[7] for the MSB of logic [7:0] data.'
    },
    {
      id: 'lint_same_op',
      ruleId: 'RTL-SAME-OP',
      sev: 'WARNING',
      category: 'Same Operand on Both Sides of Assignment/Op',
      badCode: `assign eq_flag = (a == a); // Always 1!\nassign z = sig & sig;      // Redundant copy-paste bug!`,
      goodCode: `assign eq_flag = (a == b);\nassign z = sig_a & sig_b;`,
      violation: 'Identical operand appears on both sides of a comparison, binary operator, or self-assignment (usually a copy-paste typo).',
      synthesis: 'Reduces to constant 0/1 (a==a → 1, a^a → 0), optimizing away intended comparison logic.',
      wave: null,
      challenge: 'Fix the copy-paste comparison bug so a is compared with b.',
      starter: `assign eq_flag = (a == a);`,
      must: ['a == b'],
      forbid: ['a == a'],
      answer: 'Compare distinct operands: assign eq_flag = (a == b);.'
    },
    {
      id: 'lint_blk_seq',
      ruleId: 'RTL-BLK-SEQ',
      sev: 'ERROR',
      category: 'Blocking Assignment in Sequential Logic',
      badCode: `always_ff @(posedge clk) begin\n  q1 = d;\n  q2 = q1; // Stage collapse race!\nend`,
      goodCode: `always_ff @(posedge clk) begin\n  q1 <= d;\n  q2 <= q1;\nend`,
      violation: 'Using blocking (=) inside clocked sequential blocks executes immediately in Active region, causing order-dependent races.',
      synthesis: 'Collapses pipeline flip-flops and creates simulation-vs-synthesis mismatches across blocks.',
      wave: WF_MULTI_NBA,
      challenge: 'Convert both sequential assignments to non-blocking (<=).',
      starter: `always_ff @(posedge clk) begin\n  q1 = d;\n  q2 = q1;\nend`,
      must: ['q1 <=', 'q2 <='],
      forbid: ['q1 = d', 'q2 = q1'],
      answer: 'Use q1 <= d; q2 <= q1; strictly inside always_ff.'
    },
    {
      id: 'lint_reset',
      ruleId: 'RTL-RST-01',
      sev: 'ERROR',
      category: 'Reset Coding Violations',
      badCode: `always_ff @(posedge clk or negedge rst_n) begin\n  if (!rst_n) q <= d_in; // Non-constant reset value!\n  else        q <= next_q;\nend`,
      goodCode: `always_ff @(posedge clk or negedge rst_n) begin\n  if (!rst_n) q <= 1'b0; // Constant deterministic reset\n  else        q <= next_q;\nend`,
      violation: 'Using a variable (d_in) as an asynchronous reset value, or mixing active-high/active-low polarity inconsistently.',
      synthesis: 'Cannot map cleanly to standard FF async clear/preset pins; introduces async load muxes and X-propagation.',
      waveId: 'reset_bridge',
      challenge: 'Replace the non-constant reset value with a clean constant 1’b0.',
      starter: `if (!rst_n) q <= d_in;`,
      must: ["1'b0|'0"],
      forbid: ['<= d_in'],
      answer: "Always reset flip-flops to a constant literal (e.g., q <= 1'b0; or q <= '0;)."
    },
    {
      id: 'lint_fsm',
      ruleId: 'RTL-FSM-01',
      sev: 'WARNING',
      category: 'FSM Coding Issues',
      badCode: `case (state_q)\n  IDLE: next_s = go ? RUN : IDLE;\n  RUN:  next_s = done ? IDLE : RUN;\nendcase`,
      goodCode: `case (state_q)\n  IDLE:    next_s = go ? RUN : IDLE;\n  RUN:     next_s = done ? IDLE : RUN;\n  default: next_s = IDLE; // Recovery!\nendcase`,
      violation: 'Missing default recovery branch, unreachable states, or mixed state/output coding risks lockup on unused encodings.',
      synthesis: 'SEU/glitch landing in an unused encoding hangs the FSM permanently until hard reset.',
      waveId: 'fsm_transitions',
      challenge: 'Add safe default recovery returning the FSM to IDLE.',
      starter: `case (state_q)\n  IDLE: next_s = RUN;\n  RUN:  next_s = IDLE;\nendcase`,
      must: ['default', 'IDLE'],
      forbid: [],
      answer: 'Add default: next_s = IDLE; so unused/corrupted states recover cleanly.'
    },
    {
      id: 'lint_signed',
      ruleId: 'RTL-SIGN-01',
      sev: 'WARNING',
      category: 'Signedness Issues',
      badCode: `logic signed [7:0] s_val;\nlogic        [7:0] u_val;\nassign cmp = (s_val < u_val); // Forced unsigned!`,
      goodCode: `logic signed [7:0] s_val;\nlogic        [7:0] u_val;\nassign cmp = (s_val < $signed({1'b0, u_val}));`,
      violation: 'Mixing signed and unsigned operands in one expression forces the ENTIRE expression to unsigned arithmetic.',
      synthesis: 'Negative values wrap to huge positive values (e.g., -1 becomes 255) in silicon comparators/ALUs.',
      wave: null,
      challenge: 'Fix the comparison so negative s_val values evaluate properly against u_val.',
      starter: `assign cmp = (s_val < u_val);`,
      must: ['$signed'],
      forbid: [],
      answer: "Zero-extend and cast the unsigned operand: $signed({1'b0, u_val})."
    },
    {
      id: 'lint_unreach',
      ruleId: 'RTL-UNREACH-01',
      sev: 'INFO',
      category: 'Unreachable Code',
      badCode: `logic [1:0] sel;\nalways_comb begin\n  if (sel == 2'd3)      y = a;\n  else if (sel == 2'd3) y = b; // Dead duplicate!\n  else                  y = c;\nend`,
      goodCode: `always_comb begin\n  case (sel)\n    2'd3:    y = a;\n    2'd2:    y = b;\n    default: y = c;\n  endcase\nend`,
      violation: 'A branch condition duplicates or contradicts an earlier branch, making it impossible to ever execute.',
      synthesis: 'Logic is pruned away; signals a likely typo in condition encoding and hurts code-coverage closure.',
      wave: null,
      challenge: 'Fix the duplicate unreachable branch to test a distinct encoding (e.g., 2’d2).',
      starter: `if (sel == 2'd3) y = a;\nelse if (sel == 2'd3) y = b;`,
      must: ["2'd2|2'd1|2'd0"],
      forbid: [],
      answer: "Replace the duplicated else-if condition with the intended unique encoding (e.g., 2'd2)."
    },
    {
      id: 'lint_const_cond',
      ruleId: 'RTL-CONST-01',
      sev: 'WARNING',
      category: 'Constant Conditions',
      badCode: `logic [2:0] cnt;\nassign hit = (cnt == 4'd12); // Always 0 (max 3b is 7)!`,
      goodCode: `logic [3:0] cnt;\nassign hit = (cnt == 4'd12);`,
      violation: 'Comparing a 3-bit signal (0..7) against 12 always evaluates to constant 0.',
      synthesis: 'Constant-propagates away downstream logic, disabling intended interrupts/events silently.',
      wave: null,
      challenge: 'Fix either the counter width ([3:0]) so 12 is reachable.',
      starter: `logic [2:0] cnt;\nassign hit = (cnt == 4'd12);`,
      must: ['[3:0]'],
      forbid: ['[2:0]'],
      answer: 'Widen cnt to logic [3:0] cnt; so it can represent values 0..15 including 12.'
    },
    {
      id: 'lint_comb_loop',
      ruleId: 'RTL-CLOOP-01',
      sev: 'ERROR',
      category: 'Combinational Loops',
      badCode: `assign y = en ? (y + 1'b1) : 1'b0; // Zero-delay feedback!`,
      goodCode: `always_ff @(posedge clk or negedge rst_n) begin\n  if (!rst_n)  y <= '0;\n  else if (en) y <= y + 1'b1;\nend`,
      violation: 'Signal feeds back into its own combinational RHS without passing through any flip-flop.',
      synthesis: 'Creates an unstable ring oscillator in silicon and breaks static timing analysis (infinite path).',
      wave: WF_COMB_LOOP,
      challenge: 'Break the combinational loop by registering y with always_ff.',
      starter: `assign y = en ? (y + 1'b1) : 1'b0;`,
      must: ['always_ff', '<='],
      forbid: ['assign y ='],
      answer: 'Register state changes inside always_ff @(posedge clk or negedge rst_n) using non-blocking (<=).'
    },
    {
      id: 'lint_clk_rst',
      ruleId: 'RTL-CLKRST-01',
      sev: 'ERROR',
      category: 'Clock and Reset Coding Issues',
      badCode: `assign clk_div = ~clk_q;\nalways_ff @(posedge clk_div) data_q <= d_in; // Logic-driven clock!`,
      goodCode: `// Use clock-enable strobe on main clk (or dedicated PLL/ICG)\nalways_ff @(posedge clk or negedge rst_n) begin\n  if (!rst_n)      data_q <= '0;\n  else if (tick_e) data_q <= d_in;\nend`,
      violation: 'Driving a flip-flop clock pin from raw combinational logic/gates introduces skew, glitches, and untimed crossings.',
      synthesis: 'Breaks CTS (clock tree synthesis), causes hold failures, and complicates DFT scan insertion.',
      waveId: 'reset_bridge',
      challenge: 'Replace the locally generated clock with a clean clock-enable on posedge clk.',
      starter: `always_ff @(posedge clk_div) data_q <= d_in;`,
      must: ['posedge clk', 'if ('],
      forbid: ['posedge clk_div'],
      answer: 'Keep all flops on posedge clk and gate updates using a synchronous enable (tick_e).'
    }
  ];

  // Existing freeform heuristic inspector (kept 100% compatible with existing tests!)
  const SAMPLE = `always_ff @(posedge clk) begin
  if (!rst_n)
    q = 1'b0;
  else
    q <= d_in;
end

always_comb begin
  if (en)
    y = a;
end

casex (opcode)
  4'b1???: hit = 1'b1;
endcase`;

  function inspect(rawCode) {
    const code = S.safeStr(rawCode, MAX_CODE_LEN, '');
    const lines = code.split(/\r?\n/);
    const findings = [];
    let inSeq = false;
    let inComb = false;
    let hasDefaultInComb = false;
    let combStartLine = 0;

    lines.forEach((raw, idx) => {
      const ln = idx + 1;
      const line = raw.replace(/\/\/.*$/, '');

      if (/always_ff|always\s*@\s*\(\s*(posedge|negedge)/.test(line)) { inSeq = true; inComb = false; }
      if (/always_comb|always\s*@\s*\(\s*\*\s*\)/.test(line)) { inComb = true; inSeq = false; hasDefaultInComb = false; combStartLine = ln; }
      if (/^\s*end\b/.test(line)) {
        if (inComb && !hasDefaultInComb) {
          findings.push({ line: combStartLine, sev: 'WARNING', rule: 'LINT-LATCH-HINT', msg: 'Potential latch risk: always_comb block has no obvious default assignment or else/default branch.' });
        }
        inSeq = false; inComb = false;
      }

      if (inSeq && /\b[a-zA-Z_]\w*\s*=\s*[^=]/.test(line) && !/\b(for|int|integer)\b/.test(line)) {
        findings.push({ line: ln, sev: 'ERROR', rule: 'LINT-BLK-SEQ', msg: 'Blocking assignment (=) detected inside sequential block — prefer non-blocking (<=).' });
      }
      if (inComb && /<=/.test(line)) {
        findings.push({ line: ln, sev: 'ERROR', rule: 'LINT-NBA-COMB', msg: 'Non-blocking assignment (<=) detected inside combinational block — use blocking (=).' });
      }
      if (inComb && /\b(else|default)\b/.test(line)) {
        hasDefaultInComb = true;
      }
      if (/\bcasex\b/.test(line)) {
        findings.push({ line: ln, sev: 'WARNING', rule: 'LINT-CASEX', msg: 'Avoid casex (X-propagation mismatch between sim & synth); prefer casez or explicit masking.' });
      }
      if (/\/\/\s*synopsys\s+(full_case|parallel_case)/i.test(raw)) {
        findings.push({ line: ln, sev: 'WARNING', rule: 'LINT-PRAGMA', msg: 'Avoid full_case / parallel_case pragmas — they cause simulation vs synthesis mismatches.' });
      }
      if (/always_ff\s*@\s*\(\s*posedge\s+\w+\s*\)/.test(line)) {
        findings.push({ line: ln, sev: 'INFO', rule: 'LINT-RST-SYNC', msg: 'No async reset in sensitivity list (confirm synchronous reset is intentional).' });
      }
    });

    if (lines.length === 1 && !lines[0].trim()) return [];
    return findings;
  }

  function checkChallenge(rule, text) {
    const clean = S.safeStr(text, 4000, '').replace(/\/\/.*$/gm, '');
    if (!clean.trim()) return { ok: false, msg: 'Enter your corrected RTL in the box first.' };
    const norm = clean.replace(/\s+/g, ' ');
    const forbidHit = (rule.forbid || []).find((pat) => norm.includes(pat));
    if (forbidHit) {
      return { ok: false, msg: `Problematic pattern still present ("${forbidHit}").` };
    }
    const mustList = rule.must || [];
    const matched = mustList.filter((tok) => tok.split('|').some((alt) => norm.includes(alt)));
    if (matched.length < mustList.length) {
      return { ok: false, msg: `Heuristic check matched ${matched.length}/${mustList.length} expected fix patterns. Click "Show Detailed Answer" if stuck.` };
    }
    return { ok: true, msg: 'Challenge passed heuristic check! (Not a full RTL compiler/linter — verify in your EDA flow.)' };
  }

  let codeDraft = SAMPLE;
  let lastFindings = null;

  function renderAcademy(mount, labState) {
    const doneSet = new Set((labState && labState.lintChallengesDone) || []);
    const rule = RULES[curRuleIdx % RULES.length];
    const isDone = doneSet.has(rule.id);
    const draft = challengeDrafts[rule.id] != null ? challengeDrafts[rule.id] : rule.starter;
    const fb = challengeFeedback[rule.id] || null;
    const hasWave = Boolean(rule.wave || rule.waveId);

    return `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-amber">Lint Academy (${RULES.length})</span>
              <span class="badge ${rule.sev === 'ERROR' ? 'badge-rose' : rule.sev === 'WARNING' ? 'badge-amber' : 'badge-primary'}">${S.esc(rule.sev)}</span>
              <span class="badge badge-neutral mono">${S.esc(rule.ruleId)}</span>
              ${isDone ? '<span class="badge badge-emerald">✓ Done</span>' : ''}
            </div>
            <h2 style="margin:0 0 4px;font-size:1.1rem">${curRuleIdx + 1}/${RULES.length}: ${S.esc(rule.category)}</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.83rem">Tool-neutral educational rule IDs (no invented proprietary SpyGlass or STARC IDs).</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <select class="select" id="laRuleSel" style="width:auto;max-width:240px;font-size:0.78rem" aria-label="Select lint rule">
              ${RULES.map((r, i) => `<option value="${i}" ${i === curRuleIdx ? 'selected' : ''}>${doneSet.has(r.id) ? '✓ ' : ''}${i + 1}. ${S.esc(r.category)}</option>`).join('')}
            </select>
            <span class="mono" style="font-size:0.8rem;color:var(--emerald)">Done: ${doneSet.size}/${RULES.length}</span>
          </div>
        </div>

        <div class="cdclab-code-grid">
          <div class="cdclab-code-card buggy">
            <div class="cdclab-code-head"><span>❌ PROBLEMATIC RTL</span></div>
            <pre><code>${S.esc(rule.badCode)}</code></pre>
          </div>
          <div class="cdclab-code-card fixed">
            <div class="cdclab-code-head"><span>✅ CORRECTED RTL</span></div>
            <pre><code>${S.esc(rule.goodCode)}</code></pre>
          </div>
        </div>

        <div class="panel" style="padding:12px;background:var(--surface-2)">
          <div style="font-size:0.84rem;color:var(--text-2);margin-bottom:6px"><strong>Why It Violates:</strong> ${S.esc(rule.violation)}</div>
          <div style="font-size:0.84rem;color:var(--amber)"><strong>Synthesis Implications:</strong> ${S.esc(rule.synthesis)}</div>
        </div>

        ${hasWave ? `
          <div>
            <div class="iv-filter-group-lbl" style="margin-bottom:6px">Before / After Timing Behavior</div>
            <div id="laWaveMount"></div>
          </div>
        ` : ''}

        <div class="panel" style="padding:12px;background:var(--surface-2);display:flex;flex-direction:column;gap:8px">
          <strong style="font-size:0.86rem">Practical Challenge: ${S.esc(rule.challenge)}</strong>
          <textarea class="textarea mono" id="laDraftIn" maxlength="4000" style="min-height:105px;background:var(--code-bg);color:var(--code-text)">${S.esc(draft)}</textarea>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm btn-primary" id="laCheckBtn">Check Challenge</button>
            <button type="button" class="btn btn-sm" id="laAnsBtn">${showAnswer ? 'Hide Detailed Answer' : 'Show Detailed Answer'}</button>
            <button type="button" class="btn btn-sm btn-ghost" id="laPrevBtn">← Prev</button>
            <button type="button" class="btn btn-sm btn-ghost" id="laNextBtn">Next →</button>
          </div>
          ${fb ? `<div class="${fb.ok ? 'rtl-fix-card' : 'rtl-bug-card'}" style="margin:0;font-size:0.82rem">${S.esc(fb.msg)}</div>` : ''}
          ${showAnswer ? `<div class="cdclab-tip" style="margin:0"><strong>Detailed Answer:</strong> ${S.esc(rule.answer)}</div>` : ''}
        </div>
      </div>
    `;
  }

  function renderInspector() {
    const findings = lastFindings == null ? inspect(codeDraft) : lastFindings;
    const errCnt = findings.filter((f) => f.sev === 'ERROR').length;
    const warnCnt = findings.filter((f) => f.sev === 'WARNING').length;

    return `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-amber">Heuristic Lint Inspector</span>
              <span class="badge badge-neutral">Client-Side Pattern Check</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">Freeform RTL Coding Hygiene Check</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Paste a short SystemVerilog snippet to check for classic blocking/NBA, latch-hint, <code>casex</code>, and pragma issues.</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <span class="badge badge-rose mono">${errCnt} Error</span>
            <span class="badge badge-amber mono">${warnCnt} Warn</span>
          </div>
        </div>

        <div class="lab-honesty-note">
          <strong>Important Scope Disclaimer:</strong> This is an <em>educational heuristic pattern checker</em> running locally in JavaScript. It does <strong>not</strong> parse full IEEE 1800 grammar or replace Verilator, SpyGlass Lint, VC Lint, or JasperGold.
        </div>

        <textarea class="textarea mono" id="lintCodeIn" maxlength="${MAX_CODE_LEN}" style="min-height:210px;background:var(--code-bg);color:var(--code-text)">${S.esc(codeDraft)}</textarea>

        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" id="lintRunBtn" type="button">Run Heuristic Check</button>
          <button class="btn btn-ghost" id="lintLoadSampleBtn" type="button">Load Buggy Sample</button>
          <button class="btn btn-ghost" id="lintClearBtn" type="button">Clear</button>
        </div>

        ${findings.length === 0
          ? `<div class="rtl-fix-card" style="margin:0"><strong>✓ No heuristic issues flagged.</strong> Remember to still verify with a full RTL compiler/linter.</div>`
          : `<div style="display:flex;flex-direction:column;gap:8px">
              ${findings.map((f) => `
                <div class="panel" style="padding:10px 12px;background:var(--surface-2);border-left:3px solid ${f.sev === 'ERROR' ? 'var(--rose)' : f.sev === 'WARNING' ? 'var(--amber)' : 'var(--primary)'}">
                  <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:2px">
                    <span class="badge ${f.sev === 'ERROR' ? 'badge-rose' : f.sev === 'WARNING' ? 'badge-amber' : 'badge-primary'}">${S.esc(f.sev)}</span>
                    <span class="mono" style="font-size:0.74rem;color:var(--text-3)">Line ${f.line} · ${S.esc(f.rule)}</span>
                  </div>
                  <div style="font-size:0.86rem;color:var(--text-2)">${S.esc(f.msg)}</div>
                </div>
              `).join('')}
            </div>`}
      </div>
    `;
  }

  function render(mount, opts) {
    if (!mount) return;
    stop();
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};

    mount.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px">
        <div class="cdclab-tabs">
          <button type="button" class="cdclab-tab ${subTab === 'academy' ? 'active' : ''}" data-la-tab="academy">Lint Academy (${RULES.length} Rules)</button>
          <button type="button" class="cdclab-tab ${subTab === 'inspector' ? 'active' : ''}" data-la-tab="inspector">Freeform Heuristic Inspector</button>
        </div>
        ${subTab === 'academy' ? renderAcademy(mount, labState) : renderInspector()}
      </div>
    `;

    mount.querySelectorAll('[data-la-tab]').forEach((b) => {
      b.addEventListener('click', () => { subTab = b.dataset.laTab; render(mount, opts); });
    });

    if (subTab === 'academy') {
      const rule = RULES[curRuleIdx % RULES.length];
      if ((rule.wave || rule.waveId) && PM.WaveformEngine && PM.WaveformEngine.mountMiniPlayer) {
        const wm = mount.querySelector('#laWaveMount');
        if (wm) {
          miniPlayer = PM.WaveformEngine.mountMiniPlayer(wm, rule.wave || rule.waveId, {
            initialVariant: 'incorrect',
            zoom: 0.85
          });
        }
      }
      const rSel = mount.querySelector('#laRuleSel');
      if (rSel) rSel.addEventListener('change', (e) => { curRuleIdx = Number(e.target.value) || 0; showAnswer = false; render(mount, opts); });
      const dTa = mount.querySelector('#laDraftIn');
      if (dTa) dTa.addEventListener('input', (e) => { challengeDrafts[rule.id] = e.target.value; });
      const chkBtn = mount.querySelector('#laCheckBtn');
      if (chkBtn) chkBtn.addEventListener('click', () => {
        const txt = dTa ? dTa.value : (challengeDrafts[rule.id] || rule.starter);
        challengeDrafts[rule.id] = txt;
        const res = checkChallenge(rule, txt);
        challengeFeedback[rule.id] = res;
        if (res.ok && labState) {
          if (!Array.isArray(labState.lintChallengesDone)) labState.lintChallengesDone = [];
          if (!labState.lintChallengesDone.includes(rule.id)) labState.lintChallengesDone.push(rule.id);
          onSave();
        }
        render(mount, opts);
      });
      const ansBtn = mount.querySelector('#laAnsBtn');
      if (ansBtn) ansBtn.addEventListener('click', () => { showAnswer = !showAnswer; render(mount, opts); });
      const prevBtn = mount.querySelector('#laPrevBtn');
      if (prevBtn) prevBtn.addEventListener('click', () => { curRuleIdx = (curRuleIdx - 1 + RULES.length) % RULES.length; showAnswer = false; render(mount, opts); });
      const nextBtn = mount.querySelector('#laNextBtn');
      if (nextBtn) nextBtn.addEventListener('click', () => { curRuleIdx = (curRuleIdx + 1) % RULES.length; showAnswer = false; render(mount, opts); });
    } else {
      const ta = mount.querySelector('#lintCodeIn');
      mount.querySelector('#lintRunBtn').addEventListener('click', () => {
        codeDraft = S.safeStr(ta.value, MAX_CODE_LEN, '');
        lastFindings = inspect(codeDraft);
        render(mount, opts);
      });
      mount.querySelector('#lintLoadSampleBtn').addEventListener('click', () => {
        codeDraft = SAMPLE;
        lastFindings = inspect(codeDraft);
        render(mount, opts);
      });
      mount.querySelector('#lintClearBtn').addEventListener('click', () => {
        codeDraft = '';
        lastFindings = [];
        render(mount, opts);
      });
    }
  }

  return { RULES, inspect, checkChallenge, stop, render };
})();
