window.PM = window.PM || {};
  PM.CdcLab = (function () {
    function escC(v) {
      return (PM.Sec && PM.Sec.escXml) ? PM.Sec.escXml(v) : String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function svgWrap(content, label) {
      return `<svg viewBox="0 0 680 158" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escC(label)}">${content}</svg>`;
    }

    function ffBox(x, y, title, sub, stroke, fill) {
      return `
        <rect x="${x}" y="${y}" width="84" height="58" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
        <polygon points="${x},${y + 44} ${x + 10},${y + 39} ${x + 10},${y + 49}" fill="${stroke}"/>
        <text x="${x + 42}" y="${y + 26}" fill="${stroke}" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">${escC(title)}</text>
        <text x="${x + 42}" y="${y + 44}" fill="#94a3b8" font-size="9" font-family="monospace" text-anchor="middle">${escC(sub)}</text>
      `;
    }

    function domainBg(x, w, label, color) {
      return `
        <rect x="${x}" y="12" width="${w}" height="134" rx="8" fill="none" stroke="${color}" stroke-opacity="0.35" stroke-dasharray="5 4" stroke-width="1.4"/>
        <text x="${x + w / 2}" y="28" fill="${color}" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">${escC(label)}</text>
      `;
    }

    function hazardPill(x, y, text, isOk) {
      const col = isOk ? '#34d399' : '#fb7185';
      const bg = isOk ? 'rgba(52,211,153,0.16)' : 'rgba(251,113,133,0.18)';
      return `
        <rect x="${x}" y="${y}" width="152" height="24" rx="12" fill="${bg}" stroke="${col}" stroke-width="1.4"/>
        <text x="${x + 76}" y="${y + 15.5}" fill="${col}" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">${escC(text)}</text>
      `;
    }

    const ERRORS = [
      {
        id: 'unsync',
        rule: 'CDC-SYNC-01',
        tab: 'Unsync 1-Bit',
        severity: 'CRITICAL',
        title: 'Unsynchronized Single-Bit Clock Crossing',
        shortDesc: 'A signal driven by clk_a is sampled directly by a flip-flop on asynchronous clk_b with zero synchronizer stages.',
        buggySteps: [
          'FF_A updates sig_a on rising edge of clk_a.',
          'sig_a changes right inside clk_b setup/hold window.',
          'FF_B enters metastable intermediate voltage (neither 0 nor 1).',
          'Metastable value fans out, causing random hangs or wrong branch.'
        ],
        fixedSteps: [
          'FF_A registers sig_a cleanly inside clk_a domain.',
          'sync_ff1 samples sig_a — absorbs any metastability.',
          'One full clk_b period passes for FF1 output to settle.',
          'sync_ff2 outputs a clean, stable sig_b_sync to downstream logic.'
        ],
        sgdcTip: 'SGDC: Define both clocks in separate -domain groups (e.g., D_A and D_B). Add (* ASYNC_REG = "TRUE" *) in FPGA RTL to keep sync_ff1 and sync_ff2 placed tightly for maximum MTBF.',
        buggyCode: `// ❌ BUGGY: Direct crossing clk_a -> clk_b (no sync!)
logic flag_a_q;
logic flag_b_q;

always_ff @(posedge clk_a or negedge rst_a_n) begin
  if (!rst_a_n) flag_a_q <= 1'b0;
  else          flag_a_q <= start_event;
end

// VIOLATION CDC-SYNC-01: flag_b_q may go metastable!
always_ff @(posedge clk_b or negedge rst_b_n) begin
  if (!rst_b_n) flag_b_q <= 1'b0;
  else          flag_b_q <= flag_a_q;
end`,
        fixedCode: `// ✅ FIXED: 2-FF Synchronizer inside clk_b domain
(* ASYNC_REG = "TRUE" *) logic sync_ff1_q, sync_ff2_q;
wire flag_b_sync = sync_ff2_q;

always_ff @(posedge clk_b or negedge rst_b_n) begin
  if (!rst_b_n) begin
    sync_ff1_q <= 1'b0;
    sync_ff2_q <= 1'b0;
  end else begin
    sync_ff1_q <= flag_a_q;   // Absorbs metastability
    sync_ff2_q <= sync_ff1_q; // Clean settled output
  end
end`,
        buildSvg: (isFixed) => isFixed
          ? svgWrap(
              domainBg(18, 170, 'DOMAIN A (clk_a)', '#38bdf8') +
              domainBg(248, 412, 'DOMAIN B (clk_b)', '#34d399') +
              ffBox(60, 56, 'FF_A', 'clk_a', '#38bdf8', 'rgba(56,189,248,0.1)') +
              ffBox(286, 56, 'SYNC FF1', 'clk_b', '#34d399', 'rgba(52,211,153,0.12)') +
              ffBox(418, 56, 'SYNC FF2', 'clk_b', '#34d399', 'rgba(52,211,153,0.16)') +
              '<line x1="144" y1="85" x2="286" y2="85" stroke="#34d399" stroke-width="2.5"/>' +
              '<line x1="370" y1="85" x2="418" y2="85" stroke="#34d399" stroke-width="2.5"/>' +
              '<line x1="502" y1="85" x2="625" y2="85" stroke="#34d399" stroke-width="2.5"/>' +
              '<text x="564" y="76" fill="#34d399" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">flag_b_sync</text>' +
              hazardPill(318, 120, '2-FF SYNC: SAFE ✓', true),
              'Fixed 2-FF Synchronizer'
            )
          : svgWrap(
              domainBg(18, 220, 'DOMAIN A (clk_a)', '#38bdf8') +
              domainBg(338, 322, 'DOMAIN B (clk_b)', '#fb7185') +
              ffBox(86, 56, 'FF_A', 'clk_a', '#38bdf8', 'rgba(56,189,248,0.1)') +
              ffBox(420, 56, 'FF_B', 'clk_b', '#fb7185', 'rgba(251,113,133,0.14)') +
              '<line x1="170" y1="85" x2="420" y2="85" stroke="#fb7185" stroke-width="2.5" stroke-dasharray="6 4"/>' +
              '<text x="290" y="75" fill="#fb7185" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">NO SYNC!</text>' +
              '<line x1="504" y1="85" x2="625" y2="85" stroke="#fb7185" stroke-width="2.5"/>' +
              hazardPill(214, 120, '⚡ METASTABLE!', false),
              'Buggy unsynchronized crossing'
            )
      },
      {
        id: 'combo_before_ff1',
        rule: 'CDC-GLITCH-01',
        tab: 'Glitch Before FF1',
        severity: 'CRITICAL',
        title: 'Combinational Logic Before Synchronizer FF1',
        shortDesc: 'Placing AND/OR/MUX gates between the source FF and sync FF1 sends narrow glitches across the clock boundary, collapsing MTBF.',
        buggySteps: [
          'Two clk_a signals (en_q and ready_q) feed an AND gate.',
          'Tiny wire delay skew creates a 100ps glitch spike on comb_out.',
          'clk_b sync_ff1 samples right on the false glitch spike.',
          'False event enters clk_b AND effective transition rate lowers MTBF.'
        ],
        fixedSteps: [
          'Compute (en_q & ready_q) purely inside the clk_a domain.',
          'Register that result in launch_reg_q on posedge clk_a.',
          'Registered output is completely glitch-free between edges.',
          'sync_ff1 -> sync_ff2 in clk_b now samples clean transitions only.'
        ],
        sgdcTip: 'Tool tip: Never waive glitch or convergence violations (CDC-GLITCH-01 / CDC-RECONV-01) on control signals. Always insert a launch flip-flop in the source clock domain immediately before crossing.',
        buggyCode: `// ❌ BUGGY: Combinational AND gate right before sync FF1!
wire comb_sig = en_a_q & valid_a_q; // CAN GLITCH!

always_ff @(posedge clk_b or negedge rst_b_n) begin
  if (!rst_b_n) {sync_ff2_q, sync_ff1_q} <= 2'b00;
  else begin
    sync_ff1_q <= comb_sig;   // VIOLATION CDC-GLITCH-01!
    sync_ff2_q <= sync_ff1_q;
  end
end`,
        fixedCode: `// ✅ FIXED: Register inside clk_a BEFORE the 2-FF sync
logic comb_a_q;
always_ff @(posedge clk_a or negedge rst_a_n) begin
  if (!rst_a_n) comb_a_q <= 1'b0;
  else          comb_a_q <= en_a_q & valid_a_q; // Glitch-free!
end

always_ff @(posedge clk_b or negedge rst_b_n) begin
  if (!rst_b_n) {sync_ff2_q, sync_ff1_q} <= 2'b00;
  else begin
    sync_ff1_q <= comb_a_q;   // Direct FF-to-FF crossing ✓
    sync_ff2_q <= sync_ff1_q;
  end
end`,
        buildSvg: (isFixed) => isFixed
          ? svgWrap(
              domainBg(18, 286, 'DOMAIN A (clk_a)', '#38bdf8') +
              domainBg(334, 328, 'DOMAIN B (clk_b)', '#34d399') +
              '<rect x="44" y="60" width="70" height="48" rx="6" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" stroke-width="1.8"/>' +
              '<text x="79" y="88" fill="#38bdf8" font-size="10" font-family="monospace" font-weight="800" text-anchor="middle">AND</text>' +
              ffBox(166, 56, 'REG_A', 'clk_a', '#34d399', 'rgba(52,211,153,0.14)') +
              ffBox(372, 56, 'SYNC FF1', 'clk_b', '#34d399', 'rgba(52,211,153,0.12)') +
              ffBox(498, 56, 'SYNC FF2', 'clk_b', '#34d399', 'rgba(52,211,153,0.16)') +
              '<line x1="114" y1="84" x2="166" y2="84" stroke="#38bdf8" stroke-width="2"/>' +
              '<line x1="250" y1="84" x2="372" y2="84" stroke="#34d399" stroke-width="2.5"/>' +
              '<line x1="456" y1="84" x2="498" y2="84" stroke="#34d399" stroke-width="2.5"/>' +
              hazardPill(260, 120, 'REG BEFORE FF1 ✓', true),
              'Fixed registered launch before sync FF1'
            )
          : svgWrap(
              domainBg(18, 250, 'DOMAIN A (clk_a)', '#38bdf8') +
              domainBg(334, 328, 'DOMAIN B (clk_b)', '#fb7185') +
              ffBox(38, 56, 'FF_1/2', 'clk_a', '#38bdf8', 'rgba(56,189,248,0.1)') +
              '<rect x="168" y="60" width="76" height="48" rx="6" fill="rgba(251,113,133,0.16)" stroke="#fb7185" stroke-width="2"/>' +
              '<text x="206" y="88" fill="#fb7185" font-size="10" font-family="monospace" font-weight="800" text-anchor="middle">AND/MUX</text>' +
              ffBox(372, 56, 'SYNC FF1', 'clk_b', '#fb7185', 'rgba(251,113,133,0.14)') +
              ffBox(498, 56, 'SYNC FF2', 'clk_b', '#fb7185', 'rgba(251,113,133,0.1)') +
              '<line x1="122" y1="84" x2="168" y2="84" stroke="#38bdf8" stroke-width="2"/>' +
              '<line x1="244" y1="84" x2="372" y2="84" stroke="#fb7185" stroke-width="2.5" stroke-dasharray="5 3"/>' +
              '<line x1="456" y1="84" x2="498" y2="84" stroke="#fb7185" stroke-width="2"/>' +
              hazardPill(242, 120, '⚡ GLITCH TO FF1!', false),
              'Buggy combinational gate before FF1'
            )
      },
      {
        id: 'multibit_bus',
        rule: 'CDC-MBIT-01',
        tab: 'Multi-Bit Bus',
        severity: 'CRITICAL',
        title: 'Multi-Bit Binary Bus Crossing via 2-FF Syncs',
        shortDesc: 'Putting a 2-FF sync on each bit of a binary counter causes skew corruption when multiple bits flip simultaneously (0111 → 1000).',
        buggySteps: [
          'Binary count transitions from 4’b0111 (7) to 4’b1000 (8): ALL 4 bits flip!',
          'Routing delay makes bit[3] arrive slightly earlier than bits[2:0].',
          'clk_b samples 4’b1111 (15) — a value that NEVER existed!',
          'Consumer reads wild garbage jump (7 → 15 → 8), corrupting FIFO depth.'
        ],
        fixedSteps: [
          'Convert binary count to Gray code: gray = bin ^ (bin >> 1).',
          'Every step changes EXACTLY 1 bit (0100 → 1100 for 7 → 8).',
          'Synchronize gray pointer via 2-FF sync + max-delay constraint.',
          'clk_b safely samples either old count (7) or new count (8) — never 15!'
        ],
        sgdcTip: 'SDC/SGDC: Always bound Gray pointer skew with `set_max_delay -datapath_only <1_src_period>`. Use an Async FIFO for arbitrary multi-bit data buses.',
        buggyCode: `// ❌ BUGGY: Multi-bit BINARY counter through per-bit 2-FF sync
logic [3:0] bin_cnt_a;
logic [3:0] sync1_q, sync2_q;

// VIOLATION: 0111 -> 1000 flips 4 bits at once -> can read 1111!
always_ff @(posedge clk_b or negedge rst_b_n) begin
  if (!rst_b_n) {sync2_q, sync1_q} <= '0;
  else begin
    sync1_q <= bin_cnt_a;
    sync2_q <= sync1_q;
  end
end`,
        fixedCode: `// ✅ FIXED: Gray-code pointer (ONLY 1 bit toggles per increment!)
logic [3:0] gray_a_q;
always_ff @(posedge clk_a or negedge rst_a_n) begin
  if (!rst_a_n) gray_a_q <= '0;
  else          gray_a_q <= (bin_next) ^ (bin_next >> 1);
end

always_ff @(posedge clk_b or negedge rst_b_n) begin
  if (!rst_b_n) {sync2_q, sync1_q} <= '0;
  else begin
    sync1_q <= gray_a_q; // Safe: max 1 bit in transition ✓
    sync2_q <= sync1_q;
  end
end`,
        buildSvg: (isFixed) => isFixed
          ? svgWrap(
              domainBg(18, 250, 'DOMAIN A (clk_a)', '#38bdf8') +
              domainBg(334, 328, 'DOMAIN B (clk_b)', '#34d399') +
              ffBox(44, 56, 'BIN→GRAY', '1-bit Δ', '#34d399', 'rgba(52,211,153,0.14)') +
              '<text x="196" y="75" fill="#34d399" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">0100→1100</text>' +
              ffBox(368, 56, '2-FF SYNC', '[3:0]', '#34d399', 'rgba(52,211,153,0.14)') +
              ffBox(508, 56, 'GRAY→BIN', 'SAFE', '#34d399', 'rgba(52,211,153,0.12)') +
              '<line x1="128" y1="85" x2="368" y2="85" stroke="#34d399" stroke-width="3"/>' +
              '<line x1="452" y1="85" x2="508" y2="85" stroke="#34d399" stroke-width="2.5"/>' +
              hazardPill(256, 120, 'GRAY ±1 ONLY ✓', true),
              'Fixed Gray-coded pointer crossing'
            )
          : svgWrap(
              domainBg(18, 210, 'DOMAIN A (clk_a)', '#38bdf8') +
              domainBg(334, 328, 'DOMAIN B (clk_b)', '#fb7185') +
              ffBox(74, 56, 'BIN CNT', '0111→1000', '#38bdf8', 'rgba(56,189,248,0.1)') +
              '<text x="278" y="73" fill="#fb7185" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">4 bits skew!</text>' +
              ffBox(378, 56, 'SYNC[3:0]', '1111?!', '#fb7185', 'rgba(251,113,133,0.16)') +
              '<line x1="158" y1="74" x2="378" y2="74" stroke="#fb7185" stroke-width="2" stroke-dasharray="4 3"/>' +
              '<line x1="158" y1="86" x2="378" y2="86" stroke="#fb7185" stroke-width="2" stroke-dasharray="6 3"/>' +
              '<line x1="158" y1="98" x2="378" y2="98" stroke="#fb7185" stroke-width="2" stroke-dasharray="3 3"/>' +
              hazardPill(246, 120, '⚡ READS 4’b1111!', false),
              'Buggy multi-bit binary bus crossing'
            )
      },
      {
        id: 'reconvergence',
        rule: 'CDC-RECONV-01',
        tab: 'Reconvergence',
        severity: 'ERROR',
        title: 'Reconvergence of Independently Synced Signals',
        shortDesc: 'Two related signals cross via separate 2-FF syncs and recombine in a clk_b gate. If one settles 1 cycle earlier, illegal states appear.',
        buggySteps: [
          'clk_a updates BOTH mode_a_q=1 and en_a_q=1 on the same cycle.',
          'Independent 2-FF syncs experience different metastability resolution.',
          'At clk_b edge T: en_b_sync=1 while mode_b_sync is still 0!',
          'Combined logic (en_b_sync & mode_b_sync) sees a bogus transient pair.'
        ],
        fixedSteps: [
          'Hold multi-bit mode_a_q static in Domain A.',
          'Synchronize ONLY the single-bit qualifier pulse (en_a_q -> en_b_sync).',
          'Use en_b_sync as the capture enable to latch mode_a_q coherently.',
          'All bits always arrive on the EXACT same clk_b edge!'
        ],
        sgdcTip: 'Use DMUX (mux recirculation), Req/Ack MCP handshake, or an Async FIFO whenever two signals carry correlated meaning across domains.',
        buggyCode: `// ❌ BUGGY: Two separate 2-FF syncs recombine in clk_b!
always_ff @(posedge clk_b) begin
  {en_s2, en_s1}     <= {en_s1, en_a_q};
  {mode_s2, mode_s1} <= {mode_s1, mode_a_q};
end

// VIOLATION CDC-RECONV-01: en_s2 and mode_s2 can skew by 1 cycle!
assign fire_op = en_s2 & (mode_s2 == 1'b1);`,
        fixedCode: `// ✅ FIXED: DMUX — sync ONLY the single-bit enable!
always_ff @(posedge clk_b or negedge rst_b_n) begin
  if (!rst_b_n) begin
    {en_s2, en_s1} <= 2'b00;
    mode_b_q       <= 1'b0;
  end else begin
    {en_s2, en_s1} <= {en_s1, en_a_q}; // Hold mode_a_q steady!
    if (en_s2) mode_b_q <= mode_a_q;   // Coherent capture ✓
  end
end`,
        buildSvg: (isFixed) => isFixed
          ? svgWrap(
              domainBg(18, 178, 'DOMAIN A (clk_a)', '#38bdf8') +
              domainBg(246, 414, 'DOMAIN B (clk_b)', '#34d399') +
              ffBox(54, 42, 'EN_A', 'pulse', '#38bdf8', 'rgba(56,189,248,0.1)') +
              ffBox(54, 102, 'MODE_A', 'held', '#38bdf8', 'rgba(56,189,248,0.1)') +
              ffBox(284, 42, '2-FF SYNC', 'en_s2', '#34d399', 'rgba(52,211,153,0.14)') +
              ffBox(472, 72, 'DMUX FF', 'clk_b', '#34d399', 'rgba(52,211,153,0.16)') +
              '<line x1="138" y1="71" x2="284" y2="71" stroke="#34d399" stroke-width="2.4"/>' +
              '<line x1="368" y1="71" x2="472" y2="86" stroke="#34d399" stroke-width="2.4"/>' +
              '<line x1="138" y1="126" x2="472" y2="112" stroke="#34d399" stroke-width="2.2"/>' +
              hazardPill(280, 122, 'COHERENT DMUX ✓', true),
              'Fixed DMUX synchronizer'
            )
          : svgWrap(
              domainBg(18, 178, 'DOMAIN A (clk_a)', '#38bdf8') +
              domainBg(246, 414, 'DOMAIN B (clk_b)', '#fb7185') +
              ffBox(54, 38, 'EN_A', 'clk_a', '#38bdf8', 'rgba(56,189,248,0.1)') +
              ffBox(54, 100, 'MODE_A', 'clk_a', '#38bdf8', 'rgba(56,189,248,0.1)') +
              ffBox(284, 38, '2-FF #1', 'clk_b', '#fb7185', 'rgba(251,113,133,0.14)') +
              ffBox(284, 100, '2-FF #2', 'clk_b', '#fb7185', 'rgba(251,113,133,0.14)') +
              '<rect x="478" y="64" width="76" height="48" rx="6" fill="rgba(251,113,133,0.18)" stroke="#fb7185" stroke-width="2"/>' +
              '<text x="516" y="92" fill="#fb7185" font-size="10" font-family="monospace" font-weight="800" text-anchor="middle">GATE</text>' +
              '<line x1="138" y1="67" x2="284" y2="67" stroke="#fb7185" stroke-width="2"/>' +
              '<line x1="138" y1="129" x2="284" y2="129" stroke="#fb7185" stroke-width="2"/>' +
              '<line x1="368" y1="67" x2="478" y2="80" stroke="#fb7185" stroke-width="2"/>' +
              '<line x1="368" y1="129" x2="478" y2="98" stroke="#fb7185" stroke-width="2"/>' +
              hazardPill(422, 122, '⚡ ±1 CYC SKEW!', false),
              'Buggy reconvergence across two syncs'
            )
      },
      {
        id: 'divergence',
        rule: 'CDC-FANOUT-01',
        tab: 'Fanout Divergence',
        severity: 'ERROR',
        title: 'One Source FF Fanning Out to Multiple Synchronizers',
        shortDesc: 'One clk_a signal feeds two separate 2-FF syncs inside clk_b. Unit 1 may see 1 while Unit 2 still sees 0 on the exact same cycle!',
        buggySteps: [
          'Single reset/flag req_a_q drives both block1_sync and block2_sync.',
          'Each FF1 resolves metastability independently.',
          'On clk_b edge T: Block 1 sees req=1, Block 2 sees req=0.',
          'Two sub-blocks inside the same clk_b domain go out of sync!'
        ],
        fixedSteps: [
          'Instantiate exactly ONE 2-FF synchronizer in clk_b.',
          'Broadcast the synchronized req_b_sync to BOTH Block 1 and Block 2.',
          'Both blocks share the identical settled logic value every cycle.',
          'Zero divergence, fewer flip-flops, and cleaner CDC reports!'
        ],
        sgdcTip: 'Common in large SoCs when two IP engineers each add a local 2-FF sync on the same top-level input. Sync once at the domain boundary!',
        buggyCode: `// ❌ BUGGY: Same clk_a signal synced TWICE in clk_b!
always_ff @(posedge clk_b) begin
  {b1_s2, b1_s1} <= {b1_s1, req_a_q}; // Copy 1 -> may be 1
  {b2_s2, b2_s1} <= {b2_s1, req_a_q}; // Copy 2 -> may be 0!
end`,
        fixedCode: `// ✅ FIXED: Synchronize ONCE, then fan out to both blocks
always_ff @(posedge clk_b or negedge rst_b_n) begin
  if (!rst_b_n) {req_s2, req_s1} <= 2'b00;
  else          {req_s2, req_s1} <= {req_s1, req_a_q};
end

assign block1_req = req_s2; // Guaranteed identical ✓
assign block2_req = req_s2; // Guaranteed identical ✓`,
        buildSvg: (isFixed) => isFixed
          ? svgWrap(
              domainBg(18, 178, 'DOMAIN A (clk_a)', '#38bdf8') +
              domainBg(246, 414, 'DOMAIN B (clk_b)', '#34d399') +
              ffBox(54, 56, 'REQ_A', 'clk_a', '#38bdf8', 'rgba(56,189,248,0.1)') +
              ffBox(284, 56, '1× 2-FF', 'clk_b', '#34d399', 'rgba(52,211,153,0.16)') +
              ffBox(506, 34, 'BLOCK 1', 'same ✓', '#34d399', 'rgba(52,211,153,0.12)') +
              ffBox(506, 98, 'BLOCK 2', 'same ✓', '#34d399', 'rgba(52,211,153,0.12)') +
              '<line x1="138" y1="85" x2="284" y2="85" stroke="#34d399" stroke-width="2.5"/>' +
              '<line x1="368" y1="85" x2="506" y2="63" stroke="#34d399" stroke-width="2.2"/>' +
              '<line x1="368" y1="85" x2="506" y2="124" stroke="#34d399" stroke-width="2.2"/>' +
              hazardPill(280, 122, 'SINGLE SYNC ✓', true),
              'Fixed single synchronizer fanout'
            )
          : svgWrap(
              domainBg(18, 178, 'DOMAIN A (clk_a)', '#38bdf8') +
              domainBg(246, 414, 'DOMAIN B (clk_b)', '#fb7185') +
              ffBox(54, 56, 'REQ_A', 'clk_a', '#38bdf8', 'rgba(56,189,248,0.1)') +
              ffBox(290, 34, 'SYNC #1', 'val = 1', '#fb7185', 'rgba(251,113,133,0.14)') +
              ffBox(290, 98, 'SYNC #2', 'val = 0!', '#fb7185', 'rgba(251,113,133,0.14)') +
              '<line x1="138" y1="85" x2="290" y2="63" stroke="#fb7185" stroke-width="2.2" stroke-dasharray="5 3"/>' +
              '<line x1="138" y1="85" x2="290" y2="124" stroke="#fb7185" stroke-width="2.2" stroke-dasharray="5 3"/>' +
              hazardPill(438, 72, '⚡ OUT OF SYNC!', false),
              'Buggy duplicate synchronizers'
            )
      },
      {
        id: 'pulse_loss',
        rule: 'CDC-PULSE-01',
        tab: 'Missed Pulse',
        severity: 'ERROR',
        title: 'Fast-to-Slow Single-Cycle Pulse Dropped',
        shortDesc: 'A 1-cycle pulse generated on a fast clock can rise and fall completely between two rising edges of a slower clock — never seen!',
        buggySteps: [
          'clk_fast (200 MHz) emits a 5ns single-cycle pulse.',
          'clk_slow (40 MHz) samples only every 25ns.',
          'The pulse rises and drops between two clk_slow edges.',
          'sync_ff1 stays 0 forever — event is silently lost!'
        ],
        fixedSteps: [
          'In clk_fast, convert each pulse into a level toggle: tog_q <= tog_q ^ pulse_in.',
          'Level stays high/low for many slow clock cycles until next event.',
          'Pass tog_q through 2-FF sync + 1 edge-detect FF in clk_slow.',
          'pulse_out = sync_q[1] ^ sync_q[2] recreates a clean 1-cycle pulse!'
        ],
        sgdcTip: 'Constraint: Input pulses must be separated by at least ~2 slow clock periods so consecutive toggles do not cancel out.',
        buggyCode: `// ❌ BUGGY: Raw 1-cycle fast pulse into 2-FF slow sync!
always_ff @(posedge clk_slow or negedge rst_s_n) begin
  if (!rst_s_n) {s2, s1} <= 2'b00;
  else          {s2, s1} <= {s1, fast_pulse_q}; // MISSED!
end`,
        fixedCode: `// ✅ FIXED: Toggle Synchronizer + XOR Edge Detector
always_ff @(posedge clk_fast or negedge rst_f_n) begin
  if (!rst_f_n) tog_q <= 1'b0;
  else if (fast_pulse_q) tog_q <= ~tog_q; // Holds level!
end

always_ff @(posedge clk_slow or negedge rst_s_n) begin
  if (!rst_s_n) sync_q <= 3'b000;
  else          sync_q <= {sync_q[1:0], tog_q};
end
assign slow_pulse_out = sync_q[1] ^ sync_q[2]; // 1-cycle ✓`,
        buildSvg: (isFixed) => isFixed
          ? svgWrap(
              domainBg(18, 196, 'FAST (clk_fast)', '#38bdf8') +
              domainBg(246, 414, 'SLOW (clk_slow)', '#34d399') +
              ffBox(54, 56, 'TOGGLE', 'tog^=p', '#34d399', 'rgba(52,211,153,0.14)') +
              ffBox(284, 56, '2-FF SYNC', 's1,s2', '#34d399', 'rgba(52,211,153,0.14)') +
              ffBox(418, 56, 'DELAY FF', 's3', '#34d399', 'rgba(52,211,153,0.12)') +
              '<rect x="536" y="64" width="66" height="42" rx="6" fill="rgba(52,211,153,0.18)" stroke="#34d399" stroke-width="2"/>' +
              '<text x="569" y="89" fill="#34d399" font-size="10" font-family="monospace" font-weight="800" text-anchor="middle">XOR</text>' +
              '<line x1="138" y1="85" x2="284" y2="85" stroke="#34d399" stroke-width="2.5"/>' +
              '<line x1="368" y1="85" x2="418" y2="85" stroke="#34d399" stroke-width="2"/>' +
              '<line x1="502" y1="85" x2="536" y2="85" stroke="#34d399" stroke-width="2"/>' +
              hazardPill(280, 122, 'PULSE CAPTURED ✓', true),
              'Fixed toggle synchronizer'
            )
          : svgWrap(
              domainBg(18, 196, 'FAST (clk_fast)', '#38bdf8') +
              domainBg(246, 414, 'SLOW (clk_slow)', '#fb7185') +
              ffBox(54, 56, '1-CYC', '5ns!', '#fb7185', 'rgba(251,113,133,0.16)') +
              ffBox(380, 56, '2-FF SYNC', '25ns clk', '#fb7185', 'rgba(251,113,133,0.14)') +
              '<line x1="138" y1="85" x2="380" y2="85" stroke="#fb7185" stroke-width="2.2" stroke-dasharray="4 4"/>' +
              '<polyline fill="none" stroke="#fbbf24" stroke-width="2.2" points="222,94 238,94 238,62 256,62 256,94 276,94"/>' +
              hazardPill(222, 122, '⚡ PULSE LOST!', false),
              'Buggy fast-to-slow missed pulse'
            )
      },
      {
        id: 'rdc_hazard',
        rule: 'RDC-RST-01',
        tab: 'RDC (Reset)',
        severity: 'CRITICAL',
        title: 'Reset Domain Crossing (Same Clock, Different Resets!)',
        shortDesc: 'FF_A (reset by rst_a_n) feeds FF_B (reset by rst_b_n) on the SAME clock. Asserting rst_a_n asynchronously can violate FF_B setup/hold!',
        buggySteps: [
          'Both FF_A and FF_B share identical clk_sys (no CDC!).',
          'Sub-block A asserts async rst_a_n while Block B keeps running.',
          'FF_A clears asynchronously from 1 → 0 right on a clk_sys edge.',
          'FF_B sees a setup/hold violation on D and goes METASTABLE!'
        ],
        fixedSteps: [
          'Add an isolation gate / mux holding the crossing path safe during rst_a_n.',
          'Or synchronize FF_A’s output into Block B’s reset domain.',
          'Even better: sequence resets so Block B resets before/with Block A.',
          'Zero asynchronous edges hit active capture flip-flops!'
        ],
        sgdcTip: 'Constraint: Define separate reset nets with exact polarity (`reset -name rst_a_n -value 0 -async`). Static RDC analysis catches same-clock hazards that pure CDC misses!',
        buggyCode: `// ❌ BUGGY RDC: Same clk_sys, DIFFERENT async resets!
always_ff @(posedge clk_sys or negedge rst_a_n) begin
  if (!rst_a_n) q_a <= 1'b0; // Async drop right on clk_sys!
  else          q_a <= d_in;
end

// VIOLATION RDC: rst_a_n can toggle q_a while rst_b_n=1!
always_ff @(posedge clk_sys or negedge rst_b_n) begin
  if (!rst_b_n) q_b <= 1'b0;
  else          q_b <= q_a;  // Metastable capture!
end`,
        fixedCode: `// ✅ FIXED: Reset-aware isolation clamp (or sync reset seq)
wire iso_q_a = rst_a_n ? q_a : 1'b0; // Clamp while A resets

// Best: ensure rst_b_n asserts with/before rst_a_n, or register
// an isolation enable synced cleanly inside clk_sys:
always_ff @(posedge clk_sys or negedge rst_b_n) begin
  if (!rst_b_n) q_b <= 1'b0;
  else          q_b <= (iso_en_b) ? 1'b0 : q_a; // Safe ✓
end`,
        buildSvg: (isFixed) => isFixed
          ? svgWrap(
              domainBg(18, 224, 'RESET A (rst_a_n)', '#38bdf8') +
              domainBg(368, 292, 'RESET B (rst_b_n)', '#34d399') +
              ffBox(80, 56, 'FF_A', 'clk_sys', '#38bdf8', 'rgba(56,189,248,0.1)') +
              '<rect x="268" y="60" width="76" height="48" rx="6" fill="rgba(52,211,153,0.18)" stroke="#34d399" stroke-width="2"/>' +
              '<text x="306" y="88" fill="#34d399" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">ISOLATE</text>' +
              ffBox(446, 56, 'FF_B', 'clk_sys', '#34d399', 'rgba(52,211,153,0.16)') +
              '<line x1="164" y1="84" x2="268" y2="84" stroke="#34d399" stroke-width="2.4"/>' +
              '<line x1="344" y1="84" x2="446" y2="84" stroke="#34d399" stroke-width="2.4"/>' +
              hazardPill(238, 122, 'RDC ISOLATED ✓', true),
              'Fixed RDC with isolation clamp'
            )
          : svgWrap(
              domainBg(18, 240, 'RESET A (rst_a_n)', '#38bdf8') +
              domainBg(340, 320, 'RESET B (rst_b_n=1)', '#fb7185') +
              ffBox(92, 56, 'FF_A', 'clk_sys', '#38bdf8', 'rgba(56,189,248,0.1)') +
              ffBox(424, 56, 'FF_B', 'clk_sys', '#fb7185', 'rgba(251,113,133,0.16)') +
              '<line x1="176" y1="84" x2="424" y2="84" stroke="#fb7185" stroke-width="2.5" stroke-dasharray="6 4"/>' +
              '<text x="300" y="73" fill="#fb7185" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">async drop!</text>' +
              hazardPill(224, 122, '⚡ SAME-CLK RDC!', false),
              'Buggy Reset Domain Crossing'
            )
      },
      {
        id: 'gray_skew',
        rule: 'CDC-GRAY-01',
        tab: 'Gray Skew (SDC)',
        severity: 'ERROR',
        title: 'Gray Pointer Skew From Blind set_false_path',
        shortDesc: 'Gray code is only safe if ALL pointer bits arrive within 1 source clock period. Blind set_false_path lets place-and-route add huge skew!',
        buggySteps: [
          'RTL correctly converts FIFO pointer to Gray code.',
          'STA file blindly writes `set_false_path -from clk_wr -to clk_rd`.',
          'Router stretches gray[3] wire by 1.5 clock cycles vs gray[0].',
          'Two transitions overlap in flight -> destination sees 2 bits flipped!'
        ],
        fixedSteps: [
          'Replace blind `set_false_path` with `set_max_delay -datapath_only`.',
          'Set bound strictly <= min(T_wr, T_rd) across the pointer bus.',
          'Physical router keeps all Gray bits tightly matched in flight.',
          'Formal proof confirms `$onehot0(ptr ^ $past(ptr))` holds in silicon!'
        ],
        sgdcTip: 'SDC: Always use `set_max_delay -datapath_only [expr min($T_wr, $T_rd)] -from [get_cells wr_gray_q*] -to [get_cells rd_sync1_q*]` and `set_bus_skew` if supported.',
        buggyCode: `# ❌ BUGGY SDC: Unbounded false path breaks Gray skew!
set_false_path -from [get_clocks clk_wr] -to [get_clocks clk_rd]
# Router may delay bit[3] by 15ns while bit[0] takes 0.5ns!`,
        fixedCode: `# ✅ FIXED SDC: Bound datapath delay < 1 clock period!
set_max_delay -datapath_only 5.0 \\
  -from [get_cells wr_gray_q*] \\
  -to   [get_cells rd_sync1_q*]

// Formal SVA check (proves Gray ±1 rule):
assert property (@(posedge clk_wr) disable iff (!rst_n)
  $onehot0(wr_gray_q ^ $past(wr_gray_q)));`,
        buildSvg: (isFixed) => isFixed
          ? svgWrap(
              domainBg(18, 210, 'WRITE (clk_wr)', '#38bdf8') +
              domainBg(334, 326, 'READ (clk_rd)', '#34d399') +
              ffBox(74, 56, 'WR_GRAY', '[N:0]', '#34d399', 'rgba(52,211,153,0.14)') +
              ffBox(382, 56, 'RD_SYNC1', '[N:0]', '#34d399', 'rgba(52,211,153,0.16)') +
              '<line x1="158" y1="74" x2="382" y2="74" stroke="#34d399" stroke-width="2.2"/>' +
              '<line x1="158" y1="86" x2="382" y2="86" stroke="#34d399" stroke-width="2.2"/>' +
              '<line x1="158" y1="98" x2="382" y2="98" stroke="#34d399" stroke-width="2.2"/>' +
              '<text x="270" y="64" fill="#34d399" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">skew &lt; 1 clk</text>' +
              hazardPill(242, 122, 'MAX_DELAY BOUND ✓', true),
              'Fixed Gray pointer skew constraint'
            )
          : svgWrap(
              domainBg(18, 210, 'WRITE (clk_wr)', '#38bdf8') +
              domainBg(334, 326, 'READ (clk_rd)', '#fb7185') +
              ffBox(74, 56, 'WR_GRAY', '[N:0]', '#38bdf8', 'rgba(56,189,248,0.1)') +
              ffBox(382, 56, 'RD_SYNC1', '2 bits!', '#fb7185', 'rgba(251,113,133,0.16)') +
              '<line x1="158" y1="74" x2="382" y2="74" stroke="#34d399" stroke-width="2"/>' +
              '<path d="M158,98 C220,136 310,42 382,98" fill="none" stroke="#fb7185" stroke-width="2.4" stroke-dasharray="5 3"/>' +
              '<text x="270" y="62" fill="#fb7185" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">bit[3] +1.5 clk!</text>' +
              hazardPill(242, 122, '⚡ FALSE_PATH SKEW', false),
              'Buggy unbounded Gray pointer skew'
            )
      }
    ];

    return { ERRORS };
  })();

