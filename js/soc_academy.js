'use strict';
/**
 * PM.SocAcademy — SoC Architecture Academy (Academy Module #9)
 *
 * Structured multi-chapter academy covering:
 *   Ch 1: SoC Bus Architectures & Hierarchy (BEGINNER)
 *   Ch 2: Arbitration Schemes & Fairness (INTERMEDIATE)
 *   Ch 3: Interconnects, Crossbars & Deadlocks (ADVANCED)
 *   Ch 4: Address Decoding & Unmapped Errors (INTERMEDIATE)
 *   Ch 5: SoC Memory Maps & Coherency Overview (EXPERT)
 *
 * Includes: inline SVG architecture & timing diagrams, separated synthesizable
 * RTL & testbench examples, practical exercises, debug scenarios, interview Q&A,
 * 8 MCQs with explanations, and additive IndexedDB progress tracking
 * (state.labProgress.socAcademyDone).
 *
 * Honesty note: Educational RTL templates & conceptual diagrams — not verified
 * silicon sign-off or proprietary interconnect specs.
 */
window.PM = window.PM || {};

PM.SocAcademy = (function () {
  const S = PM.Sec;

  const CHAPTERS = [
    {
      id: 'soc_ch1',
      num: 1,
      title: 'SoC Bus Architectures & Hierarchy',
      difficulty: 'BEGINNER',
      summary: 'Modern SoCs layer multiple bus protocols by bandwidth, latency, and power instead of connecting every IP to one slow shared bus.',
      details: [
        'High-bandwidth masters (CPU, GPU, NPU, DMA) sit on a split-transaction AXI4/NoC backbone supporting bursts, outstanding requests, and independent read/write channels.',
        'Legacy or mid-speed blocks use AHB (pipelined shared address/data bus with `HREADY` wait states).',
        'Low-speed control/status registers (UART, I2C, SPI, timers, PMU CSRs) hang off an APB bridge to minimize routing wires, gate count, and dynamic power.',
        'Protocol bridges handle width conversion, clock-domain crossing (async FIFOs), and burst-to-single-beat splitting cleanly at hierarchy boundaries.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 165" role="img" aria-label="Layered SoC bus hierarchy">
          <rect x="24" y="18" width="120" height="36" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="84" y="40" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">CPU Cluster</text>
          <rect x="174" y="18" width="120" height="36" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="234" y="40" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">DMA / NPU</text>
          <rect x="324" y="18" width="120" height="36" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="384" y="40" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Display / ISP</text>
          <rect x="24" y="72" width="592" height="30" rx="6" fill="var(--surface-2)" stroke="var(--emerald)" stroke-width="2.2"/>
          <text x="320" y="91" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="800">High-Speed AXI4 / NoC Backbone (Split R/W, Bursts, QoS)</text>
          <line x1="84" y1="54" x2="84" y2="72" stroke="var(--primary)" stroke-width="2"/>
          <line x1="234" y1="54" x2="234" y2="72" stroke="var(--primary)" stroke-width="2"/>
          <line x1="384" y1="54" x2="384" y2="72" stroke="var(--primary)" stroke-width="2"/>
          <rect x="24" y="118" width="170" height="32" rx="6" fill="var(--surface)" stroke="var(--amber)" stroke-width="1.8"/>
          <text x="109" y="138" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">DDR4/5 Memory Ctrl</text>
          <rect x="220" y="118" width="170" height="32" rx="6" fill="var(--surface)" stroke="var(--amber)" stroke-width="1.8"/>
          <text x="305" y="138" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">On-Chip SRAM / TCM</text>
          <rect x="416" y="118" width="200" height="32" rx="6" fill="var(--surface)" stroke="var(--violet)" stroke-width="1.8"/>
          <text x="516" y="138" text-anchor="middle" fill="var(--violet)" font-size="9.5" font-weight="700">AXI→APB Bridge (UART/SPI/CSR)</text>
          <line x1="109" y1="102" x2="109" y2="118" stroke="var(--amber)" stroke-width="2"/>
          <line x1="305" y1="102" x2="305" y2="118" stroke="var(--amber)" stroke-width="2"/>
          <line x1="516" y1="102" x2="516" y2="118" stroke="var(--violet)" stroke-width="2"/>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 96" role="img" aria-label="Split vs shared bus concurrency">
          <rect x="20" y="18" width="280" height="24" rx="4" fill="var(--amber)" opacity="0.22" stroke="var(--amber)"/>
          <text x="160" y="34" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">Shared Bus: [Req A][Wait][Data A][Req B]…</text>
          <rect x="330" y="14" width="290" height="22" rx="4" fill="var(--emerald)" opacity="0.22" stroke="var(--emerald)"/>
          <text x="475" y="29" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">AXI AW/W: [Burst A][Burst B][Burst C]</text>
          <rect x="330" y="44" width="290" height="22" rx="4" fill="var(--primary)" opacity="0.22" stroke="var(--primary)"/>
          <text x="475" y="59" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">AXI AR/R: [Read X][Read Y] simultaneously!</text>
          <text x="320" y="84" text-anchor="middle" fill="var(--text-2)" font-size="9">Independent channels double effective peak concurrency vs half-duplex shared buses</text>
        </svg>`,
      rtl:
`// Conceptual register-slice / bridge interface stub (AXI-Lite -> APB-style)
module simple_apb_csr #(parameter ADDR_W = 8) (
  input  logic              pclk,
  input  logic              presetn,
  input  logic              psel,
  input  logic              penable,
  input  logic              pwrite,
  input  logic [ADDR_W-1:0] paddr,
  input  logic [31:0]       pwdata,
  output logic [31:0]       prdata,
  output logic              pready
);
  logic [31:0] ctrl_q;
  assign pready = 1'b1; // Zero wait-state CSR slave
  always_ff @(posedge pclk or negedge presetn) begin
    if (!presetn) ctrl_q <= 32'h0;
    else if (psel && penable && pwrite && paddr == 8'h00)
      ctrl_q <= pwdata;
  end
  assign prdata = (paddr == 8'h00) ? ctrl_q : 32'h0;
endmodule`,
      tb:
`// Conceptual APB write check (SETUP -> ACCESS)
initial begin
  psel = 0; penable = 0; pwrite = 1; paddr = 8'h00; pwdata = 32'hCAFE_0001;
  @(posedge pclk); psel = 1; penable = 0; // SETUP
  @(posedge pclk); penable = 1;           // ACCESS
  @(posedge pclk); psel = 0; penable = 0;
  assert (ctrl_q == 32'hCAFE_0001);
end`,
      exercise: 'A peripheral block has 16 control registers accessed once per millisecond by a CPU. Would you connect it directly to the main AXI4 crossbar or behind an APB bridge? Quantify the wire/power trade-off.',
      debug: 'Debug scenario: A high-bandwidth DMA burst to DDR stalls whenever the CPU polls a slow UART status register! Root cause: both shared a single non-pipelined bus without split transactions or a dedicated APB bridge.',
      interviews: [
        { q: 'Why do SoCs keep APB instead of putting AXI4 directly on every peripheral?', a: 'AXI4 requires 5 independent channels, IDs, burst counters, and strobe/response logic — wasteful in area, wire congestion, and power for tiny 32-bit CSRs.' },
        { q: 'What is the main advantage of a split-transaction bus?', a: 'It decouples address/command acceptance from data return, allowing multiple requests in flight and hiding memory latency.' }
      ]
    },
    {
      id: 'soc_ch2',
      num: 2,
      title: 'Arbitration Schemes & Fairness',
      difficulty: 'INTERMEDIATE',
      summary: 'Whenever multiple masters contend for one shared slave or link, an arbiter allocates grants according to latency, bandwidth, and starvation rules.',
      details: [
        'Fixed-Priority (FP): lowest-index master always wins. Lowest latency for urgent traffic (e.g., display/watchdog), but lower-priority masters can starve indefinitely under heavy load!',
        'Round-Robin (RR): rotates priority right after the winning master (`grant`), guaranteeing bounded wait latency of at most (N − 1) turns per active requester.',
        'Weighted Round-Robin (WRR): assigns weight credits (e.g., CPU:4, DMA:2, DBG:1) so high-throughput masters receive proportional bandwidth without starving smaller masters.',
        'Burst locking: once a multi-beat write burst starts on a shared channel, hold the grant stable until `WLAST && WVALID && WREADY` (unless interleaving is explicitly supported).'
      ],
      archSvg: `
        <svg viewBox="0 0 640 140" role="img" aria-label="4-master round-robin arbiter with lock">
          <rect x="24" y="18" width="90" height="24" rx="5" fill="var(--surface)" stroke="var(--primary)"/>
          <text x="69" y="34" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">req[0] CPU</text>
          <rect x="24" y="48" width="90" height="24" rx="5" fill="var(--surface)" stroke="var(--primary)"/>
          <text x="69" y="64" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">req[1] DMA</text>
          <rect x="24" y="78" width="90" height="24" rx="5" fill="var(--surface)" stroke="var(--primary)"/>
          <text x="69" y="94" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">req[2] ISP</text>
          <rect x="24" y="108" width="90" height="24" rx="5" fill="var(--surface)" stroke="var(--primary)"/>
          <text x="69" y="124" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">req[3] DBG</text>
          <rect x="210" y="28" width="180" height="92" rx="9" fill="var(--surface-2)" stroke="var(--emerald)" stroke-width="2.2"/>
          <text x="300" y="60" text-anchor="middle" fill="var(--emerald)" font-size="11.5" font-weight="800">RR / WRR Arbiter</text>
          <text x="300" y="78" text-anchor="middle" fill="var(--text-2)" font-size="9">Rotating mask pointer</text>
          <text x="300" y="96" text-anchor="middle" fill="var(--amber)" font-size="9" font-weight="700">Hold on lock / !last</text>
          <line x1="114" y1="30" x2="210" y2="54" stroke="var(--primary)" stroke-width="1.6"/>
          <line x1="114" y1="60" x2="210" y2="68" stroke="var(--primary)" stroke-width="1.6"/>
          <line x1="114" y1="90" x2="210" y2="82" stroke="var(--primary)" stroke-width="1.6"/>
          <line x1="114" y1="120" x2="210" y2="96" stroke="var(--primary)" stroke-width="1.6"/>
          <rect x="466" y="48" width="144" height="52" rx="8" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="538" y="72" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">gnt[3:0] ($onehot0)</text>
          <text x="538" y="88" text-anchor="middle" fill="var(--text-2)" font-size="9">Drives mux select</text>
          <line x1="390" y1="74" x2="466" y2="74" stroke="var(--emerald)" stroke-width="2.4"/>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 96" role="img" aria-label="Round-robin grant rotation sequence">
          <text x="14" y="34" fill="var(--text-2)" font-size="9.5" font-weight="700">req</text>
          <rect x="70" y="18" width="520" height="22" rx="4" fill="var(--primary)" opacity="0.18" stroke="var(--primary)"/>
          <text x="330" y="33" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">All 4 masters active (req = 4'b1111)</text>
          <text x="14" y="68" fill="var(--emerald)" font-size="9.5" font-weight="700">gnt</text>
          <rect x="70" y="52" width="130" height="24" fill="var(--surface)" stroke="var(--emerald)"/><text x="135" y="68" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">M0</text>
          <rect x="200" y="52" width="130" height="24" fill="var(--surface)" stroke="var(--emerald)"/><text x="265" y="68" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">M1</text>
          <rect x="330" y="52" width="130" height="24" fill="var(--surface)" stroke="var(--emerald)"/><text x="395" y="68" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">M2</text>
          <rect x="460" y="52" width="130" height="24" fill="var(--surface)" stroke="var(--emerald)"/><text x="525" y="68" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">M3</text>
        </svg>`,
      rtl:
`// Synthesizable 4-request mask-based Round-Robin arbiter (single-cycle)
module rr_arb4 (
  input  logic       clk,
  input  logic       rst_n,
  input  logic [3:0] req,
  output logic [3:0] gnt
);
  logic [3:0] mask_q, req_masked, gnt_m, gnt_u;
  assign req_masked = req & mask_q;
  // Isolate lowest set bit: x & (~x + 1)
  assign gnt_m = req_masked & (~req_masked + 4'd1);
  assign gnt_u = req        & (~req        + 4'd1);
  assign gnt   = (|req_masked) ? gnt_m : gnt_u;

  always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) mask_q <= 4'b1111;
    else if (|gnt) begin
      case (1'b1)
        gnt[0]: mask_q <= 4'b1110;
        gnt[1]: mask_q <= 4'b1100;
        gnt[2]: mask_q <= 4'b1000;
        gnt[3]: mask_q <= 4'b1111;
      endcase
    end
  end
endmodule`,
      tb:
`// Key invariant: grant must ALWAYS be one-hot-or-zero!
// assert property (@(posedge clk) $onehot0(gnt));
// assert property (@(posedge clk) (gnt & ~req) == 4'b0);`,
      exercise: 'Trace `rr_arb4` when `req = 4\'b1010` for 4 consecutive cycles starting from reset (`mask_q = 4\'b1111`). Confirm `gnt` alternates cleanly between `M1` and `M3`.',
      debug: 'Debug scenario: Under continuous CPU traffic, a low-priority debug DMA hangs forever! Root cause: fixed-priority arbitration without aging/anti-starvation timeout starved the DMA indefinitely.',
      interviews: [
        { q: 'How does the `x & (~x + 1)` trick work in an arbiter?', a: 'Two\'s-complement negation flips all bits and adds 1, leaving only the least-significant set bit overlapping with `x` — isolating the highest-priority active request in one tiny logic expression.' },
        { q: 'What is starvation and how do you prevent it while keeping real-time priority?', a: 'Starvation occurs when low-priority requests wait forever. Add aging counters that promote starving requests after N cycles, or guarantee minimum bandwidth slots via WRR.' }
      ]
    },
    {
      id: 'soc_ch3',
      num: 3,
      title: 'Interconnects, Crossbars & Deadlocks',
      difficulty: 'ADVANCED',
      summary: 'Crossbars allow parallel master-to-slave traffic when targets differ, while Networks-on-Chip (NoC) scale routing cleanly across large dies.',
      details: [
        'Full Crossbar (M×S): enables M simultaneous transfers to distinct slaves. Area scales ~O(M×S), becoming routing-congested beyond ~8–16 ports.',
        'Networks-on-Chip (NoC): packetized routers connected in a ring or 2D mesh trade slight multi-hop latency for clean wire modularity and high bisection bandwidth.',
        'AXI ID prefixing: interconnects prepend a master-port ID bits to `AWID`/`ARID` going downstream so `BID`/`RID` responses always route cleanly back to the originating master — even when slaves respond out of order!',
        'Deadlock prevention: break cyclic wait dependencies! Separate request vs response onto independent Virtual Channels (VCs) and avoid blocking responses behind stalled requests.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 155" role="img" aria-label="2x2 crossbar matrix allowing parallel paths">
          <rect x="30" y="24" width="96" height="40" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="78" y="48" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Master 0</text>
          <rect x="30" y="92" width="96" height="40" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="78" y="116" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Master 1</text>
          <rect x="220" y="18" width="200" height="120" rx="10" fill="var(--surface-2)" stroke="var(--violet)" stroke-width="2.2"/>
          <text x="320" y="40" text-anchor="middle" fill="var(--violet)" font-size="11" font-weight="800">2×2 Crossbar + ID Tag</text>
          <line x1="126" y1="44" x2="514" y2="44" stroke="var(--emerald)" stroke-width="2.6"/>
          <line x1="126" y1="112" x2="514" y2="112" stroke="var(--amber)" stroke-width="2.6"/>
          <text x="320" y="64" text-anchor="middle" fill="var(--emerald)" font-size="9" font-weight="700">M0 → S0 (parallel!)</text>
          <text x="320" y="102" text-anchor="middle" fill="var(--amber)" font-size="9" font-weight="700">M1 → S1 (parallel!)</text>
          <rect x="514" y="24" width="96" height="40" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="562" y="48" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Slave 0</text>
          <rect x="514" y="92" width="96" height="40" rx="7" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="562" y="116" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Slave 1</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 96" role="img" aria-label="AXI ID prefixing on crossbar">
          <rect x="20" y="22" width="160" height="42" rx="6" fill="var(--surface)" stroke="var(--primary)"/>
          <text x="100" y="40" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">M1 sends ARID=4'h3</text>
          <text x="100" y="55" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Master port = 2'b01</text>
          <line x1="180" y1="43" x2="232" y2="43" stroke="var(--emerald)" stroke-width="2"/>
          <rect x="232" y="22" width="180" height="42" rx="6" fill="var(--surface-2)" stroke="var(--emerald)"/>
          <text x="322" y="40" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">Slave sees {2'b01, 4'h3}</text>
          <text x="322" y="55" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Routes RID back to M1</text>
          <line x1="412" y1="43" x2="462" y2="43" stroke="var(--amber)" stroke-width="2"/>
          <rect x="462" y="22" width="158" height="42" rx="6" fill="var(--surface)" stroke="var(--amber)"/>
          <text x="541" y="40" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">M1 receives RID=4'h3</text>
          <text x="541" y="55" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Prefix stripped cleanly</text>
        </svg>`,
      rtl:
`// Conceptual ID tag prepend/strip at a 4-master AXI interconnect port
localparam int M_ID_W = 4;
localparam int P_ID_W = 2; // log2(4 masters)

assign s_awid = {master_port_idx, m_awid};        // Downstream to slave
assign m_bid  = s_bid[M_ID_W-1:0];                // Strip upper port bits
assign b_dest = s_bid[M_ID_W +: P_ID_W];          // Route response to master`,
      tb:
`// Head-of-line blocking mental check:
// If M0 sends req to SLOW_S1 followed by req to FAST_S0 with same ID,
// AXI ordering requires S0 response to wait unless different IDs are used.`,
      exercise: 'A 4×4 full crossbar connects 4 masters to 4 slaves (each 64-bit wide). Compare routing wire growth vs a 4-stop ring NoC when scaling to 16 masters and 16 slaves.',
      debug: 'Debug scenario: System hangs hard only under simultaneous read+write stress! Root cause: a shared FIFO carried both requests and responses — the slave waited for the response FIFO to drain before issuing `BVALID`, which was blocked behind a stalled request!',
      interviews: [
        { q: 'How does AXI interconnect route out-of-order responses back to the right master?', a: 'It appends/prepends master-port index bits to `AWID`/`ARID` going downstream, then inspects and strips those bits from `BID`/`RID` on the return path.' },
        { q: 'What is Head-of-Line (HoL) blocking in an interconnect?', a: 'A stalled packet at the front of a single FIFO blocks subsequent packets destined for completely idle outputs behind it. Virtual Output Queues (VOQs) or per-slave FIFOs mitigate HoL blocking.' }
      ]
    },
    {
      id: 'soc_ch4',
      num: 4,
      title: 'Address Decoding & Unmapped Errors',
      difficulty: 'INTERMEDIATE',
      summary: 'An address decoder maps every incoming physical address to exactly one slave aperture — or safely routes unmapped accesses to a default error slave.',
      details: [
        'Use power-of-2 aligned base/size apertures so decoding compares only the upper prefix bits (`(addr & mask) == base`), minimizing logic depth and avoiding wide subtractors.',
        'Mutual exclusivity rule: NO two slave apertures may ever overlap! Overlapping rules silently corrupt registers or cause multi-driver mux conflicts.',
        'Default Error Slave (DECERR / PSLVERR): every unmapped or privileged-blocked address MUST terminate cleanly with an error response (`2\'b11` = `DECERR` in AXI) rather than hanging the bus waiting for a slave that never replies.',
        'Security / firewall decoding checks privilege attributes (`AxPROT`, requestor ID) alongside address bits before asserting downstream `sel`.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 135" role="img" aria-label="Address decoder routing to slaves or default error slave">
          <rect x="20" y="44" width="120" height="44" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="80" y="70" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">addr[31:0]</text>
          <line x1="140" y1="66" x2="190" y2="66" stroke="var(--primary)" stroke-width="2"/>
          <rect x="190" y="24" width="160" height="84" rx="8" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="2"/>
          <text x="270" y="58" text-anchor="middle" fill="var(--amber)" font-size="11" font-weight="800">Address Decoder</text>
          <text x="270" y="76" text-anchor="middle" fill="var(--text-2)" font-size="9">Prefix / range match</text>
          <text x="270" y="92" text-anchor="middle" fill="var(--text-2)" font-size="9">Check overlap = 0</text>
          <rect x="424" y="10" width="186" height="24" rx="5" fill="var(--surface)" stroke="var(--emerald)"/><text x="517" y="26" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">0x0000_0000 → ROM/SRAM</text>
          <rect x="424" y="40" width="186" height="24" rx="5" fill="var(--surface)" stroke="var(--emerald)"/><text x="517" y="56" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">0x4000_0000 → APB Periph</text>
          <rect x="424" y="70" width="186" height="24" rx="5" fill="var(--surface)" stroke="var(--emerald)"/><text x="517" y="86" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">0x8000_0000 → DDR</text>
          <rect x="424" y="100" width="186" height="24" rx="5" fill="var(--surface)" stroke="var(--rose)"/><text x="517" y="116" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">Else → Default Error (DECERR)</text>
          <line x1="350" y1="42" x2="424" y2="22" stroke="var(--emerald)" stroke-width="1.6"/>
          <line x1="350" y1="58" x2="424" y2="52" stroke="var(--emerald)" stroke-width="1.6"/>
          <line x1="350" y1="74" x2="424" y2="82" stroke="var(--emerald)" stroke-width="1.6"/>
          <line x1="350" y1="90" x2="424" y2="112" stroke="var(--rose)" stroke-width="1.6"/>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 82" role="img" aria-label="Default error slave returning DECERR">
          <rect x="20" y="18" width="190" height="40" rx="6" fill="var(--surface)" stroke="var(--amber)"/>
          <text x="115" y="42" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Read 0xDEAD_0000 (unmapped)</text>
          <line x1="210" y1="38" x2="260" y2="38" stroke="var(--rose)" stroke-width="2"/>
          <rect x="260" y="18" width="175" height="40" rx="6" fill="var(--surface-2)" stroke="var(--rose)"/>
          <text x="347" y="42" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">Default Error Slave</text>
          <line x1="435" y1="38" x2="480" y2="38" stroke="var(--rose)" stroke-width="2"/>
          <rect x="480" y="18" width="140" height="40" rx="6" fill="var(--surface)" stroke="var(--rose)"/>
          <text x="550" y="42" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">RRESP = DECERR</text>
        </svg>`,
      rtl:
`// Synthesizable mutually-exclusive SoC address decoder
module soc_addr_dec (
  input  logic [31:0] addr,
  output logic        sel_sram,
  output logic        sel_apb,
  output logic        sel_ddr,
  output logic        sel_err
);
  always_comb begin
    sel_sram = (addr[31:20] == 12'h001);       // 0x0010_0000 .. 0x001F_FFFF (1 MB)
    sel_apb  = (addr[31:24] == 8'h40);         // 0x4000_0000 .. 0x40FF_FFFF (16 MB)
    sel_ddr  = (addr[31:30] == 2'b10);         // 0x8000_0000 .. 0xBFFF_FFFF (1 GB)
    sel_err  = !(sel_sram || sel_apb || sel_ddr);
  end
endmodule`,
      tb:
`// Self-checking decoder assertion: always exactly one select bit high!
initial begin
  addr = 32'h0010_0040; #1; assert ({sel_sram,sel_apb,sel_ddr,sel_err} == 4'b1000);
  addr = 32'h4001_0000; #1; assert ({sel_sram,sel_apb,sel_ddr,sel_err} == 4'b0100);
  addr = 32'hDEAD_0000; #1; assert ({sel_sram,sel_apb,sel_ddr,sel_err} == 4'b0001);
end`,
      exercise: 'Calculate the exact base mask and size for a 64 KB peripheral aperture starting at `0x4002_0000`. What happens if a 4 KB AXI burst starts at `0x4002_FFFC`?',
      debug: 'Debug scenario: Firmware crashes with a full CPU watchdog timeout instead of a bus-fault exception when reading a typo\'d register address! Root cause: the interconnect lacked a default error slave, so `ARVALID` hung forever waiting for `ARREADY`/`RVALID`.',
      interviews: [
        { q: 'Why do SoC address maps align slave regions to power-of-2 sizes?', a: 'Power-of-2 alignment lets decoders match only upper address prefix bits, cutting comparator area, timing delay, and overlap bugs.' },
        { q: 'Difference between `SLVERR` and `DECERR` in AXI?', a: '`SLVERR` means a valid mapped slave rejected the transaction (bad offset, write to RO reg). `DECERR` means no slave exists at that address (returned by the interconnect default slave).' }
      ]
    },
    {
      id: 'soc_ch5',
      num: 5,
      title: 'SoC Memory Maps & Coherency Overview',
      difficulty: 'EXPERT',
      summary: 'A clean memory map defines boot, TCM/SRAM, DDR, and MMIO regions — and clarifies which regions require hardware cache coherency.',
      details: [
        'Typical SoC layout: `0x0000_0000` Boot ROM (execute-in-place), `0x0010_0000` tightly coupled SRAM/TCM, `0x4000_0000` MMIO/CSR peripheral space (non-cacheable Device/Strongly-Ordered), `0x8000_0000+` DDR main memory (cacheable Normal).',
        'Why MMIO MUST be non-cacheable: reading a UART RX FIFO or status register has side effects; caching it would return stale values or coalesce writes out of order.',
        'Hardware Coherency (conceptual ACE / CHI style): when multiple CPUs and coherent accelerators share DRAM, snoop filters track cacheline ownership (`Modified / Exclusive / Shared / Invalid` — MESI) so readers always see the newest data without manual software cache flushes.',
        'Non-coherent DMA engines still work over plain AXI4, but software must explicitly clean (flush) TX buffers before DMA read and invalidate RX buffers after DMA write!'
      ],
      archSvg: `
        <svg viewBox="0 0 640 160" role="img" aria-label="Typical 32-bit SoC memory map">
          <rect x="30" y="14" width="580" height="24" rx="4" fill="var(--violet)" opacity="0.22" stroke="var(--violet)"/>
          <text x="44" y="30" fill="var(--violet)" font-size="10" font-weight="700">0x0000_0000 – Boot ROM (RO, Executable)</text>
          <rect x="30" y="42" width="580" height="24" rx="4" fill="var(--emerald)" opacity="0.22" stroke="var(--emerald)"/>
          <text x="44" y="58" fill="var(--emerald)" font-size="10" font-weight="700">0x0010_0000 – On-Chip SRAM / TCM (Low Latency, Cacheable/Direct)</text>
          <rect x="30" y="70" width="580" height="24" rx="4" fill="var(--amber)" opacity="0.22" stroke="var(--amber)"/>
          <text x="44" y="86" fill="var(--amber)" font-size="10" font-weight="700">0x4000_0000 – MMIO / CSR Peripherals (Non-Cacheable Device)</text>
          <rect x="30" y="98" width="580" height="28" rx="4" fill="var(--primary)" opacity="0.22" stroke="var(--primary)"/>
          <text x="44" y="116" fill="var(--primary)" font-size="10" font-weight="700">0x8000_0000 – Main DDR Memory (Cacheable / Coherent Domain)</text>
          <rect x="30" y="130" width="580" height="20" rx="4" fill="var(--rose)" opacity="0.16" stroke="var(--rose)"/>
          <text x="44" y="144" fill="var(--rose)" font-size="9.5" font-weight="700">Unmapped Holes → Default Error Slave (DECERR)</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 84" role="img" aria-label="Non-coherent DMA vs coherent snoop flow">
          <rect x="20" y="18" width="290" height="44" rx="7" fill="var(--surface)" stroke="var(--amber)"/>
          <text x="165" y="38" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">Non-Coherent DMA (AXI4)</text>
          <text x="165" y="53" text-anchor="middle" fill="var(--text-2)" font-size="8.5">SW Cache Clean → DMA → SW Invalidate</text>
          <rect x="330" y="18" width="290" height="44" rx="7" fill="var(--surface)" stroke="var(--emerald)"/>
          <text x="475" y="38" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">Coherent Fabric (ACE/CHI concept)</text>
          <text x="475" y="53" text-anchor="middle" fill="var(--text-2)" font-size="8.5">HW Snoop Filter keeps caches coherent</text>
        </svg>`,
      rtl:
`// Conceptual memory-map header package shared across RTL & verification
package soc_memmap_pkg;
  localparam logic [31:0] ROM_BASE  = 32'h0000_0000;
  localparam logic [31:0] SRAM_BASE = 32'h0010_0000;
  localparam logic [31:0] APB_BASE  = 32'h4000_0000;
  localparam logic [31:0] DDR_BASE  = 32'h8000_0000;
endpackage`,
      tb:
`// Verification best practice: derive RTL decoder + UVM RAL map + FW linker
// script from ONE single source-of-truth specification (IP-XACT / YAML / pkg).`,
      exercise: 'A CPU writes a packet buffer into cacheable DDR and immediately rings a DMA doorbell register in MMIO space. What goes wrong if the CPU forgets to flush its D-cache (non-coherent DMA)?',
      debug: 'Debug scenario: Polling a peripheral\'s `DONE` bit loops forever even though a logic analyzer confirms hardware set `DONE=1`! Root cause: the MMIO region was accidentally marked cacheable in the CPU MPU/MMU, so the CPU kept re-reading a stale `0` from its own cache!',
      interviews: [
        { q: 'Why must MMIO/CSR regions be marked non-cacheable and ordered?', a: 'Peripheral registers have side effects (clear-on-read, FIFO pop, doorbell trigger). Caching or reordering accesses breaks hardware semantics.' },
        { q: 'What problem does a snoop filter solve in a coherent SoC?', a: 'It tracks which caches hold each line so the interconnect only snoops relevant masters instead of broadcasting every snoop to every core.' }
      ]
    }
  ];

  const QUIZ = [
    { id: 'socq1', diff: 'BEGINNER', q: 'Why are slow CSR peripherals typically placed behind an AXI-to-APB bridge?', opts: ['To increase burst length', 'To save routing wires, gate area, and dynamic power', 'To enable cache coherency', 'To bypass reset'], ans: 1, exp: 'APB is minimal and single-beat, avoiding full 5-channel AXI4 overhead on low-bandwidth registers.' },
    { id: 'socq2', diff: 'INTERMEDIATE', q: 'Which arbitration scheme risks starving a low-priority master indefinitely?', opts: ['Round-Robin', 'Fixed-Priority without aging', 'Weighted Round-Robin', 'Fair queueing'], ans: 1, exp: 'If higher-priority requests remain continuously asserted, Fixed-Priority never grants the lower master.' },
    { id: 'socq3', diff: 'INTERMEDIATE', q: 'What should an interconnect return when a master accesses an unmapped address?', opts: ['Silently drop the request', 'Hang `READY` low forever', 'Terminate via default error slave with `DECERR`', 'Route to Boot ROM'], ans: 2, exp: 'A default error slave responds with `DECERR` so the master faults cleanly instead of deadlocking.' },
    { id: 'socq4', diff: 'INTERMEDIATE', q: 'Which expression isolates the least-significant set bit of `req` in an arbiter?', opts: ['`req & (req + 1)`', '`req & (~req + 1)`', '`req | ~req`', '`req ^ 4\'b1111`'], ans: 1, exp: 'Two\'s complement `req & (~req + 1)` clears every bit above the lowest `1`.' },
    { id: 'socq5', diff: 'ADVANCED', q: 'How does a multi-master AXI crossbar track which master should receive an out-of-order `BID`/`RID`?', opts: ['Guessing by timestamp', 'Prepending master-port ID bits to `AWID`/`ARID` and stripping on return', 'Disabling reads during writes', 'Only allowing 1 master'], ans: 1, exp: 'Port-ID tag prefixing uniquely identifies the originating master on every response beat.' },
    { id: 'socq6', diff: 'ADVANCED', q: 'Why should request and response paths avoid sharing a single blocking FIFO?', opts: ['To double clock speed', 'To prevent cyclic request/response deadlock', 'To save flip-flops', 'To eliminate parity bits'], ans: 1, exp: 'A stalled request can block a response required to free the very same downstream resource — classic fabric deadlock.' },
    { id: 'socq7', diff: 'EXPERT', q: 'Why must MMIO/CSR address regions be mapped non-cacheable?', opts: ['They are too large', 'Register accesses have hardware side effects; caching returns stale data or swallows writes', 'DDR cannot store them', 'They use ECC'], ans: 1, exp: 'Status/FIFO/doorbell registers mutate outside the CPU cache and must be accessed directly in order.' },
    { id: 'socq8', diff: 'EXPERT', q: 'What is the role of a hardware snoop filter in a coherent interconnect?', opts: ['Generate reset pulses', 'Track which caches own each line to avoid broadcasting unnecessary snoops', 'Compress DDR refresh cycles', 'Replace address decoding'], ans: 1, exp: 'Snoop filters dramatically reduce snoop traffic and power across multi-core coherent fabrics.' }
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
    if (!Array.isArray(labState.socAcademyDone)) labState.socAcademyDone = [];

    const doneSet = new Set(labState.socAcademyDone);
    const markDone = (id) => {
      if (!doneSet.has(id)) {
        labState.socAcademyDone.push(id);
        doneSet.add(id);
        onSave();
      }
    };

    let body = '';
    if (viewTab === 'chapters') {
      const ch = CHAPTERS[chIdx] || CHAPTERS[0];
      body = `
        <div class="rev-list" role="tablist" aria-label="SoC chapters">
          ${CHAPTERS.map((c, i) => `<button type="button" class="eng-lab-pill ${i === chIdx ? 'active' : ''}" data-soca-ch="${i}">${doneSet.has(c.id) ? '✓ ' : ''}Ch ${c.num}: ${S.esc(c.title)}</button>`).join('')}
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
            <button type="button" class="btn btn-sm ${doneSet.has(ch.id) ? 'btn-primary' : ''}" id="socaMarkCh">${doneSet.has(ch.id) ? '✓ Completed' : 'Mark Chapter Done'}</button>
          </div>
          <ul style="margin:0;padding-left:18px;font-size:0.86rem;color:var(--text);line-height:1.55;display:flex;flex-direction:column;gap:5px">
            ${ch.details.map((d) => `<li>${S.esc(d)}</li>`).join('')}
          </ul>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Architecture Diagram</div>
            <div class="eng-svg-box">${ch.archSvg}</div>
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Timing / Concurrency Diagram</div>
            <div class="eng-svg-box">${ch.waveSvg}</div>
          </div>
          <div>
            <div class="eng-code-tabs">
              <button type="button" class="cdclab-tab ${codeTab === 'rtl' ? 'active' : ''}" data-soca-code="rtl">Synthesizable RTL</button>
              <button type="button" class="cdclab-tab ${codeTab === 'tb' ? 'active' : ''}" data-soca-code="tb">Testbench / Note</button>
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
                return `<button type="button" class="${cls}" data-soca-q="${S.esc(q.id)}" data-soca-o="${oi}"><strong>${String.fromCharCode(65 + oi)}.</strong> ${S.esc(opt)}</button>`;
              }).join('')}
              ${qGraded ? `<div style="font-size:0.82rem;color:var(--text-2);padding-top:4px"><strong>Explanation:</strong> ${S.esc(q.exp)}</div>` : ''}
            </div>
          `).join('')}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="socaGradeBtn">Grade SoC Quiz</button>
            <button type="button" class="btn btn-sm" id="socaResetQ">Reset</button>
            ${qGraded ? `<span class="badge ${score >= 6 ? 'badge-emerald' : 'badge-amber'} mono">Score: ${score}/${QUIZ.length}</span>` : ''}
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div class="data-table-wrap">
            <table class="data-table">
              <thead><tr><th>Protocol / Fabric</th><th>Best For</th><th>Key Property</th></tr></thead>
              <tbody>
                <tr><td><strong>APB</strong></td><td>Low-speed CSRs</td><td>Minimal area, 2-phase SETUP/ACCESS</td></tr>
                <tr><td><strong>AHB</strong></td><td>Mid-speed single bus</td><td>Pipelined addr/data, HREADY waits</td></tr>
                <tr><td><strong>AXI4</strong></td><td>High-throughput masters</td><td>5 split channels, bursts, out-of-order IDs</td></tr>
                <tr><td><strong>Crossbar / NoC</strong></td><td>Multi-master fabrics</td><td>Parallel paths, VCs, ID tag routing</td></tr>
              </tbody>
            </table>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="socaOpenLab">Open Interactive SoC Arbiter Lab →</button>
          </div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-amber">Academy #9</span>
              <span class="badge badge-neutral mono">${doneSet.size}/${CHAPTERS.length + 1} completed</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.22rem">SoC Architecture Academy</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Bus hierarchies, arbitration &amp; fairness, crossbars/NoC deadlocks, address decoding, and SoC memory maps.</p>
          </div>
        </div>
        <div class="cdclab-tabs" role="tablist" aria-label="SoC Academy views">
          <button type="button" class="cdclab-tab ${viewTab === 'chapters' ? 'active' : ''}" data-soca-v="chapters">Chapters (5)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'quiz' ? 'active' : ''}" data-soca-v="quiz">${doneSet.has('soc_quiz') ? '✓ ' : ''}Mastery Quiz (8)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'ref' ? 'active' : ''}" data-soca-v="ref">Fabric Matrix &amp; Lab</button>
        </div>
        ${body}
      </div>
    `;

    mount.querySelectorAll('[data-soca-v]').forEach((b) => {
      b.addEventListener('click', () => { viewTab = b.dataset.socaV; render(mount, opts); });
    });
    if (viewTab === 'chapters') {
      mount.querySelectorAll('[data-soca-ch]').forEach((b) => {
        b.addEventListener('click', () => { chIdx = Number(b.dataset.socaCh); codeTab = 'rtl'; render(mount, opts); });
      });
      mount.querySelectorAll('[data-soca-code]').forEach((b) => {
        b.addEventListener('click', () => { codeTab = b.dataset.socaCode; render(mount, opts); });
      });
      mount.querySelector('#socaMarkCh').addEventListener('click', () => {
        markDone(CHAPTERS[chIdx].id);
        render(mount, opts);
      });
    } else if (viewTab === 'quiz') {
      mount.querySelectorAll('[data-soca-q]').forEach((b) => {
        b.addEventListener('click', () => {
          if (qGraded) return;
          qSel[b.dataset.socaQ] = Number(b.dataset.socaO);
          render(mount, opts);
        });
      });
      mount.querySelector('#socaGradeBtn').addEventListener('click', () => {
        qGraded = true;
        if (QUIZ.filter((q) => qSel[q.id] === q.ans).length >= 6) markDone('soc_quiz');
        render(mount, opts);
      });
      mount.querySelector('#socaResetQ').addEventListener('click', () => {
        qSel = {}; qGraded = false; render(mount, opts);
      });
    } else {
      const b1 = mount.querySelector('#socaOpenLab');
      if (b1) b1.addEventListener('click', () => onJumpTab('soc'));
    }
  }

  return { CHAPTERS, QUIZ, render };
})();
