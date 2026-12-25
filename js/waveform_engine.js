'use strict';
/**
 * PM.WaveformEngine — Dedicated Interactive Timing Diagram Animation Engine (Module 2)
 *
 * Supports:
 * - clock, reset, enable, VALID, READY, address, data, response, and flag signals
 * - Cycle numbers + nanosecond time scale (configurable periodNs)
 * - Animated transition highlighting + Play / Pause / Next / Prev / Reset controls
 * - Playback speeds: 0.5x, 1x, 2x, 4x
 * - Current clock-cycle highlight + horizontal scroll auto-follow
 * - Click/select any signal row to inspect live value, transition, and role
 * - Cycle-by-cycle signal transition explanations
 * - Zoom controls (0.75x .. 2x) + horizontal scrolling
 * - Automatic handshake markers whenever VALID && READY are both HIGH
 * - Backpressure & wait-state indicators + live Correct vs Incorrect toggle
 *
 * Clearly labeled as a deterministic JS behavioral waveform demonstration
 * (NOT an RTL compiler or hardware simulator).
 */
window.PM = window.PM || {};

PM.WaveformEngine = (function () {
  const S = PM.Sec;

  const SCENARIOS = [
    {
      id: 'axi_write_bp',
      title: 'AXI4 Write Handshake w/ Backpressure',
      protocol: 'AMBA AXI4',
      periodNs: 4,
      validSig: 'WVALID',
      readySig: 'WREADY',
      desc: 'Compare a legal AXI4 write stall (holding WVALID & WDATA stable while WREADY=0) against an illegal early change that drops Beat 1.',
      correct: {
        label: 'Correct Timing ✓',
        notes: [
          'T0 (0 ns): ARESETn=0 asserts reset; all VALID signals stay LOW.',
          'T1 (4 ns): Reset released; AW handshake accepts 2-beat burst at 0x1000.',
          'T2 (8 ns): Beat 0 handshake (WVALID && WREADY) transfers 0xA0.',
          'T3 (12 ns): BACKPRESSURE! WREADY=0 — Manager HOLDS WVALID=1 and WDATA=0xB1 steady.',
          'T4 (16 ns): Wait state continues — WVALID & WDATA remain strictly unchanged.',
          'T5 (20 ns): WREADY=1 returns — Beat 1 (0xB1) completes cleanly!',
          'T6 (24 ns): Write response channel returns BRESP=OKAY.',
          'T7 (28 ns): Channel idle, zero lost beats.'
        ],
        signals: [
          { name: 'ACLK',    kind: 'clk', role: 'Clock (250 MHz, T=4 ns)', color: '#e2e8f0', vals: [0,1,0,1,0,1,0,1] },
          { name: 'ARESETn', kind: 'bit', role: 'Active-low async reset',  color: '#fbbf24', vals: [0,1,1,1,1,1,1,1] },
          { name: 'AWADDR',  kind: 'bus', role: 'Write address channel',   color: '#a78bfa', vals: ['—','0x1000','—','—','—','—','—','—'] },
          { name: 'WVALID',  kind: 'bit', role: 'Manager write valid',     color: '#38bdf8', vals: [0,0,1,1,1,1,0,0] },
          { name: 'WREADY',  kind: 'bit', role: 'Subordinate ready',       color: '#34d399', vals: [0,1,1,0,0,1,1,1] },
          { name: 'WDATA',   kind: 'bus', role: 'Write data payload',      color: '#fbbf24', vals: ['—','—','0xA0','0xB1','0xB1','0xB1','—','—'] },
          { name: 'BRESP',   kind: 'bus', role: 'Write response',          color: '#34d399', vals: ['—','—','—','—','—','—','OKAY','—'] }
        ]
      },
      incorrect: {
        label: 'Incorrect Timing ✗',
        notes: [
          'T0 (0 ns): ARESETn=0 asserts reset cleanly.',
          'T1 (4 ns): AW handshake accepts burst at 0x1000.',
          'T2 (8 ns): Beat 0 (0xA0) transfers cleanly.',
          'T3 (12 ns): VIOLATION! WREADY=0, yet Manager drops WVALID=0 early without completing Beat 1!',
          'T4 (16 ns): VIOLATION! WDATA mutates to 0xC2 before 0xB1 was accepted — Beat 1 LOST!',
          'T5 (20 ns): Subordinate receives corrupted 0xC2 instead of 0xB1.',
          'T6 (24 ns): BRESP=SLVERR / silent data corruption in silicon.',
          'T7 (28 ns): Protocol assertion (*VALID & !*READY |=> *VALID && $stable(payload)) FAILED!'
        ],
        signals: [
          { name: 'ACLK',    kind: 'clk', role: 'Clock (250 MHz, T=4 ns)', color: '#e2e8f0', vals: [0,1,0,1,0,1,0,1] },
          { name: 'ARESETn', kind: 'bit', role: 'Active-low async reset',  color: '#fbbf24', vals: [0,1,1,1,1,1,1,1] },
          { name: 'AWADDR',  kind: 'bus', role: 'Write address channel',   color: '#a78bfa', vals: ['—','0x1000','—','—','—','—','—','—'] },
          { name: 'WVALID',  kind: 'bit', role: 'Manager write valid',     color: '#fb7185', vals: [0,0,1,0,1,1,0,0], badIdx: [3] },
          { name: 'WREADY',  kind: 'bit', role: 'Subordinate ready',       color: '#34d399', vals: [0,1,1,0,0,1,1,1] },
          { name: 'WDATA',   kind: 'bus', role: 'Write data payload',      color: '#fb7185', vals: ['—','—','0xA0','0xB1','0xC2','0xC2','—','—'], badIdx: [3,4] },
          { name: 'BRESP',   kind: 'bus', role: 'Write response',          color: '#fb7185', vals: ['—','—','—','—','—','—','CORR!','—'], badIdx: [6] }
        ]
      }
    },
    {
      id: 'apb_wait_err',
      title: 'APB4 SETUP → ACCESS w/ PREADY Wait & PSLVERR',
      protocol: 'AMBA APB4',
      periodNs: 10,
      validSig: 'PENABLE',
      readySig: 'PREADY',
      desc: 'Observe the strict 2-phase APB4 transfer with PREADY wait states and compare legal stable signals vs illegal mid-wait mutation.',
      correct: {
        label: 'Correct Timing ✓',
        notes: [
          'T0 (0 ns): IDLE — PSEL=0, PENABLE=0.',
          'T1 (10 ns): SETUP — PSEL=1, PENABLE=0; PADDR=0x20, PWDATA=0x55 driven.',
          'T2 (20 ns): ACCESS (Wait) — PENABLE=1, PREADY=0; address/data held steady!',
          'T3 (30 ns): ACCESS (Wait) — Still stalled; signals remain strictly frozen.',
          'T4 (40 ns): HANDSHAKE! PENABLE=1 && PREADY=1 completes transfer with PSLVERR=1.',
          'T5 (50 ns): Back-to-back SETUP for next register 0x24.',
          'T6 (60 ns): ACCESS completes cleanly with PSLVERR=0 (OKAY).'
        ],
        signals: [
          { name: 'PCLK',    kind: 'clk', role: 'APB clock (100 MHz, 10 ns)', color: '#e2e8f0', vals: [0,1,0,1,0,1,0] },
          { name: 'PSEL',    kind: 'bit', role: 'Peripheral select',          color: '#a78bfa', vals: [0,1,1,1,1,1,1] },
          { name: 'PENABLE', kind: 'bit', role: 'ACCESS phase strobe',        color: '#38bdf8', vals: [0,0,1,1,1,0,1] },
          { name: 'PREADY',  kind: 'bit', role: 'Subordinate ready',          color: '#34d399', vals: [1,0,0,0,1,0,1] },
          { name: 'PADDR',   kind: 'bus', role: 'Register address',           color: '#fbbf24', vals: ['—','0x20','0x20','0x20','0x20','0x24','0x24'] },
          { name: 'PWDATA',  kind: 'bus', role: 'Write data',                 color: '#38bdf8', vals: ['—','0x55','0x55','0x55','0x55','0x99','0x99'] },
          { name: 'PSLVERR', kind: 'bus', role: 'Transfer error flag',        color: '#fb7185', vals: ['0','0','0','0','ERR','0','OK'] }
        ]
      },
      incorrect: {
        label: 'Incorrect Timing ✗',
        notes: [
          'T0 (0 ns): IDLE.',
          'T1 (10 ns): SETUP phase for 0x20.',
          'T2 (20 ns): VIOLATION! PADDR changes to 0x24 mid-ACCESS while PREADY=0!',
          'T3 (30 ns): VIOLATION! PSEL drops early before PREADY=1 — transfer aborted!',
          'T4 (40 ns): Subordinate latches wrong register/data.',
          'T5 (50 ns): Bus state machine desynchronized.',
          'T6 (60 ns): Silent CSR corruption.'
        ],
        signals: [
          { name: 'PCLK',    kind: 'clk', role: 'APB clock (100 MHz, 10 ns)', color: '#e2e8f0', vals: [0,1,0,1,0,1,0] },
          { name: 'PSEL',    kind: 'bit', role: 'Peripheral select',          color: '#fb7185', vals: [0,1,1,0,1,1,1], badIdx: [3] },
          { name: 'PENABLE', kind: 'bit', role: 'ACCESS phase strobe',        color: '#38bdf8', vals: [0,0,1,0,1,0,1], badIdx: [3] },
          { name: 'PREADY',  kind: 'bit', role: 'Subordinate ready',          color: '#34d399', vals: [1,0,0,0,1,0,1] },
          { name: 'PADDR',   kind: 'bus', role: 'Register address',           color: '#fb7185', vals: ['—','0x20','0x24','0x24','0x24','0x24','0x24'], badIdx: [2] },
          { name: 'PWDATA',  kind: 'bus', role: 'Write data',                 color: '#fb7185', vals: ['—','0x55','0x99','0x99','0x99','0x99','0x99'], badIdx: [2] },
          { name: 'PSLVERR', kind: 'bus', role: 'Transfer error flag',        color: '#fb7185', vals: ['0','0','BAD','BAD','BAD','0','OK'], badIdx: [2,3,4] }
        ]
      }
    },
    {
      id: 'cdc_2ff',
      title: 'Two-Flop CDC Synchronizer & Pulse Capture',
      protocol: 'CDC Engineering',
      periodNs: 5,
      validSig: '',
      readySig: '',
      desc: 'Watch a level signal cross from clk_src into clk_dst through FF1 (metastable settle window) and FF2 (clean settled output).',
      correct: {
        label: 'Correct 2-FF Sync ✓',
        notes: [
          'T0 (0 ns): Both domains reset to 0.',
          'T1 (5 ns): sig_src transitions 0→1 right near clk_dst aperture!',
          'T2 (10 ns): sync_ff1 samples META (intermediate voltage) — NOT fanned out downstream!',
          'T3 (15 ns): One full clk_dst cycle passes; sync_ff1 resolves cleanly to 1.',
          'T4 (20 ns): sync_ff2 latches clean logic 1 and drives destination logic safely.',
          'T5 (25 ns): Downstream logic observes deterministic glitch-free 1.',
          'T6 (30 ns): Both stages steady at 1.'
        ],
        signals: [
          { name: 'clk_dst',  kind: 'clk', role: 'Destination clock (200 MHz)', color: '#e2e8f0', vals: [0,1,0,1,0,1,0] },
          { name: 'sig_src',  kind: 'bit', role: 'Async source FF output',      color: '#38bdf8', vals: [0,1,1,1,1,1,1] },
          { name: 'sync_ff1', kind: 'bus', role: 'Stage 1 (absorbs META)',      color: '#fbbf24', vals: ['0','0','META','1','1','1','1'] },
          { name: 'sync_ff2', kind: 'bit', role: 'Stage 2 (safe fanout)',       color: '#34d399', vals: [0,0,0,0,1,1,1] },
          { name: 'dst_out',  kind: 'bit', role: 'Downstream clk_dst logic',    color: '#34d399', vals: [0,0,0,0,1,1,1] }
        ]
      },
      incorrect: {
        label: 'Incorrect (Tap FF1) ✗',
        notes: [
          'T0 (0 ns): Reset state.',
          'T1 (5 ns): sig_src crosses asynchronously near clk_dst edge.',
          'T2 (10 ns): VIOLATION! dst_out taps sync_ff1 directly — metastable voltage forks to logic!',
          'T3 (15 ns): Branch A sees 1 while Branch B sees 0 — illegal FSM state!',
          'T4 (20 ns): Corrupted state propagates across chip.',
          'T5 (25 ns): Intermittent silicon-only hang.',
          'T6 (30 ns): Always fan out strictly from final sync_ff2!'
        ],
        signals: [
          { name: 'clk_dst',  kind: 'clk', role: 'Destination clock (200 MHz)', color: '#e2e8f0', vals: [0,1,0,1,0,1,0] },
          { name: 'sig_src',  kind: 'bit', role: 'Async source FF output',      color: '#38bdf8', vals: [0,1,1,1,1,1,1] },
          { name: 'sync_ff1', kind: 'bus', role: 'Stage 1 (absorbs META)',      color: '#fb7185', vals: ['0','0','META','1','1','1','1'], badIdx: [2] },
          { name: 'dst_out',  kind: 'bus', role: 'BUGGY tap of FF1!',           color: '#fb7185', vals: ['0','0','0/1!','ERR','ERR','1','1'], badIdx: [2,3,4] }
        ]
      }
    },
    {
      id: 'fifo_ovf_unf',
      title: 'Sync FIFO Overflow & Underflow Protection',
      protocol: 'FIFO Design',
      periodNs: 4,
      validSig: 'wr_en',
      readySig: 'not_full',
      desc: 'Compare guarded FIFO writes/reads against unguarded overflow/underflow corruption.',
      correct: {
        label: 'Correct Guarded ✓',
        notes: [
          'T0 (0 ns): FIFO reset — count=0, empty=1, full=0.',
          'T1 (4 ns): Write accepted (wr_en && !full) → count=1.',
          'T2 (8 ns): Bursts fill FIFO to max depth=2 → full=1, not_full=0.',
          'T3 (12 ns): Write attempted while FULL — GUARDED & ignored; overflow_err=0.',
          'T4 (16 ns): Pop reads oldest entry cleanly → count=1.',
          'T5 (20 ns): Pop empties FIFO → count=0, empty=1.',
          'T6 (24 ns): Read attempted while EMPTY — GUARDED; underflow_err=0.'
        ],
        signals: [
          { name: 'clk',      kind: 'clk', role: 'FIFO clock',            color: '#e2e8f0', vals: [0,1,0,1,0,1,0] },
          { name: 'wr_en',    kind: 'bit', role: 'Write request',         color: '#38bdf8', vals: [0,1,1,1,0,0,0] },
          { name: 'not_full', kind: 'bit', role: '~full (space avail)',   color: '#34d399', vals: [1,1,1,0,1,1,1] },
          { name: 'rd_en',    kind: 'bit', role: 'Read request',          color: '#a78bfa', vals: [0,0,0,0,1,1,1] },
          { name: 'count',    kind: 'bus', role: 'Occupancy (depth=2)',   color: '#fbbf24', vals: ['0','1','2','2','1','0','0'] },
          { name: 'err_flag', kind: 'bus', role: 'Overflow/Underflow',    color: '#34d399', vals: ['OK','OK','OK','HOLD','OK','OK','HOLD'] }
        ]
      },
      incorrect: {
        label: 'Incorrect Unguarded ✗',
        notes: [
          'T0 (0 ns): Empty FIFO.',
          'T1 (4 ns): Write D1 → count=1.',
          'T2 (8 ns): Write D2 → FIFO FULL (count=2).',
          'T3 (12 ns): OVERFLOW! Unguarded write overwrites unread D1 inside memory!',
          'T4 (16 ns): Read returns corrupted overwritten data.',
          'T5 (20 ns): Read empties FIFO.',
          'T6 (24 ns): UNDERFLOW! Pointer wraps backward — garbage count & silent loss!'
        ],
        signals: [
          { name: 'clk',      kind: 'clk', role: 'FIFO clock',            color: '#e2e8f0', vals: [0,1,0,1,0,1,0] },
          { name: 'wr_en',    kind: 'bit', role: 'Write request',         color: '#38bdf8', vals: [0,1,1,1,0,0,0] },
          { name: 'not_full', kind: 'bit', role: '~full (ignored!)',      color: '#fb7185', vals: [1,1,1,0,1,1,1], badIdx: [3] },
          { name: 'rd_en',    kind: 'bit', role: 'Read request',          color: '#a78bfa', vals: [0,0,0,0,1,1,1] },
          { name: 'count',    kind: 'bus', role: 'Corrupted occupancy',   color: '#fb7185', vals: ['0','1','2','OVF!','1','0','UNF!'], badIdx: [3,6] },
          { name: 'err_flag', kind: 'bus', role: 'Data integrity status', color: '#fb7185', vals: ['OK','OK','OK','LOST!','CORR','OK','GARB!'], badIdx: [3,4,6] }
        ]
      }
    },
    {
      id: 'axi_read_bp',
      title: 'AXI4 Read Transaction w/ RREADY Backpressure',
      protocol: 'AMBA AXI4',
      periodNs: 4,
      validSig: 'RVALID',
      readySig: 'RREADY',
      desc: 'Track AR address acceptance followed by 2-beat R data return with RREADY backpressure and RLAST.',
      correct: {
        label: 'Correct Timing ✓',
        notes: [
          'T0 (0 ns): Reset asserted; ARVALID and RVALID LOW.',
          'T1 (4 ns): AR handshake accepts 2-beat INCR read from 0x2000.',
          'T2 (8 ns): Memory read latency (RVALID=0, RREADY=1 pre-asserted — legal).',
          'T3 (12 ns): Beat 0 (0x11) handshake completes (RVALID && RREADY).',
          'T4 (16 ns): Manager backpressure (RREADY=0)! Subordinate HOLDS RVALID=1, RDATA=0x22, RLAST=1.',
          'T5 (20 ns): RREADY=1 resumes — Beat 1 (0x22) + RLAST complete cleanly.',
          'T6 (24 ns): RVALID drops; bus returns to IDLE.'
        ],
        signals: [
          { name: 'ACLK',   kind: 'clk', role: 'AXI clock (250 MHz)',     color: '#e2e8f0', vals: [0,1,0,1,0,1,0] },
          { name: 'ARADDR', kind: 'bus', role: 'Read address channel',    color: '#a78bfa', vals: ['—','0x2000','—','—','—','—','—'] },
          { name: 'RVALID', kind: 'bit', role: 'Subordinate read valid',  color: '#38bdf8', vals: [0,0,0,1,1,1,0] },
          { name: 'RREADY', kind: 'bit', role: 'Manager read ready',      color: '#34d399', vals: [0,1,1,1,0,1,1] },
          { name: 'RDATA',  kind: 'bus', role: 'Read data payload',       color: '#fbbf24', vals: ['—','—','LAT','0x11','0x22','0x22','—'] },
          { name: 'RLAST',  kind: 'bit', role: 'Final beat indicator',    color: '#a78bfa', vals: [0,0,0,0,1,1,0] },
          { name: 'RRESP',  kind: 'bus', role: 'Per-beat read response',  color: '#34d399', vals: ['—','—','—','OKAY','OKAY','OKAY','—'] }
        ]
      },
      incorrect: {
        label: 'Incorrect Timing ✗',
        notes: [
          'T0 (0 ns): Reset state.',
          'T1 (4 ns): AR handshake accepts read at 0x2000.',
          'T2 (8 ns): Memory latency.',
          'T3 (12 ns): Beat 0 (0x11) accepted.',
          'T4 (16 ns): VIOLATION! RREADY=0, yet Subordinate mutates RDATA to 0x99 and drops RLAST early!',
          'T5 (20 ns): Manager samples corrupted 0x99 with missing RLAST — burst framing broken!',
          'T6 (24 ns): Manager hangs forever waiting for RLAST.'
        ],
        signals: [
          { name: 'ACLK',   kind: 'clk', role: 'AXI clock (250 MHz)',     color: '#e2e8f0', vals: [0,1,0,1,0,1,0] },
          { name: 'ARADDR', kind: 'bus', role: 'Read address channel',    color: '#a78bfa', vals: ['—','0x2000','—','—','—','—','—'] },
          { name: 'RVALID', kind: 'bit', role: 'Subordinate read valid',  color: '#38bdf8', vals: [0,0,0,1,1,1,0] },
          { name: 'RREADY', kind: 'bit', role: 'Manager read ready',      color: '#34d399', vals: [0,1,1,1,0,1,1] },
          { name: 'RDATA',  kind: 'bus', role: 'Corrupted payload',       color: '#fb7185', vals: ['—','—','LAT','0x11','0x22','0x99','—'], badIdx: [4,5] },
          { name: 'RLAST',  kind: 'bit', role: 'Dropped RLAST!',          color: '#fb7185', vals: [0,0,0,0,1,0,0], badIdx: [5] },
          { name: 'RRESP',  kind: 'bus', role: 'Per-beat read response',  color: '#fb7185', vals: ['—','—','—','OKAY','OKAY','HANG!','—'], badIdx: [5] }
        ]
      }
    },
    {
      id: 'fifo_push_pop',
      title: 'FIFO Push, Pop & Simultaneous Read/Write',
      protocol: 'FIFO Design',
      periodNs: 4,
      validSig: 'wr_en',
      readySig: 'rd_en',
      hsLabel: 'SIM R+W',
      desc: 'Follow wr_ptr, rd_ptr, and occupancy across isolated push, simultaneous push+pop, and pop cycles.',
      correct: {
        label: 'Correct Pointers ✓',
        notes: [
          'T0 (0 ns): Reset — wr_ptr=0, rd_ptr=0, count=0, empty=1.',
          'T1 (4 ns): Push D1 — wr_ptr=1, rd_ptr=0, count=1.',
          'T2 (8 ns): Push D2 — wr_ptr=2, rd_ptr=0, count=2.',
          'T3 (12 ns): SIMULTANEOUS Push D3 + Pop D1 — wr_ptr=3, rd_ptr=1, count stays 2!',
          'T4 (16 ns): Pop D2 — wr_ptr=3, rd_ptr=2, count=1.',
          'T5 (20 ns): Pop D3 — wr_ptr=3, rd_ptr=3, count=0, empty=1.'
        ],
        signals: [
          { name: 'clk',    kind: 'clk', role: 'FIFO clock',             color: '#e2e8f0', vals: [0,1,0,1,0,1] },
          { name: 'wr_en',  kind: 'bit', role: 'Push enable',            color: '#38bdf8', vals: [0,1,1,1,0,0] },
          { name: 'rd_en',  kind: 'bit', role: 'Pop enable',             color: '#34d399', vals: [0,0,0,1,1,1] },
          { name: 'wr_ptr', kind: 'bus', role: 'Write pointer [2:0]',    color: '#38bdf8', vals: ['0','1','2','3','3','3'] },
          { name: 'rd_ptr', kind: 'bus', role: 'Read pointer [2:0]',     color: '#34d399', vals: ['0','0','0','1','2','3'] },
          { name: 'count',  kind: 'bus', role: 'Exact occupancy',        color: '#fbbf24', vals: ['0','1','2','2','1','0'] },
          { name: 'dout',   kind: 'bus', role: 'Popped data word',       color: '#a78bfa', vals: ['—','—','—','D1','D2','D3'] }
        ]
      },
      incorrect: {
        label: 'Incorrect Count Bug ✗',
        notes: [
          'T0 (0 ns): Reset — count=0.',
          'T1 (4 ns): Push D1 — count=1.',
          'T2 (8 ns): Push D2 — count=2.',
          'T3 (12 ns): BUG! else-if (wr_en) drops rd_en decrement — count wrongly jumps to 3 instead of staying 2!',
          'T4 (16 ns): Pop D2 — count stuck off-by-one at 2.',
          'T5 (20 ns): FIFO actually empty (wr_ptr==rd_ptr), yet count=1 causes bogus extra read!'
        ],
        signals: [
          { name: 'clk',    kind: 'clk', role: 'FIFO clock',             color: '#e2e8f0', vals: [0,1,0,1,0,1] },
          { name: 'wr_en',  kind: 'bit', role: 'Push enable',            color: '#38bdf8', vals: [0,1,1,1,0,0] },
          { name: 'rd_en',  kind: 'bit', role: 'Pop enable',             color: '#34d399', vals: [0,0,0,1,1,1] },
          { name: 'wr_ptr', kind: 'bus', role: 'Write pointer',          color: '#38bdf8', vals: ['0','1','2','3','3','3'] },
          { name: 'rd_ptr', kind: 'bus', role: 'Read pointer',           color: '#34d399', vals: ['0','0','0','1','2','3'] },
          { name: 'count',  kind: 'bus', role: 'BUGGY count (if/else)!', color: '#fb7185', vals: ['0','1','2','3!','2!','1!'], badIdx: [3,4,5] },
          { name: 'dout',   kind: 'bus', role: 'Popped data word',       color: '#fb7185', vals: ['—','—','—','D1','D2','GARB!'], badIdx: [5] }
        ]
      }
    },
    {
      id: 'async_fifo_cdc',
      title: 'Async FIFO Dual-Clock Gray Pointer CDC',
      protocol: 'CDC / FIFO',
      periodNs: 5,
      validSig: '',
      readySig: '',
      desc: 'Compare Gray-code pointer crossing (1-bit Δ per increment) vs binary multi-bit skew corruption across wr_clk → rd_clk.',
      correct: {
        label: 'Correct Gray Sync ✓',
        notes: [
          'T0 (0 ns): Reset — wr_bin=7 (0111), wr_gray=0100, rd domain synced to 0100.',
          'T1 (5 ns): wr_clk increments 7→8: ONLY 1 Gray bit toggles (0100 → 1100)!',
          'T2 (10 ns): rd_sync1 samples either old 0100 (7) or new 1100 (8) — NEVER invalid garbage.',
          'T3 (15 ns): rd_sync2 settles cleanly at 1100 (8).',
          'T4 (20 ns): rd_clk deasserts EMPTY safely and reads valid word.'
        ],
        signals: [
          { name: 'wr_clk',   kind: 'clk', role: 'Write domain clock',         color: '#38bdf8', vals: [0,1,0,1,0] },
          { name: 'rd_clk',   kind: 'clk', role: 'Async read domain clock',    color: '#34d399', vals: [0,0,1,0,1] },
          { name: 'wr_gray',  kind: 'bus', role: 'Registered Gray pointer',    color: '#38bdf8', vals: ['0100','1100','1100','1100','1100'] },
          { name: 'rd_sync1', kind: 'bus', role: 'rd_clk sync FF1',            color: '#fbbf24', vals: ['0100','0100','1100','1100','1100'] },
          { name: 'rd_sync2', kind: 'bus', role: 'rd_clk sync FF2 (safe)',     color: '#34d399', vals: ['0100','0100','0100','1100','1100'] },
          { name: 'empty',    kind: 'bit', role: 'Conservative empty flag',    color: '#a78bfa', vals: [1,1,1,0,0] }
        ]
      },
      incorrect: {
        label: 'Incorrect Binary Sync ✗',
        notes: [
          'T0 (0 ns): wr_bin=0111 (7).',
          'T1 (5 ns): wr_bin jumps 0111 → 1000: ALL 4 BITS toggle simultaneously!',
          'T2 (10 ns): Wire skew causes MSB to arrive first — rd_sync1 captures 1111 (15), a count that NEVER existed!',
          'T3 (15 ns): rd_sync2 outputs bogus 1111 — FIFO wrongly believes 8 extra words exist!',
          'T4 (20 ns): rd_clk reads uninitialized RAM garbage!'
        ],
        signals: [
          { name: 'wr_clk',   kind: 'clk', role: 'Write domain clock',         color: '#38bdf8', vals: [0,1,0,1,0] },
          { name: 'rd_clk',   kind: 'clk', role: 'Async read domain clock',    color: '#34d399', vals: [0,0,1,0,1] },
          { name: 'wr_bin',   kind: 'bus', role: 'Binary ptr (4 bits toggle!)',color: '#fb7185', vals: ['0111','1000','1000','1000','1000'], badIdx: [1] },
          { name: 'rd_sync1', kind: 'bus', role: 'Skewed sample = 15!',        color: '#fb7185', vals: ['0111','0111','1111!','1000','1000'], badIdx: [2] },
          { name: 'rd_sync2', kind: 'bus', role: 'Corrupted occupancy!',       color: '#fb7185', vals: ['0111','0111','0111','1111!','1000'], badIdx: [3] },
          { name: 'empty',    kind: 'bit', role: 'False deassert → underflow', color: '#fb7185', vals: [1,1,1,0,0], badIdx: [3] }
        ]
      }
    },
    {
      id: 'reset_bridge',
      title: 'Reset Assertion & Synchronous Deassertion',
      protocol: 'Reset / RDC',
      periodNs: 4,
      validSig: '',
      readySig: '',
      desc: 'Compare an async-assert / sync-deassert reset bridge against raw async release causing recovery/removal race.',
      correct: {
        label: 'Correct Reset Bridge ✓',
        notes: [
          'T0 (0 ns): ext_rst_n=0 asserts immediately — both bridge FFs clear to 0 even with stopped clock.',
          'T1 (4 ns): ext_rst_n releases asynchronously BETWEEN clock edges.',
          'T2 (8 ns): rst_s1 captures 1 synchronously; sync_rst_n stays safely LOW for 1 full cycle.',
          'T3 (12 ns): sync_rst_n deasserts cleanly right after posedge clk — zero recovery/removal violation!',
          'T4 (16 ns): Every flip-flop wakes up on the exact same clock edge.'
        ],
        signals: [
          { name: 'clk',        kind: 'clk', role: 'Domain clock',             color: '#e2e8f0', vals: [0,1,0,1,0] },
          { name: 'ext_rst_n',  kind: 'bit', role: 'Raw async external reset', color: '#fbbf24', vals: [0,1,1,1,1] },
          { name: 'rst_s1',     kind: 'bit', role: 'Reset bridge stage 1',     color: '#38bdf8', vals: [0,0,1,1,1] },
          { name: 'sync_rst_n', kind: 'bit', role: 'Clean domain reset out',   color: '#34d399', vals: [0,0,0,1,1] },
          { name: 'state_q',    kind: 'bus', role: 'FSM wakeup state',         color: '#34d399', vals: ['IDLE','IDLE','IDLE','RUN','RUN'] }
        ]
      },
      incorrect: {
        label: 'Incorrect Raw Release ✗',
        notes: [
          'T0 (0 ns): Reset asserted.',
          'T1 (4 ns): ext_rst_n releases directly inside FF setup/hold recovery window!',
          'T2 (8 ns): FF_A wakes up while FF_B stays in reset for 1 extra cycle (partial reset!).',
          'T3 (12 ns): FSM enters illegal undefined state!',
          'T4 (16 ns): Random boot-time hang in silicon.'
        ],
        signals: [
          { name: 'clk',       kind: 'clk', role: 'Domain clock',             color: '#e2e8f0', vals: [0,1,0,1,0] },
          { name: 'ext_rst_n', kind: 'bit', role: 'Raw async release!',       color: '#fb7185', vals: [0,1,1,1,1], badIdx: [1] },
          { name: 'ff_a',      kind: 'bit', role: 'Woke up at T2',            color: '#38bdf8', vals: [0,0,1,1,1] },
          { name: 'ff_b',      kind: 'bit', role: 'Stuck in reset at T2!',    color: '#fb7185', vals: [0,0,0,1,1], badIdx: [2] },
          { name: 'state_q',   kind: 'bus', role: 'Corrupt partial state',    color: '#fb7185', vals: ['IDLE','IDLE','ILLG!','ERR','HANG'], badIdx: [2,3,4] }
        ]
      }
    },
    {
      id: 'fsm_transitions',
      title: 'FSM State Transitions & Illegal-State Recovery',
      protocol: 'FSM Design',
      periodNs: 4,
      validSig: '',
      readySig: '',
      desc: 'Trace clean Moore FSM transitions (IDLE → REQ → BUSY → DONE → IDLE) vs a deadlock missing default recovery.',
      correct: {
        label: 'Correct FSM ✓',
        notes: [
          'T0 (0 ns): Reset puts state_q into IDLE (out=0).',
          'T1 (4 ns): start=1 → transitions IDLE → REQ (valid=1).',
          'T2 (8 ns): ready=1 → transitions REQ → BUSY (run=1).',
          'T3 (12 ns): last=1 → transitions BUSY → DONE (done=1).',
          'T4 (16 ns): ack=1 → cleanly returns to IDLE (out=0).',
          'T5 (20 ns): Default recovery guarantees illegal states return to IDLE.'
        ],
        signals: [
          { name: 'clk',     kind: 'clk', role: 'FSM clock',        color: '#e2e8f0', vals: [0,1,0,1,0,1] },
          { name: 'start',   kind: 'bit', role: 'Launch trigger',   color: '#38bdf8', vals: [0,1,0,0,0,0] },
          { name: 'ready',   kind: 'bit', role: 'Target accept',    color: '#34d399', vals: [0,0,1,0,0,0] },
          { name: 'last',    kind: 'bit', role: 'Final beat done',  color: '#fbbf24', vals: [0,0,0,1,0,0] },
          { name: 'ack',     kind: 'bit', role: 'Done acknowledge', color: '#a78bfa', vals: [0,0,0,0,1,0] },
          { name: 'state_q', kind: 'bus', role: 'Current FSM state',color: '#34d399', vals: ['IDLE','REQ','BUSY','DONE','IDLE','IDLE'] }
        ]
      },
      incorrect: {
        label: 'Incorrect Deadlock ✗',
        notes: [
          'T0 (0 ns): Starts in IDLE.',
          'T1 (4 ns): start=1 → enters REQ.',
          'T2 (8 ns): ready=1 → enters BUSY.',
          'T3 (12 ns): Glitch/SEU sends state_q to undefined 2’b11!',
          'T4 (16 ns): Missing default branch traps FSM forever in 2’b11.',
          'T5 (20 ns): Permanent deadlock until hard chip reset!'
        ],
        signals: [
          { name: 'clk',     kind: 'clk', role: 'FSM clock',        color: '#e2e8f0', vals: [0,1,0,1,0,1] },
          { name: 'start',   kind: 'bit', role: 'Launch trigger',   color: '#38bdf8', vals: [0,1,0,0,0,0] },
          { name: 'ready',   kind: 'bit', role: 'Target accept',    color: '#34d399', vals: [0,0,1,0,0,0] },
          { name: 'last',    kind: 'bit', role: 'Final beat done',  color: '#fbbf24', vals: [0,0,0,1,0,0] },
          { name: 'ack',     kind: 'bit', role: 'Done acknowledge', color: '#a78bfa', vals: [0,0,0,0,1,0] },
          { name: 'state_q', kind: 'bus', role: 'Trapped state!',   color: '#fb7185', vals: ['IDLE','REQ','BUSY','2b11!','DEAD!','DEAD!'], badIdx: [3,4,5] }
        ]
      }
    }
  ];

  const SPEEDS = [0.5, 1, 2, 4];
  const ZOOMS = [0.75, 1, 1.25, 1.5, 2];

  let st = {
    scId: SCENARIOS[0].id,
    variant: 'correct', // 'correct' | 'incorrect'
    idx: 0,
    playing: false,
    speed: 1,
    zoom: 1,
    selectedSig: 'WVALID',
    timerId: null
  };

  function stop() {
    if (st.timerId) {
      clearInterval(st.timerId);
      st.timerId = null;
    }
    st.playing = false;
  }

  function getScenario() {
    return SCENARIOS.find((s) => s.id === st.scId) || SCENARIOS[0];
  }

  function getVariantData(sc) {
    return st.variant === 'incorrect' ? sc.incorrect : sc.correct;
  }

  function detectHandshakes(sc, vdata) {
    if (!sc.validSig || !sc.readySig) return [];
    const vs = vdata.signals.find((s) => s.name === sc.validSig);
    const rs = vdata.signals.find((s) => s.name === sc.readySig);
    if (!vs || !rs) return [];
    const hits = [];
    for (let i = 0; i < vs.vals.length; i++) {
      if (vs.vals[i] && rs.vals[i]) hits.push(i);
    }
    return hits;
  }

  function transitionText(sig, idx) {
    const cur = sig.vals[idx];
    if (idx === 0) return `Initial value: ${cur}`;
    const prev = sig.vals[idx - 1];
    if (sig.kind === 'clk') return 'Rising/falling clock toggle';
    if (prev === cur) return `Held steady at ${cur}`;
    return `Transitioned ${prev} → ${cur}`;
  }

  function buildTruthRows(sc, vdata) {
    const sigs = (vdata && vdata.signals) || [];
    if (!sigs.length) return [];
    const n = sigs[0].vals.length;
    const vs = sc.validSig ? sigs.find((s) => s.name === sc.validSig) : null;
    const rs = sc.readySig ? sigs.find((s) => s.name === sc.readySig) : null;
    const fallbackSig = sigs.find((s) => s.kind === 'bus') || sigs.find((s) => s.kind !== 'clk') || sigs[0];
    const rows = [];
    for (let i = 0; i < n; i++) {
      const hasHs = Boolean(vs && rs);
      const vVal = hasHs ? (vs.vals[i] ? 1 : 0) : null;
      const rVal = hasHs ? (rs.vals[i] ? 1 : 0) : null;
      const xfer = hasHs ? Boolean(vVal && rVal) : false;
      rows.push({
        t: i,
        ns: i * (sc.periodNs || 4),
        hasHs,
        valid: vVal,
        ready: rVal,
        transfer: xfer,
        summary: fallbackSig ? String(fallbackSig.vals[i]) : ''
      });
    }
    return rows;
  }

  function renderTruthTableHtml(sc, vdata, curIdx, opts) {
    const rows = buildTruthRows(sc, vdata);
    if (!rows.length) return '';
    const hasHs = rows[0].hasHs;
    const hsWord = sc.hsLabel === 'SIM R+W' ? 'Sim R+W' : 'Transfer';
    const dataAttr = opts && opts.clickable ? 'data-wt-t' : '';
    const thead = hasHs
      ? `<tr><th>Clock</th><th>Time</th><th>${S.esc(sc.validSig)}</th><th>${S.esc(sc.readySig)}</th><th>${S.esc(hsWord)}</th></tr>`
      : `<tr><th>Clock</th><th>Time</th><th>Key Signal</th><th>Note</th></tr>`;
    const tbody = rows.map((r) => {
      const cls = [
        r.t === curIdx ? 'eng-row-active' : '',
        r.transfer ? 'eng-row-xfer' : ''
      ].filter(Boolean).join(' ');
      const clkAttr = dataAttr ? ` style="cursor:pointer" ${dataAttr}="${r.t}"` : '';
      if (hasHs) {
        return `<tr class="${cls}"${clkAttr}><td class="mono">T${r.t}</td><td class="mono">${r.ns} ns</td><td class="mono">${r.valid}</td><td class="mono">${r.ready}</td><td class="mono">${r.transfer ? 'Yes ✓' : 'No'}</td></tr>`;
      }
      const shortNote = String((vdata.notes && vdata.notes[r.t]) || '').replace(/^T\d+\s*\([^)]*\):\s*/, '').slice(0, 62);
      return `<tr class="${cls}"${clkAttr}><td class="mono">T${r.t}</td><td class="mono">${r.ns} ns</td><td class="mono">${S.esc(r.summary)}</td><td style="text-align:left;white-space:normal">${S.esc(shortNote)}</td></tr>`;
    }).join('');
    return `<div class="eng-truth-wrap"><table class="eng-truth-table"><thead>${thead}</thead><tbody>${tbody}</tbody></table></div>`;
  }

  function buildSvgFor(sc, vdata, hsList, opts) {
    const idx = opts.idx || 0;
    const zoom = opts.zoom || 1;
    const variant = opts.variant === 'incorrect' ? 'incorrect' : 'correct';
    const selectedSig = opts.selectedSig || '';
    const n = vdata.signals[0].vals.length;
    const cw = Math.round(74 * zoom);
    const padL = 104;
    const rowH = 42;
    const topY = 30;
    const W = padL + n * cw + 20;
    const H = topY + vdata.signals.length * rowH + 34;
    const markerTxt = sc.hsLabel === 'SIM R+W' ? 'SIM R+W' : 'XFER ✓';

    let grid = '';
    for (let i = 0; i < n; i++) {
      const x = padL + i * cw;
      const isCur = i === idx;
      const isHs = hsList.includes(i);
      grid += `<line x1="${x}" y1="18" x2="${x}" y2="${H - 30}" stroke="rgba(148,163,184,0.2)" stroke-dasharray="3 3"/>`;
      if (isHs && i <= idx) {
        grid += `<text x="${x + cw / 2}" y="13" fill="#34d399" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">${S.escXml(markerTxt)}</text>`;
      }
      grid += `<text x="${x + cw / 2}" y="${H - 16}" fill="${isCur ? '#38bdf8' : '#94a3b8'}" font-size="10" font-family="monospace" font-weight="${isCur ? '800' : '600'}" text-anchor="middle">T${i}</text>`;
      grid += `<text x="${x + cw / 2}" y="${H - 4}" fill="#6e83a6" font-size="8.5" font-family="monospace" text-anchor="middle">${i * (sc.periodNs || 4)}ns</text>`;
    }

    const cx = padL + idx * cw;
    const cursor = `<rect x="${cx}" y="17" width="${cw}" height="${H - 47}" rx="4" fill="${variant === 'incorrect' ? 'rgba(251,113,133,0.12)' : 'rgba(56,189,248,0.12)'}" stroke="${variant === 'incorrect' ? '#fb7185' : '#38bdf8'}" stroke-width="1.6"/>`;

    let rows = '';
    vdata.signals.forEach((sig, ri) => {
      const by = topY + ri * rowH + 26;
      const isSel = sig.name === selectedSig;
      if (isSel) {
        rows += `<rect x="2" y="${by - 27}" width="${W - 4}" height="34" rx="4" fill="rgba(56,189,248,0.08)" stroke="rgba(56,189,248,0.28)" stroke-width="1"/>`;
      }
      rows += `<text x="10" y="${by - 7}" fill="${isSel ? '#38bdf8' : S.escXml(sig.color)}" font-size="10.5" font-family="monospace" font-weight="800">${S.escXml(sig.name)}</text>`;

      if (sig.kind === 'clk') {
        const pts = [];
        for (let i = 0; i < n; i++) {
          const x = padL + i * cw;
          pts.push(`${x},${by}`, `${x},${by - 21}`, `${x + cw / 2},${by - 21}`, `${x + cw / 2},${by}`, `${x + cw},${by}`);
        }
        rows += `<polyline fill="none" stroke="${S.escXml(sig.color)}" stroke-width="2" points="${pts.join(' ')}"/>`;
      } else if (sig.kind === 'bus') {
        for (let i = 0; i < n; i++) {
          const x = padL + i * cw + 3;
          const bw = cw - 6;
          const shown = i <= idx;
          const isBad = sig.badIdx && sig.badIdx.includes(i);
          const col = !shown ? 'rgba(148,163,184,0.24)' : isBad ? '#fb7185' : sig.color;
          const fill = !shown ? 'rgba(148,163,184,0.04)' : isBad ? 'rgba(251,113,133,0.18)' : 'rgba(56,189,248,0.12)';
          rows += `<rect x="${x}" y="${by - 22}" width="${bw}" height="24" rx="4" fill="${fill}" stroke="${S.escXml(col)}" stroke-width="${i === idx ? '2' : '1.2'}"/>`;
          rows += `<text x="${x + bw / 2}" y="${by - 6}" fill="${shown ? S.escXml(col) : '#6e83a6'}" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">${shown ? S.escXml(sig.vals[i]) : '·'}</text>`;
        }
      } else {
        const solid = [], faint = [];
        const hi = by - 21;
        for (let i = 0; i < n; i++) {
          const x0 = padL + i * cw, x1 = x0 + cw;
          const y = sig.vals[i] ? hi : by;
          if (i <= idx) solid.push(`${x0},${y}`, `${x1},${y}`);
          else faint.push(`${x0},${y}`, `${x1},${y}`);
        }
        if (faint.length) rows += `<polyline fill="none" stroke="${S.escXml(sig.color)}" stroke-opacity="0.22" stroke-width="1.6" stroke-dasharray="4 3" points="${faint.join(' ')}"/>`;
        if (solid.length) rows += `<polyline fill="none" stroke="${S.escXml(sig.color)}" stroke-width="2.5" points="${solid.join(' ')}"/>`;
        if (sig.badIdx) {
          sig.badIdx.forEach((bi) => {
            if (bi <= idx) {
              rows += `<circle cx="${padL + bi * cw + cw / 2}" cy="${sig.vals[bi] ? hi : by}" r="4.5" fill="#fb7185"/>`;
            }
          });
        }
      }
    });

    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${S.escXml(sc.title)}">${grid}${cursor}${rows}</svg>`;
  }

  function buildSvg(sc, vdata, hsList) {
    return buildSvgFor(sc, vdata, hsList, st);
  }

  function startPlayback(mount) {
    stop();
    const sc = getScenario();
    const vdata = getVariantData(sc);
    const maxT = vdata.signals[0].vals.length - 1;
    if (st.idx >= maxT) st.idx = 0;
    st.playing = true;
    const ms = Math.max(200, Math.round(1000 / st.speed));
    st.timerId = setInterval(() => {
      if (!document.body.contains(mount) || document.visibilityState === 'hidden') {
        stop();
        return;
      }
      if (st.idx < maxT) {
        st.idx += 1;
        if (st.idx >= maxT) stop();
        render(mount);
      } else {
        stop();
        render(mount);
      }
    }, ms);
    render(mount);
  }

  function render(mount) {
    if (!mount) return;
    const sc = getScenario();
    const vdata = getVariantData(sc);
    const maxT = vdata.signals[0].vals.length - 1;
    if (st.idx > maxT) st.idx = maxT;
    if (st.idx < 0) st.idx = 0;
    if (!vdata.signals.some((s) => s.name === st.selectedSig)) {
      st.selectedSig = vdata.signals[0].name;
    }
    const selSig = vdata.signals.find((s) => s.name === st.selectedSig) || vdata.signals[0];
    const hsList = detectHandshakes(sc, vdata);
    const curHs = hsList.includes(st.idx);
    const hsBadge = sc.hsLabel === 'SIM R+W' ? 'SIM R+W' : 'HANDSHAKE ✓';

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Waveform Animation Engine</span>
              <span class="badge badge-neutral">${S.esc(sc.protocol)}</span>
              <span class="badge badge-amber">Behavioral JS Demo</span>
              ${curHs ? `<span class="badge badge-emerald">${S.esc(hsBadge)}</span>` : ''}
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">${S.esc(sc.title)}</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">${S.esc(sc.desc)}</p>
          </div>
          <select class="select" data-we-sc aria-label="Select waveform scenario" style="width:auto;min-width:220px">
            ${SCENARIOS.map((x) => `<option value="${S.esc(x.id)}" ${x.id === sc.id ? 'selected' : ''}>${S.esc(x.title)}</option>`).join('')}
          </select>
        </div>

        <div class="wavesim-controls">
          <div class="cdclab-toggle-group">
            <button type="button" class="cdclab-mode-btn fixed ${st.variant === 'correct' ? 'active' : ''}" data-we-var="correct">${S.esc(sc.correct.label)}</button>
            <button type="button" class="cdclab-mode-btn buggy ${st.variant === 'incorrect' ? 'active' : ''}" data-we-var="incorrect">${S.esc(sc.incorrect.label)}</button>
          </div>
          <button type="button" class="btn btn-sm ${st.playing ? 'btn-danger' : 'btn-emerald'}" data-we-play>${st.playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button type="button" class="btn btn-sm" data-we-prev ${st.idx === 0 ? 'disabled' : ''}>◀ Prev Cycle</button>
          <button type="button" class="btn btn-sm" data-we-next ${st.idx >= maxT ? 'disabled' : ''}>Next Cycle ▶</button>
          <button type="button" class="btn btn-sm" data-we-reset>↺ Reset</button>
          <select class="select" data-we-speed style="width:auto;padding:5px 8px;font-size:0.78rem" aria-label="Playback speed">
            ${SPEEDS.map((sp) => `<option value="${sp}" ${st.speed === sp ? 'selected' : ''}>${sp}x speed</option>`).join('')}
          </select>
          <select class="select" data-we-zoom style="width:auto;padding:5px 8px;font-size:0.78rem" aria-label="Zoom level">
            ${ZOOMS.map((zm) => `<option value="${zm}" ${st.zoom === zm ? 'selected' : ''}>Zoom ${zm}x</option>`).join('')}
          </select>
          <span class="mono" style="font-size:0.78rem;color:var(--primary)">T${st.idx}/${maxT} (${st.idx * sc.periodNs} ns)</span>
        </div>

        <div class="cdclab-tabs" role="tablist" aria-label="Inspect signal">
          ${vdata.signals.map((sig) => `<button type="button" class="cdclab-tab ${sig.name === st.selectedSig ? 'active' : ''}" data-we-sig="${S.esc(sig.name)}">${S.esc(sig.name)}</button>`).join('')}
        </div>

        <div class="wavesim-svg-wrap" id="weSvgWrap">${buildSvg(sc, vdata, hsList)}</div>

        <div class="wavesim-strip">
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Selected Signal</div><div class="wavesim-stat-val" style="color:var(--primary)">${S.esc(selSig.name)}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Value @ T${st.idx}</div><div class="wavesim-stat-val">${S.esc(selSig.vals[st.idx])}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Transition</div><div class="wavesim-stat-val" style="font-size:0.76rem">${S.esc(transitionText(selSig, st.idx))}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Signal Role</div><div class="wavesim-stat-val" style="font-size:0.74rem">${S.esc(selSig.role)}</div></div>
        </div>

        <div class="cdclab-tip" style="border-left-color:${st.variant === 'incorrect' ? 'var(--rose)' : curHs ? 'var(--emerald)' : 'var(--primary)'}">
          <strong>Cycle T${st.idx} (${st.idx * sc.periodNs} ns):</strong> ${S.esc(vdata.notes[st.idx] || '')}
        </div>

        <div>
          <div class="iv-filter-group-lbl" style="margin-bottom:6px">Synchronized Cycle Truth Table (click a row to jump)</div>
          ${renderTruthTableHtml(sc, vdata, st.idx, { clickable: true })}
        </div>
      </div>
    `;

    // Auto-scroll active cycle into view on narrow mobile screens
    const wrap = mount.querySelector('#weSvgWrap');
    if (wrap) {
      const cw = Math.round(74 * st.zoom);
      const colX = 104 + st.idx * cw;
      if (colX < wrap.scrollLeft + 90) wrap.scrollLeft = Math.max(0, colX - 110);
      else if (colX + cw > wrap.scrollLeft + wrap.clientWidth - 20) wrap.scrollLeft = colX + cw - wrap.clientWidth + 30;
    }

    mount.querySelector('[data-we-sc]').addEventListener('change', (e) => { stop(); st.scId = e.target.value; st.idx = 0; render(mount); });
    mount.querySelectorAll('[data-we-var]').forEach((b) => {
      b.addEventListener('click', () => { stop(); st.variant = b.dataset.weVar; st.idx = 0; render(mount); });
    });
    mount.querySelector('[data-we-play]').addEventListener('click', () => {
      if (st.playing) { stop(); render(mount); } else startPlayback(mount);
    });
    mount.querySelector('[data-we-prev]').addEventListener('click', () => { stop(); st.idx = Math.max(0, st.idx - 1); render(mount); });
    mount.querySelector('[data-we-next]').addEventListener('click', () => { stop(); st.idx = Math.min(maxT, st.idx + 1); render(mount); });
    mount.querySelector('[data-we-reset]').addEventListener('click', () => { stop(); st.idx = 0; render(mount); });
    mount.querySelector('[data-we-speed]').addEventListener('change', (e) => {
      st.speed = SPEEDS.includes(Number(e.target.value)) ? Number(e.target.value) : 1;
      if (st.playing) startPlayback(mount);
    });
    mount.querySelector('[data-we-zoom]').addEventListener('change', (e) => {
      st.zoom = ZOOMS.includes(Number(e.target.value)) ? Number(e.target.value) : 1;
      render(mount);
    });
    mount.querySelectorAll('[data-we-sig]').forEach((b) => {
      b.addEventListener('click', () => { st.selectedSig = b.dataset.weSig; render(mount); });
    });
    mount.querySelectorAll('[data-wt-t]').forEach((tr) => {
      tr.addEventListener('click', () => { stop(); st.idx = Number(tr.dataset.wtT) || 0; render(mount); });
    });
  }

  /**
   * Reusable, instance-scoped waveform mini-player for embedding inside
   * Engineering Labs, Bug Hunter, and Lint Academy without state collisions.
   */
  function mountMiniPlayer(mountEl, scOrId, opts) {
    const noop = { stop() {} };
    if (!mountEl) return noop;
    const sc = typeof scOrId === 'string'
      ? (SCENARIOS.find((x) => x.id === scOrId) || SCENARIOS[0])
      : scOrId;
    if (!sc || !sc.correct || !Array.isArray(sc.correct.signals) || !sc.correct.signals.length) return noop;

    const showToggle = Boolean(sc.incorrect && Array.isArray(sc.incorrect.signals) && sc.incorrect.signals.length);
    const local = {
      variant: (opts && opts.initialVariant === 'incorrect' && showToggle) ? 'incorrect' : 'correct',
      idx: 0,
      playing: false,
      speed: 1,
      zoom: (opts && opts.zoom) || 0.9,
      selectedSig: sc.correct.signals[0].name,
      timerId: null
    };

    function stopLocal() {
      if (local.timerId) {
        clearInterval(local.timerId);
        local.timerId = null;
      }
      local.playing = false;
    }

    function draw() {
      const vdata = (local.variant === 'incorrect' && showToggle) ? sc.incorrect : sc.correct;
      const maxT = vdata.signals[0].vals.length - 1;
      if (local.idx > maxT) local.idx = maxT;
      if (local.idx < 0) local.idx = 0;
      if (!vdata.signals.some((s) => s.name === local.selectedSig)) local.selectedSig = vdata.signals[0].name;
      const selSig = vdata.signals.find((s) => s.name === local.selectedSig) || vdata.signals[0];
      const hsList = detectHandshakes(sc, vdata);
      const curHs = hsList.includes(local.idx);

      mountEl.innerHTML = `
        <div class="eng-mini-wave">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              <strong style="font-size:0.88rem">${S.esc(sc.title)}</strong>
              <span class="badge badge-amber">Behavioral JS Demo</span>
              ${curHs ? `<span class="badge badge-emerald">${S.esc(sc.hsLabel || 'TRANSFER ✓')}</span>` : ''}
            </div>
            <span class="mono" style="font-size:0.75rem;color:var(--primary)">T${local.idx}/${maxT} (${local.idx * (sc.periodNs || 4)} ns)</span>
          </div>
          <div class="wavesim-controls">
            ${showToggle ? `
              <div class="cdclab-toggle-group">
                <button type="button" class="cdclab-mode-btn fixed ${local.variant === 'correct' ? 'active' : ''}" data-mw-var="correct">${S.esc(sc.correct.label || 'Correct ✓')}</button>
                <button type="button" class="cdclab-mode-btn buggy ${local.variant === 'incorrect' ? 'active' : ''}" data-mw-var="incorrect">${S.esc(sc.incorrect.label || 'Incorrect ✗')}</button>
              </div>
            ` : ''}
            <button type="button" class="btn btn-sm ${local.playing ? 'btn-danger' : 'btn-emerald'}" data-mw-play>${local.playing ? '❚❚ Pause' : '▶ Play'}</button>
            <button type="button" class="btn btn-sm" data-mw-prev ${local.idx === 0 ? 'disabled' : ''}>◀ Prev</button>
            <button type="button" class="btn btn-sm" data-mw-next ${local.idx >= maxT ? 'disabled' : ''}>Next ▶</button>
            <button type="button" class="btn btn-sm" data-mw-reset>↺ Reset</button>
            <select class="select" data-mw-speed style="width:auto;padding:4px 8px;font-size:0.74rem" aria-label="Speed">
              ${SPEEDS.map((sp) => `<option value="${sp}" ${local.speed === sp ? 'selected' : ''}>${sp}x</option>`).join('')}
            </select>
          </div>
          <div class="cdclab-tabs">
            ${vdata.signals.map((sig) => `<button type="button" class="cdclab-tab ${sig.name === local.selectedSig ? 'active' : ''}" data-mw-sig="${S.esc(sig.name)}" style="padding:4px 8px;font-size:0.72rem">${S.esc(sig.name)}</button>`).join('')}
          </div>
          <div class="wavesim-svg-wrap" data-mw-wrap>${buildSvgFor(sc, vdata, hsList, local)}</div>
          <div class="cdclab-tip" style="border-left-color:${local.variant === 'incorrect' ? 'var(--rose)' : curHs ? 'var(--emerald)' : 'var(--primary)'};margin:0">
            <strong>T${local.idx} · ${S.esc(selSig.name)}=${S.esc(selSig.vals[local.idx])}</strong> (${S.esc(transitionText(selSig, local.idx))}) — ${S.esc((vdata.notes && vdata.notes[local.idx]) || '')}
          </div>
          ${renderTruthTableHtml(sc, vdata, local.idx, { clickable: true })}
        </div>
      `;

      const w = mountEl.querySelector('[data-mw-wrap]');
      if (w) {
        const cw = Math.round(74 * local.zoom);
        const colX = 104 + local.idx * cw;
        if (colX < w.scrollLeft + 90) w.scrollLeft = Math.max(0, colX - 110);
        else if (colX + cw > w.scrollLeft + w.clientWidth - 20) w.scrollLeft = colX + cw - w.clientWidth + 30;
      }

      mountEl.querySelectorAll('[data-mw-var]').forEach((b) => {
        b.addEventListener('click', () => { stopLocal(); local.variant = b.dataset.mwVar; local.idx = 0; draw(); });
      });
      mountEl.querySelector('[data-mw-play]').addEventListener('click', () => {
        if (local.playing) { stopLocal(); draw(); return; }
        stopLocal();
        if (local.idx >= maxT) local.idx = 0;
        local.playing = true;
        const ms = Math.max(200, Math.round(1000 / local.speed));
        local.timerId = setInterval(() => {
          if (!document.body.contains(mountEl) || document.visibilityState === 'hidden') { stopLocal(); return; }
          if (local.idx < maxT) {
            local.idx += 1;
            if (local.idx >= maxT) stopLocal();
            draw();
          } else { stopLocal(); draw(); }
        }, ms);
        draw();
      });
      mountEl.querySelector('[data-mw-prev]').addEventListener('click', () => { stopLocal(); local.idx = Math.max(0, local.idx - 1); draw(); });
      mountEl.querySelector('[data-mw-next]').addEventListener('click', () => { stopLocal(); local.idx = Math.min(maxT, local.idx + 1); draw(); });
      mountEl.querySelector('[data-mw-reset]').addEventListener('click', () => { stopLocal(); local.idx = 0; draw(); });
      mountEl.querySelector('[data-mw-speed]').addEventListener('change', (e) => {
        local.speed = SPEEDS.includes(Number(e.target.value)) ? Number(e.target.value) : 1;
      });
      mountEl.querySelectorAll('[data-mw-sig]').forEach((b) => {
        b.addEventListener('click', () => { local.selectedSig = b.dataset.mwSig; draw(); });
      });
      mountEl.querySelectorAll('[data-wt-t]').forEach((tr) => {
        tr.addEventListener('click', () => { stopLocal(); local.idx = Number(tr.dataset.wtT) || 0; draw(); });
      });
    }

    draw();
    return { stop: stopLocal };
  }

  return {
    SCENARIOS,
    detectHandshakes,
    transitionText,
    buildTruthRows,
    renderTruthTableHtml,
    buildSvgFor,
    mountMiniPlayer,
    stop,
    render
  };
})();
