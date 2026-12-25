window.PM = window.PM || {};
  PM.VlogLab = (function () {
    function buildClockWaveSvg(tracks, curIdx, label) {
      const escV = (v) => (PM.Sec && PM.Sec.escXml) ? PM.Sec.escXml(v) : String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const n = tracks[0].vals.length;
      const cw = 72;
      const padL = 104;
      const rowH = 42;
      const topY = 26;
      const W = padL + n * cw + 20;
      const H = topY + tracks.length * rowH + 26;

      let grid = '';
      for (let i = 0; i < n; i++) {
        const x = padL + i * cw;
        grid += `<line x1="${x}" y1="14" x2="${x}" y2="${H - 22}" stroke="rgba(148,163,184,0.18)" stroke-dasharray="3 3"/>`;
        grid += `<text x="${x + cw / 2}" y="${H - 7}" fill="${i === curIdx ? '#38bdf8' : '#6e83a6'}" font-size="10" font-family="monospace" font-weight="${i === curIdx ? '800' : '600'}" text-anchor="middle">T${i}</text>`;
      }

      const cx = padL + curIdx * cw;
      const cursor = `<rect x="${cx}" y="12" width="${cw}" height="${H - 34}" rx="4" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" stroke-width="1.6"/>`;

      let rowsSvg = '';
      tracks.forEach((tr, ri) => {
        const baseY = topY + ri * rowH + 26;
        rowsSvg += `<text x="10" y="${baseY - 7}" fill="${escV(tr.color)}" font-size="10.5" font-family="monospace" font-weight="800">${escV(tr.name)}</text>`;
        if (tr.kind === 'clk') {
          let pts = [];
          for (let i = 0; i < n; i++) {
            const x0 = padL + i * cw;
            pts.push(`${x0},${baseY}`, `${x0},${baseY - 22}`, `${x0 + cw / 2},${baseY - 22}`, `${x0 + cw / 2},${baseY}`, `${x0 + cw},${baseY}`);
          }
          rowsSvg += `<polyline fill="none" stroke="${tr.color}" stroke-width="2.1" points="${pts.join(' ')}"/>`;
        } else if (tr.kind === 'bus') {
          for (let i = 0; i < n; i++) {
            const x = padL + i * cw + 3;
            const bw = cw - 6;
            const shown = i <= curIdx;
            const isBad = tr.badIdx && tr.badIdx.includes(i);
            const col = !shown ? 'rgba(148,163,184,0.22)' : isBad ? '#fb7185' : tr.color;
            const fill = !shown ? 'rgba(148,163,184,0.05)' : isBad ? 'rgba(251,113,133,0.18)' : 'rgba(56,189,248,0.12)';
            rowsSvg += `<rect x="${x}" y="${baseY - 23}" width="${bw}" height="24" rx="4" fill="${fill}" stroke="${col}" stroke-width="${i === curIdx ? '2' : '1.2'}"/>`;
            rowsSvg += `<text x="${x + bw / 2}" y="${baseY - 7}" fill="${shown ? (isBad ? '#fb7185' : escV(tr.color)) : '#6e83a6'}" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">${shown ? escV(tr.vals[i]) : '·'}</text>`;
          }
        } else {
          // 1-bit digital wave
          let solid = [];
          let faint = [];
          const hi = baseY - 22;
          for (let i = 0; i < n; i++) {
            const y = tr.vals[i] ? hi : baseY;
            const x0 = padL + i * cw;
            const x1 = x0 + cw;
            if (i <= curIdx) solid.push(`${x0},${y}`, `${x1},${y}`);
            else faint.push(`${x0},${y}`, `${x1},${y}`);
          }
          if (faint.length) rowsSvg += `<polyline fill="none" stroke="${tr.color}" stroke-opacity="0.22" stroke-width="1.6" stroke-dasharray="4 3" points="${faint.join(' ')}"/>`;
          if (solid.length) rowsSvg += `<polyline fill="none" stroke="${tr.color}" stroke-width="2.5" points="${solid.join(' ')}"/>`;
        }
      });

      return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escV(label)}">${grid}${cursor}${rowsSvg}</svg>`;
    }

    const LABS = [
      {
        id: 'nba_shift',
        tab: 'Blocking = vs <=',
        title: 'Shift Register: Blocking (=) Race vs Non-Blocking (<=)',
        shortDesc: 'Click T0 → T5 to watch how blocking (=) collapses a 2-FF shift register into 1 FF, while non-blocking (<=) shifts cleanly one clock per flip-flop!',
        buggyLabel: 'BUGGY (=) — Collapses to 1 FF!',
        fixedLabel: 'FIXED (<=) — True 2-FF Shift!',
        buggyCode: `// ❌ BUGGY: Blocking (=) inside posedge clk
always @(posedge clk) begin
  q1 = d;   // Updates q1 IMMEDIATELY!
  q2 = q1;  // Reads NEW q1 (= d) on SAME clock!
end`,
        fixedCode: `// ✅ FIXED: Non-blocking (<=) inside posedge clk
always @(posedge clk) begin
  q1 <= d;   // Schedules q1 = old d
  q2 <= q1;  // Reads OLD q1 -> true 2-FF shift ✓
end`,
        notesBuggy: [
          'T0: Initial state d=0, q1=0, q2=0.',
          'T1: d rises to 1. On posedge clk, q1=1 IMMEDIATELY, then q2=q1 grabs 1 on the SAME edge!',
          'T2: d drops back to 0. Both q1 and q2 instantly become 0 together — 1 stage vanished!',
          'T3: d=1 again -> both q1 and q2 jump together with zero 1-cycle delay.',
          'T4: d=0 -> both collapse to 0 again.',
          'T5: Blocking (=) broke pipeline timing completely.'
        ],
        notesFixed: [
          'T0: Initial state d=0, q1=0, q2=0.',
          'T1: d=1 sampled on posedge clk -> q1 becomes 1, q2 stays 0 (reads old q1)!',
          'T2: d=0 -> q1 becomes 0, q2 shifts in old q1 = 1! Exact 1-cycle pipeline delay ✓',
          'T3: d=1 -> q1 becomes 1, q2 becomes 0.',
          'T4: d=0 -> q1 becomes 0, q2 becomes 1.',
          'T5: Both return to 0. Deterministic in simulation AND synthesis!'
        ],
        tracksBuggy: [
          { name: 'clk',  kind: 'clk', color: '#e2e8f0', vals: [0,1,0,1,0,1] },
          { name: 'd',    kind: 'bit', color: '#38bdf8', vals: [0,1,0,1,0,0] },
          { name: 'q1',   kind: 'bit', color: '#fbbf24', vals: [0,1,0,1,0,0] },
          { name: 'q2',   kind: 'bit', color: '#fb7185', vals: [0,1,0,1,0,0] }
        ],
        tracksFixed: [
          { name: 'clk',  kind: 'clk', color: '#e2e8f0', vals: [0,1,0,1,0,1] },
          { name: 'd',    kind: 'bit', color: '#38bdf8', vals: [0,1,0,1,0,0] },
          { name: 'q1',   kind: 'bit', color: '#fbbf24', vals: [0,1,0,1,0,0] },
          { name: 'q2',   kind: 'bit', color: '#34d399', vals: [0,0,1,0,1,0] }
        ]
      },
      {
        id: 'sync_async_rst',
        tab: 'Sync vs Async Reset',
        title: 'Asynchronous Reset vs Synchronous Reset Timing',
        shortDesc: 'See the exact difference when rst_n drops between two clock edges: Async clears q immediately; Sync waits for the next posedge clk.',
        buggyLabel: 'SYNC RESET — Waits for posedge clk',
        fixedLabel: 'ASYNC RESET — Clears immediately',
        buggyCode: `// Synchronous reset (glitch-immune between edges)
always @(posedge clk) begin
  if (!rst_n) q <= 1'b0; // Only sampled on posedge clk
  else        q <= d;
end`,
        fixedCode: `// Async-assert reset (clears even if clk stops!)
always @(posedge clk or negedge rst_n) begin
  if (!rst_n) q <= 1'b0; // Immediate clear on rst_n=0
  else        q <= d;
end`,
        notesBuggy: [
          'T0: rst_n=1, d=1, q_syn=0 before first rising clock edge.',
          'T1: posedge clk samples d=1 -> q_syn becomes 1.',
          'T2: rst_n drops to 0 BETWEEN clock edges! Sync reset ignores it — q_syn stays 1!',
          'T3: posedge clk arrives with rst_n=0 -> q_syn clears to 0 now.',
          'T4: rst_n releases to 1 (no rising edge yet) -> q_syn waits at 0.',
          'T5: posedge clk arrives with rst_n=1, d=1 -> q_syn captures 1 again.'
        ],
        notesFixed: [
          'T0: rst_n=1, d=1, q_asy=0.',
          'T1: posedge clk captures d=1 -> q_asy=1.',
          'T2: rst_n drops to 0 -> q_asy clears IMMEDIATELY (even if clk stopped)!',
          'T3: rst_n held LOW -> q_asy stays safely at 0.',
          'T4: rst_n releases to 1 (use Reset Bridge!) -> q_asy holds 0 until clock edge.',
          'T5: posedge clk arrives -> q_asy captures d=1 cleanly.'
        ],
        tracksBuggy: [
          { name: 'clk',   kind: 'clk', color: '#e2e8f0', vals: [0,1,0,1,0,1] },
          { name: 'rst_n', kind: 'bit', color: '#fbbf24', vals: [1,1,0,0,1,1] },
          { name: 'd',     kind: 'bit', color: '#38bdf8', vals: [1,1,1,1,1,1] },
          { name: 'q_syn', kind: 'bit', color: '#a78bfa', vals: [0,1,1,0,0,1] }
        ],
        tracksFixed: [
          { name: 'clk',   kind: 'clk', color: '#e2e8f0', vals: [0,1,0,1,0,1] },
          { name: 'rst_n', kind: 'bit', color: '#fbbf24', vals: [1,1,0,0,1,1] },
          { name: 'd',     kind: 'bit', color: '#38bdf8', vals: [1,1,1,1,1,1] },
          { name: 'q_asy', kind: 'bit', color: '#34d399', vals: [0,1,0,0,0,1] }
        ]
      },
      {
        id: 'latch_bug',
        tab: 'Latch Bug vs Fix',
        title: 'Unintended Latch Inference vs Clean Default Assignment',
        shortDesc: 'Watch what happens to y when en=0: missing else forces hardware to remember the old value (creating an accidental level-sensitive latch!).',
        buggyLabel: 'BUGGY — Infers unwanted Latch!',
        fixedLabel: 'FIXED — Pure Combinational Mux ✓',
        buggyCode: `// ❌ BUGGY: Missing 'else' branch infers a LATCH!
always @(*) begin
  if (en) y = a;
  // When en==0, y must HOLD old value -> LATCH!
end`,
        fixedCode: `// ✅ FIXED: Default assignment removes latch!
always @(*) begin
  y = 4'h0;      // Default value for EVERY path
  if (en) y = a; // Pure combinational AND/MUX ✓
end`,
        notesBuggy: [
          'T0: en=0, a=0x3 -> y holds unknown/old state (0x0).',
          'T1: en=1, a=0xA -> y passes 0xA through transparently.',
          'T2: en=0, a=0x5 -> y STAYS STUCK at 0xA! Hardware inferred a latch.',
          'T3: en=0, a=0x9 -> y STILL frozen at 0xA!',
          'T4: en=1, a=0x7 -> y updates to 0x7.',
          'T5: en=0 -> freezes again! Lint & STA flag unintended latch.'
        ],
        notesFixed: [
          'T0: en=0 -> default assigns y=0x0 cleanly (no memory!).',
          'T1: en=1, a=0xA -> y=0xA.',
          'T2: en=0, a=0x5 -> y immediately returns to default 0x0 ✓',
          'T3: en=0, a=0x9 -> y stays 0x0 cleanly.',
          'T4: en=1, a=0x7 -> y=0x7.',
          'T5: en=0 -> y=0x0. Zero latches, clean synthesis!'
        ],
        tracksBuggy: [
          { name: 'en',    kind: 'bit', color: '#fbbf24', vals: [0,1,0,0,1,0] },
          { name: 'a',     kind: 'bus', color: '#38bdf8', vals: ['0x3','0xA','0x5','0x9','0x7','0x2'] },
          { name: 'y_bad', kind: 'bus', color: '#fb7185', vals: ['OLD','0xA','HOLD','HOLD','0x7','HOLD'], badIdx: [2,3,5] }
        ],
        tracksFixed: [
          { name: 'en',    kind: 'bit', color: '#fbbf24', vals: [0,1,0,0,1,0] },
          { name: 'a',     kind: 'bus', color: '#38bdf8', vals: ['0x3','0xA','0x5','0x9','0x7','0x2'] },
          { name: 'y_ok',  kind: 'bus', color: '#34d399', vals: ['0x0','0xA','0x0','0x0','0x7','0x0'] }
        ]
      },
      {
        id: 'edge_detect',
        tab: 'Edge Detector',
        title: 'Rising & Falling Edge Detector (1-Cycle Pulse Generator)',
        shortDesc: 'One of the most asked Verilog interview circuits! Delay sig by 1 flip-flop (sig_d), then compare sig and sig_d to catch exact rising/falling edges.',
        buggyLabel: 'RISE PULSE (sig & ~sig_d)',
        fixedLabel: 'FALL PULSE (~sig & sig_d)',
        buggyCode: `// Rising-edge detector (1-cycle pulse on 0->1)
always @(posedge clk or negedge rst_n) begin
  if (!rst_n) sig_d <= 1'b0;
  else        sig_d <= sig;
end
assign rise_pulse = sig & ~sig_d; // HIGH for 1 clk!`,
        fixedCode: `// Falling-edge detector (1-cycle pulse on 1->0)
always @(posedge clk or negedge rst_n) begin
  if (!rst_n) sig_d <= 1'b0;
  else        sig_d <= sig;
end
assign fall_pulse = ~sig & sig_d; // HIGH for 1 clk!`,
        notesBuggy: [
          'T0: sig=0, sig_d=0 -> rise_pulse=0.',
          'T1: sig jumps 0->1 while sig_d is still 0 -> rise_pulse = 1! (Caught rising edge)',
          'T2: sig=1, sig_d updates to 1 -> rise_pulse drops to 0.',
          'T3: sig stays 1, sig_d=1 -> rise_pulse=0.',
          'T4: sig falls 1->0, sig_d=1 -> rise_pulse=0.',
          'T5: Clean single-cycle rising-edge pulse completed!'
        ],
        notesFixed: [
          'T0: sig=0, sig_d=0 -> fall_pulse=0.',
          'T1: sig=1, sig_d=0 -> fall_pulse=0.',
          'T2: sig=1, sig_d=1 -> fall_pulse=0.',
          'T3: sig=1, sig_d=1 -> fall_pulse=0.',
          'T4: sig drops 1->0 while sig_d is still 1 -> fall_pulse = 1! (Caught falling edge)',
          'T5: sig_d updates to 0 -> fall_pulse returns to 0.'
        ],
        tracksBuggy: [
          { name: 'clk',   kind: 'clk', color: '#e2e8f0', vals: [0,1,0,1,0,1] },
          { name: 'sig',   kind: 'bit', color: '#38bdf8', vals: [0,1,1,1,0,0] },
          { name: 'sig_d', kind: 'bit', color: '#fbbf24', vals: [0,0,1,1,1,0] },
          { name: 'rise',  kind: 'bit', color: '#34d399', vals: [0,1,0,0,0,0] }
        ],
        tracksFixed: [
          { name: 'clk',   kind: 'clk', color: '#e2e8f0', vals: [0,1,0,1,0,1] },
          { name: 'sig',   kind: 'bit', color: '#38bdf8', vals: [0,1,1,1,0,0] },
          { name: 'sig_d', kind: 'bit', color: '#fbbf24', vals: [0,0,1,1,1,0] },
          { name: 'fall',  kind: 'bit', color: '#a78bfa', vals: [0,0,0,0,1,0] }
        ]
      },
      {
        id: 'event_queue',
        tab: '$display vs $strobe',
        title: 'IEEE 1364 Event Queue: Why $display Prints the OLD Value!',
        shortDesc: 'Trace one clock edge across simulation regions: Active evaluates RHS of <=, NBA updates LHS, and Postponed runs $strobe/$monitor.',
        buggyLabel: 'BUGGY LOG — $display prints OLD q!',
        fixedLabel: 'CLEAR LOG — $strobe prints NEW q!',
        buggyCode: `// ❌ Confusing debug log in Active region:
always @(posedge clk) begin
  q <= 4'hA;
  $display("q=%0h", q); // Prints OLD value (e.g. 0)!
end`,
        fixedCode: `// ✅ Accurate end-of-timestep log in Postponed region:
always @(posedge clk) begin
  q <= 4'hA;
  $strobe("q=%0h", q);  // Prints NEW value (A) ✓
end`,
        notesBuggy: [
          'T0 (Active): q starts at 0x0. Testbench evaluates q <= 0xA (schedules NBA).',
          'T1 (Active): $display runs RIGHT NOW — before NBA updates q! Prints q=0!',
          'T2 (Inactive): Processes #0 delays (avoid in RTL).',
          'T3 (NBA): q finally updates from 0x0 -> 0xA.',
          'T4 (Postponed): End of time step — values settled, but $display already ran!'
        ],
        notesFixed: [
          'T0 (Active): q starts at 0x0. RHS of q <= 0xA evaluated.',
          'T1 (Active): $strobe is registered for Postponed region (waits!).',
          'T2 (Inactive): Processes #0 delays if any.',
          'T3 (NBA): q updates cleanly to 0xA.',
          'T4 (Postponed): $strobe prints the true settled value q=A! ✓'
        ],
        tracksBuggy: [
          { name: 'region', kind: 'bus', color: '#38bdf8', vals: ['START','ACTIVE','INACT','NBA','POST'] },
          { name: 'q_val',  kind: 'bus', color: '#fbbf24', vals: ['0x0','0x0','0x0','0xA','0xA'] },
          { name: 'print',  kind: 'bus', color: '#fb7185', vals: ['—','q=0!','—','—','—'], badIdx: [1] }
        ],
        tracksFixed: [
          { name: 'region', kind: 'bus', color: '#38bdf8', vals: ['START','ACTIVE','INACT','NBA','POST'] },
          { name: 'q_val',  kind: 'bus', color: '#fbbf24', vals: ['0x0','0x0','0x0','0xA','0xA'] },
          { name: 'print',  kind: 'bus', color: '#34d399', vals: ['—','wait','wait','wait','q=A ✓'] }
        ]
      }
    ];

    return { LABS, buildClockWaveSvg };
  })();

