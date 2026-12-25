'use strict';
/**
 * PM.LpAcademy — Low Power RTL Academy (Academy Module #8)
 *
 * Structured multi-chapter academy covering:
 *   Ch 1: Dynamic/Leakage Power & Clock Gating (ICG) (BEGINNER)
 *   Ch 2: Power Gating & Power Domains (INTERMEDIATE)
 *   Ch 3: Isolation Cells (ISO) & Clamp Strategy (INTERMEDIATE)
 *   Ch 4: State Retention Flip-Flops (SRFF) (ADVANCED)
 *   Ch 5: IEEE 1801 / UPF Concepts & Sign-Off (EXPERT)
 *
 * Includes: inline SVG architecture & timing diagrams, separated synthesizable
 * RTL & testbench/UPF snippets, practical exercises, debug scenarios, interview
 * Q&A, 8 MCQs with explanations, and additive IndexedDB progress tracking
 * (state.labProgress.lpAcademyDone).
 *
 * Honesty note: Educational conceptual reference using standard IEEE 1801 / UPF
 * terminology — not verified commercial low-power sign-off simulation.
 */
window.PM = window.PM || {};

PM.LpAcademy = (function () {
  const S = PM.Sec;

  const CHAPTERS = [
    {
      id: 'lp_ch1',
      num: 1,
      title: 'Dynamic Power & Clock Gating (ICG)',
      difficulty: 'BEGINNER',
      summary: 'The clock tree switches every single cycle — gating idle register banks cuts dynamic power dramatically without altering functional behavior.',
      details: [
        'Total CMOS power: P_total = α·C·V²·f (dynamic switching) + V·I_leak (static leakage) + P_sc (short-circuit). Reducing switching activity α via clock gating is usually the highest-ROI RTL optimization.',
        'NEVER gate clocks with raw combinational logic (`assign gclk = clk & en`)! If `en` glitches or changes while `clk` is high, narrow runt pulses propagate to flip-flops and violate pulse-width/setup rules.',
        'An Integrated Clock Gating (ICG) cell puts a negative-level-sensitive latch before the AND gate: `en` is sampled only while `clk == 0`, held stable while `clk == 1`, producing a clean glitch-free gated clock.',
        'Always include a `test_en` (scan enable) OR-override so DFT scan shift can toggle every flop regardless of functional enable state.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 155" role="img" aria-label="Latch-based ICG cell architecture">
          <rect x="24" y="28" width="90" height="34" rx="6" fill="var(--surface)" stroke="var(--primary)" stroke-width="1.8"/>
          <text x="69" y="49" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">en (func)</text>
          <rect x="24" y="88" width="90" height="34" rx="6" fill="var(--surface)" stroke="var(--violet)" stroke-width="1.8"/>
          <text x="69" y="109" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">test_en</text>
          <rect x="160" y="46" width="84" height="50" rx="7" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="2"/>
          <text x="202" y="75" text-anchor="middle" fill="var(--amber)" font-size="11" font-weight="800">OR</text>
          <rect x="290" y="42" width="118" height="64" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="349" y="68" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">Neg-Level Latch</text>
          <text x="349" y="86" text-anchor="middle" fill="var(--text-2)" font-size="9">Transparent on clk=0</text>
          <rect x="456" y="46" width="80" height="60" rx="7" fill="var(--surface-2)" stroke="var(--primary)" stroke-width="2"/>
          <text x="496" y="80" text-anchor="middle" fill="var(--primary)" font-size="11.5" font-weight="800">AND</text>
          <line x1="114" y1="45" x2="160" y2="62" stroke="var(--primary)" stroke-width="2"/>
          <line x1="114" y1="105" x2="160" y2="82" stroke="var(--violet)" stroke-width="2"/>
          <line x1="244" y1="71" x2="290" y2="71" stroke="var(--text)" stroke-width="2"/>
          <line x1="408" y1="71" x2="456" y2="71" stroke="var(--emerald)" stroke-width="2"/>
          <line x1="349" y1="130" x2="349" y2="106" stroke="var(--amber)" stroke-width="2"/>
          <polyline points="290,130 496,130 496,106" fill="none" stroke="var(--amber)" stroke-width="2"/>
          <text x="415" y="145" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">clk (raw)</text>
          <line x1="536" y1="76" x2="610" y2="76" stroke="var(--emerald)" stroke-width="2.6"/>
          <text x="580" y="64" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="700">gclk</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="ICG glitch-free timing vs raw AND">
          <text x="16" y="28" fill="var(--text-2)" font-size="10" font-weight="700">clk</text>
          <polyline points="60,34 110,34 110,14 210,14 210,34 310,34 310,14 410,14 410,34 510,34 510,14 600,14" fill="none" stroke="var(--primary)" stroke-width="2"/>
          <text x="16" y="60" fill="var(--text-2)" font-size="10" font-weight="700">en</text>
          <polyline points="60,66 150,66 150,46 185,46 185,66 260,66 260,46 470,46 470,66 600,66" fill="none" stroke="var(--amber)" stroke-width="2"/>
          <text x="16" y="96" fill="var(--emerald)" font-size="10" font-weight="700">gclk</text>
          <polyline points="60,102 310,102 310,82 410,82 410,102 600,102" fill="none" stroke="var(--emerald)" stroke-width="2.2"/>
          <text x="168" y="42" text-anchor="middle" fill="var(--rose)" font-size="8.5" font-weight="700">Glitch ignored!</text>
        </svg>`,
      rtl:
`// Behavioral model of a standard latch-based ICG cell
// (In silicon flows, instantiate foundry ICG macro or let synthesis infer it)
module icg_cell_model (
  input  logic clk,
  input  logic en,
  input  logic test_en,
  output logic gclk
);
  logic en_lat;
  always_latch begin
    if (!clk) en_lat = en || test_en;
  end
  assign gclk = clk && en_lat;
endmodule

// Synthesis-friendly inferred clock gating pattern
always_ff @(posedge clk) begin
  if (blk_en) data_q <= data_d; // Tools infer ICG across wide bank
end`,
      tb:
`// Conceptual testbench verifying mid-high enable glitch is blocked
module tb_icg;
  logic clk = 0, en = 0, test_en = 0, gclk;
  always #5 clk = ~clk;
  icg_cell_model dut (.*);
  initial begin
    #12 en = 1; #1 en = 0; // Glitch while clk==1 -> gclk stays 0!
    #10 en = 1;            // Valid assert while clk==0
    repeat (2) @(posedge clk);
    $finish;
  end
endmodule`,
      exercise: 'A 64-bit register bank toggles `en` only 10% of cycles. Explain why writing `if (en) q <= d;` lets synthesis infer a single shared ICG instead of 64 feedback muxes, saving both clock-tree and flop power.',
      debug: 'Debug scenario: A design passes RTL simulation, yet post-route DFT scan coverage drops to 40% after adding manual ICG cells. Root cause: `test_en` was tied to `1\'b0` instead of `scan_en`, starving downstream flops of shift clocks during scan mode!',
      interviews: [
        { q: 'Why does a clock-gating cell use a negative-level latch instead of a flip-flop?', a: 'A latch stays transparent throughout the low phase (`clk==0`) so `en` can arrive up to the rising edge (minus latch setup) and avoids an extra cycle of enable latency.' },
        { q: 'What is the trade-off of gating tiny 1- or 2-bit registers?', a: 'The ICG cell itself consumes area and clock power. Typically tools set a minimum bit-width threshold (e.g., 4–8 flops) before inserting a dedicated ICG.' }
      ]
    },
    {
      id: 'lp_ch2',
      num: 2,
      title: 'Power Gating & Power Domains',
      difficulty: 'INTERMEDIATE',
      summary: 'Power gating disconnects supply rails to idle blocks via sleep transistors, eliminating static leakage current during deep sleep states.',
      details: [
        'Clock gating stops dynamic switching, NOT static leakage (`V·I_leak`). As process nodes shrink, leakage dominates standby battery drain — power gating shuts off `VDD` (header PMOS) or `VSS` (footer NMOS) completely.',
        'Header switches (PMOS between global `VDD` and virtual `VVDD`) are widely used because they preserve a clean shared ground (`VSS`) for signal integrity; footer switches (NMOS) offer higher drive per area for the same resistance.',
        'Inrush current hazard: turning on thousands of sleep transistors simultaneously causes massive `di/dt` droop on the global `VDD` grid, corrupting always-on logic! Stage turn-on using daisy-chained trickle switches followed by main switches.',
        'A Power Management Unit (PMU) waits for `pwr_ack` feedback (daisy-chained through the switch array) before advancing the wake-up sequence.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 165" role="img" aria-label="Power gating header switch and virtual VDD domain">
          <rect x="20" y="16" width="600" height="22" rx="4" fill="var(--amber)"/>
          <text x="320" y="31" text-anchor="middle" fill="#0f172a" font-size="11" font-weight="800">Always-On Supply (VDD_AON)</text>
          <rect x="44" y="64" width="160" height="72" rx="8" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="124" y="96" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="800">PD_AON</text>
          <text x="124" y="114" text-anchor="middle" fill="var(--text-2)" font-size="9">PMU, wake logic, timers</text>
          <line x1="124" y1="38" x2="124" y2="64" stroke="var(--amber)" stroke-width="3"/>
          <rect x="315" y="48" width="180" height="28" rx="6" fill="var(--surface-2)" stroke="var(--rose)" stroke-width="2"/>
          <text x="405" y="66" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="800">Header Switch (PMOS) + Ack</text>
          <line x1="405" y1="38" x2="405" y2="48" stroke="var(--amber)" stroke-width="3"/>
          <line x1="405" y1="76" x2="405" y2="92" stroke="var(--rose)" stroke-width="3" stroke-dasharray="4 3"/>
          <rect x="285" y="92" width="290" height="52" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="430" y="116" text-anchor="middle" fill="var(--primary)" font-size="11" font-weight="800">PD_SW (Switchable — VVDD)</text>
          <text x="430" y="132" text-anchor="middle" fill="var(--text-2)" font-size="9">High-leakage datapath / accelerator</text>
          <line x1="204" y1="100" x2="285" y2="100" stroke="var(--text-2)" stroke-width="1.6"/>
          <text x="245" y="92" text-anchor="middle" fill="var(--text-2)" font-size="8.5">pwr_en_n</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="Power-down and staggered power-up timing sequence">
          <text x="14" y="30" fill="var(--text-2)" font-size="9.5" font-weight="700">clk_en</text>
          <polyline points="70,18 140,18 140,34 450,34 450,18 600,18" fill="none" stroke="var(--primary)" stroke-width="2"/>
          <text x="14" y="60" fill="var(--text-2)" font-size="9.5" font-weight="700">iso_en</text>
          <polyline points="70,66 180,66 180,48 510,48 510,66 600,66" fill="none" stroke="var(--amber)" stroke-width="2"/>
          <text x="14" y="90" fill="var(--text-2)" font-size="9.5" font-weight="700">pwr_on</text>
          <polyline points="70,78 240,78 240,96 360,96 360,78 600,78" fill="none" stroke="var(--emerald)" stroke-width="2"/>
          <text x="300" y="112" text-anchor="middle" fill="var(--text-2)" font-size="9">Safe sleep window (ISO asserted while VVDD is OFF)</text>
        </svg>`,
      rtl:
`// Conceptual PMU FSM ordering (NOT a silicon analog switch)
typedef enum logic [2:0] {
  ON, GATE_CLK, ISO_ON, SAVE_ST, PWR_OFF, PWR_WAIT, REST_ST, ISO_OFF
} pmu_st_e;

// Key safety invariants:
//   Power-down: GATE_CLK -> ISO_ON -> SAVE_ST -> PWR_OFF
//   Power-up:   PWR_WAIT (wait ack) -> REST_ST -> ISO_OFF -> ON`,
      tb:
`// Conceptual assertion guarding illegal power-off without isolation
property p_iso_before_pwroff;
  @(posedge clk_aon) $fell(pwr_on) |-> iso_en;
endproperty
// Note: use in formal/PA simulation with real UPF intent.`,
      exercise: 'Why must a power-gating PMU itself live in `PD_AON`, and what happens if `iso_en` is released before `pwr_ack` indicates `VVDD` has fully settled?',
      debug: 'Debug scenario: Turning on a large GPU core causes an unrelated always-on watchdog timer to reset! Root cause: missing trickle-switch staging created a huge inrush current spike that drooped global `VDD_AON` below brownout threshold.',
      interviews: [
        { q: 'Header vs footer power switches: what is the main difference?', a: 'Header switches gate `VDD` with PMOS (keeping a single clean `VSS` ground plane); footer switches gate `VSS` with NMOS (higher drive efficiency, smaller area, floating virtual ground).' },
        { q: 'How do you prevent excessive inrush current during power-up?', a: 'Use staged/daisy-chained sleep switches (weak trickle transistors first to pre-charge `VVDD`, then strong main switches once voltage rises).' }
      ]
    },
    {
      id: 'lp_ch3',
      num: 3,
      title: 'Isolation Cells (ISO) & Clamp Strategy',
      difficulty: 'INTERMEDIATE',
      summary: 'When a domain powers down, its outputs float to unknown (`X`) voltage. Isolation cells clamp those crossings to deterministic safe logic levels.',
      details: [
        'Without isolation, a floating mid-rail output entering an always-on CMOS gate turns BOTH PMOS and NMOS partially on, burning continuous crowbar/short-circuit current and corrupting `PD_AON` state machines.',
        'Clamp-0 (AND-style) is used for active-high requests/valid flags (`req -> 0`, `valid -> 0`). Clamp-1 (OR-style) is used for active-low control signals (`rst_n -> 1`, `ack_n -> 1`, `cs_n -> 1`).',
        'Latch isolation holds the last valid value prior to sleep — higher area, used only when downstream logic requires continuity across brief sleep cycles.',
        'Placement rule: Isolation cells must be powered by an **always-on supply** (typically placed on the `PD_AON` side or using dual-rail ISO cells inside `PD_SW` with an always-on secondary rail).'
      ],
      archSvg: `
        <svg viewBox="0 0 640 140" role="img" aria-label="Isolation clamp cell between PD_SW and PD_AON">
          <rect x="20" y="28" width="160" height="80" rx="8" fill="var(--surface)" stroke="var(--rose)" stroke-width="2" stroke-dasharray="5 3"/>
          <text x="100" y="64" text-anchor="middle" fill="var(--rose)" font-size="11" font-weight="800">PD_SW (OFF → X)</text>
          <text x="100" y="84" text-anchor="middle" fill="var(--text-2)" font-size="9">sig_sw floating</text>
          <line x1="180" y1="68" x2="255" y2="68" stroke="var(--rose)" stroke-width="2.4"/>
          <rect x="255" y="34" width="135" height="68" rx="8" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="2.2"/>
          <text x="322" y="62" text-anchor="middle" fill="var(--amber)" font-size="11" font-weight="800">ISO Cell (AON)</text>
          <text x="322" y="80" text-anchor="middle" fill="var(--text-2)" font-size="9">Clamp 0 (AND) / 1 (OR)</text>
          <line x1="322" y1="126" x2="322" y2="102" stroke="var(--emerald)" stroke-width="2"/>
          <text x="322" y="136" text-anchor="middle" fill="var(--emerald)" font-size="9" font-weight="700">iso_en (from PD_AON)</text>
          <line x1="390" y1="68" x2="465" y2="68" stroke="var(--emerald)" stroke-width="2.4"/>
          <rect x="465" y="28" width="155" height="80" rx="8" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="542" y="64" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="800">PD_AON (Safe 0/1)</text>
          <text x="542" y="84" text-anchor="middle" fill="var(--text-2)" font-size="9">No crowbar / no X prop</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 108" role="img" aria-label="Isolation cell clamping X output to 0">
          <text x="14" y="28" fill="var(--text-2)" font-size="9.5" font-weight="700">sig_sw</text>
          <rect x="190" y="14" width="240" height="22" fill="var(--rose)" opacity="0.24" stroke="var(--rose)"/>
          <text x="310" y="29" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">X / Floating (PD_SW OFF)</text>
          <text x="14" y="62" fill="var(--text-2)" font-size="9.5" font-weight="700">iso_en</text>
          <polyline points="70,68 150,68 150,50 470,50 470,68 600,68" fill="none" stroke="var(--amber)" stroke-width="2"/>
          <text x="14" y="94" fill="var(--emerald)" font-size="9.5" font-weight="700">sig_aon</text>
          <polyline points="70,80 150,80 150,98 470,98 470,80 600,80" fill="none" stroke="var(--emerald)" stroke-width="2.2"/>
          <text x="310" y="92" text-anchor="middle" fill="var(--emerald)" font-size="9">Clamped cleanly to 0</text>
        </svg>`,
      rtl:
`// Conceptual logic view (real ISO cells are inserted via UPF, NOT raw RTL!)
// Active-high signal -> clamp 0 (AND-style):
assign sig_aon_hi = sig_sw_hi & ~iso_en;

// Active-low reset/chip-select -> clamp 1 (OR-style):
assign rst_n_aon  = rst_n_sw  |  iso_en;`,
      tb:
`// Power-aware sim concept: drive X inside PD_SW while iso_en==1
initial begin
  iso_en = 1'b1;
  sig_sw_hi = 1'bx;
  #1;
  // With proper isolation, downstream PD_AON MUST observe 0 (NOT X!)
  // NOTE: plain Verilog '&' gives 1'bx for (1'bx & 1'b0) in 4-state sim?
  // NO: (1'bx & 1'b0) === 1'b0! Verify clamp cells in PA-aware sim.
end`,
      exercise: 'Choose the right clamp value (0, 1, or latch) for: (a) `axi_awvalid`, (b) `irq_out` (active-high), (c) `mem_cs_n` (active-low), (d) `dma_done_n`.',
      debug: 'Debug scenario: As soon as `PD_SW` sleeps, `PD_AON` receives a spurious chip reset! Root cause: `rst_out_n` (active-low) was accidentally covered by the domain\'s default `-clamp_value 0` isolation rule instead of an explicit `-clamp_value 1` override.',
      interviews: [
        { q: 'Why do we insert isolation cells instead of just resetting downstream logic?', a: 'Resetting `PD_AON` loses active system state, and mid-rail floating inputs still cause continuous short-circuit crowbar current in always-on CMOS receivers.' },
        { q: 'What happens if an ISO cell is accidentally powered by `VVDD` (`PD_SW`)?', a: 'The ISO cell powers off together with `PD_SW`, leaving its output floating and completely defeating isolation!' }
      ]
    },
    {
      id: 'lp_ch4',
      num: 4,
      title: 'State Retention Flip-Flops (SRFF)',
      difficulty: 'ADVANCED',
      summary: 'Retention flops keep critical configuration registers alive during deep sleep using a tiny low-leakage always-on shadow latch.',
      details: [
        'Instead of leaving an entire domain powered on (high leakage) or rebooting/re-programming every CSR over software after wake-up, mark key registers as **retention** cells.',
        'Each SRFF contains a fast main FF (powered by switchable `VVDD`) and a tiny high-Vt always-on **balloon/shadow latch** (powered by `VDD_AON`) consuming minimal leakage.',
        'Strict save/restore ordering: On sleep, **gate clock → assert ISO → pulse `SAVE` → drop `VVDD`**. On wake, **enable `VVDD` & wait ack → pulse `RESTORE` → release `ISO` → ungate clock**.',
        'Trade-off: SRFFs are larger (~20–40% more area than normal FFs) and need extra always-on supply routing, so reserve retention for essential architectural state rather than bulk data pipelines.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 145" role="img" aria-label="State retention flip-flop with balloon latch">
          <rect x="40" y="22" width="220" height="96" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="150" y="48" text-anchor="middle" fill="var(--primary)" font-size="11" font-weight="800">Main Flip-Flop (VVDD)</text>
          <text x="150" y="68" text-anchor="middle" fill="var(--text-2)" font-size="9.5">Fast active operation</text>
          <text x="150" y="88" text-anchor="middle" fill="var(--rose)" font-size="9">Loses state when OFF</text>
          <rect x="380" y="22" width="220" height="96" rx="8" fill="var(--surface-2)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="490" y="48" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="800">Balloon Latch (VDD_AON)</text>
          <text x="490" y="68" text-anchor="middle" fill="var(--text-2)" font-size="9.5">Tiny HVT low-leakage</text>
          <text x="490" y="88" text-anchor="middle" fill="var(--emerald)" font-size="9">Holds state in deep sleep</text>
          <line x1="260" y1="52" x2="380" y2="52" stroke="var(--amber)" stroke-width="2.2"/>
          <text x="320" y="44" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">SAVE →</text>
          <line x1="380" y1="88" x2="260" y2="88" stroke="var(--violet)" stroke-width="2.2"/>
          <text x="320" y="104" text-anchor="middle" fill="var(--violet)" font-size="9.5" font-weight="700">← RESTORE</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 110" role="img" aria-label="Save, power-off, power-on, restore timing">
          <text x="14" y="26" fill="var(--text-2)" font-size="9.5" font-weight="700">SAVE</text>
          <polyline points="75,32 135,32 135,14 185,14 185,32 600,32" fill="none" stroke="var(--amber)" stroke-width="2"/>
          <text x="14" y="58" fill="var(--text-2)" font-size="9.5" font-weight="700">VVDD</text>
          <polyline points="75,46 215,46 215,64 415,64 415,46 600,46" fill="none" stroke="var(--emerald)" stroke-width="2"/>
          <text x="14" y="90" fill="var(--text-2)" font-size="9.5" font-weight="700">RESTORE</text>
          <polyline points="75,96 455,96 455,78 510,78 510,96 600,96" fill="none" stroke="var(--violet)" stroke-width="2"/>
        </svg>`,
      rtl:
`// Retention intent is kept OUT of RTL and attached via UPF!
// Just keep critical CSR/state registers cleanly grouped for targeting:
always_ff @(posedge clk or negedge rst_n) begin
  if (!rst_n) cfg_reg_q <= 32'h0000_0001;
  else if (cfg_wr) cfg_reg_q <= cfg_wdata;
end`,
      tb:
`// Conceptual wake-up check:
// 1. Write cfg_reg_q = 32'hA5A5_1234
// 2. Assert clk_en=0, iso_en=1, pulse save=1, drop pwr_on=0
// 3. Re-enable pwr_on=1, wait ack, pulse restore=1, drop iso_en=0
// 4. Verify cfg_reg_q === 32'hA5A5_1234 in PA-aware simulator!`,
      exercise: 'Suppose a PMU forgets to pulse `SAVE` before shutting down `VVDD`, yet correctly pulses `RESTORE` on wake-up. What corrupted value loads into `cfg_reg_q`?',
      debug: 'Debug scenario: After wake-up, a retained FSM enters an illegal state even though `SAVE` and `RESTORE` both pulsed cleanly! Root cause: the clock was un-gated BEFORE `RESTORE` finished, racing functional capture against retention reload.',
      interviews: [
        { q: 'Why not make every single flip-flop in a power-gated block a retention flop?', a: 'Retention flops add significant area, dynamic overhead, and always-on supply routing congestion, plus they still leak slightly during sleep.' },
        { q: 'Compare retention vs software save/restore over APB/AXI.', a: 'Retention wakes up in microseconds with zero CPU intervention; software save/restore takes zero extra silicon area but consumes longer wake latency and bus traffic.' }
      ]
    },
    {
      id: 'lp_ch5',
      num: 5,
      title: 'IEEE 1801 / UPF Concepts & Sign-Off',
      difficulty: 'EXPERT',
      summary: 'Unified Power Format (UPF, IEEE 1801) cleanly decouples power architecture from functional RTL so simulation, synthesis, PnR, and sign-off share one source of truth.',
      details: [
        'Core UPF building blocks: `create_power_domain`, `create_supply_net` / `create_supply_port`, `create_power_switch`, `set_isolation`, `set_retention`, and `add_power_state` (Power State Table / PST).',
        'Separating power intent from RTL keeps functional Verilog clean and lets architects iterate sleep domains, clamp values, and voltage islands without rewriting datapath modules.',
        'Level Shifters (LS): required whenever signals cross between **different voltage domains** (e.g., 0.7 V core → 1.1 V IO), preventing weak `1`s or excessive leakage. (Not needed if both domains always run at identical voltage.)',
        'Sign-off checklist: run Power-Aware (PA) RTL/GLS simulation (corrupting off-domain regs to `X`), static LP structural checks (missing ISO, wrong supply, missing LS), and IR/EM analysis.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="UPF IEEE 1801 flow across simulation, synthesis, PnR and sign-off">
          <rect x="20" y="28" width="128" height="58" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="84" y="54" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="800">RTL + UPF</text>
          <text x="84" y="72" text-anchor="middle" fill="var(--text-2)" font-size="9">IEEE 1801 intent</text>
          <line x1="148" y1="57" x2="180" y2="57" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="180" y="28" width="128" height="58" rx="8" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="244" y="54" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="800">PA Sim</text>
          <text x="244" y="72" text-anchor="middle" fill="var(--text-2)" font-size="9">X-corruption tests</text>
          <line x1="308" y1="57" x2="340" y2="57" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="340" y="28" width="128" height="58" rx="8" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="404" y="54" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="800">Synth &amp; PnR</text>
          <text x="404" y="72" text-anchor="middle" fill="var(--text-2)" font-size="9">Insert ISO/SRFF/LS</text>
          <line x1="468" y1="57" x2="500" y2="57" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="500" y="28" width="120" height="58" rx="8" fill="var(--surface)" stroke="var(--rose)" stroke-width="2"/>
          <text x="560" y="54" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="800">LP Sign-Off</text>
          <text x="560" y="72" text-anchor="middle" fill="var(--text-2)" font-size="9">Static + IR/EM</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 80" role="img" aria-label="Power state table concept">
          <rect x="20" y="16" width="190" height="44" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="1.8"/>
          <text x="115" y="42" text-anchor="middle" fill="var(--emerald)" font-size="10" font-weight="700">ACTIVE: AON=ON, SW=ON</text>
          <rect x="225" y="16" width="190" height="44" rx="7" fill="var(--surface)" stroke="var(--amber)" stroke-width="1.8"/>
          <text x="320" y="42" text-anchor="middle" fill="var(--amber)" font-size="10" font-weight="700">SLEEP: AON=ON, SW=OFF</text>
          <rect x="430" y="16" width="190" height="44" rx="7" fill="var(--surface)" stroke="var(--rose)" stroke-width="1.8"/>
          <text x="525" y="42" text-anchor="middle" fill="var(--rose)" font-size="10" font-weight="700">ILLEGAL: AON=OFF, SW=ON</text>
        </svg>`,
      rtl:
`# Conceptual IEEE 1801 / UPF snippet (illustrative template only)
create_power_domain PD_TOP -include_scope
create_power_domain PD_SW  -elements {u_accel}

create_supply_net VDD_AON -domain PD_TOP
create_supply_net VVDD    -domain PD_SW
create_supply_net VSS     -domain PD_TOP

set_isolation iso_sw_out -domain PD_SW -clamp_value 0 \\
  -isolation_signal u_pmu/iso_en -isolation_sense high \\
  -applies_to outputs

set_retention ret_cfg -domain PD_SW \\
  -elements {u_accel/cfg_reg_q} \\
  -save_signal {u_pmu/save high} \\
  -restore_signal {u_pmu/restore high}`,
      tb:
`// Verification mindset for UPF sign-off:
// 1. Test legal PST transitions: ACTIVE -> SLEEP -> ACTIVE
// 2. Inject X on all PD_SW regs when VVDD is OFF
// 3. Verify zero X propagates into PD_AON or output ports
// 4. Verify active-low signals override default clamp_value 0 with 1!`,
      exercise: 'Sketch a 3-row Power State Table (PST) for `PD_AON` (0.8 V always on) and `PD_SW` (0.8 V / 0.65 V DVFS / OFF). Which crossing needs a level shifter?',
      debug: 'Debug scenario: Standard RTL regression passes 100%, yet Power-Aware (PA) simulation immediately fails on wake-up with `X` on `u_top/bus_ready`! Root cause: a single status signal crossed from `PD_SW` to `PD_AON` without matching the `-applies_to outputs` isolation filter.',
      interviews: [
        { q: 'Why keep power intent in UPF instead of hard-coding cells in RTL?', a: 'It preserves portable, clean functional RTL and enables automated cell insertion, equivalence checking, and power-aware simulation across tools.' },
        { q: 'When is a level shifter required vs an isolation cell?', a: 'Level shifters bridge two live domains operating at different voltages; isolation cells clamp outputs of a domain that can be completely powered off.' }
      ]
    }
  ];

  const QUIZ = [
    { id: 'lpq1', diff: 'BEGINNER', q: 'Why is `assign gclk = clk & en;` unsafe compared to a latch-based ICG?', opts: ['It uses too many flip-flops', 'Changes/glitches on `en` while `clk==1` produce runt clock glitches', 'It cannot turn off the clock', 'It violates IEEE 1801 syntax'], ans: 1, exp: 'A raw AND gate lets `en` glitches pass straight onto `gclk` whenever `clk` is high.' },
    { id: 'lpq2', diff: 'BEGINNER', q: 'Why do ICG cells include a `test_en` / `scan_en` OR-input?', opts: ['To reduce leakage power', 'So DFT scan shift can clock all flip-flops regardless of functional enable', 'To replace reset', 'To speed up setup time'], ans: 1, exp: 'During scan shifting, every flop must receive clock pulses even if its functional `en` is low.' },
    { id: 'lpq3', diff: 'INTERMEDIATE', q: 'Which power component is eliminated by power gating (that clock gating cannot eliminate)?', opts: ['Clock tree capacitance', 'Static leakage current (`V·I_leak`)', 'Wire resistance', 'PLL jitter'], ans: 1, exp: 'Clock gating only stops dynamic switching; disconnecting `VDD`/`VSS` cuts static leakage.' },
    { id: 'lpq4', diff: 'INTERMEDIATE', q: 'What is the safe power-down ordering sequence?', opts: ['Power OFF → Assert ISO → Gate Clock', 'Gate Clock → Assert ISO → Save Retention → Power OFF', 'Restore → Power OFF → Gate Clock', 'Assert ISO → Power ON → Save'], ans: 1, exp: 'Always stop clocks, clamp outputs (`ISO`), save state (`SAVE`), and only then disconnect power.' },
    { id: 'lpq5', diff: 'INTERMEDIATE', q: 'What clamp value should isolate an active-low reset (`rst_n`) leaving a powered-off domain?', opts: ['Clamp 0', 'Clamp 1', 'High-Z (floating)', 'No isolation needed'], ans: 1, exp: 'Clamping an active-low signal to `1` keeps it safely deasserted while `PD_SW` is off.' },
    { id: 'lpq6', diff: 'ADVANCED', q: 'In a State Retention Flip-Flop (SRFF), which supply powers the tiny shadow/balloon latch?', opts: ['Switchable `VVDD`', 'Always-on `VDD_AON`', 'Clock net `gclk`', 'Unconnected ground'], ans: 1, exp: 'The balloon latch stays powered by `VDD_AON` so it retains state while the main FF shuts down.' },
    { id: 'lpq7', diff: 'EXPERT', q: 'Which cell bridges a signal crossing between two live domains running at 0.65 V and 1.1 V?', opts: ['Isolation cell only', 'Level shifter (LS)', 'Header switch', 'Clock divider'], ans: 1, exp: 'Different live supply voltages require a level shifter to translate logic swings cleanly.' },
    { id: 'lpq8', diff: 'EXPERT', q: 'What is the primary purpose of IEEE 1801 (UPF)?', opts: ['Replace Verilog testbenches', 'Specify power intent (domains, switches, ISO, retention, PST) cleanly outside RTL', 'Run place-and-route', 'Generate PLL frequencies'], ans: 1, exp: 'UPF describes power architecture independently of functional RTL so all EDA stages stay consistent.' }
  ];

  let viewTab = 'chapters';
  let chIdx = 0;
  let codeTab = 'rtl';
  let qSel = {};
  let qGraded = false;

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    const onJumpTab = (opts && typeof opts.onJumpTab === 'function') ? opts.onJumpTab : () => {};
    if (!Array.isArray(labState.lpAcademyDone)) labState.lpAcademyDone = [];

    const doneSet = new Set(labState.lpAcademyDone);
    const markDone = (id) => {
      if (!doneSet.has(id)) {
        labState.lpAcademyDone.push(id);
        doneSet.add(id);
        onSave();
      }
    };

    let body = '';
    if (viewTab === 'chapters') {
      const ch = CHAPTERS[chIdx] || CHAPTERS[0];
      body = `
        <div class="rev-list" role="tablist" aria-label="Low Power chapters">
          ${CHAPTERS.map((c, i) => `<button type="button" class="eng-lab-pill ${i === chIdx ? 'active' : ''}" data-lpa-ch="${i}">${doneSet.has(c.id) ? '✓ ' : ''}Ch ${c.num}: ${S.esc(c.title)}</button>`).join('')}
        </div>
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                <span class="badge badge-emerald">Chapter ${ch.num}/${CHAPTERS.length}</span>
                <span class="badge badge-neutral">${S.esc(ch.difficulty)}</span>
              </div>
              <h3 style="margin:0;font-size:1.08rem">${S.esc(ch.title)}</h3>
              <p style="margin:4px 0 0;color:var(--text-2);font-size:0.86rem;line-height:1.5">${S.esc(ch.summary)}</p>
            </div>
            <button type="button" class="btn btn-sm ${doneSet.has(ch.id) ? 'btn-primary' : ''}" id="lpaMarkCh">${doneSet.has(ch.id) ? '✓ Completed' : 'Mark Chapter Done'}</button>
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
              <button type="button" class="cdclab-tab ${codeTab === 'rtl' ? 'active' : ''}" data-lpa-code="rtl">RTL / UPF Concept</button>
              <button type="button" class="cdclab-tab ${codeTab === 'tb' ? 'active' : ''}" data-lpa-code="tb">Testbench / Verification</button>
            </div>
            <pre class="code-block" style="margin:0"><code>${S.esc(codeTab === 'rtl' ? ch.rtl : ch.tb)}</code></pre>
          </div>
          <div class="panel" style="padding:12px;background:var(--surface);border-left:3px solid var(--emerald)">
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
              <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge badge-neutral mono">Q${i + 1}/${QUIZ.length}</span><span class="badge badge-emerald">${S.esc(q.diff)}</span></div>
              <div style="font-weight:700;font-size:0.88rem">${S.esc(q.q)}</div>
              ${q.opts.map((opt, oi) => {
                let cls = 'eng-mcq-opt';
                if (qGraded) {
                  if (oi === q.ans) cls += ' correct';
                  else if (qSel[q.id] === oi) cls += ' wrong';
                } else if (qSel[q.id] === oi) {
                  cls += ' rev-opt-picked';
                }
                return `<button type="button" class="${cls}" data-lpa-q="${S.esc(q.id)}" data-lpa-o="${oi}"><strong>${String.fromCharCode(65 + oi)}.</strong> ${S.esc(opt)}</button>`;
              }).join('')}
              ${qGraded ? `<div style="font-size:0.82rem;color:var(--text-2);padding-top:4px"><strong>Explanation:</strong> ${S.esc(q.exp)}</div>` : ''}
            </div>
          `).join('')}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="lpaGradeBtn">Grade Low Power Quiz</button>
            <button type="button" class="btn btn-sm" id="lpaResetQ">Reset</button>
            ${qGraded ? `<span class="badge ${score >= 6 ? 'badge-emerald' : 'badge-amber'} mono">Score: ${score}/${QUIZ.length}</span>` : ''}
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div class="data-table-wrap">
            <table class="data-table">
              <thead><tr><th>Technique</th><th>Targets</th><th>Key Rule / Hazard</th></tr></thead>
              <tbody>
                <tr><td><strong>Clock Gating (ICG)</strong></td><td>Dynamic power</td><td>Latch on <code>clk=0</code> + <code>test_en</code> for DFT</td></tr>
                <tr><td><strong>Power Gating</strong></td><td>Leakage power</td><td>Staged turn-on to prevent inrush droop</td></tr>
                <tr><td><strong>Isolation (ISO)</strong></td><td>X-prop &amp; crowbar</td><td>Clamp 0 (active-hi) / 1 (active-lo); powered by AON</td></tr>
                <tr><td><strong>Retention (SRFF)</strong></td><td>State preservation</td><td><code>SAVE</code> before off; <code>RESTORE</code> after <code>ack</code> before ISO off</td></tr>
                <tr><td><strong>Level Shifter (LS)</strong></td><td>Multi-voltage</td><td>Required when live domains differ in VDD</td></tr>
              </tbody>
            </table>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="lpaOpenLab">Open Interactive Low-Power Lab →</button>
          </div>
          <div class="lab-honesty-note"><strong>Honesty Note:</strong> Conceptual IEEE 1801 / UPF examples only — always validate power intent with dedicated power-aware simulation and static LP checks.</div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-emerald">Academy #8</span>
              <span class="badge badge-neutral mono">${doneSet.size}/${CHAPTERS.length + 1} completed</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.22rem">Low Power RTL Academy</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Clock gating, power gating, isolation cells, retention flops, and conceptual IEEE 1801 / UPF sign-off.</p>
          </div>
        </div>
        <div class="cdclab-tabs" role="tablist" aria-label="Low Power Academy views">
          <button type="button" class="cdclab-tab ${viewTab === 'chapters' ? 'active' : ''}" data-lpa-v="chapters">Chapters (5)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'quiz' ? 'active' : ''}" data-lpa-v="quiz">${doneSet.has('lp_quiz') ? '✓ ' : ''}Mastery Quiz (8)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'ref' ? 'active' : ''}" data-lpa-v="ref">Cheat Sheet &amp; Lab</button>
        </div>
        ${body}
      </div>
    `;

    mount.querySelectorAll('[data-lpa-v]').forEach((b) => {
      b.addEventListener('click', () => { viewTab = b.dataset.lpaV; render(mount, opts); });
    });
    if (viewTab === 'chapters') {
      mount.querySelectorAll('[data-lpa-ch]').forEach((b) => {
        b.addEventListener('click', () => { chIdx = Number(b.dataset.lpaCh); codeTab = 'rtl'; render(mount, opts); });
      });
      mount.querySelectorAll('[data-lpa-code]').forEach((b) => {
        b.addEventListener('click', () => { codeTab = b.dataset.lpaCode; render(mount, opts); });
      });
      mount.querySelector('#lpaMarkCh').addEventListener('click', () => {
        markDone(CHAPTERS[chIdx].id);
        render(mount, opts);
      });
    } else if (viewTab === 'quiz') {
      mount.querySelectorAll('[data-lpa-q]').forEach((b) => {
        b.addEventListener('click', () => {
          if (qGraded) return;
          qSel[b.dataset.lpaQ] = Number(b.dataset.lpaO);
          render(mount, opts);
        });
      });
      mount.querySelector('#lpaGradeBtn').addEventListener('click', () => {
        qGraded = true;
        if (QUIZ.filter((q) => qSel[q.id] === q.ans).length >= 6) markDone('lp_quiz');
        render(mount, opts);
      });
      mount.querySelector('#lpaResetQ').addEventListener('click', () => {
        qSel = {}; qGraded = false; render(mount, opts);
      });
    } else {
      const b1 = mount.querySelector('#lpaOpenLab');
      if (b1) b1.addEventListener('click', () => onJumpTab('lp'));
    }
  }

  return { CHAPTERS, QUIZ, render };
})();
