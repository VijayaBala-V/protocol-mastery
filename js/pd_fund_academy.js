'use strict';
/**
 * PM.PdFundAcademy — Physical Design Fundamentals (Academy Module #13)
 *
 * End-to-end RTL-to-GDSII conceptual academy covering:
 *   Ch 1: Floorplanning & Power Grid Planning (BEGINNER)
 *   Ch 2: Placement & Congestion Control (INTERMEDIATE)
 *   Ch 3: Clock Tree Synthesis (CTS) (INTERMEDIATE)
 *   Ch 4: Global & Detailed Routing (ADVANCED)
 *   Ch 5: Timing Closure & Tape-Out Sign-Off (EXPERT)
 *
 * Includes: inline SVG architecture & flow diagrams, separated RTL-awareness
 * & conceptual EDA constraint notes, practical exercises, debug scenarios,
 * interview Q&A, 8 MCQs with explanations, and additive IndexedDB progress
 * tracking (state.labProgress.pdFundAcademyDone).
 *
 * Honesty note: Strictly conceptual demonstrations of RTL-to-GDSII stages —
 * NOT commercial EDA implementation scripts or verified foundry sign-off data.
 */
window.PM = window.PM || {};

PM.PdFundAcademy = (function () {
  const S = PM.Sec;

  const CHAPTERS = [
    {
      id: 'pdf_ch1',
      num: 1,
      title: 'Floorplanning & Power Grid Planning',
      difficulty: 'BEGINNER',
      summary: 'A strong floorplan sets macro locations, core utilization, I/O pins, and the power distribution network before a single standard cell is placed.',
      details: [
        'Die size = Core area (macros + standard cells + routing space) + I/O pad ring / bump margin. Typical initial standard-cell utilization is ~60–72% to leave room for CTS, hold buffers, and ECOs.',
        'Macro placement rules: push large SRAM/analog macros toward core edges facing their communicating logic (check flylines), leave routing channels between macros, add **placement halos / keep-out margins** around pins, and avoid narrow dead notches.',
        'Power Delivery Network (PDN): outer power rings → wide upper-metal stripes → lower-metal follow-pin standard-cell rails, tied down with dense stacked vias to minimize IR drop.',
        'Physical-only helper cells placed early: **endcaps** (row boundary protection), **well-tap cells** (prevent CMOS latch-up), and **decap/spare cells** (later stages).'
      ],
      archSvg: `
        <svg viewBox="0 0 640 165" role="img" aria-label="Chip floorplan showing macros, halo, power stripes and std cell core">
          <rect x="20" y="12" width="600" height="140" rx="10" fill="var(--surface)" stroke="var(--amber)" stroke-width="3"/>
          <text x="320" y="29" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="800">IO Ring / Core Boundary + Power Ring</text>
          <rect x="40" y="38" width="120" height="96" rx="6" fill="var(--surface-2)" stroke="var(--violet)" stroke-width="2"/>
          <text x="100" y="83" text-anchor="middle" fill="var(--violet)" font-size="10" font-weight="800">SRAM Macro</text>
          <text x="100" y="99" text-anchor="middle" fill="var(--text-2)" font-size="8.5">+ Keep-out Halo</text>
          <rect x="480" y="38" width="120" height="96" rx="6" fill="var(--surface-2)" stroke="var(--violet)" stroke-width="2"/>
          <text x="540" y="83" text-anchor="middle" fill="var(--violet)" font-size="10" font-weight="800">SRAM Macro</text>
          <text x="540" y="99" text-anchor="middle" fill="var(--text-2)" font-size="8.5">+ Keep-out Halo</text>
          <rect x="186" y="42" width="268" height="88" rx="6" fill="var(--emerald)" opacity="0.14" stroke="var(--emerald)" stroke-width="1.8"/>
          <line x1="250" y1="38" x2="250" y2="134" stroke="var(--amber)" stroke-width="3" opacity="0.65"/>
          <line x1="320" y1="38" x2="320" y2="134" stroke="var(--amber)" stroke-width="3" opacity="0.65"/>
          <line x1="390" y1="38" x2="390" y2="134" stroke="var(--amber)" stroke-width="3" opacity="0.65"/>
          <text x="320" y="84" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="800">Standard-Cell Core</text>
          <text x="320" y="100" text-anchor="middle" fill="var(--text-2)" font-size="9">~60–72% initial utilization</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 80" role="img" aria-label="Floorplan impact on downstream PPA">
          <rect x="20" y="18" width="186" height="40" rx="6" fill="var(--surface)" stroke="var(--primary)"/><text x="113" y="42" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">1. Aspect Ratio &amp; Core</text>
          <rect x="227" y="18" width="186" height="40" rx="6" fill="var(--surface)" stroke="var(--violet)"/><text x="320" y="42" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">2. Macros, Halos &amp; I/O</text>
          <rect x="434" y="18" width="186" height="40" rx="6" fill="var(--surface)" stroke="var(--amber)"/><text x="527" y="42" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">3. PDN &amp; Tap/Endcaps</text>
        </svg>`,
      rtl:
`// Conceptual RTL-to-PD consideration:
// Big SRAM banks & wide buses drive macro count and floorplan channels!
// Keeping memory wrappers modular makes macro placement & flylines cleaner.`,
      tb:
`// Conceptual floorplan quality checklist (EDA-tool-agnostic):
// [ ] No macros placed right in the middle splitting std-cell core
// [ ] Macro pins face communicating logic (short flylines)
// [ ] Keep-out halo prevents std cells blocking macro pin access
// [ ] Initial utilization leaves margin for CTS + hold + ECO buffers`,
      exercise: 'A block hits 90% initial standard-cell utilization right after floorplanning. Name three concrete failures likely to happen during CTS, hold fixing, and routing.',
      debug: 'Debug scenario: Severe routing congestion erupts right along one SRAM macro boundary! Root cause: no placement halo was added around the macro\'s dense pin edge, so standard cells packed tight against the pins and blocked vias.',
      interviews: [
        { q: 'Why place macros along the edges of a floorplan instead of the center?', a: 'Edge placement keeps the standard-cell core contiguous, shortens average cell-to-cell wirelength, and reduces severe routing detours around giant macro obstacles.' },
        { q: 'What is the role of well-tap cells?', a: 'They periodically tie N-well to VDD and P-substrate to VSS across standard-cell rows, preventing CMOS latch-up.' }
      ]
    },
    {
      id: 'pdf_ch2',
      num: 2,
      title: 'Placement & Congestion Control',
      difficulty: 'INTERMEDIATE',
      summary: 'Placement arranges millions of standard cells onto legal site rows to minimize wirelength, prevent routing congestion, and meet early timing.',
      details: [
        'Three placement sub-stages: (1) **Global placement** (spreads cells smoothly optimizing wirelength + density), (2) **Legalization** (snaps cells to exact standard-cell rows & sites with zero overlap), and (3) **Detailed placement & opt** (swaps, upsizes, buffers, and clones cells for timing/slew).',
        'Timing-driven placement pulls critical-path cells closer together; congestion-driven placement spreads cells out in high pin-density zones (e.g., wide crossbars, AOI/mux clouds).',
        'High-Fanout Net Synthesis (HFNS): buffers non-clock high-fanout nets like scan enable or reset to prevent massive transition/slew violations.',
        'Blockages: **hard** (no cells allowed), **soft** (allowed only during optimization), **partial** (caps max density, e.g. ≤40% in congested mux regions).'
      ],
      archSvg: `
        <svg viewBox="0 0 640 125" role="img" aria-label="Global placement, legalization and detailed optimization">
          <rect x="20" y="22" width="180" height="76" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="110" y="52" text-anchor="middle" fill="var(--primary)" font-size="10.5" font-weight="800">1. Global Place</text>
          <text x="110" y="70" text-anchor="middle" fill="var(--text-2)" font-size="9">Rough wirelength + spread</text>
          <line x1="200" y1="60" x2="230" y2="60" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="230" y="22" width="180" height="76" rx="8" fill="var(--surface-2)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="320" y="52" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">2. Legalization</text>
          <text x="320" y="70" text-anchor="middle" fill="var(--text-2)" font-size="9">Row snap, zero overlap</text>
          <line x1="410" y1="60" x2="440" y2="60" stroke="var(--text-2)" stroke-width="2"/>
          <rect x="440" y="22" width="180" height="76" rx="8" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="530" y="52" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="800">3. Detail / Opt</text>
          <text x="530" y="70" text-anchor="middle" fill="var(--text-2)" font-size="9">Resize, buffer, clone, HFNS</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 80" role="img" aria-label="Placement blockage types">
          <rect x="20" y="16" width="186" height="46" rx="6" fill="var(--surface)" stroke="var(--rose)"/><text x="113" y="36" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">Hard Blockage</text><text x="113" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Zero std cells allowed</text>
          <rect x="227" y="16" width="186" height="46" rx="6" fill="var(--surface)" stroke="var(--amber)"/><text x="320" y="36" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">Partial Blockage</text><text x="320" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Cap density (e.g. 40%)</text>
          <rect x="434" y="16" width="186" height="46" rx="6" fill="var(--surface)" stroke="var(--emerald)"/><text x="527" y="36" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">Soft Blockage</text><text x="527" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Reserved for opt/ECO buffers</text>
        </svg>`,
      rtl:
`// Conceptual RTL tip for congestion:
// Huge flat crossbars or wide priority muxes create extreme pin-density
// hotspots during placement. Registering or pipelining wide buses reduces
// detour routing and helps timing closure.`,
      tb:
`// Conceptual post-placement inspection checklist:
// [ ] Zero cell overlaps (legalized)
// [ ] Max transition / max capacitance clean on high-fanout nets
// [ ] Congestion overflow map checked before investing runtime in CTS
// [ ] Pre-CTS setup WNS/TNS trending close to target (ideal clocks)`,
      exercise: 'A region filled with 4-input AOI/mux cells shows high pin congestion even though overall block utilization is only 58%. Which placement blockage or cell-padding fix helps?',
      debug: 'Debug scenario: Pre-CTS setup slack looks great (+0.2 ns), yet after routing it crashes to −0.9 ns! Root cause: ignored high congestion overflow after placement — detailed router had to take massive RC detours around overcrowded mux clouds.',
      interviews: [
        { q: 'Why does pre-CTS placement ignore clock-net buffering?', a: 'Clocks are treated as ideal (zero-delay/fixed skew) during placement; dedicated balanced buffering happens right after in Clock Tree Synthesis (CTS).' },
        { q: 'What causes pin-density congestion vs wire congestion?', a: 'Pin-density congestion happens when too many complex multi-pin cells sit in a tiny area so local M1/M2 tracks run out; cell padding spreads them apart.' }
      ]
    },
    {
      id: 'pdf_ch3',
      num: 3,
      title: 'Clock Tree Synthesis (CTS)',
      difficulty: 'INTERMEDIATE',
      summary: 'CTS replaces ideal zero-delay clocks with real balanced buffer trees delivering low skew, controlled insertion delay, and crisp edge rates to every flop.',
      details: [
        'Before CTS, clocks are ideal; after CTS, clocks are **propagated** using real buffer/inverter delays (and now real hold violations appear!).',
        'Topologies: **H-tree** (balanced geometric symmetry for low skew), **Spine/Rib** (structured trunk), **Clock Mesh** (ultra-low skew across huge CPUs at higher dynamic power/wire cost).',
        'Use **Non-Default Rules (NDR)** on clock trunks (wider wire = lower R, double spacing = lower crosstalk C_c) and optional **GND shielding** around sensitive high-frequency clocks.',
        'Clock-gating cells (ICG) live directly inside the tree — balance insertion delays across gated and ungated branches carefully! *(For CRPR & useful-skew calculators, jump to `PD Academy`!)*'
      ],
      archSvg: `
        <svg viewBox="0 0 640 150" role="img" aria-label="Symmetric H-tree clock distribution">
          <rect x="285" y="12" width="70" height="28" rx="6" fill="var(--surface)" stroke="var(--violet)" stroke-width="2"/>
          <text x="320" y="30" text-anchor="middle" fill="var(--violet)" font-size="9.5" font-weight="800">CLK Root</text>
          <line x1="320" y1="40" x2="320" y2="62" stroke="var(--primary)" stroke-width="3"/>
          <line x1="140" y1="62" x2="500" y2="62" stroke="var(--primary)" stroke-width="2.6"/>
          <line x1="140" y1="62" x2="140" y2="92" stroke="var(--emerald)" stroke-width="2.2"/>
          <line x1="500" y1="62" x2="500" y2="92" stroke="var(--emerald)" stroke-width="2.2"/>
          <line x1="75" y1="92" x2="205" y2="92" stroke="var(--emerald)" stroke-width="2"/>
          <line x1="435" y1="92" x2="565" y2="92" stroke="var(--emerald)" stroke-width="2"/>
          <rect x="45" y="100" width="60" height="26" rx="5" fill="var(--surface-2)" stroke="var(--emerald)"/><text x="75" y="117" text-anchor="middle" fill="var(--text)" font-size="9">FF grp</text>
          <rect x="175" y="100" width="60" height="26" rx="5" fill="var(--surface-2)" stroke="var(--emerald)"/><text x="205" y="117" text-anchor="middle" fill="var(--text)" font-size="9">FF grp</text>
          <rect x="405" y="100" width="60" height="26" rx="5" fill="var(--surface-2)" stroke="var(--emerald)"/><text x="435" y="117" text-anchor="middle" fill="var(--text)" font-size="9">FF grp</text>
          <rect x="535" y="100" width="60" height="26" rx="5" fill="var(--surface-2)" stroke="var(--emerald)"/><text x="565" y="117" text-anchor="middle" fill="var(--text)" font-size="9">FF grp</text>
          <text x="320" y="142" text-anchor="middle" fill="var(--text-2)" font-size="9">Matched branch lengths balance latency &amp; minimize skew across all sinks</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 80" role="img" aria-label="CTS optimization targets">
          <rect x="20" y="16" width="186" height="46" rx="6" fill="var(--surface)" stroke="var(--primary)"/><text x="113" y="36" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">Low Skew</text><text x="113" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Protects setup &amp; hold</text>
          <rect x="227" y="16" width="186" height="46" rx="6" fill="var(--surface)" stroke="var(--amber)"/><text x="320" y="36" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">Low Latency</text><text x="320" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Cuts OCV penalty &amp; power</text>
          <rect x="434" y="16" width="186" height="46" rx="6" fill="var(--surface)" stroke="var(--emerald)"/><text x="527" y="36" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">Sharp Slew</text><text x="527" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Symmetric rise/fall edges</text>
        </svg>`,
      rtl:
`// Conceptual RTL-to-CTS rule:
// Avoid combinational muxes/glitches on clocks whenever possible —
// use dedicated glitch-free clock muxes and standard latch-based ICG cells.`,
      tb:
`// Conceptual post-CTS checks:
// [ ] Propagated clock mode enabled for post-CTS STA
// [ ] Clock skew, max latency, and max transition within spec
// [ ] Post-CTS hold fixing runs ONLY after clocks are propagated!`,
      exercise: 'Why does chasing "0 ps skew" by adding dozens of unnecessary buffers often make OCV-adjusted timing and dynamic power WORSE?',
      debug: 'Debug scenario: Dynamic power spikes 15% above budget after CTS with huge latency (1.8 ns)! Root cause: one outlier flop was placed far across a macro channel, forcing CTS to pad EVERY other flop in the entire domain with extra delay buffers just to match it.',
      interviews: [
        { q: 'Why do engineers prefer inverters (even stages) over plain buffers in clock trees?', a: 'Inverter pairs naturally cancel asymmetric rise/fall delay differences and preserve closer to 50% duty cycle across the tree.' },
        { q: 'Why is hold fixing usually postponed until after CTS?', a: 'Before CTS, clock skew is ideal/estimated. Fixing hold against fake skew wastes thousands of buffers that may even hurt post-CTS setup!' }
      ]
    },
    {
      id: 'pdf_ch4',
      num: 4,
      title: 'Global & Detailed Routing',
      difficulty: 'ADVANCED',
      summary: 'Routing physically connects every net across multi-layer metal stacks while obeying strict foundry DRC, antenna, and signal-integrity rules.',
      details: [
        'Metal stack hierarchy: lower layers (M1–M3) are thin, dense, high-resistance (local pins & short nets). Upper layers are wide, thick, low-resistance (global buses, clocks, power grids).',
        'Routing stages: **Global routing** (coarse tile/track planning) → **Track assignment** (parallel segments) → **Detailed routing** (exact DRC-clean polygons & vias).',
        'Preferred directions alternate per layer (e.g., M2 horizontal, M3 vertical, M4 horizontal) to maximize track efficiency and minimize crossings.',
        'Physical checks: **DRC** (spacing, width, enclosure, shorts/opens), **Antenna rule** (long floating metal accumulates charge during plasma etching → fix with layer-hopping or antenna diode!), **LVS** (layout matches netlist), and **RC extraction (`SPEF` concept)**.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 135" role="img" aria-label="Multi-layer metal stack alternating direction">
          <rect x="30" y="16" width="580" height="24" rx="4" fill="var(--amber)" opacity="0.82"/><text x="320" y="32" text-anchor="middle" fill="#0f172a" font-size="9.5" font-weight="800">Top Thick Metals (M8–M10): Power Grid, Global Clocks (Low R)</text>
          <rect x="30" y="46" width="580" height="24" rx="4" fill="var(--primary)" opacity="0.28" stroke="var(--primary)"/><text x="320" y="62" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">Mid Metals (M4–M7): Long Buses &amp; Inter-Block Routes (H/V)</text>
          <rect x="30" y="76" width="580" height="24" rx="4" fill="var(--emerald)" opacity="0.26" stroke="var(--emerald)"/><text x="320" y="92" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">Lower Thin Metals (M1–M3): Local Cell Pins &amp; Short Nets (High R)</text>
          <rect x="30" y="106" width="580" height="18" rx="3" fill="var(--surface-2)" stroke="var(--text-2)"/><text x="320" y="119" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Silicon Substrate • Transistors • Active / Poly / Contact</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 78" role="img" aria-label="Routing to parasitic extraction handoff">
          <rect x="20" y="18" width="140" height="40" rx="6" fill="var(--surface)" stroke="var(--primary)"/><text x="90" y="42" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Global Route</text>
          <rect x="175" y="18" width="140" height="40" rx="6" fill="var(--surface)" stroke="var(--emerald)"/><text x="245" y="42" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Detailed Route</text>
          <rect x="330" y="18" width="140" height="40" rx="6" fill="var(--surface)" stroke="var(--amber)"/><text x="400" y="42" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">RC Extract (SPEF)</text>
          <rect x="485" y="18" width="135" height="40" rx="6" fill="var(--surface)" stroke="var(--rose)"/><text x="552" y="42" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">DRC / LVS / SI</text>
        </svg>`,
      rtl:
`// Conceptual note: Routing & DRC are purely physical stages handled after
// placement & CTS — RTL stays unchanged unless major congestion forces
// architectural bus pipelining or partitioning.`,
      tb:
`// Conceptual antenna violation fixes:
// 1. Jumper / layer hopping (break long lower-metal segment via higher layer)
// 2. Insert reverse-biased antenna diode near gate input to bleed charge safely`,
      exercise: 'Why do routers alternate preferred directions (Horizontal vs Vertical) on consecutive metal layers instead of routing every layer horizontally?',
      debug: 'Debug scenario: Detailed route completes with zero shorts, yet fabrication check flags dozens of **antenna violations** on long gate-connected M3 nets. Root cause: exposed metal area exceeded gate-oxide ratio during plasma etching — fix via layer hopping or antenna diodes!',
      interviews: [
        { q: 'What is the difference between DRC and LVS?', a: 'DRC checks physical geometric manufacturing rules (spacing, width, enclosure, density). LVS extracts the schematic from layout polygons and proves it matches the golden gate-level netlist.' },
        { q: 'Why are upper metal layers preferred for long critical nets?', a: 'Upper metals are thicker and wider, giving significantly lower sheet resistance per unit length (smaller RC delay) and lower IR drop.' }
      ]
    },
    {
      id: 'pdf_ch5',
      num: 5,
      title: 'Timing Closure & Tape-Out Sign-Off',
      difficulty: 'EXPERT',
      summary: 'Tape-out requires closing timing, power, noise, and physical rules simultaneously across every operating mode and PVT corner.',
      details: [
        'Multi-Corner Multi-Mode (MCMM): verify BOTH functional mode and DFT scan/shift mode across slow/typical/fast Process, Voltage, Temperature (PVT), and RC extraction corners (C-best / C-worst / RC-worst).',
        'Closure cadence: close **setup** aggressively before routing; fix **hold** post-CTS and post-route carefully without breaking setup; converge remaining small misses via targeted ECOs (`PD Academy`).',
        'Logical Equivalence Checking (LEC): formally prove the final routed gate-level netlist matches the golden RTL (no accidental optimization bugs!).',
        'Final GDSII Sign-Off checklist: 0 DRC, 0 LVS, 0 Antenna, clean STA (setup/hold/slew/cap), clean SI/crosstalk, clean IR/EM, clean CDC/RDC, clean LEC.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="Full RTL-to-GDSII sign-off convergence loop">
          <rect x="16" y="26" width="90" height="58" rx="6" fill="var(--surface)" stroke="var(--primary)" stroke-width="1.8"/><text x="61" y="59" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">RTL/Synth</text>
          <rect x="120" y="26" width="90" height="58" rx="6" fill="var(--surface)" stroke="var(--violet)" stroke-width="1.8"/><text x="165" y="59" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Floorplan</text>
          <rect x="224" y="26" width="84" height="58" rx="6" fill="var(--surface)" stroke="var(--emerald)" stroke-width="1.8"/><text x="266" y="59" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Place</text>
          <rect x="322" y="26" width="76" height="58" rx="6" fill="var(--surface)" stroke="var(--amber)" stroke-width="1.8"/><text x="360" y="59" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">CTS</text>
          <rect x="412" y="26" width="82" height="58" rx="6" fill="var(--surface)" stroke="var(--primary)" stroke-width="1.8"/><text x="453" y="59" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Route</text>
          <rect x="508" y="26" width="114" height="58" rx="6" fill="var(--surface-2)" stroke="var(--rose)" stroke-width="2"/><text x="565" y="52" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="800">Sign-Off</text><text x="565" y="68" text-anchor="middle" fill="var(--text-2)" font-size="8.5">GDSII Tape-Out</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 80" role="img" aria-label="Sign-off gates before GDSII release">
          <rect x="16" y="18" width="114" height="40" rx="5" fill="var(--surface)" stroke="var(--emerald)"/><text x="73" y="42" text-anchor="middle" fill="var(--emerald)" font-size="9" font-weight="700">MCMM STA/SI</text>
          <rect x="140" y="18" width="114" height="40" rx="5" fill="var(--surface)" stroke="var(--amber)"/><text x="197" y="42" text-anchor="middle" fill="var(--amber)" font-size="9" font-weight="700">DRC / LVS / ANT</text>
          <rect x="264" y="18" width="114" height="40" rx="5" fill="var(--surface)" stroke="var(--rose)"/><text x="321" y="42" text-anchor="middle" fill="var(--rose)" font-size="9" font-weight="700">IR Drop / EM</text>
          <rect x="388" y="18" width="114" height="40" rx="5" fill="var(--surface)" stroke="var(--primary)"/><text x="445" y="42" text-anchor="middle" fill="var(--primary)" font-size="9" font-weight="700">LEC / Formal</text>
          <rect x="512" y="18" width="112" height="40" rx="5" fill="var(--surface)" stroke="var(--violet)"/><text x="568" y="42" text-anchor="middle" fill="var(--violet)" font-size="9" font-weight="700">CDC / RDC / LP</text>
        </svg>`,
      rtl:
`// Conceptual disclaimer:
// Actual EDA sign-off relies on foundry PDK decks, Liberty timing models,
// golden SDCs, and qualified commercial implementation/sign-off tools.`,
      tb:
`// Tape-out readiness sanity check:
// Never waive a failing timing path, DRC short, or LEC mismatch without
// root-cause proof and sign-off lead approval.`,
      exercise: 'A chip passes functional-mode STA cleanly at all corners, yet fails hold in `scan_shift` mode at the FF corner. Why is scan shift often a separate MCMM mode?',
      debug: 'Debug scenario: Post-route STA shows zero setup violations, yet a silicon bring-up bug matches an ECO inverter that accidentally dropped a negation during manual patching! Which sign-off gate catches this before tape-out? **Logical Equivalence Checking (LEC)**.',
      interviews: [
        { q: 'What does MCMM stand for and why is it essential?', a: 'Multi-Corner Multi-Mode: verifies every operating mode (func, scan, low-power) across every worst-case PVT and RC extraction corner simultaneously.' },
        { q: 'Why run Logical Equivalence Checking (LEC) after PnR and ECOs?', a: 'It mathematically proves the final gate-level netlist remains 100% functionally equivalent to the golden RTL/netlist despite buffering, cloning, and ECO changes.' }
      ]
    }
  ];

  const QUIZ = [
    { id: 'pfq1', diff: 'BEGINNER', q: 'Why leave initial standard-cell utilization around 60–72% instead of packing to 98%?', opts: ['To waste silicon', 'To reserve room for CTS buffers, hold-fix cells, routing tracks, and ECOs', 'Because placement forbids even rows', 'To eliminate power rings'], ans: 1, exp: 'Over-packed cores cause routing overflow and leave zero space for CTS/hold/ECO cells.' },
    { id: 'pfq2', diff: 'BEGINNER', q: 'What do well-tap cells prevent in CMOS standard-cell rows?', opts: ['Clock jitter', 'CMOS latch-up', 'Electromigration', 'Setup failures'], ans: 1, exp: 'Well-tap cells tie substrate/wells periodically to keep parasitic thyristors from latching up.' },
    { id: 'pfq3', diff: 'INTERMEDIATE', q: 'What is the purpose of a **placement halo** around an SRAM macro?', opts: ['Turn off the SRAM', 'Prevent standard cells from blocking macro pin access and causing congestion', 'Boost clock frequency', 'Replace LVS'], ans: 1, exp: 'Halos preserve clear routing tracks around dense macro pin edges.' },
    { id: 'pfq4', diff: 'INTERMEDIATE', q: 'When are clock nets switched from ideal to propagated during physical design?', opts: ['Before floorplanning', 'After Clock Tree Synthesis (CTS)', 'After GDSII tape-out', 'During RTL lint'], ans: 1, exp: 'Real clock delays exist only once CTS builds the physical buffer tree.' },
    { id: 'pfq5', diff: 'INTERMEDIATE', q: 'Why apply Non-Default Rules (NDR) like double width & double spacing on clock trunks?', opts: ['Lower resistance and reduced crosstalk coupling capacitance', 'Higher leakage', 'Fewer vias', 'Smaller die size'], ans: 0, exp: 'Wider wires cut RC delay; extra spacing shrinks adjacent coupling capacitance (`C_c`).' },
    { id: 'pfq6', diff: 'ADVANCED', q: 'Which two fixes resolve metal **antenna violations** during plasma etching?', opts: ['Downsizing flops or removing clocks', 'Layer hopping (jumpers) or antenna diode insertion', 'Lowering VDD', 'Adding more SRAM'], ans: 1, exp: 'Layer hopping breaks long exposed lower-metal segments; diodes bleed charge safely.' },
    { id: 'pfq7', diff: 'ADVANCED', q: 'What does LVS verify?', opts: ['Timing slack across PVT', 'Extracted layout polygons match the golden gate-level schematic/netlist', 'Maximum current density', 'FIFO depth'], ans: 1, exp: 'LVS (Layout vs Schematic) proves structural connectivity matches the intended netlist.' },
    { id: 'pfq8', diff: 'EXPERT', q: 'Which sign-off check formally proves post-route/ECO netlists match golden RTL?', opts: ['DRC', 'Antenna check', 'Logical Equivalence Checking (LEC)', 'Power ring check'], ans: 2, exp: 'LEC catches accidental functional inversions or dropped logic introduced by optimization/ECOs.' }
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
    if (!Array.isArray(labState.pdFundAcademyDone)) labState.pdFundAcademyDone = [];

    const doneSet = new Set(labState.pdFundAcademyDone);
    const markDone = (id) => {
      if (!doneSet.has(id)) {
        labState.pdFundAcademyDone.push(id);
        doneSet.add(id);
        onSave();
      }
    };

    let body = '';
    if (viewTab === 'chapters') {
      const ch = CHAPTERS[chIdx] || CHAPTERS[0];
      body = `
        <div class="rev-list" role="tablist" aria-label="PD Fundamentals chapters">
          ${CHAPTERS.map((c, i) => `<button type="button" class="eng-lab-pill ${i === chIdx ? 'active' : ''}" data-pdf-ch="${i}">${doneSet.has(c.id) ? '✓ ' : ''}Ch ${c.num}: ${S.esc(c.title)}</button>`).join('')}
        </div>
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                <span class="badge badge-amber">Chapter ${ch.num}/${CHAPTERS.length}</span>
                <span class="badge badge-neutral">${S.esc(ch.difficulty)}</span>
              </div>
              <h3 style="margin:0;font-size:1.08rem">${S.esc(ch.title)}</h3>
              <p style="margin:4px 0 0;color:var(--text-2);font-size:0.86rem;line-height:1.5">${S.esc(ch.summary)}</p>
            </div>
            <button type="button" class="btn btn-sm ${doneSet.has(ch.id) ? 'btn-primary' : ''}" id="pdfMarkCh">${doneSet.has(ch.id) ? '✓ Completed' : 'Mark Chapter Done'}</button>
          </div>
          <ul style="margin:0;padding-left:18px;font-size:0.86rem;color:var(--text);line-height:1.55;display:flex;flex-direction:column;gap:5px">
            ${ch.details.map((d) => `<li>${S.esc(d)}</li>`).join('')}
          </ul>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Architecture Diagram (Conceptual)</div>
            <div class="eng-svg-box">${ch.archSvg}</div>
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Flow / Stage Diagram</div>
            <div class="eng-svg-box">${ch.waveSvg}</div>
          </div>
          <div>
            <div class="eng-code-tabs">
              <button type="button" class="cdclab-tab ${codeTab === 'rtl' ? 'active' : ''}" data-pdf-code="rtl">RTL-to-PD Perspective</button>
              <button type="button" class="cdclab-tab ${codeTab === 'tb' ? 'active' : ''}" data-pdf-code="tb">Sign-Off Checklist</button>
            </div>
            <pre class="code-block" style="margin:0"><code>${S.esc(codeTab === 'rtl' ? ch.rtl : ch.tb)}</code></pre>
          </div>
          <div class="panel" style="padding:12px;background:var(--surface);border-left:3px solid var(--amber)">
            <div style="font-size:0.85rem;line-height:1.5"><strong>Practical Exercise:</strong> ${S.esc(ch.exercise)}</div>
          </div>
          <div class="panel" style="padding:12px;background:var(--surface);border-left:3px solid var(--rose)">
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
              <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge badge-neutral mono">Q${i + 1}/${QUIZ.length}</span><span class="badge badge-amber">${S.esc(q.diff)}</span></div>
              <div style="font-weight:700;font-size:0.88rem">${S.esc(q.q)}</div>
              ${q.opts.map((opt, oi) => {
                let cls = 'eng-mcq-opt';
                if (qGraded) {
                  if (oi === q.ans) cls += ' correct';
                  else if (qSel[q.id] === oi) cls += ' wrong';
                } else if (qSel[q.id] === oi) {
                  cls += ' rev-opt-picked';
                }
                return `<button type="button" class="${cls}" data-pdf-q="${S.esc(q.id)}" data-pdf-o="${oi}"><strong>${String.fromCharCode(65 + oi)}.</strong> ${S.esc(opt)}</button>`;
              }).join('')}
              ${qGraded ? `<div style="font-size:0.82rem;color:var(--text-2);padding-top:4px"><strong>Explanation:</strong> ${S.esc(q.exp)}</div>` : ''}
            </div>
          `).join('')}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="pdfGradeBtn">Grade PD Quiz</button>
            <button type="button" class="btn btn-sm" id="pdfResetQ">Reset</button>
            ${qGraded ? `<span class="badge ${score >= 6 ? 'badge-emerald' : 'badge-amber'} mono">Score: ${score}/${QUIZ.length}</span>` : ''}
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="pdfOpenPd">Open PD Academy Calculators (CTS/ECO/SI/IR) →</button>
            <button type="button" class="btn btn-sm" id="pdfOpenSta">Open STA Academy →</button>
          </div>
          <div class="lab-honesty-note"><strong>Conceptual vs EDA Note:</strong> All diagrams and checklists here teach conceptual RTL-to-GDSII fundamentals. Real tape-out implementation requires foundry PDKs, Liberty libraries, and qualified commercial EDA tools.</div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-amber">Academy #13</span>
              <span class="badge badge-neutral mono">${doneSet.size}/${CHAPTERS.length + 1} completed</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.22rem">Physical Design Fundamentals</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Conceptual end-to-end flow: floorplanning, placement, CTS, routing, and timing-closure tape-out sign-off.</p>
          </div>
        </div>
        <div class="cdclab-tabs" role="tablist" aria-label="PD Fundamentals views">
          <button type="button" class="cdclab-tab ${viewTab === 'chapters' ? 'active' : ''}" data-pdf-v="chapters">Chapters (5)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'quiz' ? 'active' : ''}" data-pdf-v="quiz">${doneSet.has('pdf_quiz') ? '✓ ' : ''}Mastery Quiz (8)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'ref' ? 'active' : ''}" data-pdf-v="ref">Interactive Labs &amp; Notes</button>
        </div>
        ${body}
      </div>
    `;

    mount.querySelectorAll('[data-pdf-v]').forEach((b) => {
      b.addEventListener('click', () => { viewTab = b.dataset.pdfV; render(mount, opts); });
    });
    if (viewTab === 'chapters') {
      mount.querySelectorAll('[data-pdf-ch]').forEach((b) => {
        b.addEventListener('click', () => { chIdx = Number(b.dataset.pdfCh); codeTab = 'rtl'; render(mount, opts); });
      });
      mount.querySelectorAll('[data-pdf-code]').forEach((b) => {
        b.addEventListener('click', () => { codeTab = b.dataset.pdfCode; render(mount, opts); });
      });
      mount.querySelector('#pdfMarkCh').addEventListener('click', () => {
        markDone(CHAPTERS[chIdx].id);
        render(mount, opts);
      });
    } else if (viewTab === 'quiz') {
      mount.querySelectorAll('[data-pdf-q]').forEach((b) => {
        b.addEventListener('click', () => {
          if (qGraded) return;
          qSel[b.dataset.pdfQ] = Number(b.dataset.pdfO);
          render(mount, opts);
        });
      });
      mount.querySelector('#pdfGradeBtn').addEventListener('click', () => {
        qGraded = true;
        if (QUIZ.filter((q) => qSel[q.id] === q.ans).length >= 6) markDone('pdf_quiz');
        render(mount, opts);
      });
      mount.querySelector('#pdfResetQ').addEventListener('click', () => {
        qSel = {}; qGraded = false; render(mount, opts);
      });
    } else {
      const b1 = mount.querySelector('#pdfOpenPd');
      if (b1) b1.addEventListener('click', () => onJumpTab('pd'));
      const b2 = mount.querySelector('#pdfOpenSta');
      if (b2) b2.addEventListener('click', () => onJumpTab('staa'));
    }
  }

  return { CHAPTERS, QUIZ, render };
})();
