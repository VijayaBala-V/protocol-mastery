'use strict';
/**
 * PM.CodeReview — RTL Code Review Simulator (Platform Enhancement #4)
 *
 * Presents curated side-by-side Verilog/SystemVerilog implementations (A vs B)
 * and challenges learners to identify Functional, Synthesis, Timing, and
 * Coding-Quality differences before revealing a structured 4-dimension PR
 * review breakdown and engineering explanation.
 *
 * Additive persistence: state.labProgress.reviewsDone (array of IDs).
 * Note: static educational review comparisons — no RTL simulator or synthesis
 * tool is executed in the browser.
 */
window.PM = window.PM || {};

PM.CodeReview = (function () {
  const S = PM.Sec;

  const CATEGORIES = ['All', 'Functional', 'Synthesis', 'Timing', 'Coding Quality'];

  const SCENARIOS = [
    {
      id: 'rev_blocking_seq',
      title: 'Pipeline Shift Register: Blocking vs Non-Blocking',
      category: 'Functional',
      difficulty: 'BEGINNER',
      spec: 'Design a 2-stage synchronous shift register that delays `din` by exactly 2 rising clock edges (`q2` gets previous `q1`, `q1` gets `din`).',
      labelA: 'Implementation A',
      codeA:
`always_ff @(posedge clk) begin
  q1 = din;
  q2 = q1;
end`,
      labelB: 'Implementation B',
      codeB:
`always_ff @(posedge clk) begin
  q1 <= din;
  q2 <= q1;
end`,
      hint: 'Trace the order in which `q1` is updated and read within the same active clock edge region.',
      question: 'What is the primary difference between Implementation A and Implementation B?',
      options: [
        'Both synthesize to 2 flip-flops, so they behave identically in simulation.',
        'Implementation A collapses into a 1-stage delay (`q2` receives the new `din` on the same edge), while B correctly models 2 flip-flops.',
        'Implementation B creates combinational loops during synthesis.',
        'Implementation A uses half the clock power of B with identical latency.'
      ],
      correct: 1,
      dims: [
        { dim: 'Functional', a: 'BUG: q2 samples updated q1 immediately (1-cycle delay instead of 2).', b: 'PASS: Both RHS expressions sample pre-edge values (true 2-cycle pipeline).' },
        { dim: 'Synthesis', a: 'May infer 1 FF (q1 optimized away if unused) or mismatch sim.', b: 'Infers 2 clean edge-triggered flip-flops in series.' },
        { dim: 'Timing', a: 'Collapses stage boundary; alters expected latency.', b: 'Predictable single FF-to-FF stage path.' },
        { dim: 'Coding Quality', a: 'Violates sequential coding convention (`=` inside `always_ff`).', b: 'Follows IEEE SV standard practice (`<=` for sequential logic).' }
      ],
      verdict: 'Approve B — Request changes on A',
      explain: 'In SystemVerilog event scheduling, blocking assignments (`=`) execute immediately in the Active region, so `q2 = q1` sees the newly assigned `din` value rather than the previous clock cycle\'s `q1`. Non-blocking assignments (`<=`) evaluate all RHS expressions in the Active region and update LHS variables in the NBA region, faithfully modeling parallel hardware flip-flops.',
      prComment: 'PR Comment: Please replace blocking `=` with non-blocking `<=` inside `always_ff` to avoid collapsing the 2-stage pipeline and creating simulation/synthesis mismatches.'
    },
    {
      id: 'rev_full_case_latch',
      title: 'Combinational Decoder: Missing Else vs Default Assignment',
      category: 'Synthesis',
      difficulty: 'BEGINNER',
      spec: 'Drive `grant` to `1` only when `en == 1` and `sel == 2\'b10`; otherwise drive `0` combinationally.',
      labelA: 'Implementation A',
      codeA:
`always_comb begin
  if (en) begin
    case (sel)
      2'b10:   grant = 1'b1;
      default: grant = 1'b0;
    endcase
  end
end`,
      labelB: 'Implementation B',
      codeB:
`always_comb begin
  grant = 1'b0;
  if (en && sel == 2'b10)
    grant = 1'b1;
end`,
      hint: 'Check what value `grant` must hold when `en == 1\'b0`.',
      question: 'Which synthesis issue affects Implementation A?',
      options: [
        'It infers a level-sensitive latch on `grant` because `en == 0` never assigns `grant`.',
        'It infers an extra flip-flop clocked by `sel`.',
        'It causes multiple drivers on `grant`.',
        'There is no difference; `always_comb` automatically resets unassigned outputs to 0.'
      ],
      correct: 0,
      dims: [
        { dim: 'Functional', a: 'Holds stale `grant` value whenever `en` drops to 0.', b: 'Always drives `grant = 0` unless `en && sel == 2\'b10`.' },
        { dim: 'Synthesis', a: 'Infers an unintended transparent latch (lint & DFT hazard).', b: 'Infers pure combinational AND/compare gate logic.' },
        { dim: 'Timing', a: 'Latches complicate STA borrowing/hold checks & clock-free gating.', b: 'Simple single-cycle combinational path with clean STA.' },
        { dim: 'Coding Quality', a: 'Relies on implicit state retention in a combinational block.', b: 'Default assignment at top guarantees complete coverage.' }
      ],
      verdict: 'Approve B — Reject A (inferred latch)',
      explain: '`always_comb` does NOT implicitly assign 0 to uncovered branches. When `en == 0`, Implementation A leaves `grant` unassigned, forcing synthesis to infer a level-sensitive latch to preserve its previous value. Placing `grant = 1\'b0;` at the top of `always_comb` guarantees every execution path assigns `grant`.',
      prComment: 'PR Comment: Uncovered `en == 0` branch infers a latch on `grant`. Add a default `grant = 1\'b0;` before the conditional.'
    },
    {
      id: 'rev_reset_sync_async',
      title: 'Reset Release: Raw Async Reset vs 2-FF Reset Bridge',
      category: 'Timing',
      difficulty: 'INTERMEDIATE',
      spec: 'Feed an external asynchronous active-low reset (`rst_ext_n`) into a synchronous clock domain (`clk`) driving multiple flip-flops.',
      labelA: 'Implementation A',
      codeA:
`always_ff @(posedge clk or negedge rst_ext_n) begin
  if (!rst_ext_n)
    state_q <= IDLE;
  else
    state_q <= next_state;
end`,
      labelB: 'Implementation B',
      codeB:
`// Async assert, synchronous deassert bridge
always_ff @(posedge clk or negedge rst_ext_n) begin
  if (!rst_ext_n) {rst_s2_n, rst_s1_n} <= 2'b00;
  else            {rst_s2_n, rst_s1_n} <= {rst_s1_n, 1'b1};
end

always_ff @(posedge clk or negedge rst_s2_n) begin
  if (!rst_s2_n) state_q <= IDLE;
  else           state_q <= next_state;
end`,
      hint: 'Consider what happens if `rst_ext_n` deasserts right around a rising edge of `clk` across many flip-flops.',
      question: 'Why is Implementation B preferred over A in multi-FF clock domains?',
      options: [
        'B eliminates the need for reset routing trees entirely.',
        'B synchronizes reset deassertion to `clk`, preventing recovery/removal violations where different FFs exit reset on different cycles.',
        'A cannot assert reset when `clk` is stopped, whereas B can.',
        'B removes metastability during reset assertion while A only handles deassertion.'
      ],
      correct: 1,
      dims: [
        { dim: 'Functional', a: 'Different FFs may wake up on cycle N vs N+1 (corrupt FSM startup).', b: 'Asserts immediately; deasserts cleanly on a shared clock edge.' },
        { dim: 'Synthesis', a: 'Direct global async reset fanout with un-synchronized release.', b: 'Adds 2 FFs (with `ASYNC_REG`/sync attribute) for safe domain release.' },
        { dim: 'Timing', a: 'Vulnerable to reset recovery/removal violations near `posedge clk`.', b: 'Localizes metastability to 2-FF bridge; downstream meets recovery.' },
        { dim: 'Coding Quality', a: 'Acceptable only if `rst_ext_n` is already synchronized upstream.', b: 'Standard silicon-proven reset-bridge pattern for async inputs.' }
      ],
      verdict: 'Approve B — Flag raw async deassertion in A',
      explain: 'Both implementations assert reset asynchronously even if `clk` is stopped. The hazard occurs at **deassertion**: if `rst_ext_n` rises within the recovery/removal window of `clk`, some flip-flops exit reset on cycle N and others on N+1, splitting FSMs or counters into illegal states. Implementation B synchronizes release with a 2-FF bridge so downstream flops see clean synchronous deassertion.',
      prComment: 'PR Comment: Please confirm `rst_ext_n` is synchronized to `clk` upstream; otherwise instantiate an async-assert / sync-deassert reset bridge (like B).'
    },
    {
      id: 'rev_axi_ready_comb',
      title: 'AXI/Stream Pipeline: Comb READY Pass-Through vs Skid Buffer',
      category: 'Timing',
      difficulty: 'ADVANCED',
      spec: 'Insert a 1-stage AXI-Stream register slice (`s_valid/s_ready -> m_valid/m_ready`) between two high-frequency blocks.',
      labelA: 'Implementation A',
      codeA:
`// Comb ready pass-through (zero-bubble forward reg)
assign s_ready = !m_valid || m_ready;

always_ff @(posedge clk) begin
  if (s_ready) begin
    m_valid <= s_valid;
    m_data  <= s_data;
  end
end`,
      labelB: 'Implementation B',
      codeB:
`// Skid buffer: registers BOTH forward valid/data AND backward ready
assign s_ready = !skid_valid;
wire accept_in = s_valid && s_ready;
wire send_out  = !m_valid || m_ready;

always_ff @(posedge clk) begin
  if (rst) begin m_valid <= 1'b0; skid_valid <= 1'b0; end
  else begin
    if (skid_valid && send_out) begin
      m_valid <= 1'b1; m_data <= skid_data; skid_valid <= 1'b0;
    end else if (accept_in && send_out) begin
      m_valid <= 1'b1; m_data <= s_data;
    end else if (send_out) begin
      m_valid <= 1'b0;
    end else if (accept_in) begin
      skid_valid <= 1'b1; skid_data <= s_data;
    end
  end
end`,
      hint: 'Look at the combinational dependency between `m_ready` and `s_ready` across chained stages.',
      question: 'What timing trade-off distinguishes B from A when closing high-speed timing?',
      options: [
        'A breaks both `valid` and `ready` timing paths; B only breaks `valid`.',
        'A creates a combinational path from `m_ready` to `s_ready` that can cascade across blocks; B registers `s_ready` too (full timing isolation) at the cost of 1 extra skid register.',
        'B drops a beat whenever `m_ready` deasserts.',
        'A cannot sustain 1 beat/cycle throughput when `m_ready` is high.'
      ],
      correct: 1,
      dims: [
        { dim: 'Functional', a: 'Correct 1-beat/cycle forward slice (no dropped beats).', b: 'Correct 1-beat/cycle full slice; captures 1 skid beat on stall.' },
        { dim: 'Synthesis', a: '1 data register (`m_data`). Lower area/power.', b: '2 data registers (`m_data` + `skid_data`). Higher area.' },
        { dim: 'Timing', a: 'Comb path `m_ready -> s_ready` degrades Fmax across hops.', b: 'Breaks BOTH forward `valid/data` AND backward `ready` paths.' },
        { dim: 'Coding Quality', a: 'Simpler & fine inside a single timing domain.', b: 'Preferred at IP/chiplet/floorplan boundaries for timing closure.' }
      ],
      verdict: 'Depends on timing budget — B for boundary closure, A for low area',
      explain: 'Implementation A registers `m_valid` and `m_data`, cutting the forward path, **but** `s_ready = !m_valid || m_ready` leaves a combinational backward path from `m_ready` to `s_ready`. Chaining several A-style slices creates a long ready critical path. A skid buffer (B) keeps `s_ready` purely registered (`!skid_valid`), catching the in-flight beat during a stall so both directions achieve clean FF-to-FF timing.',
      prComment: 'PR Comment: Slice A leaves a combinational `m_ready -> s_ready` path. If this crosses a timing-critical block boundary, switch to a full skid buffer (B).'
    },
    {
      id: 'rev_fsm_one_block',
      title: 'FSM Style: Single-Block Mealy vs Two-Block Registered Output',
      category: 'Coding Quality',
      difficulty: 'INTERMEDIATE',
      spec: 'Implement a controller FSM whose output `busy` feeds an external interface clock domain.',
      labelA: 'Implementation A',
      codeA:
`always_comb begin
  next_st = st;
  busy    = 1'b0;
  case (st)
    IDLE: if (go) begin next_st = RUN; busy = 1'b1; end
    RUN:  begin busy = 1'b1; if (done) next_st = IDLE; end
    default: next_st = IDLE;
  endcase
end
always_ff @(posedge clk) st <= rst ? IDLE : next_st;`,
      labelB: 'Implementation B',
      codeB:
`always_comb begin
  next_st = st;
  case (st)
    IDLE: if (go)   next_st = RUN;
    RUN:  if (done) next_st = IDLE;
    default: next_st = IDLE;
  endcase
end
always_ff @(posedge clk) begin
  if (rst) begin st <= IDLE; busy <= 1'b0; end
  else begin
    st   <= next_st;
    busy <= (next_st == RUN);
  end
end`,
      hint: 'Compare how `busy` reacts to glitches on `go` and how `busy` reaches the output port.',
      question: 'Why is Implementation B safer when `busy` drives an external module or output pin?',
      options: [
        'B reduces latency of `busy` from 1 cycle to 0 cycles.',
        'B produces a glitch-free registered `busy` output without exposing input `go` combinationally to downstream logic.',
        'A cannot represent Moore outputs in SystemVerilog.',
        'B eliminates the `default` branch requirement.'
      ],
      correct: 1,
      dims: [
        { dim: 'Functional', a: 'Asserts `busy` in same cycle as `go` (0-cycle Mealy response).', b: 'Asserts `busy` after rising clock edge (registered Moore-style).' },
        { dim: 'Synthesis', a: 'Comb output mux driven by both `st` and `go`.', b: 'Clean flip-flop output; zero output combinational logic.' },
        { dim: 'Timing', a: 'Extends input-to-output comb path (`go -> busy`).', b: 'Clean clock-to-Q output timing; isolates upstream glitches.' },
        { dim: 'Coding Quality', a: 'Riskier at module boundaries & CDC interfaces.', b: 'Maintainable, glitch-free, easy to constrain for STA.' }
      ],
      verdict: 'Approve B for external/registered interfaces (verify 1-cycle latency)',
      explain: 'In A, `busy` depends combinationally on `go` when in `IDLE` — glitches or late arrival on `go` propagate straight out to downstream logic (and are strictly forbidden before a CDC synchronizer). Implementation B pre-registers `busy <= (next_st == RUN)` directly from `next_st`, producing a glitch-free flip-flop output while keeping the same clock edge transition as `st` enters `RUN`. Note: verify the protocol allows registered `busy` (not combinational same-cycle `go -> busy`).',
      prComment: 'PR Comment: Good catch — `busy` in A is Mealy-coupled to `go`. If same-cycle response isn\'t required by the spec, register `busy` (B) for glitch-free output timing.'
    },
    {
      id: 'rev_fifo_full_ptr',
      title: 'FIFO Full/Empty: Equal Pointer Width vs Extra-MSB Wrap Bit',
      category: 'Functional',
      difficulty: 'INTERMEDIATE',
      spec: 'Detect `full` and `empty` cleanly for a depth-8 synchronous FIFO (`ADDR_W = 3`).',
      labelA: 'Implementation A',
      codeA:
`logic [2:0] wptr, rptr;
assign empty = (wptr == rptr);
assign full  = ((wptr + 3'd1) == rptr);`,
      labelB: 'Implementation B',
      codeB:
`logic [3:0] wptr, rptr; // Extra MSB wrap bit
assign empty = (wptr == rptr);
assign full  = (wptr[3] != rptr[3]) &&
               (wptr[2:0] == rptr[2:0]);`,
      hint: 'Count how many entries can actually be stored before `full` asserts in each version.',
      question: 'What is the functional difference in usable depth between A and B?',
      options: [
        'Both hold all 8 entries identically.',
        'A wastes 1 slot (usable depth = 7) to distinguish full from empty; B uses all 8 entries cleanly and extends directly to Gray-code async FIFOs.',
        'B wastes 1 slot (usable depth = 7) because of the extra MSB.',
        'A overflows silently after 4 writes.'
      ],
      correct: 1,
      dims: [
        { dim: 'Functional', a: 'Only 7 usable slots out of 8 (stops when `wptr+1 == rptr`).', b: 'Full 8 usable slots; cleanly distinguishes wrap-around.' },
        { dim: 'Synthesis', a: 'Requires a 3-bit adder in the `full` path.', b: 'Pure equality/XOR comparator; zero adder in `full` path.' },
        { dim: 'Timing', a: 'Slightly slower (`+1` carry before compare).', b: 'Faster direct bit compare on pointers.' },
        { dim: 'Coding Quality', a: 'Confuses reviewers expecting depth = 8.', b: 'Industry-standard pattern; directly compatible with Gray async FIFO.' }
      ],
      verdict: 'Approve B — Flag lost slot & adder in A',
      explain: 'With equal-width 3-bit pointers, `wptr == rptr` is ambiguous between empty (0 entries) and completely full (8 entries). Implementation A resolves this by forbidding the 8th write (`(wptr + 1) == rptr`), sacrificing one slot and putting an adder in the `full` path. Adding a single extra wrap MSB (B) uniquely encodes 0..8 entries without sacrificing storage or adding arithmetic to `full`.',
      prComment: 'PR Comment: Implementation A only stores 7 entries in an 8-deep FIFO. Add an extra MSB wrap bit to `wptr`/`rptr` (B) to get full depth and drop the `+1` comparator.'
    },
    {
      id: 'rev_case_priority',
      title: 'Arbiter Mux: Cascaded if/else-if vs Parallel unique case',
      category: 'Synthesis',
      difficulty: 'ADVANCED',
      spec: 'Select one of 4 one-hot request payloads `d0..d3` given a guaranteed one-hot vector `oh[3:0]`.',
      labelA: 'Implementation A',
      codeA:
`always_comb begin
  if      (oh[0]) dout = d0;
  else if (oh[1]) dout = d1;
  else if (oh[2]) dout = d2;
  else            dout = d3;
end`,
      labelB: 'Implementation B',
      codeB:
`always_comb begin
  dout = '0;
  unique case (1'b1)
    oh[0]: dout = d0;
    oh[1]: dout = d1;
    oh[2]: dout = d2;
    oh[3]: dout = d3;
  endcase
end`,
      hint: 'Think about the logic structure (priority chain vs balanced parallel mux) and assertion checking for one-hot violations.',
      question: 'Which statement accurately compares A and B?',
      options: [
        'B guarantees synthesis never checks one-hotness and ignores `oh[3]`.',
        'A encodes a priority chain (`oh[0]` highest), whereas B expresses parallel one-hot selection and lets simulation warn on overlap or missing bits (note: use `unique case` only when one-hot is proven!).',
        'A infers a latch because `oh[3]` is not explicitly tested.',
        'B always runs slower than A for wide one-hot buses.'
      ],
      correct: 1,
      dims: [
        { dim: 'Functional', a: 'Deterministic priority if two bits go high (masks bug!).', b: 'Sim warns if multiple or zero bits are high; explicitly handles `oh[3]`.' },
        { dim: 'Synthesis', a: '2:1 mux priority chain (asymmetric path depth).', b: 'Balanced parallel AO/mux tree (lower depth for wide vectors).' },
        { dim: 'Timing', a: '`oh[3]`/`d3` travels through the longest cascade.', b: 'More balanced timing across all 4 input paths.' },
        { dim: 'Coding Quality', a: 'Misleading if spec intends symmetric one-hot selection.', b: 'Documents intent cleanly — pair with an SVA `$onehot(oh)` check.' }
      ],
      verdict: 'Approve B ONLY with proven `$onehot` invariant',
      explain: 'Cascaded `if / else if` encodes priority (`oh[0]` beats `oh[1..3]`), creating asymmetric mux depth and hiding multi-bit bugs. `unique case (1\'b1)` communicates symmetric parallel selection and triggers simulation warnings on overlap/no-match — **however**, if `oh` can ever have >1 bit set in silicon, `unique case` allows synthesis optimizations that mismatch simulation! Always guard `unique case` with `$onehot(oh)` (or use `priority`/explicit `if-else` if priority is intended).',
      prComment: 'PR Comment: Prefer `unique case (1\'b1)` (or an explicit OR-of-AND mux) for symmetric one-hot select, and add an SVA `$onehot0(oh)` assertion to protect synthesis assumptions.'
    },
    {
      id: 'rev_signed_width',
      title: 'Fixed-Point Arithmetic: Implicit Width vs Explicit Signed Sizing',
      category: 'Functional',
      difficulty: 'ADVANCED',
      spec: 'Compute signed sum `sum = a + b` where `a` is signed 8-bit (`[-128..127]`), `b` is unsigned 4-bit (`[0..15]`), and `sum` is signed 9-bit.',
      labelA: 'Implementation A',
      codeA:
`input  logic signed [7:0] a;
input  logic        [3:0] b;
output logic signed [8:0] sum;

assign sum = a + b;`,
      labelB: 'Implementation B',
      codeB:
`input  logic signed [7:0] a;
input  logic        [3:0] b;
output logic signed [8:0] sum;

assign sum = a + $signed({1'b0, b});`,
      hint: 'Recall the Verilog/SystemVerilog signedness rule when one operand of `+` is unsigned.',
      question: 'Why does Implementation A produce wrong results when `a` is negative (e.g., `a = -5, b = 3`)?',
      options: [
        'Because `b` is automatically sign-extended from 4 bits to 9 bits.',
        'Because mixing signed and unsigned forces the ENTIRE expression `a + b` to be evaluated unsigned — `a` (`-5 = 8\'hFB = 251`) is zero-extended instead of sign-extended, giving `+254` instead of `-2`!',
        'Because `output logic signed` cannot hold negative numbers.',
        'Because `+` always truncates to the narrower operand width.'
      ],
      correct: 1,
      dims: [
        { dim: 'Functional', a: 'BUG: `a=-5, b=3` evaluates as unsigned `251+3 = 254` (zero-extended)!', b: 'PASS: `$signed({1\'b0, b})` keeps both operands signed -> `-5 + 3 = -2`.' },
        { dim: 'Synthesis', a: 'Zero-extends `a` into 9-bit adder — wrong silicon behavior.', b: 'Sign-extends `a` and zero-extends `b` cleanly into 9-bit signed adder.' },
        { dim: 'Timing', a: 'Same adder depth, wrong math.', b: 'Same 9-bit adder depth, exact arithmetic.' },
        { dim: 'Coding Quality', a: 'Classic silent SV signedness trap flagged by lint.', b: 'Explicit, self-documenting, lint-clean mixed-sign math.' }
      ],
      verdict: 'Approve B — Critical functional bug in A',
      explain: 'In SystemVerilog, if **any** operand of a binary arithmetic expression is unsigned, **all** operands are treated as unsigned. Thus `a` (`-5`, `8\'b1111_1011`) is zero-extended to `9\'b0_1111_1011` (`+251`), yielding `254` instead of `-2`! Padding `b` with a leading `1\'b0` and wrapping in `$signed({1\'b0, b})` preserves `b`\'s non-negative value while keeping the entire expression signed so `a` sign-extends properly.',
      prComment: 'PR Comment: Blocker — mixing signed `a` with unsigned `b` flips `a + b` to unsigned! Cast `b` with `$signed({1\'b0, b})` (B) and verify negative test vectors.'
    }
  ];

  let activeCat = 'All';
  let activeId = SCENARIOS[0].id;
  let selectedOpt = null;
  let checked = false;
  let showHint = false;

  function getFiltered(cat) {
    if (!cat || cat === 'All') return SCENARIOS;
    return SCENARIOS.filter((s) => s.category === cat);
  }

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    if (!Array.isArray(labState.reviewsDone)) labState.reviewsDone = [];

    const doneSet = new Set(labState.reviewsDone);
    const list = getFiltered(activeCat);
    if (!list.some((s) => s.id === activeId)) {
      activeId = list[0] ? list[0].id : SCENARIOS[0].id;
      selectedOpt = null;
      checked = false;
      showHint = false;
    }
    const sc = list.find((s) => s.id === activeId) || list[0];
    const isCorrect = checked && selectedOpt === sc.correct;

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">RTL Code Review</span>
              <span class="badge badge-emerald mono">${doneSet.size}/${SCENARIOS.length} reviewed</span>
            </div>
            <h1 class="page-title" style="margin:2px 0 4px;font-size:1.3rem">Side-by-Side RTL Design Review Simulator</h1>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Compare alternative implementations (A vs B) for functional, synthesis, timing, and coding-quality issues. Static educational review — no browser RTL compiler is run.</p>
          </div>
        </div>

        <div class="cdclab-tabs" role="tablist" aria-label="Filter review scenarios">
          ${CATEGORIES.map((c) => `<button type="button" class="cdclab-tab ${activeCat === c ? 'active' : ''}" data-rev-cat="${S.esc(c)}">${S.esc(c)}</button>`).join('')}
        </div>

        <div class="rev-list" role="tablist" aria-label="Review scenarios">
          ${list.map((s) => `
            <button type="button" class="eng-lab-pill ${s.id === sc.id ? 'active' : ''}" data-rev-id="${S.esc(s.id)}">
              ${doneSet.has(s.id) ? '✓ ' : ''}${S.esc(s.title)}
            </button>
          `).join('')}
        </div>

        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                <span class="badge badge-primary">${S.esc(sc.category)}</span>
                <span class="badge badge-neutral">${S.esc(sc.difficulty)}</span>
                ${doneSet.has(sc.id) ? '<span class="badge badge-emerald">Completed</span>' : ''}
              </div>
              <h2 style="margin:0;font-size:1.05rem">${S.esc(sc.title)}</h2>
              <p style="margin:4px 0 0;color:var(--text-2);font-size:0.85rem;line-height:1.45"><strong>Spec:</strong> ${S.esc(sc.spec)}</p>
            </div>
            <button type="button" class="btn btn-sm" id="revHintBtn">${showHint ? 'Hide Hint' : 'Show Hint'}</button>
          </div>

          ${showHint ? `<div class="rev-hint"><strong>Hint:</strong> ${S.esc(sc.hint)}</div>` : ''}

          <div class="rev-compare-grid">
            <div class="rev-pane">
              <div class="rev-pane-head">${S.esc(sc.labelA)}</div>
              <pre class="code-block" style="margin:0"><code>${S.esc(sc.codeA)}</code></pre>
            </div>
            <div class="rev-pane">
              <div class="rev-pane-head">${S.esc(sc.labelB)}</div>
              <pre class="code-block" style="margin:0"><code>${S.esc(sc.codeB)}</code></pre>
            </div>
          </div>

          <div class="eng-mcq-card">
            <div style="font-weight:700;font-size:0.9rem">${S.esc(sc.question)}</div>
            ${sc.options.map((opt, idx) => {
              let cls = 'eng-mcq-opt';
              if (checked) {
                if (idx === sc.correct) cls += ' correct';
                else if (idx === selectedOpt) cls += ' wrong';
              } else if (idx === selectedOpt) {
                cls += ' rev-opt-picked';
              }
              return `<button type="button" class="${cls}" data-rev-opt="${idx}"><strong>${String.fromCharCode(65 + idx)}.</strong> ${S.esc(opt)}</button>`;
            }).join('')}
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
              <button type="button" class="btn btn-primary btn-sm" id="revCheckBtn" ${selectedOpt === null ? 'disabled' : ''}>Check Review Finding</button>
              <button type="button" class="btn btn-sm" id="revRevealBtn">Reveal Full Breakdown</button>
            </div>
          </div>

          ${checked ? `
            <div class="panel" style="padding:12px 14px;background:var(--surface);border-left:4px solid ${isCorrect ? 'var(--emerald)' : 'var(--amber)'}">
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px">
                <span class="badge ${isCorrect ? 'badge-emerald' : 'badge-amber'}">${selectedOpt === null ? 'Review Breakdown' : (isCorrect ? 'Correct Finding' : 'Review Again')}</span>
                <strong style="font-size:0.9rem">${S.esc(sc.verdict)}</strong>
              </div>
              <p style="margin:0 0 10px;font-size:0.85rem;color:var(--text-2);line-height:1.5">${S.esc(sc.explain)}</p>
              <div class="data-table-wrap">
                <table class="data-table">
                  <thead><tr><th>Dimension</th><th>Implementation A</th><th>Implementation B</th></tr></thead>
                  <tbody>
                    ${sc.dims.map((d) => `
                      <tr>
                        <td><strong>${S.esc(d.dim)}</strong></td>
                        <td>${S.esc(d.a)}</td>
                        <td>${S.esc(d.b)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
              <div class="rev-pr-box">${S.esc(sc.prComment)}</div>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    mount.querySelectorAll('[data-rev-cat]').forEach((b) => {
      b.addEventListener('click', () => {
        activeCat = b.dataset.revCat;
        selectedOpt = null;
        checked = false;
        showHint = false;
        render(mount, opts);
      });
    });

    mount.querySelectorAll('[data-rev-id]').forEach((b) => {
      b.addEventListener('click', () => {
        activeId = b.dataset.revId;
        selectedOpt = null;
        checked = false;
        showHint = false;
        render(mount, opts);
      });
    });

    mount.querySelector('#revHintBtn').addEventListener('click', () => {
      showHint = !showHint;
      render(mount, opts);
    });

    mount.querySelectorAll('[data-rev-opt]').forEach((b) => {
      b.addEventListener('click', () => {
        if (checked) return;
        selectedOpt = Number(b.dataset.revOpt);
        render(mount, opts);
      });
    });

    mount.querySelector('#revCheckBtn').addEventListener('click', () => {
      if (selectedOpt === null) return;
      checked = true;
      if (selectedOpt === sc.correct && !doneSet.has(sc.id)) {
        labState.reviewsDone.push(sc.id);
        onSave();
      }
      render(mount, opts);
    });

    mount.querySelector('#revRevealBtn').addEventListener('click', () => {
      checked = true;
      render(mount, opts);
    });
  }

  return { SCENARIOS, CATEGORIES, getFiltered, render };
})();
