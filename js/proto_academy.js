'use strict';
/**
 * PM.ProtoAcademy — Advanced Protocol Academy (Academy Module #14)
 *
 * Structured multi-chapter academy covering:
 *   Ch 1: AXI4 Channels, Signals & Ordering Rules (BEGINNER)
 *   Ch 2: AXI4-Stream, AHB & APB Signal Timing (INTERMEDIATE)
 *   Ch 3: PCIe Layered Stack & Flow Control (ADVANCED)
 *   Ch 4: Cache-Coherent Protocols (ACE / CXL Concepts) (EXPERT)
 *   Ch 5: Storage Protocol Stack (UFS / UniPro / M-PHY) (ADVANCED)
 *
 * Includes: inline SVG layer/architecture & timing diagrams, separated
 * synthesizable RTL & assertion/testbench snippets, practical exercises,
 * debug scenarios, interview Q&A, 8 MCQs with explanations, and additive
 * IndexedDB completion tracking (state.labProgress.protoAcademyDone).
 *
 * Honesty note: High-level educational summaries referencing public protocol
 * concepts — always consult official ARM/PCI-SIG/CXL/JEDEC/MIPI specs for
 * full normative compliance rules.
 */
window.PM = window.PM || {};

PM.ProtoAcademy = (function () {
  const S = PM.Sec;

  const CHAPTERS = [
    {
      id: 'prt_ch1',
      num: 1,
      title: 'AXI4 Channels, Signals & Ordering Rules',
      difficulty: 'BEGINNER',
      summary: 'AXI4 splits reads and writes across five independent VALID/READY channels supporting bursts, IDs, out-of-order responses, and full-duplex throughput.',
      details: [
        'Five independent channels: Write Address (`AW`), Write Data (`W`), Write Response (`B`), Read Address (`AR`), Read Data (`R`). Each uses its own `VALID`/`READY` handshake.',
        'Core handshake rules: (1) A beat transfers ONLY on rising edge when `VALID && READY`. (2) Once `VALID` asserts, it MUST remain HIGH and payload MUST stay stable until `READY` accepts it. (3) `VALID` MUST NEVER wait on `READY` (deadlock rule!).',
        'Key signals: `AxID` (ordering tag), `AxLEN` (`beats = LEN + 1`), `AxSIZE` (`bytes/beat = 2^SIZE`), `AxBURST` (`FIXED/INCR/WRAP`), `WSTRB` (byte enables), `WLAST`/`RLAST` (final beat), `BRESP`/`RRESP` (`OKAY/EXOKAY/SLVERR/DECERR`).',
        '4 KB boundary rule: no single burst may cross a 4 KB (`0x1000`) address boundary! Same-ID transactions stay strictly in-order; different IDs may complete out of order.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 155" role="img" aria-label="AXI4 five independent channels">
          <rect x="20" y="20" width="130" height="115" rx="9" fill="var(--surface)" stroke="var(--primary)" stroke-width="2.2"/>
          <text x="85" y="72" text-anchor="middle" fill="var(--primary)" font-size="11.5" font-weight="800">AXI4 Manager</text>
          <text x="85" y="90" text-anchor="middle" fill="var(--text-2)" font-size="9">(Master)</text>
          <rect x="490" y="20" width="130" height="115" rx="9" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2.2"/>
          <text x="555" y="72" text-anchor="middle" fill="var(--emerald)" font-size="11.5" font-weight="800">AXI4 Subord.</text>
          <text x="555" y="90" text-anchor="middle" fill="var(--text-2)" font-size="9">(Slave)</text>
          <line x1="150" y1="34" x2="490" y2="34" stroke="var(--primary)" stroke-width="2"/><text x="320" y="29" text-anchor="middle" fill="var(--primary)" font-size="9" font-weight="700">AW (AWADDR, AWID, AWLEN, AWSIZE, AWBURST) →</text>
          <line x1="150" y1="56" x2="490" y2="56" stroke="var(--primary)" stroke-width="2"/><text x="320" y="51" text-anchor="middle" fill="var(--primary)" font-size="9" font-weight="700">W (WDATA, WSTRB, WLAST) →</text>
          <line x1="490" y1="78" x2="150" y2="78" stroke="var(--amber)" stroke-width="2"/><text x="320" y="73" text-anchor="middle" fill="var(--amber)" font-size="9" font-weight="700">← B (BID, BRESP)</text>
          <line x1="150" y1="100" x2="490" y2="100" stroke="var(--emerald)" stroke-width="2"/><text x="320" y="95" text-anchor="middle" fill="var(--emerald)" font-size="9" font-weight="700">AR (ARADDR, ARID, ARLEN, ARSIZE, ARBURST) →</text>
          <line x1="490" y1="122" x2="150" y2="122" stroke="var(--violet)" stroke-width="2"/><text x="320" y="117" text-anchor="middle" fill="var(--violet)" font-size="9" font-weight="700">← R (RID, RDATA, RRESP, RLAST)</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 100" role="img" aria-label="AXI VALID READY handshake with backpressure">
          <text x="14" y="26" fill="var(--text-2)" font-size="9.5" font-weight="700">CLK</text>
          <polyline points="68,32 110,32 110,12 210,12 210,32 310,32 310,12 410,12 410,32 510,32 510,12 600,12" fill="none" stroke="var(--primary)" stroke-width="2"/>
          <text x="14" y="56" fill="var(--amber)" font-size="9.5" font-weight="700">VALID</text>
          <polyline points="68,62 150,62 150,42 460,42 460,62 600,62" fill="none" stroke="var(--amber)" stroke-width="2"/>
          <text x="14" y="84" fill="var(--emerald)" font-size="9.5" font-weight="700">READY</text>
          <polyline points="68,90 360,90 360,70 540,70 540,90 600,90" fill="none" stroke="var(--emerald)" stroke-width="2"/>
          <circle cx="410" cy="52" r="5" fill="var(--emerald)"/>
          <text x="275" y="38" text-anchor="middle" fill="var(--rose)" font-size="8.5" font-weight="700">Hold stable (Wait!)</text>
          <text x="410" y="97" text-anchor="middle" fill="var(--emerald)" font-size="8.5" font-weight="700">Transfer!</text>
        </svg>`,
      rtl:
`// Beat transfer flag + safe registered AWREADY (never depends on AWVALID!)
wire aw_hs = awvalid && awready;
always_ff @(posedge clk or negedge rst_n) begin
  if (!rst_n) awready <= 1'b1;
  else        awready <= !cmd_fifo_almost_full;
end`,
      tb:
`// AXI deadlock-avoidance SVA check: payload stability while stalled
assert property (
  @(posedge clk) disable iff (!rst_n)
  (awvalid && !awready) |=> (awvalid && $stable(awaddr) && $stable(awlen))
);`,
      exercise: 'Compute the total payload bytes and check 4 KB legality for: `AWADDR = 0x2FF8`, `AWLEN = 1`, `AWSIZE = 3\'b011` (8 bytes/beat), `AWBURST = INCR`.',
      debug: 'Debug scenario: Two AXI IP blocks lock up immediately when connected back-to-back! Root cause: the master waited for `AWREADY` before asserting `AWVALID`, while the slave waited for `AWVALID` before asserting `AWREADY` — classic circular handshake deadlock!',
      interviews: [
        { q: 'Why does AXI forbid a burst from crossing a 4 KB boundary?', a: '4 KB matches the minimum page/slave aperture granularity, guaranteeing every beat of a burst targets the exact same slave without mid-burst re-decoding.' },
        { q: 'How many write-response (`B`) beats return for a 16-beat write burst?', a: 'Exactly ONE `B` response per write burst (after `WLAST` is accepted), unlike reads where `RRESP` accompanies every `R` beat.' }
      ]
    },
    {
      id: 'prt_ch2',
      num: 2,
      title: 'AXI4-Stream, AHB & APB Signal Timing',
      difficulty: 'INTERMEDIATE',
      summary: 'Choosing the right AMBA protocol matches interface complexity to the actual data movement pattern.',
      details: [
        'AXI4-Stream: unaddressed unidirectional point-to-point streaming (`TVALID`, `TREADY`, `TDATA`, `TKEEP`, `TSTRB`, `TLAST`, `TUSER`, `TID`). Zero address overhead — ideal for DSP, video, Ethernet & DMA datapaths.',
        'AHB: single shared pipelined bus — Address phase on cycle N overlaps Data phase of cycle N−1. `HREADY` stalls BOTH phases cleanly; `HTRANS` encodes `IDLE / BUSY / NONSEQ / SEQ`.',
        'APB: simplest peripheral bus — 2-phase non-pipelined `SETUP` (`PSEL=1, PENABLE=0`) → `ACCESS` (`PSEL=1, PENABLE=1`). `PREADY=0` inserts wait states; `PSLVERR` reports slave error.',
        'Back-to-back APB transfers return straight from `ACCESS` (when `PREADY==1`) to `SETUP` without passing through `IDLE`!'
      ],
      archSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="APB FSM IDLE, SETUP and ACCESS">
          <rect x="30" y="34" width="140" height="52" rx="8" fill="var(--surface)" stroke="var(--text-2)" stroke-width="2"/>
          <text x="100" y="56" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="800">IDLE</text>
          <text x="100" y="72" text-anchor="middle" fill="var(--text-2)" font-size="8.5">PSEL=0, PENABLE=0</text>
          <rect x="245" y="34" width="150" height="52" rx="8" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="2"/>
          <text x="320" y="56" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="800">SETUP</text>
          <text x="320" y="72" text-anchor="middle" fill="var(--text-2)" font-size="8.5">PSEL=1, PENABLE=0</text>
          <rect x="470" y="34" width="140" height="52" rx="8" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="540" y="56" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">ACCESS</text>
          <text x="540" y="72" text-anchor="middle" fill="var(--text-2)" font-size="8.5">PSEL=1, PENABLE=1</text>
          <line x1="170" y1="60" x2="245" y2="60" stroke="var(--amber)" stroke-width="2"/>
          <line x1="395" y1="60" x2="470" y2="60" stroke="var(--emerald)" stroke-width="2"/>
          <path d="M 540 86 L 540 108 L 320 108 L 320 86" fill="none" stroke="var(--primary)" stroke-width="1.8" stroke-dasharray="4 3"/>
          <text x="430" y="103" text-anchor="middle" fill="var(--primary)" font-size="8.5" font-weight="700">Back-to-back (PREADY=1)</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 82" role="img" aria-label="Protocol comparison table visual">
          <rect x="18" y="16" width="194" height="48" rx="6" fill="var(--surface)" stroke="var(--primary)"/><text x="115" y="36" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">AXI4-Stream</text><text x="115" y="52" text-anchor="middle" fill="var(--text-2)" font-size="8.5">No address • Streaming TLAST</text>
          <rect x="223" y="16" width="194" height="48" rx="6" fill="var(--surface)" stroke="var(--amber)"/><text x="320" y="36" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">AMBA AHB</text><text x="320" y="52" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Pipelined Addr/Data • HREADY</text>
          <rect x="428" y="16" width="194" height="48" rx="6" fill="var(--surface)" stroke="var(--emerald)"/><text x="525" y="36" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">AMBA APB</text><text x="525" y="52" text-anchor="middle" fill="var(--text-2)" font-size="8.5">2-phase CSR • Minimal gates</text>
        </svg>`,
      rtl:
`// AXI4-Stream packet-boundary detector (end of frame)
wire axis_hs      = s_tvalid && s_tready;
wire end_of_frame = axis_hs && s_tlast;`,
      tb:
`// APB protocol rule: PADDR/PWRITE/PWDATA must remain stable while
// moving from SETUP to ACCESS and throughout PREADY==0 wait states!
// assert property (@(posedge pclk) (psel && penable && !pready) |=>
//                  (psel && penable && $stable(paddr) && $stable(pwdata)));`,
      exercise: 'Calculate total clock cycles for 3 back-to-back APB4 writes with 0, 2, and 1 wait states (`PREADY=0`) respectively.',
      debug: 'Debug scenario: A streaming DMA drops the final odd bytes of an Ethernet frame! Root cause: the sink ignored `TKEEP` byte-qualifier masks on the `TLAST` beat, treating padding bytes as valid payload.',
      interviews: [
        { q: 'Difference between `TKEEP` and `TSTRB` in AXI4-Stream?', a: '`TKEEP=0` marks null/padding bytes that may be stripped cleanly; `TSTRB=0` with `TKEEP=1` marks position bytes whose spacing must be preserved.' },
        { q: 'How does AHB pipeline transactions with a single address bus?', a: 'While Slave A transfers data on `HRDATA`/`HWDATA` during cycle N, the master simultaneously drives the address and control of transaction B for cycle N+1.' }
      ]
    },
    {
      id: 'prt_ch3',
      num: 3,
      title: 'PCIe Layered Stack & Flow Control',
      difficulty: 'ADVANCED',
      summary: 'PCIe achieves scalable multi-gigabit packetized serial links by separating Transaction (TLP), Data Link (DLLP), and Physical (LTSSM/SerDes) layers.',
      details: [
        'Transaction Layer (TLP): Memory Write (`MWr`, Posted — no completion), Memory Read (`MRd`, Non-Posted — waits for `CplD`), Configuration, and Message packets.',
        'Data Link Layer (DLLP): guarantees reliable point-to-point delivery using sequence numbers, 32-bit LCRC, ACK/NAK retry buffer, and **credit-based flow control** (`PH/PD`, `NPH/NPD`, `CPLH/CPLD` — sender never overflows receiver!).',
        'Physical Layer: manages lane striping, scrambling, encoding (`8b/10b` Gen1/2, `128b/130b` Gen3–5, `PAM4` + Flit mode Gen6), and the **LTSSM** state machine (`Detect → Polling → Configuration → L0`).',
        'Why credit flow control beats simple backpressure: high serial round-trip latency prevents per-byte `READY` wires — credits grant buffer space ahead of time!'
      ],
      archSvg: `
        <svg viewBox="0 0 640 135" role="img" aria-label="PCIe three-layer packet encapsulation">
          <rect x="30" y="14" width="580" height="32" rx="6" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="320" y="34" text-anchor="middle" fill="var(--primary)" font-size="10.5" font-weight="800">Transaction Layer (TLP): Header + Payload + ECRC (Posted / Non-Posted)</text>
          <rect x="30" y="52" width="580" height="32" rx="6" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="2"/>
          <text x="320" y="72" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="800">Data Link Layer (DLLP): Seq# + LCRC + ACK/NAK Replay + Credits</text>
          <rect x="30" y="90" width="580" height="32" rx="6" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="320" y="110" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">Physical Layer: LTSSM • Scrambling • Encoding • SerDes Lanes</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 80" role="img" aria-label="PCIe LTSSM bring-up sequence">
          <rect x="20" y="20" width="110" height="36" rx="6" fill="var(--surface)" stroke="var(--text-2)"/><text x="75" y="42" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">Detect</text>
          <rect x="148" y="20" width="110" height="36" rx="6" fill="var(--surface)" stroke="var(--primary)"/><text x="203" y="42" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">Polling</text>
          <rect x="276" y="20" width="120" height="36" rx="6" fill="var(--surface)" stroke="var(--amber)"/><text x="336" y="42" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">Config</text>
          <rect x="414" y="20" width="90" height="36" rx="6" fill="var(--surface)" stroke="var(--emerald)"/><text x="459" y="42" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="800">L0 (Active)</text>
          <rect x="520" y="20" width="100" height="36" rx="6" fill="var(--surface)" stroke="var(--violet)"/><text x="570" y="42" text-anchor="middle" fill="var(--violet)" font-size="9" font-weight="700">Recovery/L1</text>
        </svg>`,
      rtl:
`// Conceptual credit-check gate before transmitting a PCIe TLP
wire can_send_mwr = (ph_credits_avail >= 1) && (pd_credits_avail >= pkt_dw_cred);
wire can_send_mrd = (nph_credits_avail >= 1);`,
      tb:
`// PCIe ordering takeaway (producer-consumer):
// Posted writes may pass non-posted reads in some cases,
// while completions do NOT pass older posted writes to guarantee memory visibility!`,
      exercise: 'Why can a PCIe endpoint send a `MWr` even when Non-Posted credits (`NPH`) are completely exhausted?',
      debug: 'Debug scenario: A PCIe link drops intermittently from `L0` to `Recovery` with rising `NAK` counters! Root cause: marginal lane signal integrity / equalization (`CTLE/DFE`) causing LCRC errors and triggering replay.',
      interviews: [
        { q: 'Posted vs Non-Posted transactions in PCIe?', a: 'Posted (e.g., `MWr`) require no completion packet back — fire-and-forget. Non-Posted (e.g., `MRd`, `CfgRd/Wr`) expect a completion (`Cpl` / `CplD`).' },
        { q: 'Why does PCIe use credit-based flow control instead of a `READY` wire?', a: 'Over a high-speed serial link with multi-nanosecond flight time, credit tokens prevent buffer overflow cleanly without stalling every packet on round-trip handshakes.' }
      ]
    },
    {
      id: 'prt_ch4',
      num: 4,
      title: 'Cache-Coherent Protocols (ACE / CXL Concepts)',
      difficulty: 'EXPERT',
      summary: 'Coherent interconnects extend packet/bus protocols with ownership states and snoop channels so multiple processors and accelerators share memory safely.',
      details: [
        'Without coherency, CPU1 reading a cached line modified by CPU0 sees stale data! MESI/MOESI states (`Modified`, `Exclusive`, `Shared`, `Invalid`, `Owned`) track cacheline ownership cleanly.',
        'AMBA ACE/CHI concepts: add snoop request/response/data channels (`AC`, `CR`, `CD` in ACE; flit-based `REQ/RSP/SNP/DAT` in CHI) so the interconnect maintains hardware coherency across cores and IO.',
        'CXL (Compute Express Link) layers three multiplexed protocols over a PCIe physical layer: `CXL.io` (discovery/MMIO/DMA, PCIe-like), `CXL.cache` (device caches host memory), and `CXL.mem` (host accesses device-attached memory).',
        'Device types: Type 1 (NIC/accelerator caching host RAM: `.io + .cache`), Type 2 (GPU w/ local RAM: `.io + .cache + .mem`), Type 3 (memory expander: `.io + .mem`).'
      ],
      archSvg: `
        <svg viewBox="0 0 640 130" role="img" aria-label="CXL protocol multiplexing over PCIe PHY">
          <rect x="24" y="18" width="184" height="44" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="116" y="38" text-anchor="middle" fill="var(--primary)" font-size="10.5" font-weight="800">CXL.io</text>
          <text x="116" y="53" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Enum / CSR / DMA</text>
          <rect x="228" y="18" width="184" height="44" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="320" y="38" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">CXL.cache</text>
          <text x="320" y="53" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Device caches host</text>
          <rect x="432" y="18" width="184" height="44" rx="7" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="524" y="38" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="800">CXL.mem</text>
          <text x="524" y="53" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Host loads device mem</text>
          <rect x="24" y="76" width="592" height="36" rx="7" fill="var(--surface-2)" stroke="var(--violet)" stroke-width="2"/>
          <text x="320" y="98" text-anchor="middle" fill="var(--violet)" font-size="10.5" font-weight="800">Flex Bus / PCIe Physical Layer (Shared High-Speed SerDes)</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 78" role="img" aria-label="MESI cache coherence states">
          <rect x="20" y="18" width="138" height="40" rx="6" fill="var(--surface)" stroke="var(--rose)"/><text x="89" y="42" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">M: Modified (Dirty)</text>
          <rect x="174" y="18" width="138" height="40" rx="6" fill="var(--surface)" stroke="var(--emerald)"/><text x="243" y="42" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">E: Exclusive (Clean)</text>
          <rect x="328" y="18" width="138" height="40" rx="6" fill="var(--surface)" stroke="var(--primary)"/><text x="397" y="42" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">S: Shared (RO)</text>
          <rect x="482" y="18" width="138" height="40" rx="6" fill="var(--surface)" stroke="var(--text-2)"/><text x="551" y="42" text-anchor="middle" fill="var(--text-2)" font-size="9.5" font-weight="700">I: Invalid</text>
        </svg>`,
      rtl:
`// Conceptual MESI state encoding (coherence protocol model)
typedef enum logic [1:0] {
  MESI_I = 2'b00, MESI_S = 2'b01, MESI_E = 2'b10, MESI_M = 2'b11
} mesi_e;`,
      tb:
`// Coherence verification invariant (SWMR: Single-Writer Multiple-Reader):
// At any moment, either ONE cache holds a line in M/E, OR multiple hold it in S!`,
      exercise: 'Classify a memory-expansion card with no local compute accelerator into CXL Type 1, Type 2, or Type 3, and list which sub-protocols it enables.',
      debug: 'Debug scenario: Two CPUs sporadically observe torn updates when sharing a counter! Root cause: a coherent snoop filter evicted tracking for an active line without sending invalidation snoops, breaking the Single-Writer Multiple-Reader (SWMR) invariant.',
      interviews: [
        { q: 'State the Single-Writer Multiple-Reader (SWMR) coherence invariant.', a: 'For any given cacheline at any logical point in time, either exactly one core has read-write (`M`/`E`) access, or zero or more cores have read-only (`S`) access.' },
        { q: 'How does CXL differ from standard PCIe?', a: 'CXL reuses PCIe\'s electrical/PHY layer while adding low-latency coherent cache (`.cache`) and memory-semantic (`.mem`) protocols alongside `.io`.' }
      ]
    },
    {
      id: 'prt_ch5',
      num: 5,
      title: 'Storage Protocol Stack (UFS / UniPro / M-PHY)',
      difficulty: 'ADVANCED',
      summary: 'Mobile flash storage separates command queueing (UFS) from packetized link reliability (MIPI UniPro) and power-adaptive serial lanes (MIPI M-PHY).',
      details: [
        'UFS (Universal Flash Storage): full-duplex SCSI-based command protocol exchanging **UPIU** packets (`COMMAND`, `DATA OUT`, `DATA IN`, `RTT` Ready-To-Transfer, `RESPONSE`) via submission/completion doorbell queues.',
        'MIPI UniPro stack: L1.5 PHY Adapter (lane management, power-mode change), L2 Data Link (CRC, ACK/NACK frames, credit flow control), L3 Network (routing), L4 Transport (end-to-end ports).',
        'MIPI M-PHY: dual-mode serial PHY supporting **PWM gears** (low-power control/bring-up) and **HS gears** (multi-Gbps high-speed data bursts), plus ultra-low-power **Hibern8** sleep state.',
        'Boot/Link-up flow: M-PHY exits Hibern8 → UniPro link startup (`PACP`) negotiates gear/lanes → UFS host rings doorbell to issue read/write UPIUs!'
      ],
      archSvg: `
        <svg viewBox="0 0 640 135" role="img" aria-label="UFS, UniPro and M-PHY layered storage stack">
          <rect x="40" y="14" width="560" height="32" rx="6" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="320" y="34" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="800">UFS Layer (UPIU: CMD / RTT / DATA / RESP • Doorbell Queues)</text>
          <rect x="40" y="52" width="560" height="32" rx="6" fill="var(--surface-2)" stroke="var(--primary)" stroke-width="2"/>
          <text x="320" y="72" text-anchor="middle" fill="var(--primary)" font-size="10.5" font-weight="800">MIPI UniPro (L4 Transport • L3 Net • L2 DL NAC/CRC • L1.5 PA)</text>
          <rect x="40" y="90" width="560" height="32" rx="6" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="320" y="110" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">MIPI M-PHY (PWM Gears • HS-Gears • Hibern8 Sleep)</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 80" role="img" aria-label="UFS write UPIU transaction handshake">
          <rect x="20" y="20" width="138" height="38" rx="6" fill="var(--surface)" stroke="var(--primary)"/><text x="89" y="43" text-anchor="middle" fill="var(--text)" font-size="9" font-weight="700">1. Host → CMD (WR)</text>
          <rect x="174" y="20" width="138" height="38" rx="6" fill="var(--surface)" stroke="var(--amber)"/><text x="243" y="43" text-anchor="middle" fill="var(--amber)" font-size="9" font-weight="700">2. Dev → RTT UPIU</text>
          <rect x="328" y="20" width="138" height="38" rx="6" fill="var(--surface)" stroke="var(--emerald)"/><text x="397" y="43" text-anchor="middle" fill="var(--emerald)" font-size="9" font-weight="700">3. Host → DATA OUT</text>
          <rect x="482" y="20" width="138" height="38" rx="6" fill="var(--surface)" stroke="var(--violet)"/><text x="551" y="43" text-anchor="middle" fill="var(--violet)" font-size="9" font-weight="700">4. Dev → RESPONSE</text>
        </svg>`,
      rtl:
`// Conceptual UFS UPIU transaction-type header field (illustrative)
localparam logic [5:0] UPIU_CMD      = 6'h01;
localparam logic [5:0] UPIU_DATA_OUT = 6'h02;
localparam logic [5:0] UPIU_RESP     = 6'h21;
localparam logic [5:0] UPIU_DATA_IN  = 6'h22;
localparam logic [5:0] UPIU_RTT      = 6'h31;`,
      tb:
`// Write-data flow check: Host MUST wait for device RTT (Ready-To-Transfer)
// before pushing DATA OUT payloads exceeding device ready buffer space!`,
      exercise: 'Why does a UFS Write require a device-issued `RTT` (Ready-To-Transfer) UPIU before the host streams `DATA OUT`?',
      debug: 'Debug scenario: Mobile phone standby battery drains abnormally fast even with screen off! Root cause: the UFS link failed to enter **Hibern8** sleep state because a background timer kept firing unnecessary UniPro keep-alive/power-mode transitions.',
      interviews: [
        { q: 'Why does UFS achieve far higher performance than legacy eMMC?', a: 'UFS uses full-duplex differential serial lanes (vs half-duplex parallel eMMC) plus deep command queueing with out-of-order execution.' },
        { q: 'What is the role of UniPro L2 Data Link layer?', a: 'Reliable frame delivery over M-PHY via sequence numbering, CRC checking, credit-based flow control, and ACK/NAC retransmission.' }
      ]
    }
  ];

  const QUIZ = [
    { id: 'prq1', diff: 'BEGINNER', q: 'In AXI4, what happens if a master waits for `AWREADY == 1` before asserting `AWVALID`?', opts: ['Faster writes', 'Deadlock if the slave waits for `AWVALID` first', 'Normal backpressure', 'Legal burst split'], ans: 1, exp: 'AXI forbids `VALID` from depending on `READY` specifically to prevent circular deadlocks.' },
    { id: 'prq2', diff: 'BEGINNER', q: 'How many write-response (`B`) beats return for a single 8-beat AXI4 write burst?', opts: ['8', '4', '1', '0'], ans: 2, exp: 'AXI4 returns one `B` response per write burst (unlike `R`, which sends `RRESP` per beat).' },
    { id: 'prq3', diff: 'INTERMEDIATE', q: 'In APB4, which control values define the `ACCESS` phase?', opts: ['`PSEL=0, PENABLE=0`', '`PSEL=1, PENABLE=0`', '`PSEL=1, PENABLE=1`', '`PSEL=0, PENABLE=1`'], ans: 2, exp: '`SETUP` asserts `PSEL=1, PENABLE=0`; `ACCESS` raises `PENABLE=1`.' },
    { id: 'prq4', diff: 'INTERMEDIATE', q: 'Which AXI4-Stream signal marks the final beat of a packet/frame?', opts: ['`TKEEP`', '`TLAST`', '`TUSER`', '`TID`'], ans: 1, exp: '`TLAST` signals packet boundary on an unaddressed stream.' },
    { id: 'prq5', diff: 'ADVANCED', q: 'Which PCIe layer manages sequence numbers, LCRC, ACK/NAK replay, and credit-based flow control?', opts: ['Transaction Layer', 'Data Link Layer', 'Physical Layer', 'Software Driver'], ans: 1, exp: 'The Data Link Layer ensures reliable link-level delivery via DLLPs.' },
    { id: 'prq6', diff: 'ADVANCED', q: 'What is the purpose of the UFS `RTT` (Ready-To-Transfer) UPIU during a Write?', opts: ['Enter Hibern8', 'Tell the host the device buffer is ready to accept `DATA OUT`', 'Reset M-PHY', 'Replace CRC'], ans: 1, exp: '`RTT` prevents host writes from overflowing device receive buffers.' },
    { id: 'prq7', diff: 'EXPERT', q: 'Which CXL sub-protocols does a Type 3 memory expander enable over the PCIe PHY?', opts: ['`CXL.cache` only', '`CXL.io` + `CXL.mem`', '`CXL.io` + `CXL.cache`', 'APB only'], ans: 1, exp: 'Type 3 memory expanders expose device memory via `CXL.mem` plus `CXL.io` for configuration.' },
    { id: 'prq8', diff: 'EXPERT', q: 'What does the Single-Writer Multiple-Reader (SWMR) coherence invariant guarantee?', opts: ['Only one CPU can exist', 'At any instant, either one cache holds exclusive write access (`M`/`E`) or multiple hold read-only (`S`)', 'Zero DRAM latency', 'No snoop traffic ever'], ans: 1, exp: 'SWMR prevents conflicting simultaneous writes across coherent caches.' }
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
    if (!Array.isArray(labState.protoAcademyDone)) labState.protoAcademyDone = [];

    const doneSet = new Set(labState.protoAcademyDone);
    const markDone = (id) => {
      if (!doneSet.has(id)) {
        labState.protoAcademyDone.push(id);
        doneSet.add(id);
        onSave();
      }
    };

    let body = '';
    if (viewTab === 'chapters') {
      const ch = CHAPTERS[chIdx] || CHAPTERS[0];
      body = `
        <div class="rev-list" role="tablist" aria-label="Protocol chapters">
          ${CHAPTERS.map((c, i) => `<button type="button" class="eng-lab-pill ${i === chIdx ? 'active' : ''}" data-pra-ch="${i}">${doneSet.has(c.id) ? '✓ ' : ''}Ch ${c.num}: ${S.esc(c.title)}</button>`).join('')}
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
            <button type="button" class="btn btn-sm ${doneSet.has(ch.id) ? 'btn-primary' : ''}" id="praMarkCh">${doneSet.has(ch.id) ? '✓ Completed' : 'Mark Chapter Done'}</button>
          </div>
          <ul style="margin:0;padding-left:18px;font-size:0.86rem;color:var(--text);line-height:1.55;display:flex;flex-direction:column;gap:5px">
            ${ch.details.map((d) => `<li>${S.esc(d)}</li>`).join('')}
          </ul>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Protocol Layers / Architecture SVG</div>
            <div class="eng-svg-box">${ch.archSvg}</div>
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Timing / State Flow SVG</div>
            <div class="eng-svg-box">${ch.waveSvg}</div>
          </div>
          <div>
            <div class="eng-code-tabs">
              <button type="button" class="cdclab-tab ${codeTab === 'rtl' ? 'active' : ''}" data-pra-code="rtl">RTL / Protocol Constants</button>
              <button type="button" class="cdclab-tab ${codeTab === 'tb' ? 'active' : ''}" data-pra-code="tb">Assertion / Rule Check</button>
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
                return `<button type="button" class="${cls}" data-pra-q="${S.esc(q.id)}" data-pra-o="${oi}"><strong>${String.fromCharCode(65 + oi)}.</strong> ${S.esc(opt)}</button>`;
              }).join('')}
              ${qGraded ? `<div style="font-size:0.82rem;color:var(--text-2);padding-top:4px"><strong>Explanation:</strong> ${S.esc(q.exp)}</div>` : ''}
            </div>
          `).join('')}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="praGradeBtn">Grade Protocol Quiz</button>
            <button type="button" class="btn btn-sm" id="praResetQ">Reset</button>
            ${qGraded ? `<span class="badge ${score >= 6 ? 'badge-emerald' : 'badge-amber'} mono">Score: ${score}/${QUIZ.length}</span>` : ''}
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="praOpenAxi">Open AXI4 Builder →</button>
            <button type="button" class="btn btn-sm" id="praOpenWave">Open Waveform Engine →</button>
          </div>
          <div class="lab-honesty-note"><strong>Spec Reference Note:</strong> Educational protocol summaries only — consult official ARM AMBA, PCI-SIG, CXL Consortium, JEDEC UFS, and MIPI UniPro/M-PHY specifications for exact compliance rules.</div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Academy #14</span>
              <span class="badge badge-neutral mono">${doneSet.size}/${CHAPTERS.length + 1} completed</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.22rem">Advanced Protocol Academy</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Detailed layers, transactions, signals &amp; timing across AXI4/Stream/AHB/APB, PCIe, ACE/CXL coherence, and UFS/UniPro/M-PHY.</p>
          </div>
        </div>
        <div class="cdclab-tabs" role="tablist" aria-label="Protocol Academy views">
          <button type="button" class="cdclab-tab ${viewTab === 'chapters' ? 'active' : ''}" data-pra-v="chapters">Chapters (5)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'quiz' ? 'active' : ''}" data-pra-v="quiz">${doneSet.has('prt_quiz') ? '✓ ' : ''}Mastery Quiz (8)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'ref' ? 'active' : ''}" data-pra-v="ref">Labs &amp; Links</button>
        </div>
        ${body}
      </div>
    `;

    mount.querySelectorAll('[data-pra-v]').forEach((b) => {
      b.addEventListener('click', () => { viewTab = b.dataset.praV; render(mount, opts); });
    });
    if (viewTab === 'chapters') {
      mount.querySelectorAll('[data-pra-ch]').forEach((b) => {
        b.addEventListener('click', () => { chIdx = Number(b.dataset.praCh); codeTab = 'rtl'; render(mount, opts); });
      });
      mount.querySelectorAll('[data-pra-code]').forEach((b) => {
        b.addEventListener('click', () => { codeTab = b.dataset.praCode; render(mount, opts); });
      });
      mount.querySelector('#praMarkCh').addEventListener('click', () => {
        markDone(CHAPTERS[chIdx].id);
        render(mount, opts);
      });
    } else if (viewTab === 'quiz') {
      mount.querySelectorAll('[data-pra-q]').forEach((b) => {
        b.addEventListener('click', () => {
          if (qGraded) return;
          qSel[b.dataset.praQ] = Number(b.dataset.praO);
          render(mount, opts);
        });
      });
      mount.querySelector('#praGradeBtn').addEventListener('click', () => {
        qGraded = true;
        if (QUIZ.filter((q) => qSel[q.id] === q.ans).length >= 6) markDone('prt_quiz');
        render(mount, opts);
      });
      mount.querySelector('#praResetQ').addEventListener('click', () => {
        qSel = {}; qGraded = false; render(mount, opts);
      });
    } else {
      const b1 = mount.querySelector('#praOpenAxi');
      if (b1) b1.addEventListener('click', () => onJumpTab('axi'));
      const b2 = mount.querySelector('#praOpenWave');
      if (b2) b2.addEventListener('click', () => onJumpTab('weng'));
    }
  }

  return { CHAPTERS, QUIZ, render };
})();
