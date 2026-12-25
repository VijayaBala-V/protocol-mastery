'use strict';
/**
 * PM.StaAcademy — Static Timing Analysis Academy (Academy Module #7)
 *
 * Structured multi-chapter academy covering:
 *   Ch 1: Timing Paths & STA Fundamentals (BEGINNER)
 *   Ch 2: Setup & Hold Equations (INTERMEDIATE)
 *   Ch 3: Slack, WNS, TNS & Critical Paths (INTERMEDIATE)
 *   Ch 4: Clock Skew, Jitter & Uncertainty (ADVANCED)
 *   Ch 5: Constraints, Exceptions & Sign-Off (EXPERT)
 *
 * Includes: detailed explanations, inline SVG architecture & timing diagrams,
 * separated synthesizable RTL & testbench examples, practical exercises,
 * debugging scenarios, interview Q&A, 8 MCQs with explanations, and additive
 * IndexedDB completion tracking (state.labProgress.staAcademyDone).
 *
 * Honesty note: Educational reference & conceptual diagrams using standard
 * generic SDC syntax — not verified commercial STA sign-off results.
 */
window.PM = window.PM || {};

PM.StaAcademy = (function () {
  const S = PM.Sec;

  const CHAPTERS = [
    {
      id: 'sta_ch1',
      num: 1,
      title: 'Timing Paths & STA Fundamentals',
      difficulty: 'BEGINNER',
      summary: 'Every synchronous design decomposes into four canonical startpoint-to-endpoint timing paths analyzed statically without input vectors.',
      details: [
        'Static Timing Analysis (STA) checks every possible combinational path between sequential elements and ports across worst-case (max/late) and best-case (min/early) corners — unlike dynamic simulation, it does not depend on stimulus coverage.',
        'The four canonical paths are: (1) Reg → Reg (clock pin of launch FF to D pin of capture FF), (2) In → Reg (input port with external delay to D pin), (3) Reg → Out (launch FF clock pin to output port with external delay), and (4) In → Out (pure combinational feedthrough).',
        'Timing arcs define propagation delay from input pin to output pin of a cell or net. Unateness describes polarity: positive unate (buffer/AND/OR), negative unate (inverter/NAND/NOR), and non-unate (XOR/clocked mux where output direction depends on another input).',
        'Cell delays are looked up in liberty (NLDM/CCS) tables indexed by input transition (slew) and output capacitive load (C_load). Higher fanout or longer wire increases C_load, slowing both the cell and downstream slew.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 185" role="img" aria-label="Four canonical STA timing paths">
          <rect x="14" y="34" width="66" height="32" rx="6" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="47" y="54" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">IN Port</text>
          <rect x="150" y="24" width="84" height="52" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="192" y="48" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="700">Launch FF</text>
          <text x="192" y="64" text-anchor="middle" fill="var(--text-2)" font-size="9">Q (CK→Q)</text>
          <rect x="278" y="30" width="84" height="40" rx="6" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="1.8"/>
          <text x="320" y="54" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Comb Cloud</text>
          <rect x="406" y="24" width="84" height="52" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="448" y="48" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="700">Capture FF</text>
          <text x="448" y="64" text-anchor="middle" fill="var(--text-2)" font-size="9">D (Setup/Hold)</text>
          <rect x="556" y="34" width="70" height="32" rx="6" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="591" y="54" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">OUT Port</text>
          <line x1="80" y1="50" x2="150" y2="50" stroke="var(--primary)" stroke-width="2.2"/>
          <text x="115" y="42" text-anchor="middle" fill="var(--primary)" font-size="9" font-weight="700">In→Reg</text>
          <line x1="234" y1="50" x2="278" y2="50" stroke="var(--emerald)" stroke-width="2.2"/>
          <line x1="362" y1="50" x2="406" y2="50" stroke="var(--emerald)" stroke-width="2.2"/>
          <text x="320" y="20" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">Path 1: Reg → Reg (Internal Core)</text>
          <line x1="490" y1="50" x2="556" y2="50" stroke="var(--primary)" stroke-width="2.2"/>
          <text x="523" y="42" text-anchor="middle" fill="var(--primary)" font-size="9" font-weight="700">Reg→Out</text>
          <path d="M 47 66 L 47 148 L 591 148 L 591 66" fill="none" stroke="var(--rose)" stroke-width="2" stroke-dasharray="5 4"/>
          <rect x="242" y="135" width="156" height="24" rx="5" fill="var(--surface)" stroke="var(--rose)" stroke-width="1.4"/>
          <text x="320" y="151" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">Path 4: In → Out (Feedthrough)</text>
          <text x="320" y="106" text-anchor="middle" fill="var(--text-2)" font-size="9.5">Startpoints: FF clock pin or input port • Endpoints: FF D pin or output port</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="Launch and capture clock edges">
          <text x="16" y="34" fill="var(--text-2)" font-size="10" font-weight="700">CLK</text>
          <polyline points="60,42 100,42 100,18 220,18 220,42 360,42 360,18 480,18 480,42 610,42" fill="none" stroke="var(--primary)" stroke-width="2.2"/>
          <text x="100" y="12" text-anchor="middle" fill="var(--emerald)" font-size="9" font-weight="700">Launch (0 ns)</text>
          <text x="360" y="12" text-anchor="middle" fill="var(--amber)" font-size="9" font-weight="700">Capture (T_clk)</text>
          <text x="16" y="76" fill="var(--text-2)" font-size="10" font-weight="700">D_cap</text>
          <rect x="150" y="60" width="165" height="22" rx="4" fill="var(--surface-2)" stroke="var(--emerald)" stroke-width="1.6"/>
          <text x="232" y="75" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">T_cq + T_comb settles</text>
          <rect x="330" y="56" width="52" height="30" rx="3" fill="var(--rose)" opacity="0.22" stroke="var(--rose)" stroke-width="1.4"/>
          <text x="356" y="102" text-anchor="middle" fill="var(--rose)" font-size="9" font-weight="700">Setup | Hold window</text>
        </svg>`,
      rtl:
`// Synthesizable Reg -> Reg pipeline stage
module sta_pipe_stage (
  input  logic       clk,
  input  logic       rst_n,
  input  logic [7:0] a_in,
  input  logic [7:0] b_in,
  output logic [8:0] sum_q
);
  logic [7:0] a_q, b_q;
  always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      a_q   <= '0;
      b_q   <= '0;
      sum_q <= '0;
    end else begin
      a_q   <= a_in;            // In -> Reg path
      b_q   <= b_in;            // In -> Reg path
      sum_q <= a_q + b_q;       // Reg -> Reg path (adder cloud)
    end
  end
endmodule`,
      tb:
`// Conceptual testbench stimulus (dynamic sim != STA sign-off)
module tb_sta_pipe;
  logic clk = 0, rst_n = 0;
  logic [7:0] a_in = 0, b_in = 0;
  logic [8:0] sum_q;
  always #2.5 clk = ~clk; // 200 MHz conceptual clock
  sta_pipe_stage dut (.*);
  initial begin
    repeat (2) @(posedge clk);
    rst_n = 1;
    a_in = 8'd12; b_in = 8'd30;
    repeat (3) @(posedge clk);
    assert (sum_q == 9'd42) else $error("Unexpected sum_q=%0d", sum_q);
    $finish;
  end
endmodule`,
      exercise: 'Classify every path in `sta_pipe_stage` into In→Reg, Reg→Reg, or Reg→Out. If `sum_q` directly feeds an external chip pad without another flop, which constraint bounds its output timing?',
      debug: 'Debug scenario: STA reports zero Reg→Reg paths inside a newly added submodule. Root cause check: (1) Were `always_ff` clocks left unconstrained (`create_clock` missing)? (2) Were all flops optimized away due to constant/unconnected outputs? (3) Was a `set_false_path` accidentally applied broadly?',
      interviews: [
        { q: 'Why does STA run without test vectors, and what is its main limitation?', a: 'STA propagates arrival/required times topologically across every path, guaranteeing exhaustive coverage. Its limitation is false paths (logically unreachable combinations) and lack of functional correctness checking.' },
        { q: 'What is a non-unate timing arc?', a: 'An arc where a rising input can cause either a rising or falling output depending on another input — classic example: an XOR gate or a 2:1 clock mux.' }
      ]
    },
    {
      id: 'sta_ch2',
      num: 2,
      title: 'Setup & Hold Equations',
      difficulty: 'INTERMEDIATE',
      summary: 'Setup checks the slowest (max/late) arrival against the NEXT clock edge; Hold checks the fastest (min/early) arrival against the SAME clock edge.',
      details: [
        'Setup Equation (single-cycle, positive skew = capture delayed relative to launch): T_cq_max + T_comb_max + T_su ≤ T_clk + T_skew − T_unc_su.',
        'Hold Equation (same launching edge): T_cq_min + T_comb_min ≥ T_h + T_skew + T_unc_h.',
        'Key asymmetry: Clock period (T_clk) appears ONLY in setup! Slowing the clock frequency fixes setup violations, but NEVER fixes hold violations — hold fails right after a clock edge regardless of frequency.',
        'Positive clock skew (T_cap > T_launch) helps setup by giving the data more time to arrive, but hurts hold because the next data can overwrite the capture flop sooner.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 160" role="img" aria-label="Setup late and hold early path equation map">
          <rect x="20" y="20" width="286" height="120" rx="8" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="163" y="44" text-anchor="middle" fill="var(--amber)" font-size="11.5" font-weight="800">SETUP CHECK (Max / Late)</text>
          <text x="163" y="70" text-anchor="middle" fill="var(--text)" font-size="10.5" font-family="monospace">AT = T_launch + T_cq_max + T_comb_max</text>
          <text x="163" y="92" text-anchor="middle" fill="var(--text)" font-size="10.5" font-family="monospace">RT = T_cap + T_clk − T_su − T_unc</text>
          <text x="163" y="118" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="700">Fix: Shrink comb, lower F, +skew</text>
          <rect x="334" y="20" width="286" height="120" rx="8" fill="var(--surface)" stroke="var(--rose)" stroke-width="2"/>
          <text x="477" y="44" text-anchor="middle" fill="var(--rose)" font-size="11.5" font-weight="800">HOLD CHECK (Min / Early)</text>
          <text x="477" y="70" text-anchor="middle" fill="var(--text)" font-size="10.5" font-family="monospace">AT = T_launch + T_cq_min + T_comb_min</text>
          <text x="477" y="92" text-anchor="middle" fill="var(--text)" font-size="10.5" font-family="monospace">RT = T_cap + T_h + T_unc</text>
          <text x="477" y="118" text-anchor="middle" fill="var(--primary)" font-size="10.5" font-weight="700">Fix: Add delay buf, −skew (NOT T_clk!)</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="Setup vs hold check windows">
          <text x="16" y="34" fill="var(--text-2)" font-size="10" font-weight="700">CLK</text>
          <polyline points="60,42 120,42 120,18 240,18 240,42 400,42 400,18 520,18 520,42 610,42" fill="none" stroke="var(--primary)" stroke-width="2.2"/>
          <line x1="120" y1="12" x2="120" y2="96" stroke="var(--rose)" stroke-dasharray="3 3" stroke-width="1.6"/>
          <text x="168" y="88" fill="var(--rose)" font-size="9.5" font-weight="700">Hold check (same edge)</text>
          <line x1="400" y1="12" x2="400" y2="96" stroke="var(--amber)" stroke-dasharray="3 3" stroke-width="1.6"/>
          <text x="458" y="88" fill="var(--amber)" font-size="9.5" font-weight="700">Setup check (next edge)</text>
          <rect x="120" y="54" width="24" height="18" fill="var(--rose)" opacity="0.28"/>
          <rect x="372" y="54" width="28" height="18" fill="var(--amber)" opacity="0.28"/>
        </svg>`,
      rtl:
`// Typical hold-sensitive back-to-back flop chain
module hold_risk_shift (
  input  logic clk,
  input  logic d_in,
  output logic d_out
);
  logic s1_q;
  always_ff @(posedge clk) begin
    s1_q  <= d_in;
    d_out <= s1_q; // Very small T_comb_min -> check hold!
  end
endmodule`,
      tb:
`// Zero-delay RTL sim CANNOT detect silicon hold violations!
// Hold checks require SDF back-annotated gate-level sim or STA.
module tb_hold_note;
  logic clk = 0, d_in = 0, d_out;
  always #10 clk = ~clk;
  hold_risk_shift dut (.*);
  initial begin
    #12 d_in = 1;
    repeat (3) @(posedge clk);
    $finish;
  end
endmodule`,
      exercise: 'Compute setup and hold slack for: T_clk = 2.5 ns, T_cq = [0.15, 0.30] ns, T_comb = [0.08, 1.85] ns, T_su = 0.15 ns, T_h = 0.10 ns, T_skew = +0.20 ns, T_unc = 0.05 ns. Then verify your answer inside the STA & SDC Lab!',
      debug: 'Debug scenario: A chip fails in silicon at 50 MHz (huge T_clk) even though it ran cleanly at 100 MHz before a metal ECO. Why? Hold failure! Lowering clock frequency never fixes a hold violation — inspect `T_comb_min`, clock skew, and fast-corner voltage/temp.',
      interviews: [
        { q: 'Can you fix a hold violation by slowing down the clock?', a: 'No. Single-cycle hold compares fast data launched on edge N against the same capture edge N. T_clk cancels out of the hold equation.' },
        { q: 'Why are setup checked at slow/high-temp/low-V and hold checked at fast/low-temp/high-V?', a: 'Worst-case setup needs maximum delay (slow corner: SS, low V, high T). Worst-case hold needs minimum delay (fast corner: FF, high V, low T).' }
      ]
    },
    {
      id: 'sta_ch3',
      num: 3,
      title: 'Slack, WNS, TNS & Critical Paths',
      difficulty: 'INTERMEDIATE',
      summary: 'Slack quantifies timing margin at every endpoint. WNS measures the single worst failure; TNS aggregates total closure debt across all failing endpoints.',
      details: [
        'Arrival Time (AT) is the time a signal actually reaches an endpoint. Required Time (RT) is the latest (setup) or earliest (hold) time allowed by the clock and library checks.',
        'Setup Slack = RT_late − AT_late. Hold Slack = AT_early − RT_early. Positive slack = PASS; zero = borderline; negative = VIOLATION.',
        'WNS (Worst Negative Slack) is the single most negative slack in a design (determines achievable Fmax: T_min ≈ T_clk − WNS).',
        'TNS (Total Negative Slack) sums slack over ALL failing endpoints, and FEP counts how many endpoints fail. Fixing 1 path improves WNS only if no parallel path has equal negative slack; TNS exposes how widespread the closure work really is.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 155" role="img" aria-label="Slack distribution bar chart illustrating WNS and TNS">
          <line x1="60" y1="78" x2="600" y2="78" stroke="var(--text-2)" stroke-width="1.5"/>
          <text x="28" y="82" fill="var(--text-2)" font-size="9.5" font-weight="700">0 ns</text>
          <rect x="95" y="78" width="46" height="54" rx="3" fill="var(--rose)"/>
          <text x="118" y="145" text-anchor="middle" fill="var(--rose)" font-size="9" font-weight="700">−0.32</text>
          <rect x="175" y="78" width="46" height="32" rx="3" fill="var(--rose)" opacity="0.8"/>
          <text x="198" y="123" text-anchor="middle" fill="var(--rose)" font-size="9">−0.19</text>
          <rect x="255" y="78" width="46" height="14" rx="3" fill="var(--amber)"/>
          <text x="278" y="105" text-anchor="middle" fill="var(--amber)" font-size="9">−0.08</text>
          <rect x="335" y="48" width="46" height="30" rx="3" fill="var(--emerald)"/>
          <text x="358" y="42" text-anchor="middle" fill="var(--emerald)" font-size="9">+0.18</text>
          <rect x="415" y="34" width="46" height="44" rx="3" fill="var(--emerald)"/>
          <text x="438" y="28" text-anchor="middle" fill="var(--emerald)" font-size="9">+0.26</text>
          <text x="530" y="46" fill="var(--text)" font-size="10.5" font-weight="700">WNS = −0.32 ns</text>
          <text x="530" y="64" fill="var(--text)" font-size="10.5" font-weight="700">TNS = −0.59 ns</text>
          <text x="530" y="82" fill="var(--text-2)" font-size="10">FEP = 3 endpoints</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 90" role="img" aria-label="Pipeline rebalancing cuts critical path">
          <rect x="20" y="22" width="260" height="40" rx="6" fill="var(--rose)" opacity="0.18" stroke="var(--rose)" stroke-width="1.8"/>
          <text x="150" y="46" text-anchor="middle" fill="var(--rose)" font-size="10" font-weight="700">Before: 1 deep stage (3.2 ns, WNS −0.7)</text>
          <rect x="340" y="22" width="130" height="40" rx="6" fill="var(--emerald)" opacity="0.18" stroke="var(--emerald)" stroke-width="1.8"/>
          <text x="405" y="46" text-anchor="middle" fill="var(--emerald)" font-size="10" font-weight="700">Stage 1 (1.6 ns)</text>
          <rect x="488" y="22" width="130" height="40" rx="6" fill="var(--emerald)" opacity="0.18" stroke="var(--emerald)" stroke-width="1.8"/>
          <text x="553" y="46" text-anchor="middle" fill="var(--emerald)" font-size="10" font-weight="700">Stage 2 (1.6 ns)</text>
        </svg>`,
      rtl:
`// Pipelining a critical multiply-add path to recover WNS
module mac_pipelined (
  input  logic        clk,
  input  logic [15:0] x, y, acc_in,
  output logic [31:0] mac_q
);
  logic [31:0] prod_q;
  always_ff @(posedge clk) begin
    prod_q <= x * y;            // Stage 1: multiply
    mac_q  <= prod_q + acc_in;  // Stage 2: add
  end
endmodule`,
      tb:
`// Conceptual latency check: pipelining adds 1 clock cycle of latency
module tb_mac_pipe;
  logic clk = 0;
  logic [15:0] x = 4, y = 5, acc_in = 10;
  logic [31:0] mac_q;
  always #2 clk = ~clk;
  mac_pipelined dut (.*);
  initial begin
    repeat (3) @(posedge clk);
    assert (mac_q == 32'd30) else $error("Got %0d", mac_q);
    $finish;
  end
endmodule`,
      exercise: 'A block runs at T_clk = 2.0 ns (500 MHz) with WNS = −0.5 ns. Estimate its actual maximum achievable frequency (Fmax) before fixing the path.',
      debug: 'Debug scenario: After optimizing the worst path from −0.40 ns to +0.05 ns, WNS only moved to −0.39 ns! Why? A "wall of timing" — hundreds of parallel failing paths sit just behind the top path. Check TNS and FEP, not just WNS.',
      interviews: [
        { q: 'Why do timing engineers track both WNS and TNS?', a: 'WNS tells you how far Fmax misses target on the worst path; TNS measures total negative slack across all failing endpoints so you know whether the problem is one isolated bottleneck or systemic.' },
        { q: 'If logic depth exceeds budget, what RTL changes recover the most slack?', a: 'Pipelining (inserting a flop stage), retiming, breaking wide muxes/adders, registering control signals early, and removing redundant logic levels.' }
      ]
    },
    {
      id: 'sta_ch4',
      num: 4,
      title: 'Clock Skew, Jitter & Uncertainty',
      difficulty: 'ADVANCED',
      summary: 'Real clocks deviate in both space (skew) and time (jitter). Clock uncertainty bundles jitter plus margin into setup and hold checks.',
      details: [
        'Clock Skew (spatial): T_skew = T_capture_latency − T_launch_latency. Positive skew helps setup and hurts hold; negative skew hurts setup and helps hold.',
        'Clock Jitter (temporal): cycle-to-cycle or period variation of clock edges caused by PLL/supply noise. Period jitter shrinks the effective window between two consecutive edges, hurting setup.',
        'Same-edge single-cycle hold is NOT affected by PLL cycle-to-cycle jitter (launch and capture share the same physical clock edge), though engineers still include a smaller hold uncertainty for OCV, crosstalk, and modeling margin.',
        'Clock Latency divides into Source Latency (PLL/oscillator to chip clock port) and Network Latency (clock port through CTS buffers to FF CK pin).'
      ],
      archSvg: `
        <svg viewBox="0 0 640 150" role="img" aria-label="Clock source latency, network latency, skew and jitter">
          <rect x="18" y="54" width="76" height="36" rx="6" fill="var(--surface)" stroke="var(--violet)" stroke-width="2"/>
          <text x="56" y="76" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">PLL / Osc</text>
          <line x1="94" y1="72" x2="220" y2="72" stroke="var(--violet)" stroke-width="2.6"/>
          <text x="157" y="60" text-anchor="middle" fill="var(--violet)" font-size="9.5" font-weight="700">Source Latency</text>
          <rect x="220" y="54" width="78" height="36" rx="6" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="259" y="76" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">CLK Port</text>
          <polyline points="298,72 340,36 470,36" fill="none" stroke="var(--emerald)" stroke-width="2.2"/>
          <polyline points="298,72 340,108 470,108" fill="none" stroke="var(--amber)" stroke-width="2.2"/>
          <text x="405" y="26" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">Network Lat L</text>
          <text x="405" y="128" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">Network Lat C (Skew = C − L)</text>
          <rect x="470" y="18" width="120" height="34" rx="6" fill="var(--surface)" stroke="var(--emerald)" stroke-width="1.8"/>
          <text x="530" y="39" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Launch FF</text>
          <rect x="470" y="92" width="120" height="34" rx="6" fill="var(--surface)" stroke="var(--amber)" stroke-width="1.8"/>
          <text x="530" y="113" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Capture FF</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 100" role="img" aria-label="Jitter uncertainty band around clock edge">
          <text x="16" y="42" fill="var(--text-2)" font-size="10" font-weight="700">CLK</text>
          <polyline points="60,52 140,52 140,22 300,22 300,52 460,52 460,22 610,22" fill="none" stroke="var(--primary)" stroke-width="2.2"/>
          <rect x="442" y="14" width="36" height="46" rx="3" fill="var(--rose)" opacity="0.22" stroke="var(--rose)" stroke-dasharray="3 2"/>
          <text x="460" y="80" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">±Jitter / Uncertainty Band</text>
        </svg>`,
      rtl:
`// Half-cycle path (posedge -> negedge): duty-cycle jitter eats slack!
module half_cycle_reg (
  input  logic clk,
  input  logic d_in,
  output logic q_neg
);
  logic q_pos;
  always_ff @(posedge clk) q_pos <= d_in;
  always_ff @(negedge clk) q_neg <= q_pos; // Budget ≈ T_clk/2 - jitter
endmodule`,
      tb:
`// Conceptual half-cycle simulation check
module tb_half_cycle;
  logic clk = 0, d_in = 1, q_neg;
  always #5 clk = ~clk;
  half_cycle_reg dut (.*);
  initial begin
    #18;
    $display("q_neg=%b (conceptual zero-delay check only)", q_neg);
    $finish;
  end
endmodule`,
      exercise: 'Why does duty-cycle distortion (DCD) hurt a posedge→negedge half-cycle path even though it does not shrink a full posedge→posedge period?',
      debug: 'Debug scenario: Pre-CTS STA used `set_clock_uncertainty 0.25` (including estimated skew). After CTS completes, engineers forget to remove the pre-CTS skew estimate from `set_clock_uncertainty` — causing over-constrained hold/setup! Separate pre-CTS skew from post-CTS jitter.',
      interviews: [
        { q: 'Why does clock jitter usually NOT impact single-cycle same-edge hold checks?', a: 'Because both launch and capture occur on the same physical clock edge of the PLL output; jitter moves both together.' },
        { q: 'What is the difference between clock source latency and network latency?', a: 'Source latency is delay from the clock origin to the block/chip clock port; network latency is delay from that port through the clock tree to the flop CK pin.' }
      ]
    },
    {
      id: 'sta_ch5',
      num: 5,
      title: 'Constraints, Exceptions & Sign-Off',
      difficulty: 'EXPERT',
      summary: 'Accurate standard SDC constraints teach STA what clocks exist, how external interfaces behave, and which paths are true timing exceptions.',
      details: [
        'Primary clocks (`create_clock`) anchor every timing path. Derived clocks (`create_generated_clock`) preserve exact phase/latency tracking through dividers and clock muxes.',
        'I/O constraints (`set_input_delay` / `set_output_delay`) model off-chip launch and capture flip-flops relative to a virtual or physical clock.',
        'Multicycle paths (`set_multicycle_path`) MUST normally pair `-setup N` with `-hold (N − 1)`! Forgetting `-hold` shifts the hold check forward by (N−1) cycles, creating massive bogus or missed hold fixes.',
        'Use `set_clock_groups -asynchronous` ONLY after verifying real CDC synchronizers exist. Never slap `set_false_path` on a real failing synchronous path just to make a timing report turn green!'
      ],
      archSvg: `
        <svg viewBox="0 0 640 135" role="img" aria-label="Multicycle setup and hold edge movement">
          <text x="16" y="34" fill="var(--text-2)" font-size="10" font-weight="700">CLK</text>
          <polyline points="55,44 100,44 100,18 180,18 180,44 260,44 260,18 340,18 340,44 420,44 420,18 500,18 500,44 610,44" fill="none" stroke="var(--primary)" stroke-width="2.2"/>
          <text x="100" y="62" text-anchor="middle" fill="var(--emerald)" font-size="9" font-weight="700">Launch (0)</text>
          <text x="260" y="62" text-anchor="middle" fill="var(--text-2)" font-size="9">Edge 1</text>
          <text x="420" y="62" text-anchor="middle" fill="var(--amber)" font-size="9" font-weight="700">Edge 2 (MCP-2 SU)</text>
          <text x="100" y="102" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">Hold (-hold 1 moves back to Launch 0)</text>
          <line x1="100" y1="70" x2="100" y2="88" stroke="var(--rose)" stroke-width="2"/>
          <line x1="420" y1="70" x2="420" y2="88" stroke="var(--amber)" stroke-width="2"/>
          <path d="M 100 79 L 420 79" stroke="var(--amber)" stroke-width="1.8" stroke-dasharray="4 3"/>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 85" role="img" aria-label="Standard SDC generic example flow">
          <rect x="18" y="16" width="138" height="48" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="1.8"/>
          <text x="87" y="44" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">create_clock</text>
          <rect x="174" y="16" width="138" height="48" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="1.8"/>
          <text x="243" y="44" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">I/O Delays</text>
          <rect x="330" y="16" width="138" height="48" rx="7" fill="var(--surface)" stroke="var(--amber)" stroke-width="1.8"/>
          <text x="399" y="44" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">MCP / Exceptions</text>
          <rect x="486" y="16" width="138" height="48" rx="7" fill="var(--surface)" stroke="var(--rose)" stroke-width="1.8"/>
          <text x="555" y="44" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Unconstrained Check</text>
        </svg>`,
      rtl:
`// Standard generic SDC snippet (illustrative only)
create_clock -name sys_clk -period 4.0 [get_ports clk]
create_generated_clock -name div2_clk -source [get_ports clk] \\
  -divide_by 2 [get_pins u_div/q]

# External I/O budgets (replace with real board/SoC spec!)
set_input_delay  -clock sys_clk -max 0.8 [get_ports data_in*]
set_output_delay -clock sys_clk -max 0.7 [get_ports data_out*]

# 2-cycle enabled datapath MUST pair -setup 2 with -hold 1
set_multicycle_path 2 -setup -from [get_cells u_src*] -to [get_cells u_dst*]
set_multicycle_path 1 -hold  -from [get_cells u_src*] -to [get_cells u_dst*]`,
      tb:
`// Companion RTL enable rule for MCP = 2:
// Capture FF MUST sample only every 2nd cycle (en_every2)!
always_ff @(posedge clk) begin
  if (en_every2)
    dst_q <= slow_comb_result;
end`,
      exercise: 'A designer writes `set_multicycle_path 3 -setup` without `-hold`. Which clock edges are checked for setup and hold?',
      debug: 'Debug scenario: STA is "100% clean" yet silicon fails randomly at clock-domain crossings. Audit `set_clock_groups` and `set_false_path` — someone waived an unsynchronized bus assuming it was "quasi-static" without CDC verification!',
      interviews: [
        { q: 'Why must `-setup N` almost always be paired with `-hold (N - 1)` in multicycle constraints?', a: 'Setting `-setup N` moves the default hold edge forward to `N - 1` (relative to launch 0), which would require the data to stay slow for nearly a whole extra cycle unless `-hold (N - 1)` shifts it back to edge 0.' },
        { q: 'What is the danger of overusing `set_false_path`?', a: 'It silently hides real timing violations from STA. Every false path must be justified structurally and verified by CDC or formal/functional checks.' }
      ]
    }
  ];

  const QUIZ = [
    { id: 'stq1', diff: 'BEGINNER', q: 'Which of the four canonical paths starts at an input port and ends at a flip-flop D pin?', opts: ['Reg → Reg', 'In → Reg', 'Reg → Out', 'In → Out'], ans: 1, exp: 'Input port (with `set_input_delay`) to FF D pin is an `In → Reg` path.' },
    { id: 'stq2', diff: 'INTERMEDIATE', q: 'Which timing violation can NEVER be fixed by lowering the clock frequency?', opts: ['Reg→Reg setup', 'Reg→Out setup', 'Single-cycle hold', 'In→Reg setup'], ans: 2, exp: 'Single-cycle hold compares fast data against the same clock edge; `T_clk` cancels out.' },
    { id: 'stq3', diff: 'INTERMEDIATE', q: 'If `AT_late = 3.1 ns` and `RT_late = 2.8 ns`, what is the setup slack?', opts: ['+0.3 ns (PASS)', '−0.3 ns (VIOLATION)', '+5.9 ns', '0.0 ns'], ans: 1, exp: 'Setup slack = `RT_late − AT_late = 2.8 − 3.1 = −0.3 ns` (fails by 300 ps).' },
    { id: 'stq4', diff: 'INTERMEDIATE', q: 'With `T_clk = 4.0 ns` and `WNS = −1.0 ns`, roughly what period is needed to meet setup?', opts: ['3.0 ns', '4.0 ns', '5.0 ns', '2.0 ns'], ans: 2, exp: 'Minimum period ≈ `T_clk − WNS = 4.0 − (−1.0) = 5.0 ns` (200 MHz).' },
    { id: 'stq5', diff: 'ADVANCED', q: 'With `T_skew = T_capture − T_launch`, how does positive skew affect setup and hold?', opts: ['Hurts setup, helps hold', 'Helps setup, hurts hold', 'Helps both', 'Hurts both'], ans: 1, exp: 'Delayed capture gives data more time before the next edge (helps setup) and makes same-edge overwrite easier (hurts hold).' },
    { id: 'stq6', diff: 'ADVANCED', q: 'Why does PLL period jitter hurt setup more directly than same-edge single-cycle hold?', opts: ['Period jitter moves consecutive edges closer, while same-edge hold shares one edge.', 'Hold ignores clocks.', 'Setup ignores uncertainty.', 'Jitter only impacts outputs.'], ans: 0, exp: 'Setup spans launch edge N to capture edge N+1 (affected by period jitter); same-edge hold launches and captures on edge N.' },
    { id: 'stq7', diff: 'EXPERT', q: 'When applying `set_multicycle_path 3 -setup`, which `-hold` value moves the hold check back to launch edge 0?', opts: ['-hold 0', '-hold 1', '-hold 2', '-hold 3'], ans: 2, exp: 'Rule for standard same-clock MCP: `-hold (N − 1) = 3 − 1 = 2`.' },
    { id: 'stq8', diff: 'EXPERT', q: 'What distinguishes TNS from WNS?', opts: ['TNS counts only passing endpoints', 'WNS is the single worst negative slack; TNS sums negative slack across all failing endpoints', 'TNS measures clock frequency in MHz', 'They are identical'], ans: 1, exp: 'WNS isolates the single worst bottleneck; TNS aggregates closure debt across every failing endpoint (FEP).' }
  ];

  let viewTab = 'chapters'; // chapters | quiz | ref
  let chIdx = 0;
  let codeTab = 'rtl'; // rtl | tb
  let qSel = {};
  let qGraded = false;

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    const onJumpTab = (opts && typeof opts.onJumpTab === 'function') ? opts.onJumpTab : () => {};
    if (!Array.isArray(labState.staAcademyDone)) labState.staAcademyDone = [];

    const doneSet = new Set(labState.staAcademyDone);
    const markDone = (id) => {
      if (!doneSet.has(id)) {
        labState.staAcademyDone.push(id);
        doneSet.add(id);
        onSave();
      }
    };

    let body = '';
    if (viewTab === 'chapters') {
      const ch = CHAPTERS[chIdx] || CHAPTERS[0];
      body = `
        <div class="rev-list" role="tablist" aria-label="STA chapters">
          ${CHAPTERS.map((c, i) => `<button type="button" class="eng-lab-pill ${i === chIdx ? 'active' : ''}" data-staa-ch="${i}">${doneSet.has(c.id) ? '✓ ' : ''}Ch ${c.num}: ${S.esc(c.title)}</button>`).join('')}
        </div>

        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                <span class="badge badge-primary">Chapter ${ch.num}/${CHAPTERS.length}</span>
                <span class="badge badge-neutral">${S.esc(ch.difficulty)}</span>
              </div>
              <h3 style="margin:0;font-size:1.08rem">${S.esc(ch.title)}</h3>
              <p style="margin:4px 0 0;color:var(--text-2);font-size:0.86rem;line-height:1.5">${S.esc(ch.summary)}</p>
            </div>
            <button type="button" class="btn btn-sm ${doneSet.has(ch.id) ? 'btn-primary' : ''}" id="staaMarkCh">${doneSet.has(ch.id) ? '✓ Completed' : 'Mark Chapter Done'}</button>
          </div>

          <ul style="margin:0;padding-left:18px;font-size:0.86rem;color:var(--text);line-height:1.55;display:flex;flex-direction:column;gap:5px">
            ${ch.details.map((d) => `<li>${S.esc(d)}</li>`).join('')}
          </ul>

          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Architecture Diagram</div>
            <div class="eng-svg-box">${ch.archSvg}</div>
          </div>

          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Timing Diagram (Conceptual)</div>
            <div class="eng-svg-box">${ch.waveSvg}</div>
          </div>

          <div>
            <div class="eng-code-tabs">
              <button type="button" class="cdclab-tab ${codeTab === 'rtl' ? 'active' : ''}" data-staa-code="rtl">Synthesizable RTL / SDC</button>
              <button type="button" class="cdclab-tab ${codeTab === 'tb' ? 'active' : ''}" data-staa-code="tb">Testbench / Companion Note</button>
            </div>
            <pre class="code-block" style="margin:0"><code>${S.esc(codeTab === 'rtl' ? ch.rtl : ch.tb)}</code></pre>
          </div>

          <div class="panel" style="padding:12px;background:var(--surface);border-left:3px solid var(--primary)">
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
              <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge badge-neutral mono">Q${i + 1}/${QUIZ.length}</span><span class="badge badge-primary">${S.esc(q.diff)}</span></div>
              <div style="font-weight:700;font-size:0.88rem">${S.esc(q.q)}</div>
              ${q.opts.map((opt, oi) => {
                let cls = 'eng-mcq-opt';
                if (qGraded) {
                  if (oi === q.ans) cls += ' correct';
                  else if (qSel[q.id] === oi) cls += ' wrong';
                } else if (qSel[q.id] === oi) {
                  cls += ' rev-opt-picked';
                }
                return `<button type="button" class="${cls}" data-staa-q="${S.esc(q.id)}" data-staa-o="${oi}"><strong>${String.fromCharCode(65 + oi)}.</strong> ${S.esc(opt)}</button>`;
              }).join('')}
              ${qGraded ? `<div style="font-size:0.82rem;color:var(--text-2);padding-top:4px"><strong>Explanation:</strong> ${S.esc(q.exp)}</div>` : ''}
            </div>
          `).join('')}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="staaGradeBtn">Grade STA Quiz</button>
            <button type="button" class="btn btn-sm" id="staaResetQ">Reset</button>
            ${qGraded ? `<span class="badge ${score >= 6 ? 'badge-emerald' : 'badge-amber'} mono">Score: ${score}/${QUIZ.length}</span>` : ''}
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div class="data-table-wrap">
            <table class="data-table">
              <thead><tr><th>Formula / Metric</th><th>Expression (T_skew = T_cap − T_launch)</th></tr></thead>
              <tbody>
                <tr><td><strong>Setup Slack</strong></td><td class="mono">(T_clk + T_skew − T_su − T_unc_su) − (T_cq_max + T_comb_max)</td></tr>
                <tr><td><strong>Hold Slack</strong></td><td class="mono">(T_cq_min + T_comb_min) − (T_h + T_skew + T_unc_h)</td></tr>
                <tr><td><strong>Fmax Estimate</strong></td><td class="mono">1000 / (T_clk_ns − WNS_ns) MHz</td></tr>
                <tr><td><strong>MCP Same-Clock Pair</strong></td><td class="mono">-setup N  paired with  -hold (N − 1)</td></tr>
              </tbody>
            </table>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="staaOpenCalc">Open Interactive STA Calculator →</button>
            <button type="button" class="btn btn-sm" id="staaOpenPd">Open PD Academy (CTS/ECO/SI/IR) →</button>
          </div>
          <div class="lab-honesty-note"><strong>Honesty Note:</strong> All equations, RTL snippets, and standard SDC templates are conceptual educational references — they do not replace verified commercial STA sign-off tools.</div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Academy #7</span>
              <span class="badge badge-emerald mono">${doneSet.size}/${CHAPTERS.length + 1} completed</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.22rem">Static Timing Analysis (STA) Academy</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Structured chapters covering timing paths, setup/hold equations, WNS/TNS slack, skew/jitter/uncertainty, and generic SDC constraints.</p>
          </div>
        </div>
        <div class="cdclab-tabs" role="tablist" aria-label="STA Academy views">
          <button type="button" class="cdclab-tab ${viewTab === 'chapters' ? 'active' : ''}" data-staa-v="chapters">Chapters (5)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'quiz' ? 'active' : ''}" data-staa-v="quiz">${doneSet.has('sta_quiz') ? '✓ ' : ''}Mastery Quiz (8)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'ref' ? 'active' : ''}" data-staa-v="ref">Equations &amp; Links</button>
        </div>
        ${body}
      </div>
    `;

    mount.querySelectorAll('[data-staa-v]').forEach((b) => {
      b.addEventListener('click', () => { viewTab = b.dataset.staaV; render(mount, opts); });
    });
    if (viewTab === 'chapters') {
      mount.querySelectorAll('[data-staa-ch]').forEach((b) => {
        b.addEventListener('click', () => { chIdx = Number(b.dataset.staaCh); codeTab = 'rtl'; render(mount, opts); });
      });
      mount.querySelectorAll('[data-staa-code]').forEach((b) => {
        b.addEventListener('click', () => { codeTab = b.dataset.staaCode; render(mount, opts); });
      });
      mount.querySelector('#staaMarkCh').addEventListener('click', () => {
        markDone(CHAPTERS[chIdx].id);
        render(mount, opts);
      });
    } else if (viewTab === 'quiz') {
      mount.querySelectorAll('[data-staa-q]').forEach((b) => {
        b.addEventListener('click', () => {
          if (qGraded) return;
          qSel[b.dataset.staaQ] = Number(b.dataset.staaO);
          render(mount, opts);
        });
      });
      mount.querySelector('#staaGradeBtn').addEventListener('click', () => {
        qGraded = true;
        if (QUIZ.filter((q) => qSel[q.id] === q.ans).length >= 6) markDone('sta_quiz');
        render(mount, opts);
      });
      mount.querySelector('#staaResetQ').addEventListener('click', () => {
        qSel = {}; qGraded = false; render(mount, opts);
      });
    } else {
      const b1 = mount.querySelector('#staaOpenCalc');
      if (b1) b1.addEventListener('click', () => onJumpTab('sta'));
      const b2 = mount.querySelector('#staaOpenPd');
      if (b2) b2.addEventListener('click', () => onJumpTab('pd'));
    }
  }

  return { CHAPTERS, QUIZ, render };
})();
