'use strict';
/**
 * PM.EngLabs — Interactive Semiconductor Engineering Labs Suite (Module 1)
 *
 * 7 hands-on labs with uniform 10-part engineering structure:
 *   1) Combinational Logic Lab   (Mux, Decoder/Encoder, Priority Enc, Adder/Sub, Comparator, Barrel Shifter)
 *   2) Sequential Logic Lab      (D-FF, Register, Shift Reg, Counter, Sync vs Async Reset, FSM pointer)
 *   3) FIFO Design Lab           (Sync/Async pointers, Gray code, Sim R/W, Overflow/Underflow fault toggle)
 *   4) RAM Architecture Lab      (1P/SDP/TDP, Read/Write Latency 0/1/2 cycles, Byte Enables, RDW)
 *   5) AMBA AXI4 Lab             (All 5 channels, handshake, bursts, backpressure, outstanding tx, RESP)
 *   6) APB4 Protocol Lab         (IDLE -> SETUP -> ACCESS, PREADY wait states, PSLVERR, Back-to-Back)
 *   7) CDC Verification Lab      (Pulse sync, Multi-bit DMUX/MCP, Handshake req/ack, Async FIFO, RDC)
 *
 * Every lab separates Synthesizable RTL, Testbench, Expected Output, and Conceptual Pseudocode.
 * All interactive evaluators are deterministic JS behavioral demos (NOT RTL compilation or simulation).
 * Tool-neutral rule IDs only — no invented proprietary SpyGlass/STARC IDs.
 */
window.PM = window.PM || {};

