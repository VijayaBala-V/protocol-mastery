'use strict';
/**
 * PM.SvAcademy — SystemVerilog Academy (Academy Module #11)
 *
 * Structured multi-chapter academy covering:
 *   Ch 1: Language Fundamentals & Data Types (BEGINNER)
 *   Ch 2: Interfaces, Modports & Packages (INTERMEDIATE)
 *   Ch 3: OOP: Classes, Inheritance & Polymorphism (INTERMEDIATE)
 *   Ch 4: Constrained-Random Verification (ADVANCED)
 *   Ch 5: Assertions & Stratified Event Scheduling (EXPERT)
 *
 * Includes: inline SVG architecture & timing/scheduling diagrams, separated
 * synthesizable RTL & testbench/OOP code, practical exercises, debug scenarios,
 * interview Q&A, 8 MCQs with explanations, and additive IndexedDB progress
 * tracking (state.labProgress.svAcademyDone).
 *
 * Honesty note: Educational IEEE 1800 SystemVerilog reference — not executed
 * inside a simulator/compiler in the browser.
 */
window.PM = window.PM || {};

PM.SvAcademy = (function () {
  const S = PM.Sec;

  const CHAPTERS = [
    {
      id: 'sv_ch1',
      num: 1,
      title: 'Language Fundamentals & Data Types',
      difficulty: 'BEGINNER',
      summary: 'SystemVerilog replaces legacy `reg`/`wire` confusion with `logic`, explicit procedural intent (`always_comb`/`always_ff`), and rich packed types.',
      details: [
        '4-state types (`logic`, `integer`, `time`) represent `0, 1, X, Z` — use `logic` for RTL so uninitialized bugs stay visible! 2-state types (`bit`, `int`, `byte`, `shortint`) only hold `0/1` — faster in TB software, but silently turn `X` into `0` at DUT boundaries.',
        'Intentional procedural blocks: `always_comb` (auto sensitivity, forbids latches/multiple drivers), `always_ff` (must use edge event & `<=`), `always_latch` (explicitly documents intended latches).',
        'Packed arrays (`logic [3:0][7:0] word`) occupy contiguous bits and can be sliced as a single vector; unpacked arrays (`logic [7:0] mem [0:15]`) store independent elements ideal for memories.',
        'Typed `enum` and `struct packed` make FSMs and bus packets self-documenting and catch illegal width/type assignments at compile time.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 130" role="img" aria-label="Packed vs unpacked array layout">
          <rect x="24" y="22" width="280" height="84" rx="8" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="164" y="42" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">Packed: logic [3:0][7:0] word</text>
          <rect x="44" y="54" width="60" height="34" fill="var(--emerald)" opacity="0.2" stroke="var(--emerald)"/><text x="74" y="75" text-anchor="middle" fill="var(--text)" font-size="9">B3</text>
          <rect x="104" y="54" width="60" height="34" fill="var(--emerald)" opacity="0.2" stroke="var(--emerald)"/><text x="134" y="75" text-anchor="middle" fill="var(--text)" font-size="9">B2</text>
          <rect x="164" y="54" width="60" height="34" fill="var(--emerald)" opacity="0.2" stroke="var(--emerald)"/><text x="194" y="75" text-anchor="middle" fill="var(--text)" font-size="9">B1</text>
          <rect x="224" y="54" width="60" height="34" fill="var(--emerald)" opacity="0.2" stroke="var(--emerald)"/><text x="254" y="75" text-anchor="middle" fill="var(--text)" font-size="9">B0</text>
          <rect x="336" y="22" width="280" height="84" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="476" y="42" text-anchor="middle" fill="var(--primary)" font-size="10.5" font-weight="800">Unpacked: logic [7:0] mem [0:3]</text>
          <rect x="356" y="54" width="52" height="34" fill="var(--primary)" opacity="0.2" stroke="var(--primary)"/><text x="382" y="75" text-anchor="middle" fill="var(--text)" font-size="9">mem[0]</text>
          <rect x="418" y="54" width="52" height="34" fill="var(--primary)" opacity="0.2" stroke="var(--primary)"/><text x="444" y="75" text-anchor="middle" fill="var(--text)" font-size="9">mem[1]</text>
          <rect x="480" y="54" width="52" height="34" fill="var(--primary)" opacity="0.2" stroke="var(--primary)"/><text x="506" y="75" text-anchor="middle" fill="var(--text)" font-size="9">mem[2]</text>
          <rect x="542" y="54" width="52" height="34" fill="var(--primary)" opacity="0.2" stroke="var(--primary)"/><text x="568" y="75" text-anchor="middle" fill="var(--text)" font-size="9">mem[3]</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 80" role="img" aria-label="4-state logic vs 2-state bit reset visibility">
          <rect x="20" y="16" width="290" height="46" rx="6" fill="var(--surface)" stroke="var(--rose)"/>
          <text x="165" y="36" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">logic (4-state): 0, 1, X, Z</text>
          <text x="165" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Exposes uninitialized reset bugs in RTL!</text>
          <rect x="330" y="16" width="290" height="46" rx="6" fill="var(--surface)" stroke="var(--amber)"/>
          <text x="475" y="36" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">bit (2-state): 0, 1 only</text>
          <text x="475" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Silently masks X -> 0 if used on RTL ports!</text>
        </svg>`,
      rtl:
`// Synthesizable packed struct & strongly typed enum
typedef enum logic [1:0] {
  ST_IDLE = 2'b00, ST_RUN = 2'b01, ST_DONE = 2'b10
} state_e;

typedef struct packed {
  logic        valid;
  logic [3:0]  id;
  logic [15:0] data;
} pkt_s; // Total width = 21 contiguous bits

state_e st_q, st_d;
always_comb begin
  st_d = st_q;
  unique case (st_q)
    ST_IDLE: if (go)   st_d = ST_RUN;
    ST_RUN:  if (done) st_d = ST_DONE;
    ST_DONE:           st_d = ST_IDLE;
    default:           st_d = ST_IDLE;
  endcase
end
always_ff @(posedge clk or negedge rst_n)
  st_q <= (!rst_n) ? ST_IDLE : st_d;`,
      tb:
`// 2-state vs 4-state check in TB
logic l_sig; // starts at 1'bx
bit   b_sig; // starts at 1'b0 (hides uninitialized!)
initial begin
  $display("logic default=%b, bit default=%b", l_sig, b_sig);
end`,
      exercise: 'Define a `struct packed` representing a 32-bit APB transfer request (`addr[11:0]`, `wdata[15:0]`, `write`, `en[2:0]`) and verify total bit width equals 32.',
      debug: 'Debug scenario: A testbench monitor stored sampled DUT signals in a `bit [7:0]` field. An uninitialized `8\'hxx` bus silently read as `8\'h00`, letting a missing reset pass the scoreboard! Switch sampled DUT-facing fields to `logic`.',
      interviews: [
        { q: 'When can `logic` NOT replace `wire` in SystemVerilog?', a: 'When a net has multiple drivers (e.g., tri-state buses or inout pads) — `logic` allows only a single procedural driver or continuous assignment.' },
        { q: 'Why does `always_comb` beat `always @(*)`?', a: 'It executes once automatically at time 0, forbids multiple procedural drivers on assigned variables, descends into called functions for sensitivity, and warns if latches appear.' }
      ]
    },
    {
      id: 'sv_ch2',
      num: 2,
      title: 'Interfaces, Modports & Packages',
      difficulty: 'INTERMEDIATE',
      summary: 'Interfaces bundle bus signals cleanly with directional `modport` views; packages replace fragile global `` `include `` files with clean namespaces.',
      details: [
        'An `interface` groups signals (`valid`, `ready`, `data`, etc.) into a single port connection, eliminating dozens of error-prone copy-pasted port wires across hierarchy levels.',
        '`modport` defines directional perspectives (`master`, `slave`, `monitor`) so tools catch accidental reversed drivers at compile time.',
        '`package` encapsulates shared `typedef`, `localparam`, structs, enums, and functions; import explicitly via `import my_pkg::pkt_s;` or `import my_pkg::*;`.',
        'Avoid putting variables that collide across modules in global scope — packages give deterministic compilation independent of file order.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 135" role="img" aria-label="SystemVerilog interface with master, slave and monitor modports">
          <rect x="20" y="34" width="130" height="64" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="85" y="62" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Producer</text>
          <text x="85" y="79" text-anchor="middle" fill="var(--primary)" font-size="9">modport master</text>
          <rect x="205" y="22" width="230" height="88" rx="9" fill="var(--surface-2)" stroke="var(--emerald)" stroke-width="2.2"/>
          <text x="320" y="48" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="800">interface axis_if #(W=32)</text>
          <text x="320" y="68" text-anchor="middle" fill="var(--text-2)" font-size="9">tvalid, tready, tdata, tlast</text>
          <text x="320" y="88" text-anchor="middle" fill="var(--amber)" font-size="9" font-weight="700">TB clocking block inside if</text>
          <rect x="490" y="34" width="130" height="64" rx="8" fill="var(--surface)" stroke="var(--violet)" stroke-width="2"/>
          <text x="555" y="62" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Consumer</text>
          <text x="555" y="79" text-anchor="middle" fill="var(--violet)" font-size="9">modport slave</text>
          <line x1="150" y1="66" x2="205" y2="66" stroke="var(--primary)" stroke-width="2.2"/>
          <line x1="435" y1="66" x2="490" y2="66" stroke="var(--violet)" stroke-width="2.2"/>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 78" role="img" aria-label="Package import vs include">
          <rect x="20" y="16" width="285" height="46" rx="6" fill="var(--surface)" stroke="var(--emerald)"/>
          <text x="162" y="36" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">package bus_pkg; (Compiled ONCE)</text>
          <text x="162" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Safe namespaces, shared types &amp; params</text>
          <rect x="335" y="16" width="285" height="46" rx="6" fill="var(--surface)" stroke="var(--rose)"/>
          <text x="477" y="36" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">Global \`include macros</text>
          <text x="477" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Order-dependent, name-collision prone</text>
        </svg>`,
      rtl:
`// Synthesizable package + parameterized interface with modports
package bus_pkg;
  localparam int DATA_W = 32;
  typedef struct packed { logic [3:0] id; logic [DATA_W-1:0] data; } beat_t;
endpackage

interface vr_if #(parameter int W = bus_pkg::DATA_W) (input logic clk);
  logic         valid, ready;
  logic [W-1:0] data;
  modport master (output valid, data, input ready);
  modport slave  (input  valid, data, output ready);
  modport mon    (input  valid, ready, data);
endinterface`,
      tb:
`// Virtual interface handle connects class-based TB to static DUT pins
// (Synthesizable RTL cannot declare 'virtual interface'!)
class driver;
  virtual vr_if.master vif;
  function new(virtual vr_if.master vif);
    this.vif = vif;
  endfunction
endclass`,
      exercise: 'Add a `modport mon` to an APB interface (`paddr`, `psel`, `penable`, `pwrite`, `pwdata`, `prdata`, `pready`, `pslverr`). What directions should every signal have?',
      debug: 'Debug scenario: Two separate IP teams both defined `` `define ADDR_W 16 `` and `` `define ADDR_W 32 `` globally — silently breaking compilation! Move constants into per-IP `package` namespaces.',
      interviews: [
        { q: 'Why do SV classes need a `virtual interface` instead of instantiating an `interface` directly?', a: 'Classes are dynamic software objects created at runtime, while interfaces are static hardware containers elaborated at compile time. `virtual` acts as a pointer/handle to the static interface instance.' },
        { q: 'What is the purpose of `modport` inside an interface?', a: 'It restricts signal directions (`input`/`output`) per module role so compilers catch accidental reversed connections or multiple drivers.' }
      ]
    },
    {
      id: 'sv_ch3',
      num: 3,
      title: 'OOP: Classes, Inheritance & Polymorphism',
      difficulty: 'INTERMEDIATE',
      summary: 'SystemVerilog OOP enables reusable transactions, drivers, and error-injection subclasses without duplicating verification code.',
      details: [
        'Class variables store **handles** (references), NOT inline copies! `b = a;` performs a handle copy (both point to the SAME object); mutating `b.addr` mutates `a.addr` too! Implement `clone()`/`copy()` for deep copies.',
        'Inheritance (`class err_pkt extends base_pkt`) reuses fields/methods and calls `super.new()` in constructors.',
        'Polymorphism requires the `virtual` keyword on base-class methods! Without `virtual`, calling `base_h.print()` runs the BASE method even when `base_h` holds a subclass handle.',
        'Abstract base classes (`virtual class`) with `pure virtual` methods define clean contracts that subclasses must implement.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 135" role="img" aria-label="Class inheritance and virtual polymorphism">
          <rect x="200" y="14" width="240" height="44" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="320" y="34" text-anchor="middle" fill="var(--primary)" font-size="10.5" font-weight="800">base_pkt</text>
          <text x="320" y="49" text-anchor="middle" fill="var(--text-2)" font-size="9">virtual function void display();</text>
          <line x1="260" y1="58" x2="155" y2="82" stroke="var(--emerald)" stroke-width="2"/>
          <line x1="380" y1="58" x2="485" y2="82" stroke="var(--amber)" stroke-width="2"/>
          <rect x="45" y="82" width="220" height="42" rx="7" fill="var(--surface-2)" stroke="var(--emerald)"/>
          <text x="155" y="101" text-anchor="middle" fill="var(--emerald)" font-size="10" font-weight="700">axi_pkt extends base_pkt</text>
          <text x="155" y="116" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Overrides display()</text>
          <rect x="375" y="82" width="220" height="42" rx="7" fill="var(--surface-2)" stroke="var(--amber)"/>
          <text x="485" y="101" text-anchor="middle" fill="var(--amber)" font-size="10" font-weight="700">err_pkt extends base_pkt</text>
          <text x="485" y="116" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Injects parity/CRC error</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 78" role="img" aria-label="Handle copy vs deep copy">
          <rect x="20" y="16" width="290" height="46" rx="6" fill="var(--surface)" stroke="var(--rose)"/>
          <text x="165" y="36" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="700">p2 = p1; (Handle Alias!)</text>
          <text x="165" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">p2.addr = 9 ALSO changes p1.addr to 9</text>
          <rect x="330" y="16" width="290" height="46" rx="6" fill="var(--surface)" stroke="var(--emerald)"/>
          <text x="475" y="36" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">p2 = p1.copy(); (Deep Copy)</text>
          <text x="475" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">Two independent objects in heap memory</text>
        </svg>`,
      rtl:
`// OOP classes are for verification/modeling — NOT synthesizable RTL!`,
      tb:
`// Polymorphic SystemVerilog transaction classes
class base_pkt;
  rand bit [7:0] addr;
  virtual function string fmt();
    return $sformatf("BASE addr=%0h", addr);
  endfunction
  virtual function base_pkt copy();
    base_pkt c = new(); c.addr = this.addr; return c;
  endfunction
endclass

class err_pkt extends base_pkt;
  rand bit bad_crc;
  virtual function string fmt();
    return $sformatf("ERR addr=%0h bad_crc=%0b", addr, bad_crc);
  endfunction
endclass`,
      exercise: 'Suppose `base_pkt b = err_pkt_h;` and `fmt()` is **NOT** declared `virtual` in `base_pkt`. Which version executes on `b.fmt()`?',
      debug: 'Debug scenario: Every entry pushed into a scoreboard queue mysteriously shows the LAST packet\'s data! Root cause: the monitor created ONE object before the `forever` loop and called `ap.write(pkt)` every cycle instead of creating/cloning a fresh object per transaction.',
      interviews: [
        { q: 'Shallow copy (`new p1`) vs deep copy (`copy()` method)?', a: 'Shallow copy duplicates top-level scalar fields, but nested class handles still point to the same sub-objects. Deep copy recursively clones nested objects too.' },
        { q: 'What happens if you forget `virtual` on a method overridden in a subclass?', a: 'Static dispatch uses the handle type (`base_pkt`) instead of the runtime object type (`err_pkt`), breaking polymorphism.' }
      ]
    },
    {
      id: 'sv_ch4',
      num: 4,
      title: 'Constrained-Random Verification',
      difficulty: 'ADVANCED',
      summary: 'SystemVerilog\'s constraint solver generates legal, corner-case-rich random stimulus without writing thousands of tedious directed tests.',
      details: [
        '`rand` picks any valid value uniformly (repeats allowed); `randc` cycles through ALL valid values randomly before repeating any value.',
        'Distribution weights: `:=` assigns weight to **each value** in a range; `:/` splits weight **equally across** the entire range! Huge common interview trap.',
        '`solve a before b` forces the solver to choose `a` uniformly FIRST, then solve `b` conditioned on `a` (changes probability distribution, not legal solution space!).',
        'Check the return value of `obj.randomize()` (`if (!obj.randomize()) $fatal(...)`) — over-constrained conflicting rules fail silently if unchecked!'
      ],
      archSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="dist := vs :/ weight comparison">
          <rect x="20" y="20" width="290" height="80" rx="8" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="165" y="42" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="800">:= (Per-Value Weight)</text>
          <text x="165" y="64" text-anchor="middle" fill="var(--text)" font-size="9.5" font-family="monospace">x dist { 0 := 10, [1:4] := 10 };</text>
          <text x="165" y="84" text-anchor="middle" fill="var(--text-2)" font-size="9">Total = 10 + 4×10 = 50 (0 is 20%!)</text>
          <rect x="330" y="20" width="290" height="80" rx="8" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="475" y="42" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="800">:/ (Per-Range Weight)</text>
          <text x="475" y="64" text-anchor="middle" fill="var(--text)" font-size="9.5" font-family="monospace">x dist { 0 :/ 10, [1:4] :/ 10 };</text>
          <text x="475" y="84" text-anchor="middle" fill="var(--text-2)" font-size="9">Total = 10 + 10 = 20 (0 is 50%!)</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 78" role="img" aria-label="Randomize callback lifecycle">
          <rect x="24" y="20" width="180" height="38" rx="6" fill="var(--surface)" stroke="var(--primary)"/>
          <text x="114" y="43" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">1. pre_randomize()</text>
          <rect x="230" y="20" width="180" height="38" rx="6" fill="var(--surface-2)" stroke="var(--emerald)"/>
          <text x="320" y="43" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">2. Constraint Solver</text>
          <rect x="436" y="20" width="180" height="38" rx="6" fill="var(--surface)" stroke="var(--amber)"/>
          <text x="526" y="43" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">3. post_randomize()</text>
        </svg>`,
      rtl:
`// Constraints & randomize() belong exclusively in verification testbenches.`,
      tb:
`class axi_txn;
  rand bit        is_write;
  rand bit [1:0]  burst;
  rand bit [3:0]  len;
  rand bit [11:0] addr;

  constraint c_burst {
    burst inside {2'b00, 2'b01, 2'b10};
    (burst == 2'b10) -> len inside {1, 3, 7, 15}; // WRAP len rule
    solve is_write before len;
    len dist { 0 := 30, [1:7] :/ 50, [8:15] :/ 20 };
  }
endclass`,
      exercise: 'Compute the exact probability of `x == 0` in `x dist { 0 := 2, [1:4] := 2 }` vs `x dist { 0 :/ 2, [1:4] :/ 2 }`.',
      debug: 'Debug scenario: `txn.randomize()` keeps producing `len == 0, burst == 0, addr == 0` on every run! Root cause: a conflicting inline constraint (`with { len == 5; len == 2; }`) caused `randomize()` to fail and leave fields unchanged — always check its return value!',
      interviews: [
        { q: 'Why can `solve a before b` never turn an illegal value legal?', a: 'It only guides probability weighting among already-legal solutions; it does not modify the boolean constraint equations.' },
        { q: 'Constraint conflict with `soft` vs hard constraints?', a: 'A `soft` constraint acts as a default that tests can safely override in `randomize() with { ... }` without causing solver failure.' }
      ]
    },
    {
      id: 'sv_ch5',
      num: 5,
      title: 'Assertions & Stratified Event Scheduling',
      difficulty: 'EXPERT',
      summary: 'Understanding IEEE 1800 event regions explains why NBA (`<=`) prevents races and how concurrent SVA samples clean glitch-free values.',
      details: [
        'Each time step executes ordered regions: **Preponed** (concurrent SVA samples here, before any updates!) → **Active** (blocking `=`, continuous `assign`, RHS of `<=`) → **Inactive** (`#0`) → **NBA** (LHS updates of `<=`) → **Observed** (SVA properties evaluate!) → **Reactive** (program/testbench response).',
        'Because concurrent SVA samples in **Preponed** and evaluates in **Observed**, it is completely immune to race conditions with `always_ff` non-blocking updates!',
        'SVA repetition operators: `a[*3]` (consecutive 3 cycles), `a[->2]` (goto: 2nd occurrence ends on `a==1`), `a[=2]` (non-consecutive: 2 occurrences, may continue after).',
        'Use `bind dut_module my_sva_checker u_chk (.*);` to attach protocol/assertion checkers cleanly without touching a single line of synthesizable RTL.'
      ],
      archSvg: `
        <svg viewBox="0 0 640 120" role="img" aria-label="IEEE 1800 stratified event scheduling regions">
          <rect x="14" y="30" width="96" height="54" rx="6" fill="var(--surface)" stroke="var(--violet)" stroke-width="2"/>
          <text x="62" y="54" text-anchor="middle" fill="var(--violet)" font-size="9.5" font-weight="800">Preponed</text>
          <text x="62" y="69" text-anchor="middle" fill="var(--text-2)" font-size="8">SVA Sample</text>
          <line x1="110" y1="57" x2="122" y2="57" stroke="var(--text-2)" stroke-width="1.8"/>
          <rect x="122" y="30" width="96" height="54" rx="6" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
          <text x="170" y="54" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="800">Active</text>
          <text x="170" y="69" text-anchor="middle" fill="var(--text-2)" font-size="8">= &amp; RHS</text>
          <line x1="218" y1="57" x2="230" y2="57" stroke="var(--text-2)" stroke-width="1.8"/>
          <rect x="230" y="30" width="84" height="54" rx="6" fill="var(--surface)" stroke="var(--text-2)" stroke-width="1.6"/>
          <text x="272" y="54" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="800">Inactive</text>
          <text x="272" y="69" text-anchor="middle" fill="var(--text-2)" font-size="8">#0 delays</text>
          <line x1="314" y1="57" x2="326" y2="57" stroke="var(--text-2)" stroke-width="1.8"/>
          <rect x="326" y="30" width="90" height="54" rx="6" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
          <text x="371" y="54" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="800">NBA</text>
          <text x="371" y="69" text-anchor="middle" fill="var(--text-2)" font-size="8">LHS of &lt;=</text>
          <line x1="416" y1="57" x2="428" y2="57" stroke="var(--text-2)" stroke-width="1.8"/>
          <rect x="428" y="30" width="96" height="54" rx="6" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
          <text x="476" y="54" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="800">Observed</text>
          <text x="476" y="69" text-anchor="middle" fill="var(--text-2)" font-size="8">SVA Eval</text>
          <line x1="524" y1="57" x2="536" y2="57" stroke="var(--text-2)" stroke-width="1.8"/>
          <rect x="536" y="30" width="90" height="54" rx="6" fill="var(--surface)" stroke="var(--rose)" stroke-width="2"/>
          <text x="581" y="54" text-anchor="middle" fill="var(--rose)" font-size="9.5" font-weight="800">Reactive</text>
          <text x="581" y="69" text-anchor="middle" fill="var(--text-2)" font-size="8">TB action</text>
        </svg>`,
      waveSvg: `
        <svg viewBox="0 0 640 78" role="img" aria-label="SVA repetition operators summary">
          <rect x="20" y="16" width="190" height="46" rx="6" fill="var(--surface)" stroke="var(--primary)"/>
          <text x="115" y="36" text-anchor="middle" fill="var(--primary)" font-size="9.5" font-weight="700">sig[*3]</text>
          <text x="115" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">3 consecutive cycles HIGH</text>
          <rect x="225" y="16" width="190" height="46" rx="6" fill="var(--surface)" stroke="var(--emerald)"/>
          <text x="320" y="36" text-anchor="middle" fill="var(--emerald)" font-size="9.5" font-weight="700">sig[->2]</text>
          <text x="320" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">2nd HIGH ends exact cycle</text>
          <rect x="430" y="16" width="190" height="46" rx="6" fill="var(--surface)" stroke="var(--amber)"/>
          <text x="525" y="36" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">sig[=2]</text>
          <text x="525" y="51" text-anchor="middle" fill="var(--text-2)" font-size="8.5">2 non-consecutive HIGHs</text>
        </svg>`,
      rtl:
`// Keep assertions outside DUT RTL using bind:
// bind my_fifo fifo_sva_chk #(.DEPTH(DEPTH)) u_chk (.*);`,
      tb:
`// Sequence using goto repetition: grant must follow 2 non-consecutive reqs
sequence s_two_reqs;
  req[->2];
endsequence
assert property (@(posedge clk) disable iff (!rst_n) s_two_reqs |=> ack);`,
      exercise: 'Explain why an immediate `assert (q == 1)` right after a clock edge can spuriously fail when `q` is updated via `<=`, whereas a concurrent `assert property` sees the exact pre-edge value.',
      debug: 'Debug scenario: Two simulators report different results on the same Verilog testbench! Root cause: mixed blocking `=` assignments inside clocked blocks across modules — Active-region execution order is undefined across independent `always` blocks!',
      interviews: [
        { q: 'In which event region do concurrent SVA assertions sample their signal values?', a: 'The Preponed region — right before any Active/NBA updates occur in that time step.' },
        { q: 'Difference between `a[->2]` and `a[=2]`?', a: '`a[->2]` (goto repetition) matches strictly on the cycle the 2nd `a==1` occurs. `a[=2]` (non-consecutive) allows trailing cycles of `a==0` before completing.' }
      ]
    }
  ];

  const QUIZ = [
    { id: 'svq1', diff: 'BEGINNER', q: 'Which SystemVerilog data type hides uninitialized `X` values by defaulting to `0`?', opts: ['`logic`', '`wire`', '`bit`', '`integer`'], ans: 2, exp: '`bit` is 2-state (`0`/`1` only), masking `X`/`Z` bugs when used on RTL signals.' },
    { id: 'svq2', diff: 'BEGINNER', q: 'Which statement is true about `always_comb`?', opts: ['It allows multiple drivers', 'It executes once at time 0 and warns on unintended latches', 'It requires manual sensitivity list', 'It uses only `<=`'], ans: 1, exp: '`always_comb` infers full sensitivity, enforces single-driver rules, and documents combinational intent.' },
    { id: 'svq3', diff: 'INTERMEDIATE', q: 'Why do SV verification classes use `virtual interface`?', opts: ['To synthesize classes into gates', 'Because dynamic classes cannot directly contain static hardware interfaces', 'To replace packages', 'To force 2-state logic'], ans: 1, exp: '`virtual` gives runtime class objects a handle to an elaborated static interface.' },
    { id: 'svq4', diff: 'INTERMEDIATE', q: 'What happens if `p2 = p1;` is executed on two class handles?', opts: ['A deep copy is created', 'Both handles alias the exact same object in memory', 'It causes a compile error', 'Only static fields copy'], ans: 1, exp: 'Class assignments copy the handle reference, not the object contents.' },
    { id: 'svq5', diff: 'INTERMEDIATE', q: 'Which keyword is required on a base-class method to enable runtime polymorphism?', opts: ['`static`', '`local`', '`virtual`', '`randc`'], ans: 2, exp: 'Without `virtual`, method calls resolve statically based on the handle type.' },
    { id: 'svq6', diff: 'ADVANCED', q: 'In `x dist { 0 := 10, [1:4] := 10 }`, what is the probability of `x == 0`?', opts: ['50%', '20%', '10%', '25%'], ans: 1, exp: '`:=` gives weight 10 to each value (`0,1,2,3,4` → total 50), so `P(0) = 10/50 = 20%`.' },
    { id: 'svq7', diff: 'ADVANCED', q: 'How does `randc` differ from `rand`?', opts: ['`randc` is faster', '`randc` cycles through every valid value once before repeating', '`randc` ignores constraints', '`randc` only works on 1 bit'], ans: 1, exp: '`randc` (random-cyclic) guarantees no repeat until the entire solution cycle completes.' },
    { id: 'svq8', diff: 'EXPERT', q: 'In which IEEE 1800 scheduling region do concurrent SVA assertions sample values?', opts: ['Active', 'NBA', 'Preponed', 'Reactive'], ans: 2, exp: 'Sampling in the Preponed region prevents race conditions against Active/NBA updates.' }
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
    if (!Array.isArray(labState.svAcademyDone)) labState.svAcademyDone = [];

    const doneSet = new Set(labState.svAcademyDone);
    const markDone = (id) => {
      if (!doneSet.has(id)) {
        labState.svAcademyDone.push(id);
        doneSet.add(id);
        onSave();
      }
    };

    let body = '';
    if (viewTab === 'chapters') {
      const ch = CHAPTERS[chIdx] || CHAPTERS[0];
      body = `
        <div class="rev-list" role="tablist" aria-label="SystemVerilog chapters">
          ${CHAPTERS.map((c, i) => `<button type="button" class="eng-lab-pill ${i === chIdx ? 'active' : ''}" data-sva-ch="${i}">${doneSet.has(c.id) ? '✓ ' : ''}Ch ${c.num}: ${S.esc(c.title)}</button>`).join('')}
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
            <button type="button" class="btn btn-sm ${doneSet.has(ch.id) ? 'btn-primary' : ''}" id="svaMarkCh">${doneSet.has(ch.id) ? '✓ Completed' : 'Mark Chapter Done'}</button>
          </div>
          <ul style="margin:0;padding-left:18px;font-size:0.86rem;color:var(--text);line-height:1.55;display:flex;flex-direction:column;gap:5px">
            ${ch.details.map((d) => `<li>${S.esc(d)}</li>`).join('')}
          </ul>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Architecture Diagram</div>
            <div class="eng-svg-box">${ch.archSvg}</div>
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:800;color:var(--text-3);margin-bottom:6px;text-transform:uppercase">Concept / Comparison Diagram</div>
            <div class="eng-svg-box">${ch.waveSvg}</div>
          </div>
          <div>
            <div class="eng-code-tabs">
              <button type="button" class="cdclab-tab ${codeTab === 'rtl' ? 'active' : ''}" data-sva-code="rtl">RTL / Package / Interface</button>
              <button type="button" class="cdclab-tab ${codeTab === 'tb' ? 'active' : ''}" data-sva-code="tb">OOP / Testbench / SVA</button>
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
                return `<button type="button" class="${cls}" data-sva-q="${S.esc(q.id)}" data-sva-o="${oi}"><strong>${String.fromCharCode(65 + oi)}.</strong> ${S.esc(opt)}</button>`;
              }).join('')}
              ${qGraded ? `<div style="font-size:0.82rem;color:var(--text-2);padding-top:4px"><strong>Explanation:</strong> ${S.esc(q.exp)}</div>` : ''}
            </div>
          `).join('')}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="svaGradeBtn">Grade SystemVerilog Quiz</button>
            <button type="button" class="btn btn-sm" id="svaResetQ">Reset</button>
            ${qGraded ? `<span class="badge ${score >= 6 ? 'badge-emerald' : 'badge-amber'} mono">Score: ${score}/${QUIZ.length}</span>` : ''}
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="svaOpenPg">Open RTL Playground →</button>
            <button type="button" class="btn btn-sm" id="svaOpenSva">Open SVA Evaluator Lab →</button>
          </div>
          <div class="lab-honesty-note"><strong>Honesty Note:</strong> Standard IEEE 1800 SystemVerilog educational reference — compile with Verilator, Icarus Verilog, or commercial simulators for real execution.</div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Academy #11</span>
              <span class="badge badge-neutral mono">${doneSet.size}/${CHAPTERS.length + 1} completed</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.22rem">SystemVerilog Academy</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Language fundamentals, interfaces &amp; packages, OOP polymorphism, constrained-random verification, assertions &amp; scheduling.</p>
          </div>
        </div>
        <div class="cdclab-tabs" role="tablist" aria-label="SystemVerilog Academy views">
          <button type="button" class="cdclab-tab ${viewTab === 'chapters' ? 'active' : ''}" data-sva-v="chapters">Chapters (5)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'quiz' ? 'active' : ''}" data-sva-v="quiz">${doneSet.has('sv_quiz') ? '✓ ' : ''}Mastery Quiz (8)</button>
          <button type="button" class="cdclab-tab ${viewTab === 'ref' ? 'active' : ''}" data-sva-v="ref">Labs &amp; Links</button>
        </div>
        ${body}
      </div>
    `;

    mount.querySelectorAll('[data-sva-v]').forEach((b) => {
      b.addEventListener('click', () => { viewTab = b.dataset.svaV; render(mount, opts); });
    });
    if (viewTab === 'chapters') {
      mount.querySelectorAll('[data-sva-ch]').forEach((b) => {
        b.addEventListener('click', () => { chIdx = Number(b.dataset.svaCh); codeTab = 'rtl'; render(mount, opts); });
      });
      mount.querySelectorAll('[data-sva-code]').forEach((b) => {
        b.addEventListener('click', () => { codeTab = b.dataset.svaCode; render(mount, opts); });
      });
      mount.querySelector('#svaMarkCh').addEventListener('click', () => {
        markDone(CHAPTERS[chIdx].id);
        render(mount, opts);
      });
    } else if (viewTab === 'quiz') {
      mount.querySelectorAll('[data-sva-q]').forEach((b) => {
        b.addEventListener('click', () => {
          if (qGraded) return;
          qSel[b.dataset.svaQ] = Number(b.dataset.svaO);
          render(mount, opts);
        });
      });
      mount.querySelector('#svaGradeBtn').addEventListener('click', () => {
        qGraded = true;
        if (QUIZ.filter((q) => qSel[q.id] === q.ans).length >= 6) markDone('sv_quiz');
        render(mount, opts);
      });
      mount.querySelector('#svaResetQ').addEventListener('click', () => {
        qSel = {}; qGraded = false; render(mount, opts);
      });
    } else {
      const b1 = mount.querySelector('#svaOpenPg');
      if (b1) b1.addEventListener('click', () => onJumpTab('pg'));
      const b2 = mount.querySelector('#svaOpenSva');
      if (b2) b2.addEventListener('click', () => onJumpTab('sva'));
    }
  }

  return { CHAPTERS, QUIZ, render };
})();
