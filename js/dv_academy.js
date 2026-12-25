'use strict';
/**
 * PM.DvAcademy — Design Verification Academy (Academy Module #10)
 *
 * Structured multi-chapter academy covering:
 *   Ch 1: Verification Architecture: Drivers & Monitors (BEGINNER)
 *   Ch 2: Scoreboards, Reference Models & Checkers (INTERMEDIATE)
 *   Ch 3: Assertions (SVA) & Protocol Checking (INTERMEDIATE)
 *   Ch 4: Functional Coverage & Closure (ADVANCED)
 *   Ch 5: UVM Core Concepts & Objection Hygiene (EXPERT)
 *
 * Includes: inline SVG architecture & timing diagrams, separated DUT/RTL
 * & DV testbench examples, practical exercises, debug scenarios, interview Q&A,
 * 8 MCQs with explanations, and additive IndexedDB progress tracking
 * (state.labProgress.dvAcademyDone).
 *
 * Honesty note: Educational SystemVerilog/UVM templates & diagrams — not
 * executed inside a commercial simulator (VCS/Questa/Xcelium).
 */
window.PM = window.PM || {};

PM.DvAcademy = (function () {
  const S = PM.Sec;

  const CHAPTERS = [
    {
      id: 'dv_ch1',
      num: 1,
      title: 'Drivers, Monitors & Active/Passive Agents',
      difficulty: 'BEGINNER',
      summary: 'A clean testbench separates stimulus generation (sequencer/driver) from passive protocol observation (monitor) so components stay reusable across block and SoC levels.',
      details: [
        'Driver: converts transaction-level items (`seq_item`) from the sequencer into cycle-accurate pin toggles on the DUT via a `virtual interface` (ideally synchronized with a `clocking` block to avoid race conditions).',
        'Monitor: passively observes pin signals every clock edge, reconstructs complete transactions, and broadcasts them via an `analysis_port` — a monitor must NEVER drive DUT signals!',
        'Active agent (`UVM_ACTIVE`): instantiates sequencer + driver + monitor to drive an interface. Passive agent (`UVM_PASSIVE`): instantiates ONLY the monitor (ideal when reusing an IP agent inside a full SoC where another master drives the bus).',
        'Clocking blocks skew stimulus/sampling relative to the clock edge so testbench reads/writes never race with DUT `always_ff` updates.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 150" role="img" aria-label="UVM agent with sequencer, driver, monitor and DUT">
          <rect x="18" y="18" width="290" height="114" rx="9" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="163" y="36" text-anchor="middle" fill="var(--primary)" font-size="10.5" font-weight="800">Active Agent</text>
          <rect x="34" y="48" width="110" height="32" rx="5" fill="var(--surface-2)" stroke="var(--violet)"/>
          <text x="89" y="68" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Sequencer</text>
          <rect x="176" y="48" width="116" height="32" rx="5" fill="var(--surface-2)" stroke="var(--emerald)"/>
          <text x="234" y="68" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Driver (writes)</text>
          <rect x="176" y="90" width="116" height="32" rx="5" fill="var(--surface-2)" stroke="var(--amber)"/>
          <text x="234" y="110" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Monitor (reads)</text>
          <line x1="144" y1="64" x2="176" y2="64" stroke="var(--violet)" stroke-width="2"/>
          <rect x="344" y="46" width="90" height="68" rx="6" fill="var(--surface-2)" stroke="var(--text-2)"/>
          <text x="389" y="76" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Virtual IF</text>
          <text x="389" y="92" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Clocking blk</text>
          <line x1="292" y1="64" x2="344" y2="64" stroke="var(--emerald)" stroke-width="2"/>
          <line x1="344" y1="106" x2="292" y2="106" stroke="var(--amber)" stroke-width="2"/>
          <rect x="478" y="34" width="138" height="90" rx="9" fill="var(--surface)" stroke="var(--rose)" stroke-width="2"/>
          <text x="547" y="76" text-anchor="middle" fill="var(--rose)" font-size="11.5" font-weight="800">DUT (RTL)</text>
          <text x="547" y="94" text-anchor="middle" fill="var(--text-2)" font-size="9">Pins under test</text>
          <line x1="434" y1="80" x2="478" y2="80" stroke="var(--text)" stroke-width="2.2"/>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 94" role="img" aria-label="Driver vs monitor handshake sampling">
          <text x="14" y="30" fill="var(--text-2)" font-size="9.5" font-weight="700">CLK</text>
          <polyline points="65,36 120,36 120,16 240,16 240,36 360,36 360,16 480,16 480,36 600,36" fill="none" stroke="var(--primary)" stroke-width="2"/>
          <rect x="130" y="48" width="220" height="22" rx="4" fill="var(--emerald)" opacity="0.2" stroke="var(--emerald)"/>
          <text x="240" y="63" text-anchor="middle" fill="var(--emerald)" font-size="9" font-weight="700">Driver drives valid+data after edge</text>
          <circle cx="360" cy="59" r="5" fill="var(--amber)"/>
          <text x="448" y="63" fill="var(--amber)" font-size="9" font-weight="700">Monitor samples when valid &amp;&amp; ready</text>
          <text x="320" y="85" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Scoreboard &amp; coverage subscribe only to monitor's analysis_port</text>
        </svg>`,
      rtl:
`// Minimal valid/ready DUT channel (target of driver + monitor)
module stream_reg (
  input  logic       clk, rst_n,
  input  logic       in_valid,
  output logic       in_ready,
  input  logic [7:0] in_data,
  output logic       out_valid,
  input  logic       out_ready,
  output logic [7:0] out_data
);
  assign in_ready = !out_valid || out_ready;
  always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin out_valid <= 1'b0; out_data <= '0; end
    else if (in_ready) begin out_valid <= in_valid; out_data <= in_data; end
  end
endmodule`,
      tb:
`// Conceptual UVM-style driver & monitor run_phase loops
// Driver:
forever begin
  seq_item_port.get_next_item(req);
  vif.cb.valid <= 1'b1;
  vif.cb.data  <= req.data;
  do @(vif.cb); while (!vif.cb.ready);
  vif.cb.valid <= 1'b0;
  seq_item_port.item_done();
end

// Monitor (passive — NEVER writes vif!):
forever begin
  @(vif.cb);
  if (vif.cb.valid && vif.cb.ready) begin
    pkt = stream_item::type_id::create("pkt");
    pkt.data = vif.cb.data;
    ap.write(pkt); // Broadcast to scoreboard + coverage
  end
end`,
      exercise: 'Why should functional coverage subscribe to the **monitor\'s** `analysis_port` rather than the **driver\'s** sequencer items?',
      debug: 'Debug scenario: A test fails because the driver reports sending `8\'hA5`, yet the scoreboard sees `8\'h00`! Root cause: the driver checked `ready` one cycle too early without waiting for `valid && ready` on the clocking block, dropping the beat before the DUT accepted it.',
      interviews: [
        { q: 'Why do we configure an agent as `UVM_PASSIVE`?', a: 'When reusing an IP verification environment at full SoC level where real RTL drives the interface — keeping the monitor active checks protocol & coverage without fighting the RTL driver.' },
        { q: 'What problem does a SystemVerilog `clocking` block solve?', a: 'It enforces deterministic input sampling skew and output driving skew relative to a clock edge, eliminating delta-cycle testbench/DUT race conditions.' }
      ]
    },
    {
      id: 'dv_ch2',
      num: 2,
      title: 'Scoreboards, Reference Models & Checkers',
      difficulty: 'INTERMEDIATE',
      summary: 'A scoreboard proves functional correctness by comparing actual DUT outputs against an independent golden reference model.',
      details: [
        'Predictor / Reference Model: transforms observed input transactions into expected output transactions using high-level specification behavior (never copy-paste the RTL bugs!).',
        'In-order DUTs (e.g., single FIFO): match using a SystemVerilog queue (`exp_q.push_back` / `pop_front`).',
        'Out-of-order DUTs (e.g., AXI4 with multiple IDs): match using an associative array keyed by transaction ID (`exp_by_id[id]`).',
        'End-of-test drain check (`check_phase` / `report_phase`): verify zero unmatched expected transactions remain in scoreboard queues — catching silently dropped packets!'
      ],
      archSvg: `
        <svg viewBox="0 0 640 140" role="img" aria-label="Scoreboard receiving input and output monitor streams">
          <rect x="20" y="20" width="130" height="36" rx="6" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="85" y="42" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">In Monitor</text>
          <rect x="20" y="84" width="130" height="36" rx="6" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="85" y="106" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Out Monitor</text>
          <rect x="200" y="20" width="140" height="36" rx="6" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="2"/>
          <text x="270" y="42" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">Golden Predictor</text>
          <line x1="150" y1="38" x2="200" y2="38" stroke="var(--primary)" stroke-width="2"/>
          <rect x="394" y="28" width="224" height="84" rx="9" fill="var(--surface)" stroke="var(--violet)" stroke-width="2"/>
          <text x="506" y="54" text-anchor="middle" fill="var(--violet)" font-size="11" font-weight="800">Scoreboard Comparator</text>
          <text x="506" y="74" text-anchor="middle" fill="var(--text-2)" font-size="9">Expected Q / Map vs Actual</text>
          <text x="506" y="92" text-anchor="middle" fill="var(--rose)" font-size="9" font-weight="700">check_phase: Q.size() == 0!</text>
          <line x1="340" y1="38" x2="394" y2="54" stroke="var(--amber)" stroke-width="2"/>
          <line x1="150" y1="102" x2="394" y2="88" stroke="var(--emerald)" stroke-width="2"/>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 82" role="img" aria-label="In-order queue vs out-of-order associative match">
          <rect x="20" y="16" width="290" height="46" rx="6" fill="var(--surface)" stroke="var(--emerald)"/>
          <text x="165" y="36" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">In-Order: exp_q[$]</text>
          <text x="165" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">push_back(exp) / compare with pop_front()</text>
          <rect x="330" y="16" width="290" height="46" rx="6" fill="var(--surface)" stroke="var(--primary)"/>
          <text x="475" y="36" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">Out-of-Order: exp_map[id][$]</text>
          <text x="475" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Match oldest pending entry for matching ID</text>
        </svg>`,
      rtl:
`// Example DUT: simple synchronous FIFO (in-order data contract)
module sync_fifo_8 (
  input  logic       clk, rst_n,
  input  logic       wr_en, rd_en,
  input  logic [7:0] wr_data,
  output logic [7:0] rd_data,
  output logic       full, empty
);
  // Implementation stores up to 8 bytes in FIFO order
endmodule`,
      tb:
`// Conceptual scoreboard logic (SystemVerilog)
logic [7:0] exp_q[$];
function void write_in(logic [7:0] d);
  exp_q.push_back(d);
endfunction
function void write_out(logic [7:0] act);
  if (exp_q.size() == 0)
    $error("Unexpected output %0h — queue empty!", act);
  else begin
    logic [7:0] exp = exp_q.pop_front();
    if (act !== exp) $error("MISMATCH exp=%0h act=%0h", exp, act);
  end
endfunction
// Always check exp_q.size() == 0 at end of test!`,
      exercise: 'A test passes with zero `MISMATCH` errors, yet 3 packets were silently dropped by the DUT! Which single check in `check_phase` catches this immediately?',
      debug: 'Debug scenario: A scoreboard uses `exp_by_id[id] = pkt` (single slot per ID) on an AXI4 slave supporting 4 outstanding bursts with the SAME `ARID`. Root cause: the second request overwrote the first! Use a queue per ID: `pkt_t exp_by_id[int][$]`.',
      interviews: [
        { q: 'Why should you NEVER reuse RTL code inside your scoreboard predictor?', a: 'Copying RTL logic duplicates the exact same design bugs in the reference model, giving false passes!' },
        { q: 'Why is `!==` (case inequality) safer than `!=` in scoreboard comparisons?', a: '`!==` detects `X` and `Z` mismatches; `!=` evaluates to `X` (falsy in `if (act != exp)`) and can silently hide uninitialized `X` data!' }
      ]
    },
    {
      id: 'dv_ch3',
      num: 3,
      title: 'Assertions (SVA) & Protocol Checking',
      difficulty: 'INTERMEDIATE',
      summary: 'SystemVerilog Assertions (SVA) continuously check cycle-by-cycle temporal protocol rules right at the pin interface in both simulation and formal.',
      details: [
        'Immediate assertions (`assert (...)`) check combinational/procedural conditions instantly. Concurrent assertions (`assert property (@(posedge clk) ...)`) evaluate temporal sequences across clock edges using sampled values.',
        'Implication operators: overlapping `a |-> b` checks `b` in the SAME cycle `a` is true; non-overlapping `a |=> b` checks `b` in the NEXT cycle (`a |-> ##1 b`).',
        'Vacuous pass trap: if antecedent `a` is NEVER true during a test, `a |-> b` passes vacuously! Pair key assertions with `cover property (a)` to confirm stimulus actually exercised the rule.',
        'Always include `disable iff (!rst_n)` so assertions stay clean during active reset.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="Overlapping vs non-overlapping implication timing">
          <text x="14" y="28" fill="var(--text-2)" font-size="9.5" font-weight="700">CLK</text>
          <polyline points="65,34 120,34 120,14 230,14 230,34 340,34 340,14 450,14 450,34 590,34" fill="none" stroke="var(--primary)" stroke-width="2"/>
          <rect x="112" y="46" width="110" height="24" rx="4" fill="var(--amber)" opacity="0.22" stroke="var(--amber)"/>
          <text x="167" y="62" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">a=1 (Cycle N)</text>
          <line x1="120" y1="74" x2="120" y2="96" stroke="var(--emerald)" stroke-width="2"/>
          <text x="186" y="96" fill="var(--emerald)" font-size="9.5" font-weight="700">|-> b checked Cycle N</text>
          <line x1="340" y1="74" x2="340" y2="96" stroke="var(--violet)" stroke-width="2"/>
          <text x="412" y="96" fill="var(--violet)" font-size="9.5" font-weight="700">|=> b checked Cycle N+1</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 82" role="img" aria-label="SVA assert vs assume vs cover roles">
          <rect x="20" y="16" width="190" height="46" rx="6" fill="var(--surface)" stroke="var(--rose)"/>
          <text x="115" y="36" text-anchor="middle" fill="var(--rose)" font-size="10" font-weight="700">assert property</text>
          <text x="115" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Fail if DUT breaks rule</text>
          <rect x="225" y="16" width="190" height="46" rx="6" fill="var(--surface)" stroke="var(--amber)"/>
          <text x="320" y="36" text-anchor="middle" fill="var(--amber)" font-size="10" font-weight="700">assume property</text>
          <text x="320" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Constrain environment inputs</text>
          <rect x="430" y="16" width="190" height="46" rx="6" fill="var(--surface)" stroke="var(--emerald)"/>
          <text x="525" y="36" text-anchor="middle" fill="var(--emerald)" font-size="10" font-weight="700">cover property</text>
          <text x="525" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Confirm scenario actually occurred</text>
        </svg>`,
      rtl:
`// Typical protocol contract on AXI-style valid/ready channel
// Once valid is asserted and ready is LOW, valid & data MUST hold stable!
property p_valid_hold;
  @(posedge clk) disable iff (!rst_n)
  (valid && !ready) |=> (valid && $stable(data));
endproperty`,
      tb:
`// Bind assertions non-invasively without modifying DUT RTL!
assert_valid_hold: assert property (p_valid_hold)
  else $error("VALID/DATA dropped during backpressure!");

cover_backpressure: cover property (
  @(posedge clk) disable iff (!rst_n) (valid && !ready)
);`,
      exercise: 'Write a concurrent SVA property asserting that `req` must be followed by `ack` within 1 to 4 clock cycles (using `##[1:4]`).',
      debug: 'Debug scenario: An SVA check shows "100% PASS" across 500 regression tests, yet silicon drops data under backpressure! Root cause: `cover_backpressure` had **0 hits** — the random test never held `ready=0` while `valid=1`, so `p_valid_hold` passed vacuously!',
      interviews: [
        { q: 'What is the difference between `|->` and `|=>`?', a: '`|->` is overlapping implication (consequent starts on the same clock edge as antecedent match); `|=>` is non-overlapping (starts on the next clock edge, equivalent to `|-> ##1`).' },
        { q: 'How do you guard against vacuous assertion passes?', a: 'Track non-vacuous hit counts and add matching `cover property` statements for every critical antecedent condition.' }
      ]
    },
    {
      id: 'dv_ch4',
      num: 4,
      title: 'Functional Coverage & Closure',
      difficulty: 'ADVANCED',
      summary: 'Code coverage tells you which RTL lines executed; functional coverage tells you whether every required feature and corner case in the specification was truly tested.',
      details: [
        'Code Coverage (automatic from simulator): Line, Branch/Condition, Expression, Toggle, and FSM state/transition coverage. High code coverage does NOT guarantee missing features or unchecked corner cases are tested!',
        'Functional Coverage (manual from verification plan): `covergroup` + `coverpoint` bins (`bins`, `ignore_bins`, `illegal_bins`) + `cross` coverage between interacting parameters (e.g., `burst_type × burst_len × backpressure`).',
        'Closure loop: run constrained-random regression → inspect uncovered bins & cross holes → add targeted constraints or directed sequences → repeat until 100% verified bins + clean waivers.',
        'Use `illegal_bins` to flag prohibited states immediately as simulation errors!'
      ],
      archSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="Coverage closure feedback loop">
          <rect x="20" y="28" width="130" height="58" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="85" y="54" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Verif Plan</text>
          <text x="85" y="70" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Spec → Coverpoints</text>
          <line x1="150" y1="57" x2="180" y2="57" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="180" y="28" width="130" height="58" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="245" y="54" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Random Regress</text>
          <text x="245" y="70" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Seeds + Constraints</text>
          <line x1="310" y1="57" x2="340" y2="57" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="340" y="28" width="130" height="58" rx="7" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="405" y="54" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Hole Analysis</text>
          <text x="405" y="70" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Code + Func Cross</text>
          <line x1="470" y1="57" x2="500" y2="57" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="500" y="28" width="120" height="58" rx="7" fill="var(--surface)" stroke="var(--violet)" stroke-width="2"/>
          <text x="560" y="54" text-anchor="middle" fill="var(--violet)" font-size="10" font-weight="700">Sign-Off</text>
          <text x="560" y="70" text-anchor="middle" fill="var(--text-2)" font-size="8.5">100% / Waived</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 82" role="img" aria-label="Cross coverage matrix example">
          <rect x="40" y="14" width="160" height="50" rx="5" fill="var(--emerald)" opacity="0.24" stroke="var(--emerald)"/>
          <text x="120" y="43" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">INCR × Short (120 hits)</text>
          <rect x="220" y="14" width="160" height="50" rx="5" fill="var(--emerald)" opacity="0.24" stroke="var(--emerald)"/>
          <text x="300" y="43" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">INCR × Full (42 hits)</text>
          <rect x="400" y="14" width="200" height="50" rx="5" fill="var(--rose)" opacity="0.24" stroke="var(--rose)"/>
          <text x="500" y="43" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">WRAP × Backpressure (0 HOLE!)</text>
        </svg>`,
      rtl:
`// Verification tracks spec intent independently of DUT RTL!
// Always link every coverpoint back to a numbered requirement in the vPlan.`,
      tb:
`// Conceptual SystemVerilog functional covergroup
covergroup cg_axi_wr @(posedge clk);
  cp_burst: coverpoint burst_type {
    bins fixed = {2'b00};
    bins incr  = {2'b01};
    bins wrap  = {2'b10};
    illegal_bins rsvd = {2'b11};
  }
  cp_len: coverpoint awlen {
    bins single = {0};
    bins short_b = {[1:7]};
    bins long_b  = {[8:15]};
  }
  cx_burst_len: cross cp_burst, cp_len;
endgroup`,
      exercise: 'Suppose a design achieves 100% line and toggle coverage, yet only 62% functional cross coverage. Give one concrete bug scenario that could still be hiding!',
      debug: 'Debug scenario: `cx_burst_len` stays stuck at 91% even after 2,000 random seeds! Inspect the missing bin: `FIXED` bursts with `len == 15` (Wait — check protocol rules! Only valid combos belong in `cross`; exclude illegal combos with `ignore_bins` / `binsof ... intersect`!).',
      interviews: [
        { q: 'What is the difference between code coverage and functional coverage?', a: 'Code coverage measures which RTL statements/branches/toggles were executed (checks implementation). Functional coverage measures which specification scenarios/combinations occurred (checks requirements).' },
        { q: 'Can you have 100% functional coverage with only 70% code coverage?', a: 'Yes — that means either dead/unreachable RTL exists, or your verification plan forgot coverpoints for real implemented modes (e.g., error paths).' }
      ]
    },
    {
      id: 'dv_ch5',
      num: 5,
      title: 'UVM Core Concepts & Objection Hygiene',
      difficulty: 'EXPERT',
      summary: 'UVM standardizes scalable testbench architecture via factory overrides, phases, configuration DB, and objection-managed simulation endings.',
      details: [
        '`uvm_component` (env, agent, driver, monitor, scoreboard): permanent static hierarchy built once in `build_phase`, participates in phases. `uvm_object` (sequence, transaction): dynamic, created/garbage-collected throughout simulation.',
        'Phase ordering: `build_phase` executes **top-down** (env configures children before they build); `connect_phase` executes **bottom-up** (ports/exports wire safely after all components exist).',
        'Factory pattern (`type_id::create`): lets tests swap out a transaction or driver subclass cleanly via `set_type_override_by_type` without touching environment code!',
        'Objections: call `phase.raise_objection(this)` BEFORE starting a sequence and `drop_objection(this)` AFTER drain time — forgetting to drop hangs forever; dropping too early kills the test mid-packet!'
      ],
      archSvg: `
        <svg viewBox="0 0 640 130" role="img" aria-label="UVM phase execution order">
          <rect x="20" y="26" width="120" height="58" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="80" y="52" text-anchor="middle" fill="var(--primary)" font-size="10" font-weight="800">build_phase</text>
          <text x="80" y="70" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Top-Down</text>
          <line x1="140" y1="55" x2="176" y2="55" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="176" y="26" width="120" height="58" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="236" y="52" text-anchor="middle" fill="var(--emerald)" font-size="10" font-weight="800">connect_phase</text>
          <text x="236" y="70" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Bottom-Up</text>
          <line x1="296" y1="55" x2="332" y2="55" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="332" y="26" width="120" height="58" rx="7" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="392" y="52" text-anchor="middle" fill="var(--amber)" font-size="10" font-weight="800">run_phase</text>
          <text x="392" y="70" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Parallel / Time</text>
          <line x1="452" y1="55" x2="488" y2="55" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="488" y="26" width="130" height="58" rx="7" fill="var(--surface)" stroke="var(--violet)" stroke-width="2"/>
          <text x="553" y="52" text-anchor="middle" fill="var(--violet)" font-size="10" font-weight="800">check/report</text>
          <text x="553" y="70" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Zero-time cleanup</text>
          <text x="320" y="108" text-anchor="middle" fill="var(--text-2)" font-size="9">Always use type_id::create() instead of new() so factory overrides work cleanly</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 78" role="img" aria-label="Objection lifetime covering sequence and drain time">
          <rect x="40" y="22" width="520" height="28" rx="5" fill="var(--primary)" opacity="0.18" stroke="var(--primary)"/>
          <rect x="60" y="28" width="350" height="16" rx="3" fill="var(--emerald)"/>
          <text x="235" y="40" text-anchor="middle" fill="#0f172a" font-size="8.5" font-weight="800">Sequence Execution</text>
          <rect x="410" y="28" width="120" height="16" rx="3" fill="var(--amber)"/>
          <text x="470" y="40" text-anchor="middle" fill="#0f172a" font-size="8.5" font-weight="800">Drain Time</text>
          <text x="300" y="68" text-anchor="middle" fill="var(--text-2)" font-size="8.5">raise_objection → run sequence → wait drain → drop_objection</text>
        </svg>`,
      rtl:
`// Standard UVM test run_phase pattern (conceptual snippet)
// task run_phase(uvm_phase phase);
//   my_seq seq = my_seq::type_id::create("seq");
//   phase.raise_objection(this);
//   seq.start(env.agent.seqr);
//   #100ns; // Drain in-flight DUT responses
//   phase.drop_objection(this);
// endtask`,
      tb:
`// Good practice:
// - Prefer passing config objects via uvm_config_db (avoid huge per-field spam)
// - Always register classes with \`uvm_component_utils / \`uvm_object_utils
// - Keep objection raise/drop in the test (or top virtual sequence), NOT per-item!`,
      exercise: 'Why does calling `raise_objection` / `drop_objection` inside every single sequence item slow down large regressions and risk premature termination?',
      debug: 'Debug scenario: A UVM factory override `set_type_override_by_type(base_pkt::get_type(), err_pkt::get_type())` has NO effect at runtime! Root cause: the sequence called `new()` directly instead of `base_pkt::type_id::create("pkt")`.',
      interviews: [
        { q: 'Why does `build_phase` run top-down while `connect_phase` runs bottom-up?', a: 'Parents must exist and set config options before constructing children (`build_phase`). All child ports/exports must exist before parents wire them together (`connect_phase`).' },
        { q: '`uvm_component` vs `uvm_object`: when do you inherit from each?', a: 'Use `uvm_component` for static testbench structure with hierarchy/phases (driver, monitor, scoreboard). Use `uvm_object` for transient data/behavior (transactions, sequences, config objects).' }
      ]
    }
  ];

  const QUIZ = [
    { id: 'dvq1', diff: 'BEGINNER', q: 'Which UVM component passively observes DUT pins and broadcasts transactions?', opts: ['Driver', 'Sequencer', 'Monitor', 'Config DB'], ans: 2, exp: 'Monitors passively sample signals and publish reconstructed transactions via `analysis_port`.' },
    { id: 'dvq2', diff: 'BEGINNER', q: 'Which components exist inside a `UVM_PASSIVE` agent?', opts: ['Driver only', 'Monitor only', 'Sequencer + Driver', 'Scoreboard + Driver'], ans: 1, exp: 'Passive agents instantiate only the monitor so they never drive RTL pins.' },
    { id: 'dvq3', diff: 'INTERMEDIATE', q: 'Why is `!==` preferred over `!=` in a SystemVerilog scoreboard check?', opts: ['It runs faster', 'It detects `X`/`Z` mismatches instead of evaluating to unknown', 'It ignores MSB', 'It auto-waives errors'], ans: 1, exp: 'In 4-state logic, `1\'bx != 1\'b0` evaluates to `X` (treated false), hiding bugs!' },
    { id: 'dvq4', diff: 'INTERMEDIATE', q: 'What is a vacuous pass in SVA?', opts: ['A passing assertion whose antecedent never became true', 'A syntax error', 'A failed cover property', 'A reset glitch'], ans: 0, exp: 'If `a` never occurs, `a |-> b` passes trivially without ever checking `b`.' },
    { id: 'dvq5', diff: 'INTERMEDIATE', q: 'What does `a |=> b` mean in SVA?', opts: ['Check `b` same cycle as `a`', 'Check `b` on the next clock cycle after `a`', 'Check `a` before `b` combinational', 'Disable during reset'], ans: 1, exp: 'Non-overlapping implication `|=>` equals `|-> ##1`.' },
    { id: 'dvq6', diff: 'ADVANCED', q: 'Which coverage metric directly measures whether spec scenarios and parameter combinations were tested?', opts: ['Line coverage', 'Toggle coverage', 'Functional coverage (`covergroup`/`cross`)', 'Lint count'], ans: 2, exp: 'Functional coverage maps directly to requirements in the verification plan.' },
    { id: 'dvq7', diff: 'EXPERT', q: 'Why must objects be created with `type_id::create()` instead of `new()` in UVM?', opts: ['To avoid compile warnings', 'To enable UVM factory overrides cleanly', 'To make them synthesizable', 'To bypass `build_phase`'], ans: 1, exp: 'Calling `new()` directly bypasses the factory registry, breaking overrides.' },
    { id: 'dvq8', diff: 'EXPERT', q: 'In what order does UVM execute `build_phase` and `connect_phase`?', opts: ['Both bottom-up', '`build_phase` top-down, `connect_phase` bottom-up', 'Both random', '`build_phase` bottom-up, `connect_phase` top-down'], ans: 1, exp: 'Parents configure & construct children top-down; ports connect bottom-up.' }
  ];

  let viewTab = 'chapters';
  let chIdx = 0;
  let codeTab = 'tb';
  let qSel = {};
  let qGraded = false;

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    const onJumpTab = (opts && typeof opts.onJumpTab === 'function') ? opts.onJumpTab : () => {};
    if (!Array.isArray(labState.dvAcademyDone)) labState.dvAcademyDone = [];

    const doneSet = new Set(labState.dvAcademyDone);
    const markDone = (id) => {
      if (!doneSet.has(id)) {
        labState.dvAcademyDone.push(id);
        doneSet.add(id);
        onSave();
      }
    };

    let body = '';
    if (viewTab === 'chapters') {
      const ch = CHAPTERS[chIdx] || CHAPTERS[0];
      body = `
        <div class="rev-list" role="tablist" aria-label="DV chapters">
          ${CHAPTERS.map((c, i) => `<button type="button" class="eng-lab-pill ${i === chIdx ? 'active' : ''}" data-dva-ch="${i}">${doneSet.has(c.id) ? '✓ ' : ''}Ch ${c.num}: ${S.esc(c.title)}</button>`).join('')}
        </div>
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                <span class="badge badge-violet">Chapter ${ch.num}/${CHAPTERS.length}</span>
                <span class="badge badge-neutral">${S.esc(ch.difficulty)}</span>
              </div>
              <h3 style="margin:0;font-size:1.08rem">${S.esc(ch.title)}</h3>
              <p style="margin:4px 0 0;color:var(--text-2);font-size:0.86rem;line-height:1.5">${S.esc(ch.summary)}</p>
            </div>
            <button type="button" class="btn btn-sm ${doneSet.has(ch.id) ? 'btn-primary' : ''}" id="dvaMarkCh">${doneSet.has(ch.id) ? '✓ Completed' : 'Mark Chapter Done'}</button>
          </div>
          <ul style="margin:0;padding-left:18px;font-size:0.86rem;color:var(--text);line-height:1.55;display:flex;flex-direction:column;gap:5px">
            ${ch.details.map((d) => `<li>${S.esc(d)}</li>`).join('')}
          </ul>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Architecture Diagram</div>
            <div class="eng-svg-box">${ch.archSvg}</div>
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Concept / Timing Diagram</div>
            <div class="eng-svg-box">${ch.waveSvg}</div>
          </div>
          <div>
            <div class="eng-code-tabs">
              <button type="button" class="cdclab-tab ${codeTab === 'tb' ? 'active' : ''}" data-dva-code="tb">Testbench / UVM / SVA</button>
              <button type="button" class="cdclab-tab ${codeTab === 'rtl' ? 'active' : ''}" data-dva-code="rtl">DUT / Companion Spec</button>
            </div>
            <pre class="code-block" style="margin:0"><code>${S.esc(codeTab === 'tb' ? ch.tb : ch.rtl)}</code></pre>
          </div>
          <div class="panel" style="padding:12px;background:var(--surface);border-left:3px solid var(--violet)">
            <div style="font-size:0.85rem;line-height:1.5"><strong>Practical Exercise:</strong> ${S.esc(ch.exercise)}</div>
          </div>
          <div class="panel" style="padding:12px;background:var(--surface);border-left:3px solid var(--amber)">
            <div style="font-size:0.85rem;line-height:1.5"><strong>${S.esc(ch.debug)}</strong></div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);text-transform:uppercase">Interview Questions</div>
            ${ch.interviews.map((iv) => `
              <details class="eng-faq-item">
                <summary>${S.esc(iv.q)}</summary>
                <p>${S.esc(iv.a)}</p>
              </details>
            `).join('')}
          </div>
        </div>
      `;
    } else if (viewTab === 'quiz') {
      const score = QUIZ.filter((q) => qSel[q.id] === q.ans).length;
      body = `
        <div style="display:flex;flex-direction:column;gap:10px">
          ${QUIZ.map((q, i) => `
            <div class="eng-mcq-card">
              <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge badge-neutral mono">Q${i + 1}/${QUIZ.length}</span><span class="badge badge-violet">${S.esc(q.diff)}</span></div>
              <div style="font-weight:700;font-size:0.88rem">${S.esc(q.q)}</div>
              ${q.opts.map((opt, oi) => {
                let cls = 'eng-mcq-opt';
                if (qGraded) {
                  if (oi === q.ans) cls += ' correct';
                  else if (qSel[q.id] === oi) cls += ' wrong';
                } else if (qSel[q.id] === oi) {
                  cls += ' rev-opt-picked';
                }
                return `<button type="button" class="${cls}" data-dva-q="${S.esc(q.id)}" data-dva-o="${oi}"><strong>${String.fromCharCode(65 + oi)}.</strong> ${S.esc(opt)}</button>`;
              }).join('')}
              ${qGraded ? `<div style="font-size:0.82rem;color:var(--text-2);padding-top:4px"><strong>Explanation:</strong> ${S.esc(q.exp)}</div>` : ''}
            </div>
          `).join('')}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="dvaGradeBtn">Grade DV Quiz</button>
            <button type="button" class="btn btn-sm" id="dvaResetQ">Reset</button>
            ${qGraded ? `<span class="badge ${score >= 6 ? 'badge-emerald' : 'badge-amber'} mono">Score: ${score}/${QUIZ.length}</span>` : ''}
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="dvaOpenUvm">Open Interactive UVM Lab →</button>
            <button type="button" class="btn btn-sm" id="dvaOpenSva">Open SVA Evaluator Lab →</button>
          </div>
          <div class="lab-honesty-note"><strong>Honesty Note:</strong> Conceptual SystemVerilog/UVM templates only — compile and execute in an actual IEEE 1800 simulator (Verilator/VCS/Questa/Xcelium) for real regressions.</div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">Academy #10</span>
              <span class="badge badge-neutral mono">${doneSet.size}/${CHAPTERS.length + 1} completed</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.22rem">Design Verification (DV) Academy</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Drivers, monitors, scoreboards, SVA assertions, functional coverage closure, and UVM architecture.</p>
          </div>
        </div>
        <div class="cdclab-tabs" role="tablist" aria-label="DV Academy views">
          <button type="button" class="cdclab-tab ${viewTab === 'chapters' ? 'active' : ''}" data-dva-v="chapters">Chapters (5)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'quiz' ? 'active' : ''}" data-dva-v="quiz">${doneSet.has('dv_quiz') ? '✓ ' : ''}Mastery Quiz (8)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'ref' ? 'active' : ''}" data-dva-v="ref">Labs &amp; Links</button>
        </div>
        ${body}
      </div>
    `;

    mount.querySelectorAll('[data-dva-v]').forEach((b) => {
      b.addEventListener('click', () => { viewTab = b.dataset.dvaV; render(mount, opts); });
    });
    if (viewTab === 'chapters') {
      mount.querySelectorAll('[data-dva-ch]').forEach((b) => {
        b.addEventListener('click', () => { chIdx = Number(b.dataset.dvaCh); codeTab = 'tb'; render(mount, opts); });
      });
      mount.querySelectorAll('[data-dva-code]').forEach((b) => {
        b.addEventListener('click', () => { codeTab = b.dataset.dvaCode; render(mount, opts); });
      });
      mount.querySelector('#dvaMarkCh').addEventListener('click', () => {
        markDone(CHAPTERS[chIdx].id);
        render(mount, opts);
      });
    } else if (viewTab === 'quiz') {
      mount.querySelectorAll('[data-dva-q]').forEach((b) => {
        b.addEventListener('click', () => {
          if (qGraded) return;
          qSel[b.dataset.dvaQ] = Number(b.dataset.dvaO);
          render(mount, opts);
        });
      });
      mount.querySelector('#dvaGradeBtn').addEventListener('click', () => {
        qGraded = true;
        if (QUIZ.filter((q) => qSel[q.id] === q.ans).length >= 6) markDone('dv_quiz');
        render(mount, opts);
      });
      mount.querySelector('#dvaResetQ').addEventListener('click', () => {
        qSel = {}; qGraded = false; render(mount, opts);
      });
    } else {
      const b1 = mount.querySelector('#dvaOpenUvm');
      if (b1) b1.addEventListener('click', () => onJumpTab('uvm'));
      const b2 = mount.querySelector('#dvaOpenSva');
      if (b2) b2.addEventListener('click', () => onJumpTab('sva'));
    }
  }

  return { CHAPTERS, QUIZ, render };
})();
