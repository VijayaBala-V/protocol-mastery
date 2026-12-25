'use strict';
/**
 * PM.MemAcademy — Advanced Memory Design Academy (Academy Module #12)
 *
 * Structured multi-chapter academy covering:
 *   Ch 1: 6T SRAM Architecture & Bitcell Operation (BEGINNER)
 *   Ch 2: Memory Banking, Interleaving & Power (INTERMEDIATE)
 *   Ch 3: Read-During-Write, Latency & Byte Enables (INTERMEDIATE)
 *   Ch 4: ECC (SECDED Hamming) & Soft-Error Protection (ADVANCED)
 *   Ch 5: DRAM Controllers, Timing & Bank Conflicts (EXPERT)
 *
 * Includes: inline SVG architecture & timing diagrams, separated synthesizable
 * RTL & testbench examples, practical exercises, debug scenarios, interview Q&A,
 * 8 MCQs with explanations, and additive IndexedDB progress tracking
 * (state.labProgress.memAcademyDone).
 *
 * Honesty note: Educational memory architecture & RTL templates — foundry
 * SRAM compilers and JEDEC DRAM specs govern real silicon sign-off.
 */
window.PM = window.PM || {};

PM.MemAcademy = (function () {
  const S = PM.Sec;

  const CHAPTERS = [
    {
      id: 'mem_ch1',
      num: 1,
      title: '6T SRAM Architecture & Bitcell Operation',
      difficulty: 'BEGINNER',
      summary: 'On-chip SRAM combines dense 6-transistor bitcells with row decoders, precharged bitlines, and fast differential sense amplifiers.',
      details: [
        'A 6T SRAM cell stores 1 bit in two cross-coupled inverters (4 transistors) plus 2 NMOS access transistors controlled by the wordline (`WL`).',
        'Read cycle: precharge both `BL` and `BLB` to `VDD` → assert `WL` → cell discharges ONE bitline slightly → differential sense amplifier resolves `0/1` fast without waiting for full rail-to-rail swing!',
        'Write cycle: strong write drivers force `BL` and `BLB` to opposite rails, overpowering the weak internal inverter pair while `WL` is high.',
        'Port trade-offs: Single-Port (1P: 1 R OR W/cycle, smallest), Simple Dual-Port (1R1W: simultaneous 1 read + 1 write, classic FIFO RAM), True Dual-Port (2RW: largest area).'
      ],
      archSvg: `
        <svg viewBox="0 0 640 155" role="img" aria-label="SRAM macro block diagram">
          <rect x="20" y="34" width="110" height="84" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="75" y="70" text-anchor="middle" fill="var(--primary)" font-size="10.5" font-weight="800">Row Decoder</text>
          <text x="75" y="88" text-anchor="middle" fill="var(--text-2)" font-size="9">Drives WL[0..M]</text>
          <rect x="165" y="18" width="310" height="24" rx="5" fill="var(--surface-2)" stroke="var(--amber)"/>
          <text x="320" y="34" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">Precharge &amp; Equalize (BL / BLB → VDD)</text>
          <rect x="165" y="48" width="310" height="58" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="320" y="74" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="800">6T Bitcell Array (Rows × Cols)</text>
          <text x="320" y="92" text-anchor="middle" fill="var(--text-2)" font-size="9">Cross-coupled inverters + access NMOS</text>
          <rect x="165" y="112" width="310" height="28" rx="5" fill="var(--surface-2)" stroke="var(--violet)"/>
          <text x="320" y="130" text-anchor="middle" fill="var(--violet)" font-size="9.5" font-weight="700">Col Mux • Sense Amps • Write Drivers</text>
          <line x1="130" y1="76" x2="165" y2="76" stroke="var(--primary)" stroke-width="2.2"/>
          <rect x="510" y="54" width="110" height="44" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="565" y="80" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">DIN / DOUT</text>
          <line x1="475" y1="126" x2="565" y2="98" stroke="var(--violet)" stroke-width="2"/>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 94" role="img" aria-label="SRAM precharge, WL assert and sense amp timing">
          <rect x="40" y="20" width="150" height="28" rx="5" fill="var(--amber)" opacity="0.22" stroke="var(--amber)"/>
          <text x="115" y="38" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">1. Precharge BL/BLB</text>
          <rect x="205" y="20" width="170" height="28" rx="5" fill="var(--primary)" opacity="0.22" stroke="var(--primary)"/>
          <text x="290" y="38" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">2. WL High (ΔV develops)</text>
          <rect x="390" y="20" width="190" height="28" rx="5" fill="var(--emerald)" opacity="0.22" stroke="var(--emerald)"/>
          <text x="485" y="38" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">3. Sense Amp Fires → DOUT</text>
          <text x="310" y="72" text-anchor="middle" fill="var(--text-2)" font-size="9">Small differential ΔV (~100 mV) enables high-speed reads without full discharge</text>
        </svg>`,
      rtl:
`// Synthesizable behavioral wrapper modeling a Simple Dual-Port (1R1W) SRAM
module sdp_sram #(parameter int DEPTH = 256, W = 32) (
  input  logic                     clk,
  input  logic                     we,
  input  logic [$clog2(DEPTH)-1:0] waddr,
  input  logic [W-1:0]             wdata,
  input  logic                     re,
  input  logic [$clog2(DEPTH)-1:0] raddr,
  output logic [W-1:0]             rdata
);
  logic [W-1:0] mem [0:DEPTH-1];
  always_ff @(posedge clk) begin
    if (we) mem[waddr] <= wdata;
    if (re) rdata      <= mem[raddr]; // 1-cycle synchronous read latency
  end
endmodule`,
      tb:
`// Conceptual write-then-read verification check
initial begin
  @(posedge clk); we = 1; waddr = 8'd12; wdata = 32'h1234_ABCD; re = 0;
  @(posedge clk); we = 0; re = 1; raddr = 8'd12;
  @(posedge clk); // rdata valid on next clock edge (1-cycle latency)
  assert (rdata === 32'h1234_ABCD);
end`,
      exercise: 'Why does an SRAM use a differential sense amplifier instead of feeding `BL` directly into a standard CMOS inverter?',
      debug: 'Debug scenario: A behavioral SRAM inferred into 65,000 flip-flops during synthesis instead of a memory macro! Root cause: the RTL included a reset loop clearing `mem[i] <= 0` on `posedge rst`, which real SRAM macros do not support.',
      interviews: [
        { q: 'What is "read disturb" in a 6T SRAM cell?', a: 'When `WL` turns on while `BL` is precharged high, the side storing `0` experiences a slight voltage bump; if the pull-down NMOS is too weak relative to the access transistor, the cell can accidentally flip!' },
        { q: 'Single-port vs Simple Dual-Port vs True Dual-Port?', a: '1P allows 1 R or W per cycle; 1R1W allows simultaneous 1 R + 1 W (ideal for FIFOs/buffers); 2RW allows any pair of R/W concurrently (largest area).' }
      ]
    },
    {
      id: 'mem_ch2',
      num: 2,
      title: 'Memory Banking, Interleaving & Power',
      difficulty: 'INTERMEDIATE',
      summary: 'Splitting large storage into smaller independent banks improves speed, cuts active switching energy, and unlocks parallel multi-master access.',
      details: [
        'A single giant SRAM array suffers huge wordline/bitline RC capacitance (slow access, high dynamic energy per bit). Banking splits storage into smaller fast macros.',
        'Low-order interleaving (`bank = addr[BANK_W-1:0]`): sequential accesses spread across all banks evenly — maximizing parallel throughput for bursts/streams!',
        'High-order banking (`bank = addr[MSB:...]`: contiguous pages per bank): keeps unused banks completely idle so they can enter Light Sleep / Retention / Power-Off to save power!',
        'Bank conflict: when two masters hit the SAME bank on the same cycle, one must stall/arbitrate while accesses to distinct banks proceed concurrently.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 140" role="img" aria-label="4-bank interleaved SRAM architecture">
          <rect x="20" y="42" width="118" height="56" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="79" y="66" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Bank Arbiter</text>
          <text x="79" y="83" text-anchor="middle" fill="var(--text-2)" font-size="8.5">&amp; Address Split</text>
          <rect x="195" y="16" width="95" height="106" rx="7" fill="var(--surface-2)" stroke="var(--emerald)" stroke-width="1.8"/><text x="242" y="72" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">Bank 0</text>
          <rect x="305" y="16" width="95" height="106" rx="7" fill="var(--surface-2)" stroke="var(--emerald)" stroke-width="1.8"/><text x="352" y="72" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">Bank 1</text>
          <rect x="415" y="16" width="95" height="106" rx="7" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="1.8"/><text x="462" y="72" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="800">Bank 2 (LS)</text>
          <rect x="525" y="16" width="95" height="106" rx="7" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="1.8"/><text x="572" y="72" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="800">Bank 3 (LS)</text>
          <line x1="138" y1="70" x2="195" y2="70" stroke="var(--primary)" stroke-width="2"/>
          <text x="517" y="135" text-anchor="middle" fill="var(--amber)" font-size="8.5">Unused banks enter Light Sleep (LS) to save leakage</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 80" role="img" aria-label="Address bit split for interleaving vs contiguous banking">
          <rect x="20" y="16" width="290" height="46" rx="6" fill="var(--surface)" stroke="var(--emerald)"/>
          <text x="165" y="36" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">Interleaved: [ Row / Offset | Bank ]</text>
          <text x="165" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Max parallel BW on sequential streams</text>
          <rect x="330" y="16" width="290" height="46" rx="6" fill="var(--surface)" stroke="var(--amber)"/>
          <text x="475" y="36" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">Contiguous: [ Bank | Row / Offset ]</text>
          <text x="475" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Easy per-bank sleep/power-gating</text>
        </svg>`,
      rtl:
`// Conceptual 4-bank low-order interleaved address decode
localparam int BANK_BITS = 2;
logic [BANK_BITS-1:0] bank_sel;
logic [7:0]           row_addr;

assign bank_sel = addr[1:0];   // Sequential beats rotate 0 -> 1 -> 2 -> 3
assign row_addr = addr[9:2];`,
      tb:
`// Conflict check: two concurrent requests stall only if bank_sel matches
wire bank_conflict = req0_vld && req1_vld && (bank0 == bank1);`,
      exercise: 'An AI accelerator streams 64 consecutive words every cycle into a 4-bank SRAM. Compare conflict rate with `bank = addr[1:0]` vs `bank = addr[9:8]`.',
      debug: 'Debug scenario: Peak bandwidth drops to 25% of expected on a 4-bank cache! Root cause: stride-4 array accesses mapped every single element to Bank 0 (classic power-of-2 bank aliasing!).',
      interviews: [
        { q: 'Why does memory banking reduce dynamic power per access?', a: 'Only the selected bank activates its wordlines, precharge, and sense amps — keeping the other banks silent.' },
        { q: 'What causes a bank conflict in interleaved SRAM?', a: 'Two simultaneous accesses (or stride matching bank count) targeting the same bank index in the same cycle.' }
      ]
    },
    {
      id: 'mem_ch3',
      num: 3,
      title: 'Read-During-Write, Latency & Byte Enables',
      difficulty: 'INTERMEDIATE',
      summary: 'Simultaneous read & write to the exact same address behaves differently across SRAM macros — and partial byte writes complicate ECC.',
      details: [
        'Three Read-During-Write (RDW) collision behaviors when `re && we && raddr == waddr`: **Write-First** (returns new data via bypass mux), **Read-First** (returns old stored word), or **No-Change / Unknown (`X`)** (common in real 1R1W macros!).',
        'Never assume an SRAM macro returns new data on collision! If your pipeline needs forwarding, add an explicit bypass flop + comparator in RTL outside the macro.',
        'Output Pipeline Register (`DO` flop): adds 1 cycle of read latency (1→2 cycles) but dramatically shortens macro `T_cq` into downstream combinational logic, raising Fmax!',
        'Byte-enable (`WEB[3:0]`) writes work cleanly on raw SRAM, **but** when ECC protects the whole 32/64-bit word, a partial byte write CANNOT just flip 8 bits — the controller must perform **Read-Modify-Write (RMW)** to recompute ECC!'
      ],
      archSvg: `
        <svg viewBox="0 0 640 135" role="img" aria-label="SRAM write-through bypass wrapper">
          <rect x="190" y="20" width="230" height="72" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="305" y="52" text-anchor="middle" fill="var(--primary)" font-size="11" font-weight="800">SDP SRAM Macro</text>
          <text x="305" y="70" text-anchor="middle" fill="var(--text-2)" font-size="9">Collision = X (unsafe!)</text>
          <path d="M 105 40 L 105 112 L 495 112 L 495 76" fill="none" stroke="var(--emerald)" stroke-width="2.2"/>
          <text x="300" y="126" text-anchor="middle" fill="var(--emerald)" font-size="9" font-weight="700">External wdata_q Bypass Path (if raddr==waddr &amp; re &amp; we)</text>
          <rect x="468" y="34" width="60" height="44" rx="6" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="2"/>
          <text x="498" y="60" text-anchor="middle" fill="var(--amber)" font-size="10" font-weight="800">MUX</text>
          <line x1="420" y1="56" x2="468" y2="56" stroke="var(--primary)" stroke-width="2"/>
          <line x1="528" y1="56" x2="605" y2="56" stroke="var(--emerald)" stroke-width="2.4"/>
          <text x="568" y="46" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">rdata</text>
          <line x1="65" y1="40" x2="190" y2="40" stroke="var(--primary)" stroke-width="2"/>
          <text x="100" y="30" fill="var(--text)" font-size="9" font-weight="700">wdata</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 78" role="img" aria-label="Read-Modify-Write ECC pipeline">
          <rect x="20" y="18" width="180" height="38" rx="6" fill="var(--surface)" stroke="var(--primary)"/><text x="110" y="41" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">1. Read full word + ECC</text>
          <rect x="230" y="18" width="180" height="38" rx="6" fill="var(--surface-2)" stroke="var(--amber)"/><text x="320" y="41" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">2. Correct + Merge Byte</text>
          <rect x="440" y="18" width="180" height="38" rx="6" fill="var(--surface)" stroke="var(--emerald)"/><text x="530" y="41" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">3. Recompute ECC + Write</text>
        </svg>`,
      rtl:
`// Explicit Write-First bypass wrapper around a 1-cycle SDP SRAM
logic        byp_q;
logic [31:0] wdata_q, sram_rdata;
always_ff @(posedge clk) begin
  byp_q   <= (re && we && (raddr == waddr));
  wdata_q <= wdata;
end
assign rdata = byp_q ? wdata_q : sram_rdata;`,
      tb:
`// Always inject collision stimulus (re==1, we==1, raddr==waddr)!
// Verify wrapper matches exact spec (Write-First vs Read-First).`,
      exercise: 'A 64-bit word-wide ECC SRAM receives a 1-byte write (`WSTRB = 8\'b0000_0001`). Why does updating only byte 0 without reading bytes 1..7 corrupt the ECC check bits?',
      debug: 'Debug scenario: Simulation passes cleanly, yet silicon returns garbage whenever a producer writes and consumer reads the same FIFO slot on the same cycle! Root cause: RTL assumed `Write-First`, while the real foundry SRAM macro flags RDW collision as `UNKNOWN`.',
      interviews: [
        { q: 'Why does adding a partial byte write hurt throughput on an ECC-protected SRAM?', a: 'Because ECC covers the full word; partial writes trigger a Read-Modify-Write (RMW) sequence to read old data, verify/correct it, merge new bytes, recompute ECC, and write back.' },
        { q: 'Why do high-frequency pipelines register SRAM outputs externally?', a: 'Real SRAM `T_clk2q` is often slower than a standard flip-flop; registering `DO` keeps the macro path isolated from downstream logic depth.' }
      ]
    },
    {
      id: 'mem_ch4',
      num: 4,
      title: 'ECC (SECDED Hamming) & Soft Errors',
      difficulty: 'ADVANCED',
      summary: 'High-energy particles can flip stored bits in silicon. SECDED ECC detects double-bit errors and transparently corrects single-bit flips.',
      details: [
        'Parity (1 extra bit) detects any odd number of bit flips (1, 3, …) but CANNOT correct errors or detect 2-bit flips.',
        'Hamming SEC satisfies `2^r ≥ d + r + 1` to uniquely locate and flip back any single-bit error via its syndrome vector.',
        'Adding 1 overall parity bit creates **SECDED** (Single-Error Correct, Double-Error Detect): `syndrome==0 & overall==0` → Clean; `syndrome!=0 & overall==1` → Correctable 1-bit error; `syndrome!=0 & overall==0` → Uncorrectable 2-bit error (raise IRQ/fault!); `syndrome==0 & overall==1` → Flip in the overall parity bit itself.',
        'Overhead shrinks as word width grows: 32-bit data needs `6 + 1 = 7` ECC bits (21.9% overhead); 64-bit data needs `7 + 1 = 8` ECC bits (12.5% overhead).'
      ],
      archSvg: `
        <svg viewBox="0 0 640 135" role="img" aria-label="SECDED ECC encode and decode datapath">
          <rect x="18" y="34" width="110" height="58" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="73" y="59" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Data [63:0]</text>
          <text x="73" y="75" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Write path</text>
          <rect x="155" y="34" width="115" height="58" rx="7" fill="var(--surface-2)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="212" y="59" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="800">ECC Encoder</text>
          <text x="212" y="75" text-anchor="middle" fill="var(--text-2)" font-size="8.5">+8 check bits</text>
          <rect x="298" y="28" width="120" height="70" rx="7" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="358" y="59" text-anchor="middle" fill="var(--amber)" font-size="10" font-weight="800">72-bit SRAM</text>
          <text x="358" y="76" text-anchor="middle" fill="var(--text-2)" font-size="8.5">64b data + 8b ECC</text>
          <rect x="446" y="24" width="176" height="78" rx="8" fill="var(--surface-2)" stroke="var(--violet)" stroke-width="2"/>
          <text x="534" y="48" text-anchor="middle" fill="var(--violet)" font-size="10" font-weight="800">Syndrome Decoder</text>
          <text x="534" y="66" text-anchor="middle" fill="var(--emerald)" font-size="8.5">1-bit → Correct + Log CE</text>
          <text x="534" y="82" text-anchor="middle" fill="var(--rose)" font-size="8.5">2-bit → Flag UE Fault!</text>
          <line x1="128" y1="63" x2="155" y2="63" stroke="var(--primary)" stroke-width="2"/>
          <line x1="270" y1="63" x2="298" y2="63" stroke="var(--emerald)" stroke-width="2"/>
          <line x1="418" y1="63" x2="446" y2="63" stroke="var(--amber)" stroke-width="2"/>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 82" role="img" aria-label="SECDED truth table summary">
          <rect x="18" y="16" width="144" height="46" rx="6" fill="var(--surface)" stroke="var(--emerald)"/><text x="90" y="36" text-anchor="middle" fill="var(--emerald)" font-size="9" font-weight="700">syn=0, p=0</text><text x="90" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">No Error</text>
          <rect x="172" y="16" width="144" height="46" rx="6" fill="var(--surface)" stroke="var(--primary)"/><text x="244" y="36" text-anchor="middle" fill="var(--primary)" font-size="9" font-weight="700">syn!=0, p=1</text><text x="244" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">1-Bit Fix (CE)</text>
          <rect x="326" y="16" width="144" height="46" rx="6" fill="var(--surface)" stroke="var(--rose)"/><text x="398" y="36" text-anchor="middle" fill="var(--rose)" font-size="9" font-weight="700">syn!=0, p=0</text><text x="398" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">2-Bit Uncorr (UE)</text>
          <rect x="480" y="16" width="142" height="46" rx="6" fill="var(--surface)" stroke="var(--amber)"/><text x="551" y="36" text-anchor="middle" fill="var(--amber)" font-size="9" font-weight="700">syn=0, p=1</text><text x="551" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Overall P-bit flip</text>
        </svg>`,
      rtl:
`// Simple even-parity check (building block for SECDED Hamming)
function automatic logic parity64(input logic [63:0] d);
  return ^d; // XOR reduction across all 64 bits
endfunction

// For full 64+8 SECDED, XOR matrix maps each data bit to a unique
// odd-weight syndrome column (Hsiao code reduces gate depth & power!).`,
      tb:
`// Always inject: (1) clean, (2) every single-bit flip (data AND check bits),
// (3) representative double-bit flips verifying UE flags without silent fix!`,
      exercise: 'Compute the minimum number of SECDED check bits required to protect a 128-bit cacheline (`2^r >= 128 + r + 1`, then `+1` overall parity bit).',
      debug: 'Debug scenario: A single-bit error keeps recurring at the same address every hour until a second cosmic strike causes an uncorrectable crash! Root cause: ECC corrected data only on the read bus without **scrubbing** (writing the corrected word back to SRAM).',
      interviews: [
        { q: 'Why do real chips prefer Hsiao codes over textbook Hamming SECDED?', a: 'Hsiao codes balance the number of 1s across parity-check rows (minimum odd weight), shortening XOR-tree timing depth and lowering encoder/decoder area.' },
        { q: 'What is background memory scrubbing?', a: 'Periodically reading memory locations and writing back corrected words whenever a 1-bit CE occurs, preventing silent accumulation into an uncorrectable 2-bit error.' }
      ]
    },
    {
      id: 'mem_ch5',
      num: 5,
      title: 'DRAM Controllers, Timing & Bank Conflicts',
      difficulty: 'EXPERT',
      summary: 'Off-chip DRAM trades dense 1T1C capacitors for complex row-buffer management, refresh obligations, and strict timing parameters.',
      details: [
        'DRAM stores bits in leaky capacitors (1T1C), organized into Channels → Ranks → Banks/Bank Groups → Rows → Columns.',
        'Row-buffer states: **Page Hit** (target row already open → just `CAS`/read after `CL`), **Page Empty** (`ACT` → wait `tRCD` → `RD/WR`), **Page Conflict** (`PRE` → wait `tRP` → `ACT` → wait `tRCD` → `RD/WR`!).',
        'Refresh (`tREFI` interval, `tRFC` stall duration): controllers must periodically recharge every row before charge leaks away, pausing bank traffic during `tRFC`.',
        'Smart scheduling (FR-FCFS: First-Ready, First-Come First-Served) prioritizes page hits over misses to dramatically boost effective DRAM bus utilization while preserving ordering to the same address.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 135" role="img" aria-label="DRAM controller scheduling into row buffer and banks">
          <rect x="20" y="28" width="145" height="76" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="92" y="58" text-anchor="middle" fill="var(--primary)" font-size="10.5" font-weight="800">Cmd Queue</text>
          <text x="92" y="76" text-anchor="middle" fill="var(--text-2)" font-size="9">FR-FCFS + Refresh</text>
          <rect x="200" y="28" width="165" height="76" rx="8" fill="var(--surface-2)" stroke="var(--amber)" stroke-width="2"/>
          <text x="282" y="58" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="800">Timing Engine</text>
          <text x="282" y="76" text-anchor="middle" fill="var(--text-2)" font-size="8.5">tRCD, CL, tRP, tRAS, tRFC</text>
          <rect x="400" y="18" width="220" height="96" rx="8" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="510" y="44" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">DRAM Banks</text>
          <rect x="422" y="56" width="176" height="22" rx="4" fill="var(--emerald)" opacity="0.2" stroke="var(--emerald)"/>
          <text x="510" y="71" text-anchor="middle" fill="var(--text)" font-size="9" font-weight="700">Open Row Buffer (Sense Amps)</text>
          <text x="510" y="96" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Hit = low latency • Conflict = PRE+ACT</text>
          <line x1="165" y1="66" x2="200" y2="66" stroke="var(--primary)" stroke-width="2"/>
          <line x1="365" y1="66" x2="400" y2="66" stroke="var(--amber)" stroke-width="2"/>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 82" role="img" aria-label="DRAM page conflict timing sequence">
          <rect x="20" y="20" width="145" height="32" rx="5" fill="var(--rose)" opacity="0.22" stroke="var(--rose)"/>
          <text x="92" y="40" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">PRE (wait tRP)</text>
          <rect x="175" y="20" width="165" height="32" rx="5" fill="var(--amber)" opacity="0.22" stroke="var(--amber)"/>
          <text x="257" y="40" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">ACT Row (wait tRCD)</text>
          <rect x="350" y="20" width="135" height="32" rx="5" fill="var(--primary)" opacity="0.22" stroke="var(--primary)"/>
          <text x="417" y="40" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">RD (wait CL)</text>
          <rect x="495" y="20" width="125" height="32" rx="5" fill="var(--emerald)" opacity="0.22" stroke="var(--emerald)"/>
          <text x="557" y="40" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">DATA Burst</text>
        </svg>`,
      rtl:
`// Conceptual DRAM row-state tracker per bank (simplified!)
typedef enum logic [1:0] { BANK_IDLE, BANK_OPEN } bank_st_e;
// Decision on incoming (req_bank, req_row):
//   if (st[b] == BANK_OPEN && open_row[b] == req_row) -> PAGE HIT (issue RD/WR)
//   else if (st[b] == BANK_OPEN)                      -> CONFLICT (PRE -> ACT -> RD/WR)
//   else                                              -> MISS     (ACT -> RD/WR)`,
      tb:
`// Verify ordering rule: FR-FCFS must NEVER reorder a read ahead of an
// older pending write to the SAME physical address!`,
      exercise: 'A workload randomly jumps to different rows inside the same DRAM bank. Explain why an aggressive "open-page" policy performs worse than a "closed-page" policy here.',
      debug: 'Debug scenario: Memory contents randomly corrupt only after running idle for ~100 ms! Root cause: the DRAM controller starved periodic `REF` refresh commands behind a stuck low-power entry state exceeding `tREFI`.',
      interviews: [
        { q: 'Define `tRCD`, `tRP`, and `CL` in DRAM timing.', a: '`tRP`: precharge-to-activate delay (close old row). `tRCD`: activate-to-read/write delay (open new row). `CL` (CAS Latency): read command-to-first-data delay.' },
        { q: 'What is FR-FCFS scheduling?', a: 'First-Ready, First-Come First-Served: issues row-buffer hits whose timing constraints are already satisfied before older row misses to improve throughput.' }
      ]
    }
  ];

  const QUIZ = [
    { id: 'mmq1', diff: 'BEGINNER', q: 'Why do 6T SRAM macros use differential sense amplifiers?', opts: ['To avoid writing data', 'To amplify a small bitline ΔV rapidly without waiting for full rail-to-rail swing', 'To eliminate row decoders', 'To replace clock trees'], ans: 1, exp: 'Sense amps resolve tiny differential voltage swings (`BL` vs `BLB`) cleanly and quickly.' },
    { id: 'mmq2', diff: 'INTERMEDIATE', q: 'Which address placement maximizes parallel bandwidth for sequential streaming across 4 SRAM banks?', opts: ['Placing bank bits at the lowest index (`addr[1:0]`)', 'Placing bank bits at the MSBs', 'Connecting all beats to Bank 0', 'Disabling precharge'], ans: 0, exp: 'Low-order interleaving spreads consecutive addresses across all 4 banks evenly.' },
    { id: 'mmq3', diff: 'INTERMEDIATE', q: 'Why does a partial byte write hurt throughput on an ECC-protected word-wide SRAM?', opts: ['ECC forbids writes', 'It requires Read-Modify-Write (RMW) to recompute ECC over the entire word', 'It requires refresh', 'Byte enables are illegal in SRAM'], ans: 1, exp: 'Changing 1 byte changes the check bits across the whole word, forcing an RMW cycle.' },
    { id: 'mmq4', diff: 'INTERMEDIATE', q: 'What is the safest assumption about a foundry 1R1W SRAM macro on simultaneous same-address read & write?', opts: ['Always returns new data', 'Always returns old data', 'Treat collision as UNKNOWN unless guaranteed — add an explicit RTL bypass mux if needed', 'Never consumes power'], ans: 2, exp: 'Many real SRAM macros output `X` or corrupted data on RDW collision unless wrapped with bypass logic.' },
    { id: 'mmq5', diff: 'ADVANCED', q: 'How many SECDED check bits (Hamming + 1 overall parity bit) are required for a 64-bit data word?', opts: ['4 bits', '6 bits', '8 bits', '16 bits'], ans: 2, exp: '`2^7 = 128 >= 64 + 7 + 1 = 72`, so `r = 7` plus 1 overall parity bit = **8 check bits**.' },
    { id: 'mmq6', diff: 'ADVANCED', q: 'In SECDED decoding, what does `syndrome != 0` with `overall_parity == 0` indicate?', opts: ['Clean data', 'Correctable 1-bit error', 'Uncorrectable 2-bit error (UE)', 'Parity bit flip only'], ans: 2, exp: 'An even number of flips leaves overall parity 0 while producing a non-zero syndrome — 2-bit UE!' },
    { id: 'mmq7', diff: 'EXPERT', q: 'What command sequence is required on a DRAM **page conflict** (different row already open)?', opts: ['`RD` immediately', '`ACT → RD`', '`PRE → (tRP) → ACT → (tRCD) → RD`', '`REF → RD`'], ans: 2, exp: 'You must close the active row (`PRE`), wait `tRP`, open the target row (`ACT`), wait `tRCD`, then read.' },
    { id: 'mmq8', diff: 'EXPERT', q: 'What does background ECC scrubbing prevent?', opts: ['Clock jitter', 'Single-bit correctable errors accumulating into uncorrectable double-bit errors', 'Setup violations', 'Bank aliasing'], ans: 1, exp: 'Writing corrected data back clears soft errors before a second flip hits the same word.' }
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
    if (!Array.isArray(labState.memAcademyDone)) labState.memAcademyDone = [];

    const doneSet = new Set(labState.memAcademyDone);
    const markDone = (id) => {
      if (!doneSet.has(id)) {
        labState.memAcademyDone.push(id);
        doneSet.add(id);
        onSave();
      }
    };

    let body = '';
    if (viewTab === 'chapters') {
      const ch = CHAPTERS[chIdx] || CHAPTERS[0];
      body = `
        <div class="rev-list" role="tablist" aria-label="Memory chapters">
          ${CHAPTERS.map((c, i) => `<button type="button" class="eng-lab-pill ${i === chIdx ? 'active' : ''}" data-mma-ch="${i}">${doneSet.has(c.id) ? '✓ ' : ''}Ch ${c.num}: ${S.esc(c.title)}</button>`).join('')}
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
            <button type="button" class="btn btn-sm ${doneSet.has(ch.id) ? 'btn-primary' : ''}" id="mmaMarkCh">${doneSet.has(ch.id) ? '✓ Completed' : 'Mark Chapter Done'}</button>
          </div>
          <ul style="margin:0;padding-left:18px;font-size:0.86rem;color:var(--text);line-height:1.55;display:flex;flex-direction:column;gap:5px">
            ${ch.details.map((d) => `<li>${S.esc(d)}</li>`).join('')}
          </ul>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Architecture Diagram</div>
            <div class="eng-svg-box">${ch.archSvg}</div>
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Timing / State Diagram</div>
            <div class="eng-svg-box">${ch.waveSvg}</div>
          </div>
          <div>
            <div class="eng-code-tabs">
              <button type="button" class="cdclab-tab ${codeTab === 'rtl' ? 'active' : ''}" data-mma-code="rtl">Synthesizable RTL</button>
              <button type="button" class="cdclab-tab ${codeTab === 'tb' ? 'active' : ''}" data-mma-code="tb">Verification / Note</button>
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
                return `<button type="button" class="${cls}" data-mma-q="${S.esc(q.id)}" data-mma-o="${oi}"><strong>${String.fromCharCode(65 + oi)}.</strong> ${S.esc(opt)}</button>`;
              }).join('')}
              ${qGraded ? `<div style="font-size:0.82rem;color:var(--text-2);padding-top:4px"><strong>Explanation:</strong> ${S.esc(q.exp)}</div>` : ''}
            </div>
          `).join('')}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="mmaGradeBtn">Grade Memory Quiz</button>
            <button type="button" class="btn btn-sm" id="mmaResetQ">Reset</button>
            ${qGraded ? `<span class="badge ${score >= 6 ? 'badge-emerald' : 'badge-amber'} mono">Score: ${score}/${QUIZ.length}</span>` : ''}
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div class="data-table-wrap">
            <table class="data-table">
              <thead><tr><th>Data Width (d)</th><th>Hamming (r)</th><th>Overall P</th><th>Total Bits</th><th>Overhead</th></tr></thead>
              <tbody>
                <tr><td class="mono">32</td><td class="mono">6</td><td class="mono">+1</td><td class="mono">39</td><td class="mono">21.9%</td></tr>
                <tr><td class="mono">64</td><td class="mono">7</td><td class="mono">+1</td><td class="mono">72</td><td class="mono">12.5%</td></tr>
                <tr><td class="mono">128</td><td class="mono">8</td><td class="mono">+1</td><td class="mono">137</td><td class="mono">7.0%</td></tr>
              </tbody>
            </table>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="mmaOpenMem">Open FIFO &amp; RAM Visualizer →</button>
          </div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-emerald">Academy #12</span>
              <span class="badge badge-neutral mono">${doneSet.size}/${CHAPTERS.length + 1} completed</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.22rem">Advanced Memory Design Academy</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">6T SRAM architecture, memory banking, read-during-write &amp; byte enables, SECDED ECC, and DRAM controllers.</p>
          </div>
        </div>
        <div class="cdclab-tabs" role="tablist" aria-label="Memory Academy views">
          <button type="button" class="cdclab-tab ${viewTab === 'chapters' ? 'active' : ''}" data-mma-v="chapters">Chapters (5)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'quiz' ? 'active' : ''}" data-mma-v="quiz">${doneSet.has('mem_quiz') ? '✓ ' : ''}Mastery Quiz (8)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'ref' ? 'active' : ''}" data-mma-v="ref">ECC Table &amp; Lab</button>
        </div>
        ${body}
      </div>
    `;

    mount.querySelectorAll('[data-mma-v]').forEach((b) => {
      b.addEventListener('click', () => { viewTab = b.dataset.mmaV; render(mount, opts); });
    });
    if (viewTab === 'chapters') {
      mount.querySelectorAll('[data-mma-ch]').forEach((b) => {
        b.addEventListener('click', () => { chIdx = Number(b.dataset.mmaCh); codeTab = 'rtl'; render(mount, opts); });
      });
      mount.querySelectorAll('[data-mma-code]').forEach((b) => {
        b.addEventListener('click', () => { codeTab = b.dataset.mmaCode; render(mount, opts); });
      });
      mount.querySelector('#mmaMarkCh').addEventListener('click', () => {
        markDone(CHAPTERS[chIdx].id);
        render(mount, opts);
      });
    } else if (viewTab === 'quiz') {
      mount.querySelectorAll('[data-mma-q]').forEach((b) => {
        b.addEventListener('click', () => {
          if (qGraded) return;
          qSel[b.dataset.mmaQ] = Number(b.dataset.mmaO);
          render(mount, opts);
        });
      });
      mount.querySelector('#mmaGradeBtn').addEventListener('click', () => {
        qGraded = true;
        if (QUIZ.filter((q) => qSel[q.id] === q.ans).length >= 6) markDone('mem_quiz');
        render(mount, opts);
      });
      mount.querySelector('#mmaResetQ').addEventListener('click', () => {
        qSel = {}; qGraded = false; render(mount, opts);
      });
    } else {
      const b1 = mount.querySelector('#mmaOpenMem');
      if (b1) b1.addEventListener('click', () => onJumpTab('mem'));
    }
  }

  return { CHAPTERS, QUIZ, render };
})();