PM.EngLabs = (function () {
  const S = PM.Sec;
  let activeLabId = 'comb';
  let activeSec = 'interactive'; // interactive | concept | code | wave | debug | quiz | interview
  let activeCodeTab = 'rtl'; // rtl | tb | expected | pseudo
  let debugMode = 'buggy'; // buggy | fixed
  let miniPlayer = null;
  let mcqPicks = {}; // { 'lab:qi': idx }

  function stop() {
    if (miniPlayer && typeof miniPlayer.stop === 'function') {
      miniPlayer.stop();
      miniPlayer = null;
    }
  }

  // ------------------------------------------------------------------
  // Pure Deterministic Calculators (also directly unit-tested in Node)
  // ------------------------------------------------------------------
  function bin2gray(n, width) {
    const mask = (1 << (width || 4)) - 1;
    const v = n & mask;
    return (v ^ (v >>> 1)) & mask;
  }

  function fmtBin(v, w) {
    return (v >>> 0).toString(2).padStart(w, '0').slice(-w);
  }

  function evalComb(cfg) {
    const mode = cfg.mode || 'mux';
    const a = S.clampInt(cfg.a, 0, 15, 0);
    const b = S.clampInt(cfg.b, 0, 15, 0);
    const sel = S.clampInt(cfg.sel, 0, 3, 0);
    const sub = Boolean(cfg.sub);
    const cin = cfg.cin ? 1 : 0;
    const shiftOp = ['LSL', 'LSR', 'ROL', 'ROR'].includes(cfg.shiftOp) ? cfg.shiftOp : 'LSL';

    if (mode === 'mux') {
      const inputs = [a & 1, (a >> 1) & 1, b & 1, (b >> 1) & 1];
      const y = inputs[sel];
      return {
        label: '4:1 Multiplexer',
        summary: `sel=${sel} (2'b${fmtBin(sel, 2)}) selects in[${sel}]=${y}`,
        outputs: [
          { k: 'in[3:0]', v: `${inputs[3]}${inputs[2]}${inputs[1]}${inputs[0]}` },
          { k: 'sel[1:0]', v: `2'b${fmtBin(sel, 2)}` },
          { k: 'y (out)', v: String(y) }
        ]
      };
    }
    if (mode === 'dec_enc') {
      const dec = 1 << sel;
      // 4:2 binary encoder expects one-hot; show lowest-set/valid warning
      const encMap = [0, 1, 2, 3];
      const oneHot = a === 1 || a === 2 || a === 4 || a === 8;
      const encVal = a === 1 ? 0 : a === 2 ? 1 : a === 4 ? 2 : a === 8 ? 3 : null;
      return {
        label: '2:4 Decoder & 4:2 Encoder',
        summary: `Decoder: sel=${sel} → 4'b${fmtBin(dec, 4)} · Encoder(A=${fmtBin(a, 4)}): ${oneHot ? encVal : 'non-one-hot'}`,
        outputs: [
          { k: 'dec_out[3:0]', v: `4'b${fmtBin(dec, 4)}` },
          { k: 'enc_in[3:0]', v: `4'b${fmtBin(a, 4)}` },
          { k: 'enc_out', v: oneHot ? `2'b${fmtBin(encMap[encVal], 2)}` : 'INVALID (not 1-hot)' }
        ]
      };
    }
    if (mode === 'pri_enc') {
      let valid = 1;
      let code = 0;
      if (a & 8) code = 3;
      else if (a & 4) code = 2;
      else if (a & 2) code = 1;
      else if (a & 1) code = 0;
      else valid = 0;
      return {
        label: '4:2 Priority Encoder (MSB wins)',
        summary: valid ? `Highest set bit is req[${code}] → code=2'b${fmtBin(code, 2)}, valid=1` : 'No requests active → valid=0',
        outputs: [
          { k: 'req[3:0]', v: `4'b${fmtBin(a, 4)}` },
          { k: 'valid', v: String(valid) },
          { k: 'code[1:0]', v: `2'b${fmtBin(code, 2)}` }
        ]
      };
    }
    if (mode === 'addsub') {
      const bEff = sub ? (b ^ 0xF) : b;
      const cEff = sub ? 1 : cin;
      const raw = a + bEff + cEff;
      const sum = raw & 0xF;
      const cout = (raw >> 4) & 1;
      // Signed 4-bit two's-complement overflow check
      const sa = a & 8, sb = bEff & 8, ss = sum & 8;
      const ovf = (sa === sb) && (ss !== sa) ? 1 : 0;
      const signedA = a >= 8 ? a - 16 : a;
      const signedB = b >= 8 ? b - 16 : b;
      const signedS = sum >= 8 ? sum - 16 : sum;
      return {
        label: sub ? '4-bit Subtractor (A - B)' : '4-bit Adder (A + B + Cin)',
        summary: `${a} ${sub ? '-' : '+'} ${b}${sub ? '' : `+${cin}`} = ${sum} (unsigned cout=${cout}, signed=${signedA} ${sub ? '-' : '+'} ${signedB} → ${signedS}, ovf=${ovf})`,
        outputs: [
          { k: 'result[3:0]', v: `4'b${fmtBin(sum, 4)} (${sum})` },
          { k: 'cout', v: String(cout) },
          { k: 'signed_ovf', v: String(ovf) },
          { k: 'signed_val', v: String(signedS) }
        ]
      };
    }
    if (mode === 'comp') {
      return {
        label: '4-bit Unsigned Comparator',
        summary: `A=${a} vs B=${b} → gt=${a > b ? 1 : 0}, eq=${a === b ? 1 : 0}, lt=${a < b ? 1 : 0}`,
        outputs: [
          { k: 'gt (A>B)', v: String(a > b ? 1 : 0) },
          { k: 'eq (A==B)', v: String(a === b ? 1 : 0) },
          { k: 'lt (A<B)', v: String(a < b ? 1 : 0) }
        ]
      };
    }
    // Barrel shifter (4-bit)
    let out = 0;
    if (shiftOp === 'LSL') out = (a << sel) & 0xF;
    else if (shiftOp === 'LSR') out = (a >>> sel) & 0xF;
    else if (shiftOp === 'ROL') out = ((a << sel) | (a >>> (4 - sel))) & 0xF;
    else out = ((a >>> sel) | (a << (4 - sel))) & 0xF;
    return {
      label: `4-bit Barrel Shifter (${shiftOp})`,
      summary: `${shiftOp}(4'b${fmtBin(a, 4)}, shamt=${sel}) → 4'b${fmtBin(out, 4)}`,
      outputs: [
        { k: 'in[3:0]', v: `4'b${fmtBin(a, 4)}` },
        { k: 'shamt', v: String(sel) },
        { k: 'out[3:0]', v: `4'b${fmtBin(out, 4)} (${out})` }
      ]
    };
  }

  function evalSeqStep(seqState, inp) {
    const nxt = {
      cycle: (seqState.cycle || 0) + 1,
      dffQ: seqState.dffQ || 0,
      regQ: seqState.regQ || 0,
      shiftQ: seqState.shiftQ || 0,
      cntQ: seqState.cntQ || 0,
      asyncQ: seqState.asyncQ || 0,
      syncQ: seqState.syncQ || 0
    };
    const rstN = inp.rstN ? 1 : 0;
    const en = inp.en ? 1 : 0;
    const d = inp.d ? 1 : 0;
    const loadVal = S.clampInt(inp.loadVal, 0, 15, 0);
    const up = inp.up !== false;

    if (!rstN) {
      nxt.dffQ = 0;
      nxt.regQ = 0;
      nxt.shiftQ = 0;
      nxt.cntQ = 0;
      nxt.asyncQ = 0;
      nxt.syncQ = inp.clkEdge ? 0 : (seqState.syncQ || 0);
    } else if (inp.clkEdge) {
      nxt.dffQ = d;
      nxt.asyncQ = d;
      nxt.syncQ = d;
      if (en) {
        nxt.regQ = loadVal;
        nxt.shiftQ = ((nxt.shiftQ << 1) | d) & 0xF;
        nxt.cntQ = up ? ((nxt.cntQ + 1) & 0xF) : ((nxt.cntQ - 1) & 0xF);
      }
    }
    return nxt;
  }

  function evalRamLatency(reqQueue, opts) {
    const latency = S.clampInt(opts.latency, 0, 2, 1);
    const mem = Array.isArray(opts.mem) ? opts.mem.slice() : [0x11, 0x22, 0x33, 0x44];
    const addr = S.clampInt(opts.addr, 0, mem.length - 1, 0);
    const we = Boolean(opts.we);
    const wdata = S.clampInt(opts.wdata, 0, 255, 0);
    const rdw = ['OLD_DATA', 'NEW_DATA'].includes(opts.rdw) ? opts.rdw : 'OLD_DATA';
    const oldVal = mem[addr];
    if (we) mem[addr] = wdata;
    const readVal = (we && rdw === 'NEW_DATA') ? wdata : oldVal;
    const q = (reqQueue || []).map((r) => ({ rem: r.rem - 1, val: r.val, addr: r.addr }));
    const ready = q.filter((r) => r.rem <= 0);
    const pending = q.filter((r) => r.rem > 0);
    let immediateOut = null;
    if (latency === 0) immediateOut = readVal;
    else pending.push({ rem: latency, val: readVal, addr });
    return { mem, pending, dout: immediateOut != null ? immediateOut : (ready.length ? ready[ready.length - 1].val : null), readVal };
  }

  function stepApb(apbState, ctrl) {
    const s = {
      cycle: (apbState.cycle || 0) + 1,
      phase: apbState.phase || 'IDLE',
      psel: 0, penable: 0, pready: 0, pslverr: 0,
      waitLeft: apbState.waitLeft || 0,
      addr: apbState.addr || '0x0010',
      wdata: apbState.wdata || '0xA5A5',
      transfers: apbState.transfers || 0,
      log: ''
    };
    const req = Boolean(ctrl.req);
    const b2b = Boolean(ctrl.backToBack);
    const waitCfg = S.clampInt(ctrl.waitStates, 0, 4, 1);
    const errCfg = Boolean(ctrl.injectErr);

    if (s.phase === 'IDLE') {
      if (req) {
        s.phase = 'SETUP';
        s.psel = 1; s.penable = 0; s.pready = 0;
        s.waitLeft = waitCfg;
        s.addr = ctrl.addr || s.addr;
        s.wdata = ctrl.wdata || s.wdata;
        s.log = `T${s.cycle}: SETUP — PSEL=1, PENABLE=0. Driving PADDR=${s.addr}, PWDATA=${s.wdata}.`;
      } else {
        s.log = `T${s.cycle}: IDLE — PSEL=0, PENABLE=0. Bus quiet.`;
      }
    } else if (s.phase === 'SETUP') {
      s.phase = 'ACCESS';
      s.psel = 1; s.penable = 1;
      if (s.waitLeft > 0) {
        s.pready = 0;
        s.waitLeft -= 1;
        s.log = `T${s.cycle}: ACCESS (Wait) — PENABLE=1, PREADY=0. Hold PADDR/PWDATA steady!`;
      } else {
        s.pready = 1;
        s.pslverr = errCfg ? 1 : 0;
        s.transfers += 1;
        s.log = `T${s.cycle}: ACCESS COMPLETE ✓ — PREADY=1${s.pslverr ? ', PSLVERR=1 (Error)' : ', PSLVERR=0 (OKAY)'}.`;
      }
    } else {
      // Currently in ACCESS
      if (apbState.pready) {
        if (b2b && req) {
          s.phase = 'SETUP';
          s.psel = 1; s.penable = 0; s.pready = 0;
          s.waitLeft = waitCfg;
          s.addr = ctrl.addr || s.addr;
          s.wdata = ctrl.wdata || s.wdata;
          s.log = `T${s.cycle}: Back-to-Back SETUP — PSEL stays 1, PENABLE drops to 0 for next transfer.`;
        } else {
          s.phase = 'IDLE';
          s.psel = 0; s.penable = 0; s.pready = 0;
          s.log = `T${s.cycle}: Return to IDLE — PSEL=0, PENABLE=0.`;
        }
      } else {
        s.phase = 'ACCESS';
        s.psel = 1; s.penable = 1;
        if (s.waitLeft > 0) {
          s.pready = 0;
          s.waitLeft -= 1;
          s.log = `T${s.cycle}: ACCESS (Wait) — Still stalled (PREADY=0); signals remain frozen.`;
        } else {
          s.pready = 1;
          s.pslverr = errCfg ? 1 : 0;
          s.transfers += 1;
          s.log = `T${s.cycle}: ACCESS COMPLETE ✓ — PREADY=1${s.pslverr ? ', PSLVERR=1 (Error)' : ', PSLVERR=0 (OKAY)'}.`;
        }
      }
    }
    return s;
  }

  // ------------------------------------------------------------------
  // Interactive Lab Runtime State
  // ------------------------------------------------------------------
  let combCfg = { mode: 'mux', a: 5, b: 10, sel: 2, sub: false, cin: 0, shiftOp: 'LSL' };
  let seqSt = { cycle: 0, dffQ: 0, regQ: 0, shiftQ: 0, cntQ: 0, asyncQ: 0, syncQ: 0 };
  let seqInp = { rstN: 1, en: 1, d: 1, loadVal: 9, up: true };
  let fifoCfg = { guarded: true, mem: Array(4).fill(null), wrPtr: 0, rdPtr: 0, seq: 1, ovf: false, unf: false, msg: 'Depth=4 Sync FIFO ready. Toggle Guarded mode to inject real overflow/underflow bugs!' };
  let ramCfg = { latency: 1, addr: 0, we: false, wdata: 0xAB, rdw: 'OLD_DATA', mem: [0x11, 0x22, 0x33, 0x44], pending: [], dout: null, msg: 'Step Clock to observe 0 / 1 / 2-cycle read latency.' };
  let axiCfg = { outstanding: [], maxOut: 4, nextId: 1, resp: 'OKAY', stallW: false, stallR: false, msg: 'Issue AW/AR transactions to track in-flight outstanding IDs across all 5 channels.' };
  let apbSt = { cycle: 0, phase: 'IDLE', psel: 0, penable: 0, pready: 0, pslverr: 0, waitLeft: 0, addr: '0x0010', wdata: '0xA5A5', transfers: 0, log: 'Click Step Clock to walk IDLE → SETUP → ACCESS.' };
  let apbCtrl = { req: true, backToBack: true, waitStates: 1, injectErr: false, addr: '0x0010', wdata: '0xA5A5' };
  let cdcSel = 'pulse';

  // ------------------------------------------------------------------
  // Inline SVG Architecture Diagrams (Tool-neutral, XML-escaped)
  // ------------------------------------------------------------------
  function svgBlock(title, blocks, arrows) {
    const W = 700, H = 160;
    let body = `<defs><marker id="engArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker></defs>`;
    body += `<text x="14" y="20" fill="#94a3b8" font-size="10" font-family="monospace" font-weight="700">${S.escXml(title)}</text>`;
    (arrows || []).forEach((ar) => {
      body += `<line x1="${ar.x1}" y1="${ar.y1}" x2="${ar.x2}" y2="${ar.y2}" stroke="${S.escXml(ar.c || '#38bdf8')}" stroke-width="2" marker-end="url(#engArr)"/>`;
      if (ar.lbl) body += `<text x="${(ar.x1 + ar.x2) / 2}" y="${ar.y1 - 6}" fill="${S.escXml(ar.c || '#94a3b8')}" font-size="9" font-family="monospace" text-anchor="middle">${S.escXml(ar.lbl)}</text>`;
    });
    (blocks || []).forEach((b) => {
      const col = b.c || '#38bdf8';
      body += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="8" fill="${S.escXml(b.fill || 'rgba(56,189,248,0.12)')}" stroke="${S.escXml(col)}" stroke-width="1.8"/>`;
      body += `<text x="${b.x + b.w / 2}" y="${b.y + b.h / 2 - (b.sub ? 4 : -4)}" fill="currentColor" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">${S.escXml(b.t)}</text>`;
      if (b.sub) body += `<text x="${b.x + b.w / 2}" y="${b.y + b.h / 2 + 12}" fill="#94a3b8" font-size="8.5" font-family="monospace" text-anchor="middle">${S.escXml(b.sub)}</text>`;
    });
    return `<div class="eng-svg-box"><svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${S.escXml(title)}">${body}</svg></div>`;
  }

  // ------------------------------------------------------------------
  // 7 Lab Specifications (10-part structure per lab)
  // ------------------------------------------------------------------
  const LABS = [
    {
      id: 'comb',
      pill: '1. Combinational',
      title: 'Combinational Logic Lab',
      badge: 'Core RTL',
      jumpTab: null,
      concept: 'Combinational circuits produce outputs purely from present inputs with zero memory (no flip-flops, no latches). Cover multiplexers, decoders/encoders, priority encoders, adder/subtractors, comparators, and barrel shifters. Always assign a default value in always_comb so synthesis never infers an unintended latch.',
      archSvg: () => svgBlock('COMBINATIONAL DATAPATH (ZERO CLOCK / ZERO STORAGE)', [
        { x: 24, y: 44, w: 120, h: 72, t: 'INPUTS', sub: 'A, B, sel, op', c: '#38bdf8' },
        { x: 220, y: 36, w: 220, h: 88, t: 'COMBINATIONAL', sub: 'Mux / PriEnc / ALU / Shifter', c: '#a78bfa', fill: 'rgba(167,139,250,0.14)' },
        { x: 520, y: 44, w: 148, h: 72, t: 'OUTPUTS', sub: 'y, flags, ovf, valid', c: '#34d399', fill: 'rgba(52,211,153,0.12)' }
      ], [
        { x1: 144, y1: 80, x2: 220, y2: 80, lbl: 'logic' },
        { x1: 440, y1: 80, x2: 520, y2: 80, lbl: '0-cycle', c: '#34d399' }
      ]),
      code: {
        rtl: `// Synthesizable SystemVerilog — Priority Encoder & Adder/Subtractor
module pri_enc4 (
  input  logic [3:0] req,
  output logic [1:0] code,
  output logic       valid
);
  always_comb begin
    code  = 2'b00; // Default prevents inferred latch
    valid = 1'b1;
    if      (req[3]) code = 2'd3;
    else if (req[2]) code = 2'd2;
    else if (req[1]) code = 2'd1;
    else if (req[0]) code = 2'd0;
    else             valid = 1'b0;
  end
endmodule`,
        tb: `// Testbench snippet (SystemVerilog)
initial begin
  req = 4'b0000; #1; assert(!valid);
  req = 4'b0110; #1; assert(valid && code == 2'd2); // MSB req[2] wins
  req = 4'b1001; #1; assert(valid && code == 2'd3); // MSB req[3] wins
end`,
        expected: `req=0000 -> valid=0, code=00\nreq=0110 -> valid=1, code=10 (2)\nreq=1001 -> valid=1, code=11 (3)`,
        pseudo: `function pri_enc(req[3:0]):\n  for i from 3 downto 0:\n    if req[i] == 1: return (valid=1, code=i)\n  return (valid=0, code=0)`
      },
      waveScenario: {
        id: 'eng_comb_mux',
        title: 'Combinational Mux Propagation (Zero Clock Latency)',
        protocol: 'Comb Logic',
        periodNs: 2,
        validSig: '',
        readySig: '',
        correct: {
          label: 'Clean Default ✓',
          notes: [
            'T0 (0 ns): sel=00 selects in[0]=0 immediately with no clock edge.',
            'T1 (2 ns): sel=01 switches output to in[1]=1.',
            'T2 (4 ns): sel=10 switches output to in[2]=0.',
            'T3 (6 ns): sel=11 cleanly outputs default in[3]=1 (no latch).'
          ],
          signals: [
            { name: 'sel',     kind: 'bus', role: 'Mux select', color: '#a78bfa', vals: ['00','01','10','11'] },
            { name: 'y_out',   kind: 'bit', role: 'Comb output', color: '#34d399', vals: [0,1,0,1] }
          ]
        },
        incorrect: {
          label: 'Missing Branch ✗',
          notes: [
            'T0 (0 ns): sel=00 outputs 0.',
            'T1 (2 ns): sel=01 outputs 1.',
            'T2 (4 ns): sel=10 outputs 0.',
            'T3 (6 ns): sel=11 omitted — synthesis infers a LATCH holding old value 0!'
          ],
          signals: [
            { name: 'sel',     kind: 'bus', role: 'Mux select', color: '#a78bfa', vals: ['00','01','10','11'] },
            { name: 'y_out',   kind: 'bit', role: 'LATCHED output!', color: '#fb7185', vals: [0,1,0,0], badIdx: [3] }
          ]
        }
      },
      exercise: 'Switch to Adder/Subtractor, set A=7 (0111), B=1 (0001), Sub=OFF and verify signed overflow=1 (0111 + 0001 = 1000 = -8 in 4-bit two’s complement). Then switch to Barrel Shifter ROL with A=9 (1001), sel=1 and confirm result=3 (0011).',
      debug: {
        buggy: `always_comb begin\n  if (sel == 2'b00) y = a;\n  else if (sel == 2'b01) y = b;\n  // Missing sel == 2'b10, 2'b11 -> latch!\nend`,
        fixed: `always_comb begin\n  y = '0; // Complete default assignment\n  case (sel)\n    2'b00: y = a;\n    2'b01: y = b;\n    2'b10: y = c;\n    default: y = d;\n  endcase\nend`,
        why: 'Every path through always_comb must assign y; adding a top-level default eliminates unintended level-sensitive latches.'
      },
      mcqs: [
        { q: 'For 4-bit signed two’s-complement addition, when does overflow (ovf) occur?', opts: ['Whenever cout=1', 'When operands have the same sign bit but sum flips sign', 'When A is odd and B is even', 'Only during subtraction'], ans: 1, exp: 'Signed overflow happens when (+) + (+) yields (−) or (−) + (−) yields (+). Carry-out only flags unsigned overflow.' },
        { q: 'Why does synthesis infer a priority chain from nested if/else-if?', opts: ['Earlier branches take precedence over later branches', 'It always uses flip-flops', 'Verilog forbids parallel muxes', 'Because always_comb ignores sensitivity'], ans: 0, exp: 'Mutually exclusive priority order forces each condition to gate lower branches unless written as a parallel case statement.' }
      ],
      interviews: [
        { q: 'What is the difference between a binary encoder and a priority encoder?', a: 'A plain binary encoder assumes at most one input bit is HIGH (one-hot) and produces garbage for multi-hot inputs. A priority encoder deterministically picks the highest-priority (typically MSB) active bit and outputs a valid flag.' },
        { q: 'Why is a barrel shifter faster than a sequential shift register?', a: 'A barrel shifter shifts or rotates by any amount k in a single combinational cycle using log2(N) mux stages, whereas a shift register takes k clock cycles.' }
      ]
    },
    {
      id: 'seq',
      pill: '2. Sequential',
      title: 'Sequential Logic Lab',
      badge: 'Clocked RTL',
      jumpTab: 'fsm',
      jumpLabel: 'Open FSM Designer →',
      concept: 'Sequential elements capture state on active clock edges (flip-flops). Use non-blocking assignments (<=) strictly inside always_ff so every flip-flop samples pre-edge values cleanly. Understand the tradeoff between synchronous resets (glitch-immune, need clock) and asynchronous resets (work with stopped clock, require sync-deassert reset bridge).',
      archSvg: () => svgBlock('SEQUENTIAL REGISTER & RESET COMPARISON', [
        { x: 24, y: 40, w: 128, h: 76, t: 'D / EN / RST', sub: 'Stimulus Inputs', c: '#38bdf8' },
        { x: 230, y: 34, w: 190, h: 88, t: 'FLIP-FLOP (<=)', sub: 'posedge clk / negedge rst_n', c: '#34d399', fill: 'rgba(52,211,153,0.12)' },
        { x: 500, y: 40, w: 168, h: 76, t: 'REGISTERED Q', sub: 'DFF / Shift / Counter', c: '#fbbf24', fill: 'rgba(251,191,36,0.12)' }
      ], [
        { x1: 152, y1: 78, x2: 230, y2: 78, lbl: 'D + rst_n' },
        { x1: 420, y1: 78, x2: 500, y2: 78, lbl: 'clk->Q', c: '#34d399' }
      ]),
      code: {
        rtl: `// Synthesizable SystemVerilog — 4-bit Shift Register + Async Reset
module shift4 (
  input  logic       clk, rst_n, en, d_in,
  output logic [3:0] q
);
  always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n)  q <= 4'b0000;          // Async active-low reset
    else if (en) q <= {q[2:0], d_in};   // Non-blocking shift
  end
endmodule`,
        tb: `// Testbench snippet
rst_n = 0; #5; assert(q == 4'b0000);    // Clears without waiting for clk
rst_n = 1; en = 1; d_in = 1;
@(posedge clk); #1; assert(q == 4'b0001);`,
        expected: `rst_n=0 (mid-cycle) -> asyncQ=0 immediately, syncQ holds until posedge clk\nen=1, d=1 -> shiftQ shifts left inserting 1 at LSB`,
        pseudo: `on negedge rst_n:\n  async_regs = 0\non posedge clk:\n  if !rst_n: all_regs = 0\n  else if en: shiftQ = (shiftQ << 1) | d`
      },
      waveScenarioId: 'reset_bridge',
      exercise: 'Assert rst_n=0, click "Sample Mid-Cycle (No Clock)" and verify asyncQ clears to 0 immediately while syncQ still holds its old value. Then click "Clock Edge ↑" to see syncQ clear synchronously.',
      debug: {
        buggy: `always_ff @(posedge clk) begin\n  q1 = d;   // Blocking in seq!\n  q2 = q1;  // Collapses 2 FFs into 1!\nend`,
        fixed: `always_ff @(posedge clk) begin\n  q1 <= d;\n  q2 <= q1; // Reads old q1 -> true 2-stage pipeline\nend`,
        why: 'Non-blocking (<=) schedules updates into the NBA region, preserving exact hardware flip-flop semantics in both simulation and synthesis.'
      },
      mcqs: [
        { q: 'When does a synchronous reset fail to initialize a flip-flop?', opts: ['When clock is running', 'When clock is stopped/gated during reset assertion', 'When rst_n is active-low', 'In FPGA BRAM'], ans: 1, exp: 'Synchronous resets are only sampled at the active clock edge, so reset must remain asserted for at least one running clock edge.' },
        { q: 'Why pair an async-assert reset with a synchronous-deassert reset bridge?', opts: ['To shrink flop area', 'To avoid recovery/removal timing violations on release', 'To skip reset in simulation', 'To eliminate clocks'], ans: 1, exp: 'Async release near a clock edge can cause some FFs to exit reset a cycle before others, corrupting FSM state.' }
      ],
      interviews: [
        { q: 'Compare synchronous vs asynchronous reset in ASIC design.', a: 'Sync reset avoids recovery/removal on release and rejects narrow glitches between edges, but requires a running clock and adds mux logic on D. Async reset works with stopped clocks and uses dedicated FF clear pins, but requires a reset synchronizer bridge for clean deassertion.' }
      ]
    },
    {
      id: 'fifo',
      pill: '3. FIFO Design',
      title: 'FIFO Design Lab',
      badge: 'Pointers & Gray',
      jumpTab: 'mem',
      jumpLabel: 'Open Full FIFO/RAM Visualizer →',
      concept: 'FIFOs decouple bursty producers and consumers. Use an extra MSB on wr_ptr/rd_ptr to disambiguate FULL (MSB differs, lower bits match) from EMPTY (all bits match). For asynchronous clock domains, convert pointers to Gray code so only 1 bit toggles per increment before crossing a 2-FF synchronizer.',
      archSvg: () => svgBlock('SYNC & ASYNC FIFO POINTER ARCHITECTURE', [
        { x: 24, y: 40, w: 136, h: 76, t: 'wr_ptr / Gray', sub: 'wr_clk domain', c: '#38bdf8' },
        { x: 230, y: 34, w: 190, h: 88, t: 'MEMORY ARRAY', sub: '2^N words (SDP RAM)', c: '#fbbf24', fill: 'rgba(251,191,36,0.12)' },
        { x: 492, y: 40, w: 176, h: 76, t: 'rd_ptr / 2-FF Sync', sub: 'full / empty flags', c: '#34d399', fill: 'rgba(52,211,153,0.12)' }
      ], [
        { x1: 160, y1: 78, x2: 230, y2: 78, lbl: 'wr_en && !full' },
        { x1: 420, y1: 78, x2: 492, y2: 78, lbl: 'rd_en && !empty', c: '#34d399' }
      ]),
      code: {
        rtl: `// Synthesizable Sync FIFO Full/Empty (extra MSB pointer)
localparam AW = 2; // Depth = 4
logic [AW:0] wr_ptr, rd_ptr;
assign empty = (wr_ptr == rd_ptr);
assign full  = (wr_ptr[AW] != rd_ptr[AW]) &&
               (wr_ptr[AW-1:0] == rd_ptr[AW-1:0]);
// Binary to Gray for Async FIFO CDC
assign wr_gray_next = (wr_bin_next >> 1) ^ wr_bin_next;`,
        tb: `// Testbench overflow guard check
repeat (4) push(next_data());
assert(full);
push(8'hFF); // Must NOT increment wr_ptr when full!
assert(wr_ptr == 3'd4);`,
        expected: `After 4 pushes (depth=4): wr_ptr=100, rd_ptr=000 -> full=1\nGuarded 5th push: ignored (ovf=0). Unguarded: OVERFLOW corrupts slot [0]!`,
        pseudo: `push(x): if guarded and full: ignore else mem[wr&3]=x; wr++\npop():   if guarded and empty: ignore else out=mem[rd&3]; rd++`
      },
      waveScenarioId: 'fifo_ovf_unf',
      exercise: 'Push 4 items until FULL=1. Switch Guarded mode OFF and press Push again to witness real sticky Overflow corruption! Reset, then press Pop on an empty FIFO with Guarded OFF to see Underflow.',
      debug: {
        buggy: `// Buggy else-if drops simultaneous R+W!\nif (wr_en && !full)      cnt <= cnt + 1;\nelse if (rd_en && !empty) cnt <= cnt - 1;`,
        fixed: `case ({wr_en && !full, rd_en && !empty})\n  2'b10:   cnt <= cnt + 1;\n  2'b01:   cnt <= cnt - 1;\n  default: cnt <= cnt; // 00 or 11 holds count!\nendcase`,
        why: 'An else-if prioritizes wr_en over rd_en during simultaneous push+pop, making occupancy drift upward by +1 every simultaneous cycle.'
      },
      mcqs: [
        { q: 'Why must Gray-code async FIFO depth be a power of 2?', opts: ['So RAM saves power', 'So wrapping from max back to 0 changes only 1 Gray bit', 'To enable byte enables', 'To avoid write clocks'], ans: 1, exp: 'Only power-of-2 wrap keeps adjacent binary values (e.g., 1111→0000) Hamming-distance 1 in Gray code.' },
        { q: 'In an async FIFO, why can FULL stay asserted briefly after a read?', opts: ['Write clock is broken', 'Read pointer must pass through a 2-FF synchronizer into wr_clk (conservative)', 'Because SRAM clears slowly', 'Due to byte enable mismatch'], ans: 1, exp: 'Sync latency conservatively delays deassertion of FULL/EMPTY — never causing false deassertion (overflow/underflow).' }
      ],
      interviews: [
        { q: 'How do you size an async FIFO between a fast writer and slower reader?', a: 'Depth >= ceil(Burst - (Burst / f_wr) * f_rd_eff), plus small margin (2–4 words) for Gray pointer 2-FF sync delay and idle bubbles.' },
        { q: 'Why register the Gray pointer BEFORE sending it across clock domains?', a: 'Combinational XOR gates (bin ^ (bin >> 1)) can glitch between bits. Registering guarantees glitch-free single-bit edges into sync FF1.' }
      ]
    },
    {
      id: 'ram',
      pill: '4. RAM Arch',
      title: 'RAM Architecture Lab',
      badge: '1P / SDP / TDP',
      jumpTab: 'mem',
      jumpLabel: 'Open 1P/SDP/TDP RAM Grid →',
      concept: 'Memory macros trade port count, latency, and byte-level control against area and timing. Single-Port (1P) shares one address bus; Simple Dual-Port (SDP) has 1 write + 1 read port (ideal for FIFOs); True Dual-Port (TDP) offers 2 independent R/W ports. Always model explicit read latency (0=LUTRAM comb, 1=sync BRAM, 2=output-reg pipeline) and Read-During-Write (RDW) rules.',
      archSvg: () => svgBlock('RAM READ LATENCY PIPELINE & RDW MUX', [
        { x: 24, y: 40, w: 130, h: 76, t: 'ADDR / WE / BE', sub: 'Port A / Port B', c: '#38bdf8' },
        { x: 220, y: 34, w: 168, h: 88, t: 'SRAM ARRAY', sub: 'OLD_DATA / NEW_DATA', c: '#a78bfa', fill: 'rgba(167,139,250,0.14)' },
        { x: 460, y: 40, w: 204, h: 76, t: 'LATENCY PIPE', sub: '0=comb · 1=reg · 2=out-reg', c: '#34d399', fill: 'rgba(52,211,153,0.12)' }
      ], [
        { x1: 154, y1: 78, x2: 220, y2: 78, lbl: 'write mask' },
        { x1: 388, y1: 78, x2: 460, y2: 78, lbl: 'dout[N]', c: '#34d399' }
      ]),
      code: {
        rtl: `// Synthesizable Simple Dual-Port RAM w/ Byte Enables & 1-Cycle Read
always_ff @(posedge clk) begin
  if (we) begin
    for (int i = 0; i < 4; i++)
      if (be[i]) mem[waddr][i*8 +: 8] <= wdata[i*8 +: 8];
  end
  rdata_q <= mem[raddr]; // 1-cycle synchronous read latency (READ_FIRST)
end`,
        tb: `// Testbench 1-cycle read latency check
waddr = 0; we = 1; be = 4'b1111; wdata = 32'hAABBCCDD;
@(posedge clk); we = 0; raddr = 0;
@(posedge clk); #1; assert(rdata_q == 32'hAABBCCDD);`,
        expected: `Latency 0: dout updates same cycle\nLatency 1: dout updates 1 clock after read issued\nLatency 2: dout updates 2 clocks after read (higher Fmax)`,
        pseudo: `on clk:\n  old = mem[addr]\n  if we: mem[addr] = wdata\n  val = (we && rdw==NEW_DATA) ? wdata : old\n  pipe.push(val, delay=latency)`
      },
      waveScenario: {
        id: 'eng_ram_lat',
        title: 'Synchronous RAM Read Latency (1-Cycle vs 2-Cycle Output Reg)',
        protocol: 'RAM Timing',
        periodNs: 4,
        validSig: 'ren',
        readySig: 'dout_vld',
        correct: {
          label: '1-Cycle Sync Read ✓',
          notes: [
            'T0 (0 ns): ren=1 presents addr=0x0; dout not yet valid.',
            'T1 (4 ns): SRAM outputs mem[0]=0x11; dout_vld=1 (1-cycle latency).',
            'T2 (8 ns): Back-to-back read addr=0x1 returns mem[1]=0x22.',
            'T3 (12 ns): ren=0; pipeline drains cleanly.'
          ],
          signals: [
            { name: 'clk',      kind: 'clk', role: 'RAM clock', color: '#e2e8f0', vals: [0,1,0,1] },
            { name: 'ren',      kind: 'bit', role: 'Read enable', color: '#38bdf8', vals: [1,1,0,0] },
            { name: 'dout_vld', kind: 'bit', role: 'Data valid', color: '#34d399', vals: [0,1,1,0] },
            { name: 'raddr',    kind: 'bus', role: 'Read address', color: '#a78bfa', vals: ['0x0','0x1','—','—'] },
            { name: 'dout',     kind: 'bus', role: 'Read data', color: '#fbbf24', vals: ['—','0x11','0x22','—'] }
          ]
        },
        incorrect: {
          label: 'Off-by-1 Assumption ✗',
          notes: [
            'T0 (0 ns): ren=1 presents addr=0x0; logic WRONGly samples dout same cycle!',
            'T1 (4 ns): Samples stale 0x00 instead of 0x11 — off-by-one pipeline bug!',
            'T2 (8 ns): Gets 0x11 when expecting 0x22.',
            'T3 (12 ns): Every read word shifted by 1 cycle.'
          ],
          signals: [
            { name: 'clk',      kind: 'clk', role: 'RAM clock', color: '#e2e8f0', vals: [0,1,0,1] },
            { name: 'ren',      kind: 'bit', role: 'Read enable', color: '#38bdf8', vals: [1,1,0,0] },
            { name: 'dout_vld', kind: 'bit', role: 'Sampled too early!', color: '#fb7185', vals: [1,1,0,0], badIdx: [0] },
            { name: 'raddr',    kind: 'bus', role: 'Read address', color: '#a78bfa', vals: ['0x0','0x1','—','—'] },
            { name: 'dout',     kind: 'bus', role: 'Stale misaligned data', color: '#fb7185', vals: ['OLD!','0x11','0x22','—'], badIdx: [0] }
          ]
        }
      },
      exercise: 'Set Read Latency=2, enable WE=0, click "Step Clock" twice to see dout appear strictly after 2 cycles. Then set WE=1 on addr=0 with new data 0xFE and compare RDW OLD_DATA vs NEW_DATA.',
      debug: {
        buggy: `// Unsynthesizable async read when targeting BRAM macro!\nassign rdata = mem[raddr]; // Prevents BRAM inference`,
        fixed: `always_ff @(posedge clk)\n  rdata_q <= mem[raddr]; // Maps cleanly to synchronous BRAM`,
        why: 'FPGA Block RAMs and ASIC SRAM macros require registered synchronous read outputs (1+ cycle latency).'
      },
      mcqs: [
        { q: 'Which RAM architecture is most natural for a synchronous FIFO?', opts: ['Single-Port (1P)', 'Simple Dual-Port (SDP)', 'ROM only', 'Content-Addressable Memory'], ans: 1, exp: 'SDP provides 1 dedicated write port and 1 dedicated read port, enabling simultaneous push and pop every cycle.' },
        { q: 'What happens if you add an extra output pipeline register (latency 1 → 2)?', opts: ['Zero change to Fmax', 'Improves clock-to-Q timing / Fmax at the cost of +1 cycle read latency', 'Eliminates write enables', 'Halves memory capacity'], ans: 1, exp: 'Registering the SRAM output isolates the slow RAM clk-to-Q path from downstream combinational logic.' }
      ],
      interviews: [
        { q: 'Explain READ_FIRST (OLD_DATA) vs WRITE_FIRST (NEW_DATA) vs NO_CHANGE.', a: 'On simultaneous write and read to the same address: READ_FIRST outputs the previous stored word before updating; WRITE_FIRST bypasses the newly written word straight to dout; NO_CHANGE holds the prior dout register value.' }
      ]
    },
    {
      id: 'axi',
      pill: '5. AMBA AXI4',
      title: 'AMBA AXI4 Protocol Lab',
      badge: '5 Channels',
      jumpTab: 'axi',
      jumpLabel: 'Open AXI4 Burst Builder →',
      concept: 'AXI4 splits traffic into 5 independent VALID/READY channels: AW (write addr), W (write data), B (write resp), AR (read addr), and R (read data + per-beat resp). Transfers happen ONLY on cycles where VALID && READY are both HIGH. Multiple transactions can be outstanding simultaneously using transaction IDs (AWID/BID, ARID/RID).',
      archSvg: () => svgBlock('AMBA AXI4 — 5 INDEPENDENT VALID/READY CHANNELS', [
        { x: 24, y: 30, w: 144, h: 100, t: 'AXI4 MANAGER', sub: 'Initiator / CPU / DMA', c: '#38bdf8' },
        { x: 274, y: 26, w: 152, h: 108, t: 'INTERCONNECT', sub: 'Out-of-order / IDs', c: '#a78bfa', fill: 'rgba(167,139,250,0.12)' },
        { x: 526, y: 30, w: 148, h: 100, t: 'SUBORDINATE', sub: 'DDR / SRAM / Periph', c: '#34d399', fill: 'rgba(52,211,153,0.12)' }
      ], [
        { x1: 168, y1: 52, x2: 274, y2: 52, lbl: 'AW / W / AR' },
        { x1: 274, y1: 106, x2: 168, y2: 106, lbl: 'B / R (RESP)', c: '#fbbf24' },
        { x1: 426, y1: 52, x2: 526, y2: 52, lbl: 'VALID && READY' },
        { x1: 526, y1: 106, x2: 426, y2: 106, lbl: 'BRESP / RRESP', c: '#34d399' }
      ]),
      code: {
        rtl: `// AXI4 Handshake Hold Assertion (SVA-ready rule)
// *VALID must NOT depend on *READY, and payload must stay stable while stalled!
always_ff @(posedge ACLK or negedge ARESETn) begin
  if (!ARESETn)      wvalid_q <= 1'b0;
  else if (wready || !wvalid_q) wvalid_q <= next_valid;
end
// Legal responses: OKAY (2'b00), EXOKAY (2'b01), SLVERR (2'b10), DECERR (2'b11)`,
        tb: `// Burst handshake monitor
always @(posedge ACLK) begin
  if (WVALID && !WREADY) begin
    assert(next_WVALID == 1'b1);
    assert(next_WDATA == WDATA);
  end
end`,
        expected: `Cycle 2: WVALID=1, WREADY=0 -> HOLD (no transfer)\nCycle 3: WVALID=1, WREADY=1 -> Beat transfers!\nB channel returns 1 BRESP per write burst.`,
        pseudo: `on posedge ACLK:\n  if VALID && READY: transfer_beat()\n  else if VALID && !READY: hold(VALID, payload)`
      },
      waveScenarioId: 'axi_write_bp',
      exercise: 'Issue 3 outstanding transactions (mix AW/AR), toggle WREADY Stall ON to see backpressure freeze the head write beat, then switch Response to SLVERR and retire the oldest transaction.',
      debug: {
        buggy: `// Deadlock bug: VALID waits for READY!\nassign wvalid = has_data & wready;`,
        fixed: `assign wvalid = has_data; // Independent of wready!`,
        why: 'If the subordinate waits for wvalid before asserting wready, both sides hang forever in a combinational deadlock.'
      },
      mcqs: [
        { q: 'How many B-channel write responses are returned for a 16-beat AXI4 write burst?', opts: ['16', '4', '1', '0'], ans: 2, exp: 'AXI4 returns exactly ONE write response (BRESP) per write transaction, whereas read bursts carry RRESP on every beat.' },
        { q: 'What is the meaning of DECERR (2’b11) vs SLVERR (2’b10)?', opts: ['Both mean cache miss', 'DECERR: no subordinate at address (interconnect); SLVERR: subordinate rejected transfer', 'SLVERR is read-only', 'DECERR is atomic OK'], ans: 1, exp: 'Interconnects assert DECERR for unmapped addresses; reached subordinates assert SLVERR for internal errors (e.g., RO write).' }
      ],
      interviews: [
        { q: 'Why does AXI4 forbid bursts crossing a 4KB address boundary?', a: 'So a single transaction never straddles two different subordinate memory maps (4KB is the minimum address decode page size), preventing split-burst deadlocks in interconnects.' }
      ]
    },
    {
      id: 'apb',
      pill: '6. APB4 Lab',
      title: 'APB4 Protocol Lab',
      badge: 'SETUP / ACCESS',
      jumpTab: 'wave',
      jumpLabel: 'Open APB4 WaveSim →',
      concept: 'AMBA APB4 is a low-power, non-pipelined peripheral register bus. Every transfer takes at least 2 cycles: a 1-cycle SETUP phase (PSEL=1, PENABLE=0) followed by an ACCESS phase (PSEL=1, PENABLE=1). If PREADY=0, the bus extends ACCESS wait states while keeping PADDR/PWRITE/PWDATA strictly frozen. Back-to-back transfers skip IDLE and jump directly from completed ACCESS back to SETUP.',
      archSvg: () => svgBlock('APB4 STATE MACHINE: IDLE → SETUP → ACCESS', [
        { x: 30, y: 46, w: 146, h: 68, t: 'IDLE', sub: 'PSEL=0, PENABLE=0', c: '#94a3b8', fill: 'rgba(148,163,184,0.1)' },
        { x: 262, y: 46, w: 162, h: 68, t: 'SETUP (1 cyc)', sub: 'PSEL=1, PENABLE=0', c: '#38bdf8' },
        { x: 508, y: 46, w: 162, h: 68, t: 'ACCESS', sub: 'PSEL=1, PENABLE=1', c: '#34d399', fill: 'rgba(52,211,153,0.14)' }
      ], [
        { x1: 176, y1: 80, x2: 262, y2: 80, lbl: 'req=1' },
        { x1: 424, y1: 80, x2: 508, y2: 80, lbl: 'next clk' }
      ]),
      code: {
        rtl: `// Synthesizable APB4 Subordinate Register Write
wire apb_xfer = PSEL && PENABLE && PREADY;
always_ff @(posedge PCLK or negedge PRESETn) begin
  if (!PRESETn) reg_ctrl <= 32'h0;
  else if (apb_xfer && PWRITE && (PADDR == 12'h010))
    reg_ctrl <= PWDATA;
end
assign PSLVERR = apb_xfer && (PADDR > 12'h0FF);`,
        tb: `// APB4 transfer task
task automatic apb_write(input [11:0] addr, input [31:0] data);
  @(posedge PCLK); PSEL<=1; PENABLE<=0; PWRITE<=1; PADDR<=addr; PWDATA<=data; // SETUP
  @(posedge PCLK); PENABLE<=1; // ACCESS
  do @(posedge PCLK); while (!PREADY);
  PSEL<=0; PENABLE<=0;
endtask`,
        expected: `T1 SETUP:  PSEL=1, PENABLE=0\nT2 ACCESS: PSEL=1, PENABLE=1, PREADY=0 (Wait — signals frozen)\nT3 ACCESS: PSEL=1, PENABLE=1, PREADY=1 (Transfer complete!)\nBack-to-back: next cycle enters SETUP directly with PSEL=1.`,
        pseudo: `IDLE -> (req) -> SETUP -> ACCESS\nACCESS: if !PREADY stay in ACCESS; else if backToBack SETUP else IDLE`
      },
      waveScenarioId: 'apb_wait_err',
      exercise: 'Set Wait States=2, check Back-to-Back and Inject PSLVERR. Click "Step Clock" repeatedly to observe IDLE → SETUP → ACCESS(wait) → ACCESS(wait) → ACCESS(complete, PSLVERR=1) → SETUP!',
      debug: {
        buggy: `// Bug: Mutating PADDR during PREADY=0 wait state!\nif (PENABLE) PADDR <= next_addr;`,
        fixed: `if (PENABLE && PREADY) PADDR <= next_addr; // Hold stable until PREADY=1`,
        why: 'APB4 requires PADDR, PWRITE, PWDATA, and PSEL to remain strictly unchanged throughout the entire ACCESS phase until PREADY samples HIGH.'
      },
      mcqs: [
        { q: 'On which exact condition does an APB4 transfer complete?', opts: ['PSEL == 1', 'PENABLE == 1', 'PSEL && PENABLE && PREADY', 'PREADY == 1 alone'], ans: 2, exp: 'Both PSEL and PENABLE must be HIGH (ACCESS phase) AND PREADY must be HIGH at posedge PCLK.' },
        { q: 'After a completed transfer with another request pending immediately, what is the next APB4 state?', opts: ['IDLE', 'SETUP', 'ACCESS', 'RESET'], ans: 1, exp: 'Back-to-back transfers keep PSEL=1, drop PENABLE=0, and jump straight to SETUP to save a cycle.' }
      ],
      interviews: [
        { q: 'Why does APB4 NOT support burst transactions or pipelining?', a: 'APB is deliberately optimized for minimal gate count and low power on slow control/status registers (UART, SPI, CSRs), while AXI/AHB handle high-bandwidth pipelined traffic.' }
      ]
    },
    {
      id: 'cdc',
      pill: '7. CDC Verify',
      title: 'CDC Verification Lab',
      badge: 'CDC & RDC',
      jumpTab: 'cdc',
      jumpLabel: 'Open CDC Visual Lab →',
      concept: 'Crossing asynchronous clock domains risks metastability, dropped pulses, multi-bit skew (incoherency), and reset domain crossings (RDC). Choose the right structure per signal class: 2-FF sync (1-bit slow level), Toggle Pulse Sync (1-bit fast→slow pulse), DMUX/MCP or Req/Ack Handshake (multi-bit infrequent bus), and Gray-code Async FIFO (multi-bit streaming).',
      archSvg: () => svgBlock('CDC STRUCTURE SELECTION (TOOL-NEUTRAL RULES)', [
        { x: 20, y: 38, w: 148, h: 80, t: '1-BIT LEVEL', sub: '2-FF Sync (CDC-SYNC-01)', c: '#38bdf8' },
        { x: 190, y: 38, w: 148, h: 80, t: '1-BIT PULSE', sub: 'Toggle Sync (CDC-PULSE-01)', c: '#a78bfa', fill: 'rgba(167,139,250,0.12)' },
        { x: 360, y: 38, w: 150, h: 80, t: 'MULTI-BIT BUS', sub: 'DMUX / Req-Ack (CDC-MBIT-01)', c: '#fbbf24', fill: 'rgba(251,191,36,0.12)' },
        { x: 532, y: 38, w: 148, h: 80, t: 'STREAM / RDC', sub: 'Gray FIFO / Reset Sync', c: '#34d399', fill: 'rgba(52,211,153,0.12)' }
      ], [
        { x1: 168, y1: 78, x2: 190, y2: 78 },
        { x1: 338, y1: 78, x2: 360, y2: 78 },
        { x1: 510, y1: 78, x2: 532, y2: 78 }
      ]),
      code: {
        rtl: `// Synthesizable Toggle Pulse Synchronizer (fast clk_a -> slow clk_b)
always_ff @(posedge clk_a or negedge rst_a_n)
  if (!rst_a_n) tog_a <= 1'b0;
  else if (pulse_in) tog_a <= ~tog_a; // Level change lasts until next pulse

always_ff @(posedge clk_b or negedge rst_b_n) begin
  if (!rst_b_n) {s3, s2, s1} <= 3'b000;
  else          {s3, s2, s1} <= {s2, s1, tog_a};
end
assign pulse_out = s2 ^ s3; // Clean 1-cycle dst pulse`,
        tb: `// Rule check note (CDC-PULSE-01):
// Minimum spacing between input pulses MUST exceed ~2-3 clk_b periods
// so each toggle is sampled distinctly — otherwise use req/ack handshake!`,
        expected: `pulse_in (1 clk_a cyc) -> tog_a flips 0->1 -> s2/s3 detect edge -> pulse_out = 1 (1 clk_b cyc)`,
        pseudo: `src: if pulse: tog ^= 1\ndst: s1<=tog; s2<=s1; s3<=s2; out = s2 ^ s3`
      },
      waveScenarioId: 'cdc_2ff',
      exercise: 'Inspect all 5 CDC architectures below (Pulse Sync, Multi-bit DMUX, Handshake Req/Ack, Async FIFO, RDC) and identify which structure prevents multi-bit reconvergence without losing throughput.',
      debug: {
        buggy: `// Bug (CDC-SYNC-01): Tapping stage 1 FF leaks metastability!\nassign dst_en = s1 & valid_b;`,
        fixed: `assign dst_en = s2 & valid_b; // Fan out strictly from final sync FF2!`,
        why: 'Stage 1 (s1) absorbs metastability; fanning it out slashes resolution time and lets conflicting 0/1 branches corrupt downstream state.'
      },
      mcqs: [
        { q: 'Why does a plain 2-FF synchronizer fail on a fast-to-slow 1-cycle pulse?', opts: ['It adds too much area', 'The narrow pulse can rise and fall between two slow clock edges and be missed completely', 'It inverts the pulse', 'Because Flip-Flops ignore pulses'], ans: 1, exp: 'Converting the pulse into a toggle level guarantees the transition remains present long enough for clk_b to capture it.' },
        { q: 'When is a req/ack handshake synchronizer preferred over a simple toggle synchronizer?', opts: ['When clk_a pulses may arrive faster than clk_b can accept (backpressure needed)', 'For 1-bit reset only', 'Never', 'To eliminate Flip-Flops'], ans: 0, exp: 'A toggle sync drops pulses if a second pulse toggles back before clk_b samples; req/ack holds the source until dst acknowledges.' }
      ],
      interviews: [
        { q: 'What is Reset Domain Crossing (RDC) and how do you prevent it?', a: 'When a register reset by rst_a drives a register reset by rst_b (or unreset) on the SAME clock, asserting rst_a creates an async transition right into clk_b FF setup/hold. Fix with reset ordering, gating/isolation during reset, or a synchronizer when domains reset independently.' }
      ]
    }
  ];

  const CDC_MODES = {
    pulse: {
      rule: 'CDC-PULSE-01',
      title: 'Pulse Synchronizer (Toggle-Sync)',
      when: 'Single-bit pulse from fast clk_a to slow clk_b with guaranteed idle gap between pulses.',
      risk: 'Plain 2-FF drops narrow pulses. Rapid back-to-back pulses still merge unless guarded by ack.'
    },
    mbit: {
      rule: 'CDC-MBIT-01',
      title: 'Multi-Bit CDC (DMUX / MCP)',
      when: 'Infrequent multi-bit config/data bus frozen while a synchronized enable pulse crosses.',
      risk: 'Putting separate 2-FF syncs on every data bit causes ±1 cycle skew (incoherent word).'
    },
    hs: {
      rule: 'CDC-HS-01',
      title: 'Handshake Synchronizer (req/ack)',
      when: 'Irregular multi-bit packets needing lossless backpressure between arbitrary clocks.',
      risk: 'High round-trip latency (~4–6 cycles across domains) — not for continuous streaming.'
    },
    afifo: {
      rule: 'CDC-FIFO-01',
      title: 'Asynchronous Gray-Code FIFO',
      when: 'High-throughput streaming multi-bit data between asynchronous clocks.',
      risk: 'Requires power-of-2 depth, registered Gray pointers, and set_max_delay -datapath_only skew bound.'
    },
    rdc: {
      rule: 'RDC-RST-01',
      title: 'Reset Domain Crossing (RDC)',
      when: 'Two sequential blocks use independent resets (async assert in src while dst stays active).',
      risk: 'Async reset assertion behaves like an unsynchronized data toggle into dst flip-flops.'
    }
  };

  // ------------------------------------------------------------------
  // Interactive Controls Renderers (Per Lab)
  // ------------------------------------------------------------------
  function renderInteractiveBody(lab) {
    if (lab.id === 'comb') {
      const res = evalComb(combCfg);
      return `
        <div class="lab-controls-grid">
          <div class="field"><label for="elCombMode">Combinational Block</label>
            <select class="select" id="elCombMode">
              <option value="mux" ${combCfg.mode === 'mux' ? 'selected' : ''}>4:1 Multiplexer</option>
              <option value="dec_enc" ${combCfg.mode === 'dec_enc' ? 'selected' : ''}>2:4 Decoder &amp; 4:2 Encoder</option>
              <option value="pri_enc" ${combCfg.mode === 'pri_enc' ? 'selected' : ''}>4:2 Priority Encoder</option>
              <option value="addsub" ${combCfg.mode === 'addsub' ? 'selected' : ''}>4-bit Adder / Subtractor</option>
              <option value="comp" ${combCfg.mode === 'comp' ? 'selected' : ''}>4-bit Comparator</option>
              <option value="shifter" ${combCfg.mode === 'shifter' ? 'selected' : ''}>4-bit Barrel Shifter</option>
            </select>
          </div>
          <div class="field"><label for="elCombA">Input A (0–15)</label><input class="input mono" id="elCombA" type="number" min="0" max="15" value="${combCfg.a}" /></div>
          <div class="field"><label for="elCombB">Input B (0–15)</label><input class="input mono" id="elCombB" type="number" min="0" max="15" value="${combCfg.b}" /></div>
          <div class="field"><label for="elCombSel">sel / shamt (0–3)</label><input class="input mono" id="elCombSel" type="number" min="0" max="3" value="${combCfg.sel}" /></div>
          ${combCfg.mode === 'addsub' ? `
            <div class="field"><label for="elCombSub">Operation</label>
              <select class="select" id="elCombSub"><option value="0" ${!combCfg.sub ? 'selected' : ''}>Add (A + B)</option><option value="1" ${combCfg.sub ? 'selected' : ''}>Subtract (A - B)</option></select>
            </div>
          ` : ''}
          ${combCfg.mode === 'shifter' ? `
            <div class="field"><label for="elCombSh">Shift Mode</label>
              <select class="select" id="elCombSh">${['LSL', 'LSR', 'ROL', 'ROR'].map((op) => `<option value="${op}" ${combCfg.shiftOp === op ? 'selected' : ''}>${op}</option>`).join('')}</select>
            </div>
          ` : ''}
        </div>
        <div class="wavesim-strip">
          ${res.outputs.map((o) => `<div class="wavesim-stat"><div class="wavesim-stat-lbl">${S.esc(o.k)}</div><div class="wavesim-stat-val">${S.esc(o.v)}</div></div>`).join('')}
        </div>
        <div class="cdclab-tip" style="margin:0"><strong>Expected Output (${S.esc(res.label)}):</strong> ${S.esc(res.summary)}</div>
      `;
    }

    if (lab.id === 'seq') {
      return `
        <div class="lab-controls-grid">
          <div class="field"><label>rst_n (active-low)</label><button type="button" class="btn btn-sm ${seqInp.rstN ? 'btn-emerald' : 'btn-danger'}" id="elSeqRst">rst_n = ${seqInp.rstN}</button></div>
          <div class="field"><label>en (enable)</label><button type="button" class="btn btn-sm ${seqInp.en ? 'btn-primary' : ''}" id="elSeqEn">en = ${seqInp.en}</button></div>
          <div class="field"><label>d (serial bit)</label><button type="button" class="btn btn-sm ${seqInp.d ? 'btn-primary' : ''}" id="elSeqD">d = ${seqInp.d}</button></div>
          <div class="field"><label>Count Dir</label><button type="button" class="btn btn-sm" id="elSeqDir">${seqInp.up ? 'UP ↑' : 'DOWN ↓'}</button></div>
          <div class="field"><label for="elSeqLoad">Reg Load (0–15)</label><input class="input mono" id="elSeqLoad" type="number" min="0" max="15" value="${seqInp.loadVal}" /></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary btn-sm" id="elSeqClk">Clock Edge ↑</button>
          <button type="button" class="btn btn-sm" id="elSeqMid">Sample Mid-Cycle (No Clock)</button>
          <button type="button" class="btn btn-ghost btn-sm" id="elSeqClear">Reset Lab</button>
        </div>
        <div class="wavesim-strip">
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Cycle</div><div class="wavesim-stat-val">T${seqSt.cycle}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">D-FF q</div><div class="wavesim-stat-val">${seqSt.dffQ}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Reg[3:0]</div><div class="wavesim-stat-val">4'b${fmtBin(seqSt.regQ, 4)}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Shift[3:0]</div><div class="wavesim-stat-val">4'b${fmtBin(seqSt.shiftQ, 4)}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Counter</div><div class="wavesim-stat-val">${seqSt.cntQ}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Async vs Sync Q</div><div class="wavesim-stat-val" style="color:${seqSt.asyncQ !== seqSt.syncQ ? 'var(--amber)' : 'var(--emerald)'}">${seqSt.asyncQ} vs ${seqSt.syncQ}</div></div>
        </div>
      `;
    }

    if (lab.id === 'fifo') {
      const occ = fifoCfg.wrPtr - fifoCfg.rdPtr;
      const full = occ >= 4;
      const empty = occ <= 0;
      return `
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn btn-sm ${fifoCfg.guarded ? 'btn-emerald' : 'btn-danger'}" id="elFifoGuard">Guard: ${fifoCfg.guarded ? 'ON (Safe)' : 'OFF (Fault Inject!)'}</button>
          <button type="button" class="btn btn-sm btn-primary" id="elFifoPush">Push</button>
          <button type="button" class="btn btn-sm btn-emerald" id="elFifoPop">Pop</button>
          <button type="button" class="btn btn-sm" id="elFifoRw">Sim R+W</button>
          <button type="button" class="btn btn-sm btn-ghost" id="elFifoRst">Reset</button>
        </div>
        <div class="wavesim-strip">
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">wr_ptr / Gray</div><div class="wavesim-stat-val">${fmtBin(fifoCfg.wrPtr, 3)} / ${fmtBin(bin2gray(fifoCfg.wrPtr, 3), 3)}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">rd_ptr / Gray</div><div class="wavesim-stat-val">${fmtBin(fifoCfg.rdPtr, 3)} / ${fmtBin(bin2gray(fifoCfg.rdPtr, 3), 3)}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Slots [0..3]</div><div class="wavesim-stat-val" style="font-size:0.75rem">[${fifoCfg.mem.map((v) => v || '·').join(', ')}]</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Flags</div><div class="wavesim-stat-val" style="font-size:0.74rem;color:${(fifoCfg.ovf || fifoCfg.unf) ? 'var(--rose)' : 'var(--emerald)'}">${full ? 'FULL ' : ''}${empty ? 'EMPTY ' : ''}${fifoCfg.ovf ? 'OVF! ' : ''}${fifoCfg.unf ? 'UNF!' : ''}</div></div>
        </div>
        <div class="cdclab-tip" style="margin:0">${S.esc(fifoCfg.msg)}</div>
      `;
    }

    if (lab.id === 'ram') {
      return `
        <div class="lab-controls-grid">
          <div class="field"><label for="elRamLat">Read Latency</label>
            <select class="select" id="elRamLat">
              <option value="0" ${ramCfg.latency === 0 ? 'selected' : ''}>0 cycles (Comb/LUTRAM)</option>
              <option value="1" ${ramCfg.latency === 1 ? 'selected' : ''}>1 cycle (Sync BRAM)</option>
              <option value="2" ${ramCfg.latency === 2 ? 'selected' : ''}>2 cycles (Out-Reg Pipe)</option>
            </select>
          </div>
          <div class="field"><label for="elRamAddr">Addr (0–3)</label><input class="input mono" id="elRamAddr" type="number" min="0" max="3" value="${ramCfg.addr}" /></div>
          <div class="field"><label for="elRamRdw">RDW Mode</label>
            <select class="select" id="elRamRdw">
              <option value="OLD_DATA" ${ramCfg.rdw === 'OLD_DATA' ? 'selected' : ''}>OLD_DATA (READ_FIRST)</option>
              <option value="NEW_DATA" ${ramCfg.rdw === 'NEW_DATA' ? 'selected' : ''}>NEW_DATA (WRITE_FIRST)</option>
            </select>
          </div>
          <div class="field"><label for="elRamWdata">Write Byte (Hex)</label><input class="input mono" id="elRamWdata" type="text" maxlength="4" value="0x${ramCfg.wdata.toString(16).toUpperCase().padStart(2, '0')}" /></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn btn-sm ${ramCfg.we ? 'btn-primary' : ''}" id="elRamWe">WE = ${ramCfg.we ? '1 (Write+Read)' : '0 (Read Only)'}</button>
          <button type="button" class="btn btn-sm btn-emerald" id="elRamStep">Step Clock ▶</button>
          <button type="button" class="btn btn-sm btn-ghost" id="elRamRst">Reset</button>
        </div>
        <div class="wavesim-strip">
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Memory [0..3]</div><div class="wavesim-stat-val" style="font-size:0.74rem">${ramCfg.mem.map((v) => '0x' + v.toString(16).toUpperCase().padStart(2, '0')).join(' ')}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">In-Flight Pipe</div><div class="wavesim-stat-val">${ramCfg.pending.length} req</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">dout</div><div class="wavesim-stat-val">${ramCfg.dout == null ? '—' : '0x' + ramCfg.dout.toString(16).toUpperCase().padStart(2, '0')}</div></div>
        </div>
        <div class="cdclab-tip" style="margin:0">${S.esc(ramCfg.msg)}</div>
      `;
    }

    if (lab.id === 'axi') {
      return `
        <div class="lab-controls-grid">
          <div class="field"><label for="elAxiResp">BRESP / RRESP</label>
            <select class="select" id="elAxiResp">
              ${['OKAY', 'EXOKAY', 'SLVERR', 'DECERR'].map((r) => `<option value="${r}" ${axiCfg.resp === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>WREADY Backpressure</label><button type="button" class="btn btn-sm ${axiCfg.stallW ? 'btn-danger' : 'btn-emerald'}" id="elAxiStallW">${axiCfg.stallW ? 'STALLED (0)' : 'READY (1)'}</button></div>
          <div class="field"><label>RREADY Backpressure</label><button type="button" class="btn btn-sm ${axiCfg.stallR ? 'btn-danger' : 'btn-emerald'}" id="elAxiStallR">${axiCfg.stallR ? 'STALLED (0)' : 'READY (1)'}</button></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm btn-primary" id="elAxiAw">+ Issue AW Write</button>
          <button type="button" class="btn btn-sm btn-primary" id="elAxiAr">+ Issue AR Read</button>
          <button type="button" class="btn btn-sm btn-emerald" id="elAxiRetire">Complete Oldest Resp</button>
          <button type="button" class="btn btn-sm btn-ghost" id="elAxiClr">Clear</button>
        </div>
        <div class="wavesim-strip">
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Outstanding</div><div class="wavesim-stat-val">${axiCfg.outstanding.length}/${axiCfg.maxOut}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Queue</div><div class="wavesim-stat-val" style="font-size:0.74rem">${axiCfg.outstanding.length ? axiCfg.outstanding.map((t) => `${t.dir}#${t.id}`).join(', ') : 'IDLE'}</div></div>
        </div>
        <div class="cdclab-tip" style="margin:0">${S.esc(axiCfg.msg)}</div>
      `;
    }

    if (lab.id === 'apb') {
      return `
        <div class="lab-controls-grid">
          <div class="field"><label for="elApbWait">PREADY Wait States</label>
            <select class="select" id="elApbWait">${[0, 1, 2, 3, 4].map((w) => `<option value="${w}" ${apbCtrl.waitStates === w ? 'selected' : ''}>${w} cycle${w === 1 ? '' : 's'}</option>`).join('')}</select>
          </div>
          <div class="field"><label>Request Active</label><button type="button" class="btn btn-sm ${apbCtrl.req ? 'btn-primary' : ''}" id="elApbReq">req = ${apbCtrl.req ? 1 : 0}</button></div>
          <div class="field"><label>Back-to-Back</label><button type="button" class="btn btn-sm ${apbCtrl.backToBack ? 'btn-emerald' : ''}" id="elApbB2b">${apbCtrl.backToBack ? 'ON' : 'OFF'}</button></div>
          <div class="field"><label>PSLVERR Inject</label><button type="button" class="btn btn-sm ${apbCtrl.injectErr ? 'btn-danger' : ''}" id="elApbErr">${apbCtrl.injectErr ? 'ERR (1)' : 'OK (0)'}</button></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm btn-primary" id="elApbStep">Step PCLK ↑</button>
          <button type="button" class="btn btn-sm btn-ghost" id="elApbRst">Reset FSM</button>
        </div>
        <div class="wavesim-strip">
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Phase</div><div class="wavesim-stat-val" style="color:var(--primary)">${S.esc(apbSt.phase)}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">PSEL / PENABLE</div><div class="wavesim-stat-val">${apbSt.psel} / ${apbSt.penable}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">PREADY / PSLVERR</div><div class="wavesim-stat-val" style="color:${apbSt.pslverr ? 'var(--rose)' : 'var(--emerald)'}">${apbSt.pready} / ${apbSt.pslverr}</div></div>
          <div class="wavesim-stat"><div class="wavesim-stat-lbl">Completed</div><div class="wavesim-stat-val">${apbSt.transfers}</div></div>
        </div>
        <div class="cdclab-tip" style="margin:0">${S.esc(apbSt.log)}</div>
      `;
    }

    // CDC Lab
    const cm = CDC_MODES[cdcSel] || CDC_MODES.pulse;
    return `
      <div class="cdclab-tabs">
        ${Object.entries(CDC_MODES).map(([k, v]) => `<button type="button" class="cdclab-tab ${cdcSel === k ? 'active' : ''}" data-el-cdc="${k}">${S.esc(v.title.split(' (')[0])}</button>`).join('')}
      </div>
      <div class="panel" style="padding:12px;background:var(--surface-2)">
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">
          <span class="badge badge-primary mono">${S.esc(cm.rule)}</span>
          <span class="badge badge-neutral">Tool-Neutral ID</span>
        </div>
        <strong style="font-size:0.95rem">${S.esc(cm.title)}</strong>
        <p style="margin:6px 0 4px;font-size:0.84rem;color:var(--text-2)"><strong>Use When:</strong> ${S.esc(cm.when)}</p>
        <p style="margin:0;font-size:0.84rem;color:var(--rose)"><strong>Primary Risk:</strong> ${S.esc(cm.risk)}</p>
      </div>
    `;
  }

  // ------------------------------------------------------------------
  // Main Render Entry
  // ------------------------------------------------------------------
  function render(mount, opts) {
    if (!mount) return;
    stop();
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    const onJumpTab = (opts && typeof opts.onJumpTab === 'function') ? opts.onJumpTab : () => {};
    const doneSet = new Set(Array.isArray(labState.engLabsDone) ? labState.engLabsDone : []);

    const lab = LABS.find((l) => l.id === activeLabId) || LABS[0];
    const isDone = doneSet.has(lab.id);

    const secTabs = [
      ['interactive', 'Interactive Lab'],
      ['concept', 'Concept & Arch'],
      ['code', 'RTL / TB / Pseudo'],
      ['wave', 'Timing Waveform'],
      ['debug', 'Debug Scenario'],
      ['quiz', `MCQs (${lab.mcqs.length})`],
      ['interview', `Interview (${lab.interviews.length})`]
    ];

    let secHtml = '';
    if (activeSec === 'interactive') {
      secHtml = `
        ${renderInteractiveBody(lab)}
        <div class="panel" style="padding:12px;background:var(--surface-2);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div style="font-size:0.83rem;color:var(--text-2)"><strong>Guided Exercise:</strong> ${S.esc(lab.exercise)}</div>
          <button type="button" class="btn btn-sm ${isDone ? 'btn-emerald' : 'btn-primary'}" id="elMarkDone">${isDone ? '✓ Completed' : 'Mark Lab Complete'}</button>
        </div>
      `;
    } else if (activeSec === 'concept') {
      secHtml = `
        <p style="margin:0;font-size:0.88rem;line-height:1.6;color:var(--text-2)">${S.esc(lab.concept)}</p>
        ${lab.archSvg()}
      `;
    } else if (activeSec === 'code') {
      const codeMap = [
        ['rtl', 'Synthesizable RTL'],
        ['tb', 'Testbench'],
        ['expected', 'Expected Output'],
        ['pseudo', 'Conceptual Pseudocode']
      ];
      const curTxt = lab.code[activeCodeTab] || lab.code.rtl;
      secHtml = `
        <div class="eng-code-tabs">
          ${codeMap.map(([k, lbl]) => `<button type="button" class="cdclab-tab ${activeCodeTab === k ? 'active' : ''}" data-el-ct="${k}">${S.esc(lbl)}</button>`).join('')}
        </div>
        <div class="cdclab-code-card fixed">
          <div class="cdclab-code-head"><span>${S.esc(codeMap.find((x) => x[0] === activeCodeTab)[1].toUpperCase())}</span></div>
          <pre><code>${S.esc(curTxt)}</code></pre>
        </div>
      `;
    } else if (activeSec === 'wave') {
      secHtml = `<div id="elWaveMount"></div>`;
    } else if (activeSec === 'debug') {
      secHtml = `
        <div class="cdclab-toggle-group" style="align-self:flex-start">
          <button type="button" class="cdclab-mode-btn buggy ${debugMode === 'buggy' ? 'active' : ''}" data-el-dbg="buggy">Buggy ❌</button>
          <button type="button" class="cdclab-mode-btn fixed ${debugMode === 'fixed' ? 'active' : ''}" data-el-dbg="fixed">Fixed ✅</button>
        </div>
        <div class="cdclab-code-card ${debugMode === 'fixed' ? 'fixed' : 'buggy'}">
          <div class="cdclab-code-head"><span>${debugMode === 'fixed' ? '✅ CORRECTED RTL' : '❌ BUGGY RTL'}</span></div>
          <pre><code>${S.esc(debugMode === 'fixed' ? lab.debug.fixed : lab.debug.buggy)}</code></pre>
        </div>
        <div class="cdclab-tip" style="margin:0"><strong>Why this fix works:</strong> ${S.esc(lab.debug.why)}</div>
      `;
    } else if (activeSec === 'quiz') {
      secHtml = lab.mcqs.map((q, qi) => {
        const key = `${lab.id}:${qi}`;
        const picked = mcqPicks[key];
        const answered = typeof picked === 'number';
        return `
          <div class="eng-mcq-card">
            <strong style="font-size:0.88rem">Q${qi + 1}. ${S.esc(q.q)}</strong>
            ${q.opts.map((opt, oi) => {
              const cls = answered
                ? (oi === q.ans ? 'correct' : (oi === picked ? 'wrong' : ''))
                : '';
              return `<button type="button" class="eng-mcq-opt ${cls}" data-el-mcq="${qi}" data-el-opt="${oi}">${S.esc(opt)}</button>`;
            }).join('')}
            ${answered ? `<div style="font-size:0.81rem;color:${picked === q.ans ? 'var(--emerald)' : 'var(--rose)'}"><strong>${picked === q.ans ? '✓ Correct!' : '✗ Review:'}</strong> ${S.esc(q.exp)}</div>` : ''}
          </div>
        `;
      }).join('');
    } else {
      secHtml = lab.interviews.map((iv) => `
        <details class="eng-faq-item">
          <summary>${S.esc(iv.q)}</summary>
          <p>${S.esc(iv.a)}</p>
        </details>
      `).join('');
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Engineering Labs Suite</span>
              <span class="badge badge-neutral">${S.esc(lab.badge)}</span>
              <span class="badge badge-amber">Behavioral JS Demo</span>
              ${isDone ? '<span class="badge badge-emerald">✓ Lab Done</span>' : ''}
            </div>
            <h2 style="margin:0 0 4px;font-size:1.14rem">${S.esc(lab.title)}</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.83rem">Hands-on progress: <strong class="mono" style="color:var(--emerald)">${doneSet.size}/${LABS.length}</strong> labs completed (saved offline in IndexedDB).</p>
          </div>
          ${lab.jumpTab ? `<button type="button" class="btn btn-sm btn-ghost" id="elJumpTab">${S.esc(lab.jumpLabel)}</button>` : ''}
        </div>

        <div class="eng-lab-nav" role="tablist" aria-label="Engineering labs">
          ${LABS.map((l) => `<button type="button" class="eng-lab-pill ${l.id === lab.id ? 'active' : ''}" data-el-lab="${S.esc(l.id)}">${doneSet.has(l.id) ? '✓ ' : ''}${S.esc(l.pill)}</button>`).join('')}
        </div>

        <div class="lab-honesty-note">
          <strong>Simulation Scope:</strong> Interactive controls run deterministic JavaScript models for learning. Synthesizable RTL, testbenches, expected outputs, and pseudocode are separated explicitly. No real Verilog compilation or hardware simulation is claimed.
        </div>

        <div class="eng-sec-tabs" role="tablist" aria-label="Lab sections">
          ${secTabs.map(([k, lbl]) => `<button type="button" class="cdclab-tab ${activeSec === k ? 'active' : ''}" data-el-sec="${k}">${S.esc(lbl)}</button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">${secHtml}</div>
      </div>
    `;

    // Mount reusable Waveform Engine mini-player when on Timing Waveform section
    if (activeSec === 'wave' && PM.WaveformEngine && PM.WaveformEngine.mountMiniPlayer) {
      const wMount = mount.querySelector('#elWaveMount');
      const scObj = lab.waveScenario || lab.waveScenarioId;
      if (wMount && scObj) {
        miniPlayer = PM.WaveformEngine.mountMiniPlayer(wMount, scObj, { zoom: 0.88 });
      }
    }

    // Navigation listeners
    mount.querySelectorAll('[data-el-lab]').forEach((b) => {
      b.addEventListener('click', () => { activeLabId = b.dataset.elLab; activeSec = 'interactive'; render(mount, opts); });
    });
    mount.querySelectorAll('[data-el-sec]').forEach((b) => {
      b.addEventListener('click', () => { activeSec = b.dataset.elSec; render(mount, opts); });
    });
    mount.querySelectorAll('[data-el-ct]').forEach((b) => {
      b.addEventListener('click', () => { activeCodeTab = b.dataset.elCt; render(mount, opts); });
    });
    mount.querySelectorAll('[data-el-dbg]').forEach((b) => {
      b.addEventListener('click', () => { debugMode = b.dataset.elDbg; render(mount, opts); });
    });
    mount.querySelectorAll('[data-el-mcq]').forEach((b) => {
      b.addEventListener('click', () => {
        mcqPicks[`${lab.id}:${b.dataset.elMcq}`] = Number(b.dataset.elOpt);
        render(mount, opts);
      });
    });
    const jumpBtn = mount.querySelector('#elJumpTab');
    if (jumpBtn && lab.jumpTab) jumpBtn.addEventListener('click', () => onJumpTab(lab.jumpTab));

    const doneBtn = mount.querySelector('#elMarkDone');
    if (doneBtn) {
      doneBtn.addEventListener('click', () => {
        if (!Array.isArray(labState.engLabsDone)) labState.engLabsDone = [];
        const i = labState.engLabsDone.indexOf(lab.id);
        if (i >= 0) labState.engLabsDone.splice(i, 1);
        else labState.engLabsDone.push(lab.id);
        onSave();
        render(mount, opts);
      });
    }

    // Combinational bindings
    const cmSel = mount.querySelector('#elCombMode');
    if (cmSel) cmSel.addEventListener('change', (e) => { combCfg.mode = e.target.value; render(mount, opts); });
    const caIn = mount.querySelector('#elCombA');
    if (caIn) caIn.addEventListener('change', (e) => { combCfg.a = S.clampInt(e.target.value, 0, 15, 0); render(mount, opts); });
    const cbIn = mount.querySelector('#elCombB');
    if (cbIn) cbIn.addEventListener('change', (e) => { combCfg.b = S.clampInt(e.target.value, 0, 15, 0); render(mount, opts); });
    const csIn = mount.querySelector('#elCombSel');
    if (csIn) csIn.addEventListener('change', (e) => { combCfg.sel = S.clampInt(e.target.value, 0, 3, 0); render(mount, opts); });
    const cSub = mount.querySelector('#elCombSub');
    if (cSub) cSub.addEventListener('change', (e) => { combCfg.sub = e.target.value === '1'; render(mount, opts); });
    const cSh = mount.querySelector('#elCombSh');
    if (cSh) cSh.addEventListener('change', (e) => { combCfg.shiftOp = e.target.value; render(mount, opts); });

    // Sequential bindings
    const bindToggle = (id, fn) => { const x = mount.querySelector(id); if (x) x.addEventListener('click', () => { fn(); render(mount, opts); }); };
    bindToggle('#elSeqRst', () => { seqInp.rstN = seqInp.rstN ? 0 : 1; });
    bindToggle('#elSeqEn', () => { seqInp.en = seqInp.en ? 0 : 1; });
    bindToggle('#elSeqD', () => { seqInp.d = seqInp.d ? 0 : 1; });
    bindToggle('#elSeqDir', () => { seqInp.up = !seqInp.up; });
    const sLoad = mount.querySelector('#elSeqLoad');
    if (sLoad) sLoad.addEventListener('change', (e) => { seqInp.loadVal = S.clampInt(e.target.value, 0, 15, 0); });
    bindToggle('#elSeqClk', () => { seqSt = evalSeqStep(seqSt, Object.assign({}, seqInp, { clkEdge: true })); });
    bindToggle('#elSeqMid', () => { seqSt = evalSeqStep(seqSt, Object.assign({}, seqInp, { clkEdge: false })); });
    bindToggle('#elSeqClear', () => { seqSt = { cycle: 0, dffQ: 0, regQ: 0, shiftQ: 0, cntQ: 0, asyncQ: 0, syncQ: 0 }; });

    // FIFO bindings
    bindToggle('#elFifoGuard', () => { fifoCfg.guarded = !fifoCfg.guarded; fifoCfg.msg = fifoCfg.guarded ? 'Guard ON: overflow/underflow writes & reads are blocked.' : 'Guard OFF (Fault Injection): Push while FULL or Pop while EMPTY to observe corruption!'; });
    bindToggle('#elFifoRst', () => { fifoCfg = { guarded: fifoCfg.guarded, mem: Array(4).fill(null), wrPtr: 0, rdPtr: 0, seq: 1, ovf: false, unf: false, msg: 'FIFO reset cleanly.' }; });
    bindToggle('#elFifoPush', () => {
      const occ = fifoCfg.wrPtr - fifoCfg.rdPtr;
      if (occ >= 4 && fifoCfg.guarded) { fifoCfg.msg = 'Guarded FULL: Push blocked safely (ovf=0).'; return; }
      if (occ >= 4) { fifoCfg.ovf = true; fifoCfg.msg = `OVERFLOW! Overwrote unread slot [${fifoCfg.wrPtr & 3}]!`; }
      else fifoCfg.msg = `Pushed D${fifoCfg.seq} to slot [${fifoCfg.wrPtr & 3}].`;
      fifoCfg.mem[fifoCfg.wrPtr & 3] = 'D' + fifoCfg.seq++;
      fifoCfg.wrPtr = (fifoCfg.wrPtr + 1) & 7;
    });
    bindToggle('#elFifoPop', () => {
      const occ = fifoCfg.wrPtr - fifoCfg.rdPtr;
      if (occ <= 0 && fifoCfg.guarded) { fifoCfg.msg = 'Guarded EMPTY: Pop blocked safely (unf=0).'; return; }
      if (occ <= 0) { fifoCfg.unf = true; fifoCfg.msg = `UNDERFLOW! Read garbage from empty slot [${fifoCfg.rdPtr & 3}]!`; }
      else fifoCfg.msg = `Popped ${fifoCfg.mem[fifoCfg.rdPtr & 3]} from slot [${fifoCfg.rdPtr & 3}].`;
      fifoCfg.mem[fifoCfg.rdPtr & 3] = null;
      fifoCfg.rdPtr = (fifoCfg.rdPtr + 1) & 7;
    });
    bindToggle('#elFifoRw', () => {
      const occ = fifoCfg.wrPtr - fifoCfg.rdPtr;
      if (occ > 0 && occ < 4) {
        const popVal = fifoCfg.mem[fifoCfg.rdPtr & 3];
        fifoCfg.mem[fifoCfg.rdPtr & 3] = null;
        fifoCfg.rdPtr = (fifoCfg.rdPtr + 1) & 7;
        const pushVal = 'D' + fifoCfg.seq++;
        fifoCfg.mem[fifoCfg.wrPtr & 3] = pushVal;
        fifoCfg.wrPtr = (fifoCfg.wrPtr + 1) & 7;
        fifoCfg.msg = `Simultaneous R+W: popped ${popVal}, pushed ${pushVal} — occupancy unchanged (${occ}/4).`;
      } else {
        fifoCfg.msg = occ === 0 ? 'FIFO empty — Push first before Simultaneous R+W.' : 'FIFO full — Pop first before Simultaneous R+W.';
      }
    });

    // RAM bindings
    const rLat = mount.querySelector('#elRamLat');
    if (rLat) rLat.addEventListener('change', (e) => { ramCfg.latency = S.clampInt(e.target.value, 0, 2, 1); render(mount, opts); });
    const rAddr = mount.querySelector('#elRamAddr');
    if (rAddr) rAddr.addEventListener('change', (e) => { ramCfg.addr = S.clampInt(e.target.value, 0, 3, 0); });
    const rRdw = mount.querySelector('#elRamRdw');
    if (rRdw) rRdw.addEventListener('change', (e) => { ramCfg.rdw = e.target.value; });
    const rWd = mount.querySelector('#elRamWdata');
    if (rWd) rWd.addEventListener('change', (e) => {
      const h = String(e.target.value || '').replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '').slice(0, 2);
      ramCfg.wdata = h ? parseInt(h, 16) : 0;
    });
    bindToggle('#elRamWe', () => { ramCfg.we = !ramCfg.we; });
    bindToggle('#elRamRst', () => { ramCfg = { latency: ramCfg.latency, addr: 0, we: false, wdata: 0xAB, rdw: ramCfg.rdw, mem: [0x11, 0x22, 0x33, 0x44], pending: [], dout: null, msg: 'RAM reset.' }; });
    bindToggle('#elRamStep', () => {
      const r = evalRamLatency(ramCfg.pending, ramCfg);
      ramCfg.mem = r.mem;
      ramCfg.pending = r.pending;
      ramCfg.dout = r.dout;
      ramCfg.msg = `Clocked addr=${ramCfg.addr} (WE=${ramCfg.we ? 1 : 0}, lat=${ramCfg.latency}, RDW=${ramCfg.rdw}).`;
    });

    // AXI4 bindings
    const aResp = mount.querySelector('#elAxiResp');
    if (aResp) aResp.addEventListener('change', (e) => { axiCfg.resp = e.target.value; });
    bindToggle('#elAxiStallW', () => { axiCfg.stallW = !axiCfg.stallW; axiCfg.msg = axiCfg.stallW ? 'WREADY=0: Write data stalled — Manager must hold WVALID & WDATA!' : 'WREADY=1: Write channel accepting beats.'; });
    bindToggle('#elAxiStallR', () => { axiCfg.stallR = !axiCfg.stallR; axiCfg.msg = axiCfg.stallR ? 'RREADY=0: Read data stalled — Subordinate must hold RVALID & RDATA!' : 'RREADY=1: Read channel accepting beats.'; });
    bindToggle('#elAxiAw', () => {
      if (axiCfg.outstanding.length >= axiCfg.maxOut) { axiCfg.msg = 'Max outstanding depth reached (4/4) — backpressure AWREADY=0!'; return; }
      const id = axiCfg.nextId++;
      axiCfg.outstanding.push({ dir: 'AW', id, resp: axiCfg.resp });
      axiCfg.msg = `AW handshake issued write tx ID=${id} (target BRESP=${axiCfg.resp}).`;
    });
    bindToggle('#elAxiAr', () => {
      if (axiCfg.outstanding.length >= axiCfg.maxOut) { axiCfg.msg = 'Max outstanding depth reached (4/4) — backpressure ARREADY=0!'; return; }
      const id = axiCfg.nextId++;
      axiCfg.outstanding.push({ dir: 'AR', id, resp: axiCfg.resp });
      axiCfg.msg = `AR handshake issued read tx ID=${id} (target RRESP=${axiCfg.resp}).`;
    });
    bindToggle('#elAxiRetire', () => {
      if (!axiCfg.outstanding.length) { axiCfg.msg = 'No outstanding transactions to complete.'; return; }
      const head = axiCfg.outstanding[0];
      if (head.dir === 'AW' && axiCfg.stallW) { axiCfg.msg = `Blocked: WREADY=0 stalls write tx #${head.id}!`; return; }
      if (head.dir === 'AR' && axiCfg.stallR) { axiCfg.msg = `Blocked: RREADY=0 stalls read tx #${head.id}!`; return; }
      axiCfg.outstanding.shift();
      axiCfg.msg = `Completed ${head.dir}#${head.id} with ${head.dir === 'AW' ? 'BRESP' : 'RRESP'}=${head.resp}.`;
    });
    bindToggle('#elAxiClr', () => { axiCfg.outstanding = []; axiCfg.msg = 'Cleared all outstanding transactions.'; });

    // APB4 bindings
    const pWait = mount.querySelector('#elApbWait');
    if (pWait) pWait.addEventListener('change', (e) => { apbCtrl.waitStates = S.clampInt(e.target.value, 0, 4, 1); });
    bindToggle('#elApbReq', () => { apbCtrl.req = !apbCtrl.req; });
    bindToggle('#elApbB2b', () => { apbCtrl.backToBack = !apbCtrl.backToBack; });
    bindToggle('#elApbErr', () => { apbCtrl.injectErr = !apbCtrl.injectErr; });
    bindToggle('#elApbStep', () => { apbSt = stepApb(apbSt, apbCtrl); });
    bindToggle('#elApbRst', () => { apbSt = { cycle: 0, phase: 'IDLE', psel: 0, penable: 0, pready: 0, pslverr: 0, waitLeft: 0, addr: '0x0010', wdata: '0xA5A5', transfers: 0, log: 'APB4 FSM reset to IDLE.' }; });

    // CDC selector bindings
    mount.querySelectorAll('[data-el-cdc]').forEach((b) => {
      b.addEventListener('click', () => { cdcSel = b.dataset.elCdc; render(mount, opts); });
    });
  }

  return {
    LABS,
    CDC_MODES,
    bin2gray,
    evalComb,
    evalSeqStep,
    evalRamLatency,
    stepApb,
    stop,
    render
  };
})();
