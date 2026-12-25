window.PM = window.PM || {};
  PM.WaveSim = (function () {
    const SCENARIOS = {
      write_stall: {
        label: '4-Beat INCR Write (w/ Stall)',
        kind: 'WRITE',
        validLbl: 'AW/W/B VAL',
        readyLbl: 'AW/W/B RDY',
        cycles: [
          { t: 0, phase: 'RESET',  valid: 0, ready: 0, last: 0, addr: '—',      beat: '—',   data: 'RST',     resp: '—',    status: 'normal', note: 'T0 (ARESETn=0→1): All *VALID signals held LOW during reset. First legal *VALID edge is T1.' },
          { t: 1, phase: 'AW',     valid: 1, ready: 1, last: 0, addr: '0x1000', beat: 'AW',  data: 'LEN=3',   resp: 'INCR', status: 'xfer',   note: 'T1 (AWVALID && AWREADY): Write Address accepted — 4 beats × 4B (16B) starting at 0x1000, ID=3.' },
          { t: 2, phase: 'W',      valid: 1, ready: 1, last: 0, addr: '0x1000', beat: '0/3', data: '0xA0',    resp: 'F',    status: 'xfer',   note: 'T2 (WVALID && WREADY): Beat 0 transferred to 0x1000 (WSTRB=4’b1111).' },
          { t: 3, phase: 'STALL',  valid: 1, ready: 0, last: 0, addr: '0x1004', beat: '1/3', data: '0xB1',    resp: 'F',    status: 'stall',  note: 'T3 (STALL — WREADY=0): Slave not ready! Manager MUST keep WVALID=1 and WDATA=0xB1 strictly stable.' },
          { t: 4, phase: 'W',      valid: 1, ready: 1, last: 0, addr: '0x1004', beat: '1/3', data: '0xB1',    resp: 'F',    status: 'xfer',   note: 'T4 (WVALID && WREADY): Beat 1 transferred to 0x1004 after stall releases.' },
          { t: 5, phase: 'W',      valid: 1, ready: 1, last: 0, addr: '0x1008', beat: '2/3', data: '0xC2',    resp: 'F',    status: 'xfer',   note: 'T5 (WVALID && WREADY): Beat 2 transferred to 0x1008.' },
          { t: 6, phase: 'WLAST',  valid: 1, ready: 1, last: 1, addr: '0x100C', beat: '3/3', data: '0xD3',    resp: 'F',    status: 'xfer',   note: 'T6 (WVALID && WREADY && WLAST): Final Beat 3 written to 0x100C. Subordinate can now issue BVALID.' },
          { t: 7, phase: 'B-WAIT', valid: 1, ready: 0, last: 0, addr: 'ID=3',   beat: 'B',   data: 'BID=3',   resp: 'OKAY', status: 'stall',  note: 'T7 (BVALID=1, BREADY=0): Subordinate holds BVALID & BRESP=OKAY steady until Manager accepts.' },
          { t: 8, phase: 'B',      valid: 1, ready: 1, last: 0, addr: 'ID=3',   beat: 'B',   data: 'BID=3',   resp: 'OKAY', status: 'xfer',   note: 'T8 (BVALID && BREADY): Write response OKAY accepted — exactly 1 B response for the entire burst!' },
          { t: 9, phase: 'DONE',   valid: 0, ready: 1, last: 0, addr: '—',      beat: '—',   data: 'IDLE',    resp: 'OKAY', status: 'done',   note: 'T9 (IDLE): All 4 beats written and acknowledged. Channel ready for next transaction.' }
        ]
      },
      read_stall: {
        label: '4-Beat INCR Read (w/ RREADY Stall)',
        kind: 'READ',
        validLbl: 'AR/R VALID',
        readyLbl: 'AR/R READY',
        cycles: [
          { t: 0, phase: 'RESET',  valid: 0, ready: 0, last: 0, addr: '—',      beat: '—',   data: 'RST',     resp: '—',    status: 'normal', note: 'T0: ARESETn deasserted cleanly; ARVALID and RVALID remain LOW.' },
          { t: 1, phase: 'AR',     valid: 1, ready: 1, last: 0, addr: '0x2000', beat: 'AR',  data: 'LEN=3',   resp: 'INCR', status: 'xfer',   note: 'T1 (ARVALID && ARREADY): Read burst accepted — 4 beats × 4B from 0x2000, ID=1.' },
          { t: 2, phase: 'WAIT',   valid: 0, ready: 1, last: 0, addr: '0x2000', beat: '—',   data: 'MEM LAT', resp: '—',    status: 'normal', note: 'T2: Subordinate fetches data from SRAM/DRAM (RVALID=0). RREADY=1 pre-asserted (legal).' },
          { t: 3, phase: 'R',      valid: 1, ready: 1, last: 0, addr: '0x2000', beat: '0/3', data: '0x11',    resp: 'OKAY', status: 'xfer',   note: 'T3 (RVALID && RREADY): Beat 0 read from 0x2000 with per-beat RRESP=OKAY.' },
          { t: 4, phase: 'STALL',  valid: 1, ready: 0, last: 0, addr: '0x2004', beat: '1/3', data: '0x22',    resp: 'OKAY', status: 'stall',  note: 'T4 (STALL — RREADY=0): Manager backpressure! Subordinate holds RVALID=1, RDATA=0x22, RRESP steady.' },
          { t: 5, phase: 'R',      valid: 1, ready: 1, last: 0, addr: '0x2004', beat: '1/3', data: '0x22',    resp: 'OKAY', status: 'xfer',   note: 'T5 (RVALID && RREADY): Beat 1 read from 0x2004 once RREADY resumes.' },
          { t: 6, phase: 'R',      valid: 1, ready: 1, last: 0, addr: '0x2008', beat: '2/3', data: '0x33',    resp: 'OKAY', status: 'xfer',   note: 'T6 (RVALID && RREADY): Beat 2 read from 0x2008.' },
          { t: 7, phase: 'RLAST',  valid: 1, ready: 1, last: 1, addr: '0x200C', beat: '3/3', data: '0x44',    resp: 'OKAY', status: 'xfer',   note: 'T7 (RVALID && RREADY && RLAST): Final Beat 3 from 0x200C completes the read burst.' },
          { t: 8, phase: 'DONE',   valid: 0, ready: 1, last: 0, addr: '—',      beat: '—',   data: 'IDLE',    resp: 'OKAY', status: 'done',   note: 'T8 (IDLE): All 4 beats received; RLAST observed on exact beat index 3.' }
        ]
      },
      wrap4_cache: {
        label: 'WRAP4 Cache-Line Fill (0x1008)',
        kind: 'READ',
        validLbl: 'AR/R VALID',
        readyLbl: 'AR/R READY',
        cycles: [
          { t: 0, phase: 'RESET',  valid: 0, ready: 0, last: 0, addr: '—',      beat: '—',   data: 'RST',     resp: '—',    status: 'normal', note: 'T0: Idle after reset. Wrap boundary = 4 beats × 4B = 16B (0x1000..0x100F).' },
          { t: 1, phase: 'AR',     valid: 1, ready: 1, last: 0, addr: '0x1008', beat: 'AR',  data: 'WRAP4',   resp: '16B',  status: 'xfer',   note: 'T1 (ARVALID && ARREADY): CPU cache miss requests critical word 0x1008 first (aligned to 4B).' },
          { t: 2, phase: 'R',      valid: 1, ready: 1, last: 0, addr: '0x1008', beat: '0/3', data: 'WORD2',   resp: 'OKAY', status: 'xfer',   note: 'T2: Beat 0 returns critical word 0x1008 first — CPU pipeline unblocks immediately!' },
          { t: 3, phase: 'R',      valid: 1, ready: 1, last: 0, addr: '0x100C', beat: '1/3', data: 'WORD3',   resp: 'OKAY', status: 'xfer',   note: 'T3: Beat 1 returns 0x100C (reaches upper wrap boundary 0x1010).' },
          { t: 4, phase: 'WRAP',   valid: 1, ready: 1, last: 0, addr: '0x1000', beat: '2/3', data: 'WORD0',   resp: 'OKAY', status: 'xfer',   note: 'T4 (WRAP!): Address wraps automatically back down to 0x1000 (lower 16B boundary).' },
          { t: 5, phase: 'RLAST',  valid: 1, ready: 1, last: 1, addr: '0x1004', beat: '3/3', data: 'WORD1',   resp: 'OKAY', status: 'xfer',   note: 'T5 (RLAST): Beat 3 returns 0x1004 completing the full 16-byte cache line.' },
          { t: 6, phase: 'DONE',   valid: 0, ready: 1, last: 0, addr: '—',      beat: '—',   data: 'IDLE',    resp: 'OKAY', status: 'done',   note: 'T6 (IDLE): Entire 16B cache line [0x1000..0x100F] populated with zero wasted cycles.' }
        ]
      },
      w_before_aw: {
        label: 'Early W-Before-AW + SLVERR',
        kind: 'WRITE',
        validLbl: 'AW/W/B VAL',
        readyLbl: 'AW/W/B RDY',
        cycles: [
          { t: 0, phase: 'RESET',  valid: 0, ready: 0, last: 0, addr: '—',      beat: '—',   data: 'RST',     resp: '—',    status: 'normal', note: 'T0: Idle. Demonstrates legal AXI4 W-before-AW arrival and mandatory no-early-BVALID rule.' },
          { t: 1, phase: 'W-EARLY',valid: 1, ready: 1, last: 0, addr: 'NO-AW',  beat: '0/1', data: '0xE0',    resp: 'F',    status: 'xfer',   note: 'T1 (Legal Early W): Beat 0 arrives BEFORE AWVALID. Slave buffers W data safely.' },
          { t: 2, phase: 'WLAST',  valid: 1, ready: 1, last: 1, addr: 'NO-AW',  beat: '1/1', data: '0xF1',    resp: 'F',    status: 'xfer',   note: 'T2 (WLAST received, NO AW yet): Slave MUST keep BVALID=0 until AW handshake completes!' },
          { t: 3, phase: 'WAIT-AW',valid: 0, ready: 1, last: 0, addr: 'WAIT',   beat: '—',   data: 'BVALID=0',resp: '—',    status: 'normal', note: 'T3: Spec check — BVALID remains 0 even though WLAST is already buffered.' },
          { t: 4, phase: 'AW',     valid: 1, ready: 1, last: 0, addr: '0xDEAD', beat: 'AW',  data: 'ID=7',    resp: 'RO!',  status: 'xfer',   note: 'T4 (AWVALID && AWREADY): Write targets a Read-Only register (0xDEAD), triggering SLVERR.' },
          { t: 5, phase: 'B-WAIT', valid: 1, ready: 0, last: 0, addr: 'ID=7',   beat: 'B',   data: 'BID=7',   resp: 'SLVERR',status: 'stall', note: 'T5 (BVALID=1, BREADY=0): Both AW and WLAST finished — Slave raises BVALID with SLVERR (2’b10).' },
          { t: 6, phase: 'B',      valid: 1, ready: 1, last: 0, addr: 'ID=7',   beat: 'B',   data: 'BID=7',   resp: 'SLVERR',status: 'xfer',   note: 'T6 (BVALID && BREADY): Manager receives SLVERR and raises bus-fault / status flag.' },
          { t: 7, phase: 'DONE',   valid: 0, ready: 1, last: 0, addr: '—',      beat: '—',   data: 'IDLE',    resp: 'SLVERR',status: 'done',   note: 'T7 (IDLE): Clean AXI4 error completion with zero protocol violation or deadlock.' }
        ]
      },
      ahb_lite_wait: {
        label: 'AHB-Lite Pipelined Read (w/ HREADY Wait)',
        kind: 'READ',
        validLbl: 'HTRANS/SEL',
        readyLbl: 'HREADY',
        cycles: [
          { t: 0, phase: 'IDLE',   valid: 0, ready: 1, last: 0, addr: '—',      beat: '—',   data: 'IDLE',    resp: 'OKAY', status: 'normal', note: 'T0: HTRANS=IDLE, HREADY=1. Subordinate ready to accept pipelined Address Phase.' },
          { t: 1, phase: 'ADDR-0', valid: 1, ready: 1, last: 0, addr: '0x4000', beat: 'NSEQ',data: 'A0:0x40', resp: 'OKAY', status: 'xfer',   note: 'T1 (NONSEQ @ 0x4000): Address Phase for Beat 0 sampled at posedge HCLK.' },
          { t: 2, phase: 'D0/A1',  valid: 1, ready: 0, last: 0, addr: '0x4004', beat: 'SEQ', data: 'D0 WAIT', resp: 'OKAY', status: 'stall',  note: 'T2 (HREADY=0 Wait State): Beat 0 Data stalls! Manager MUST keep Beat 1 Address/Control (0x4004) stable.' },
          { t: 3, phase: 'D0/A1',  valid: 1, ready: 1, last: 0, addr: '0x4004', beat: 'SEQ', data: 'D0=0xAA', resp: 'OKAY', status: 'xfer',   note: 'T3 (HREADY=1): Beat 0 Data (0xAA) completes AND Beat 1 Address (0x4004) advances simultaneously!' },
          { t: 4, phase: 'DATA-1', valid: 0, ready: 1, last: 1, addr: '—',      beat: 'LAST',data: 'D1=0xBB', resp: 'OKAY', status: 'xfer',   note: 'T4: Beat 1 Data (0xBB) completes with HRESP=OKAY while bus returns to IDLE.' },
          { t: 5, phase: 'DONE',   valid: 0, ready: 1, last: 0, addr: '—',      beat: '—',   data: 'IDLE',    resp: 'OKAY', status: 'done',   note: 'T5: AHB-Lite pipelined 2-beat burst complete.' }
        ]
      },
      apb4_setup_stall: {
        label: 'APB4 Write: SETUP → ACCESS (PREADY Stall)',
        kind: 'WRITE',
        validLbl: 'PSEL/EN',
        readyLbl: 'PREADY',
        cycles: [
          { t: 0, phase: 'IDLE',   valid: 0, ready: 1, last: 0, addr: '—',      beat: '—',   data: 'IDLE',    resp: '—',    status: 'normal', note: 'T0: PSEL=0, PENABLE=0. APB4 bus is idle.' },
          { t: 1, phase: 'SETUP',  valid: 1, ready: 0, last: 0, addr: '0x0010', beat: 'SET', data: '0x1234',  resp: 'WR',   status: 'normal', note: 'T1 (SETUP): PSEL=1, PENABLE=0. PADDR/PWRITE/PWDATA presented for exactly 1 cycle.' },
          { t: 2, phase: 'ACCESS', valid: 1, ready: 0, last: 0, addr: '0x0010', beat: 'ACC', data: '0x1234',  resp: 'WAIT', status: 'stall',  note: 'T2 (ACCESS Stall): PENABLE=1, PREADY=0. All address, write, and data signals stay frozen!' },
          { t: 3, phase: 'ACCESS', valid: 1, ready: 1, last: 1, addr: '0x0010', beat: 'ACC', data: '0x1234',  resp: 'OKAY', status: 'xfer',   note: 'T3 (TRANSFER!): PSEL=1 && PENABLE=1 && PREADY=1. Register write latched cleanly with PSLVERR=0.' },
          { t: 4, phase: 'IDLE',   valid: 0, ready: 1, last: 0, addr: '—',      beat: '—',   data: 'DONE',    resp: 'OKAY', status: 'done',   note: 'T4: PENABLE drops to 0 (and PSEL=0 if no back-to-back transfer follows).' }
        ]
      }
    };

    function buildWaveSvg(sc, curIdx, manualStall) {
      const escW = (v) => (PM.Sec && PM.Sec.escXml ? PM.Sec.escXml(v) : String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));
      const n = sc.cycles.length;
      const cw = 68;
      const padL = 104;
      const W = padL + n * cw + 20;
      const yClk = 42, yVal = 84, yRdy = 124, yLast = 164;

      // Grid lines + cycle numbers
      let grid = '';
      for (let i = 0; i < n; i++) {
        const x = padL + i * cw;
        grid += `<line x1="${x}" y1="18" x2="${x}" y2="218" stroke="rgba(148,163,184,0.18)" stroke-dasharray="3 3"/>`;
        grid += `<text x="${x + cw / 2}" y="230" fill="${i === curIdx ? '#38bdf8' : '#6e83a6'}" font-size="10" font-family="monospace" font-weight="${i === curIdx ? '800' : '600'}" text-anchor="middle">T${i}</text>`;
      }

      // Active cursor highlight column
      const cx = padL + curIdx * cw;
      const cursor = `<rect x="${cx}" y="16" width="${cw}" height="202" rx="4" fill="${manualStall ? 'rgba(251,113,133,0.14)' : 'rgba(56,189,248,0.12)'}" stroke="${manualStall ? '#fb7185' : '#38bdf8'}" stroke-width="1.6"/>`;

      // Square-wave builder (drawn brightly up to curIdx, faintly after)
      const makeWave = (getter, baseY, color, activeOnly) => {
        let pts = [];
        let fPts = [];
        const hi = baseY - 22;
        for (let i = 0; i < n; i++) {
          const val = getter(i);
          const y = val ? hi : baseY;
          const x0 = padL + i * cw;
          const x1 = x0 + cw;
          if (i <= curIdx) {
            pts.push(`${x0},${y}`, `${x1},${y}`);
          } else {
            if (!activeOnly) fPts.push(`${x0},${y}`, `${x1},${y}`);
          }
        }
        const faint = fPts.length ? `<polyline fill="none" stroke="${color}" stroke-opacity="0.2" stroke-width="1.6" stroke-dasharray="4 3" points="${fPts.join(' ')}"/>` : '';
        const solid = pts.length ? `<polyline fill="none" stroke="${color}" stroke-width="2.5" points="${pts.join(' ')}"/>` : '';
        return faint + solid;
      };

      // ACLK wave
      let clkPts = [];
      for (let i = 0; i < n; i++) {
        const x0 = padL + i * cw;
        clkPts.push(`${x0},${yClk}`, `${x0},${yClk - 22}`, `${x0 + cw / 2},${yClk - 22}`, `${x0 + cw / 2},${yClk}`, `${x0 + cw},${yClk}`);
      }
      const clkSvg = `<polyline fill="none" stroke="currentColor" stroke-width="2" stroke-opacity="0.85" points="${clkPts.join(' ')}"/>`;

      const valWave = makeWave((i) => sc.cycles[i].valid, yVal, '#38bdf8', false);
      const rdyWave = makeWave((i) => (i === curIdx && manualStall ? 0 : sc.cycles[i].ready), yRdy, '#34d399', false);
      const lstWave = makeWave((i) => sc.cycles[i].last, yLast, '#a78bfa', false);

      // Data / phase boxes + transfer dots
      let boxes = '';
      for (let i = 0; i < n; i++) {
        const c = sc.cycles[i];
        const effRdy = (i === curIdx && manualStall) ? 0 : c.ready;
        const xfer = c.valid && effRdy;
        const stall = c.valid && !effRdy;
        const x = padL + i * cw + 3;
        const bw = cw - 6;
        const shown = i <= curIdx;
        const strokeCol = !shown ? 'rgba(148,163,184,0.25)' : xfer ? '#34d399' : stall ? '#fb7185' : '#fbbf24';
        const fillCol = !shown ? 'rgba(148,163,184,0.04)' : xfer ? 'rgba(52,211,153,0.18)' : stall ? 'rgba(251,113,133,0.18)' : 'rgba(251,191,36,0.12)';
        const txtCol = !shown ? '#6e83a6' : xfer ? '#34d399' : stall ? '#fb7185' : '#fbbf24';
        boxes += `<rect x="${x}" y="182" width="${bw}" height="28" rx="4" fill="${fillCol}" stroke="${strokeCol}" stroke-width="${i === curIdx ? '2' : '1.2'}"/>`;
        boxes += `<text x="${x + bw / 2}" y="200" fill="${txtCol}" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">${shown ? escW(c.data) : '·'}</text>`;
        if (shown && xfer) {
          boxes += `<circle cx="${padL + i * cw + cw / 2}" cy="${yVal - 22}" r="3.5" fill="#34d399"/>`;
          boxes += `<circle cx="${padL + i * cw + cw / 2}" cy="${yRdy - 22}" r="3.5" fill="#34d399"/>`;
          boxes += `<text x="${padL + i * cw + cw / 2}" y="12" fill="#34d399" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">✓</text>`;
        } else if (shown && stall) {
          boxes += `<text x="${padL + i * cw + cw / 2}" y="12" fill="#fb7185" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">WAIT</text>`;
        }
      }

      return `
        <svg viewBox="0 0 ${W} 238" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interactive AXI4 Timing Waveform">
          ${grid}
          ${cursor}
          <text x="10" y="${yClk - 6}" fill="currentColor" font-size="11" font-family="monospace" font-weight="700">ACLK</text>
          <text x="10" y="${yVal - 6}" fill="#38bdf8" font-size="10.5" font-family="monospace" font-weight="700">${escW(sc.validLbl)}</text>
          <text x="10" y="${yRdy - 6}" fill="#34d399" font-size="10.5" font-family="monospace" font-weight="700">${escW(sc.readyLbl)}</text>
          <text x="10" y="${yLast - 6}" fill="#a78bfa" font-size="11" font-family="monospace" font-weight="700">${sc.kind === 'READ' ? 'RLAST' : 'WLAST'}</text>
          <text x="10" y="200" fill="#fbbf24" font-size="10.5" font-family="monospace" font-weight="700">DATA/CMD</text>
          ${clkSvg}
          ${valWave}
          ${rdyWave}
          ${lstWave}
          ${boxes}
        </svg>
      `;
    }

    return { SCENARIOS, buildWaveSvg };
  })();

