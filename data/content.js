window.PM = window.PM || {};
  PM.Content = (function () {
    const D = PM.Diagrams;

    const CATEGORIES = [
      'RTL Design & Microarchitecture',
      'AMBA Protocols',
      'Storage Protocols',
      'High-Speed Interfaces',
      'Digital Design Fundamentals',
      'EDA Tools & Scripting'
    ];

    function layers3(arch, rtl, dbg) {
      return `
        <div class="rtl-layers">
          <div class="rtl-layer-pill l1"><strong>Layer 1 · Architecture</strong>${arch}</div>
          <div class="rtl-layer-pill l2"><strong>Layer 2 · Synthesizable RTL</strong>${rtl}</div>
          <div class="rtl-layer-pill l3"><strong>Layer 3 · Debug Buggy RTL</strong>${dbg}</div>
        </div>
      `;
    }

    function sigTable(rows) {
      return `
        <div class="signal-table-wrap">
          <table class="signal-table">
            <thead><tr><th>Signal</th><th>Direction</th><th>Description</th></tr></thead>
            <tbody>
              ${rows.map(([sig, dir, desc]) => {
                const cls = dir.toLowerCase().includes('in') && !dir.toLowerCase().includes('out')
                  ? 'sig-dir-in'
                  : dir.toLowerCase().includes('out') && !dir.toLowerCase().includes('in')
                    ? 'sig-dir-out' : 'sig-dir-bi';
                return `<tr><td class="sig-name">${sig}</td><td class="${cls}">${dir}</td><td>${desc}</td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    const PROTOCOLS = [
      // ==================== RTL DESIGN & MICROARCHITECTURE ====================
      {
        id: 'cdc-eng',
        name: 'CDC Engineering',
        code: 'CDC+',
        category: 'RTL Design & Microarchitecture',
        level: 'Highest Priority • 8 Modules',
        accent: 'rose',
        description: 'Complete Clock Domain Crossing engineering academy: fundamentals, metastability & MTBF, single-bit & pulse synchronizers, multi-bit coherency, reset domain crossing, reconvergence, static CDC/VC SpyGlass concepts, and real debugging scenarios.',
        chapters: [
          {
            id: 'cdce-ch1',
            title: 'Module 1: CDC Fundamentals & Timing Relationships',
            estMin: 12,
            sections: [
              {
                id: 'cdce_domains_clks',
                title: '1.1 Clock Domains, Synchronous vs Asynchronous & Related Clocks',
                html: `
                  <div class="rtl-ref-note"><strong>Source Transparency Note:</strong> Fundamental CDC theory below is <em>supplementary industry-standard educational material</em>. Your local VC SpyGlass CDC PDF has not yet been provided by path, so no VC SpyGlass rule IDs, violation codes, or PDF page citations are invented or attributed here.</div>
                  ${layers3('Separate clock domains by phase &amp; frequency relationship.', 'Register every crossing launch signal inside the source clock.', 'Catch direct cross-domain assignments before synthesis.')}
                  <p>A <strong>clock domain</strong> is the complete set of flip-flops, latches, and sequential elements clocked by the same clock source (or by clocks with a guaranteed fixed phase and frequency relationship). A <strong>Clock Domain Crossing (CDC)</strong> occurs whenever a signal launched by a flip-flop in one clock domain is sampled by a flip-flop in a different clock domain.</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Relationship</th><th>Definition</th><th>CDC Requirement</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Synchronous (Same-Domain)</strong></td><td>Identical clock source, frequency, and known skew budget</td><td>Normal STA setup/hold closure; no synchronizer needed</td></tr>
                        <tr><td><strong>Related / Mesochronous</strong></td><td>Integer-ratio or same frequency from one PLL with known fixed phase offset</td><td>STA handles if phase is bounded; use caution on fractional dividers or drift</td></tr>
                        <tr><td><strong>Asynchronous / Unrelated</strong></td><td>Independent oscillators/PLLs or drifting phase/frequency</td><td><strong>Full CDC synchronization mandatory</strong> (2-FF, toggle, Gray, DMUX, FIFO)</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <ul>
                    <li><strong>Frequency difference hazard:</strong> A fast-to-slow crossing can drop narrow 1-cycle pulses completely between slow clock edges.</li>
                    <li><strong>Phase difference hazard:</strong> Even two nominally equal 100 MHz clocks from separate oscillators drift relative to each other over temperature and voltage, periodically colliding inside the flip-flop setup/hold aperture.</li>
                    <li><strong>Practical example:</strong> An SoC DMA running on <code>clk_axi</code> (250 MHz) notifying an APB register block on <code>clk_apb</code> (50 MHz) or a SerDes PHY on <code>clk_ref</code> (156.25 MHz) requires explicit CDC structures on every crossing signal.</li>
                  </ul>
                `
              },
              {
                id: 'cdce_setup_hold_mtbf',
                title: '1.2 Setup/Hold Violations, Metastability Intro & Synchronization Latency',
                html: `
                  <p>Every flip-flop requires its data input <code>D</code> to stay stable for a small aperture around the active clock edge: <strong>setup time (<code>t_su</code>)</strong> before the edge and <strong>hold time (<code>t_h</code>)</strong> after the edge. On an asynchronous crossing, transitions are statistically guaranteed to land inside <code>[t_su, t_h]</code>.</p>
                  <div class="diagram-box">${D.cdcTwoFF()}<div class="diagram-caption">Figure CDC-1 — Two-Flip-Flop Synchronizer providing one full destination clock cycle of resolution time (t_r)</div></div>
                  <p>When a violation occurs, the flip-flop enters <strong>metastability</strong> — an unstable intermediate voltage that can take arbitrarily long to resolve to logic <code>0</code> or <code>1</code>. <strong>Synchronization latency</strong> is the delay (typically 1 to 2+ destination clock cycles depending on phase alignment at the sampling edge) required for the synchronized signal to appear cleanly at <code>FF2.Q</code>.</p>
                  <div class="callout info"><div class="callout-title">Engineering Rule of Thumb</div>For a 2-FF synchronizer on <code>clk_dst</code>, a transition launched in <code>clk_src</code> is observed after <strong>1 to 2 cycles of uncertainty</strong> in <code>clk_dst</code> — never assume an exact fixed cycle count in protocol control logic!</div>
                `
              }
            ]
          },
          {
            id: 'cdce-ch2',
            title: 'Module 2: Metastability Theory & MTBF Engineering',
            estMin: 11,
            sections: [
              {
                id: 'cdce_meta_physics',
                title: '2.1 Internal Flip-Flop Behavior & Why Metastability Cannot Be Zero',
                html: `
                  <p>Inside a master-slave D flip-flop, the storage latch is a pair of cross-coupled inverters with positive feedback. When <code>D</code> changes inside the setup/hold aperture, the latch begins between its switching threshold voltage <code>V_M</code> — like a ball balanced near the top of a hill. Thermal noise eventually pushes it to <code>0</code> or <code>1</code>, but the <em>settling time</em> is unbounded in theory (exponentially decaying probability).</p>
                  <ul>
                    <li><strong>Cannot be eliminated completely:</strong> No physical bistable element can achieve zero probability of metastability when sampling an asynchronous edge.</li>
                    <li><strong>Goal of CDC design:</strong> Give the first flip-flop enough quiet resolution time <code>t_r</code> before downstream logic samples it so the probability of failure drops to an astronomically low rate (MTBF of thousands to billions of years).</li>
                  </ul>
                  <span class="code-label">MTBF Equation (Standard Metastability Reliability Model)</span>
                  <pre class="code-block">MTBF = exp(t_r / tau) / (T_0 * f_clk * f_data)

  t_r    = Available metastability resolution time (T_clk_dst - t_cq - t_su - t_comb - t_route)
  tau    = Flip-flop regeneration time constant (silicon process parameter)
  T_0    = Aperture / failure window constant (silicon process parameter)
  f_clk  = Destination sampling clock frequency (Hz)
  f_data = Transition rate of the asynchronous input signal (edges/sec)</pre>
                `
              },
              {
                id: 'cdce_meta_placement',
                title: '2.2 Synchronizer Stages, Placement & Implementation Rules',
                html: `
                  <ul>
                    <li><strong>2-FF vs 3-FF synchronizer:</strong> Standard frequencies use 2-FF (1 full <code>clk_dst</code> cycle of settling). Ultra-high-speed clocks (&gt;500 MHz–GHz) or safety-critical automotive/aerospace silicon often use <strong>3-FF</strong> to gain an extra full cycle in the exponent <code>exp(t_r / tau)</code>.</li>
                    <li><strong>Zero combinational logic between FF1 and FF2:</strong> Any gate between <code>sync_ff1</code> and <code>sync_ff2</code> subtracts <code>t_comb</code> from <code>t_r</code>, exponentially slashing MTBF.</li>
                    <li><strong>Physical placement:</strong> Use vendor attributes (e.g., <code>(* ASYNC_REG = "TRUE" *)</code> in FPGA flows or ASIC <code>dont_touch</code> + tight placement bounds) so routing delay <code>t_route</code> between FF1 and FF2 is minimized.</li>
                    <li><strong>Avoid fanout from FF1:</strong> Never route <code>sync_ff1_q</code> to any consumer other than <code>sync_ff2_d</code>. Only <code>sync_ff2_q</code> is safe to fan out!</li>
                  </ul>
                  <div class="rtl-bug-card"><strong>❌ Common Buggy Mistake:</strong> Driving downstream combinational logic directly from <code>sync_ff1_q</code> ("I only need 1 flip-flop!"). That turns a clean 2-FF synchronizer into a single-stage synchronizer with near-zero resolution time and lets metastability fork into contradictory <code>0</code>/<code>1</code> values at different gates!</div>
                `
              }
            ]
          },
          {
            id: 'cdce-ch3',
            title: 'Module 3: Single-Bit CDC Synchronizers',
            estMin: 16,
            sections: [
              {
                id: 'cdce_2ff_3ff_level',
                title: '3.1 Two-Flop, Three-Flop & Level Synchronizers',
                html: `
                  <p><strong>Problem statement:</strong> Safely transfer a slowly changing single-bit level signal (e.g., <code>enable</code>, <code>mode_flag</code>, <code>status_ready</code>) from <code>clk_src</code> to asynchronous <code>clk_dst</code>.</p>
                  <p><strong>Rule:</strong> The source signal must remain stable for at least <strong>1.5–2 destination clock cycles</strong> so the destination clock is guaranteed to sample it cleanly.</p>
                  <span class="code-label">Synthesizable SystemVerilog — Parameterized N-Stage Synchronizer (2-FF / 3-FF)</span>
                  <pre class="code-block">module cdc_level_sync #(
  parameter int STAGES = 2   // Use 2 (standard) or 3 (high-speed / high-MTBF)
) (
  input  logic clk_dst,
  input  logic rst_dst_n,    // Async assert, sync deassert in clk_dst domain
  input  logic d_src_reg,    // MUST come directly from a FF in clk_src!
  output logic q_dst_sync
);
  (* ASYNC_REG = "TRUE" *) logic [STAGES-1:0] sync_pipe_q;

  always_ff @(posedge clk_dst or negedge rst_dst_n) begin
    if (!rst_dst_n) begin
      sync_pipe_q &lt;= '0;
    end else begin
      sync_pipe_q &lt;= {sync_pipe_q[STAGES-2:0], d_src_reg};
    end
  end

  assign q_dst_sync = sync_pipe_q[STAGES-1];
endmodule</pre>
                  <ul>
                    <li><strong>Advantages:</strong> Minimal area (2–3 FFs), low latency, trivial to constrain and verify.</li>
                    <li><strong>Disadvantages:</strong> Unsafe for fast narrow pulses (may be missed) and unsafe for multi-bit correlated buses.</li>
                    <li><strong>Applications:</strong> Interrupt enables, link-up status flags, DMA idle indicators, power-state requests.</li>
                  </ul>
                `
              },
              {
                id: 'cdce_pulse_toggle',
                title: '3.2 Pulse Synchronization, Toggle Synchronizer & Pulse Stretching',
                html: `
                  <p><strong>Problem statement:</strong> A single-cycle pulse in a fast clock (<code>clk_fast</code> = 250 MHz, 4 ns wide) can rise and fall completely between two rising edges of a slow clock (<code>clk_slow</code> = 50 MHz, 20 ns period) and be silently dropped by a plain 2-FF synchronizer.</p>
                  <div class="diagram-box">${D.cdcPulseToggle()}<div class="diagram-caption">Figure CDC-2 — Open-Loop Toggle Pulse Synchronizer (Fast → Slow): T-FF converts pulse to level, 2-FF + FF3 + XOR recovers 1-cycle pulse</div></div>
                  <span class="code-label">Layer 2 — Synthesizable Toggle Pulse Synchronizer (Open-Loop)</span>
                  <pre class="code-block">module cdc_pulse_toggle (
  input  logic clk_src,
  input  logic rst_src_n,
  input  logic pulse_src,    // 1-cycle pulse in clk_src (spaced &gt;= 2*T_dst)
  input  logic clk_dst,
  input  logic rst_dst_n,
  output logic pulse_dst     // Reconstructed 1-cycle pulse in clk_dst
);
  logic tog_src_q;
  (* ASYNC_REG = "TRUE" *) logic [2:0] sync_dst_q;

  // Source domain: convert 1-cycle pulse into persistent level toggle
  always_ff @(posedge clk_src or negedge rst_src_n) begin
    if (!rst_src_n)     tog_src_q &lt;= 1'b0;
    else if (pulse_src) tog_src_q &lt;= ~tog_src_q;
  end

  // Destination domain: 2-FF sync + 1 delay FF + XOR edge detect
  always_ff @(posedge clk_dst or negedge rst_dst_n) begin
    if (!rst_dst_n) sync_dst_q &lt;= 3'b000;
    else            sync_dst_q &lt;= {sync_dst_q[1:0], tog_src_q};
  end

  assign pulse_dst = sync_dst_q[1] ^ sync_dst_q[2];
endmodule</pre>
                  <ul>
                    <li><strong>Open-loop vs Closed-loop:</strong> The toggle synchronizer above is <strong>open-loop</strong> — it assumes input pulses are spaced by at least ~2 slow clock cycles. If two pulses arrive back-to-back before the slow clock samples the first toggle, they cancel out and both events vanish!</li>
                    <li><strong>Pulse stretching alternative:</strong> Stretch the source pulse HIGH for <code>K &gt;= ceil(2 * f_src / f_dst)</code> source cycles using a counter (only safe when clock ratio is fixed and known).</li>
                  </ul>
                  <div class="rtl-bug-card"><strong>❌ Layer 3 — Buggy Variant:</strong> Feeding <code>pulse_src</code> directly into <code>cdc_level_sync</code> (no toggle FF) drops events on fast-to-slow ratios. Second classic bug: using <code>sync_dst_q[0] ^ sync_dst_q[1]</code> (tapping FF1!) propagates metastability directly onto <code>pulse_dst</code>!</div>
                `
              },
              {
                id: 'cdce_closed_loop_hs',
                title: '3.3 Closed-Loop Handshake CDC (Req/Ack) for Any Clock Ratio',
                html: `
                  <p><strong>Problem statement:</strong> Safely transfer an event pulse or infrequent multi-bit control/data word between <em>arbitrary</em> unknown clock ratios with guaranteed delivery and zero silent drops.</p>
                  <div class="diagram-box">${D.cdcHandshakeReqAck()}<div class="diagram-caption">Figure CDC-3 — Closed-Loop 4-Phase Req/Ack Handshake CDC (data bus stays frozen until ack_sync returns)</div></div>
                  <span class="code-label">Layer 2 — Synthesizable 4-Phase Closed-Loop Handshake CDC</span>
                  <pre class="code-block">module cdc_handshake_4ph #(
  parameter int DATA_W = 32
) (
  input  logic              clk_src, rst_src_n,
  input  logic              send_valid,
  input  logic [DATA_W-1:0] send_data,
  output logic              send_ready,
  input  logic              clk_dst, rst_dst_n,
  output logic              recv_valid,
  output logic [DATA_W-1:0] recv_data
);
  logic              req_src_q, ack_dst_q;
  logic [DATA_W-1:0] data_hold_q, data_cap_q;
  (* ASYNC_REG = "TRUE" *) logic [1:0] ack_sync_q, req_sync_q;
  logic              req_d, req_prev_q;

  // Source domain: hold data_hold_q strictly stable while req_src_q==1 or ack==1
  assign send_ready = ~req_src_q &amp; ~ack_sync_q[1];
  always_ff @(posedge clk_src or negedge rst_src_n) begin
    if (!rst_src_n) begin
      req_src_q   &lt;= 1'b0;
      data_hold_q &lt;= '0;
      ack_sync_q  &lt;= 2'b00;
    end else begin
      ack_sync_q &lt;= {ack_sync_q[0], ack_dst_q};
      if (send_valid &amp;&amp; send_ready) begin
        data_hold_q &lt;= send_data;
        req_src_q   &lt;= 1'b1;
      end else if (ack_sync_q[1]) begin
        req_src_q   &lt;= 1'b0; // Phase 3: drop req after ack seen
      end
    end
  end

  // Destination domain: capture stable data on rising edge of req_sync
  assign req_d = req_sync_q[1];
  always_ff @(posedge clk_dst or negedge rst_dst_n) begin
    if (!rst_dst_n) begin
      req_sync_q &lt;= 2'b00;
      req_prev_q &lt;= 1'b0;
      ack_dst_q  &lt;= 1'b0;
      data_cap_q &lt;= '0;
      recv_valid &lt;= 1'b0;
    end else begin
      req_sync_q &lt;= {req_sync_q[0], req_src_q};
      req_prev_q &lt;= req_d;
      ack_dst_q  &lt;= req_d; // Mirror synchronized req back as ack
      recv_valid &lt;= 1'b0;
      if (req_d &amp;&amp; !req_prev_q) begin
        data_cap_q &lt;= data_hold_q; // Guaranteed stable ✓
        recv_valid &lt;= 1'b1;
      end
    end
  end
  assign recv_data = data_cap_q;
endmodule</pre>
                  <ul>
                    <li><strong>Advantages:</strong> 100% immune to clock ratio variations; guarantees data coherency across arbitrary bus widths; never drops events.</li>
                    <li><strong>Disadvantages:</strong> Low throughput (round-trip takes ~4–6 clock cycles across both domains). Use an <strong>Async FIFO</strong> for streaming data!</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'cdce-ch4',
            title: 'Module 4: Multi-Bit CDC & Data Coherency',
            estMin: 12,
            sections: [
              {
                id: 'cdce_multibit_skew',
                title: '4.1 Bus Skew, Coherency Failure & Gray-Code Synchronization',
                html: `
                  <p>Putting a separate 2-FF synchronizer on each bit of a multi-bit binary bus fails because <strong>wire delay skew</strong> and independent FF1 metastability resolution cause different bits to settle on different destination clock edges. For example, transitioning <code>4'b0111 (7) → 4'b1000 (8)</code> flips 4 bits simultaneously — the destination can capture <code>4'b1111 (15)</code> or <code>4'b0000 (0)</code>, states that never existed!</p>
                  <div class="diagram-box">${D.cdcGrayPointerSync()}<div class="diagram-caption">Figure CDC-4 — Binary-to-Gray Pointer Synchronization (only 1 bit transitions per increment; skew bounded &lt; 1 source period)</div></div>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Method</th><th>Best Use Case</th><th>Throughput</th><th>Coherency Guarantee</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Gray Code + 2-FF</strong></td><td>Sequential ±1 counters / FIFO pointers</td><td>High (1/cyc)</td><td>Single-bit transition guarantees old or new value</td></tr>
                        <tr><td><strong>DMUX (Enable-Gated)</strong></td><td>Infrequent control/config words</td><td>Low</td><td>Data held static while 1-bit enable crosses 2-FF</td></tr>
                        <tr><td><strong>Req/Ack Handshake</strong></td><td>Sparse arbitrary buses (any ratio)</td><td>Low (round-trip)</td><td>Closed-loop ack guarantees capture complete</td></tr>
                        <tr><td><strong>Async FIFO</strong></td><td>Continuous streaming data buses</td><td>Full (1 word/cyc)</td><td>Dual-port RAM + Gray pointers isolate data bus</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="rtl-fix-card"><strong>Important SDC Reminder:</strong> Gray-code synchronization is only valid if total bus skew between all Gray bits is strictly <strong>less than 1 source clock period</strong> (e.g., <code>set_max_delay -datapath_only</code> in SDC, never an unbounded <code>set_false_path</code>!).</div>
                `
              },
              {
                id: 'cdce_gray_rtl',
                title: '4.2 Synthesizable Binary↔Gray Functions & Multi-Bit Comparison',
                html: `
                  <span class="code-label">Synthesizable SystemVerilog — Registered Gray-Code Counter Crossing</span>
                  <pre class="code-block">function automatic logic [W-1:0] bin2gray(input logic [W-1:0] b);
  return b ^ (b &gt;&gt; 1);
endfunction

function automatic logic [W-1:0] gray2bin(input logic [W-1:0] g);
  logic [W-1:0] b;
  b[W-1] = g[W-1];
  for (int i = W-2; i &gt;= 0; i--) b[i] = b[i+1] ^ g[i];
  return b;
endfunction

// ALWAYS register the Gray output BEFORE crossing clock domains!
always_ff @(posedge clk_src or negedge rst_src_n) begin
  if (!rst_src_n) begin
    bin_q  &lt;= '0;
    gray_q &lt;= '0;
  end else if (inc) begin
    bin_q  &lt;= bin_q + 1'b1;
    gray_q &lt;= bin2gray(bin_q + 1'b1); // Glitch-free registered launch!
  end
end</pre>
                  <div class="rtl-bug-card"><strong>❌ Layer 3 — Subtle Gray-Code Bug:</strong> Passing <em>combinational</em> <code>assign gray_out = bin_q ^ (bin_q &gt;&gt; 1);</code> directly into the destination 2-FF sync! Different XOR gate delays cause transient multi-bit glitches right before FF1. Always register <code>gray_q</code> in <code>clk_src</code> first!</div>
                `
              }
            ]
          },
          {
            id: 'cdce-ch5',
            title: 'Module 5: CDC Reset Handling & Reset Domain Crossing',
            estMin: 11,
            sections: [
              {
                id: 'cdce_reset_bridge',
                title: '5.1 Async Assert / Sync Deassert Reset Synchronizer & Recovery/Removal',
                html: `
                  <p>An asynchronous reset can shut down logic immediately even when a clock is stopped or unstable (essential during power-up). However, releasing (deasserting) an asynchronous reset asynchronously near a clock edge violates <strong>recovery</strong> (analogous to setup) or <strong>removal</strong> (analogous to hold), causing some flip-flops to stay in reset while others start running on the same edge!</p>
                  <span class="code-label">Synthesizable SystemVerilog — Per-Domain Reset Bridge</span>
                  <pre class="code-block">module cdc_reset_sync #(
  parameter int STAGES = 2
) (
  input  logic clk,
  input  logic ext_rst_n,   // Asynchronous active-low reset source
  output logic sync_rst_n   // Async assert, sync deassert to 'clk'
);
  (* ASYNC_REG = "TRUE" *) logic [STAGES-1:0] rst_pipe_q;

  always_ff @(posedge clk or negedge ext_rst_n) begin
    if (!ext_rst_n) rst_pipe_q &lt;= '0;                         // Immediate async assert
    else            rst_pipe_q &lt;= {rst_pipe_q[STAGES-2:0], 1'b1}; // Sync deassert
  end

  assign sync_rst_n = rst_pipe_q[STAGES-1];
endmodule</pre>
                  <ul>
                    <li><strong>One bridge per clock domain:</strong> Never share <code>sync_rst_n</code> from Domain A with flip-flops in Domain B.</li>
                    <li><strong>Reset release sequencing:</strong> Release downstream consumers (subordinates/FIFO readers) before or together with upstream producers so no valid beat hits a block still held in reset.</li>
                    <li><strong>Reset Domain Crossing (RDC):</strong> Even on the <em>same clock</em>, if FF_A (reset by <code>rst_a_n</code>) feeds FF_B (reset by <code>rst_b_n</code>), asserting <code>rst_a_n</code> asynchronously while <code>rst_b_n=1</code> can violate FF_B setup/hold! Prevent RDC with isolation clamps, reset-aware gating, or sequenced resets.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'cdce-ch6',
            title: 'Module 6: CDC Reconvergence & Divergence Hazards',
            estMin: 10,
            sections: [
              {
                id: 'cdce_reconv_hazards',
                title: '6.1 Synchronizer, Functional & Logical Reconvergence',
                html: `
                  <p><strong>Reconvergence</strong> occurs when two signals that crossed an asynchronous clock boundary via <em>separate</em> synchronizers feed back together into downstream combinational logic in the destination domain. Because each synchronizer can independently resolve metastability on edge <code>T</code> vs edge <code>T+1</code>, the destination sees impossible intermediate combinations!</p>
                  <ul>
                    <li><strong>Logical reconvergence:</strong> Two synchronized control bits (e.g., <code>mode_s2</code> and <code>valid_s2</code>) combine in an AND/MUX gate — transient skew creates false command decodes.</li>
                    <li><strong>Functional reconvergence:</strong> Two synchronized status flags feed separate branches of the same FSM, sending the FSM into an illegal state or missed transition.</li>
                    <li><strong>Fanout divergence:</strong> One single-bit source FF fans out to <em>two separate</em> 2-FF synchronizers inside the same destination domain — Block 1 sees <code>1</code> while Block 2 sees <code>0</code> on the same cycle!</li>
                  </ul>
                  <div class="rtl-fix-card"><strong>Safe Alternatives:</strong> (1) Synchronize <strong>once</strong> at the domain boundary and fan out the clean output. (2) Bundle correlated signals into a single <strong>DMUX / Req-Ack / Async FIFO</strong> crossing so all bits arrive on the exact same destination edge.</div>
                `
              }
            ]
          },
          {
            id: 'cdce-ch7',
            title: 'Module 7: Static CDC Analysis & VC SpyGlass Concepts',
            estMin: 14,
            sections: [
              {
                id: 'cdce_vc_concepts',
                title: '7.1 Static CDC Sign-Off Workflow (Concept Framework)',
                html: `
                  <div class="rtl-ref-note"><strong>Important Attribution Notice (Part 12 Compliance):</strong> This lesson covers <em>general static CDC analysis and VC SpyGlass workflow concepts</em> as supplementary educational material. Because the exact supplied VC SpyGlass PDF file path was not accessible in this session, <strong>no tool-specific rule IDs, proprietary command flags, or PDF page citations are fabricated here</strong>. Once you share the PDF path, Pass 2 will map exact rule IDs and page numbers directly from your document.</div>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Analysis Phase</th><th>What Is Checked</th><th>Why It Matters Before Debugging</th></tr></thead>
                      <tbody>
                        <tr><td><strong>1. Setup &amp; Constraints</strong></td><td>Clock definitions, domain grouping, generated clocks, reset polarity/type, operating modes (functional vs DFT)</td><td>One missing clock or wrongly merged domain invalidates the entire violation count (false noise or hidden bugs!).</td></tr>
                        <tr><td><strong>2. Synchronizer Recognition</strong></td><td>Structural identification of 2-FF/3-FF chains, toggle syncs, Gray pointers, mux recirculation, FIFOs</td><td>Ensures custom or library sync cells are recognized accurately rather than flagged as missing syncs.</td></tr>
                        <tr><td><strong>3. Structural Path Analysis</strong></td><td>Direct crossings, combo logic before FF1, multi-bit bus skew, reconvergence, fanout divergence</td><td>Catches topological metastability and coherency flaws that dynamic RTL simulation almost never hits.</td></tr>
                        <tr><td><strong>4. Formal / Functional Checks</strong></td><td>Data stability during capture window (DMUX/MCP), Gray ±1 invariant, FIFO overflow/underflow</td><td>Proves mathematically that synchronized structures stay coherent under all legal input sequences.</td></tr>
                        <tr><td><strong>5. Waivers &amp; Sign-Off</strong></td><td>Peer-reviewed exceptions for verified static config, debug pins, or analog boundaries</td><td>Every waiver needs narrow scope, root-cause justification, owner, and review date — zero blanket waivers.</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'cdce_vc_debug_triage',
                title: '7.2 Debugging Reports, False Positives & Sign-Off Review Checklist',
                html: `
                  <ul>
                    <li><strong>Triage Step 1 — Clock &amp; Reset Setup:</strong> Verify every primary clock, PLL output, divided clock, and active-low/active-high reset polarity matches RTL before reviewing a single crossing violation.</li>
                    <li><strong>Triage Step 2 — Black-Box Boundaries:</strong> Hard macros (SRAMs, PHYs, PLLs) without visible RTL need accurate pin-clock assumptions; otherwise whole downstream buses turn into false positives.</li>
                    <li><strong>Triage Step 3 — Separate Real Bugs from False Positives:</strong> A violation caused by a missing mode constraint (e.g., DFT <code>scan_mode</code> active during functional analysis) is a setup false positive; a real combinational gate before FF1 or two independent syncs reconverging is an RTL bug that must be fixed, never waived.</li>
                    <li><strong>Illustrative Code vs Tool Report:</strong> The RTL examples in this academy are educational illustrations written for learning — they are <em>not</em> raw tool-generated VC SpyGlass report dumps.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'cdce-ch8',
            title: 'Module 8: CDC Debugging Scenarios & Interactive Lab',
            estMin: 14,
            sections: [
              {
                id: 'cdce_debug_scenarios',
                title: '8.1 Real-World Debugging Scenarios (Problem → Root Cause → Fix)',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Scenario</th><th>Expected CDC Issue</th><th>Root Cause</th><th>Corrected RTL / Action</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Unsynchronized control signal</strong></td><td>Metastable capture</td><td>Direct FF-to-FF across async clocks</td><td>Add 2-FF/3-FF sync inside destination domain</td></tr>
                        <tr><td><strong>Missing synchronizer stage</strong></td><td>Insufficient MTBF</td><td>Single FF or logic tapping FF1</td><td>Use full 2-FF+ chain; fan out only from final FF</td></tr>
                        <tr><td><strong>Incorrect pulse sync</strong></td><td>Dropped events (fast→slow)</td><td>1-cycle pulse feeds plain 2-FF</td><td>Toggle synchronizer + XOR edge detect (or closed-loop req/ack)</td></tr>
                        <tr><td><strong>Multi-bit binary bus crossing</strong></td><td>Corrupt hybrid values</td><td>Per-bit 2-FF sync skew</td><td>Async FIFO, DMUX, req/ack handshake, or Gray code</td></tr>
                        <tr><td><strong>Combinational Gray output</strong></td><td>Glitch into FF1</td><td><code>bin ^ (bin&gt;&gt;1)</code> un-registered</td><td>Register Gray pointer in launch domain before crossing</td></tr>
                        <tr><td><strong>Async reset release race</strong></td><td>Partial block wakeup</td><td>Un-synchronized reset deassertion</td><td>Per-domain async-assert/sync-deassert reset bridge</td></tr>
                        <tr><td><strong>Synchronizer reconvergence</strong></td><td>Illegal transient state</td><td>Two separate syncs merge in gate</td><td>Unify into one qualifier / DMUX / FIFO entry</td></tr>
                        <tr><td><strong>Wrong clock constraints</strong></td><td>False clean (worst bug!)</td><td>Two async clocks put in same domain</td><td>Assign independent oscillators to distinct domains</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'cdce_interactive_lab',
                title: '8.2 Interactive CDC Error & Verilog Fix Lab',
                html: `
                  <p>Switch between <strong>BUGGY ❌</strong>, <strong>FIXED ✅</strong>, and <strong>Compare Diff</strong> below. <em>Note: Rule badges shown in this interactive widget come from the existing app lab and should be cross-checked against your supplied VC SpyGlass PDF once provided.</em></p>
                  <div data-cdc-errorlab="unsync"></div>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'fifo-design',
        name: 'FIFO Design',
        code: 'FIFO+',
        category: 'RTL Design & Microarchitecture',
        level: '5 Modules • Sync & Async',
        accent: 'emerald',
        description: 'End-to-end FIFO engineering: fundamentals, counter & pointer-based synchronous FIFOs, Gray-code asynchronous FIFOs, FWFT/packet/width-conversion variants, depth sizing, and self-checking SystemVerilog verification.',
        chapters: [
          {
            id: 'fifod-ch1',
            title: 'Module 1: FIFO Fundamentals, Sizing & Error Flags',
            estMin: 9,
            sections: [
              {
                id: 'fifod_fundamentals',
                title: '1.1 Why FIFOs Exist, Core Signals & Capacity Formulas',
                html: `
                  ${layers3('Decouple bursty producers from consumers &amp; bridge clock domains.', 'Size pointers to AW+1 bits to distinguish full from empty.', 'Check overflow/underflow gating on every write &amp; read edge.')}
                  <p>A <strong>FIFO (First-In, First-Out)</strong> buffer absorbs rate mismatches between a producer and a consumer while preserving strict data arrival order. Every FIFO is defined by its <strong>depth</strong> (number of entries, commonly <code>2^AW</code>) and <strong>width</strong> (bits per word).</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Signal</th><th>Direction</th><th>Engineering Meaning</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">wr_en / rd_en</td><td>Input</td><td>Write push / Read pop control qualifiers (ignored safely when full / empty)</td></tr>
                        <tr><td class="mono">wr_data / rd_data</td><td>In / Out</td><td>Data word bus of width <code>DATA_W</code></td></tr>
                        <tr><td class="mono">full / empty</td><td>Output</td><td>Status flags blocking overflow writes and underflow reads</td></tr>
                        <tr><td class="mono">almost_full / almost_empty</td><td>Output</td><td>Watermarks for registered-ready / pipelined producers that have in-flight beats</td></tr>
                        <tr><td class="mono">wr_ptr / rd_ptr</td><td>Internal</td><td>Circular buffer pointers (width <code>AW+1</code> bits for power-of-2 depth)</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <ul>
                    <li><strong>Overflow:</strong> Writing when <code>full == 1</code> (without simultaneous read in a sync FIFO). Overwrites unread oldest data!</li>
                    <li><strong>Underflow:</strong> Reading when <code>empty == 1</code>. Emits stale/garbage data and corrupts the read pointer!</li>
                    <li><strong>Depth sizing formula (worst-case burst):</strong> For burst length <code>B</code> arriving at write rate <code>f_wr</code> while draining at <code>f_rd</code>: <code>Min_Depth = B - B * (f_rd / f_wr)</code>. Round up to the next power of 2 for Gray-code async FIFOs.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'fifod-ch2',
            title: 'Module 2: Synchronous FIFO Architecture & RTL',
            estMin: 12,
            sections: [
              {
                id: 'fifod_sync_arch',
                title: '2.1 Same-Clock FIFO: Pointer vs Counter-Based + Simultaneous R/W',
                html: `
                  <div class="diagram-box">${D.syncFifoArch()}<div class="diagram-caption">Figure FIFO-1 — Synchronous FIFO (single clock domain): wr_ptr, rd_ptr, shared RAM array, and occupancy/flag generation</div></div>
                  <p>In a <strong>synchronous FIFO</strong>, both writes and reads share one clock (<code>clk</code>). Two classic implementations distinguish <code>full</code> from <code>empty</code> (since address bits <code>wr_ptr[AW-1:0] == rd_ptr[AW-1:0]</code> in both cases):</p>
                  <ul>
                    <li><strong>Counter-based:</strong> Maintain an explicit occupancy counter <code>count</code> (width <code>$clog2(DEPTH+1)</code>). <code>empty = (count == 0)</code>, <code>full = (count == DEPTH)</code>. Works cleanly for <em>any</em> depth (not just powers of 2!).</li>
                    <li><strong>Pointer-based (wrap bit):</strong> Use <code>AW+1</code>-bit pointers for power-of-2 depth. <code>empty = (wr_ptr == rd_ptr)</code>; <code>full = (wr_ptr[AW] != rd_ptr[AW]) &amp;&amp; (wr_ptr[AW-1:0] == rd_ptr[AW-1:0])</code>.</li>
                    <li><strong>Simultaneous read &amp; write:</strong> When both <code>wr_fire</code> and <code>rd_fire</code> happen on the same edge, net occupancy <code>count</code> stays unchanged!</li>
                  </ul>
                  <span class="code-label">Layer 2 — Synthesizable Parameterized Synchronous FIFO (SystemVerilog)</span>
                  <pre class="code-block">module sync_fifo #(
  parameter int DATA_W = 32,
  parameter int DEPTH  = 16   // Works for any DEPTH &gt;= 2
) (
  input  logic              clk,
  input  logic              rst_n,
  input  logic              wr_en,
  input  logic [DATA_W-1:0] wr_data,
  output logic              full,
  input  logic              rd_en,
  output logic [DATA_W-1:0] rd_data,
  output logic              empty,
  output logic [$clog2(DEPTH+1)-1:0] count
);
  localparam int AW = $clog2(DEPTH);
  logic [DATA_W-1:0] mem [0:DEPTH-1];
  logic [AW-1:0]     wr_ptr_q, rd_ptr_q;
  logic              do_wr, do_rd;

  assign empty = (count == 0);
  assign full  = (count == DEPTH);
  assign do_wr = wr_en &amp;&amp; !full;
  assign do_rd = rd_en &amp;&amp; !empty;

  always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      wr_ptr_q &lt;= '0;
      rd_ptr_q &lt;= '0;
      count    &lt;= '0;
      rd_data  &lt;= '0;
    end else begin
      if (do_wr) begin
        mem[wr_ptr_q] &lt;= wr_data;
        wr_ptr_q      &lt;= (wr_ptr_q == DEPTH-1) ? '0 : wr_ptr_q + 1'b1;
      end
      if (do_rd) begin
        rd_data  &lt;= mem[rd_ptr_q]; // Standard 1-cycle registered read
        rd_ptr_q &lt;= (rd_ptr_q == DEPTH-1) ? '0 : rd_ptr_q + 1'b1;
      end
      case ({do_wr, do_rd})
        2'b10:   count &lt;= count + 1'b1;
        2'b01:   count &lt;= count - 1'b1;
        default: count &lt;= count; // 2'b00 or 2'b11: unchanged!
      endcase
    end
  end
endmodule</pre>
                  <div class="rtl-bug-card"><strong>❌ Layer 3 — Classic Sync FIFO Bug:</strong> Writing <code>if (do_wr) count &lt;= count + 1; if (do_rd) count &lt;= count - 1;</code> in the same <code>always_ff</code>! During simultaneous read &amp; write, the second assignment silently overrides the first, leaking/corrupting occupancy by 1! Always use <code>case ({do_wr, do_rd})</code>.</div>
                `
              }
            ]
          },
          {
            id: 'fifod-ch3',
            title: 'Module 3: Asynchronous FIFO (Gray-Code CDC)',
            estMin: 14,
            sections: [
              {
                id: 'fifod_async_full_empty',
                title: '3.1 Independent Clocks, Gray-Code Pointer Crossing & Flag Equations',
                html: `
                  <div class="diagram-box">${D.asyncFifo()}<div class="diagram-caption">Figure FIFO-2 — Asynchronous FIFO: Dual-port RAM (2^N depth) + 2-FF Gray-coded pointer synchronizers across wr_clk &amp; rd_clk</div></div>
                  <p>An <strong>asynchronous FIFO</strong> safely transfers continuous streaming data between unrelated clocks (<code>wr_clk</code> and <code>rd_clk</code>). The data bus itself never passes through 2-FF synchronizers — it sits inside the dual-port memory array while only <strong>(N+1)-bit Gray-coded pointers</strong> cross clock domains.</p>
                  <ul>
                    <li><strong>Depth must be a power of 2 (<code>2^N</code>):</strong> So wrapping from <code>2^(N+1)-1</code> back to <code>0</code> changes only <strong>1 Gray bit</strong>!</li>
                    <li><strong>EMPTY (in <code>rd_clk</code>):</strong> <code>rd_gray_next == wr_gray_sync2</code> (all bits equal).</li>
                    <li><strong>FULL (in <code>wr_clk</code>):</strong> <code>wr_gray_next == {~rd_gray_sync2[N:N-1], rd_gray_sync2[N-2:0]}</code> (top <strong>2 MSBs inverted</strong>, remaining LSBs identical — classic Clifford Cummings Gray wrap test!).</li>
                    <li><strong>Conservative flags:</strong> Because the opposite pointer is delayed by 2 sync flops, <code>full</code> can stay HIGH slightly past actual drain and <code>empty</code> can stay HIGH slightly past actual write — <em>pessimistic, never corrupt</em>!</li>
                  </ul>
                  <span class="code-label">Layer 2 — Synthesizable Asynchronous FIFO Core (Power-of-2 Depth)</span>
                  <pre class="code-block">module async_fifo #(
  parameter int DATA_W = 32,
  parameter int ADDR_W = 4     // Depth = 2**ADDR_W = 16
) (
  input  logic              wr_clk, wr_rst_n, wr_en,
  input  logic [DATA_W-1:0] wr_data,
  output logic              full,
  input  logic              rd_clk, rd_rst_n, rd_en,
  output logic [DATA_W-1:0] rd_data,
  output logic              empty
);
  localparam int DEPTH = (1 &lt;&lt; ADDR_W);
  logic [DATA_W-1:0] mem [0:DEPTH-1];

  logic [ADDR_W:0] wr_bin_q, wr_bin_next, wr_gray_q, wr_gray_next;
  logic [ADDR_W:0] rd_bin_q, rd_bin_next, rd_gray_q, rd_gray_next;
  (* ASYNC_REG = "TRUE" *) logic [ADDR_W:0] rd_gray_s1, rd_gray_s2;
  (* ASYNC_REG = "TRUE" *) logic [ADDR_W:0] wr_gray_s1, wr_gray_s2;
  logic full_next, empty_next;

  // Dual-port memory write (wr_clk) and combinational read (rd_clk)
  always_ff @(posedge wr_clk) begin
    if (wr_en &amp;&amp; !full) mem[wr_bin_q[ADDR_W-1:0]] &lt;= wr_data;
  end
  assign rd_data = mem[rd_bin_q[ADDR_W-1:0]]; // FWFT-style read head

  // Write domain pointers + registered FULL flag
  assign wr_bin_next  = wr_bin_q + (wr_en &amp;&amp; !full);
  assign wr_gray_next = (wr_bin_next &gt;&gt; 1) ^ wr_bin_next;
  assign full_next    = (wr_gray_next == {~rd_gray_s2[ADDR_W:ADDR_W-1], rd_gray_s2[ADDR_W-2:0]});

  always_ff @(posedge wr_clk or negedge wr_rst_n) begin
    if (!wr_rst_n) begin
      wr_bin_q   &lt;= '0;
      wr_gray_q  &lt;= '0;
      full       &lt;= 1'b0;
      rd_gray_s1 &lt;= '0;
      rd_gray_s2 &lt;= '0;
    end else begin
      wr_bin_q   &lt;= wr_bin_next;
      wr_gray_q  &lt;= wr_gray_next;
      full       &lt;= full_next;
      rd_gray_s1 &lt;= rd_gray_q;
      rd_gray_s2 &lt;= rd_gray_s1;
    end
  end

  // Read domain pointers + registered EMPTY flag
  assign rd_bin_next  = rd_bin_q + (rd_en &amp;&amp; !empty);
  assign rd_gray_next = (rd_bin_next &gt;&gt; 1) ^ rd_bin_next;
  assign empty_next   = (rd_gray_next == wr_gray_s2);

  always_ff @(posedge rd_clk or negedge rd_rst_n) begin
    if (!rd_rst_n) begin
      rd_bin_q   &lt;= '0;
      rd_gray_q  &lt;= '0;
      empty      &lt;= 1'b1; // Reset EMPTY = 1!
      wr_gray_s1 &lt;= '0;
      wr_gray_s2 &lt;= '0;
    end else begin
      rd_bin_q   &lt;= rd_bin_next;
      rd_gray_q  &lt;= rd_gray_next;
      empty      &lt;= empty_next;
      wr_gray_s1 &lt;= wr_gray_q;
      wr_gray_s2 &lt;= wr_gray_s1;
    end
  end
endmodule</pre>
                  <div class="rtl-bug-card"><strong>❌ Layer 3 — Two Fatal Async FIFO Bugs:</strong> (1) Checking only the <strong>single MSB</strong> inverted (<code>{~rd_gray_s2[ADDR_W], rd_gray_s2[ADDR_W-1:0]}</code>) — that works for <em>binary</em>, NOT Gray code! Gray code wraps with the <strong>top 2 MSBs inverted</strong>. (2) Resetting <code>empty &lt;= 1'b0;</code> allows a spurious underflow read right after reset!</div>
                `
              }
            ]
          },
          {
            id: 'fifod-ch4',
            title: 'Module 4: FIFO Variations & Tradeoffs',
            estMin: 9,
            sections: [
              {
                id: 'fifod_variants',
                title: '4.1 FWFT, Registered-Output, Packet, Width-Conversion, Deep vs Shallow',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>FIFO Variant</th><th>Key Property</th><th>Typical SoC Use Case</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Standard (1-cycle latency)</strong></td><td><code>rd_data</code> valid 1 cycle after <code>rd_en</code></td><td>Internal SRAM-backed buffers with simple pull timing</td></tr>
                        <tr><td><strong>FWFT / Fall-Through</strong></td><td>Head word visible immediately when <code>!empty</code>; <code>rd_en</code> acts as pop</td><td>Direct AXI-Stream / <code>VALID/READY</code> interface adaptation</td></tr>
                        <tr><td><strong>Registered-Output FIFO</strong></td><td>Adds output pipeline FF for clean timing closure</td><td>High-Fmax ASIC/FPGA block boundaries</td></tr>
                        <tr><td><strong>Packet FIFO</strong></td><td>Holds write commit pointer until <code>TLAST</code>/EOP; drops bad packets cleanly</td><td>Ethernet/PCIe/UFS framing &amp; CRC-checked store-and-forward</td></tr>
                        <tr><td><strong>Width-Conversion FIFO</strong></td><td>Asymmetric ports (e.g., 32b write → 128b read)</td><td>DMA / SerDes gearbox / memory bus adaptation</td></tr>
                        <tr><td><strong>Shallow vs Deep</strong></td><td>Shallow (2–16): FF registers; Deep (256+): SRAM macro / BRAM</td><td>Area/power optimization (avoid building 1024×64 from FFs!)</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          },
          {
            id: 'fifod-ch5',
            title: 'Module 5: Self-Checking FIFO Verification',
            estMin: 10,
            sections: [
              {
                id: 'fifod_tb',
                title: '5.1 Essential Test Plan & Simulation-Only Self-Checking Testbench',
                html: `
                  <div class="rtl-ref-note"><strong>Simulation-Only Code Notice:</strong> The testbench below is <em>non-synthesizable verification code</em> intended for simulation only. It has not been compiled or executed inside this browser.</div>
                  <ul>
                    <li><strong>Directed corners:</strong> Write-only until <code>full</code>; read-only until <code>empty</code>; overflow attempt (<code>wr_en=1</code> while <code>full</code>); underflow attempt (<code>rd_en=1</code> while <code>empty</code>); simultaneous R/W at 0, mid, full; reset mid-burst; pointer wraparound (multiple full cycles).</li>
                    <li><strong>Async ratio sweeps:</strong> Test <code>f_wr &gt;&gt; f_rd</code>, <code>f_wr &lt;&lt; f_rd</code>, near-equal drifting clocks (e.g., 10.0 ns vs 10.1 ns), and randomized phase offsets.</li>
                  </ul>
                  <span class="code-label">Simulation-Only SystemVerilog Testbench — Scoreboard Checking for sync_fifo</span>
                  <pre class="code-block">module tb_sync_fifo;
  localparam int DW = 16, DEPTH = 8;
  logic clk = 0, rst_n = 0, wr_en = 0, rd_en = 0, full, empty;
  logic [DW-1:0] wr_data, rd_data, ref_q[$];
  logic [$clog2(DEPTH+1)-1:0] count;
  int errors = 0;

  always #5 clk = ~clk;
  sync_fifo #(.DATA_W(DW), .DEPTH(DEPTH)) dut (.*);

  task automatic step(input bit do_w, input bit do_r, input logic [DW-1:0] d);
    bit pop_ok, push_ok;
    @(negedge clk);
    wr_en = do_w; rd_en = do_r; wr_data = d;
    push_ok = do_w &amp;&amp; !full;
    pop_ok  = do_r &amp;&amp; !empty;
    @(posedge clk); #1;
    if (push_ok) ref_q.push_back(d);
    if (pop_ok) begin
      logic [DW-1:0] expected = ref_q.pop_front();
      if (rd_data !== expected) begin
        $display("ERROR: got=%0h exp=%0h", rd_data, expected);
        errors++;
      end
    end
  endtask

  initial begin
    repeat (3) @(posedge clk);
    rst_n = 1;
    // Fill + overflow attempt + simultaneous R/W + wraparound + drain + underflow
    for (int i = 0; i &lt; DEPTH + 3; i++) step(1, 0, i[DW-1:0]);
    for (int i = 0; i &lt; 20; i++)        step($urandom_range(0,1), $urandom_range(0,1), $urandom());
    for (int i = 0; i &lt; DEPTH + 3; i++) step(0, 1, '0);
    $display("TB DONE — errors=%0d, leftover=%0d", errors, ref_q.size());
    $finish;
  end
endmodule</pre>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'ram-arch',
        name: 'RAM Architecture',
        code: 'RAM',
        category: 'RTL Design & Microarchitecture',
        level: '4 Modules • SRAM & RTL',
        accent: 'violet',
        description: 'Complete RAM architecture and RTL design: SRAM vs DRAM, single/simple-dual/true-dual port, sync vs async read, byte enable, read-during-write, memory inference, macros, wrappers, capacity math, arbitration & testbench.',
        chapters: [
          {
            id: 'rama-ch1',
            title: 'Module 1: RAM Fundamentals, Capacity Math & SRAM vs DRAM',
            estMin: 9,
            sections: [
              {
                id: 'rama_basics_math',
                title: '1.1 Address Width, Data Width, Capacity Math & SRAM vs DRAM',
                html: `
                  ${layers3('Choose SRAM vs DRAM &amp; port count from bandwidth/area targets.', 'Follow vendor-clean inference templates for BRAM/SRAM macros.', 'Spot read-during-write hazards, async-reset blockers &amp; missing byte enables.')}
                  <p>Random Access Memory stores <code>DEPTH = 2^ADDR_W</code> words, each <code>DATA_W</code> bits wide. Total capacity in bits is <code>DEPTH × DATA_W</code>; in bytes it is <code>(DEPTH × DATA_W) / 8</code>.</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Example RAM</th><th>Address Width</th><th>Data Width</th><th>Total Bits</th><th>Total Bytes</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">16 × 8</td><td class="mono">4 bits</td><td class="mono">8 bits</td><td class="mono">128 b</td><td class="mono">16 B</td></tr>
                        <tr><td class="mono">32 × 16</td><td class="mono">5 bits</td><td class="mono">16 bits</td><td class="mono">512 b</td><td class="mono">64 B</td></tr>
                        <tr><td class="mono">1024 × 32</td><td class="mono">10 bits</td><td class="mono">32 bits</td><td class="mono">32,768 b</td><td class="mono">4 KB</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <ul>
                    <li><strong>SRAM (6T bit-cell):</strong> Cross-coupled inverters, no refresh required, very fast (sub-ns to ns), used on-chip for caches, FIFOs, register files, and scratchpads. Lower density / higher cost per bit than DRAM.</li>
                    <li><strong>DRAM (1T1C bit-cell):</strong> Stores charge on a capacitor — ultra-high density, requires periodic <strong>refresh</strong> (<code>tREFI</code>/<code>tRFC</code>), destructive reads needing restore, row/column activation latency (<code>tRCD</code>/<code>tCL</code>/<code>tRP</code>).</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'rama-ch2',
            title: 'Module 2: Single-Port, Simple Dual-Port & True Dual-Port RAM',
            estMin: 12,
            sections: [
              {
                id: 'rama_sp_dp',
                title: '2.1 Single-Port & Dual-Port Architectures (+ Diagrams & RTL)',
                html: `
                  <div class="diagram-box">${D.ramSinglePort()}<div class="diagram-caption">Figure RAM-1 — Single-Port Synchronous RAM (1 shared address/enable port; 1 read OR 1 write per clock)</div></div>
                  <div class="diagram-box">${D.ramDualPort()}<div class="diagram-caption">Figure RAM-2 — Dual-Port / Dual-Clock RAM (Simple Dual-Port: 1W+1R; True Dual-Port: 2 independent RW ports)</div></div>
                  <ul>
                    <li><strong>Single-Port (1P):</strong> Smallest macro area; one address bus shared by read and write.</li>
                    <li><strong>Simple Dual-Port (SDP / 1W1R):</strong> Dedicated write port + dedicated read port (optionally separate clocks <code>wr_clk</code>/<code>rd_clk</code>) — the exact backing store of FIFOs!</li>
                    <li><strong>True Dual-Port (TDP / 2RW):</strong> Two independent full read/write ports; largest area, requires conflict handling when both ports target the same address simultaneously.</li>
                    <li><strong>Sync vs Async read:</strong> <em>Synchronous read</em> registers the address/data on <code>posedge clk</code> (1-cycle read latency, infers FPGA BRAM / ASIC SRAM macros). <em>Asynchronous read</em> updates <code>dout</code> combinationally (0-cycle latency, infers LUT/distributed RAM or registers — never large SRAM macros!).</li>
                  </ul>
                  <span class="code-label">Layer 2 — Synthesizable Parameterized Single-Port Sync RAM w/ Byte Enables</span>
                  <pre class="code-block">module sp_ram_be #(
  parameter int DATA_W = 32,
  parameter int DEPTH  = 1024,          // 1024x32 = 4 KB (use 16,8 or 32,16 too!)
  localparam int AW    = $clog2(DEPTH),
  localparam int NB    = DATA_W / 8
) (
  input  logic              clk,
  input  logic              en,
  input  logic              we,
  input  logic [NB-1:0]     be,         // Byte enable mask (1 bit per 8-bit lane)
  input  logic [AW-1:0]     addr,
  input  logic [DATA_W-1:0] din,
  output logic [DATA_W-1:0] dout
);
  logic [DATA_W-1:0] mem [0:DEPTH-1];

  // NO async reset on 'mem' so synthesis infers SRAM/BRAM cleanly!
  always_ff @(posedge clk) begin
    if (en) begin
      if (we) begin
        for (int b = 0; b &lt; NB; b++) begin
          if (be[b]) mem[addr][b*8 +: 8] &lt;= din[b*8 +: 8];
        end
      end
      dout &lt;= mem[addr]; // READ-FIRST (returns old word during write)
    end
  end
endmodule</pre>
                  <div class="rtl-bug-card"><strong>❌ Layer 3 — Inference-Breaking Bug:</strong> Adding <code>always_ff @(posedge clk or negedge rst_n) if (!rst_n) for (i=0;i&lt;DEPTH;i++) mem[i] &lt;= '0;</code> prevents FPGA Block RAM / ASIC SRAM macro inference and explodes into thousands of flip-flops!</div>
                `
              }
            ]
          },
          {
            id: 'rama-ch3',
            title: 'Module 3: Read-During-Write, Macros, Wrappers & Initialization',
            estMin: 10,
            sections: [
              {
                id: 'rama_rdw_macros',
                title: '3.1 Read-During-Write Modes, Wrappers & Memory Initialization',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Mode</th><th>Same-Address R+W Output</th><th>Typical Behavior</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Read-First (Old Data)</strong></td><td>Returns previous stored value</td><td>Naturally produced by NBA <code>mem[addr] &lt;= din; dout &lt;= mem[addr];</code></td></tr>
                        <tr><td><strong>Write-First (Bypass)</strong></td><td>Returns newly written value</td><td>Bypass mux forwards <code>din</code> directly to <code>dout</code></td></tr>
                        <tr><td><strong>No-Change</strong></td><td>Holds previous <code>dout</code></td><td>Read assignment gated by <code>else dout &lt;= mem[addr];</code></td></tr>
                      </tbody>
                    </table>
                  </div>
                  <ul>
                    <li><strong>Memory Macros &amp; Wrappers:</strong> Production ASICs rarely infer large SRAMs directly; they instantiate foundry-compiled SRAM macros inside a thin <strong>RAM wrapper</strong> module that isolates pin polarity, BIST/MBIST muxes, redundancy, ECC/parity, power-gating pins, and FPGA behavioral fallback.</li>
                    <li><strong>Initialization:</strong> Simulation models and FPGA bitstreams can load initial contents with <code>$readmemh("init.hex", mem);</code>. ASIC SRAM macros power up with <strong>unknown/X contents</strong> — never assume zeroed RAM in ASIC silicon!</li>
                    <li><strong>Same-address dual-port conflict:</strong> Simultaneous write+write to the same address is <em>undefined/corrupt</em>; simultaneous write+read across async clocks may return mixed old/new bits. Protect with arbitration or bypass/forwarding logic!</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'rama-ch4',
            title: 'Module 4: RAM Controllers, Arbitration & Testbench',
            estMin: 10,
            sections: [
              {
                id: 'rama_ctrl_tb',
                title: '4.1 RAM Arbitration, Access Conflicts & Verification Testbench',
                html: `
                  <p>When multiple masters (e.g., CPU, DMA, display engine) share a single-port SRAM, a <strong>RAM controller</strong> sequences requests through an <strong>arbiter</strong>, tracks read latency (1–2 cycles), handles byte enables, and stalls losing requestors with <code>ready=0</code> so zero accesses are dropped.</p>
                  <div class="rtl-ref-note"><strong>Simulation-Only Testbench:</strong> Tests <code>sp_ram_be</code> byte-enable masking, read-first timing (1-cycle latency), and full address-range write/readback. Not executed in browser.</div>
                  <pre class="code-block">module tb_sp_ram_be;
  logic clk = 0, en = 0, we = 0;
  logic [3:0] be = 4'b1111;
  logic [3:0] addr = '0;
  logic [31:0] din = '0, dout;
  always #5 clk = ~clk;

  sp_ram_be #(.DATA_W(32), .DEPTH(16)) dut (.*);

  initial begin
    // 1. Full-word write 0xAABBCCDD to addr 4
    @(negedge clk); en = 1; we = 1; be = 4'b1111; addr = 4; din = 32'hAABB_CCDD;
    // 2. Partial byte write: update ONLY byte[1] to 0x99 (expect 0xAABB99DD)
    @(negedge clk); be = 4'b0010; din = 32'h0000_9900;
    // 3. Read back (1-cycle sync latency)
    @(negedge clk); we = 0; be = 4'b0000;
    @(posedge clk); #1;
    if (dout !== 32'hAABB_99DD) $display("FAIL: dout=%08h", dout);
    else                        $display("PASS: byte-enable verified!");
    $finish;
  end
endmodule</pre>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'flow-ctrl',
        name: 'Flow Control & Backpressure',
        code: 'FLOW',
        category: 'RTL Design & Microarchitecture',
        level: '4 Modules • Skid & Credits',
        accent: 'primary',
        description: 'Producer → FIFO → Consumer flow control, AXI VALID/READY stability rules, pipeline stalls, backpressure propagation, registered ready, zero-bubble skid buffers, credit-based & on/off flow control, deadlock and starvation.',
        chapters: [
          {
            id: 'flowc-ch1',
            title: 'Module 1: Flow Control Taxonomy & Producer-FIFO-Consumer',
            estMin: 10,
            sections: [
              {
                id: 'flowc_taxonomy',
                title: '1.1 Why Flow Control Exists: Ready/Valid, Credit-Based & On/Off',
                html: `
                  ${layers3('Prevent buffer overflow &amp; data loss across variable-latency pipelines.', 'Decouple forward VALID/DATA from backward READY with skid buffers.', 'Catch dropped beats when VALID withdraws early during !READY.')}
                  <div class="diagram-box">${D.flowBackpressureChain()}<div class="diagram-caption">Figure FLOW-1 — Producer → FIFO Buffer → Consumer with READY/VALID Backpressure Chain</div></div>
                  <p>Without flow control, a fast producer overflows a slower consumer's buffer and silently corrupts packets or memory writes. SoC interconnects use three primary hardware flow-control schemes:</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Mechanism</th><th>How It Works</th><th>Best Use Case</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Ready / Valid Handshake</strong></td><td>Beat transfers only when <code>valid &amp;&amp; ready</code> on <code>posedge clk</code></td><td>Local on-chip interfaces (AXI4, AXI-Stream, pipelines)</td></tr>
                        <tr><td><strong>Credit-Based</strong></td><td>Sender spends credits per packet/flit; receiver returns credits as buffer frees</td><td>Long-latency links &amp; NoCs (PCIe DLLP, UniPro L2/L4, routers)</td></tr>
                        <tr><td><strong>On/Off (XON/XOFF / Almost-Full)</strong></td><td>Receiver asserts <code>stop</code> watermark leaving headroom for in-flight beats</td><td>Wide buses with pipelined senders that cannot halt in 1 cycle</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          },
          {
            id: 'flowc-ch2',
            title: 'Module 2: AXI VALID/READY Rules & Backpressure Deep Dive',
            estMin: 11,
            sections: [
              {
                id: 'flowc_valid_ready_rules',
                title: '2.1 Stability, Deadlock Freedom & Backpressure Scenarios',
                html: `
                  <div class="diagram-box">${D.axiHandshakeWave()}<div class="diagram-caption">Figure FLOW-2 — VALID/READY Handshake Timing: payload stays strictly frozen during backpressure cycles (READY=0)</div></div>
                  <ul>
                    <li><strong>Golden Stability Rule:</strong> Once a producer asserts <code>VALID=1</code>, it <strong>MUST NOT deassert VALID or change DATA</strong> until a rising clock edge where <code>VALID &amp;&amp; READY</code> is true!</li>
                    <li><strong>No combinational loop (Deadlock Freedom):</strong> A producer must <em>never</em> wait for <code>READY</code> before asserting <code>VALID</code> (because a consumer is legally allowed to wait for <code>VALID</code> before raising <code>READY</code>).</li>
                    <li><strong>Consumer not ready:</strong> Producer holds <code>VALID=1</code> and keeps <code>DATA</code> constant across every stall cycle.</li>
                    <li><strong>FIFO full → upstream backpressure:</strong> As soon as the consumer stalls, the FIFO fills up until <code>full=1</code>, pulling producer <code>ready = ~full = 0</code> so zero words are lost.</li>
                    <li><strong>Throughput impact:</strong> Peak bandwidth is 1 beat/cycle. Adding a bubble every stalled cycle drops throughput to <code>1 / (1 + stall_cycles)</code>.</li>
                  </ul>
                  <div class="rtl-bug-card"><strong>❌ Layer 3 — Fatal Handshake Bug:</strong> Writing <code>if (in_valid) data_q &lt;= in_data;</code> without checking <code>in_ready</code>! During a downstream stall, the next word overwrites the waiting word — silent data loss! Correct condition is <code>if (in_valid &amp;&amp; in_ready)</code>.</div>
                `
              }
            ]
          },
          {
            id: 'flowc-ch3',
            title: 'Module 3: Two-Stage Pipelines & Stall Propagation',
            estMin: 10,
            sections: [
              {
                id: 'flowc_pipeline_stall',
                title: '3.1 Backpressure Propagation Across Pipeline Stages',
                html: `
                  <div class="diagram-box">${D.twoStagePipeline()}<div class="diagram-caption">Figure FLOW-3 — Two-Stage Pipeline with Enable-Gated Stall Propagation (ready = ~valid || next_ready)</div></div>
                  <p>In a valid/ready pipeline, stage <em>i</em> can accept a new word if either (a) its output register is currently <strong>empty</strong> (<code>~valid_q</code>), OR (b) downstream is accepting the current word on this very edge (<code>next_ready</code>). That allows empty bubble slots to collapse cleanly when downstream stalls!</p>
                  <span class="code-label">Layer 2 — Synthesizable Ready/Valid Pipeline Stage (Forward-Registered)</span>
                  <pre class="code-block">module rv_pipe_stage #(
  parameter int DATA_W = 32
) (
  input  logic              clk, rst_n,
  input  logic              s_valid,
  input  logic [DATA_W-1:0] s_data,
  output logic              s_ready,
  output logic              m_valid,
  output logic [DATA_W-1:0] m_data,
  input  logic              m_ready
);
  assign s_ready = !m_valid || m_ready;

  always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      m_valid &lt;= 1'b0;
      m_data  &lt;= '0;
    end else if (s_ready) begin
      m_valid &lt;= s_valid;
      if (s_valid) m_data &lt;= s_data;
    end
  end
endmodule</pre>
                  <p><strong>Timing limitation:</strong> Notice <code>s_ready</code> depends combinationally on <code>m_ready</code>. Chaining 8 stages creates a long combinational backward <code>ready</code> path across the chip! Fix that with a <strong>Skid Buffer</strong> below.</p>
                `
              }
            ]
          },
          {
            id: 'flowc-ch4',
            title: 'Module 4: Skid Buffers, Elastic Buffers & Credit Control',
            estMin: 13,
            sections: [
              {
                id: 'flowc_skid_buffer',
                title: '4.1 Full-Bandwidth 2-Entry Skid Buffer (Breaks Combinational READY)',
                html: `
                  <div class="diagram-box">${D.skidBufferArch()}<div class="diagram-caption">Figure FLOW-4 — Full-Bandwidth 2-Entry Skid Buffer: registers BOTH forward VALID/DATA and backward READY with zero bubble loss</div></div>
                  <p>A <strong>skid buffer</strong> (also called a <em>fully registered AXI register slice</em>) breaks timing paths in <strong>both</strong> directions (forward <code>valid/data</code> and backward <code>ready</code>) while preserving 100% throughput (1 beat/cycle). Its extra 1-entry "skid" register catches the single beat already in flight on the exact cycle <code>m_ready</code> drops to <code>0</code>.</p>
                  <span class="code-label">Layer 2 — Synthesizable Full-Bandwidth Skid Buffer (Zero Combinational Ready Path)</span>
                  <pre class="code-block">module skid_buffer #(
  parameter int DATA_W = 32
) (
  input  logic              clk, rst_n,
  input  logic              s_valid,
  input  logic [DATA_W-1:0] s_data,
  output logic              s_ready,     // Registered! Zero comb dependency on m_ready
  output logic              m_valid,
  output logic [DATA_W-1:0] m_data,
  input  logic              m_ready
);
  logic              skid_valid_q;
  logic [DATA_W-1:0] skid_data_q;
  logic              m_fire, s_fire;

  assign s_ready = !skid_valid_q;        // Can accept whenever skid slot is empty!
  assign s_fire  = s_valid &amp;&amp; s_ready;
  assign m_fire  = m_valid &amp;&amp; m_ready;

  always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      m_valid      &lt;= 1'b0;
      m_data       &lt;= '0;
      skid_valid_q &lt;= 1'b0;
      skid_data_q  &lt;= '0;
    end else begin
      if (m_fire) begin
        if (skid_valid_q) begin
          // Drain skid register into output register first (preserves order!)
          m_valid      &lt;= 1'b1;
          m_data       &lt;= skid_data_q;
          skid_valid_q &lt;= 1'b0;
        end else if (s_fire) begin
          m_valid &lt;= 1'b1;
          m_data  &lt;= s_data;
        end else begin
          m_valid &lt;= 1'b0;
        end
      end else if (s_fire) begin
        if (!m_valid) begin
          m_valid &lt;= 1'b1;
          m_data  &lt;= s_data;
        end else begin
          // Output stalled (m_valid=1, m_ready=0): park incoming beat in skid slot!
          skid_valid_q &lt;= 1'b1;
          skid_data_q  &lt;= s_data;
        end
      end
    end
  end
endmodule</pre>
                  <ul>
                    <li><strong>Skid buffer vs FIFO:</strong> A skid buffer is strictly a <strong>2-entry</strong> timing-closure register slice optimized for zero-bubble registered <code>ready</code>. A FIFO has arbitrary depth (4–4096+) to absorb sustained burst-rate mismatches or cross clock domains.</li>
                    <li><strong>Credit-based flow control math:</strong> Initialize sender credits to receiver buffer depth <code>C_init</code>. Decrement by 1 on send; increment by 1 when credit-return arrives. Keep <code>C_init &gt;= round_trip_latency_cycles</code> to sustain 100% link utilization without stalling!</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'rtl-fundamentals',
        name: 'RTL Design Fundamentals',
        code: 'RTL+',
        category: 'RTL Design & Microarchitecture',
        level: '4 Modules • FSM, Arb & Lint',
        accent: 'amber',
        description: 'Essential SoC RTL building blocks: handshake protocols (4-phase, 2-phase, req/ack, valid/ready), Moore/Mealy FSM design & safe recovery, fixed/round-robin/weighted arbitration, blocking vs nonblocking, latches, resets, width/signedness & lint hygiene.',
        chapters: [
          {
            id: 'rtlf-ch1',
            title: 'Module 1: Handshake Mechanisms (Req/Ack, 4-Phase & 2-Phase)',
            estMin: 8,
            sections: [
              {
                id: 'rtlf_handshakes',
                title: '1.1 Request/Acknowledge, 4-Phase Level vs 2-Phase Toggle Handshakes',
                html: `
                  ${layers3('Choose 2-phase vs 4-phase vs valid/ready from latency &amp; CDC needs.', 'Model clean synchronous state transitions with zero combinational loops.', 'Spot deadlock wait-cycles and stuck-ack hangs.')}
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Protocol</th><th>Sequence</th><th>Pros / Cons</th></tr></thead>
                      <tbody>
                        <tr><td><strong>4-Phase (Return-to-Zero)</strong></td><td>1. <code>req↑</code> → 2. <code>ack↑</code> → 3. <code>req↓</code> → 4. <code>ack↓</code></td><td>Simple level-based logic; extra return-to-zero phase halves raw rate</td></tr>
                        <tr><td><strong>2-Phase (Transition / Toggle)</strong></td><td>1. <code>req</code> toggles → 2. <code>ack</code> toggles (every transition = 1 transfer)</td><td>Higher throughput (no return-to-zero); slightly trickier edge tracking</td></tr>
                        <tr><td><strong>Valid / Ready</strong></td><td>Single-cycle handshake whenever <code>valid &amp;&amp; ready</code></td><td>1 beat/cycle full-rate streaming; strict hold rule during <code>!ready</code></td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          },
          {
            id: 'rtlf-ch2',
            title: 'Module 2: FSM Design & Illegal State Recovery',
            estMin: 10,
            sections: [
              {
                id: 'rtlf_fsm_design',
                title: '2.1 Moore vs Mealy, Encodings & 3-Block Safe FSM Template',
                html: `
                  <div class="diagram-box">${D.fsmStateDiagram()}<div class="diagram-caption">Figure RTL-1 — 4-State Protocol FSM (IDLE → REQ → BUSY → DONE) with Safe Illegal-State Recovery to IDLE</div></div>
                  <ul>
                    <li><strong>Moore vs Mealy:</strong> Moore outputs depend only on current state (glitch-free, +1 cycle latency). Mealy outputs depend on state + inputs (same-cycle reaction, risk of glitches/loops if unregistered).</li>
                    <li><strong>Encoding choice:</strong> <strong>One-Hot</strong> (<code>N</code> FFs) for fast FPGA LUTs; <strong>Binary</strong> (<code>⌈log2(N)⌉</code> FFs) for compact ASIC area; <strong>Gray</strong> for low switching power.</li>
                  </ul>
                  <span class="code-label">Layer 2 — Synthesizable SystemVerilog 2-Block Moore FSM w/ Safe Default</span>
                  <pre class="code-block">module proto_fsm (
  input  logic clk, rst_n,
  input  logic start, ready, last, ack,
  output logic valid, run, done
);
  typedef enum logic [1:0] {
    S_IDLE = 2'b00,
    S_REQ  = 2'b01,
    S_BUSY = 2'b10,
    S_DONE = 2'b11
  } state_e;

  state_e state_q, state_d;

  always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) state_q &lt;= S_IDLE;
    else        state_q &lt;= state_d;
  end

  always_comb begin
    state_d = state_q; // Prevent unintended latches!
    valid   = 1'b0;
    run     = 1'b0;
    done    = 1'b0;
    unique case (state_q)
      S_IDLE: if (start) state_d = S_REQ;
      S_REQ:  begin valid = 1'b1; if (ready) state_d = S_BUSY; end
      S_BUSY: begin run   = 1'b1; if (last)  state_d = S_DONE; end
      S_DONE: begin done  = 1'b1; if (ack)   state_d = S_IDLE; end
      default: state_d = S_IDLE; // Illegal-state recovery
    endcase
  end
endmodule</pre>
                `
              }
            ]
          },
          {
            id: 'rtlf-ch3',
            title: 'Module 3: Arbitration & Priority Logic',
            estMin: 10,
            sections: [
              {
                id: 'rtlf_arbiter',
                title: '3.1 Fixed Priority vs Round-Robin vs Weighted Round-Robin',
                html: `
                  <div class="diagram-box">${D.rrArbiterArch()}<div class="diagram-caption">Figure RTL-2 — Mask-Based Round-Robin Arbiter (guarantees fairness and prevents starvation)</div></div>
                  <ul>
                    <li><strong>Fixed Priority:</strong> Requestor 0 always beats 1, 2, 3. Lowest hardware cost, but high-rate requestor 0 can <strong>starve</strong> lower-priority requestors indefinitely!</li>
                    <li><strong>Round-Robin (RR):</strong> After granting requestor <code>k</code>, rotate priority mask so <code>k+1</code> becomes highest next cycle. Guarantees bounded worst-case wait of <code>N-1</code> grants (starvation-free!).</li>
                    <li><strong>Weighted Round-Robin (WRR):</strong> Assigns bandwidth credits/weights per master (e.g., GPU gets 4 slots, CPU gets 2, DMA gets 1) for QoS fairness.</li>
                  </ul>
                  <span class="code-label">Layer 2 — Synthesizable N-Input Mask-Based Round-Robin Arbiter</span>
                  <pre class="code-block">module rr_arbiter #(
  parameter int N = 4
) (
  input  logic         clk, rst_n,
  input  logic [N-1:0] req,
  output logic [N-1:0] gnt     // Strictly one-hot or zero
);
  logic [N-1:0] mask_q, req_masked;
  logic [N-1:0] gnt_masked, gnt_raw;

  // Classic isolate-lowest-set-bit trick: x &amp; (~x + 1)
  assign req_masked = req &amp; mask_q;
  assign gnt_masked = req_masked &amp; (~req_masked + 1'b1);
  assign gnt_raw    = req        &amp; (~req        + 1'b1);
  assign gnt        = (|req_masked) ? gnt_masked : gnt_raw;

  // Update mask to enable strictly bits HIGHER than the current winner
  always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) mask_q &lt;= '1; // All eligible at reset
    else if (|gnt) begin
      // ~( (gnt - 1) | gnt ) sets bits strictly above the granted bit; wraps to '1 when MSB wins
      mask_q &lt;= ~((gnt - 1'b1) | gnt);
      if (gnt[N-1]) mask_q &lt;= '1;
    end
  end
endmodule</pre>
                `
              }
            ]
          },
          {
            id: 'rtlf-ch4',
            title: 'Module 4: RTL Coding Guidelines, Synthesis & Lint Hygiene',
            estMin: 9,
            sections: [
              {
                id: 'rtlf_coding_lint',
                title: '4.1 Top 10 Lint & Synthesis Pitfalls (With Fixes)',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Hazard / Lint Class</th><th>Why It Breaks Hardware / Sim</th><th>Clean Fix</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Blocking <code>=</code> in <code>always_ff</code></strong></td><td>Simulation race; collapses pipeline stages</td><td>Always use nonblocking <code>&lt;=</code> in sequential blocks</td></tr>
                        <tr><td><strong>Nonblocking <code>&lt;=</code> in <code>always_comb</code></strong></td><td>Delays combinational updates, breaks delta cycles</td><td>Always use blocking <code>=</code> in combinational blocks</td></tr>
                        <tr><td><strong>Unintended Latch</strong></td><td>Missing <code>else</code> / <code>default</code> forces level-sensitive memory</td><td>Assign default values at the top of <code>always_comb</code></td></tr>
                        <tr><td><strong>Multiple Drivers</strong></td><td>Same signal assigned in two <code>always</code> blocks</td><td>Single procedural owner per variable (<code>always_ff</code>/<code>always_comb</code> catches it!)</td></tr>
                        <tr><td><strong>Width Mismatch</strong></td><td>Silent truncation or zero-extension drops MSBs</td><td>Use explicit sized literals (<code>8'd1</code>) and matching casts</td></tr>
                        <tr><td><strong>Signed / Unsigned Mix</strong></td><td>One unsigned operand forces the entire expression unsigned!</td><td>Declare both sides explicitly or cast with <code>$signed()</code></td></tr>
                        <tr><td><strong>Async Reset on Datapath RAM</strong></td><td>Blocks SRAM/BRAM macro inference</td><td>Reset control/pointers/valid flags; skip reset on large arrays</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'axi4',
        name: 'AMBA AXI4',
        code: 'AXI4',
        category: 'AMBA Protocols',
        level: 'Flagship • 15 Chapters',
        accent: 'primary',
        description: 'Complete 15-module AMBA AXI4 master track: all 5 channels, signals, timing diagrams, bursts, 4KB/unaligned rules, IDs/ordering, exclusive accesses, FSMs, skid buffers, RTL, SVA verification, debug playbook, and interview mastery.',
        chapters: [
          {
            id: 'axi-ch1',
            title: 'Chapter 1: Introduction, Architecture & Global Signals',
            estMin: 10,
            sections: [
              {
                id: 'axi_overview_usecases',
                title: '1.0 Why AMBA AXI4 Dominates Modern SoCs',
                html: `
                  <p><strong>AMBA AXI4</strong> (Advanced eXtensible Interface 4, ARM IHI 0022) is the dominant high-bandwidth, low-latency on-chip interconnect protocol inside CPUs, GPUs, AI accelerators, DDR memory controllers, NVMe/UFS storage subsystems, and FPGA SoCs.</p>
                  <ul>
                    <li><strong>Full-duplex concurrency:</strong> Completely separate Read (AR, R) and Write (AW, W, B) channels allow simultaneous bidirectional bandwidth.</li>
                    <li><strong>Address/Data decoupling:</strong> Multiple outstanding addresses can be issued before data arrives, hiding DRAM/interconnect latency.</li>
                    <li><strong>Burst-based throughput:</strong> Up to <strong>256 beats</strong> per INCR burst (up to 1024-bit data width) amortizes command overhead.</li>
                    <li><strong>Out-of-order completion:</strong> Transaction IDs (<code>AWID/BID</code>, <code>ARID/RID</code>) allow fast subordinates to respond without waiting behind slow peripherals.</li>
                    <li><strong>Spec vs Implementation:</strong> Channel rules, signals, encodings, and dependencies are <em>mandatory specification requirements</em>; FIFO sizing, skid buffers, and arbiter policies are <em>RTL implementation choices</em>.</li>
                  </ul>
                  <div class="callout info"><div class="callout-title">Interview Framing</div>When asked "Why AXI over AHB?", lead with <strong>5 independent channels</strong>, <strong>multiple outstanding transactions</strong>, <strong>out-of-order ID-based responses</strong>, and <strong>register-slice friendliness</strong> for GHz timing closure.</div>
                `
              },
              {
                id: 'axi_clock_reset',
                title: '1.1 AXI Global Clock & Reset Signals',
                html: `
                  <p>Every AMBA AXI4 interface is fully synchronous to a single global clock (<strong>ACLK</strong>) and uses an <strong>active-low global reset (ARESETn)</strong>. All signal transitions are sampled on the rising edge of <code>ACLK</code>.</p>
                  ${sigTable([
                    ['ACLK', 'Input', 'AXI global clock signal; all inputs/outputs are sampled on its rising edge.'],
                    ['ARESETn', 'Input', 'Active-low reset signal. May be asserted asynchronously, but must be deasserted synchronously to ACLK.']
                  ])}
                  <div class="diagram-box">${D.axiChannels()}<div class="diagram-caption">Figure 1.1 — AMBA AXI4 Five Independent Point-to-Point Channels</div></div>
                  <div class="callout info"><div class="callout-title">Engineering Rule</div>During <code>ARESETn == 0</code>, the Manager must drive <strong>AWVALID, WVALID, and ARVALID LOW</strong>, and the Subordinate must drive <strong>BVALID and RVALID LOW</strong>.</div>
                `
              },
              {
                id: 'write_address',
                title: '1.2 Write Address Channel (AW)',
                html: `
                  <p>The <strong>Write Address (AW) channel</strong> carries control information and the starting address of a write burst from the Manager (Master) to the Subordinate (Slave).</p>
                  ${sigTable([
                    ['AWID', 'Input', 'Write address transaction ID tag for ordering and out-of-order completion.'],
                    ['AWADDR', 'Input', 'Starting byte address of the first transfer (beat) in the write burst.'],
                    ['AWLEN', 'Input', 'Burst length minus 1 (0–255 → 1 to 256 beats in AXI4).'],
                    ['AWSIZE', 'Input', 'Burst size: bytes per beat = 2^AWSIZE (e.g., 3’b010 = 4 bytes).'],
                    ['AWBURST', 'Input', 'Burst type: 2’b00 FIXED, 2’b01 INCR, 2’b10 WRAP.'],
                    ['AWVALID', 'Input', 'Indicates that the Manager is presenting a valid write address and control signals.'],
                    ['AWREADY', 'Output', 'Indicates that the Subordinate is ready to accept the write address.']
                  ])}
                  <p>Because AW is independent of W, the Manager can issue write addresses <em>ahead of</em> write data (outstanding writes) to hide memory latency.</p>
                `
              },
              {
                id: 'write_data',
                title: '1.3 Write Data Channel (W)',
                html: `
                  <p>The <strong>Write Data (W) channel</strong> transfers the actual payload bytes, byte-enable strobes, and the end-of-burst marker from Manager to Subordinate.</p>
                  ${sigTable([
                    ['WDATA', 'Input', 'Write data bus (width typically 32, 64, 128, 256, 512, or 1024 bits).'],
                    ['WSTRB', 'Input', 'Write byte strobes (1 bit per 8-bit lane); WSTRB[n]=1 enables byte lane n.'],
                    ['WLAST', 'Input', 'Asserted HIGH on the final transfer (beat) of the write burst.'],
                    ['WVALID', 'Input', 'Indicates that write data, strobes, and WLAST are valid.'],
                    ['WREADY', 'Output', 'Indicates that the Subordinate can accept write data this cycle.']
                  ])}
                  <div class="callout"><div class="callout-title">AXI4 vs AXI3 Difference</div>AXI4 removed the <strong>WID</strong> signal from the W channel. Write data bursts must follow the exact order in which their corresponding AW addresses were issued.</div>
                `
              },
              {
                id: 'write_response',
                title: '1.4 Write Response Channel (B)',
                html: `
                  <p>After the Subordinate receives the complete write burst (all beats through <code>WLAST</code>), it returns <strong>one write response</strong> on the B channel—never one per beat.</p>
                  ${sigTable([
                    ['BID', 'Output', 'Response ID matching the AWID of the completed write transaction.'],
                    ['BRESP', 'Output', 'Write status: OKAY (00), EXOKAY (01), SLVERR (10), DECERR (11).'],
                    ['BVALID', 'Output', 'Indicates that a valid write response is available on BID/BRESP.'],
                    ['BREADY', 'Input', 'Indicates that the Manager can accept the write response.']
                  ])}
                  <p>Remember: <strong>SLVERR</strong> means the target slave was reached but signaled an internal error (e.g., write-only violation or FIFO overflow), whereas <strong>DECERR</strong> is returned by the interconnect when no slave maps to the address.</p>
                `
              },
              {
                id: 'read_channels',
                title: '1.5 Read Address (AR) & Read Data (R) Channels',
                html: `
                  <p>Read transactions use two dedicated channels—<strong>AR</strong> (Manager → Subordinate) and <strong>R</strong> (Subordinate → Manager)—allowing simultaneous full-duplex reads and writes.</p>
                  ${sigTable([
                    ['ARVALID', 'Input', 'Indicates that the Manager is presenting a valid read address and control info.'],
                    ['ARREADY', 'Output', 'Indicates that the Subordinate is ready to accept the read address.'],
                    ['ARADDR / ARLEN', 'Input', 'Start address and beat count minus 1 (up to 256 beats for INCR).'],
                    ['RID', 'Output', 'Read data ID matching the originating ARID (supports interleaving across IDs).'],
                    ['RDATA', 'Output', 'Read data returned by the Subordinate.'],
                    ['RRESP', 'Output', 'Per-beat read response (OKAY, EXOKAY, SLVERR, DECERR).'],
                    ['RLAST', 'Output', 'Asserted HIGH on the last beat of the read burst.'],
                    ['RVALID', 'Output', 'Indicates that read data and response are available.'],
                    ['RREADY', 'Input', 'Indicates that the Manager can accept read data.']
                  ])}
                  <div class="callout tip"><div class="callout-title">Key Distinction</div>Unlike writes (which send one <code>BRESP</code> per burst), reads send <strong>RRESP on every beat</strong>, allowing mixed status codes within a single burst.</div>
                `
              }
            ]
          },
          {
            id: 'axi-ch2',
            title: 'Chapter 2: Handshake & Channel Rules',
            estMin: 7,
            sections: [
              {
                id: 'handshake_mechanism',
                title: '2.1 VALID / READY Handshake Mechanism',
                html: `
                  <p>All five AXI4 channels share the exact same two-way flow-control rule: a transfer (beat) occurs <strong>if and only if BOTH <code>VALID == 1</code> and <code>READY == 1</code> on a rising edge of <code>ACLK</code></strong>.</p>
                  <div class="diagram-box">${D.axiHandshakeWave()}<div class="diagram-caption">Figure 2.1 — VALID-before-READY handshake: data transfers only at T3 and T6 when both signals are HIGH</div></div>
                  <ul>
                    <li><strong>VALID before READY:</strong> Transmitter asserts VALID and holds payload steady; transfer completes when receiver raises READY.</li>
                    <li><strong>READY before VALID:</strong> Receiver raises READY in advance; transfer completes in 0 wait cycles once VALID rises.</li>
                    <li><strong>Simultaneous:</strong> Both assert in the same cycle and transfer on that rising edge.</li>
                  </ul>
                `
              },
              {
                id: 'stability_deadlock',
                title: '2.2 Payload Stability & Deadlock Avoidance Rules',
                html: `
                  <p>To eliminate combinational loops and guarantee deadlock-free interconnects, AXI4 enforces strict handshake dependency rules:</p>
                  <ul>
                    <li><strong>Stability Rule:</strong> Once a transmitter asserts <code>VALID</code>, it <strong>MUST keep VALID HIGH and payload stable</strong> until the handshake completes (<code>VALID &amp;&amp; READY</code>).</li>
                    <li><strong>Master Rule:</strong> A Manager must NOT wait for <code>AWREADY</code>/<code>WREADY</code>/<code>ARREADY</code> before asserting <code>VALID</code>.</li>
                    <li><strong>Slave Rule:</strong> A Subordinate MAY wait for <code>VALID</code> before asserting <code>READY</code>, or drive <code>READY</code> high by default.</li>
                    <li><strong>Write Response Rule:</strong> Subordinate must NOT assert <code>BVALID</code> until the final write data handshake (<code>WVALID &amp;&amp; WREADY &amp;&amp; WLAST</code>) has occurred (and AW accepted).</li>
                    <li><strong>Read Data Rule:</strong> Subordinate must NOT assert <code>RVALID</code> before accepting the read address (<code>ARVALID &amp;&amp; ARREADY</code>).</li>
                  </ul>
                  <div class="callout"><div class="callout-title">Classic Interview Trap</div>If Master waits for READY before raising VALID <strong>and</strong> Slave waits for VALID before raising READY, the channel enters permanent <strong>combinational deadlock</strong>.</div>
                `
              },
              {
                id: 'reset_timing_rules',
                title: '2.3 Reset Behavior & First Valid Edge',
                html: `
                  <p>During assertion of <code>ARESETn</code>, all five <code>*VALID</code> signals must be held LOW. All <code>*READY</code> signals are don't-care during reset.</p>
                  <p>The earliest cycle a Manager or Subordinate may drive a <code>*VALID</code> signal HIGH is on the <strong>first rising edge of ACLK AFTER ARESETn goes HIGH</strong>. Violating this fails formal/VIP assertions immediately.</p>
                  <span class="code-label">SystemVerilog Assertion (SVA) — Payload Stability</span>
                  <pre class="code-block">property p_aw_stable;
  @(posedge ACLK) disable iff (!ARESETn)
  (AWVALID && !AWREADY) |=> (AWVALID && $stable(AWADDR) && $stable(AWLEN));
endproperty
assert property (p_aw_stable);</pre>
                `
              },
              {
                id: 'axi_interactive_wave',
                title: '2.4 Interactive Clock-by-Clock AXI4 Data Transfer Lab',
                html: `
                  <p>Switch <strong>CLOCK: ON</strong> below to watch real AXI4 data transfers step forward <strong>one rising clock edge at a time</strong>. Try toggling <strong>FORCE STALL: ON</strong> mid-burst to freeze <code>READY = 0</code> and see the mandatory payload-stability rule in action.</p>
                  <div data-axi-wavesim="write_stall"></div>
                `
              }
            ]
          },
          {
            id: 'axi-ch3',
            title: 'Chapter 3: Burst Transactions & Addressing',
            estMin: 8,
            sections: [
              {
                id: 'burst_types',
                title: '3.1 FIXED, INCR, and WRAP Burst Types',
                html: `
                  <p>AXI4 defines three burst addressing modes encoded on the 2-bit <code>AWBURST</code> / <code>ARBURST</code> signal:</p>
                  <ul>
                    <li><strong>FIXED (2'b00):</strong> Address remains constant for every beat. Ideal for accessing a fixed-address FIFO or peripheral data register. Max length in AXI4: <strong>16 beats</strong>.</li>
                    <li><strong>INCR (2'b01):</strong> Address increments by <code>2^AWSIZE</code> bytes on each beat. Used for normal RAM/DMA streaming. Max length in AXI4: <strong>256 beats</strong> (AWLEN = 0..255).</li>
                    <li><strong>WRAP (2'b10):</strong> Similar to INCR, but wraps back to a lower aligned boundary when reaching the upper boundary. Used for CPU <strong>cache-line fills</strong>. Length MUST be <strong>2, 4, 8, or 16 beats</strong>, and start address must be aligned to transfer size.</li>
                  </ul>
                  <div class="callout tip"><div class="callout-title">Boundary Formula</div>Wrap boundary size = <code>(AWLEN + 1) × (1 &lt;&lt; AWSIZE)</code> bytes. For example, a 4-beat × 4-byte WRAP burst wraps every 16 bytes.</div>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Beat</th><th>INCR (start 0x1008, 4B)</th><th>WRAP4 (start 0x1008, 4B, 16B boundary)</th><th>FIXED (start 0x1008)</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">Beat 0</td><td class="mono">0x1008</td><td class="mono">0x1008 (critical word first)</td><td class="mono">0x1008</td></tr>
                        <tr><td class="mono">Beat 1</td><td class="mono">0x100C</td><td class="mono">0x100C (hits 0x1010 upper)</td><td class="mono">0x1008</td></tr>
                        <tr><td class="mono">Beat 2</td><td class="mono">0x1010</td><td class="mono">0x1000 (wrapped!)</td><td class="mono">0x1008</td></tr>
                        <tr><td class="mono">Beat 3</td><td class="mono">0x1014</td><td class="mono">0x1004</td><td class="mono">0x1008</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'boundary_4kb',
                title: '3.2 The 4KB Boundary Rule & Unaligned Transfers',
                html: `
                  <p>In AXI4, <strong>no burst is allowed to cross a 4KB (0x1000) address boundary</strong>. This guarantees a single burst never accidentally spans two different slave peripherals (minimum slave decode granularity is 4KB).</p>
                  <p><strong>Transaction Example:</strong> Starting address <code>0x0FF8</code>, <code>AWSIZE = 2</code> (4 bytes/beat), <code>AWLEN = 3</code> (4 beats = 16 bytes) would reach <code>0x1008</code> — illegal! A DMA or bridge must split it into two bursts: 2 beats at <code>0x0FF8</code> and 2 beats at <code>0x1000</code>.</p>
                  <p>For <strong>unaligned transfers</strong> (e.g., <code>AWADDR = 0x1001</code>, <code>AWSIZE = 2</code>), AXI aligns subsequent beats to the size boundary and uses <code>WSTRB</code> on the first beat to mask inactive lower byte lanes (e.g., <code>4'b1110</code>).</p>
                `
              },
              {
                id: 'narrow_wstrb',
                title: '3.3 Narrow Transfers & Byte Strobes (WSTRB)',
                html: `
                  <p>A <strong>narrow transfer</strong> occurs when the transfer size (<code>2^AWSIZE</code>) is smaller than the physical data bus width (e.g., 1-byte or 4-byte transfers on a 64-bit / 8-byte bus).</p>
                  <p>Each beat places valid bytes on the appropriate lanes and sets the matching bits in <code>WSTRB</code>. Unused lanes are ignored by the Subordinate. Sparse writes (e.g., <code>WSTRB = 4'b0101</code>) and zero-strobe beats (<code>WSTRB = 4'b0000</code>) are also legal in AXI4.</p>
                `
              },
              {
                id: 'axi_addr_calc_math',
                title: '3.4 Worked Burst Address, WRAP8 & 4KB Edge Lab',
                html: `
                  <ul>
                    <li><strong>WRAP8 Cache-Line Fill (64B line):</strong> <code>ARADDR = 0x2038</code>, <code>ARSIZE = 3</code> (8B/beat), <code>ARLEN = 7</code> (8 beats).
                      <ul>
                        <li>Wrap boundary = <code>8 × 8 = 64B (0x40)</code> → lower boundary <code>0x2000</code>, upper boundary <code>0x2040</code>.</li>
                        <li>Exact beat sequence: <code>0x2038 → 0x2000 → 0x2008 → 0x2010 → 0x2018 → 0x2020 → 0x2028 → 0x2030</code>.</li>
                      </ul>
                    </li>
                    <li><strong>Narrow 2B Transfers on a 64-bit (8B) Bus:</strong> <code>AWADDR = 0x1000</code>, <code>AWSIZE = 1</code> (2B), <code>AWLEN = 3</code>:
                      <ul>
                        <li>Beat 0 (<code>0x1000</code>): <code>WSTRB = 8'b0000_0011</code></li>
                        <li>Beat 1 (<code>0x1002</code>): <code>WSTRB = 8'b0000_1100</code></li>
                        <li>Beat 2 (<code>0x1004</code>): <code>WSTRB = 8'b0011_0000</code></li>
                        <li>Beat 3 (<code>0x1006</code>): <code>WSTRB = 8'b1100_0000</code></li>
                      </ul>
                    </li>
                    <li><strong>4KB Edge Test (4 beats × 4B = 16B INCR):</strong>
                      <ul>
                        <li>Start <code>0x0FF0</code> → last byte is <code>0x0FFF</code> → <strong>LEGAL ✓</strong> (stays inside <code>0x0000..0x0FFF</code>).</li>
                        <li>Start <code>0x0FF4</code> → last byte is <code>0x1003</code> → <strong>ILLEGAL ✗</strong> (crosses <code>0x1000</code>; must split into 3 beats + 1 beat).</li>
                      </ul>
                    </li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'axi-ch4',
            title: 'Chapter 4: IDs, Ordering & Advanced Features',
            estMin: 7,
            sections: [
              {
                id: 'ids_ordering',
                title: '4.1 Transaction IDs & Out-of-Order Completion',
                html: `
                  <p>AXI4 attaches ID tags (<code>AWID</code>, <code>BID</code>, <code>ARID</code>, <code>RID</code>) so multiple outstanding transactions can execute concurrently without blocking each other.</p>
                  <ul>
                    <li><strong>Same ID:</strong> Transactions with the <strong>same ID</strong> MUST return responses in the exact order they were issued.</li>
                    <li><strong>Different IDs:</strong> Transactions with <strong>different IDs</strong> have NO ordering requirement—a fast slave can return its response before a slow slave!</li>
                    <li><strong>Read Data Interleaving:</strong> In AXI4, beats from different read IDs may still be interleaved on the R channel (same ID beats remain in order).</li>
                  </ul>
                `
              },
              {
                id: 'exclusive_atomic',
                title: '4.2 Exclusive Accesses & Response Types',
                html: `
                  <p>AXI4 implements lock-free synchronization (e.g., ARM <code>LDREX/STREX</code> semaphores) using <code>ARLOCK=1</code> / <code>AWLOCK=1</code> (1-bit signal; locked transactions were removed in AXI4).</p>
                  <ul>
                    <li>An exclusive read to address A sets a monitor on the slave and returns <strong>EXOKAY (2'b01)</strong> if exclusive access is supported.</li>
                    <li>A later exclusive write returns <strong>EXOKAY</strong> if no other master wrote to A in between; otherwise it returns <strong>OKAY (2'b00)</strong> and does <em>not</em> overwrite memory.</li>
                  </ul>
                  <div class="callout info"><div class="callout-title">All 4 AXI Response Codes</div><strong>2'b00 OKAY</strong> · <strong>2'b01 EXOKAY</strong> · <strong>2'b10 SLVERR</strong> · <strong>2'b11 DECERR</strong></div>
                `
              },
              {
                id: 'qos_cache_prot',
                title: '4.3 AxCACHE, AxPROT, AxQOS & AxREGION',
                html: `
                  <p>Sideband attributes help interconnects, caches, and DDR controllers optimize performance and security:</p>
                  <ul>
                    <li><strong>AxPROT[2:0]:</strong> [0] Privileged vs Unprivileged · [1] Non-Secure (1) vs Secure (0) · [2] Instruction vs Data.</li>
                    <li><strong>AxCACHE[3:0]:</strong> [0] Bufferable · [1] Modifiable · [2] Read-Allocate · [3] Write-Allocate.</li>
                    <li><strong>AxQOS[3:0]:</strong> 4-bit Quality-of-Service priority (0x0 = lowest / default, 0xF = highest).</li>
                    <li><strong>AxREGION[3:0]:</strong> Allows a single physical slave to expose up to 16 logical address regions.</li>
                  </ul>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Feature</th><th>AXI3</th><th>AXI4</th><th>AXI4-Lite</th></tr></thead>
                      <tbody>
                        <tr><td>Max INCR Burst Length</td><td class="mono">16 beats (4-bit)</td><td class="mono">256 beats (8-bit)</td><td class="mono">1 beat (fixed)</td></tr>
                        <tr><td>WID / Write Interleaving</td><td>Supported</td><td>Removed</td><td>N/A</td></tr>
                        <tr><td>AxLOCK Width</td><td>2-bit (Locked + Excl)</td><td>1-bit (Excl only)</td><td>Removed</td></tr>
                        <tr><td>QoS / Region / User</td><td>Not standard</td><td>Supported</td><td>Optional (no QoS/Region)</td></tr>
                        <tr><td>Data Bus Width</td><td>8–1024 bit</td><td>8–1024 bit</td><td>32 or 64 bit only</td></tr>
                        <tr><td>Transaction IDs</td><td>Supported</td><td>Supported</td><td>Removed (in-order)</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'axi_outstanding_depth',
                title: '4.4 Exclusive Access Monitor & Atomic Rules (Spec)',
                html: `
                  <p>Exclusive accesses (<code>AxLOCK == 1</code>) have strict ARM IHI 0022 hardware requirements so exclusive monitors remain small and deterministic:</p>
                  <ul>
                    <li><strong>Total burst size:</strong> MUST be a power of 2 (1, 2, 4, 8, 16, 32, 64, or <strong>128 bytes max</strong>).</li>
                    <li><strong>Maximum burst length:</strong> <strong>16 beats</strong> (never 256!).</li>
                    <li><strong>Address alignment:</strong> Start address MUST be aligned to the <em>total number of bytes in the transaction</em> (e.g., a 16B exclusive burst must start on a 16B boundary).</li>
                    <li><strong>Matching Write:</strong> Exclusive write must match the exact <code>ARID/AWID</code>, address, size, length, and burst attributes of the preceding exclusive read.</li>
                    <li><strong>Exclusive Reservation Granule (ERG):</strong> Implementation-defined between <strong>8B and 2048B</strong> (commonly 64B cache line size).</li>
                    <li><strong>Why <code>OKAY</code> on failed Exclusive Write?</strong> It is NOT a bus error — it tells software the semaphore collided so it cleanly retries <code>LDREX/STREX</code>.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'axi-ch5',
            title: 'Chapter 5: Practical AXI4 RTL Design',
            estMin: 7,
            sections: [
              {
                id: 'axi_rtl_slave',
                title: '5.1 Synthesizable AXI4 Write Handshake RTL',
                html: `
                  <p>Below is a clean, deadlock-free AXI4-style write address + response skeleton demonstrating registered <code>AWREADY</code> and proper <code>BVALID/BREADY</code> holding:</p>
                  <span class="code-label">Verilog — AXI4 Subordinate Write Channel Skeleton</span>
                  <pre class="code-block">always @(posedge ACLK) begin
  if (!ARESETn) begin
    awready_q <= 1'b0;
    wready_q  <= 1'b0;
    bvalid_q  <= 1'b0;
    bresp_q   <= 2'b00; // OKAY
  end else begin
    // Accept write address when no write response pending
    if (AWVALID && !awready_q && !bvalid_q)
      awready_q <= 1'b1;
    else
      awready_q <= 1'b0;

    // Issue BVALID only after final write beat handshake
    if (WVALID && WREADY && WLAST) begin
      bvalid_q <= 1'b1;
      bresp_q  <= addr_ok ? 2'b00 : 2'b10; // OKAY / SLVERR
    end else if (bvalid_q && BREADY) begin
      bvalid_q <= 1'b0;
    end
  end
end</pre>
                  <div class="callout tip"><div class="callout-title">Timing Closure Tip</div>To break long combinational READY paths across large SoC interconnects, insert <strong>AXI Register Slices</strong> (skid buffers) on high-speed channels—especially AW, W, and R.</div>
                `
              },
              {
                id: 'axi_skid_buffer_rtl',
                title: '5.3 Synthesizable AXI Register Slice (Skid Buffer) RTL',
                html: `
                  <p>A <strong>full-throughput skid buffer</strong> (implementation example) inserts flip-flops on <code>VALID</code>, payload, AND <code>READY</code> without sacrificing 1-beat/cycle throughput. When downstream stalls (<code>m_ready == 0</code>), one in-flight beat "skids" into a spare register while <code>s_ready</code> drops cleanly on the next cycle.</p>
                  <span class="code-label">SystemVerilog — Full-Throughput Skid Buffer (1-Beat/Cycle)</span>
                  <pre class="code-block">module axi_skid_buffer #(parameter int W = 64) (
  input  logic         clk, rst_n,
  input  logic         s_valid,
  output logic         s_ready,
  input  logic [W-1:0] s_data,
  output logic         m_valid,
  input  logic         m_ready,
  output logic [W-1:0] m_data
);
  logic         buf_valid_q;
  logic [W-1:0] buf_data_q;
  logic         m_valid_q;
  logic [W-1:0] m_data_q;

  // s_ready stays HIGH whenever backup buffer is empty (registered path — STA friendly!)
  assign s_ready = !buf_valid_q;
  assign m_valid = m_valid_q;
  assign m_data  = m_data_q;

  always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      m_valid_q   <= 1'b0;
      buf_valid_q <= 1'b0;
      m_data_q    <= '0;
      buf_data_q  <= '0;
    end else begin
      if (m_valid_q && !m_ready) begin
        // Downstream stalled: capture incoming beat into skid register
        if (s_valid && s_ready) begin
          buf_valid_q <= 1'b1;
          buf_data_q  <= s_data;
        end
      end else begin
        // Downstream accepting or output register empty
        if (buf_valid_q) begin
          m_valid_q   <= 1'b1;
          m_data_q    <= buf_data_q;
          buf_valid_q <= 1'b0;
        end else begin
          m_valid_q <= s_valid;
          if (s_valid) m_data_q <= s_data;
        end
      end
    end
  end
endmodule</pre>
                  <div class="callout info"><div class="callout-title">STA &amp; Lint Check</div>Because <code>s_ready = !buf_valid_q</code>, <code>m_valid = m_valid_q</code>, and <code>m_data = m_data_q</code> are all driven straight from flip-flops, there is <strong>zero combinational feedthrough</strong> in either direction—ideal for timing closure across chiplet/NoC boundaries.</div>
                `
              },
              {
                id: 'axi_debug_pitfalls',
                title: '5.2 Common AXI4 RTL Bugs & Verification Checklist',
                html: `
                  <ul>
                    <li><strong>Dropping VALID early:</strong> Clearing <code>BVALID</code> before <code>BREADY</code> is HIGH loses the response forever and hangs the CPU.</li>
                    <li><strong>Missing WLAST check:</strong> Asserting <code>BVALID</code> on the first beat of a multi-beat burst breaks burst writes.</li>
                    <li><strong>Combinational READY loop:</strong> Driving <code>AWREADY = BREADY</code> directly creates critical paths and potential deadlocks.</li>
                    <li><strong>Forgetting WSTRB:</strong> Overwriting entire 32/64-bit registers during byte-wide CPU writes corrupts neighboring fields.</li>
                    <li><strong>4KB Crossing:</strong> DMA engines that increment blindly past <code>0x1000</code> fail VIP protocol checks immediately.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'axi-ch6',
            title: 'Chapter 6: Write Address Channel (AW) Deep Dive',
            estMin: 8,
            sections: [
              {
                id: 'aw_deep_dive',
                title: '6.1 Complete AW Channel Signal Matrix & Rules',
                html: `
                  <p>Every write transaction starts with a control descriptor on the <strong>AW channel</strong>. All signals below are driven by the Manager and sampled by the Subordinate on <code>posedge ACLK</code> when <code>AWVALID &amp;&amp; AWREADY</code>.</p>
                  ${sigTable([
                    ['AWID[ID_W-1:0]', 'Input', 'Transaction identifier. Same AWID enforces in-order B responses; different AWIDs may complete out of order.'],
                    ['AWADDR[A_W-1:0]', 'Input', 'Byte address of Beat 0. For WRAP bursts must be aligned to 2^AWSIZE; for INCR unaligned Beat 0 is allowed.'],
                    ['AWLEN[7:0]', 'Input', 'Beat count minus 1. INCR: 0–255 (1–256 beats). FIXED & WRAP: max 15 (16 beats).'],
                    ['AWSIZE[2:0]', 'Input', 'Bytes per transfer = 2^AWSIZE (0=1B, 1=2B, 2=4B, 3=8B, 4=16B, 5=32B, 6=64B, 7=128B). Must not exceed data bus width.'],
                    ['AWBURST[1:0]', 'Input', '00=FIXED, 01=INCR, 10=WRAP, 11=Reserved (illegal).'],
                    ['AWLOCK', 'Input', 'AXI4 1-bit signal: 0=Normal, 1=Exclusive access (locked mode removed vs AXI3).'],
                    ['AWCACHE[3:0]', 'Input', 'Memory attributes: [0] Bufferable, [1] Modifiable, [2] Other-Allocate, [3] Allocate.'],
                    ['AWPROT[2:0]', 'Input', 'Access permissions: [0] Privileged, [1] Non-Secure, [2] Instruction.'],
                    ['AWQOS[3:0]', 'Input', 'Priority hint (0x0 lowest/default, 0xF highest). Not a hard ordering guarantee.'],
                    ['AWREGION[3:0]', 'Input', 'Selects up to 16 logical address regions inside one physical Subordinate.'],
                    ['AWUSER[U_W-1:0]', 'Input', 'Optional user-defined sideband metadata (implementation-specific).']
                  ])}
                `
              },
              {
                id: 'aw_control_matrix',
                title: '6.2 Legal Burst Combinations & AW Spec Constraints',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Burst Type</th><th>Allowed AWLEN</th><th>Alignment Rule</th><th>4KB Boundary Rule</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">FIXED (2'b00)</td><td class="mono">0..15 (1–16 beats)</td><td>Unaligned allowed (masked via WSTRB)</td><td>Single address stays within 4KB</td></tr>
                        <tr><td class="mono">INCR (2'b01)</td><td class="mono">0..255 (1–256 beats)</td><td>Unaligned allowed on Beat 0</td><td>MUST NOT cross any 0x1000 boundary</td></tr>
                        <tr><td class="mono">WRAP (2'b10)</td><td class="mono">1, 3, 7, 15 (2/4/8/16 beats)</td><td>MUST be aligned to 2^AWSIZE</td><td>MUST NOT cross 4KB boundary</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="callout"><div class="callout-title">AWCACHE Mandatory Rule (Spec)</div>If <code>AWCACHE[1] == 0</code> (Non-modifiable), interconnects must NOT split, merge, reorder, or alter transaction size/length; if <code>AWCACHE[1] == 1</code>, bridges may resize bursts or alter attributes while preserving coherence. Also note: <code>AWCACHE[3:2]</code> must be <code>2'b00</code> whenever <code>AWCACHE[1] == 0</code>.</div>
                `
              }
            ]
          },
          {
            id: 'axi-ch7',
            title: 'Chapter 7: Write Data Channel (W) & Byte-Lane Mechanics',
            estMin: 7,
            sections: [
              {
                id: 'w_deep_dive',
                title: '7.1 Write Ordering Without WID (AXI4 Rule)',
                html: `
                  <p>One of the biggest changes from AXI3 to AXI4 is the <strong>removal of WID</strong> on the Write Data channel. That creates a critical architectural consequence:</p>
                  <ul>
                    <li><strong>Strict Write-Data Order:</strong> The first write data burst on W MUST belong to the first accepted AW transaction; the second burst belongs to the second AW transaction, and so on.</li>
                    <li><strong>No Write Data Interleaving:</strong> Unlike reads (which carry <code>RID</code>), two write bursts from different masters cannot interleave beats on the same W channel.</li>
                    <li><strong>W-before-AW Allowed:</strong> A Manager MAY present and handshake W beats <em>before</em> its corresponding AW handshake occurs—Subordinates must either buffer W or hold <code>WREADY=0</code> until AW arrives.</li>
                    <li><strong>Interconnect Buffering:</strong> Multi-master interconnects accept full W bursts (or store-and-forward) per master so interleaving cannot leak onto downstream AXI4 slaves.</li>
                  </ul>
                  <div class="callout tip"><div class="callout-title">Interview Question</div>"Can WVALID assert before AWVALID in AXI4?" — <strong>Yes!</strong> Early W data is 100% legal in AXI4. However, the Subordinate must NOT assert <code>BVALID</code> until <em>both</em> the AW handshake and the final W handshake (<code>WLAST</code>) have completed.</div>
                `
              },
              {
                id: 'w_unaligned_strobes',
                title: '7.2 Little-Endian Byte-Lane & WSTRB Calculation',
                html: `
                  <p>For a data bus of width <code>Data_Bus_Bytes = DATA_W / 8</code>, the exact active byte lanes for any beat are computed from the beat address and <code>AWSIZE</code>:</p>
                  <pre class="code-block">// ARM IHI 0022 Byte-Lane Formula (for Beat N)
Aligned_Addr      = (Start_Addr / Number_Bytes) * Number_Bytes;
Lower_Byte_Lane   = Addr_N - (Addr_N / Data_Bus_Bytes) * Data_Bus_Bytes;
// Beat 1 uses unaligned Start_Addr; Beats 2..N fill full Number_Bytes lanes:
Upper_Byte_Lane   = Aligned_Addr + (Number_Bytes - 1) - (Addr_N / Data_Bus_Bytes) * Data_Bus_Bytes;</pre>
                  <ul>
                    <li><strong>Example (64-bit bus = 8 bytes):</strong> <code>AWADDR = 0x1003</code>, <code>AWSIZE = 2</code> (4B), <code>AWLEN = 1</code> (2 beats).
                      <ul>
                        <li>Beat 0: aligned base = <code>0x1000</code>, upper lane = <code>3</code>, lower lane = <code>3</code> → only byte lane 3 active → <code>WSTRB = 8'b0000_1000</code>!</li>
                        <li>Beat 1: next aligned address = <code>0x1004</code> → lanes 4..7 active → <code>WSTRB = 8'b1111_0000</code>.</li>
                      </ul>
                    </li>
                    <li><strong>Zero-strobe beats (<code>WSTRB == '0</code>):</strong> Legal! Used when padding bursts, suppressing side-effects, or avoiding extra burst splits.</li>
                    <li><strong>Sparse writes:</strong> Non-contiguous patterns like <code>4'b1001</code> are legal on W channel; RAM subordinates must implement per-byte write enables.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'axi-ch8',
            title: 'Chapter 8: Write Response Channel (B) & Error Handling',
            estMin: 7,
            sections: [
              {
                id: 'b_deep_dive',
                title: '8.1 B Channel Protocol & Dependency Rules',
                html: `
                  <p>AXI4 returns exactly <strong>one B response per write burst</strong> (never per beat). The Subordinate drives <code>BID</code> matching the originating <code>AWID</code>, and asserts <code>BVALID</code> only after:</p>
                  <ol>
                    <li>The Write Address handshake has completed (<code>AWVALID &amp;&amp; AWREADY</code>), <strong>AND</strong></li>
                    <li>The final Write Data beat handshake has completed (<code>WVALID &amp;&amp; WREADY &amp;&amp; WLAST</code>).</li>
                  </ol>
                  <div class="callout"><div class="callout-title">No Early BVALID (Deadlock &amp; Spec Rule)</div>In AXI4, a Subordinate is <strong>forbidden</strong> from asserting <code>BVALID</code> before receiving both AW and WLAST—even for an error like <code>SLVERR</code> or unmapped access! The slave/interconnect must still accept and sink all remaining W beats through <code>WLAST</code> before replying on B.</div>
                `
              },
              {
                id: 'b_error_matrix',
                title: '8.2 OKAY, EXOKAY, SLVERR & DECERR Error Handling',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Code</th><th>Name</th><th>Generated By</th><th>Meaning &amp; Recovery Action</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">2'b00</td><td><strong>OKAY</strong></td><td>Subordinate</td><td>Normal success — OR failed Exclusive write (memory untouched; software retries LDREX/STREX loop).</td></tr>
                        <tr><td class="mono">2'b01</td><td><strong>EXOKAY</strong></td><td>Exclusive Monitor</td><td>Exclusive read monitor armed OR exclusive write succeeded atomically.</td></tr>
                        <tr><td class="mono">2'b10</td><td><strong>SLVERR</strong></td><td>Subordinate</td><td>Subordinate reached, but internal error occurred (read-only register write, FIFO full, parity/ECC, security violation, unsupported burst).</td></tr>
                        <tr><td class="mono">2'b11</td><td><strong>DECERR</strong></td><td>Interconnect</td><td>No Subordinate maps to target address (decode miss). Default slave sinks remaining W beats and responds <code>DECERR</code>.</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <ul>
                    <li><strong>Mixed-beat error on write:</strong> Because there is only one <code>BRESP</code> per burst, if Beat 3 fails and Beats 0–2 succeeded, the subordinate reports <code>SLVERR</code> for the entire burst.</li>
                    <li><strong>Security / TrustZone protection:</strong> A secure subordinate receiving <code>AWPROT[1] == 1</code> (Non-Secure) typically blocks the write and returns <code>SLVERR</code> (or RAZ/WI per platform policy).</li>
                    <li><strong>Bufferable writes (<code>AWCACHE[0]=1</code>):</strong> An interconnect may send an early posted-style <code>OKAY</code> response on behalf of downstream logic only when the transaction is marked Bufferable — meaning late errors become asynchronous/interrupt events.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'axi-ch9',
            title: 'Chapter 9: Read Address Channel (AR) Deep Dive',
            estMin: 7,
            sections: [
              {
                id: 'ar_deep_dive',
                title: '9.1 AR Channel Signals & Burst Constraints',
                html: `
                  <p>The <strong>Read Address (AR) channel</strong> mirrors AW for read bursts. Once <code>ARVALID &amp;&amp; ARREADY</code> completes, the Subordinate is committed to returning exactly <code>ARLEN + 1</code> beats on the R channel with <code>RID == ARID</code> and <code>RLAST == 1</code> on the final beat.</p>
                  ${sigTable([
                    ['ARID[ID_W-1:0]', 'Input', 'Read transaction ID tag. Controls in-order vs out-of-order return on R channel.'],
                    ['ARADDR[A_W-1:0]', 'Input', 'Starting byte address. Same 4KB and WRAP alignment rules as AWADDR.'],
                    ['ARLEN[7:0]', 'Input', 'Read beat count minus 1 (0–255 → 1–256 beats for INCR; max 16 for FIXED/WRAP).'],
                    ['ARSIZE[2:0]', 'Input', 'Bytes per beat = 2^ARSIZE (≤ data bus bytes).'],
                    ['ARBURST[1:0]', 'Input', '00=FIXED, 01=INCR, 10=WRAP.'],
                    ['ARLOCK', 'Input', '1=Exclusive read (sets monitor on slave, max 16 beats / 128B).'],
                    ['ARCACHE[3:0]', 'Input', '[0] Bufferable, [1] Modifiable, [2] Allocate, [3] Other-Allocate.'],
                    ['ARPROT[2:0]', 'Input', '[0] Privileged, [1] Non-Secure, [2] Instruction fetch.'],
                    ['ARQOS / ARREGION', 'Input', 'Priority hint (0x0–0xF) and logical address region selector.']
                  ])}
                `
              },
              {
                id: 'ar_cache_qos_routing',
                title: '9.2 Read Prefetching, Side-Effects & QoS Starvation',
                html: `
                  <ul>
                    <li><strong>Non-modifiable reads (<code>ARCACHE[1]=0</code>):</strong> Never prefetch or read extra bytes beyond the requested range — reading a FIFO status/data register destroys data!</li>
                    <li><strong>Critical-word-first cache fills:</strong> CPUs issue <code>WRAP</code> reads starting at the exact missed word address so execution resumes on Beat 0 before the rest of the cache line arrives.</li>
                    <li><strong>QoS Arbitration &amp; Starvation:</strong> Display/camera masters often drive high <code>ARQOS</code> (e.g. <code>0xC–0xF</code>). Real SoC arbiters pair QoS with an <em>aging counter</em> (implementation practice) so low-QoS background DMA isn't permanently starved.</li>
                    <li><strong>Read-after-Write hazard:</strong> AXI4 provides <em>no hardware ordering guarantee</em> between an AR read and an AW write to the same address unless the Manager waits for <code>BVALID</code> of the write before issuing the AR!</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'axi-ch10',
            title: 'Chapter 10: Read Data Channel (R) & Interleaving',
            estMin: 7,
            sections: [
              {
                id: 'r_deep_dive',
                title: '10.1 Per-Beat RRESP, RLAST & Narrow Read Behavior',
                html: `
                  <p>On the <strong>Read Data (R) channel</strong>, every accepted AR burst produces exactly <code>ARLEN + 1</code> handshakes (<code>RVALID &amp;&amp; RREADY</code>):</p>
                  <ul>
                    <li><strong>Per-Beat Response:</strong> Unlike writes, <code>RRESP</code> is evaluated on <em>every single beat</em>. A burst reading across a protected boundary can return <code>OKAY</code> on Beats 0–1 and <code>SLVERR</code> on Beats 2–3.</li>
                    <li><strong>RLAST Marker:</strong> Must be <code>0</code> for Beats 0 .. <code>ARLEN-1</code> and <code>1</code> strictly on Beat <code>ARLEN</code>. A single-beat read (<code>ARLEN=0</code>) always drives <code>RLAST=1</code>.</li>
                    <li><strong>No RSTRB signal:</strong> Read has no strobe signal—on narrow reads, the Manager extracts only the byte lanes corresponding to the current beat address and <code>ARSIZE</code>.</li>
                    <li><strong>Data masking on error:</strong> When returning <code>SLVERR</code>/<code>DECERR</code>, Subordinate still drives valid protocol timing through <code>RLAST</code> (commonly returning <code>0x0</code> or <code>0xDEAD_BEEF</code> debug pattern).</li>
                  </ul>
                `
              },
              {
                id: 'r_interleave_vs_reorder',
                title: '10.2 Read Data Interleaving vs Transaction Reordering',
                html: `
                  <p>Engineers frequently confuse these two distinct AXI4 terms in interviews:</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Concept</th><th>Meaning</th><th>Allowed in AXI4?</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Read Reordering</strong></td><td>Entire burst for ARID=2 finishes before entire burst for ARID=1.</td><td><strong>Yes</strong> (different IDs only)</td></tr>
                        <tr><td><strong>Read Data Interleaving</strong></td><td>Individual beats mix: <code>RID1[b0], RID2[b0], RID1[b1], RID2[b1]</code>.</td><td><strong>Yes</strong> (different IDs only; same ID stays strictly ordered)</td></tr>
                        <tr><td><strong>Write Data Interleaving</strong></td><td>Mixing W beats from two different write transactions.</td><td><strong>No!</strong> Removed in AXI4 (no WID)</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="callout info"><div class="callout-title">Reorder Buffer (ROB) Sizing Note</div>If a Manager issues <code>K</code> outstanding reads with different IDs and expects out-of-order interleaved returns, its R-channel tracker must buffer up to <code>K × max_burst_bytes</code> (or index SRAM by <code>RID</code>) to avoid head-of-line blocking when <code>RREADY</code> stalls.</div>
                `
              }
            ]
          },
          {
            id: 'axi-ch11',
            title: 'Chapter 11: AXI Architecture, Variants & SoC Interconnects',
            estMin: 8,
            sections: [
              {
                id: 'axi_arch_variants',
                title: '11.1 Complete Comparison: AXI4 vs AXI4-Lite vs AXI4-Stream vs AHB vs APB',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Feature</th><th>AXI4</th><th>AXI4-Lite</th><th>AXI4-Stream</th><th>AHB</th><th>APB</th></tr></thead>
                      <tbody>
                        <tr><td>Primary Role</td><td>High-perf memory/SoC</td><td>CSR registers</td><td>Unaddressed streaming</td><td>Mid-perf bus</td><td>Low-speed peripherals</td></tr>
                        <tr><td>Channels</td><td>5 (AW/W/B/AR/R)</td><td>5 (single-beat)</td><td>1 (TVALID/TREADY)</td><td>Shared addr/data</td><td>Single phase</td></tr>
                        <tr><td>Burst Max</td><td>256 beats (INCR)</td><td>1 beat</td><td>Unbounded (TLAST)</td><td>4/8/16/INCR</td><td>None</td></tr>
                        <tr><td>Outstanding / OoO</td><td>Yes (ID tags)</td><td>No (in-order)</td><td>N/A (packet)</td><td>Pipelined only</td><td>No</td></tr>
                        <tr><td>Typical Fmax</td><td>Very high (reg slices)</td><td>High</td><td>Very high</td><td>Moderate</td><td>Low</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'axi_crossbar_bridges',
                title: '11.2 Interconnect Crossbars, Width Converters & CDC Bridges',
                html: `
                  <ul>
                    <li><strong>ID Width Expansion:</strong> When a crossbar merges <code>M</code> masters (each with <code>ID_W</code> bits) toward one slave, it appends <code>ceil(log2(M))</code> master-index bits onto <code>AxID</code> so returning <code>BID/RID</code> routes unambiguously back to the originating master.</li>
                    <li><strong>Width Conversion (Upsizer / Downsizer):</strong>
                      <ul>
                        <li><em>Upsizer (32b → 128b):</em> Packs 4 sequential narrow beats into 1 wide beat (requires <code>AxCACHE[1]=1</code> or tracks narrow strobes).</li>
                        <li><em>Downsizer (128b → 32b):</em> Splits 1 wide beat into 4 narrow beats; must also split bursts if resulting <code>AxLEN &gt; 255</code>!</li>
                      </ul>
                    </li>
                    <li><strong>Async AXI Clock-Domain Crossing (CDC) Bridge:</strong> Uses <strong>5 independent Asynchronous FIFOs</strong> with Gray-coded pointers—one each for AW, W, B, AR, and R—plus bounded <code>set_max_delay -datapath_only</code> STA constraints on pointer buses.</li>
                    <li><strong>Protocol Converters:</strong> AXI4 → APB bridges serialize bursts into single-beat APB Setup/Enable phases and convert <code>PSLVERR</code> directly to <code>SLVERR</code>.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'axi-ch12',
            title: 'Chapter 12: State Machines & Transaction Sequencing',
            estMin: 7,
            sections: [
              {
                id: 'axi_write_read_fsm',
                title: '12.1 AXI4 Write & Read Subordinate FSM Architecture',
                html: `
                  <p>For a simple single-outstanding Subordinate (clear 3-block or 2-block RTL style), the Write and Read paths operate as two independent FSMs:</p>
                  <pre class="code-block">WRITE SUBORDINATE FSM (per outstanding slot):
  W_IDLE   --[AWVALID & AWREADY]--> W_DATA   (latch AWADDR, AWLEN, AWSIZE, AWBURST, AWID)
  W_DATA   --[WVALID & WREADY & !WLAST]--> W_DATA (write RAM[addr] w/ WSTRB; addr = next_addr())
  W_DATA   --[WVALID & WREADY &  WLAST]--> W_RESP (drive BVALID=1, BID=id_q, BRESP=err?SLVERR:OKAY)
  W_RESP   --[BVALID & BREADY]--> W_IDLE    (clear BVALID=0)

READ SUBORDINATE FSM (per outstanding slot):
  R_IDLE   --[ARVALID & ARREADY]--> R_DATA  (latch ARADDR, ARLEN, ARSIZE, ARBURST, ARID; cnt=0)
  R_DATA   --[RVALID & RREADY & cnt < len]--> R_DATA (cnt++; addr = next_addr(); RLAST=(cnt==len))
  R_DATA   --[RVALID & RREADY & cnt == len]--> R_IDLE (clear RVALID=0, RLAST=0)</pre>
                  <div class="callout tip"><div class="callout-title">Production Upgrade</div>To support <strong>multiple outstanding writes/reads</strong> at full line rate, decouple AW acceptance into an AW Command FIFO, stream W beats out of the FIFO head, and push completions into a B Response FIFO.</div>
                `
              },
              {
                id: 'axi_tx_sequences',
                title: '12.2 Cycle-by-Cycle Write & Read Burst Timeline',
                html: `
                  <pre class="code-block">4-Beat INCR Write (AWLEN=3, AWSIZE=2, 4B/beat, addr=0x1000):
Cycle | AWVALID/READY | WVALID/READY | WLAST | BVALID/READY | Event
------+---------------+--------------+-------+--------------+-------------------------
  T1  |    1 / 1      |    0 / 0     |   0   |    0 / 0     | AW accepted (0x1000, L=3)
  T2  |    0 / 0      |    1 / 1     |   0   |    0 / 0     | Beat 0 -> 0x1000
  T3  |    0 / 0      |    1 / 0     |   0   |    0 / 0     | Beat 1 STALL (hold WDATA!)
  T4  |    0 / 0      |    1 / 1     |   0   |    0 / 0     | Beat 1 -> 0x1004
  T5  |    0 / 0      |    1 / 1     |   0   |    0 / 0     | Beat 2 -> 0x1008
  T6  |    0 / 0      |    1 / 1     |   1   |    0 / 0     | Beat 3 -> 0x100C (WLAST!)
  T7  |    0 / 0      |    0 / 0     |   0   |    1 / 0     | BVALID=1 (hold BID/BRESP)
  T8  |    0 / 0      |    0 / 0     |   0   |    1 / 1     | B response OKAY accepted!</pre>
                  <p>Notice <strong>T3</strong> (W stall: payload &amp; WVALID must remain unchanged) and <strong>T7</strong> (BVALID waits until <em>after</em> WLAST at T6, then holds until BREADY at T8).</p>
                  <div data-axi-wavesim="write_stall"></div>
                `
              }
            ]
          },
          {
            id: 'axi-ch13',
            title: 'Chapter 13: Outstanding Transactions, Bandwidth & Timing Closure',
            estMin: 7,
            sections: [
              {
                id: 'axi_outstanding_perf',
                title: '13.1 Outstanding Depth Sizing with Little’s Law',
                html: `
                  <p>To keep a high-latency DDR memory pipe 100% saturated, calculate the required number of <strong>in-flight outstanding beats</strong> using Little’s Law:</p>
                  <pre class="code-block">Required_Inflight_Beats = Round_Trip_Latency_Cycles × Target_Beats_Per_Cycle
Required_Outstanding_Tx = ceil(Required_Inflight_Beats / Avg_Beats_Per_Burst)</pre>
                  <ul>
                    <li><strong>Example:</strong> DDR4/5 round-trip latency = <code>120 ns</code> at <code>1 GHz</code> (<code>120 cycles</code>). With 16-beat cache-line bursts (<code>64B</code> on a 32b bus, or <code>4 beats</code> on 128b bus):
                      <ul>
                        <li>On a 128-bit bus needing 1 beat/cycle: <code>120 / 4 = 30</code> outstanding bursts needed to fully hide DRAM latency!</li>
                      </ul>
                    </li>
                    <li><strong>Peak Bandwidth Formula:</strong> <code>BW (GB/s) = Bus_Bytes × F_ACLK (GHz) × Efficiency</code> (e.g., 16B × 1.0 GHz × 0.85 = 13.6 GB/s).</li>
                  </ul>
                `
              },
              {
                id: 'axi_reg_slices_sta',
                title: '13.2 Register Slice Modes & STA Timing Closure',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Slice Type</th><th>Registered Path</th><th>Latency</th><th>Best Use Case</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Forward Registered</strong></td><td>VALID + Payload</td><td>+1 cycle</td><td>Breaks long forward fanout (READY stays combinational)</td></tr>
                        <tr><td><strong>Backward Registered</strong></td><td>READY only</td><td>0 cycle (idle)</td><td>Breaks backpressure READY critical paths</td></tr>
                        <tr><td><strong>Full (Skid Buffer)</strong></td><td>VALID + Payload + READY</td><td>+1 cycle</td><td>Cross-block / floorplan boundary STA closure at 100% throughput</td></tr>
                        <tr><td><strong>Bypass (Wire)</strong></td><td>None</td><td>0 cycle</td><td>Tightly co-located logic with ample slack</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="callout tip"><div class="callout-title">Low-Power &amp; Clock Gating</div>Idle AXI managers/subordinates can gate internal clocks via integrated clock gating (ICG) cells whenever no channel has pending transactions. Always leave <code>AWVALID/ARVALID/WVALID</code> detection awake or use ARM Q-Channel / C-Channel low-power handshakes to quiesce traffic safely before dropping clocks.</div>
                `
              }
            ]
          },
          {
            id: 'axi-ch14',
            title: 'Chapter 14: Verification, SVA Protocol Checkers & Formal Sign-Off',
            estMin: 8,
            sections: [
              {
                id: 'axi_sva_suite',
                title: '14.1 Essential SystemVerilog Assertions (SVA) for AXI4',
                html: `
                  <p>Every serious AXI4 IP block binds a reusable SVA protocol checker directly onto its interface. Here are the highest-value assertions:</p>
                  <pre class="code-block">// 1. All *VALID signals must be LOW during reset
property p_valid_low_in_rst(logic v);
  @(posedge ACLK) !ARESETn |-> !v;
endproperty

// 2. Payload & VALID stability when stalled (repeat for AW, W, B, AR, R)
property p_w_stable;
  @(posedge ACLK) disable iff (!ARESETn)
  (WVALID && !WREADY) |=> (WVALID && $stable(WDATA) && $stable(WSTRB) && $stable(WLAST));
endproperty

// 3. No X/Z propagation on VALID or active handshake controls
property p_no_x_aw;
  @(posedge ACLK) disable iff (!ARESETn)
  AWVALID |-> !$isunknown({AWID, AWADDR, AWLEN, AWSIZE, AWBURST});
endproperty

// 4. 4KB Boundary Crossing Check (32'() cast prevents 8-bit AWLEN shift truncation!)
property p_no_4kb_cross;
  @(posedge ACLK) disable iff (!ARESETn)
  (AWVALID && AWBURST == 2'b01) |->
    ((AWADDR >> 12) == ((AWADDR + (32'(AWLEN) << AWSIZE)) >> 12));
endproperty

// 5. WRAP burst length must be 2, 4, 8, or 16 (AWLEN in {1,3,7,15})
property p_wrap_len;
  @(posedge ACLK) disable iff (!ARESETn)
  (AWVALID && AWBURST == 2'b10) |-> (AWLEN inside {8'd1, 8'd3, 8'd7, 8'd15});
endproperty</pre>
                  <div class="callout info"><div class="callout-title">Note on Formal Proofs</div>Tools like JasperGold / VC Formal can exhaustively prove these properties—and catch corner cases like <code>AWLEN=255</code> crossing <code>0x1000</code> or orphan <code>BVALID</code> responses—without writing a single directed test.</div>
                `
              },
              {
                id: 'axi_uvm_coverage',
                title: '14.2 UVM Scoreboard & Functional Coverage Checklist',
                html: `
                  <ul>
                    <li><strong>UVM Scoreboard Checks:</strong>
                      <ul>
                        <li>Match every <code>W</code> burst to its queued <code>AW</code> entry (exact beat count = <code>AWLEN+1</code>, <code>WLAST</code> only on final beat).</li>
                        <li>Maintain per-ID response queues so same-ID <code>BID/RID</code> checks stay strict FIFO while cross-ID OoO responses pass cleanly.</li>
                        <li>Shadow byte-accurate memory model applying <code>WSTRB</code> byte masks; flag any read-after-write mismatch.</li>
                      </ul>
                    </li>
                    <li><strong>Mandatory Covergroups:</strong> Cross-coverage of <code>BURST × SIZE × LEN</code> (edge cases: 1-beat, 16-beat, 256-beat), unaligned Beat 0 offsets, exact <code>0x0FFC → 0x0FFF</code> edge-of-4KB bursts, sparse/zero <code>WSTRB</code>, backpressure stalls (<code>READY</code> low for 0, 1, 5, 20 cycles), W-before-AW arrival, and all 4 <code>BRESP/RRESP</code> codes.</li>
                    <li><strong>Sign-Off Gates:</strong> Zero Lint warnings (latch/width/casex), zero CDC violations on async AXI bridges, zero VIP protocol errors, 100% assertion pass rate.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'axi-ch15',
            title: 'Chapter 15: Real-World Cases, Debug Playbook & Interview Mastery',
            estMin: 10,
            sections: [
              {
                id: 'axi_realworld_cases',
                title: '15.1 Real-World Engineering Examples',
                html: `
                  <ul>
                    <li><strong>Case A — DMA 4KB Burst Splitter:</strong> Software requests a 256-byte write starting at <code>0x0F80</code> (16B/beat × 16 beats). Distance to next 4KB boundary (<code>0x1000</code>) is <code>0x80 = 128B</code> = <strong>8 beats</strong>. The DMA splitter automatically emits Burst 1 (<code>0x0F80, LEN=7</code>) and Burst 2 (<code>0x1000, LEN=7</code>).</li>
                    <li><strong>Case B — CPU Cache-Line WRAP Fill:</strong> A 64-byte L1 cache line misses at <code>0x2038</code> (8B/beat, <code>ARBURST=WRAP, ARLEN=7, ARSIZE=3</code>). Memory returns <code>0x2038</code> first (unblocking the CPU ALU immediately!), then wraps from <code>0x2038 → 0x2000 → 0x2008 → ... → 0x2030</code>.</li>
                    <li><strong>Case C — Interconnect Deadlock:</strong> Master A waits for <code>BVALID</code> before accepting <code>RVALID</code>; Slave B internally gates <code>BVALID</code> behind an internal read completing on Master A's bus — classic circular wait! Fix: decouple read/write response paths and never gate channel <code>READY</code> on unrelated channels.</li>
                  </ul>
                `
              },
              {
                id: 'axi_debug_playbook',
                title: '15.2 Practical Waveform Debugging Playbook',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Symptom in Waveform</th><th>Most Likely Root Cause</th><th>First Signal to Check</th></tr></thead>
                      <tbody>
                        <tr><td>Simulation / CPU hangs forever</td><td>Missing handshake, lost <code>BVALID</code>, or deadlock</td><td>Count accepted <code>AW</code> vs <code>WLAST</code> vs <code>B</code> and <code>AR</code> vs <code>RLAST</code></td></tr>
                        <tr><td>Data shifted or overwritten</td><td>Byte-lane / <code>WSTRB</code> bug or unaligned address error</td><td>Check <code>WSTRB</code> on Beat 0 and RAM byte-enable wiring</td></tr>
                        <tr><td>VIP error: <code>PAYLOAD_CHANGED</code></td><td>Transmitter updated <code>DATA/ADDR</code> while <code>VALID=1, READY=0</code></td><td>Look at cycle right before <code>READY</code> went HIGH</td></tr>
                        <tr><td>VIP error: <code>CROSS_4KB</code></td><td>DMA / bridge incremented past <code>0x1000</code></td><td>Compare <code>AWADDR[31:12]</code> vs end address <code>[31:12]</code></td></tr>
                        <tr><td>Random hang only under load</td><td>FIFO full/empty corner case or ID queue collision</td><td>Inspect outstanding counter saturation &amp; <code>*READY</code> toggling</td></tr>
                        <tr><td>Timing violation on SoC link</td><td>Long combinational <code>READY</code> chain through crossbar</td><td>Insert full-throughput skid buffer (Chapter 5.3 / 13.2)</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'axi_interview_mastery',
                title: '15.3 Top Common & Advanced AXI4 Interview Questions',
                html: `
                  <ol>
                    <li><strong>Why does AXI4 forbid bursts crossing a 4KB boundary?</strong> Minimum slave decode window is 4KB, guaranteeing one burst targets exactly one slave and simplifying interconnect address decoding.</li>
                    <li><strong>Why was <code>WID</code> removed in AXI4?</strong> To simplify interconnect switching and slave buffering; write data bursts follow AW issue order strictly with no write data interleaving.</li>
                    <li><strong>Can a Subordinate assert <code>AWREADY</code> before <code>AWVALID</code>?</strong> Yes. Only <code>*VALID</code> may not wait for <code>*READY</code> on the master side; <code>*READY</code> may default HIGH or wait for <code>*VALID</code>.</li>
                    <li><strong>What is the difference between <code>SLVERR</code> and <code>DECERR</code>?</strong> <code>SLVERR</code> = target slave reached but rejected/errored. <code>DECERR</code> = interconnect found no slave mapped to that address.</li>
                    <li><strong>Difference between Read Reordering and Read Data Interleaving?</strong> Reordering completes whole bursts of different IDs out of order; interleaving mixes individual beats across different IDs. Same-ID beats stay strictly ordered.</li>
                    <li><strong>Can <code>BVALID</code> assert before <code>WLAST</code> on an error?</strong> No! Even for <code>DECERR/SLVERR</code>, all W beats through <code>WLAST</code> must handshake (plus AW) before <code>BVALID</code> rises.</li>
                    <li><strong>What makes Exclusive Write return <code>OKAY</code> instead of <code>EXOKAY</code>?</strong> Another master modified the monitored address between exclusive read and write (or monitor evicted). Memory is NOT updated; software retries.</li>
                    <li><strong>Why is <code>WRAP</code> restricted to 2, 4, 8, or 16 beats?</strong> Matches power-of-2 CPU cache lines so wrap boundary arithmetic is a simple bit mask instead of an adder/modulo divider.</li>
                    <li><strong>How do you achieve zero-bubble 1-beat/cycle pipelining with registered <code>READY</code>?</strong> Use a full-throughput <strong>skid buffer</strong> (2 storage slots: output register + backup skid register).</li>
                    <li><strong>How do you debug an AXI hang in 60 seconds?</strong> Check channel balance counters: <code>sum(AW) - sum(B)</code>, <code>sum(AW) - sum(WLAST)</code>, and <code>sum(AR) - sum(RLAST)</code>; the first non-zero stuck delta pinpoints the guilty channel!</li>
                  </ol>
                `
              },
              {
                id: 'axi_quick_cheatsheet',
                title: '15.4 One-Page AXI4 Tapeout & Interview Cheat Sheet',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Topic</th><th>Must-Remember Rule / Formula</th></tr></thead>
                      <tbody>
                        <tr><td>5 Channels</td><td>AW, W, B (write) + AR, R (read) — all synchronous to <code>ACLK</code>, active-low <code>ARESETn</code></td></tr>
                        <tr><td>Reset Rule</td><td>All 5 <code>*VALID</code> = <code>0</code> during <code>ARESETn==0</code>; first legal rise = next rising edge after release</td></tr>
                        <tr><td>Transfer Rule</td><td>Handshake occurs iff <code>VALID &amp;&amp; READY</code> on <code>posedge ACLK</code></td></tr>
                        <tr><td>Stability Rule</td><td>Once <code>VALID=1</code>, hold <code>VALID</code> and all payload signals steady until <code>READY=1</code></td></tr>
                        <tr><td>Burst Lengths</td><td><code>INCR</code>: 1–256 · <code>FIXED</code>: 1–16 · <code>WRAP</code>: 2, 4, 8, or 16</td></tr>
                        <tr><td>4KB Boundary</td><td><code>(Addr >> 12) == ((Addr + (32'(LEN) &lt;&lt; SIZE)) >> 12)</code></td></tr>
                        <tr><td>Response Timing</td><td>Write: 1 <code>BRESP</code> after AW &amp; <code>WLAST</code> · Read: 1 <code>RRESP</code> per beat after AR</td></tr>
                        <tr><td>Exclusive Access</td><td>1-bit <code>AxLOCK</code>, max 16 beats / 128B, power-of-2, aligned to total burst bytes</td></tr>
                        <tr><td>STA Closure</td><td>Full-throughput skid buffer registers <code>VALID</code>, payload, AND <code>READY</code></td></tr>
                        <tr><td>Async CDC</td><td>5 independent Gray-pointer Async FIFOs + <code>set_max_delay -datapath_only</code></td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          }
        ]
      },

      {
        id: 'axi4-lite',
        name: 'AXI4-Lite',
        code: 'AXI-L',
        category: 'AMBA Protocols',
        level: '2 Chapters',
        accent: 'primary',
        description: 'Lightweight single-beat register-access subset of AXI4 designed for control/status registers (CSRs).',
        chapters: [
          {
            id: 'axil-ch1', title: 'Chapter 1: AXI4-Lite Overview & Restrictions', estMin: 5,
            sections: [
              {
                id: 'axil_basics', title: '1.1 How AXI4-Lite Simplifies Full AXI4',
                html: `
                  <p><strong>AXI4-Lite</strong> retains the same 5 independent channels (AW, W, B, AR, R) and VALID/READY handshake rules as AXI4, but removes burst overhead for simple peripheral register maps.</p>
                  <ul>
                    <li><strong>Burst length fixed to 1:</strong> No <code>AxLEN</code>, <code>AxSIZE</code>, <code>AxBURST</code>, <code>WLAST</code>, or <code>RLAST</code>.</li>
                    <li><strong>Fixed bus width:</strong> Only <strong>32-bit or 64-bit</strong> data width allowed.</li>
                    <li><strong>No IDs or exclusive access:</strong> No <code>AxID/BID/RID</code>, no <code>AxLOCK</code>, no <code>AxCACHE</code>, no <code>AxQOS</code>.</li>
                    <li><strong>Strict in-order completion:</strong> All accesses complete in issue order.</li>
                  </ul>
                  <div class="callout info"><div class="callout-title">Use Case</div>AXI4-Lite is the industry standard for SoC CSR (Control and Status Register) blocks inside FPGA/ASIC IP cores.</div>
                `
              },
              {
                id: 'axil_signals', title: '1.2 AXI4-Lite Signal Summary',
                html: `
                  ${sigTable([
                    ['AWADDR / AWPROT', 'Input', 'Register write byte address and protection attributes.'],
                    ['WDATA / WSTRB', 'Input', 'Single-beat 32/64-bit write data and per-byte write enables.'],
                    ['BRESP', 'Output', 'Write response (OKAY or SLVERR/DECERR; EXOKAY unused).'],
                    ['ARADDR / ARPROT', 'Input', 'Register read byte address and protection attributes.'],
                    ['RDATA / RRESP', 'Output', 'Single-beat read data and response.']
                  ])}
                `
              },
              {
                id: 'axil_handshake_rules', title: '1.3 Handshake Dependencies & Response Rules',
                html: `
                  <p>AXI4-Lite obeys the <strong>exact same VALID/READY handshake and deadlock-prevention rules</strong> as full AXI4, scaled down to single-beat transactions:</p>
                  <ul>
                    <li><strong>Channel Independence:</strong> <code>AW</code> and <code>W</code> may arrive in any order (AW first, W first, or simultaneous).</li>
                    <li><strong>Write Response Rule:</strong> Subordinate must wait for <em>both</em> the <code>AW</code> handshake and the <code>W</code> handshake before asserting <code>BVALID</code>.</li>
                    <li><strong>Read Data Rule:</strong> Subordinate must wait for the <code>AR</code> handshake before asserting <code>RVALID</code>.</li>
                    <li><strong>Valid Responses:</strong> Only <code>OKAY (2'b00)</code>, <code>SLVERR (2'b10)</code>, and <code>DECERR (2'b11)</code> are valid. <code>EXOKAY (2'b01)</code> is never returned because exclusive monitoring does not exist.</li>
                    <li><strong>Protection Bits:</strong> <code>AxPROT[2:0]</code> still applies—<code>[0]</code> Privileged, <code>[1]</code> Non-Secure, <code>[2]</code> Instruction—critical for locking down secure CSR registers.</li>
                  </ul>
                  <div class="callout"><div class="callout-title">Alignment Note</div>Subordinates commonly decode word-aligned offsets (<code>addr[AW-1:2]</code> on 32-bit buses) and must return <code>SLVERR</code> or ignore accesses to unmapped/read-only registers cleanly without hanging <code>BVALID</code>/<code>RVALID</code>.</div>
                `
              }
            ]
          },
          {
            id: 'axil-ch2', title: 'Chapter 2: CSR Register Block RTL', estMin: 7,
            sections: [
              {
                id: 'axil_rtl', title: '2.1 Applying WSTRB to Control Registers',
                html: `
                  <pre class="code-block">always @(posedge ACLK) begin
  if (!ARESETn) reg_ctrl <= 32'h0;
  else if (wr_fire && wr_addr[7:2] == 6'h00) begin
    for (int i = 0; i < 4; i++)
      if (WSTRB[i]) reg_ctrl[i*8 +: 8] <= WDATA[i*8 +: 8];
  end
end</pre>
                  <p>Always honor <code>WSTRB</code> byte lanes so partial writes (e.g., byte or half-word writes from a processor) never corrupt adjacent control bits.</p>
                `
              },
              {
                id: 'axil_axi4_bridge', title: '2.2 Complete CSR Handshake Pattern & Pitfalls',
                html: `
                  <p>A deadlock-free AXI4-Lite write slave latches <code>AW</code> and <code>W</code> independently using two 1-bit pending flags (<code>aw_seen_q</code>, <code>w_seen_q</code>) and fires the register write only when both have been captured:</p>
                  <span class="code-label">SystemVerilog — Independent AW/W Capture Pattern</span>
                  <pre class="code-block">wire aw_hs = AWVALID && AWREADY;
wire w_hs  = WVALID  && WREADY;
wire wr_go = (aw_seen_q || aw_hs) && (w_seen_q || w_hs) && !BVALID;

always_ff @(posedge ACLK or negedge ARESETn) begin
  if (!ARESETn) begin
    aw_seen_q <= 1'b0; w_seen_q <= 1'b0; BVALID <= 1'b0;
  end else begin
    if (wr_go) begin
      aw_seen_q <= 1'b0; w_seen_q <= 1'b0; BVALID <= 1'b1;
    end else begin
      if (aw_hs) aw_seen_q <= 1'b1;
      if (w_hs)  w_seen_q  <= 1'b1;
      if (BVALID && BREADY) BVALID <= 1'b0;
    end
  end
end</pre>
                  <div class="callout tip"><div class="callout-title">Common Integration Bug</div>Assuming <code>AWVALID && WVALID</code> arrive in the same clock cycle causes hangs whenever an AXI4-to-AXI4-Lite bridge delivers address one cycle before data (or vice versa).</div>
                `
              }
            ]
          }
        ]
      },

      {
        id: 'axi4-stream',
        name: 'AXI4-Stream',
        code: 'AXIS',
        category: 'AMBA Protocols',
        level: '2 Chapters',
        accent: 'primary',
        description: 'Unidirectional point-to-point streaming bus without addresses—ideal for DSP, video, Ethernet, and DMA data paths.',
        chapters: [
          {
            id: 'axis-ch1', title: 'Chapter 1: Streaming Channel Signals', estMin: 7,
            sections: [
              {
                id: 'axis_signals', title: '1.1 Core AXI4-Stream Interface',
                html: `
                  <p><strong>AXI4-Stream (AXIS)</strong> drops addresses and response channels completely to maximize throughput for continuous packet or sample streams.</p>
                  ${sigTable([
                    ['TVALID', 'Input', 'Master indicates payload on TDATA/TKEEP/TLAST is valid.'],
                    ['TREADY', 'Output', 'Slave indicates it can accept a beat this cycle.'],
                    ['TDATA', 'Input', 'Primary streaming data payload (multiples of 8 bits).'],
                    ['TKEEP', 'Input', 'Byte qualifier: 1 = valid data byte, 0 = null byte (can be skipped).'],
                    ['TSTRB', 'Input', 'Distinguishes data bytes (1) vs position bytes (0).'],
                    ['TLAST', 'Input', 'Marks the end of a packet/frame boundary.'],
                    ['TUSER / TID / TDEST', 'Input', 'Optional user sideband (e.g., SOF), stream ID, and routing destination.']
                  ])}
                `
              },
              {
                id: 'axis_tkeep_tstrb', title: '1.2 TKEEP vs TSTRB Byte Classification Rules',
                html: `
                  <p>The AXI4-Stream spec defines three legal byte classifications per 8-bit lane using the pair <code>{TKEEP[i], TSTRB[i]}</code>:</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>TKEEP[i]</th><th>TSTRB[i]</th><th>Byte Type</th><th>Meaning</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">1</td><td class="mono">1</td><td><strong>Data Byte</strong></td><td>Valid payload byte transmitted from source to destination.</td></tr>
                        <tr><td class="mono">1</td><td class="mono">0</td><td><strong>Position Byte</strong></td><td>Placeholder preserving relative byte spacing (not removed by upsizers).</td></tr>
                        <tr><td class="mono">0</td><td class="mono">0</td><td><strong>Null Byte</strong></td><td>Padding/empty byte with no information; bridges may strip/pack it.</td></tr>
                        <tr><td class="mono">0</td><td class="mono">1</td><td><strong>Reserved (Illegal)</strong></td><td>Forbidden combination per AMBA4-Stream spec.</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <ul>
                    <li><strong>TID vs TDEST:</strong> <code>TID</code> identifies distinct data streams originating from different sources (interleaving allowed on different IDs); <code>TDEST</code> supplies coarse routing info to switches/interconnects.</li>
                    <li><strong>No TREADY option:</strong> If a subordinate omits <code>TREADY</code>, the interface assumes it is permanently <code>1</code> (zero backpressure).</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'axis-ch2', title: 'Chapter 2: Backpressure & Packet Framing', estMin: 7,
            sections: [
              {
                id: 'axis_bp', title: '2.1 Handling TREADY Backpressure & Skid Buffers',
                html: `
                  <p>Every AXIS beat uses the exact same <code>TVALID &amp;&amp; TREADY</code> handshake rule as AXI4. To achieve 100% throughput without combinational loops, pipeline stages use a <strong>2-entry skid buffer</strong> (register slice).</p>
                  <div class="callout tip"><div class="callout-title">Video Framing Convention</div>Video streams use <code>TUSER[0]</code> for Start-of-Frame (SOF) and <code>TLAST</code> for End-of-Line (EOL).</div>
                `
              },
              {
                id: 'axis_skid_rtl', title: '2.2 Zero-Bubble Skid Buffer RTL & Stability Rules',
                html: `
                  <p>A register slice breaks both forward (<code>TVALID</code>/<code>TDATA</code>) and backward (<code>TREADY</code>) combinational paths while sustaining <strong>1 beat/cycle</strong>:</p>
                  <span class="code-label">SystemVerilog — 2-Entry AXI4-Stream Skid Buffer</span>
                  <pre class="code-block">assign s_tready = !skid_valid_q;
assign m_tvalid = out_valid_q;
assign m_tdata  = out_data_q;

always_ff @(posedge aclk or negedge aresetn) begin
  if (!aresetn) begin
    out_valid_q <= 1'b0; skid_valid_q <= 1'b0;
  end else if (m_tready || !out_valid_q) begin
    if (skid_valid_q) begin
      out_data_q   <= skid_data_q;
      out_valid_q  <= 1'b1;
      skid_valid_q <= 1'b0;
    end else begin
      out_data_q   <= s_tdata;
      out_valid_q  <= s_tvalid;
    end
  end else if (s_tvalid && s_tready) begin
    skid_data_q  <= s_tdata;
    skid_valid_q <= 1'b1;
  end
end</pre>
                  <div class="callout info"><div class="callout-title">Multi-Cycle SVA Rule</div>Just like AXI4, once <code>TVALID</code> is asserted with <code>TREADY == 0</code>, <code>TVALID</code>, <code>TDATA</code>, <code>TKEEP</code>, <code>TSTRB</code>, <code>TLAST</code>, <code>TID</code>, <code>TDEST</code>, and <code>TUSER</code> must all remain constant until the handshake completes.</div>
                `
              }
            ]
          }
        ]
      },

      {
        id: 'ahb',
        name: 'AMBA AHB',
        code: 'AHB',
        category: 'AMBA Protocols',
        level: '2 Chapters',
        accent: 'primary',
        description: 'Pipelined single-clock system bus (AHB-Lite / AHB5) for embedded microcontrollers and on-chip SRAM.',
        chapters: [
          {
            id: 'ahb-ch1', title: 'Chapter 1: AHB Pipelined Phases & Signals', estMin: 8,
            sections: [
              {
                id: 'ahb_phases', title: '1.1 Address Phase vs Data Phase',
                html: `
                  <p>Unlike APB, <strong>AHB overlaps the address phase of transfer N+1 with the data phase of transfer N</strong>, enabling 1-transfer-per-cycle peak throughput when <code>HREADY == 1</code>.</p>
                  ${sigTable([
                    ['HCLK / HRESETn', 'Input', 'Global bus clock and active-low reset.'],
                    ['HADDR', 'Input', 'Transfer byte address (valid during Address Phase).'],
                    ['HTRANS[1:0]', 'Input', 'Transfer type: IDLE (00), BUSY (01), NONSEQ (10), SEQ (11).'],
                    ['HWRITE / HSIZE / HBURST', 'Input', 'Direction, transfer width, and burst mode (SINGLE, INCR, WRAP4/8/16).'],
                    ['HWDATA / HRDATA', 'In / Out', 'Write and read data buses (valid during Data Phase).'],
                    ['HREADY', 'Output', 'HIGH = previous transfer finished; LOW inserts wait states.'],
                    ['HRESP', 'Output', 'OKAY (0) or 2-cycle ERROR (1) response.']
                  ])}
                `
              },
              {
                id: 'ahb_errors', title: '1.2 Two-Cycle ERROR Response',
                html: `
                  <p>When an AHB Subordinate signals an error, it must execute a <strong>2-cycle ERROR response</strong>: Cycle 1 drives <code>HRESP=1, HREADY=0</code>; Cycle 2 drives <code>HRESP=1, HREADY=1</code>. This gives the Master one cycle to cancel the already-pipelined next address (switching <code>HTRANS</code> to <code>IDLE</code>).</p>
                `
              },
              {
                id: 'ahb_bursts', title: '1.3 Burst Types, HTRANS Rules & 1KB Boundary',
                html: `
                  <p>AHB supports fixed-length and undefined-length bursts encoded on <code>HBURST[2:0]</code>:</p>
                  <ul>
                    <li><strong>SINGLE (000)</strong> and <strong>INCR (001)</strong> (undefined-length incrementing burst).</li>
                    <li><strong>WRAP4/8/16</strong> (wrapping at <code>beats × bytes/beat</code>) and <strong>INCR4/8/16</strong>.</li>
                  </ul>
                  <p><strong>1KB Boundary Rule:</strong> No AHB burst may cross a <strong>1KB (0x400)</strong> address boundary—unlike AXI4, which uses a 4KB boundary.</p>
                  <ul>
                    <li><strong>IDLE (00):</strong> No transfer required; subordinate must return zero-wait-state <code>OKAY</code>.</li>
                    <li><strong>BUSY (01):</strong> Manager inserts idle cycles inside an ongoing burst; next beat remains <code>SEQ</code>.</li>
                    <li><strong>NONSEQ (10):</strong> Single transfer or first beat of any burst.</li>
                    <li><strong>SEQ (11):</strong> Remaining beats of a burst; address relates to previous beat.</li>
                  </ul>
                  <div class="callout"><div class="callout-title">Wait-State Rule</div>When <code>HREADY == 0</code>, the Manager must hold address/control signals constant (except it may change <code>IDLE → NONSEQ</code> or cancel a burst during a 2-cycle <code>ERROR</code>).</div>
                `
              }
            ]
          },
          {
            id: 'ahb-ch2', title: 'Chapter 2: AHB vs AXI4 Comparison', estMin: 6,
            sections: [
              {
                id: 'ahb_vs_axi', title: '2.1 Architectural Tradeoffs',
                html: `
                  <ul>
                    <li><strong>Channels:</strong> AHB uses a shared address/control bus; AXI4 has 5 fully independent channels.</li>
                    <li><strong>Concurrency:</strong> AHB allows 1 active transfer in flight; AXI4 supports many outstanding &amp; out-of-order transactions.</li>
                    <li><strong>Latency/Area:</strong> AHB has much smaller gate count and fits Cortex-M class MCUs; AXI4 scales to high-bandwidth multi-core SoCs.</li>
                  </ul>
                `
              },
              {
                id: 'ahb_arb_ahb5', title: '2.2 HREADY vs HREADYOUT & AHB5 Extensions',
                html: `
                  <p>In a multi-subordinate AHB-Lite interconnect, each subordinate outputs its own <code>HREADYOUTx</code>. The central mux selects the active subordinate’s <code>HREADYOUT</code> (registered from the previous address phase) to drive the global <code>HREADY</code> fed back to the Manager <em>and</em> all subordinates.</p>
                  <p><strong>AHB5 (AMBA 5)</strong> modernizes AHB-Lite for ARMv8-M (TrustZone) processors by adding:</p>
                  <ul>
                    <li><strong>HNONSEC:</strong> Secure vs Non-Secure transaction indicator.</li>
                    <li><strong>HEXCL / HEXOKAY:</strong> Exclusive access support for lock-free atomics (<code>LDREX/STREX</code>).</li>
                    <li><strong>HPROT[6:0]:</strong> Extended memory attributes (shareable, modifiable, lookup, allocate).</li>
                    <li><strong>User Signals:</strong> Optional <code>HAUSER/HWUSER/HRUSER</code> sidebands.</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },

      {
        id: 'apb',
        name: 'AMBA APB',
        code: 'APB',
        category: 'AMBA Protocols',
        level: '2 Chapters',
        accent: 'primary',
        description: 'Ultra-low-power, non-pipelined peripheral bus for UART, SPI, I2C, timers, and GPIO registers.',
        chapters: [
          {
            id: 'apb-ch1', title: 'Chapter 1: APB States & Signals', estMin: 7,
            sections: [
              {
                id: 'apb_fsm', title: '1.1 IDLE → SETUP → ACCESS State Machine',
                html: `
                  <p>APB minimizes switching power and logic complexity with a simple 3-state FSM requiring at least <strong>2 clock cycles per transfer</strong>:</p>
                  <ul>
                    <li><strong>IDLE:</strong> <code>PSEL = 0, PENABLE = 0</code>. No active transfer.</li>
                    <li><strong>SETUP:</strong> <code>PSEL = 1, PENABLE = 0</code>. Driven for exactly 1 cycle with address/control stable.</li>
                    <li><strong>ACCESS:</strong> <code>PSEL = 1, PENABLE = 1</code>. Holds until Subordinate asserts <code>PREADY = 1</code>.</li>
                  </ul>
                  ${sigTable([
                    ['PSELx', 'Input', 'Selects the target peripheral subordinate.'],
                    ['PENABLE', 'Input', 'Indicates the second (ACCESS) and subsequent cycles of an APB transfer.'],
                    ['PWRITE', 'Input', '1 = Write, 0 = Read.'],
                    ['PADDR / PWDATA / PRDATA', 'In / Out', 'Address, write data, and read data buses.'],
                    ['PREADY', 'Output', 'Used by subordinate to extend transfer with wait states.'],
                    ['PSLVERR', 'Output', 'Optional error indicator sampled when PSEL &amp; PENABLE &amp; PREADY are HIGH.']
                  ])}
                `
              },
              {
                id: 'apb_timing_wait', title: '1.2 Wait States, Back-to-Back Transfers & PSLVERR',
                html: `
                  <ul>
                    <li><strong>Zero-wait transfer:</strong> T1 = SETUP (<code>PSEL=1, PENABLE=0</code>), T2 = ACCESS (<code>PSEL=1, PENABLE=1, PREADY=1</code>) → completes in 2 cycles.</li>
                    <li><strong>With wait states:</strong> If <code>PREADY == 0</code> in ACCESS, the Requester must hold <code>PADDR</code>, <code>PWRITE</code>, <code>PSEL</code>, <code>PENABLE</code>, <code>PWDATA</code>, <code>PSTRB</code>, and <code>PPROT</code> strictly stable until <code>PREADY == 1</code>.</li>
                    <li><strong>Back-to-back transfers:</strong> After ACCESS completes with <code>PREADY == 1</code>, the FSM transitions directly to <strong>SETUP</strong> (not IDLE!) when another transfer is pending.</li>
                    <li><strong>PSLVERR validity:</strong> <code>PSLVERR</code> is only sampled and meaningful on the final cycle of ACCESS (<code>PSEL &amp;&amp; PENABLE &amp;&amp; PREADY</code>). It is ignored in IDLE, SETUP, and wait cycles.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'apb-ch2', title: 'Chapter 2: Practical APB4 & APB5 Features', estMin: 6,
            sections: [
              {
                id: 'apb4_enh', title: '2.1 PSTRB and PPROT in APB4',
                html: `
                  <p>APB4 adds <code>PSTRB[3:0]</code> for sparse byte writes (must be all zeros during reads) and <code>PPROT[2:0]</code> for secure/privileged peripheral access control.</p>
                `
              },
              {
                id: 'apb_rtl_slave', title: '2.2 Synthesizable APB4 Subordinate RTL & APB5 Highlights',
                html: `
                  <span class="code-label">SystemVerilog — APB4 Byte-Enabled Register Write/Read</span>
                  <pre class="code-block">wire apb_access = PSEL && PENABLE && PREADY;
wire apb_write  = apb_access && PWRITE;
wire apb_read   = apb_access && !PWRITE;

assign PREADY  = 1'b1; // Zero-wait CSR slave
assign PSLVERR = apb_access && (PADDR[7:2] >= 6'd16); // Unmapped offset

always_ff @(posedge PCLK or negedge PRESETn) begin
  if (!PRESETn) reg_cfg <= 32'h0;
  else if (apb_write && PADDR[7:2] == 6'h00) begin
    for (int i = 0; i < 4; i++)
      if (PSTRB[i]) reg_cfg[i*8 +: 8] <= PWDATA[i*8 +: 8];
  end
end</pre>
                  <div class="callout info"><div class="callout-title">APB5 Additions</div>APB5 adds optional <strong>PWAKEUP</strong> (glitch-free wake signal for clock gating), <strong>User signals</strong> (<code>PAUSER/PWUSER/PRUSER/PBUSER</code>), and parity/check signals for functional safety (ISO 26262).</div>
                `
              }
            ]
          }
        ]
      },

      // ==================== STORAGE PROTOCOLS ====================
      {
        id: 'mipi-unipro',
        name: 'MIPI UniPro',
        code: 'UniPro',
        category: 'Storage Protocols',
        level: '5 Chapters',
        accent: 'amber',
        description: 'Complete MIPI UniPro v3.0 & legacy v2.0 stack: L1.5–L4, DME/PACP, HS-G6 (~46.6 Gbps/lane), PAM4, 1b1b, TFS, RS-FEC(255,249), CRC-64 & UFS 5.0.',
        chapters: [
          {
            id: 'unipro-ch1', title: 'Chapter 1: UniPro Architecture & Layers', estMin: 8,
            sections: [
              {
                id: 'unipro_layers', title: '1.1 UniPro Protocol Stack',
                html: `
                  <p><strong>MIPI UniPro</strong> provides reliable, error-checked, flow-controlled transport between a Host and Device over MIPI M-PHY. It spans Layers 1.5 through 4 alongside the cross-layer <strong>DME</strong> management plane.</p>
                  <div class="diagram-box">${D.ufsStack()}<div class="diagram-caption">Figure S.1 — UFS / MIPI UniPro / MIPI M-PHY Layered Stack</div></div>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Layer</th><th>Name</th><th>Data Unit</th><th>Core Responsibility</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">LA</td><td>Application Layer</td><td>Message</td><td>Payload &amp; protocol semantics (e.g., UFS/UPIU — outside UniPro scope)</td></tr>
                        <tr><td class="mono">L4</td><td>Transport (T)</td><td>Segment</td><td>CPort multiplexing, SAR (Segmentation &amp; Reassembly), end-to-end credit flow control</td></tr>
                        <tr><td class="mono">L3</td><td>Network (N)</td><td>Packet</td><td>DeviceID addressing &amp; packet assembly (pass-through in point-to-point UFS)</td></tr>
                        <tr><td class="mono">L2</td><td>Data Link (DL)</td><td>Frame</td><td>Single-hop reliability, CRC, replay/FEC, TC0/TC1 preemption, flow control (<code>CreditMode128</code> in v3.0)</td></tr>
                        <tr><td class="mono">L1.5</td><td>PHY Adapter (PA)</td><td>UniPro Symbol</td><td>Abstracts M-PHY, multi-lane striping/alignment, HSLS/PA_INIT, EQ training, PMC, PACP</td></tr>
                        <tr><td class="mono">L1</td><td>Physical (M-PHY)</td><td>PHY Symbol</td><td>Differential serial signaling (NRZ 8b/10b or v6.0 PAM4 1b1b), CDR, electrical states</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'unipro_dl_afc', title: '1.2 L2 Data Link Framing, TC0/TC1 & AFC Flow Control',
                html: `
                  <p>UniPro L2 ensures lossless packet delivery over chip-to-chip lanes using <strong>two traffic classes (TC0 and TC1)</strong> and sliding-window credits:</p>
                  <ul>
                    <li><strong>Frame Sequence Numbers (FSN):</strong> Each legacy Data Link frame carries a 5-bit sequence number (0–31) so the receiver detects dropped/corrupted frames immediately.</li>
                    <li><strong>CRC-16 Protection (8b/10b mode):</strong> Every legacy DL frame ends with a 16-bit CRC. Bad frames trigger a <strong>NAC (Negative Acknowledgment)</strong> control frame requesting replay from the sender’s retry buffer.</li>
                    <li><strong>AFC (Acknowledgement &amp; Flow Control):</strong> Control frames carry cumulative ACK sequence numbers and buffer credit updates. In <strong>UniPro v3.0</strong>, <code>CreditMode128</code> is mandated to keep high-speed HS-G6 pipes saturated efficiently.</li>
                    <li><strong>Preemption (TC1 over TC0):</strong> High-priority Traffic Class 1 frames can preempt low-priority TC0 traffic to bound command/control latency.</li>
                  </ul>
                  <div class="callout info"><div class="callout-title">Link Startup Note (Legacy vs v3.0)</div>Legacy UniPro v1.x/v2.0 performs <strong>PA_INIT (TRG_UPR0/1/2)</strong> handshakes in PWM-G1 to discover connected lanes. <strong>UniPro v3.0</strong> mandates <strong>High-Speed Link Startup (M-PHY HS-G1 Rate A)</strong> to slash startup latency (while keeping backward compatibility with v2.0).</div>
                `
              }
            ]
          },
          {
            id: 'unipro-ch2', title: 'Chapter 2: Power Mode Change (PMC) & DME', estMin: 7,
            sections: [
              {
                id: 'unipro_pmc', title: '2.1 Switching Between Gears & Power Modes',
                html: `
                  <p>The <strong>Device Management Entity (DME)</strong> configures UniPro layers using MIB attributes. During a Power Mode Change (PMC), the link transitions cleanly between active high-speed gears (HS-G1 through HS-G5 in v2.0, and up to <strong>HS-G6</strong> in v3.0) and low-power states without losing packets.</p>
                `
              },
              {
                id: 'unipro_hibernate_reset', title: '2.2 Hibern8 Entry/Exit, PACP, Error Handling & Link Reset',
                html: `
                  <ul>
                    <li><strong>Hibern8 (H8):</strong> Deepest low-power link state where both M-PHY TX/RX lanes enter <code>DIF-Z</code> (high-impedance) while UniPro preserves configuration attributes and link state for fast resume.</li>
                    <li><strong>PACP Frames:</strong> L1.5 exchanges <em>PHY Adapter Control Protocol</em> frames (e.g., <code>PACP_PWR_req/cnf</code>, <code>PACP_HIBERNATE_req</code>) to negotiate gear, active lanes, and Rate A/B before switching.</li>
                    <li><strong>Error Escalation:</strong> Recoverable CRC errors trigger L2 NAC/replay (assisted by RS-FEC correction in v3.0 1b1b mode); persistent replay failures or watchdog timeouts escalate via DME error indications to a full <strong>DME_LINKSTARTUP</strong> or cold reset.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'unipro-ch3', title: 'Chapter 3: UniPro v3.0 — HS-G6, PAM4 & 1b1b', estMin: 9,
            sections: [
              {
                id: 'unipro3_overview', title: '3.1 UniPro v3.0 vs v2.0 Complete Comparison (UFS 5.0)',
                html: `
                  <div class="callout info"><div class="callout-title">Source Transparency Note</div>Compiled from official publicly published <strong>MIPI Alliance UniPro v3.0 / M-PHY v6.0</strong> architectural documentation and industry vendor briefs (not extracted verbatim from an unread member-only local PDF). Proprietary register bitfields not published publicly are intentionally omitted rather than guessed.</div>
                  <p><strong>MIPI UniPro v3.0</strong> pairs with <strong>MIPI M-PHY v6.0</strong> to power next-generation <strong>JEDEC UFS 5.0</strong> storage, edge AI/LLM inference, mobile, PC, and automotive systems — doubling per-lane bandwidth while staying <strong>backward compatible with UniPro v2.0</strong>.</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Feature</th><th>MIPI UniPro v2.0</th><th>MIPI UniPro v3.0</th></tr></thead>
                      <tbody>
                        <tr><td>Companion PHY</td><td>M-PHY v5.0</td><td><strong>M-PHY v6.0</strong> (backward compatible w/ v5.0)</td></tr>
                        <tr><td>Target Storage Standard</td><td>JEDEC UFS 4.0</td><td><strong>JEDEC UFS 5.0</strong></td></tr>
                        <tr><td>Max High-Speed Gear</td><td>HS-G5</td><td><strong>HS-G6</strong></td></tr>
                        <tr><td>Max Rate (Per Lane / Dir)</td><td>Up to ~23.32 Gbps</td><td><strong>Up to ~46.6 Gbps</strong> (~46.694 Gbps — 2×)</td></tr>
                        <tr><td>HS Signaling Scheme</td><td>NRZ (2 levels)</td><td><strong>PAM4 (4 levels)</strong> in HS-G6</td></tr>
                        <tr><td>Line Encoding</td><td>8b/10b (20% overhead)</td><td><strong>1b1b</strong> in HS-G6 (slashing coding overhead ~20%)</td></tr>
                        <tr><td>Framing Architecture</td><td>Legacy DL Framing</td><td><strong>Transport Framing Structure (TFS)</strong></td></tr>
                        <tr><td>Forward Error Correction</td><td>None (ARQ replay only)</td><td><strong>RS-FEC (255, 249)</strong></td></tr>
                        <tr><td>Frame CRC (HS-G6)</td><td>CRC-16</td><td><strong>CRC-64</strong> (in 1b1b mode)</td></tr>
                        <tr><td>Link-Layer BER Target</td><td>Standard ARQ-protected</td><td><strong>&lt; 10<sup>-22</sup></strong> application-layer BER</td></tr>
                        <tr><td>Link Startup</td><td>LS (PWM-G1) &amp; HS options</td><td><strong>Mandated HS Link Startup</strong> (M-PHY HS-G1 Rate A)</td></tr>
                        <tr><td>Flow Control Mode</td><td>Legacy / optional modes</td><td><strong><code>CreditMode128</code> mandated</strong></td></tr>
                        <tr><td>TX Equalization Training</td><td>Minimal / legacy</td><td><strong>Enhanced Link Training &amp; Equalization</strong> (pre-shoot, de-emphasis)</td></tr>
                        <tr><td>Deprecated Legacy Modes</td><td>Retained</td><td>Deprecated <code>FastAuto_Mode</code> &amp; <code>Low Speed Mode</code></td></tr>
                        <tr><td>Backward Compatibility</td><td>UniPro v1.x</td><td><strong>Fully backward compatible w/ UniPro v2.0</strong></td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'unipro3_hs_startup_eq', title: '3.2 High-Speed Link Startup (HSLS) & PAM4 Equalization Training',
                html: `
                  <ul>
                    <li><strong>Mandated High-Speed Link Startup (HSLS):</strong> UniPro v3.0 mandates startup in <strong>M-PHY HS-G1 Rate A</strong> rather than relying solely on slow PWM-G1 discovery. Result: significantly lower boot, resume, and link-recovery latency.</li>
                    <li><strong>Why PAM4 Needs Link Training:</strong> PAM4 packs 2 bits into 4 voltage levels — shrinking eye height roughly by a factor of 3 compared to NRZ and making signals far more sensitive to noise and <strong>Inter-Symbol Interference (ISI)</strong> at ~46.6 Gbps/lane.</li>
                    <li><strong>Tx Equalization Procedures:</strong> UniPro v3.0 defines link training &amp; equalization handshakes enabling the receiver and application layer to tune optimal transmitter parameters (<strong>pre-shoot</strong> and <strong>de-emphasis</strong>) across real PCB/package channels before entering full-speed HS-G6 data transfer.</li>
                    <li><strong>Dual-Simplex Multi-Lane Alignment:</strong> L1.5 continues to abstract multi-lane bundling (striping across active TX/RX lanes) with deskew/lane-alignment logic updated for high-speed 1b1b/PAM4 operation.</li>
                  </ul>
                  <div class="callout tip"><div class="callout-title">Interview Shortcut — Why 1b1b + PAM4?</div>Moving from 8b/10b to <strong>1b1b</strong> reclaims ~20% coding overhead, while <strong>PAM4</strong> doubles bits per symbol — together delivering ~46.6 Gbps/lane without doubling the analog Nyquist frequency of the PCB channel.</div>
                `
              }
            ]
          },
          {
            id: 'unipro-ch4', title: 'Chapter 4: TFS, RS-FEC, CRC-64 & L3/L4/DME/PACP', estMin: 9,
            sections: [
              {
                id: 'unipro3_tfs_fec', title: '4.1 Transport Framing Structure (TFS), RS-FEC(255,249) & CRC-64',
                html: `
                  <p>To sustain ultra-low <strong>BER &lt; 10<sup>-22</sup></strong> over noisy PAM4 HS-G6 lanes with zero 8b/10b overhead, UniPro v3.0 introduces the <strong>Transport Framing Structure (TFS)</strong> data path:</p>
                  <div class="diagram-box">
                    <svg viewBox="0 0 760 156" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UniPro v3.0 TFS RS-FEC 1b1b PAM4 Pipeline">
                      <defs>
                        <marker id="up3Arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                          <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8"/>
                        </marker>
                      </defs>
                      <rect x="6" y="6" width="748" height="144" rx="10" fill="rgba(15,23,42,0.45)" stroke="rgba(148,163,184,0.28)"/>
                      <text x="20" y="26" fill="#fbbf24" font-size="11" font-family="monospace" font-weight="800">MIPI UniPro v3.0 — HS-G6 (1b1b / PAM4) Transmit Framing &amp; Integrity Pipeline</text>
                      <g font-family="monospace" font-size="9.8" text-anchor="middle" font-weight="700">
                        <rect x="20" y="48" width="90" height="58" rx="6" fill="rgba(56,189,248,0.14)" stroke="#38bdf8"/>
                        <text x="65" y="72" fill="#e2e8f0">L4 / L3 / L2</text>
                        <text x="65" y="88" fill="#38bdf8">CreditMode128</text>
                        <line x1="110" y1="77" x2="128" y2="77" stroke="#38bdf8" stroke-width="1.8" marker-end="url(#up3Arr)"/>

                        <rect x="132" y="48" width="96" height="58" rx="6" fill="rgba(167,139,250,0.14)" stroke="#a78bfa"/>
                        <text x="180" y="72" fill="#e2e8f0">TFS Framing</text>
                        <text x="180" y="88" fill="#a78bfa">+ Scrambling</text>
                        <line x1="228" y1="77" x2="246" y2="77" stroke="#38bdf8" stroke-width="1.8" marker-end="url(#up3Arr)"/>

                        <rect x="250" y="48" width="84" height="58" rx="6" fill="rgba(52,211,153,0.14)" stroke="#34d399"/>
                        <text x="292" y="72" fill="#e2e8f0">CRC-64</text>
                        <text x="292" y="88" fill="#34d399">Error Detect</text>
                        <line x1="334" y1="77" x2="352" y2="77" stroke="#38bdf8" stroke-width="1.8" marker-end="url(#up3Arr)"/>

                        <rect x="356" y="48" width="112" height="58" rx="6" fill="rgba(251,191,36,0.16)" stroke="#fbbf24"/>
                        <text x="412" y="72" fill="#e2e8f0">RS-FEC</text>
                        <text x="412" y="88" fill="#fbbf24">(255, 249)</text>
                        <line x1="468" y1="77" x2="486" y2="77" stroke="#38bdf8" stroke-width="1.8" marker-end="url(#up3Arr)"/>

                        <rect x="490" y="48" width="114" height="58" rx="6" fill="rgba(251,113,133,0.14)" stroke="#fb7185"/>
                        <text x="547" y="68" fill="#e2e8f0">1b1b + Gray</text>
                        <text x="547" y="82" fill="#fb7185">+ Precoding</text>
                        <text x="547" y="96" fill="#94a3b8" font-size="8.6">Lane Align</text>
                        <line x1="604" y1="77" x2="622" y2="77" stroke="#38bdf8" stroke-width="1.8" marker-end="url(#up3Arr)"/>

                        <rect x="626" y="48" width="114" height="58" rx="6" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" stroke-width="1.5"/>
                        <text x="683" y="70" fill="#e2e8f0">M-PHY v6.0</text>
                        <text x="683" y="85" fill="#38bdf8">PAM4 HS-G6</text>
                        <text x="683" y="99" fill="#34d399" font-size="8.6">~46.6 Gbps/ln</text>
                      </g>
                      <text x="380" y="132" fill="#94a3b8" font-size="9.5" font-family="monospace" text-anchor="middle">Receiver reverses pipeline: EQ/CDR → Decode/De-precode/De-Gray → Lane Deskew → RS-FEC Correct → CRC-64 Verify → Descramble → L2/L3/L4</text>
                    </svg>
                    <div class="diagram-caption">Figure S.2 — UniPro v3.0 1b1b / TFS Integrity Pipeline (conceptual architecture from public MIPI specs)</div>
                  </div>
                  <ul>
                    <li><strong>RS-FEC (255, 249):</strong> Adds 6 Reed-Solomon parity symbols per 249 data symbols (255 total codeword), correcting random and burst symbol errors introduced by PAM4 noise <em>on the fly</em> without waiting for round-trip retransmission!</li>
                    <li><strong>CRC-64 Detection:</strong> Provides ultra-strong residual error detection (vastly lower undetected error probability than CRC-16) after FEC decoding in 1b1b mode.</li>
                    <li><strong>Scrambling:</strong> Replaces 8b/10b DC-balance coding — breaks up long runs of identical symbols for reliable CDR clock lock and reduces EMI spectral peaks.</li>
                    <li><strong>Gray Coding &amp; Precoding:</strong> Gray coding ensures adjacent PAM4 voltage-level errors flip only <strong>1 bit</strong> (instead of 2), while precoding limits burst error propagation inside DFE equalizers.</li>
                  </ul>
                `
              },
              {
                id: 'unipro3_l3_l4_dme', title: '4.2 Complete L3 Network, L4 Transport, DME & PACP Deep Dive',
                html: `
                  <ul>
                    <li><strong>Layer 3 — Network (N):</strong> Structures Packets and carries DeviceID addressing fields for multi-node topologies. In point-to-point storage links like UFS 4.0 / 5.0, L3 acts primarily as a lightweight, transparent <strong>pass-through</strong> connecting L2 frames to L4 CPorts.</li>
                    <li><strong>Layer 4 — Transport (T):</strong>
                      <ul>
                        <li><strong>CPorts (Connection Ports):</strong> Multiplex multiple independent logical streams (commands, data, queries, task management) over one physical UniPro link.</li>
                        <li><strong>SAR (Segmentation &amp; Reassembly):</strong> Splits large application Messages into transport Segments sized for lower layers and reassembles them accurately at the receiver.</li>
                        <li><strong>End-to-End Flow Control:</strong> Tracks credit-based buffer space per CPort so one busy stream cannot overflow the peer receiver.</li>
                      </ul>
                    </li>
                    <li><strong>DME (Device Management Entity):</strong> The cross-layer control plane holding MIB <strong>Attributes</strong> across L1.5–L4. Exposed via <strong>DME-SAP</strong> commands (such as <code>DME_GET</code>, <code>DME_SET</code>, <code>DME_PEER_GET</code>, <code>DME_PEER_SET</code>, <code>DME_LINKSTARTUP</code>, <code>DME_HIBERNATE_ENTER/EXIT</code>) to configure gears, lanes, timeouts, and error recovery.</li>
                    <li><strong>PACP (PHY Adapter Control Protocol):</strong> Peer-to-peer L1.5 control frames enabling both sides’ DMEs to negotiate capabilities, equalization settings, Power Mode Changes (<code>PACP_PWR_req/cnf</code>), and Hibern8 transitions (<code>PACP_HIBERNATE_req</code>) reliably across the link.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'unipro-ch5', title: 'Chapter 5: Verification, Debug & Triple-Check Coverage Matrix', estMin: 8,
            sections: [
              {
                id: 'unipro3_coverage_matrix', title: '5.1 Triple-Checked UniPro v3.0 Specification Coverage Checklist',
                html: `
                  <p>Cross-checked against every publicly documented architectural area of <strong>MIPI UniPro v3.0</strong> and its companion <strong>M-PHY v6.0</strong> stack:</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>UniPro v3.0 Area</th><th>Content Covered</th><th>MCQs</th><th>Status</th></tr></thead>
                      <tbody>
                        <tr><td>L1 Boundary / M-PHY v6.0</td><td>HS-G6 (~46.6 Gbps/ln), PAM4, 1b1b, backward compat w/ v5.0</td><td><code>UNI011–013, 026</code></td><td>✓ Covered</td></tr>
                        <tr><td>L1.5 PHY Adapter (PA)</td><td>Multi-lane striping/alignment, HSLS (HS-G1 Rate A), EQ training</td><td><code>UNI008, 014–016, 027</code></td><td>✓ Covered</td></tr>
                        <tr><td>L2 Data Link &amp; TFS</td><td>TFS framing, RS-FEC(255,249), CRC-64, scrambling, Gray/precoding, BER &lt; 10<sup>-22</sup></td><td><code>UNI001, 005–007, 017–022</code></td><td>✓ Covered</td></tr>
                        <tr><td>Flow Control &amp; Deprecations</td><td>Mandated <code>CreditMode128</code>, deprecated <code>FastAuto_Mode</code> &amp; LS Mode</td><td><code>UNI023–024</code></td><td>✓ Covered</td></tr>
                        <tr><td>L3 Network (N)</td><td>DeviceID routing, Packet unit, pass-through in UFS</td><td><code>UNI003, 025</code></td><td>✓ Covered</td></tr>
                        <tr><td>L4 Transport (T)</td><td>CPorts, SAR, per-CPort credit-based flow control</td><td><code>UNI004, 028</code></td><td>✓ Covered</td></tr>
                        <tr><td>DME, MIB &amp; PACP</td><td>Attributes, DME-SAP, PMC, Hibern8, peer negotiation, reset</td><td><code>UNI002, 009–010, 029</code></td><td>✓ Covered</td></tr>
                        <tr><td>Backward Compat &amp; Debug</td><td>v2.0 interop, error escalation, FEC/CRC-64/HSLS triage</td><td><code>UNI030</code></td><td>✓ Covered</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'unipro3_debug_cheatsheet', title: '5.2 Practical UniPro v3.0 Debug Playbook & Key Numbers',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Symptom / Failure</th><th>Likely Root Cause</th><th>First Check</th></tr></thead>
                      <tbody>
                        <tr><td>HS-G6 link fails to train</td><td>Excessive channel ISI or bad EQ presets</td><td>Check Tx pre-shoot/de-emphasis training log &amp; fallback to HS-G5</td></tr>
                        <tr><td>RS-FEC uncorrectable spikes</td><td>PAM4 eye closure, skew, or scrambler mismatch</td><td>Verify lane deskew, Gray/precoding config, and RX eye margin</td></tr>
                        <tr><td>CRC-64 errors after FEC pass</td><td>Burst error exceeding RS-FEC(255,249) capacity</td><td>Check power-rail noise / crosstalk &amp; replay/escalation counters</td></tr>
                        <tr><td>Slow boot / link recovery</td><td>Falling back to legacy LS startup instead of HSLS</td><td>Confirm both peers support mandated HS-G1 Rate A startup</td></tr>
                        <tr><td>Stalled throughput in HS-G6</td><td>Insufficient credit window or TC0 starvation</td><td>Confirm <code>CreditMode128</code> active and inspect TC0/TC1 AFC credits</td></tr>
                        <tr><td>v3.0 ↔ v2.0 interop failure</td><td>Negotiating unsupported 1b1b/HS-G6 mode on v2.0 peer</td><td>Verify capability exchange falls back cleanly to 8b/10b &amp; ≤ HS-G5</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="callout tip"><div class="callout-title">Must-Memorize UniPro v3.0 Numbers</div><strong>46.6 Gbps/lane</strong> (HS-G6 PAM4) • <strong>1b1b</strong> (~20% lower coding overhead) • <strong>RS-FEC (255, 249)</strong> • <strong>CRC-64</strong> • <strong>BER &lt; 10<sup>-22</sup></strong> • <strong>HS-G1 Rate A</strong> startup • <strong><code>CreditMode128</code></strong> mandated • Compatible with <strong>UniPro v2.0 / M-PHY v5.0</strong> • Powers <strong>JEDEC UFS 5.0</strong>.</div>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'ufs-host',
        name: 'UFS Host',
        code: 'UFS-H',
        category: 'Storage Protocols',
        level: '4 Chapters',
        accent: 'amber',
        description: 'Complete UFSHCI 4.0 / 5.0 (JESD223G) Host Controller: SDB & MCQ queues, UTRD/PRDT DMA, UPIUs, UIC commands, inline hashing & debug.',
        chapters: [
          {
            id: 'ufsh-ch1', title: 'Chapter 1: UFSHCI & Command Queuing', estMin: 7,
            sections: [
              {
                id: 'ufsh_hci', title: '1.1 Doorbell Registers & Transfer Lists',
                html: `
                  <p>The <strong>UFS Host Controller</strong> bridges the SoC AXI bus to the UniPro/M-PHY link using the JEDEC <strong>UFSHCI</strong> specification:</p>
                  <ul>
                    <li>Software prepares <strong>UFS Transfer Request Descriptors (UTRD)</strong> in DRAM containing Command UPIUs and PRDT scatter-gather tables.</li>
                    <li>Software rings the <strong>UTRLDBR</strong> doorbell register; the Host Controller fetches and dispatches commands in parallel (up to 32 slots in legacy mode, or MCQ multi-queue in UFS 4.0+).</li>
                    <li>Completion triggers an interrupt after writing the Response UPIU back to DRAM.</li>
                  </ul>
                `
              },
              {
                id: 'ufsh_mcq', title: '1.2 UFS 4.0 Multi-Circular Queue (MCQ) vs Legacy Doorbell',
                html: `
                  <p>Legacy UFSHCI uses a single 32-bit doorbell register (<code>UTRLDBR</code>) protected by OS spinlocks—creating a bottleneck on modern multi-core mobile SoCs. <strong>UFSHCI 4.0+ Multi-Circular Queue (MCQ)</strong> introduces an NVMe-like queue architecture:</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Feature</th><th>Legacy Single-Doorbell (SDB)</th><th>MCQ (UFSHCI 4.0 / 5.0)</th></tr></thead>
                      <tbody>
                        <tr><td>Queue Architecture</td><td>1 shared 32-slot list</td><td>Multiple independent Submission &amp; Completion Queue pairs (SQ/CQ)</td></tr>
                        <tr><td>CPU Core Scaling</td><td>Lock contention on shared doorbell</td><td>Per-CPU lockless queues (head/tail pointers)</td></tr>
                        <tr><td>Interrupt Handling</td><td>Single shared interrupt vector</td><td>Multiple MSI/ESI interrupt vectors per CQ</td></tr>
                        <tr><td>IOPS Overhead</td><td>Higher software synchronization cost</td><td>Lower latency &amp; higher random IOPS</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          },
          {
            id: 'ufsh-ch2', title: 'Chapter 2: UPIU Packet Types & DMA', estMin: 6,
            sections: [
              {
                id: 'ufsh_upiu', title: '2.1 Core UFS Protocol Information Units',
                html: `
                  <p>All host-device commands and data travel in <strong>UPIU</strong> frames: <em>COMMAND</em>, <em>RESPONSE</em>, <em>DATA IN</em>, <em>DATA OUT</em>, <em>READY TO TRANSFER (RTT)</em>, <em>QUERY REQUEST/RESPONSE</em>, and <em>TASK MANAGEMENT</em>.</p>
                `
              },
              {
                id: 'ufsh_prdt_dma', title: '2.2 PRDT Scatter-Gather, UPIU Header & UIC Commands',
                html: `
                  <ul>
                    <li><strong>UPIU Basic Header (12 bytes):</strong> Contains Transaction Type, Flags, LUN, Task Tag, Command Set Type, Query/Task Function, Response/Status, and Total EHS / Data Segment lengths.</li>
                    <li><strong>PRDT (Physical Region Description Table):</strong> Lists non-contiguous host DRAM buffer addresses and byte counts so the UFS Host DMA streams payloads directly without CPU bounce copies.</li>
                    <li><strong>UIC Commands (UICCMD):</strong> Software configures UniPro/M-PHY MIB attributes directly using <code>DME_GET</code>, <code>DME_SET</code>, <code>DME_PEER_GET</code>, <code>DME_HIBERNATE_ENTER/EXIT</code>, and <code>DME_LINKSTARTUP</code>.</li>
                  </ul>
                  <div class="callout tip"><div class="callout-title">Task Tag Matching</div>Every outstanding command receives a unique <strong>Task Tag</strong> carried across COMMAND, RTT, DATA IN/OUT, and RESPONSE UPIUs so out-of-order completions correlate cleanly.</div>
                `
              }
            ]
          },
          {
            id: 'ufsh-ch3', title: 'Chapter 3: UFSHCI 5.0 (JESD223G) & Host Architecture', estMin: 8,
            sections: [
              {
                id: 'ufsh5_overview', title: '3.1 UFSHCI 4.0 vs 5.0 (JESD223G) Key Upgrades',
                html: `
                  <div class="callout info"><div class="callout-title">Source Transparency Note</div>Compiled from publicly published <strong>JEDEC UFS 5.0 (JESD220H) / UFSHCI 5.0 (JESD223G)</strong> announcements and vendor briefs — not extracted verbatim from an unread local PDF. Proprietary register offsets are intentionally omitted rather than guessed.</div>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Capability</th><th>UFSHCI 4.0</th><th>UFSHCI 5.0 (JESD223G)</th></tr></thead>
                      <tbody>
                        <tr><td>Sequential Bandwidth</td><td>Up to ~5.8 GB/s (HS-G5 2-lane)</td><td><strong>Up to ~10.8 GB/s</strong> (HS-G6 2-lane)</td></tr>
                        <tr><td>Interconnect Stack</td><td>UniPro v2.0 + M-PHY v5.0</td><td><strong>UniPro v3.0 + M-PHY v6.0</strong></td></tr>
                        <tr><td>Queue Architecture</td><td>MCQ (per-CPU SQ/CQ + ESI/MSI)</td><td><strong>MCQ scaling</strong> optimized for ~10.8 GB/s pipelines</td></tr>
                        <tr><td>Inline Security</td><td>Inline Encryption (ICE) support</td><td><strong>Hardware Inline Hashing</strong> (SHA integrity checks in data path)</td></tr>
                        <tr><td>Link Training Control</td><td>Standard UIC / DME setup</td><td><strong>Integrated Link Equalization</strong> control for PAM4 HS-G6</td></tr>
                        <tr><td>Power Architecture</td><td>Shared/legacy rails</td><td>Supports <strong>separate PHY &amp; memory power rails</strong> (noise isolation)</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'ufsh5_flow_diagram', title: '3.2 End-to-End Host Controller Data Path & Error Handling',
                html: `
                  <div class="diagram-box">
                    <svg viewBox="0 0 760 156" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UFS Host Controller Data Path Diagram">
                      <defs>
                        <marker id="ufshArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                          <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbf24"/>
                        </marker>
                      </defs>
                      <rect x="6" y="6" width="748" height="144" rx="10" fill="rgba(15,23,42,0.45)" stroke="rgba(148,163,184,0.28)"/>
                      <text x="20" y="26" fill="#fbbf24" font-size="11" font-family="monospace" font-weight="800">UFS Host Controller (UFSHCI 5.0) — SoC Memory to UniPro v3.0 / M-PHY v6.0 Path</text>
                      <g font-family="monospace" font-size="9.6" text-anchor="middle" font-weight="700">
                        <rect x="20" y="48" width="112" height="58" rx="6" fill="rgba(56,189,248,0.14)" stroke="#38bdf8"/>
                        <text x="76" y="70" fill="#e2e8f0">Host DRAM</text>
                        <text x="76" y="84" fill="#38bdf8">UTRD / SQ / CQ</text>
                        <text x="76" y="98" fill="#94a3b8" font-size="8.6">+ PRDT Buffers</text>
                        <line x1="132" y1="77" x2="152" y2="77" stroke="#fbbf24" stroke-width="1.8" marker-end="url(#ufshArr)"/>

                        <rect x="156" y="48" width="112" height="58" rx="6" fill="rgba(167,139,250,0.14)" stroke="#a78bfa"/>
                        <text x="212" y="70" fill="#e2e8f0">AXI DMA +</text>
                        <text x="212" y="84" fill="#a78bfa">Queue Engine</text>
                        <text x="212" y="98" fill="#94a3b8" font-size="8.6">MCQ / SDB</text>
                        <line x1="268" y1="77" x2="288" y2="77" stroke="#fbbf24" stroke-width="1.8" marker-end="url(#ufshArr)"/>

                        <rect x="292" y="48" width="118" height="58" rx="6" fill="rgba(52,211,153,0.14)" stroke="#34d399"/>
                        <text x="351" y="70" fill="#e2e8f0">Inline Security</text>
                        <text x="351" y="84" fill="#34d399">Hashing (SHA)</text>
                        <text x="351" y="98" fill="#94a3b8" font-size="8.6">+ Crypto (ICE)</text>
                        <line x1="410" y1="77" x2="430" y2="77" stroke="#fbbf24" stroke-width="1.8" marker-end="url(#ufshArr)"/>

                        <rect x="434" y="48" width="116" height="58" rx="6" fill="rgba(251,191,36,0.16)" stroke="#fbbf24"/>
                        <text x="492" y="70" fill="#e2e8f0">UPIU / UTP</text>
                        <text x="492" y="84" fill="#fbbf24">Packet Engine</text>
                        <text x="492" y="98" fill="#94a3b8" font-size="8.6">12B Hdr · Tag</text>
                        <line x1="550" y1="77" x2="570" y2="77" stroke="#fbbf24" stroke-width="1.8" marker-end="url(#ufshArr)"/>

                        <rect x="574" y="48" width="166" height="58" rx="6" fill="rgba(251,113,133,0.14)" stroke="#fb7185"/>
                        <text x="657" y="68" fill="#e2e8f0">UniPro v3.0</text>
                        <text x="657" y="82" fill="#fb7185">+ M-PHY v6.0</text>
                        <text x="657" y="96" fill="#34d399" font-size="8.6">HS-G6 · ~10.8 GB/s</text>
                      </g>
                      <text x="380" y="132" fill="#94a3b8" font-size="9.4" font-family="monospace" text-anchor="middle">Control plane: Host Driver ↔ UICCMD (DME_GET/SET, LINKSTARTUP, HIBERN8) ↔ UniPro DME / EQ Training</text>
                    </svg>
                    <div class="diagram-caption">Figure S.4 — UFS Host Controller (UFSHCI 5.0) End-to-End Architecture</div>
                  </div>
                  <ul>
                    <li><strong>Overall Command Status (OCS):</strong> Host Controller writes a completion status inside the UTRD / CQ entry indicating success, invalid PRDT, host error, or task abort.</li>
                    <li><strong>Task Management Requests (TMR):</strong> Supports <code>ABORT TASK</code>, <code>ABORT TASK SET</code>, <code>LUN RESET</code>, and <code>CLEAR TASK SET</code> to recover stalled commands without resetting the whole link.</li>
                    <li><strong>Interrupt Coalescing / Aggregation:</strong> Groups bursts of completions to avoid overwhelming mobile CPUs at high random IOPS.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'ufsh-ch4', title: 'Chapter 4: Coverage Matrix & Debug Playbook', estMin: 6,
            sections: [
              {
                id: 'ufsh5_coverage_matrix', title: '4.1 Triple-Checked UFS Host Coverage Checklist',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>UFS Host / UFSHCI Area</th><th>Sections</th><th>MCQs</th><th>Status</th></tr></thead>
                      <tbody>
                        <tr><td>SDB, UTRD &amp; UTRLDBR</td><td><code>ufsh_hci</code></td><td><code>UFSH001, 003, 011–012</code></td><td>✓ Covered</td></tr>
                        <tr><td>MCQ (SQ/CQ, ESI/MSI)</td><td><code>ufsh_mcq</code></td><td><code>UFSH004–006, 013–014</code></td><td>✓ Covered</td></tr>
                        <tr><td>UPIU Format &amp; Types</td><td><code>ufsh_upiu, ufsh_prdt_dma</code></td><td><code>UFSH002, 007, 010, 015–016</code></td><td>✓ Covered</td></tr>
                        <tr><td>PRDT Scatter-Gather &amp; DMA</td><td><code>ufsh_prdt_dma, ufsh5_flow_diagram</code></td><td><code>UFSH008, 017</code></td><td>✓ Covered</td></tr>
                        <tr><td>UIC / DME Commands</td><td><code>ufsh_prdt_dma</code></td><td><code>UFSH009, 018</code></td><td>✓ Covered</td></tr>
                        <tr><td>UFSHCI 5.0, Inline Hashing &amp; EQ</td><td><code>ufsh5_overview</code></td><td><code>UFSH019–022</code></td><td>✓ Covered</td></tr>
                        <tr><td>OCS, Task Mgmt, Coalescing &amp; Debug</td><td><code>ufsh5_flow_diagram, ufsh5_debug_cheatsheet</code></td><td><code>UFSH023–024</code></td><td>✓ Covered</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'ufsh5_debug_cheatsheet', title: '4.2 Practical UFS Host Bring-Up Debug Playbook',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Symptom</th><th>Likely Root Cause</th><th>First Check</th></tr></thead>
                      <tbody>
                        <tr><td>Command hangs with no IRQ</td><td>SQ tail not updated, doorbell missed, or CQ IRQ masked</td><td>Compare SQ head vs tail, UTRLDBR, and ESI/MSI enable</td></tr>
                        <tr><td>OCS reports invalid PRDT</td><td>Zero-length, misaligned, or unmapped DRAM buffer address</td><td>Validate PRDT entry byte count &amp; IOMMU/physical address</td></tr>
                        <tr><td>Out-of-order response mismatch</td><td>Reused Task Tag while older command still in flight</td><td>Enforce unique active Task Tags across SQ submissions</td></tr>
                        <tr><td>UIC command timeout</td><td>Link stuck in Hibern8 or peer failed PA_INIT/HSLS</td><td>Verify Hibern8 exit status &amp; UniPro DME error counters</td></tr>
                        <tr><td>Inline hash mismatch in UFS 5.0</td><td>Key/hash context mismatch or stale DMA buffer</td><td>Verify crypto/hash slot config before ringing SQ tail</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'ufs-device',
        name: 'UFS Device',
        code: 'UFS-D',
        category: 'Storage Protocols',
        level: '4 Chapters',
        accent: 'amber',
        description: 'Complete UFS 4.0 / 4.1 (JESD220G) / 5.0 (JESD220H) Device: RTT flow, FTL, WriteBooster, HID, HPB, Advanced RPMB, rails & inline hashing.',
        chapters: [
          {
            id: 'ufsd-ch1', title: 'Chapter 1: Device Execution & RTT Flow', estMin: 7,
            sections: [
              {
                id: 'ufsd_rtt', title: '1.1 Write Flow with Ready-To-Transfer (RTT)',
                html: `
                  <p>For a Host-to-Device WRITE command, the UFS Device controls pacing using <strong>RTT (Ready To Transfer)</strong> UPIUs—preventing internal SRAM buffer overflow:</p>
                  <ul>
                    <li>Host sends <code>COMMAND UPIU (WRITE)</code>.</li>
                    <li>Device allocates buffer space and replies with <code>RTT UPIU</code> specifying byte offset and length.</li>
                    <li>Host streams <code>DATA OUT UPIU</code> packets; device commits to FTL/NAND and sends <code>RESPONSE UPIU</code>.</li>
                  </ul>
                `
              },
              {
                id: 'ufsd_writebooster_hpb', title: '1.2 FTL, WriteBooster (SLC Cache) & HPB',
                html: `
                  <ul>
                    <li><strong>FTL (Flash Translation Layer):</strong> Maps host Logical Block Addresses (LBAs) to physical NAND pages, performing wear leveling, bad-block management, and garbage collection.</li>
                    <li><strong>WriteBooster:</strong> Dedicates a fast <strong>pseudo-SLC (pSLC)</strong> NAND buffer inside the UFS device to absorb burst writes at peak speed, flushing asynchronously to denser TLC/QLC blocks during idle time.</li>
                    <li><strong>HPB (Host Performance Booster):</strong> Caches the device’s hot L2P (Logical-to-Physical) mapping table entries in host DRAM so random reads skip internal NAND table lookups and cut latency sharply.</li>
                  </ul>
                  <div class="callout info"><div class="callout-title">Write vs Read Flow Contrast</div>For a <strong>READ</strong> command, the Device skips RTT entirely and directly streams <code>DATA IN UPIU</code> packets followed by <code>RESPONSE UPIU</code>.</div>
                `
              }
            ]
          },
          {
            id: 'ufsd-ch2', title: 'Chapter 2: LUNs, Descriptors & Power States', estMin: 6,
            sections: [
              {
                id: 'ufsd_luns', title: '2.1 Logical Units & Low-Power Modes',
                html: `
                  <p>UFS Devices expose independent SCSI <strong>Logical Units (LUNs)</strong>—including Boot LUNs, RPMB (Replay Protected Memory Block), and User Data LUNs—and support aggressive power states (Active, Idle, Sleep, PowerDown) with Hibernate (H8) link sleep.</p>
                `
              },
              {
                id: 'ufsd_rpmb_boot', title: '2.2 Well-Known LUNs, RPMB Security & Query Descriptors',
                html: `
                  <ul>
                    <li><strong>RPMB (Replay Protected Memory Block):</strong> Authenticated storage partition protected by <strong>HMAC-SHA256</strong> and a monotonic write counter—prevents rollback/replay attacks on keys, DRM, and bootloader anti-rollback versions.</li>
                    <li><strong>Boot LUN (A/B):</strong> Well-known LUN allowing fast system boot before full OS storage enumeration; supports atomic A/B slot switching.</li>
                    <li><strong>Query Descriptors / Attributes / Flags:</strong> Host reads device geometry and capabilities via <em>Query Request/Response UPIUs</em> (Device, Configuration, Geometry, Unit, and Health descriptors).</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'ufsd-ch3', title: 'Chapter 3: UFS 4.1 (JESD220G) & UFS 5.0 (JESD220H)', estMin: 8,
            sections: [
              {
                id: 'ufsd5_overview', title: '3.1 Generational Evolution: UFS 4.0 → 4.1 → 5.0',
                html: `
                  <div class="callout info"><div class="callout-title">Source Transparency Note</div>Compiled from publicly published <strong>JEDEC UFS 4.1 (JESD220G) &amp; UFS 5.0 (JESD220H)</strong> releases and vendor briefs (Kioxia, Samsung, Synopsys, SmartDV) — not extracted verbatim from an unread local PDF.</div>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Feature</th><th>UFS 4.0</th><th>UFS 4.1 (JESD220G)</th><th>UFS 5.0 (JESD220H)</th></tr></thead>
                      <tbody>
                        <tr><td>Peak Sequential BW</td><td>~5.8 GB/s (HS-G5 2-ln)</td><td>~5.8 GB/s (HS-G5 2-ln)</td><td><strong>~10.8 GB/s (HS-G6 2-ln)</strong></td></tr>
                        <tr><td>WriteBooster</td><td>Static pSLC buffer</td><td><strong>Resizing, Partial Flush &amp; Hot-Data Pinning</strong></td><td>High-speed pSLC + granular control</td></tr>
                        <tr><td>Defragmentation</td><td>Device-internal only</td><td><strong>HID (Host-Initiated Defragmentation)</strong></td><td>HID + predictable low latency</td></tr>
                        <tr><td>RPMB Security</td><td>Advanced RPMB (4 KB I/O)</td><td><strong>Extends RPMB auth to vendor commands</strong></td><td>Advanced RPMB + <strong>Inline Hashing</strong></td></tr>
                        <tr><td>NAND / Reliability</td><td>TLC focus</td><td><strong>QLC enhanced-LU precision + Exception types</strong></td><td>Noise-isolated rails + <strong>BER &lt; 10<sup>-22</sup></strong> link</td></tr>
                        <tr><td>Power Rails</td><td>Standard rails</td><td>Standard rails</td><td><strong>Separate PHY &amp; memory power rails</strong></td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'ufsd5_rw_diagram', title: '3.2 WRITE vs READ UPIU Flow & Device Power States',
                html: `
                  <div class="diagram-box">
                    <svg viewBox="0 0 740 154" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UFS WRITE vs READ UPIU Sequence">
                      <rect x="6" y="6" width="728" height="142" rx="10" fill="rgba(15,23,42,0.45)" stroke="rgba(148,163,184,0.28)"/>
                      <g font-family="monospace" font-size="9.8" font-weight="700" text-anchor="middle">
                        <!-- WRITE Row -->
                        <text x="20" y="34" fill="#fb7185" text-anchor="start" font-size="10.5">WRITE FLOW (Device Paces via RTT):</text>
                        <rect x="24" y="44" width="144" height="32" rx="6" fill="rgba(56,189,248,0.16)" stroke="#38bdf8"/>
                        <text x="96" y="64" fill="#e2e8f0">H→D: COMMAND</text>
                        <text x="184" y="64" fill="#fbbf24">→</text>
                        <rect x="200" y="44" width="144" height="32" rx="6" fill="rgba(251,113,133,0.18)" stroke="#fb7185"/>
                        <text x="272" y="64" fill="#fb7185">D→H: RTT (offset/len)</text>
                        <text x="360" y="64" fill="#fbbf24">→</text>
                        <rect x="376" y="44" width="144" height="32" rx="6" fill="rgba(56,189,248,0.16)" stroke="#38bdf8"/>
                        <text x="448" y="64" fill="#e2e8f0">H→D: DATA OUT</text>
                        <text x="536" y="64" fill="#fbbf24">→</text>
                        <rect x="552" y="44" width="160" height="32" rx="6" fill="rgba(52,211,153,0.16)" stroke="#34d399"/>
                        <text x="632" y="64" fill="#34d399">D→H: RESPONSE</text>

                        <!-- READ Row -->
                        <text x="20" y="100" fill="#34d399" text-anchor="start" font-size="10.5">READ FLOW (No RTT Needed):</text>
                        <rect x="24" y="110" width="180" height="30" rx="6" fill="rgba(56,189,248,0.16)" stroke="#38bdf8"/>
                        <text x="114" y="129" fill="#e2e8f0">H→D: COMMAND (READ)</text>
                        <text x="234" y="129" fill="#fbbf24">→</text>
                        <rect x="264" y="110" width="210" height="30" rx="6" fill="rgba(167,139,250,0.18)" stroke="#a78bfa"/>
                        <text x="369" y="129" fill="#e2e8f0">D→H: DATA IN (stream)</text>
                        <text x="504" y="129" fill="#fbbf24">→</text>
                        <rect x="534" y="110" width="178" height="30" rx="6" fill="rgba(52,211,153,0.16)" stroke="#34d399"/>
                        <text x="623" y="129" fill="#34d399">D→H: RESPONSE</text>
                      </g>
                    </svg>
                    <div class="diagram-caption">Figure S.5 — UFS Device WRITE (RTT-paced) vs READ (direct DATA IN) UPIU Sequences</div>
                  </div>
                  <p><strong>Device Power States:</strong> <code>Active</code> (serving I/O) → <code>Idle</code> (quick resume) → <code>Sleep</code> (lower leakage, background ops pause) → <code>PowerDown</code> (deepest device state). Paired with UniPro/M-PHY <code>Hibern8</code> link sleep for maximum mobile battery life.</p>
                `
              }
            ]
          },
          {
            id: 'ufsd-ch4', title: 'Chapter 4: Coverage Matrix & Debug Playbook', estMin: 6,
            sections: [
              {
                id: 'ufsd5_coverage_matrix', title: '4.1 Triple-Checked UFS Device Coverage Checklist',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>UFS Device Area</th><th>Sections</th><th>MCQs</th><th>Status</th></tr></thead>
                      <tbody>
                        <tr><td>RTT Write Flow &amp; Direct Read</td><td><code>ufsd_rtt, ufsd5_rw_diagram</code></td><td><code>UFSD001–003, 011–012</code></td><td>✓ Covered</td></tr>
                        <tr><td>FTL, WriteBooster &amp; UFS 4.1 WB</td><td><code>ufsd_writebooster_hpb, ufsd5_overview</code></td><td><code>UFSD004, 006, 013–015</code></td><td>✓ Covered</td></tr>
                        <tr><td>HPB &amp; HID (Defragmentation)</td><td><code>ufsd_writebooster_hpb, ufsd5_overview</code></td><td><code>UFSD005, 016</code></td><td>✓ Covered</td></tr>
                        <tr><td>LUNs, Boot A/B &amp; Query UPIUs</td><td><code>ufsd_luns, ufsd_rpmb_boot</code></td><td><code>UFSD007, 009–010, 017–018</code></td><td>✓ Covered</td></tr>
                        <tr><td>RPMB &amp; Advanced RPMB (UFS 4.1)</td><td><code>ufsd_rpmb_boot, ufsd5_overview</code></td><td><code>UFSD008, 019–020</code></td><td>✓ Covered</td></tr>
                        <tr><td>UFS 5.0 Rails, Inline Hash &amp; QLC</td><td><code>ufsd5_overview</code></td><td><code>UFSD021–023</code></td><td>✓ Covered</td></tr>
                        <tr><td>Device Exception &amp; Debug</td><td><code>ufsd5_debug_cheatsheet</code></td><td><code>UFSD024</code></td><td>✓ Covered</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'ufsd5_debug_cheatsheet', title: '4.2 Practical UFS Device Debug Playbook',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Symptom</th><th>Likely Root Cause</th><th>First Check</th></tr></thead>
                      <tbody>
                        <tr><td>Write speed drops sharply mid-burst</td><td>WriteBooster pSLC buffer full (flushing to TLC/QLC)</td><td>Inspect WriteBooster available buffer &amp; flush attributes</td></tr>
                        <tr><td>Sudden random latency spikes</td><td>Unscheduled background GC / fragmentation</td><td>Schedule UFS 4.1 <strong>HID</strong> during system idle windows</td></tr>
                        <tr><td>Write hangs after COMMAND UPIU</td><td>Device never issued RTT (SRAM exhaustion/stuck tag)</td><td>Verify Task Tag balance &amp; device exception events</td></tr>
                        <tr><td>RPMB write rejected</td><td>Bad HMAC-SHA256 key or stale monotonic counter</td><td>Read current write counter &amp; verify key provisioning</td></tr>
                        <tr><td>HS-G6 eye noise under heavy NAND I/O</td><td>Power supply coupling between flash &amp; PHY</td><td>Check UFS 5.0 separate PHY vs memory power rail isolation</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'm-phy',
        name: 'M-PHY',
        code: 'M-PHY',
        category: 'Storage Protocols',
        level: '5 Chapters',
        accent: 'amber',
        description: 'Complete MIPI M-PHY v6.0 & legacy v5.0 physical layer: HS-G1..G6 (~46.694 Gbps/ln), PAM4, 1b1b, Rate A/B, TYPE-I/II, ADAPT EQ, STALL/HIBERN8 & RMMI.',
        chapters: [
          {
            id: 'mphy-ch1', title: 'Chapter 1: M-PHY Architecture & Gears', estMin: 7,
            sections: [
              {
                id: 'mphy_gears', title: '1.1 HS-BURST vs PWM-BURST Gears',
                html: `
                  <p><strong>MIPI M-PHY</strong> uses separate unidirectional TX and RX differential lanes with two primary operating modes (legacy 8b/10b through HS-G5, plus <strong>1b1b PAM4 in v6.0 HS-G6</strong>):</p>
                  <ul>
                    <li><strong>LS-MODE (PWM Gears G0–G7):</strong> Self-clocked, ultra-low-power, no PLL required — ideal for initialization and low-bandwidth control.</li>
                    <li><strong>HS-MODE (HS Gears G1–G6):</strong> High-speed CDR-based bursts. Rate B scales from ~1.46 Gbps/lane (G1) → ~23.3 Gbps/lane (G5, M-PHY v5.0) → <strong>~46.694 Gbps/lane (G6, M-PHY v6.0 / UFS 5.0)</strong>!</li>
                    <li><strong>HIBERN8 / STALL / SLEEP:</strong> Rapid power transitions save milliwatts between short flash bursts.</li>
                  </ul>
                `
              },
              {
                id: 'mphy_burst_seq', title: '1.2 HS-BURST Sequence & 8b/10b Line Coding',
                html: `
                  <p>Every High-Speed burst travels through a strict sequence of line states so the receiver’s CDR locks cleanly before payload arrives:</p>
                  <ol>
                    <li><strong>STALL (DIF-N):</strong> Inter-burst idle state while staying in HS-MODE (nanosecond wake, faster than HIBERN8).</li>
                    <li><strong>PREPARE (DIF-P):</strong> Receiver enables 100Ω termination and transitions out of idle.</li>
                    <li><strong>SYNC:</strong> Known repeating symbol pattern allowing receiver CDR phase/frequency lock and symbol alignment.</li>
                    <li><strong>MARKER &amp; PAYLOAD:</strong> Special 8b/10b K-symbols (e.g., <code>MK0</code>) delimit UniPro DL frames in G1–G5; <strong>v6.0 HS-G6</strong> switches to <strong>1b1b + TFS</strong> framing.</li>
                    <li><strong>TAIL (TAIL_OF_BURST):</strong> Ends the burst and returns cleanly to <code>STALL (DIF-N)</code>.</li>
                  </ol>
                  <div class="callout tip"><div class="callout-title">Why 8b/10b (Legacy) vs 1b1b (v6.0)?</div>8b/10b guarantees DC balance, CDR edge density, and K-symbols at a 20% coding overhead. M-PHY v6.0 replaces it in HS-G6 with <strong>1b1b + scrambling + TFS/RS-FEC</strong> to reclaim that ~20% overhead!</div>
                `
              }
            ]
          },
          {
            id: 'mphy-ch2', title: 'Chapter 2: Lane States & Rate Scaling', estMin: 6,
            sections: [
              {
                id: 'mphy_states', title: '2.1 Line Conditions (DIF-N, DIF-P, DIF-Z)',
                html: `
                  <p>M-PHY signals state changes using differential voltage levels: <strong>DIF-P</strong> (V<sub>p</sub> &gt; V<sub>n</sub>), <strong>DIF-N</strong> (V<sub>n</sub> &gt; V<sub>p</sub>), and <strong>DIF-Z</strong> (high-impedance/idle during HIBERN8). High-speed bursts use terminated 100Ω differential swings (HS-TX) while PWM uses unterminated large swings.</p>
                `
              },
              {
                id: 'mphy_rate_table', title: '2.2 M-PHY HS Gear Data Rates (HS-G1 through HS-G6)',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>HS Gear</th><th>Signaling / Code</th><th>Rate A (per lane)</th><th>Rate B (per lane)</th><th>UFS / M-PHY</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">HS-G1</td><td>NRZ · 8b/10b</td><td class="mono">~1.25 Gbps</td><td class="mono">~1.46 Gbps</td><td>UFS 2.0</td></tr>
                        <tr><td class="mono">HS-G2</td><td>NRZ · 8b/10b</td><td class="mono">~2.5 Gbps</td><td class="mono">~2.92 Gbps</td><td>UFS 2.0 / 2.1</td></tr>
                        <tr><td class="mono">HS-G3</td><td>NRZ · 8b/10b</td><td class="mono">~5.0 Gbps</td><td class="mono">~5.83 Gbps</td><td>UFS 2.1 / 3.0</td></tr>
                        <tr><td class="mono">HS-G4</td><td>NRZ · 8b/10b</td><td class="mono">~10.0 Gbps</td><td class="mono">~11.66 Gbps</td><td>UFS 3.0 / 3.1</td></tr>
                        <tr><td class="mono">HS-G5</td><td>NRZ · 8b/10b</td><td class="mono">~20.0 Gbps</td><td class="mono">~23.32 Gbps</td><td>UFS 4.0 (M-PHY v5.0)</td></tr>
                        <tr><td class="mono"><strong>HS-G6</strong></td><td><strong>PAM4 · 1b1b</strong></td><td class="mono"><strong>~40.0 Gbps*</strong></td><td class="mono"><strong>~46.694 Gbps</strong></td><td><strong>UFS 5.0 (M-PHY v6.0)</strong></td></tr>
                      </tbody>
                    </table>
                  </div>
                  <p style="font-size:0.8rem;color:var(--text-3)">*Rate A/B represent two frequency multiplier families accommodating different system reference clocks; HS-G6 peak per-lane rate is ~46.694 Gbps (~93.4 Gbps dual-lane raw!).</p>
                `
              }
            ]
          },
          {
            id: 'mphy-ch3', title: 'Chapter 3: M-PHY v6.0 — HS-G6, PAM4 & TYPE-I/II', estMin: 9,
            sections: [
              {
                id: 'mphy6_overview', title: '3.1 M-PHY v6.0 vs v5.0 Complete Comparison (UFS 5.0)',
                html: `
                  <div class="callout info"><div class="callout-title">Source Transparency Note</div>Compiled from publicly published <strong>MIPI Alliance M-PHY v6.0 / UniPro v3.0</strong> announcements and vendor briefs (Synopsys, Cadence, Arasan, Mixel) — not extracted verbatim from an unread member-only local PDF. Unpublished analog electrical register values are intentionally omitted rather than guessed.</div>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Parameter</th><th>M-PHY v5.0</th><th>M-PHY v6.0</th></tr></thead>
                      <tbody>
                        <tr><td>Companion Protocol</td><td>MIPI UniPro v2.0</td><td><strong>MIPI UniPro v3.0</strong></td></tr>
                        <tr><td>Target Storage Standard</td><td>JEDEC UFS 4.0</td><td><strong>JEDEC UFS 5.0</strong> (Edge AI, Mobile, Auto, PC)</td></tr>
                        <tr><td>Max High-Speed Gear</td><td>HS-G5</td><td><strong>HS-G6</strong></td></tr>
                        <tr><td>Max Data Rate / Lane</td><td>~23.32 Gbps</td><td><strong>~46.694 Gbps</strong> (2× bandwidth!)</td></tr>
                        <tr><td>Dual-Lane Raw Total</td><td>~46.6 Gbps</td><td><strong>~93.4 Gbps</strong> (per direction)</td></tr>
                        <tr><td>HS Modulation (Max Gear)</td><td>NRZ (1 bit/symbol)</td><td><strong>PAM4 (2 bits/symbol)</strong></td></tr>
                        <tr><td>Line Encoding (Max Gear)</td><td>8b/10b (~20% overhead)</td><td><strong>1b1b</strong> (reclaims ~20% overhead)</td></tr>
                        <tr><td>Equalization / ADAPT</td><td>HS-G4/G5 TX de-emph + RX CTLE/DFE</td><td><strong>Extended ADAPT for PAM4 HS-G6</strong> (+ FFE pre-shoot/de-emphasis)</td></tr>
                        <tr><td>Error Integrity (w/ UniPro)</td><td>L2 CRC-16 + ARQ replay</td><td><strong>Gray coding + precoding + RS-FEC(255,249) + CRC-64</strong></td></tr>
                        <tr><td>Backward Compatibility</td><td>v4.1 / v3.x</td><td><strong>Backward compatible w/ M-PHY v5.0 &amp; earlier gears</strong></td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'mphy6_type1_type2_rates', title: '3.2 NRZ vs PAM4 Eye Diagram, TYPE-I vs TYPE-II & Rate A/B',
                html: `
                  <div class="diagram-box">
                    <svg viewBox="0 0 740 185" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="NRZ 2-level vs PAM4 4-level Gray-coded signaling">
                      <rect x="6" y="6" width="728" height="173" rx="10" fill="rgba(15,23,42,0.45)" stroke="rgba(148,163,184,0.28)"/>
                      <!-- Left: NRZ -->
                      <text x="175" y="28" fill="#38bdf8" font-size="11.5" font-family="monospace" font-weight="800" text-anchor="middle">NRZ (HS-G1..G5) — 2 Levels / 1 bit per UI</text>
                      <line x1="56" y1="54" x2="294" y2="54" stroke="#34d399" stroke-dasharray="4 3" stroke-width="1.4"/>
                      <line x1="56" y1="138" x2="294" y2="138" stroke="#34d399" stroke-dasharray="4 3" stroke-width="1.4"/>
                      <text x="48" y="58" fill="#34d399" font-size="10" font-family="monospace" text-anchor="end">1 (+V)</text>
                      <text x="48" y="142" fill="#34d399" font-size="10" font-family="monospace" text-anchor="end">0 (−V)</text>
                      <path d="M 66 138 Q 100 54 175 54 Q 250 54 284 138" fill="none" stroke="#38bdf8" stroke-width="2.4"/>
                      <path d="M 66 54 Q 100 138 175 138 Q 250 138 284 54" fill="none" stroke="#38bdf8" stroke-width="2.4"/>
                      <line x1="175" y1="60" x2="175" y2="132" stroke="#fbbf24" stroke-width="1.8" stroke-dasharray="2 2"/>
                      <text x="175" y="164" fill="#94a3b8" font-size="9.5" font-family="monospace" text-anchor="middle">1 large eye — high noise margin</text>

                      <!-- Divider -->
                      <line x1="358" y1="22" x2="358" y2="164" stroke="rgba(148,163,184,0.28)"/>

                      <!-- Right: PAM4 -->
                      <text x="548" y="28" fill="#fbbf24" font-size="11.5" font-family="monospace" font-weight="800" text-anchor="middle">PAM4 (M-PHY v6.0 HS-G6) — 4 Levels / 2 bits per UI</text>
                      <line x1="426" y1="48"  x2="684" y2="48"  stroke="#fb7185" stroke-dasharray="4 3" stroke-width="1.2"/>
                      <line x1="426" y1="80"  x2="684" y2="80"  stroke="#fbbf24" stroke-dasharray="4 3" stroke-width="1.2"/>
                      <line x1="426" y1="112" x2="684" y2="112" stroke="#34d399" stroke-dasharray="4 3" stroke-width="1.2"/>
                      <line x1="426" y1="144" x2="684" y2="144" stroke="#38bdf8" stroke-dasharray="4 3" stroke-width="1.2"/>
                      <text x="418" y="52"  fill="#fb7185" font-size="9.5" font-family="monospace" text-anchor="end">10 (+3)</text>
                      <text x="418" y="84"  fill="#fbbf24" font-size="9.5" font-family="monospace" text-anchor="end">11 (+1)</text>
                      <text x="418" y="116" fill="#34d399" font-size="9.5" font-family="monospace" text-anchor="end">01 (−1)</text>
                      <text x="418" y="148" fill="#38bdf8" font-size="9.5" font-family="monospace" text-anchor="end">00 (−3)</text>
                      <!-- 3 stacked eyes -->
                      <ellipse cx="555" cy="64"  rx="82" ry="13" fill="rgba(251,113,133,0.10)" stroke="#fb7185" stroke-width="1.8"/>
                      <ellipse cx="555" cy="96"  rx="82" ry="13" fill="rgba(251,191,36,0.10)"  stroke="#fbbf24" stroke-width="1.8"/>
                      <ellipse cx="555" cy="128" rx="82" ry="13" fill="rgba(56,189,248,0.10)"  stroke="#38bdf8" stroke-width="1.8"/>
                      <text x="555" y="164" fill="#94a3b8" font-size="9.5" font-family="monospace" text-anchor="middle">3 eyes (~1/3 height, ~9.5 dB tighter SNR) · Gray-coded!</text>
                    </svg>
                    <div class="diagram-caption">Figure S.3 — NRZ vs Gray-Coded PAM4 Eye Comparison (conceptual diagram; notice adjacent codes 00 ↔ 01 ↔ 11 ↔ 10 differ by strictly 1 bit!)</div>
                  </div>
                  <ul>
                    <li><strong>TYPE-I vs TYPE-II M-PHY Modules:</strong>
                      <ul>
                        <li><strong>TYPE-I:</strong> Uses <strong>PWM (Pulse Width Modulation)</strong> signaling in LS-MODE (standard for <strong>UFS / UniPro</strong> and CSI-3).</li>
                        <li><strong>TYPE-II:</strong> Uses <strong>NRZ (SYS)</strong> signaling in LS-MODE (legacy system-synchronous use cases).</li>
                      </ul>
                    </li>
                    <li><strong>Rate A vs Rate B Series:</strong> Two scaling rate families let SoC designers match M-PHY symbol rates cleanly to different system reference clocks and EMI plans.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'mphy-ch4', title: 'Chapter 4: Equalization (ADAPT), Power States & RMMI', estMin: 8,
            sections: [
              {
                id: 'mphy6_eq_adapt', title: '4.1 Tx FFE, Rx CTLE/DFE, Extended ADAPT & Precoding',
                html: `
                  <p>At <strong>~46.694 Gbps/lane</strong> over mobile/automotive PCB traces, frequency-dependent insertion loss closes raw PAM4 eyes completely without multi-stage equalization:</p>
                  <ul>
                    <li><strong>TX FFE (Feed-Forward Equalization):</strong> Transmitter multi-tap FIR shaping — <strong>pre-shoot</strong> and <strong>de-emphasis</strong> — pre-distorts the waveform to cancel high-frequency PCB attenuation.</li>
                    <li><strong>RX CTLE (Continuous-Time Linear Equalizer):</strong> Analog front-end filter boosting high frequencies to re-open the incoming PAM4 eyes before sampling.</li>
                    <li><strong>RX DFE (Decision Feedback Equalizer):</strong> Cancels post-cursor Inter-Symbol Interference (ISI) using prior sliced decisions without amplifying high-frequency noise.</li>
                    <li><strong>Extended ADAPT Training:</strong> M-PHY v6.0 extends automated <strong>ADAPT</strong> training to <strong>HS-G6 PAM4</strong>, letting TX/RX negotiate optimal equalization presets dynamically before high-speed bursts.</li>
                    <li><strong>Gray Coding + Precoding:</strong> Gray coding guarantees adjacent-level slicer mistakes flip only <strong>1 bit</strong>; precoding prevents a single DFE error from cascading into long burst errors inside RS-FEC.</li>
                  </ul>
                `
              },
              {
                id: 'mphy6_power_rmmi', title: '4.2 STALL vs SLEEP vs HIBERN8, TX/RX Lanes & RMMI',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Power State</th><th>Mode</th><th>Line State</th><th>Exit Latency</th><th>Typical Use Case</th></tr></thead>
                      <tbody>
                        <tr><td><strong>HS-BURST</strong></td><td>HS</td><td>Terminated 100Ω diff</td><td>Active</td><td>High-speed data transfer (G1–G6)</td></tr>
                        <tr><td><strong>STALL</strong></td><td>HS</td><td><code>DIF-N</code></td><td>Very fast (ns)</td><td>Inter-burst idle within active HS session</td></tr>
                        <tr><td><strong>SLEEP</strong></td><td>LS</td><td><code>DIF-N</code></td><td>Fast</td><td>Inter-burst idle within LS/PWM mode</td></tr>
                        <tr><td><strong>HIBERN8</strong></td><td>Deep Sleep</td><td><code>DIF-Z</code> (high-Z)</td><td>Slower (µs–ms)</td><td>Long idle windows — saves max power, retains config</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <ul>
                    <li><strong>RMMI (Reference M-PHY Module Interface):</strong> Standardized digital macrocell boundary bridging upper-layer link controllers (e.g., UniPro v3.0 / UFS Host Controller) to the analog M-PHY TX/RX lanes — conveying data symbols, gear/mode switches, power-state requests, and attribute configuration.</li>
                    <li><strong>Independent TX / RX Lanes:</strong> Unidirectional differential pairs allow asymmetric power transitions, independent lane counts, and scalable multi-lane bonding.</li>
                    <li><strong>Legacy Streamlining:</strong> Redundant legacy modes from early M-PHY v1–v3 generations are pruned/superseded in modern v5.0/v6.0 stacks (alongside UniPro v3.0 mandating High-Speed Link Startup in <code>HS-G1 Rate A</code>).</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'mphy-ch5', title: 'Chapter 5: Bring-Up, Debug & Triple-Check Coverage Matrix', estMin: 7,
            sections: [
              {
                id: 'mphy6_coverage_matrix', title: '5.1 Triple-Checked M-PHY v6.0 Specification Coverage Checklist',
                html: `
                  <p>Cross-checked against every publicly documented architectural area of <strong>MIPI M-PHY v6.0</strong>:</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>M-PHY v6.0 Area</th><th>Content Covered</th><th>MCQs</th><th>Status</th></tr></thead>
                      <tbody>
                        <tr><td>Gears &amp; Data Rates (G1–G6)</td><td>HS-G1..G6, Rate A/B, ~46.694 Gbps/ln (~93.4 dual-ln)</td><td><code>MPHY003, 009, 011–012, 016</code></td><td>✓ Covered</td></tr>
                        <tr><td>PAM4 &amp; 1b1b Encoding</td><td>2 bits/UI, 3 eyes, ~20% overhead cut vs 8b/10b</td><td><code>MPHY006, 013–015</code></td><td>✓ Covered</td></tr>
                        <tr><td>TYPE-I vs TYPE-II &amp; Modes</td><td>PWM (LS) vs SYS/NRZ, TX/RX unidirectional lanes</td><td><code>MPHY001, 017–018</code></td><td>✓ Covered</td></tr>
                        <tr><td>HS-BURST &amp; Line States</td><td>STALL → PREPARE → SYNC → PAYLOAD → TAIL, DIF-P/N/Z, 100Ω</td><td><code>MPHY002, 004–005, 007–008, 019</code></td><td>✓ Covered</td></tr>
                        <tr><td>EQ &amp; ADAPT Training</td><td>Tx FFE (pre-shoot/de-emph), Rx CTLE/DFE, Extended ADAPT</td><td><code>MPHY010, 020–022</code></td><td>✓ Covered</td></tr>
                        <tr><td>Gray Coding &amp; Precoding</td><td>1-bit adjacent error mapping, DFE burst prevention, RS-FEC pair</td><td><code>MPHY023–025</code></td><td>✓ Covered</td></tr>
                        <tr><td>Power States &amp; RMMI</td><td>STALL vs SLEEP vs HIBERN8 latency/power, RMMI boundary</td><td><code>MPHY026–028</code></td><td>✓ Covered</td></tr>
                        <tr><td>Compat, UFS 5.0 &amp; Debug</td><td>v5.0 backward compat, UFS 5.0/UniPro v3.0, HS-G6 bring-up triage</td><td><code>MPHY029–030</code></td><td>✓ Covered</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'mphy6_debug_cheatsheet', title: '5.2 Practical M-PHY v6.0 Bring-Up Debug Playbook',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Symptom / Scope Observation</th><th>Likely Root Cause</th><th>First Check</th></tr></thead>
                      <tbody>
                        <tr><td>Upper/lower PAM4 eyes closed</td><td>Insertion loss / ISI or mismatched TX FFE preset</td><td>Re-run ADAPT training; check pre-shoot &amp; de-emphasis taps</td></tr>
                        <tr><td>CDR fails to lock at burst start</td><td>Short/noisy SYNC or bad 100Ω termination enable</td><td>Verify PREPARE timing and RX termination state on scope</td></tr>
                        <tr><td>HS-G6 burst errors in groups</td><td>DFE error propagation or precoding mismatch</td><td>Confirm both peers enable identical precoding &amp; Gray map</td></tr>
                        <tr><td>Slow wake from idle power state</td><td>Entering HIBERN8 instead of STALL between bursts</td><td>Use STALL (ns) for short inter-burst gaps, HIBERN8 for long idle</td></tr>
                        <tr><td>Link fails v6.0 ↔ v5.0 interop</td><td>Forcing HS-G6 / 1b1b on legacy v5.0 peer</td><td>Confirm capability fallback cleanly selects ≤ HS-G5 / 8b/10b</td></tr>
                        <tr><td>RMMI command ignored</td><td>Issuing gear switch outside safe STALL/HIBERN8 state</td><td>Trace RMMI handshake state machine &amp; config trigger timing</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="callout tip"><div class="callout-title">Must-Memorize M-PHY v6.0 Numbers</div><strong>HS-G6 = ~46.694 Gbps/lane</strong> (~93.4 Gbps dual-lane) • <strong>PAM4</strong> (2 bits/UI, 3 stacked eyes, Gray-coded) • <strong>1b1b</strong> (~20% overhead cut vs 8b/10b) • <strong>Extended ADAPT</strong> (TX FFE + RX CTLE/DFE) • <strong>STALL (ns) vs HIBERN8 (µs–ms)</strong> • <strong>TYPE-I (PWM)</strong> for UFS • <strong>RMMI</strong> macro interface • Paired with <strong>UniPro v3.0 / UFS 5.0</strong>.</div>
                `
              }
            ]
          }
        ]
      },

      // ==================== HIGH-SPEED INTERFACES ====================
      {
        id: 'pcie',
        name: 'PCIe',
        code: 'PCIe',
        category: 'High-Speed Interfaces',
        level: '2 Chapters',
        accent: 'violet',
        description: 'Packetized, credit-based point-to-point serial interconnect (Gen 1–Gen 6) connecting CPUs, GPUs, NVMe, and accelerators.',
        chapters: [
          {
            id: 'pcie-ch1', title: 'Chapter 1: PCIe Layered Stack & TLPs', estMin: 8,
            sections: [
              {
                id: 'pcie_layers', title: '1.1 Transaction, Data Link & Physical Layers',
                html: `
                  <div class="diagram-box">${D.pcieStack()}<div class="diagram-caption">Figure H.1 — PCIe Three-Layer Full-Duplex Packet Stack</div></div>
                  <ul>
                    <li><strong>Transaction Layer (TLP):</strong> Builds read/write/config/completion packets (MRd, MWr, CplD). Enforces credit-based flow control (Posted, Non-Posted, Completion credits).</li>
                    <li><strong>Data Link Layer (DLLP):</strong> Guarantees reliable hop-by-hop delivery via sequence numbers, LCRC, and ACK/NAK replay buffers.</li>
                    <li><strong>Physical Layer (PHY):</strong> Runs LTSSM link training (Detect → Polling → Config → L0), lane striping, scrambling, and encoding (8b/10b Gen1–2, 128b/130b Gen3–5, PAM4/FLIT Gen6).</li>
                  </ul>
                `
              },
              {
                id: 'pcie_tlp_hdr', title: '1.2 TLP Routing, Header Format & Completion Status',
                html: `
                  <p>Every PCIe Transaction Layer Packet starts with a <strong>3DW (12B) or 4DW (16B) header</strong> (64-bit addressing requires 4DW) plus optional payload (up to MPS — Max Payload Size, up to 4096B) and optional ECRC digest.</p>
                  <ul>
                    <li><strong>Three Routing Methods:</strong> <em>Address Routing</em> (Memory/IO reads &amp; writes), <em>ID Routing</em> (Bus:Device:Function — used for Config &amp; Completions), and <em>Implicit Routing</em> (Messages such as interrupts/errors/power management).</li>
                    <li><strong>Completion Status Codes:</strong> <code>SC</code> (Successful Completion), <code>UR</code> (Unsupported Request), <code>CRS</code> (Configuration Request Retry Status), and <code>CA</code> (Completer Abort).</li>
                    <li><strong>Split Completions:</strong> Large memory reads (up to MRRS) may return as multiple smaller <code>CplD</code> packets tracked via <code>Requester ID + Tag + Byte Count + Lower Address</code>.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'pcie-ch2', title: 'Chapter 2: Flow Control, LTSSM & Scaling', estMin: 7,
            sections: [
              {
                id: 'pcie_fc', title: '2.1 Posted vs Non-Posted Transactions',
                html: `
                  <p><strong>Posted</strong> transactions (e.g., Memory Write) expect no completion packet—allowing pipelined streaming. <strong>Non-Posted</strong> transactions (e.g., Memory Read, Config Read/Write) require a Completion (Cpl/CplD) with matching Requester ID &amp; Tag.</p>
                  <p>Credit-based flow control tracks separate <strong>Header (PH, NPH, CPLH)</strong> and <strong>Data (PD, NPD, CPLD)</strong> credits so a receiver never drops packets due to buffer overflow.</p>
                `
              },
              {
                id: 'pcie_ltssm_ord', title: '2.2 PCIe Gen 1–6 Bandwidth Table & Ordering Rules',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Generation</th><th>Raw Rate / Lane</th><th>Encoding</th><th>x16 BW (per dir)</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">Gen 3</td><td class="mono">8 GT/s</td><td class="mono">128b/130b</td><td class="mono">~15.75 GB/s</td></tr>
                        <tr><td class="mono">Gen 4</td><td class="mono">16 GT/s</td><td class="mono">128b/130b</td><td class="mono">~31.5 GB/s</td></tr>
                        <tr><td class="mono">Gen 5</td><td class="mono">32 GT/s</td><td class="mono">128b/130b</td><td class="mono">~63.0 GB/s</td></tr>
                        <tr><td class="mono">Gen 6</td><td class="mono">64 GT/s</td><td class="mono">PAM4 + 256B FLIT + FEC</td><td class="mono">~121 GB/s</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="callout info"><div class="callout-title">Key Ordering Rule (Producer-Consumer)</div>A <strong>Posted Write (MWr)</strong> must NOT pass an earlier Posted Write on the same VC, and a <strong>Completion (CplD)</strong> cannot pass earlier Posted Writes (unless Relaxed Ordering bit is set). This ensures a CPU polling a completion flag always sees the DMA payload written before it!</div>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'cxl',
        name: 'CXL',
        code: 'CXL',
        category: 'High-Speed Interfaces',
        level: '2 Chapters',
        accent: 'violet',
        description: 'Compute Express Link: cache-coherent interconnect built atop PCIe PHY for AI accelerators and pooled memory.',
        chapters: [
          {
            id: 'cxl-ch1', title: 'Chapter 1: CXL Sub-Protocols (io / cache / mem)', estMin: 7,
            sections: [
              {
                id: 'cxl_protos', title: '1.1 Three Multiplexed Sub-Protocols',
                html: `
                  <p><strong>CXL</strong> runs on PCIe 5.0/6.0 electrical PHY with an alternate Flex Bus mux carrying three protocols simultaneously:</p>
                  <ul>
                    <li><strong>CXL.io:</strong> Standard PCIe-compatible discovery, enumeration, interrupts, and DMA.</li>
                    <li><strong>CXL.cache:</strong> Lets accelerators snoop and cache CPU host memory coherently with low latency.</li>
                    <li><strong>CXL.mem:</strong> Lets CPUs load/store directly into device-attached memory (expansion &amp; pooling).</li>
                  </ul>
                  <p><strong>Device Types:</strong> Type 1 (SmartNIC: io+cache) · Type 2 (GPU/Accelerator: io+cache+mem) · Type 3 (Memory Expander: io+mem).</p>
                `
              },
              {
                id: 'cxl_device_types', title: '1.2 Device Types, HDM & Host vs Device Bias',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>CXL Type</th><th>Sub-Protocols</th><th>Typical Hardware</th><th>Primary Benefit</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">Type 1</td><td class="mono">io + cache</td><td>SmartNICs, RDMA NICs</td><td>Coherent atomic updates to host memory</td></tr>
                        <tr><td class="mono">Type 2</td><td class="mono">io + cache + mem</td><td>GPUs, AI Accelerators</td><td>Shared virtual memory + device HBM exposed to CPU</td></tr>
                        <tr><td class="mono">Type 3</td><td class="mono">io + mem</td><td>Memory Expanders / Pooling</td><td>Adds TB-class DDR5 capacity &amp; bandwidth per socket</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <ul>
                    <li><strong>Host Bias vs Device Bias (Type 2):</strong> In <em>Host Bias</em>, coherence tracks through the CPU home agent; in <em>Device Bias</em>, the GPU accesses its own local HBM directly at lowest latency without round-tripping snoops to the CPU.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'cxl-ch2', title: 'Chapter 2: Coherency, Flits & Generations', estMin: 6,
            sections: [
              {
                id: 'cxl_coh', title: '2.1 Flit Mode & Host-Managed Bias',
                html: `
                  <p>CXL eliminates expensive PCIe TLPs for coherent reads/writes by packing transactions into fixed <strong>68-byte (CXL 1.1/2.0) or 256-byte (CXL 3.0) flits</strong>, cutting pin-to-pin latency dramatically compared to DMA bounce buffers.</p>
                `
              },
              {
                id: 'cxl_gen_evolution', title: '2.2 CXL 1.1 vs 2.0 vs 3.0 Evolution',
                html: `
                  <ul>
                    <li><strong>CXL 1.1 (PCIe 5.0, 32 GT/s):</strong> Direct point-to-point attachment, 68B flits, asymmetric host-device coherency.</li>
                    <li><strong>CXL 2.0 (PCIe 5.0, 32 GT/s):</strong> Adds <strong>single-level switching</strong>, dynamic <strong>memory pooling</strong> across multiple hosts, persistent memory, and IDE link encryption.</li>
                    <li><strong>CXL 3.0 / 3.1 (PCIe 6.0, 64 GT/s PAM4):</strong> Doubles bandwidth, introduces <strong>256B flits</strong>, multi-level fabric switching, peer-to-peer memory sharing, and Back-Invalidate (BI) snoops so multiple hosts coherently share memory pages!</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'usb',
        name: 'USB',
        code: 'USB',
        category: 'High-Speed Interfaces',
        level: '2 Chapters',
        accent: 'violet',
        description: 'Universal Serial Bus host-centric architecture: descriptors, endpoints, transfer types, and USB 2.0 vs 3.x/4.',
        chapters: [
          {
            id: 'usb-ch1', title: 'Chapter 1: Transfer Types & Enumeration', estMin: 7,
            sections: [
              {
                id: 'usb_xfers', title: '1.1 Four Fundamental USB Transfer Types',
                html: `
                  <ul>
                    <li><strong>Control (EP0):</strong> Bidirectional setup/enumeration/descriptor queries (guaranteed delivery).</li>
                    <li><strong>Bulk:</strong> Large, non-time-critical data (flash drives, printers) with CRC retry; uses spare bandwidth.</li>
                    <li><strong>Interrupt:</strong> Small, bounded-latency polling (HID keyboards, mice).</li>
                    <li><strong>Isochronous:</strong> Guaranteed periodic bandwidth for audio/video—<em>no retries</em> on CRC error.</li>
                  </ul>
                `
              },
              {
                id: 'usb_packets_enum', title: '1.2 USB Transactions & Enumeration Sequence',
                html: `
                  <p>In USB 2.0, every transfer consists of up to three packet phases:</p>
                  <ul>
                    <li><strong>Token Packet:</strong> Host initiates direction (<code>SETUP</code>, <code>IN</code>, <code>OUT</code>) plus device address and endpoint.</li>
                    <li><strong>Data Packet:</strong> Carries payload with alternating <code>DATA0 / DATA1</code> toggle bits (used to detect duplicate packets after lost ACKs).</li>
                    <li><strong>Handshake Packet:</strong> Receiver responds with <code>ACK</code> (accepted), <code>NAK</code> (busy, retry later), or <code>STALL</code> (error/unsupported).</li>
                  </ul>
                  <div class="callout info"><div class="callout-title">Enumeration Flow</div>Attach → Bus Reset (device answers at address 0) → <code>GET_DESCRIPTOR (Device)</code> → <code>SET_ADDRESS</code> → Fetch Config/Interface/Endpoint descriptors → Load class driver &amp; <code>SET_CONFIGURATION</code>.</div>
                `
              }
            ]
          },
          {
            id: 'usb-ch2', title: 'Chapter 2: Signaling, Link States & Generations', estMin: 6,
            sections: [
              {
                id: 'usb_speeds', title: '2.1 Half-Duplex USB 2.0 vs Dual-Simplex USB 3.x',
                html: `
                  <p>USB 2.0 uses a single half-duplex differential pair (D+/D−, NRZI, up to 480 Mbps). USB 3.x adds separate SuperSpeed TX/RX differential pairs for full-duplex 5/10/20 Gbps operation while remaining backward-compatible via D+/D−.</p>
                `
              },
              {
                id: 'usb_ltssm_pd', title: '2.2 USB 3.x Power States (U0–U3), Encoding & USB4',
                html: `
                  <ul>
                    <li><strong>Encoding:</strong> USB 3.2 Gen 1 (5 Gbps) uses <strong>8b/10b</strong>; Gen 2 (10 Gbps) and Gen 2x2 (20 Gbps, dual-lane Type-C) switch to low-overhead <strong>128b/132b</strong>.</li>
                    <li><strong>Link States:</strong> <code>U0</code> (active), <code>U1/U2</code> (progressive fast-exit idle states), and <code>U3</code> (deep suspend).</li>
                    <li><strong>USB-C &amp; USB-PD:</strong> Configuration Channel (<code>CC</code>) pins handle reversible plug orientation, role swap, and USB Power Delivery negotiation (up to <strong>240W EPR</strong> at 48V/5A).</li>
                    <li><strong>USB4:</strong> Built on Thunderbolt 3 tunneling—carries PCIe, DisplayPort, and USB 3.x simultaneously over up to 40 Gbps (USB4 v2 reaches 80/120 Gbps with PAM3).</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'ddr',
        name: 'DDR',
        code: 'DDR',
        category: 'High-Speed Interfaces',
        level: '2 Chapters',
        accent: 'violet',
        description: 'Double Data Rate SDRAM memory hierarchy, banks/rows/columns, timing parameters (tCL, tRCD, tRP), and training.',
        chapters: [
          {
            id: 'ddr-ch1', title: 'Chapter 1: DRAM Organization & Timing', estMin: 8,
            sections: [
              {
                id: 'ddr_org', title: '1.1 Channel → Rank → Bank Group → Bank → Row/Col',
                html: `
                  <p>DRAM transfers data on <strong>both rising and falling clock edges</strong>. Accesses proceed by activating a row into the row buffer (sense amps), reading/writing columns, then precharging before opening another row.</p>
                  <ul>
                    <li><strong>tRCD:</strong> ACTIVATE-to-READ/WRITE delay (open row).</li>
                    <li><strong>tCL (CAS Latency):</strong> Column command-to-first-data delay.</li>
                    <li><strong>tRP:</strong> PRECHARGE-to-ACTIVATE delay (close row).</li>
                    <li><strong>tRFC / tREFI:</strong> Periodic capacitor refresh time and interval (typical 7.8µs at normal temp).</li>
                  </ul>
                `
              },
              {
                id: 'ddr_cmds_state', title: '1.2 Row-Buffer Hit, Miss & Conflict Latency',
                html: `
                  <p>Because each bank owns one <strong>row buffer (sense amplifiers)</strong>, memory controller latency depends dramatically on the current row state:</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Access Case</th><th>Required Commands</th><th>Approx. Latency</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Row Hit</strong> (target row already open)</td><td class="mono">CAS (RD/WR)</td><td>Lowest: <code>tCL</code></td></tr>
                        <tr><td><strong>Row Miss</strong> (bank currently precharged/idle)</td><td class="mono">ACT → CAS</td><td>Medium: <code>tRCD + tCL</code></td></tr>
                        <tr><td><strong>Row Conflict</strong> (different row currently open)</td><td class="mono">PRE → ACT → CAS</td><td>Highest: <code>tRP + tRCD + tCL</code></td></tr>
                      </tbody>
                    </table>
                  </div>
                  <p><strong>Bank Interleaving:</strong> Spreading sequential addresses across different <em>Bank Groups</em> and <em>Banks</em> lets the controller overlap <code>ACT/PRE</code> on one bank while bursting data from another, hiding row latency.</p>
                `
              }
            ]
          },
          {
            id: 'ddr-ch2', title: 'Chapter 2: DDR4 vs DDR5 & Read/Write Training', estMin: 6,
            sections: [
              {
                id: 'ddr_train', title: '2.1 Dual Sub-Channels & PHY Training',
                html: `
                  <p>DDR5 splits each 64-bit DIMM into <strong>two independent 32-bit (+ECC) sub-channels</strong>, doubles burst length to BL16, and adds on-die ECC. At boot, the PHY runs ZQ calibration, write leveling, and read DQS/DQ eye centering to compensate for PCB skew.</p>
                `
              },
              {
                id: 'ddr_ecc_lp', title: '2.2 On-Die vs Sideband ECC & DDR4 vs DDR5 Summary',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Feature</th><th>DDR4</th><th>DDR5</th></tr></thead>
                      <tbody>
                        <tr><td>Sub-Channels per DIMM</td><td>1 × 64-bit (+8b ECC)</td><td>2 × 32-bit (+8b ECC each)</td></tr>
                        <tr><td>Default Burst Length</td><td class="mono">BL8</td><td class="mono">BL16 (64B cache line per sub-ch!)</td></tr>
                        <tr><td>Operating Voltage (VDD)</td><td class="mono">1.2 V</td><td class="mono">1.1 V (PMIC on DIMM)</td></tr>
                        <tr><td>On-Die ECC</td><td>No</td><td>Yes (fixes internal single-bit cell errors)</td></tr>
                        <tr><td>Max Bank Groups / Banks</td><td>4 BG × 4 = 16 banks</td><td>8 BG × 4 = 32 banks</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="callout"><div class="callout-title">On-Die ECC ≠ System ECC</div>DDR5’s mandatory <strong>on-die ECC</strong> only protects against bit flips inside the DRAM array (improving yield). Detecting channel/PCB transmission errors still requires <strong>sideband ECC</strong> (extra x8 ECC DRAM chips on the DIMM).</div>
                `
              }
            ]
          }
        ]
      },

      // ==================== DIGITAL DESIGN FUNDAMENTALS ====================
      {
        id: 'verilog',
        name: 'Verilog',
        code: 'VLOG',
        category: 'Digital Design Fundamentals',
        level: '4 Chapters',
        accent: 'emerald',
        description: 'Complete IEEE 1364 RTL mastery: assignments, event queue, interactive clock diagrams, operators, testbenches, and synthesis pitfalls.',
        chapters: [
          {
            id: 'vlog-ch1', title: 'Chapter 1: Assignment Rules & Latch Prevention', estMin: 7,
            sections: [
              {
                id: 'vlog_assign', title: '1.1 Blocking (=) vs Non-Blocking (<=)',
                html: `
                  <ul>
                    <li>Use <strong>non-blocking (<code>&lt;=</code>)</strong> in clocked sequential <code>always @(posedge clk)</code> blocks so all flip-flops update simultaneously without simulation race conditions.</li>
                    <li>Use <strong>blocking (<code>=</code>)</strong> in combinational <code>always @(*)</code> blocks for ordered evaluation.</li>
                    <li><strong>Never mix</strong> <code>=</code> and <code>&lt;=</code> on the same signal or assign one signal from two separate <code>always</code> blocks.</li>
                  </ul>
                  <div class="callout"><div class="callout-title">Unintentional Latch Rule</div>Assign a default value to every output at the top of a combinational block so no branch leaves a variable unassigned (which infers a latch).</div>
                `
              },
              {
                id: 'vlog_strat_sched', title: '1.2 Stratified Event Queue & Simulation Races',
                html: `
                  <p>Understanding the IEEE 1364 event queue explains why mixing blocking and non-blocking assignments causes simulation mismatches:</p>
                  <ol>
                    <li><strong>Active Region:</strong> Evaluates blocking assignments (<code>=</code>), continuous <code>assign</code>, and the RHS of non-blocking assignments (<code>&lt;=</code>).</li>
                    <li><strong>Inactive Region:</strong> Processes explicit <code>#0</code> delays (avoid in RTL!).</li>
                    <li><strong>NBA (Non-Blocking Assign) Region:</strong> Updates the LHS of all scheduled <code>&lt;=</code> assignments after all Active evaluations finish.</li>
                    <li><strong>Postponed Region:</strong> Runs <code>$monitor</code> and <code>$strobe</code> at the end of the time step (after values settle).</li>
                  </ol>
                  <div class="callout tip"><div class="callout-title">Shift Register Race Example</div>Using <code>b = a; c = b;</code> across two separate <code>always @(posedge clk)</code> blocks makes <code>c</code> depend on simulator block ordering! Using <code>b &lt;= a; c &lt;= b;</code> guarantees deterministic 2-FF behavior.</div>
                `
              }
            ]
          },
          {
            id: 'vlog-ch2', title: 'Chapter 2: Parameterized RTL & Signed Math', estMin: 6,
            sections: [
              {
                id: 'vlog_gen', title: '2.1 Parameters, Generate & Bit-Width Safety',
                html: `
                  <p>Always size constants explicitly (e.g., <code>4'd10</code>, <code>'0</code>) to avoid width mismatches. Mixing signed and unsigned operands in one Verilog expression silently coerces the <em>entire</em> expression to unsigned—use <code>$signed()</code> consistently.</p>
                `
              },
              {
                id: 'vlog_func_task', title: '2.2 Functions vs Tasks & casex/casez Hazards',
                html: `
                  <ul>
                    <li><strong>Function:</strong> Zero simulation time (no <code>#</code> or <code>@</code>), returns a single value, cannot call tasks, synthesizes cleanly as combinational logic.</li>
                    <li><strong>Task:</strong> May consume simulation time, supports <code>input/output/inout</code> arguments, primarily used in testbenches for bus transactions (BFMs).</li>
                    <li><strong>Avoid <code>casex</code> in RTL:</strong> <code>casex</code> treats both <code>X</code> and <code>Z</code> as wildcards—masking uninitialized <code>X</code> bugs in simulation! Prefer <code>casez</code> (or <code>case (...) inside</code> in SystemVerilog) with <code>?</code> wildcards.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'vlog-ch3', title: 'Chapter 3: Interactive Clock Diagrams & Visual Verilog Lab', estMin: 10,
            sections: [
              {
                id: 'vlog_visual_lab', title: '3.1 Interactive Verilog Clock, Waveform & Bug-Fix Lab',
                html: `
                  <div class="callout info"><div class="callout-title">Reference Note</div>Visual IEEE 1364 Verilog learning guide built from standard RTL principles (not extracted from your unread local PDF file).</div>
                  <p>Pick any Verilog concept below, click <strong>T0 → T5</strong> (or <strong>Next Edge ▶</strong>) to step across the clock diagram, and switch between modes to compare waveforms and easy-to-read Verilog code side by side.</p>
                  <div data-vlog-lab="nba_shift"></div>
                `
              }
            ]
          },
          {
            id: 'vlog-ch4', title: 'Chapter 4: Operators, Testbench Basics & Synthesis Pitfalls', estMin: 8,
            sections: [
              {
                id: 'vlog_ops_bits', title: '4.1 Operators, Concatenation, Replication & Equality',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Operator</th><th>Example</th><th>Key Interview Rule</th></tr></thead>
                      <tbody>
                        <tr><td>Concatenation <code>{}</code></td><td class="mono">{a, b[3:0]}</td><td>Joins vectors end-to-end; always size widths explicitly</td></tr>
                        <tr><td>Replication <code>{N{}}</code></td><td class="mono">{4{sign_bit}}</td><td>Sign-extends or fills constant masks cleanly in 1 line</td></tr>
                        <tr><td>Reduction <code>&amp; | ^</code></td><td class="mono">^data_bus</td><td>Single-operand unary XOR gives even parity bit</td></tr>
                        <tr><td>Logical vs Case Eq</td><td class="mono">== vs ===</td><td><code>==</code> returns <code>X</code> if operand has X/Z; <code>===</code> matches 4-state literally (TB only!)</td></tr>
                        <tr><td>Arithmetic Shift</td><td class="mono">&gt;&gt;&gt; / &lt;&lt;&lt;</td><td><code>&gt;&gt;&gt;</code> sign-extends ONLY when the operand is declared <code>signed</code></td></tr>
                        <tr><td>Part-Select</td><td class="mono">bus[i*8 +: 8]</td><td>Indexed slice with constant width (8) — clean &amp; synthesizable!</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'vlog_tb_basics', title: '4.2 Writing Clean Testbench Clocks, Resets & Logs',
                html: `
                  <pre class="code-block">\`timescale 1ns/1ps
module tb_example;
  reg clk = 1'b0;
  reg rst_n = 1'b0;

  // 100 MHz clock (10ns period = 5ns HIGH + 5ns LOW)
  always #5 clk = ~clk;

  initial begin
    rst_n = 1'b0;
    repeat (3) @(posedge clk); // Hold reset for 3 full edges
    rst_n = 1'b1;              // Release cleanly
    #100 $finish;
  end

  // $strobe avoids stale pre-NBA values printed by $display!
  always @(posedge clk)
    $strobe("t=%0t rst_n=%b", $time, rst_n);
endmodule</pre>
                `
              },
              {
                id: 'vlog_synth_pitfalls', title: '4.3 Top Verilog Synthesis vs Simulation Mismatches',
                html: `
                  <ul>
                    <li><strong>Delays (<code>#5</code>) in RTL:</strong> Simulated in TB, completely <em>ignored</em> by synthesis tools!</li>
                    <li><strong><code>initial</code> blocks for ASIC FF init:</strong> Ignored by ASIC synthesis (use explicit reset!). FPGAs may support initial BRAM/FF values.</li>
                    <li><strong>Incomplete sensitivity list (<code>always @(a)</code>):</strong> Missing <code>b</code> causes stale simulation values while synthesis builds the full gate. Always use <code>always @(*)</code> or <code>always_comb</code>.</li>
                    <li><strong><code>parameter</code> vs <code>localparam</code>:</strong> Use <code>parameter</code> for externally overridable widths/depths and <code>localparam</code> for internal constants (e.g., FSM states) that callers must NOT override.</li>
                    <li><strong><code>===</code> / <code>!==</code> in RTL:</strong> Non-synthesizable — restrict strictly to testbenches!</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'systemverilog',
        name: 'SystemVerilog',
        code: 'SV',
        category: 'Digital Design Fundamentals',
        level: '2 Chapters',
        accent: 'emerald',
        description: 'Modern RTL & verification: logic, always_ff/always_comb, interfaces, packed structs, enums, and SVA assertions.',
        chapters: [
          {
            id: 'sv-ch1', title: 'Chapter 1: Synthesizable SystemVerilog', estMin: 7,
            sections: [
              {
                id: 'sv_always', title: '1.1 always_ff, always_comb, logic & enum',
                html: `
                  <pre class="code-block">typedef enum logic [1:0] { IDLE, SETUP, ACCESS } apb_state_e;
apb_state_e state_q, state_d;

always_ff @(posedge clk or negedge rst_n) begin
  if (!rst_n) state_q <= IDLE;
  else        state_q <= state_d;
end

always_comb begin
  state_d = state_q; // default prevents latches
  unique case (state_q)
    IDLE:   if (req)   state_d = SETUP;
    SETUP:             state_d = ACCESS;
    ACCESS: if (ready) state_d = IDLE;
    default:           state_d = IDLE;
  endcase
end</pre>
                  <p><code>always_comb</code> catches multi-driven variables and infers complete sensitivity lists automatically; <code>always_ff</code> enforces single-clock flip-flop intent at compile time.</p>
                `
              },
              {
                id: 'sv_types_struct', title: '1.2 Packed vs Unpacked Structs & logic vs wire',
                html: `
                  <ul>
                    <li><strong><code>logic</code>:</strong> 4-state type (0, 1, X, Z) replacing <code>reg</code> for single-driver variables and ports. Still use <code>wire</code> for multi-driver nets (tri-state buses).</li>
                    <li><strong>Packed Struct/Array (<code>struct packed</code>):</strong> Stored as a contiguous bit vector—synthesizes directly into hardware buses/registers and can be sliced or assigned as a single vector (ideal for protocol headers &amp; FIFO payloads!).</li>
                    <li><strong>Unpacked Array (<code>logic [7:0] mem [0:255]</code>):</strong> Used to infer SRAMs and register files where elements are accessed individually by index.</li>
                    <li><strong><code>unique case</code> / <code>priority case</code>:</strong> Convey parallel/priority intent to synthesis while automatically firing simulation runtime checks if items overlap or no branch matches!</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'sv-ch2', title: 'Chapter 2: Interfaces, Modports & SVA', estMin: 6,
            sections: [
              {
                id: 'sv_sva', title: '2.1 Immediate vs Concurrent Assertions',
                html: `
                  <p>SystemVerilog <code>interface</code> bundles related bus signals (like AXI4 channels) while <code>modport</code> defines Manager vs Subordinate directionality. Concurrent <strong>SVA assertions</strong> verify multi-cycle temporal rules (e.g., VALID stability) across both simulation and formal tools.</p>
                `
              },
              {
                id: 'sv_assertions_ex', title: '2.2 Essential SVA Implication & System Functions',
                html: `
                  <ul>
                    <li><strong>Overlapping implication (<code>|-></code>):</strong> Evaluates the consequent in the <em>same</em> clock cycle that the antecedent matches.</li>
                    <li><strong>Non-overlapping implication (<code>|=></code>):</strong> Evaluates the consequent on the <em>next</em> clock cycle (equivalent to <code>|-> ##1</code>).</li>
                    <li><strong>Sampled value functions:</strong> <code>$rose(sig)</code>, <code>$fell(sig)</code>, <code>$stable(sig)</code>, and <code>$past(sig, n)</code> inspect values sampled in the Preponed region.</li>
                  </ul>
                  <span class="code-label">SVA — Request/Ack Handshake Within 1 to 4 Cycles</span>
                  <pre class="code-block">property p_req_ack_bounded;
  @(posedge clk) disable iff (!rst_n)
  $rose(req) |-> ##[1:4] ack;
endproperty
assert property (p_req_ack_bounded);</pre>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'fifo',
        name: 'FIFO',
        code: 'FIFO',
        category: 'Digital Design Fundamentals',
        level: '2 Chapters',
        accent: 'emerald',
        description: 'Synchronous & Asynchronous FIFO design, Gray-code pointer crossing, full/empty generation, and depth sizing.',
        chapters: [
          {
            id: 'fifo-ch1', title: 'Chapter 1: Asynchronous & Synchronous FIFO Architecture', estMin: 8,
            sections: [
              {
                id: 'fifo_async', title: '1.1 Why Async FIFOs Use Gray-Code Pointers',
                html: `
                  <div class="diagram-box">${D.asyncFifo()}<div class="diagram-caption">Figure D.1 — Async FIFO with 2-FF Synchronized Gray-Code Read/Write Pointers</div></div>
                  <p>In binary counters, incrementing <code>0111 → 1000</code> flips <strong>4 bits simultaneously</strong>. Across an asynchronous clock boundary, skew can capture an invalid hybrid value (like <code>1111</code>). <strong>Gray code flips only 1 bit per increment</strong>, bounding CDC uncertainty to ±1 count (pessimistic, never corrupt!).</p>
                  <ul>
                    <li><strong>Pointer width:</strong> Use <code>N+1</code> bits for depth <code>2^N</code> to distinguish full from empty.</li>
                    <li><strong>Empty condition (rd_clk):</strong> <code>rd_gray_next == wr_gray_sync</code>.</li>
                    <li><strong>Full condition (wr_clk):</strong> Top 2 MSBs inverted, remaining LSBs equal (Gray code wrap check).</li>
                  </ul>
                `
              },
              {
                id: 'fifo_sync_fwft', title: '1.2 Standard vs First-Word Fall-Through (FWFT) FIFOs',
                html: `
                  <ul>
                    <li><strong>Standard (Show-Ahead = Off):</strong> Asserting <code>rd_en</code> when <code>!empty</code> outputs valid data on the <em>next</em> clock edge (1-cycle read latency).</li>
                    <li><strong>FWFT (Show-Ahead = On):</strong> The head word appears on <code>rd_data</code> immediately whenever <code>!empty</code>. Asserting <code>rd_en</code> acts as a <em>pop</em> (advances to next word)—matches AXI/AXI-Stream <code>TVALID/TREADY</code> directly!</li>
                    <li><strong>Binary-to-Gray conversion:</strong> <code>gray = bin ^ (bin &gt;&gt; 1);</code> — single level of XOR gates, trivially registered before crossing domains!</li>
                    <li><strong>Why async FULL/EMPTY are conservative:</strong> Synchronizing the opposite pointer adds 2 destination cycles of delay, so <code>full</code> may clear slightly late and <code>empty</code> may clear slightly late—<em>safe</em> (never overflows or underflows), just adds small latency.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'fifo-ch2', title: 'Chapter 2: FIFO Depth Sizing & Watermarks', estMin: 6,
            sections: [
              {
                id: 'fifo_depth', title: '2.1 Worst-Case Burst Calculation',
                html: `
                  <p>For a write burst of <strong>B</strong> beats arriving at rate <strong>f<sub>wr</sub></strong> and draining at <strong>f<sub>rd</sub></strong>:</p>
                  <pre class="code-block">Min_Depth = B - (B * (f_rd / f_wr))</pre>
                  <p>Round up to the next power of 2 for classic Gray-code async FIFOs (plus optional headroom for CDC synchronizer latency of 2 read/write clock cycles).</p>
                `
              },
              {
                id: 'fifo_almost_flags', title: '2.2 Almost-Full / Almost-Empty & Non-Continuous Bursts',
                html: `
                  <p>When a producer cannot stop instantly (e.g., pipelined DMA or AXI slave with registered <code>WREADY</code>), drive backpressure from <strong><code>almost_full</code></strong> instead of <code>full</code>:</p>
                  <ul>
                    <li><strong>Watermark rule:</strong> Set <code>almost_full</code> threshold to <code>DEPTH - in_flight_beats</code> so all beats already launched in the pipeline still fit safely.</li>
                    <li><strong>Idle-cycle adjustment:</strong> If a writer only writes <em>X</em> valid beats every <em>W</em> cycles (<code>X/W</code> duty factor), use the effective write time <code>T_burst = B × W / (X × f_wr)</code> when calculating how many reads drain during the burst.</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'fsm',
        name: 'FSM',
        code: 'FSM',
        category: 'Digital Design Fundamentals',
        level: '2 Chapters',
        accent: 'emerald',
        description: 'Moore vs Mealy finite state machines, encoding strategies (binary, one-hot, Gray), and glitch-free outputs.',
        chapters: [
          {
            id: 'fsm-ch1', title: 'Chapter 1: Moore vs Mealy & Coding Styles', estMin: 7,
            sections: [
              {
                id: 'fsm_types', title: '1.1 Moore vs Mealy Output Dependency',
                html: `
                  <ul>
                    <li><strong>Moore FSM:</strong> Outputs depend <em>only</em> on the current state — naturally glitch-free and easy to pipeline (adds 1 cycle latency on input changes).</li>
                    <li><strong>Mealy FSM:</strong> Outputs depend on current state <em>and</em> current inputs — faster response (same cycle), but can propagate combinational glitches and form combinational loops across modules.</li>
                  </ul>
                  <p><strong>Encoding Tradeoff:</strong> <strong>One-Hot</strong> excels on FPGAs (abundant FFs, tiny next-state decode logic); <strong>Binary</strong> minimizes flip-flop area on ASICs; <strong>Gray</strong> minimizes switching power &amp; glitching on counters/adjacent transitions.</p>
                `
              },
              {
                id: 'fsm_coding_style', title: '1.2 1-Block vs 2-Block vs 3-Block FSM Styles',
                html: `
                  <ul>
                    <li><strong>1-Block (single <code>always_ff</code>):</strong> Compact and guarantees registered outputs, though next-state logic and output assignments live together and outputs lag by 1 cycle.</li>
                    <li><strong>2-Block (classic Clifford Cummings style):</strong> One <code>always_ff</code> for state register (<code>state_q &lt;= state_d</code>), one <code>always_comb</code> for next-state + outputs. Clean, readable, zero extra latency for Mealy outputs.</li>
                    <li><strong>3-Block (glitch-free registered outputs):</strong> Adds a third <code>always_ff</code> registering outputs from <code>state_d</code>—combining <strong>Mealy-like cycle alignment</strong> with <strong>registered, glitch-free outputs</strong> for external chip pins!</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'fsm-ch2', title: 'Chapter 2: Safe & Glitch-Free FSM Design', estMin: 6,
            sections: [
              {
                id: 'fsm_safe', title: '2.1 Handling Illegal States',
                html: `
                  <p>Always include a <code>default</code> case returning to a known safe state (like <code>IDLE</code>) and register Mealy outputs when feeding external chip pins or protocol handshakes.</p>
                `
              },
              {
                id: 'fsm_onehot_gray', title: '2.2 State Encoding Comparison Matrix',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Encoding</th><th>FFs for N States</th><th>Decode Logic</th><th>Best Target</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Binary</strong></td><td class="mono">⌈log₂(N)⌉</td><td>Larger (slower)</td><td>ASIC area-constrained designs</td></tr>
                        <tr><td><strong>One-Hot</strong></td><td class="mono">N</td><td>Minimal (fastest)</td><td>FPGAs (rich in FFs, narrow LUTs)</td></tr>
                        <tr><td><strong>Gray</strong></td><td class="mono">⌈log₂(N)⌉</td><td>Moderate</td><td>Low-power / adjacent-state counters</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="callout"><div class="callout-title">Hamming Distance &amp; SEU</div>A One-Hot FSM has <strong>Hamming distance 2</strong> between any two valid states, making single-bit radiation flips immediately detectable as illegal states!</div>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'cdc',
        name: 'CDC',
        code: 'CDC',
        category: 'Digital Design Fundamentals',
        level: '2 Chapters',
        accent: 'emerald',
        description: 'Metastability fundamentals, MTBF calculation, single-bit vs multi-bit crossing strategies, and CDC linting.',
        chapters: [
          {
            id: 'cdc-ch1', title: 'Chapter 1: Metastability & 2-FF Synchronizers', estMin: 7,
            sections: [
              {
                id: 'cdc_meta', title: '1.1 Setup/Hold Violations & MTBF',
                html: `
                  <p>When a signal crosses between unrelated clocks, it can transition inside the flip-flop’s <strong>setup/hold aperture</strong>, leaving the output suspended at an intermediate voltage (<strong>metastability</strong>).</p>
                  <div class="diagram-box">${D.cdcTwoFF()}<div class="diagram-caption">Figure D.2 — Standard Two-Flip-Flop Synchronizer for Single-Bit Level Signals</div></div>
                  <p>Metastability can never be reduced to zero, only pushed to an astronomically high <strong>MTBF (Mean Time Between Failures)</strong>—typically thousands of years—using a 2-FF (or 3-FF at &gt;500 MHz) synchronizer with zero combinational logic between FF1 and FF2.</p>
                `
              },
              {
                id: 'cdc_mtbf_math', title: '1.2 MTBF Formula & Synchronizer Stage Sizing',
                html: `
                  <pre class="code-block">MTBF = e^(t_r / tau) / (T_0 * f_clk * f_data)</pre>
                  <ul>
                    <li><strong><code>t_r</code> (resolution time):</strong> Settling time available between FF1 and FF2—appears in the <em>exponential</em>! Maximizing it (no combinational logic, close physical placement via <code>ASYNC_REG</code>) increases MTBF by orders of magnitude.</li>
                    <li><strong><code>f_clk</code> &amp; <code>f_data</code>:</strong> Higher destination clock frequency or higher input toggle rate linearly reduces MTBF.</li>
                    <li><strong><code>tau</code> &amp; <code>T_0</code>:</strong> Technology-dependent silicon metastability constants (faster FinFET nodes generally have smaller <code>tau</code>).</li>
                  </ul>
                  <div class="callout tip"><div class="callout-title">Placement Attribute</div>Tag synchronizer flip-flops with <code>ASYNC_REG = "TRUE"</code> (FPGA) or keep/don’t-touch constraints (ASIC) so P&amp;R places FF1 and FF2 adjacent, minimizing wire delay and maximizing <code>t_r</code>.</div>
                `
              }
            ]
          },
          {
            id: 'cdc-ch2', title: 'Chapter 2: Multi-Bit Crossing Pitfalls', estMin: 6,
            sections: [
              {
                id: 'cdc_multibit', title: '2.1 Never Independently 2-FF Sync a Bus!',
                html: `
                  <p>Placing a separate 2-FF synchronizer on each bit of a binary bus causes <strong>re-convergence / skew corruption</strong>—different bits resolve on different destination edges. Use <strong>MUX recirculation (DMUX)</strong> with a synchronized enable pulse, <strong>handshake req/ack</strong>, or an <strong>Async FIFO</strong>.</p>
                `
              },
              {
                id: 'cdc_reconv_dmux', title: '2.2 MUX Recirculation (DMUX) & Pre-Sync Glitch Rule',
                html: `
                  <ul>
                    <li><strong>Always register the source signal!</strong> Never feed combinational logic directly into FF1 of a synchronizer—combinational glitches sharply raise the probability of sampling a bad value (increasing effective <code>f_data</code>).</li>
                    <li><strong>DMUX (Data-Enable) Synchronizer:</strong> Hold multi-bit <code>data_src</code> completely static while a single-bit <code>en_src</code> flag is passed through a 2-FF synchronizer. On the destination edge when <code>en_sync</code> pulses HIGH, a recirculating MUX captures the entire stable bus coherently!</li>
                    <li><strong>Reconvergence hazard:</strong> Passing two <em>separate</em> synchronized control signals into the same combinational gate in the destination domain can recreate skew bugs if one signal resolves 1 cycle before the other.</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'reset-sync',
        name: 'Reset Synchronization',
        code: 'RST',
        category: 'Digital Design Fundamentals',
        level: '2 Chapters',
        accent: 'emerald',
        description: 'Async assert / sync deassert reset bridges, recovery & removal timing checks, and synchronous vs async resets.',
        chapters: [
          {
            id: 'rst-ch1', title: 'Chapter 1: Reset Bridge Architecture', estMin: 7,
            sections: [
              {
                id: 'rst_bridge', title: '1.1 Asynchronous Assert, Synchronous Deassert',
                html: `
                  <p>A <strong>Reset Synchronizer (Reset Bridge)</strong> gives you the best of both worlds: immediate reset even if the clock is stopped, and glitch-free, timing-clean release aligned to the destination clock.</p>
                  <pre class="code-block">always_ff @(posedge clk or negedge ext_rst_n) begin
  if (!ext_rst_n) begin
    rst_sync_q <= 2'b00; // Async assert immediately
  end else begin
    rst_sync_q <= {rst_sync_q[0], 1'b1}; // Sync deassert after 2 cycles
  end
end
assign rst_n = rst_sync_q[1];</pre>
                  <div class="callout info"><div class="callout-title">Recovery &amp; Removal</div>Deasserting an async reset near a clock edge violates <strong>recovery</strong> (like setup) or <strong>removal</strong> (like hold), causing different flip-flops to exit reset on different cycles!</div>
                `
              },
              {
                id: 'rst_sync_vs_async', title: '1.2 Synchronous vs Asynchronous Reset Tradeoffs',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Property</th><th>Synchronous Reset</th><th>Asynchronous Reset (w/ Bridge)</th></tr></thead>
                      <tbody>
                        <tr><td>Works if clock is stopped?</td><td>No (needs active edge)</td><td>Yes (asserts immediately)</td></tr>
                        <tr><td>Immune to short reset glitches?</td><td>Yes (filtered between edges)</td><td>No (requires clean/filtered source)</td></tr>
                        <tr><td>FF Area / Logic Impact</td><td>May add mux/gate on D input</td><td>Uses dedicated async pin (slightly larger FF)</td></tr>
                        <tr><td>Timing Check Type</td><td>Standard setup/hold</td><td>Recovery / removal on deassertion</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          },
          {
            id: 'rst-ch2', title: 'Chapter 2: Resetting Data Paths vs Control & Trees', estMin: 5,
            sections: [
              {
                id: 'rst_policy', title: '2.1 Minimizing Reset Fanout & Area',
                html: `
                  <p>Reset <strong>control registers, valid flags, FSM states, and pointers</strong> deterministically. Large datapath arrays and pipeline payload registers often skip resets to reduce routing congestion, fanout, and silicon area.</p>
                `
              },
              {
                id: 'rst_domain_tree', title: '2.2 Multi-Clock Reset Trees & Sequencing',
                html: `
                  <ul>
                    <li><strong>One Reset Bridge per Clock Domain:</strong> Never share a single synchronized reset directly across unrelated clock domains—each domain must deassert synchronously to its <em>own</em> clock!</li>
                    <li><strong>High-Fanout Reset Buffering:</strong> Use balanced reset buffer trees (like mini clock trees) or pipelined release registers so every FF in the domain meets recovery/removal timing.</li>
                    <li><strong>Reset Sequencing:</strong> Keep upstream interconnects/masters in reset slightly longer—or release subordinates first—so no valid transaction arrives at a block still held in reset.</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'clock-domain-crossing',
        name: 'Clock Domain Crossing',
        code: 'XCLK',
        category: 'Digital Design Fundamentals',
        level: '3 Chapters',
        accent: 'emerald',
        description: 'Fast-to-slow pulse stretching, toggle synchronizers, closed-loop handshakes, and Synopsys VC SpyGlass CDC sign-off flow.',
        chapters: [
          {
            id: 'xclk-ch1', title: 'Chapter 1: Pulse & Fast-to-Slow Crossing', estMin: 7,
            sections: [
              {
                id: 'xclk_toggle', title: '1.1 Toggle Synchronizer for Single-Cycle Pulses',
                html: `
                  <p>A 1-cycle pulse moving from a <strong>fast clock to a slow clock</strong> can fall completely between slow clock edges and be missed! Fix it with a <strong>Toggle Synchronizer</strong>:</p>
                  <ul>
                    <li>Fast domain converts each input pulse into a level toggle (<code>tog_q &lt;= tog_q ^ pulse_in</code>).</li>
                    <li>Slow domain passes <code>tog_q</code> through a 2-FF synchronizer plus 1 extra edge-detect FF.</li>
                    <li><code>pulse_out = sync_q[1] ^ sync_q[2]</code> recovers a clean 1-cycle slow-domain pulse.</li>
                  </ul>
                  <p>Constraint: input pulses must be spaced by at least ~2 slow clock cycles so two toggles don’t cancel out.</p>
                `
              },
              {
                id: 'xclk_slow_to_fast', title: '1.2 Slow-to-Fast Crossing & Choosing the Right CDC Topology',
                html: `
                  <p>A single-cycle pulse moving from a <strong>slow clock to a fast clock</strong> is wide enough to be captured reliably by a standard 2-FF synchronizer—just add a 3rd FF for rising-edge detection (<code>sync_q[1] &amp; ~sync_q[2]</code>) if you need a 1-cycle pulse in the fast domain.</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Signal Type</th><th>Recommended CDC Structure</th></tr></thead>
                      <tbody>
                        <tr><td>Single-bit quasi-static / level</td><td>2-FF Synchronizer</td></tr>
                        <tr><td>Single-bit pulse (fast → slow)</td><td>Toggle Synchronizer + edge detect (or closed-loop pulse sync)</td></tr>
                        <tr><td>Multi-bit counter</td><td>Gray-code counter + 2-FF Sync</td></tr>
                        <tr><td>Infrequent multi-bit config/data</td><td>Closed-loop Req/Ack Handshake or DMUX</td></tr>
                        <tr><td>High-throughput streaming bus</td><td>Asynchronous FIFO (Gray pointers)</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          },
          {
            id: 'xclk-ch2', title: 'Chapter 2: Closed-Loop Handshake CDC & Sign-Off', estMin: 6,
            sections: [
              {
                id: 'xclk_hs', title: '2.1 Req / Ack Protocol for Sparse Multi-Bit Data',
                html: `
                  <p>For infrequent multi-bit transfers: source holds data stable, raises <code>req</code> → 2-FF synced to destination → destination latches stable data and raises <code>ack</code> → 2-FF synced back to source before source drops <code>req</code> and loads new data.</p>
                `
              },
              {
                id: 'xclk_lint_signoff', title: '2.2 CDC Lint Sign-Off & SDC Constraints',
                html: `
                  <ul>
                    <li><strong>Static CDC Analysis (SpyGlass / JasperGold CDC / Questa CDC):</strong> Run structural checks for missing synchronizers, combinational logic before FF1, reconvergence, and multi-bit bus crossings before tapeout.</li>
                    <li><strong>SDC Timing Constraints:</strong> Never blindly apply <code>set_false_path</code> between clocks on Gray-coded Async FIFOs or DMUX paths without bounding max skew! Use <code>set_max_delay -datapath_only</code> so all Gray bits stay within 1 clock period of skew.</li>
                    <li><strong>Random Jitter Simulation:</strong> Inject ±1 cycle randomized synchronizer delay models in RTL simulation to catch hidden ordering assumptions that ideal 2-cycle sims miss.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'xclk-ch3', title: 'Chapter 3: VC SpyGlass CDC Sign-Off Methodology', estMin: 12,
            sections: [
              {
                id: 'vc_cdc_flow', title: '3.1 VC SpyGlass CDC Stages & Goal Hierarchy',
                html: `
                  <div class="callout info"><div class="callout-title">Reference Note</div>Industry-standard Synopsys VC SpyGlass CDC sign-off reference (general tool methodology — not extracted from your unread local PDF file).</div>
                  <p><strong>VC SpyGlass CDC</strong> combines fast structural static analysis with formal/functional checks to prove every asynchronous crossing before tapeout. A clean sign-off run progresses through four ordered stages:</p>
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Stage</th><th>Primary Objective</th><th>Key Checks / Outputs</th></tr></thead>
                      <tbody>
                        <tr><td><strong>1. Setup &amp; Constraints</strong></td><td>Model clocks, resets, black boxes, modes</td><td>Clock propagation, domain grouping, unconstrained ports, missing reset polarity</td></tr>
                        <tr><td><strong>2. Structural CDC</strong></td><td>Find unsafe crossing topologies</td><td>Missing synchronizer, combo before FF1, multi-bit bus, fanout, mux-select CDC</td></tr>
                        <tr><td><strong>3. Functional / Formal</strong></td><td>Prove data coherence &amp; protocol rules</td><td>Gray-code ±1 rule, DMUX/MCP stability, FIFO overflow/underflow, reconvergence proof</td></tr>
                        <tr><td><strong>4. RDC &amp; Sign-Off</strong></td><td>Verify Reset Domain Crossings &amp; waivers</td><td>Async reset launch-to-active capture, waiver audit, clean zero-error sign-off report</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <ul>
                    <li><strong>Why run Setup first?</strong> A single missing clock or wrong <code>-domain</code> grouping causes hundreds of false-positive crossings (or worse, hides real asynchronous crossings inside one fake domain!).</li>
                    <li><strong>Black-box discipline:</strong> Hard macros (PLLs, SRAMs, SerDes, analog pads) without RTL need accurate <code>abstract_port</code> constraints declaring which clock drives/samples every boundary pin.</li>
                  </ul>
                `
              },
              {
                id: 'vc_cdc_sgdc', title: '3.2 Writing Clean SGDC Constraints (Clocks, Resets & Abstract Ports)',
                html: `
                  <p>SpyGlass Design Constraints (<strong>SGDC</strong>) describe your design’s clocking, reset polarity, operating modes, and quasi-static configuration signals. (VC SpyGlass can also ingest SDC clocks/case-analysis and translate or reconcile them with SGDC.)</p>
                  <span class="code-label">SGDC — Representative Multi-Clock SoC Constraint Skeleton</span>
                  <pre class="code-block">current_design top_soc

# 1. Define asynchronous clock domains explicitly
clock -name "top_soc.clk_sys" -domain D_SYS -period 5.0  -edge {0 2.5}
clock -name "top_soc.clk_phy" -domain D_PHY -period 12.5 -edge {0 6.25}

# 2. Define resets with exact polarity and type
reset -name "top_soc.rst_sys_n" -value 0 -async
reset -name "top_soc.rst_phy_n" -value 0 -async

# 3. Declare static boot/mode pins (do not toggle during active traffic)
quasi_static -name "top_soc.cfg_mode_sel" -value 1
set_case_analysis -name "top_soc.scan_mode" -value 0

# 4. Constrain black-box macro boundary pins
abstract_port -module sram_macro -ports {din wr_en} -clock clk_sys
abstract_port -module sram_macro -ports {dout}      -clock clk_phy

# 5. Narrow, auditable waiver (never blanket-waive an entire module!)
waive -rule Ac_unsync01 -msg "*debug_led_reg*" -comment "Visual LED only; owner:RTL_A"</pre>
                  <div class="callout tip"><div class="callout-title">Golden Constraint Rule</div>Never put two unrelated clocks in the same <code>-domain</code> group just to silence violations! Only clocks with a guaranteed fixed synchronous edge relationship belong in the same domain.</div>
                `
              },
              {
                id: 'vc_cdc_violations', title: '3.3 Common CDC Violations, Root Causes & RTL Fixes',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Violation Class</th><th>What VC SpyGlass Flags</th><th>Proper RTL / Design Fix</th></tr></thead>
                      <tbody>
                        <tr><td><strong>Unsynchronized Crossing</strong></td><td>Signal launches on Domain A and captures on Domain B without a valid synchronizer</td><td>Add 2-FF/3-FF sync (1-bit), toggle sync (pulse), DMUX/MCP, or Async FIFO</td></tr>
                        <tr><td><strong>Combo Logic Before Sync FF1</strong></td><td>LUT/AND/OR/MUX sits between launch FF and synchronizer FF1</td><td>Register the launch signal cleanly inside the source clock domain first</td></tr>
                        <tr><td><strong>Multi-Bit Bus Without Coherency</strong></td><td>Multiple bits cross asynchronously via independent 2-FF syncs</td><td>Convert counter to Gray code, use DMUX/req-ack handshake, or Async FIFO</td></tr>
                        <tr><td><strong>Reconvergence</strong></td><td>Two separately synchronized paths feed the same combinational gate in Domain B</td><td>Merge control into a single token/handshake or pass related bits together via FIFO</td></tr>
                        <tr><td><strong>Clock-Domain Fanout / Divergence</strong></td><td>One source FF fans out to multiple separate 2-FF synchronizers in Domain B</td><td>Synchronize ONCE in Domain B, then fan out the clean synchronized output</td></tr>
                        <tr><td><strong>Sync Reset / Async Clear Bug</strong></td><td>Synchronizer FF1/FF2 resets conflict or glitch between domains</td><td>Use clean domain-local reset bridge; keep sync chain free of extraneous resets</td></tr>
                        <tr><td><strong>Data Hold / MCP Violation</strong></td><td>Multi-bit data changes before destination enable finishes sampling</td><td>Freeze source data until synchronized <code>ack</code> returns (formal-verified!)</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'vc_cdc_rdc_formal', title: '3.4 RDC (Reset Domain Crossing), Formal Proof & Waiver Hygiene',
                html: `
                  <p>Modern ASIC sign-off pairs CDC with <strong>RDC (Reset Domain Crossing)</strong> analysis — even when launch and capture flip-flops share the <strong>same clock</strong>!</p>
                  <ul>
                    <li><strong>What is an RDC bug?</strong> When Flip-Flop A (reset by <code>rst_a_n</code>) feeds Flip-Flop B (reset by <code>rst_b_n</code>), asserting <code>rst_a_n</code> asynchronously while <code>rst_b_n</code> stays inactive can toggle B’s D-input right on a clock edge, causing <strong>metastability</strong> in B!</li>
                    <li><strong>RDC Fixes:</strong>
                      <ul>
                        <li>Place an <strong>isolation gate</strong> (clamping A→B while <code>rst_a_n</code> is asserted) before B,</li>
                        <li>Synchronize A’s output into B’s reset domain, or</li>
                        <li>Sequence resets so downstream blocks are reset <em>while or before</em> upstream blocks assert reset.</li>
                      </ul>
                    </li>
                    <li><strong>Formal / Functional CDC Checks:</strong> Verify that Gray-coded pointers truly increment by at most 1 bit/cycle (<code>$onehot0(ptr ^ prev_ptr)</code>), DMUX data remains strictly stable during the <code>en</code> capture window, and Async FIFO never overflows/underflows.</li>
                    <li><strong>Waiver Audit Standard:</strong> Every waiver must specify: (1) exact rule + signal/instance path, (2) technical justification (why silicon cannot fail), (3) owner name, and (4) ticket/review date. Zero wildcard module waivers in tapeout sign-off!</li>
                  </ul>
                `
              },
              {
                id: 'vc_cdc_debug_case', title: '3.5 Real Sign-Off Debug Case: Clearing 400+ Violations Fast',
                html: `
                  <p>When VC SpyGlass CDC first runs on a new SoC block and prints <strong>400+ violations</strong>, do NOT start waiving one by one. Triage top-down:</p>
                  <ol>
                    <li><strong>Fix Setup &amp; Clocks First:</strong> Often 200+ violations vanish instantly when one generated clock, muxed clock select (<code>set_case_analysis</code>), or reset polarity is declared properly.</li>
                    <li><strong>Fix Black-Box <code>abstract_port</code> Models:</strong> Missing SRAM/PLL port clocks falsely label entire downstream buses as unsynchronized.</li>
                    <li><strong>Fix Architectural Root Causes:</strong> One single-bit source fanout going to 32 separate syncs or one missing <code>quasi_static</code> config bus can eliminate dozens of repeated alerts in a single fix.</li>
                    <li><strong>Verify Functional Stability &amp; Reconvergence:</strong> Run formal proofs on every remaining DMUX, Gray FIFO, and MCP handshake crossing.</li>
                    <li><strong>Review &amp; Freeze Waivers:</strong> Peer-review the small remainder (e.g., strap pins, LED status, DFT test muxes) and lock the sign-off baseline in CI/regression.</li>
                  </ol>
                `
              },
              {
                id: 'vc_cdc_error_lab', title: '3.6 Interactive CDC Error Guide & Verilog Fix Lab',
                html: `
                  <p>Pick any CDC/RDC error below, toggle between <strong>BUGGY ❌</strong>, <strong>FIXED ✅</strong>, and <strong>Compare Diff</strong>, and click through the numbered trace steps to see <em>exactly how the error breaks silicon</em> and how to fix it in clean Verilog.</p>
                  <div data-cdc-errorlab="unsync"></div>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'rtl-best-practices',
        name: 'RTL Design Best Practices',
        code: 'RTL',
        category: 'Digital Design Fundamentals',
        level: '2 Chapters',
        accent: 'emerald',
        description: 'Timing closure, pipelining, clock gating, lint/synthesis hygiene, area/power optimization, and DFT readiness.',
        chapters: [
          {
            id: 'rtl-ch1', title: 'Chapter 1: Timing, Pipelining & Power', estMin: 7,
            sections: [
              {
                id: 'rtl_pipe', title: '1.1 Breaking Critical Paths & Clock Gating',
                html: `
                  <ul>
                    <li><strong>Register module outputs</strong> where feasible to make chip-level timing budgets clean and predictable.</li>
                    <li><strong>Limit combinational depth:</strong> Balance logic between flip-flops and pipeline wide adders/multipliers/mux trees.</li>
                    <li><strong>Use ICG cells for clock gating:</strong> Never gate a clock with a raw <code>clk &amp; en</code> AND gate (causes glitches and skew!). Use tool-inferred integrated clock gating (<code>if (en) q &lt;= d;</code>).</li>
                  </ul>
                `
              },
              {
                id: 'rtl_sta_basics', title: '1.2 Setup & Hold Timing Equations',
                html: `
                  <pre class="code-block">Setup: T_clk + T_skew >= T_cq + T_comb_max + T_setup   (fix by pipelining / sizing up)
Hold:  T_cq + T_comb_min >= T_hold + T_skew            (fix by inserting delay buffers)</pre>
                  <ul>
                    <li><strong>Setup violations</strong> depend on clock period <code>T_clk</code> — lowering clock frequency fixes setup failures during lab debug.</li>
                    <li><strong>Hold violations</strong> are <em>independent of clock frequency</em> — if silicon has a hold violation, slowing down the clock will <strong>NOT</strong> fix it!</li>
                    <li><strong>Fixing Setup in RTL:</strong> Add pipeline stages, split deep mux/priority chains, duplicate high-fanout registers, or balance logic across adjacent stages.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'rtl-ch2', title: 'Chapter 2: Clean Synthesis, DFT & Sign-Off Hygiene', estMin: 6,
            sections: [
              {
                id: 'rtl_hygiene', title: '2.1 Sign-Off Checklist Before Tapeout / Bitstream',
                html: `
                  <ul>
                    <li>Zero unintended latches, zero combinational loops, zero multi-driven nets.</li>
                    <li>Explicit bit-widths on all arithmetic, shifts, and case items.</li>
                    <li>Clear naming conventions: <code>_q</code> registered, <code>_d</code> next-state, <code>_n</code> active-low, <code>_i/_o</code> ports.</li>
                    <li>100% CDC clean (no unsynchronized crossings, no combinational logic before sync FF1).</li>
                  </ul>
                `
              },
              {
                id: 'rtl_dft_lowpower', title: '2.2 DFT Scan Readiness & Low-Power Guidelines',
                html: `
                  <ul>
                    <li><strong>DFT (Design for Test):</strong> Ensure all flip-flop clocks and async resets are controllable from top-level pins during <code>scan_mode</code>—avoid internally generated ripple clocks or ungated async reset pulses that break scan chain shifting!</li>
                    <li><strong>Operand Isolation:</strong> Gate/freeze inputs to large power-hungry datapath units (multipliers, ALUs, wide barrel shifters) when their result is unused to cut dynamic switching power (<code>P = α · C · V² · f</code>).</li>
                    <li><strong>Avoid Resetting Wide Memories:</strong> Large FIFOs/RAM arrays should use valid-bit arrays or write-before-read software conventions rather than massive reset networks.</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },

      // ==================== EDA TOOLS & SCRIPTING ====================
      {
        id: 'unix',
        name: 'Unix / Linux',
        code: 'UNIX',
        category: 'EDA Tools & Scripting',
        level: '3 Chapters',
        accent: 'primary',
        description: 'Essential Linux shell mastery for VLSI engineers: files, permissions, grep/sed/awk pipelines, find, jobs, SSH & bash automation.',
        chapters: [
          {
            id: 'unix-ch1', title: 'Chapter 1: File System, Permissions & Pipelines', estMin: 7,
            sections: [
              {
                id: 'unix_files_perms', title: '1.1 Navigation, Links & chmod Permissions',
                html: `
                  <pre class="code-block">ls -lah              # List all files w/ human-readable sizes
chmod 755 run.sh     # rwxr-xr-x (owner=rwx, group=r-x, other=r-x)
chmod +x flow.tcl    # Make script executable
ln -s /proj/rtl rtl  # Soft (symbolic) link — breaks if target moves
ln file.v hard.v     # Hard link — shares same inode on same disk
du -sh * | sort -h   # Check largest regression folders fast</pre>
                  <ul>
                    <li><strong>Octal Permission Math:</strong> Read = <code>4</code>, Write = <code>2</code>, Execute = <code>1</code> (so <code>750</code> = <code>rwxr-x---</code>).</li>
                    <li><strong>Soft vs Hard Link:</strong> Soft links point to a <em>path</em> (can span filesystems &amp; directories); hard links point to the same <em>inode</em> (data survives until all hard links are removed).</li>
                  </ul>
                `
              },
              {
                id: 'unix_pipes_grep', title: '1.2 Redirection, Pipes & grep Mastery',
                html: `
                  <pre class="code-block">cmd > out.log 2>&1        # Redirect stdout AND stderr to out.log
cmd | tee run.log         # View output live AND save to file
grep -rn "ERROR" ./logs   # Recursive search with line numbers
grep -iE "warn|fail" f    # Case-insensitive extended regex OR
grep -v "^#" filelist.f   # Invert match — skip comment lines
grep -c "PASS" sim.log    # Count matching lines only</pre>
                `
              }
            ]
          },
          {
            id: 'unix-ch2', title: 'Chapter 2: awk, sed, find & Log Processing', estMin: 7,
            sections: [
              {
                id: 'unix_awk_sed', title: '2.1 Text Processing with awk & sed',
                html: `
                  <pre class="code-block"># sed — stream editor for quick inline edits
sed -i 's/old_clk/new_clk/g' top.sv   # Replace ALL matches in-place
sed -n '10,25p' report.rpt            # Print lines 10 to 25 only

# awk — column-based log & timing report parser
awk '/SLACK/ && $NF < 0 {print $2, $NF}' sta.rpt
awk -F, '{sum += $3} END {print sum}' stats.csv
awk '!seen[$0]++' warnings.txt        # Deduplicate preserving order</pre>
                  <div class="callout tip"><div class="callout-title">VLSI Daily Pattern</div>Use <code>awk</code> whenever extracting numeric columns (e.g., negative timing slack, cell area, error counts) and <code>sed</code> for pattern substitutions across hundreds of RTL/filelist files.</div>
                `
              },
              {
                id: 'unix_find_xargs', title: '2.2 find, xargs, tar & Quick Log Triage',
                html: `
                  <pre class="code-block">find rtl/ -name "*.sv" -mtime -1       # Modified in last 24h
find logs/ -name "*.log" | xargs grep -l "FAIL"
find tmp/ -type f -size +1G -delete    # Clean huge waveform dumps
tar -czvf backup.tar.gz rtl/ sgdc/     # Create compressed archive
tar -xzvf backup.tar.gz                # Extract archive
tail -f sim.log                        # Watch running simulation live</pre>
                `
              }
            ]
          },
          {
            id: 'unix-ch3', title: 'Chapter 3: Processes, Jobs & Bash Scripting', estMin: 6,
            sections: [
              {
                id: 'unix_procs_jobs', title: '3.1 Processes, Background Jobs & Disk Tools',
                html: `
                  <pre class="code-block">ps -ef | grep vcs     # Inspect running EDA tool PIDs
top / htop            # Monitor CPU & RAM saturation live
kill -9 &lt;PID&gt;         # Force-kill hung simulation (SIGKILL)
./run_sim.sh &        # Launch job in background
jobs / fg %1 / bg %1  # List, foreground, or resume jobs
nohup ./regr.sh &     # Survives SSH disconnect!
df -h                 # Check mounted disk free space</pre>
                `
              },
              {
                id: 'unix_bash_script', title: '3.2 Robust Bash Script Template for EDA Runs',
                html: `
                  <pre class="code-block">#!/usr/bin/env bash
set -euo pipefail       # Stop immediately on error, unset var, or pipe fail

DESIGN=\${1:-top_chip}
LOG_DIR="logs/\${DESIGN}"
mkdir -p "\${LOG_DIR}"

for seed in 1 2 3; do
  echo "[INFO] Running seed \${seed}"
  # vcs / xrun command here
done</pre>
                  <ul>
                    <li><code>set -e</code> exits on first failed command; <code>-u</code> catches typos/unset variables; <code>-o pipefail</code> stops pipelines from hiding left-hand failures.</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'gvim',
        name: 'GVim / Vim',
        code: 'GVIM',
        category: 'EDA Tools & Scripting',
        level: '3 Chapters',
        accent: 'emerald',
        description: 'High-speed GVim editing for RTL & constraints: motions, search/replace, Visual Block alignment, macros, splits, diff & .vimrc.',
        chapters: [
          {
            id: 'gvim-ch1', title: 'Chapter 1: Modes, Navigation & Core Editing', estMin: 6,
            sections: [
              {
                id: 'gvim_modes_nav', title: '1.1 Modes & Zero-Mouse Navigation',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Key / Command</th><th>Action</th><th>Why RTL Engineers Love It</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">i / a / o / O</td><td>Insert / Append / Open line below / above</td><td>Instant entry into Insert mode</td></tr>
                        <tr><td class="mono">Esc</td><td>Return to Normal mode</td><td>Always default home mode</td></tr>
                        <tr><td class="mono">w / b / e</td><td>Jump next word / back / end</td><td>Traverse Verilog port lists fast</td></tr>
                        <tr><td class="mono">gg / G / :42</td><td>Top / Bottom / Jump to line 42</td><td>Jump directly to lint/compile error line!</td></tr>
                        <tr><td class="mono">%</td><td>Jump matching <code>() [] {}</code></td><td>Verify nested parentheses &amp; generate blocks</td></tr>
                        <tr><td class="mono">* / #</td><td>Search word under cursor fwd / back</td><td>Trace signal fanout across a module instantly</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              },
              {
                id: 'gvim_edit_yank', title: '1.2 Operators, Text Objects, Yank & Undo',
                html: `
                  <pre class="code-block">dd / yy / p / P    # Delete line / Yank (copy) / Paste below / above
ciw / diw / yiw    # Change / Delete / Yank inner word
ci" / ci( / da{    # Change inside "..." / (...) / delete around {...}
u / Ctrl+r         # Undo / Redo
.                  # Repeat last editing action (HUGE time saver!)
:w / :q! / :wq     # Save / Quit without save / Save & quit</pre>
                `
              }
            ]
          },
          {
            id: 'gvim-ch2', title: 'Chapter 2: Search/Replace, Visual Block & Macros', estMin: 7,
            sections: [
              {
                id: 'gvim_search_replace', title: '2.1 Powerful Search & Substitute Commands',
                html: `
                  <pre class="code-block">:%s/old_sig/new_sig/g      # Replace all occurrences across file
:%s/\\&lt;clk\\&gt;/clk_a/g        # Whole-word only (won't touch clk_b!)
:%s/old/new/gc             # Ask confirmation per match
:10,50s/input/output/g     # Replace only inside lines 10–50
:g/DEBUG/d                 # Delete every line matching DEBUG
:g/^\\s*$/d                 # Remove all blank lines</pre>
                `
              },
              {
                id: 'gvim_vblock_macros', title: '2.2 Visual Block (Ctrl+V) & Macros for Verilog',
                html: `
                  <ul>
                    <li><strong>Visual Block Column Edit (<code>Ctrl+V</code>):</strong>
                      <ol>
                        <li>Press <code>Ctrl+V</code> (in Windows GVim often <code>Ctrl+Q</code>), select lines downward with <code>j</code>.</li>
                        <li>Press <code>I</code> (capital i) to insert at the start of every line (e.g., comment 20 lines with <code>// </code> or add <code>input logic </code>).</li>
                        <li>Press <code>Esc</code> — Vim applies the edit across <strong>all selected lines simultaneously!</strong></li>
                      </ol>
                    </li>
                    <li><strong>Macros (<code>qa ... q</code>):</strong> Press <code>qa</code> to record into register <code>a</code>, edit one port line (e.g. convert <code>input clk,</code> → <code>.clk (clk),</code>), press <code>q</code> to stop, then type <code>10@a</code> to transform 10 ports instantly!</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'gvim-ch3', title: 'Chapter 3: Splits, Diff, RTL Tricks & .vimrc', estMin: 6,
            sections: [
              {
                id: 'gvim_splits_diff', title: '3.1 Split Windows, Tabs, Diff & Quickfix',
                html: `
                  <pre class="code-block">:sp file2.sv / :vsp file2.sv  # Horizontal / Vertical split
Ctrl+W h/j/k/l                # Move focus across splits
:tabe top.sgdc                # Open file in new tab (gt / gT switch)
gvimdiff old.v new.v          # Side-by-side RTL diff (]c/[c next/prev diff)
do / dp                       # Diff obtain / diff put chunk
gf                            # Open file path under cursor (great for filelists!)</pre>
                `
              },
              {
                id: 'gvim_rtl_tips', title: '3.2 Essential VLSI .vimrc Configuration',
                html: `
                  <pre class="code-block">" ~/.vimrc — Clean RTL/Scripting defaults
set number            " Show line numbers
set expandtab         " Spaces instead of tabs (consistent diffs!)
set shiftwidth=2      " 2-space RTL indent
set tabstop=2
set ignorecase smartcase
set hlsearch incsearch
syntax on
set autoindent</pre>
                  <div class="callout tip"><div class="callout-title">Instant Column Alignment</div>With <code>:%s/\\s\\+/ /g</code> or <code>Tabularize /=></code> / <code>Ctrl+V</code>, clean aligned Verilog port instantiations become fast and review-friendly.</div>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'perl',
        name: 'Perl',
        code: 'PERL',
        category: 'EDA Tools & Scripting',
        level: '3 Chapters',
        accent: 'violet',
        description: 'Classic EDA text/RTL scripting with Perl: scalars/arrays/hashes, regex mastery, strict hygiene, file I/O, log parsing & one-liners.',
        chapters: [
          {
            id: 'perl-ch1', title: 'Chapter 1: Types, Strict Hygiene & Subroutines', estMin: 6,
            sections: [
              {
                id: 'perl_types_strict', title: '1.1 Sigils ($ @ %), strict & warnings',
                html: `
                  <pre class="code-block">#!/usr/bin/env perl
use strict;
use warnings;

my $name = "axi_top";          # Scalar ($) — string or number
my @ports = ("clk", "rst_n");  # Array (@) — indexed $ports[0]
my %width = (data => 64, id => 4); # Hash (%) — lookup $width{data}

# String vs Numeric comparison! (Top interview trap!)
if ($name eq "axi_top" && $width{id} == 4) {
  print "Matched $name!\\n";
}</pre>
                  <div class="callout"><div class="callout-title">Mandatory Trap Check</div>In Perl, use <strong><code>eq / ne</code></strong> for strings and <strong><code>== / !=</code></strong> for numbers. Using <code>==</code> on strings evaluates both to <code>0</code> (silently TRUE)! Always enable <code>use strict; use warnings;</code>.</div>
                `
              },
              {
                id: 'perl_loops_subs', title: '1.2 Loops, Subroutines & @_ Arguments',
                html: `
                  <pre class="code-block">foreach my $p (@ports) { print "$p\\n"; }
foreach my $k (sort keys %width) {
  print "$k => $width{$k}\\n";
}

sub add_w {
  my ($a, $b) = @_;   # Unpack arguments from @_
  return $a + $b;
}</pre>
                `
              }
            ]
          },
          {
            id: 'perl-ch2', title: 'Chapter 2: Regex Mastery & One-Liners', estMin: 7,
            sections: [
              {
                id: 'perl_regex', title: '2.1 Pattern Matching (=~), Captures & Substitution',
                html: `
                  <pre class="code-block">my $line = "input wire [31:0] awaddr;";
if ($line =~ /^\\s*(input|output)\\s+\\w+\\s*\\[(\\d+):(\\d+)\\]\\s*(\\w+)/) {
  print "dir=$1 msb=$2 lsb=$3 sig=$4\\n";
}
$line =~ s/awaddr/araddr/g;  # Global substitution
# Flags: i = case-insensitive, g = global, m = multiline</pre>
                  <ul>
                    <li><strong>Quantifiers:</strong> <code>*</code> (0+), <code>+</code> (1+), <code>?</code> (0 or 1), <code>*?</code> (non-greedy!).</li>
                    <li><strong>Character Classes:</strong> <code>\\d</code> digit, <code>\\w</code> word char, <code>\\s</code> whitespace, <code>^</code> start, <code>$</code> end.</li>
                  </ul>
                `
              },
              {
                id: 'perl_oneliners', title: '2.2 Fast EDA Perl One-Liners',
                html: `
                  <pre class="code-block">perl -pe 's/clk_old/clk_new/g' top.v > out.v  # Print each line w/ edit
perl -i.bak -pe 's/foo/bar/g' *.sv            # Edit in-place w/ backup
perl -ne 'print if /ERROR|FATAL/' sim.log     # Filter matching lines
perl -lane 'print $F[0] if $F[-1] < 0' rpt    # Autosplit columns into @F</pre>
                `
              }
            ]
          },
          {
            id: 'perl-ch3', title: 'Chapter 3: File I/O & Parsing RTL / Logs', estMin: 6,
            sections: [
              {
                id: 'perl_file_io', title: '3.1 Safe 3-Argument open(), chomp & die',
                html: `
                  <pre class="code-block">open(my $fh, '<', 'sim.log') or die "Cannot open: $!";
my ($errs, $warns) = (0, 0);
while (my $line = &lt;$fh&gt;) {
  chomp $line;                # Remove trailing newline
  $errs++  if $line =~ /ERROR/;
  $warns++ if $line =~ /WARNING/;
}
close($fh);
print "Errors=$errs Warnings=$warns\\n";</pre>
                `
              },
              {
                id: 'perl_eda_parse', title: '3.2 Why Perl Remains Common in Legacy ASIC Flows',
                html: `
                  <ul>
                    <li><strong>Legacy RTL Generators &amp; Regression Scripts:</strong> Decades of production ASIC flows (register generators, filelist expanders, wrapper builders, SpyGlass/PrimeTime report parsers) rely on Perl.</li>
                    <li><strong>Golden Rule:</strong> Always prefer lexical filehandles (<code>my $fh</code>) with 3-arg <code>open()</code> and check <code>or die $!</code> so missing files never fail silently.</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'python-auto',
        name: 'Python Automation',
        code: 'PY',
        category: 'EDA Tools & Scripting',
        level: '3 Chapters',
        accent: 'primary',
        description: 'Modern Python automation for VLSI/DV: pathlib, regex log parsing, CSV/JSON reports, argparse CLIs, subprocess & regression pipelines.',
        chapters: [
          {
            id: 'py-ch1', title: 'Chapter 1: Modern Python Essentials for VLSI', estMin: 6,
            sections: [
              {
                id: 'py_basics_path', title: '1.1 pathlib, Context Managers & Clean I/O',
                html: `
                  <pre class="code-block">from pathlib import Path

rtl_files = sorted(Path("rtl").rglob("*.sv"))
out_file = Path("reports/filelist.f")
out_file.parent.mkdir(parents=True, exist_ok=True)

with out_file.open("w", encoding="utf-8") as f:
    for p in rtl_files:
        f.write(f"{p.resolve()}\\n")</pre>
                  <ul>
                    <li><strong><code>with open(...)</code></strong> guarantees files close automatically even when an exception occurs.</li>
                    <li><strong><code>pathlib.Path</code></strong> replaces brittle string path concatenation and works cleanly across Linux/Windows.</li>
                  </ul>
                `
              },
              {
                id: 'py_data_comp', title: '1.2 Dicts, Sets, List Comprehensions & Counters',
                html: `
                  <pre class="code-block">from collections import Counter

results = ["PASS", "FAIL", "PASS", "PASS", "TIMEOUT"]
summary = Counter(results)  # Counter({'PASS': 3, 'FAIL': 1, 'TIMEOUT': 1})

failing = [r for r in results if r != "PASS"]
unique_sigs = {"awvalid", "awready", "wvalid"}  # O(1) membership lookup!</pre>
                `
              }
            ]
          },
          {
            id: 'py-ch2', title: 'Chapter 2: Regex, CSV & JSON Regression Reports', estMin: 7,
            sections: [
              {
                id: 'py_regex_logs', title: '2.1 Parsing Simulation & STA Logs with re',
                html: `
                  <pre class="code-block">import re
from pathlib import Path

SLACK_RE = re.compile(r"slack\\s+\\((?P&lt;stat&gt;MET|VIOLATED)\\)\\s+(?P&lt;val&gt;-?\\d+\\.\\d+)")
bad = []
for line in Path("sta.rpt").read_text().splitlines():
    m = SLACK_RE.search(line)
    if m and float(m.group("val")) < 0:
        bad.append(float(m.group("val")))
print(f"Violating paths: {len(bad)}, WNS: {min(bad, default=0.0)}")</pre>
                `
              },
              {
                id: 'py_csv_json', title: '2.2 Exporting Structured CSV & JSON Dashboards',
                html: `
                  <pre class="code-block">import csv, json

rows = [{"test": "axi_wrap4", "status": "PASS", "cycles": 128}]
with open("regr.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=["test", "status", "cycles"])
    w.writeheader()
    w.writerows(rows)

with open("regr.json", "w") as f:
    json.dump(rows, f, indent=2)</pre>
                `
              }
            ]
          },
          {
            id: 'py-ch3', title: 'Chapter 3: CLI Tools, subprocess & EDA Flows', estMin: 7,
            sections: [
              {
                id: 'py_cli_subproc', title: '3.1 Building CLIs (argparse) & Running Tools (subprocess)',
                html: `
                  <pre class="code-block">import argparse, subprocess

parser = argparse.ArgumentParser(description="Run RTL regression")
parser.add_argument("--top", required=True)
parser.add_argument("--seed", type=int, default=1)
args = parser.parse_args()

# Pass list (avoid shell=True for safety!)
res = subprocess.run(
    ["python3", "--version"],
    capture_output=True, text=True, check=False
)
print("RC:", res.returncode, res.stdout.strip())</pre>
                `
              },
              {
                id: 'py_eda_auto', title: '3.2 High-Value Python Automation Use Cases in ASIC/DV',
                html: `
                  <ul>
                    <li><strong>Regression Orchestrator:</strong> Parallel job submission (<code>concurrent.futures</code>), seed tracking, automatic pass/fail email/HTML summary.</li>
                    <li><strong>CSR / Register Generator:</strong> Reads YAML/JSON/Excel register spec → auto-generates Verilog AXI4-Lite CSR RTL, C header (<code>.h</code>), and UVM RAL model in sync.</li>
                    <li><strong>CDC / Lint / STA Diff Checker:</strong> Compares today’s report vs golden baseline to flag newly introduced regressions automatically in CI/CD.</li>
                  </ul>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'tcl',
        name: 'Tcl',
        code: 'TCL',
        category: 'EDA Tools & Scripting',
        level: '3 Chapters',
        accent: 'amber',
        description: 'The native scripting language of Synopsys DC/PT/VC SpyGlass, Vivado & Innovus: syntax, lists/dicts, procs, regex, collections & SDC.',
        chapters: [
          {
            id: 'tcl-ch1', title: 'Chapter 1: Core Tcl Syntax, Lists & Procs', estMin: 6,
            sections: [
              {
                id: 'tcl_syntax_expr', title: '1.1 Everything Is a String, $ Vars, [ ] & { }',
                html: `
                  <pre class="code-block">set freq_mhz 500
set period_ns [expr {1000.0 / $freq_mhz}]   ;# Always brace expr {}!
puts "Period = $period_ns ns"               ;# "..." substitutes $ and []
puts {Literal $freq_mhz [no subst]}         ;# {...} prevents substitution</pre>
                  <div class="callout tip"><div class="callout-title">Always Brace <code>expr {...}</code>!</div>Bracing prevents double-substitution bugs and lets Tcl bytecode-compile arithmetic for faster EDA runtime.</div>
                `
              },
              {
                id: 'tcl_lists_procs', title: '1.2 Lists, Arrays/Dicts, Loops & Procedures',
                html: `
                  <pre class="code-block">set clks [list clk_a clk_b clk_c]
lappend clks clk_d
puts "Count=[llength $clks], First=[lindex $clks 0]"

foreach c $clks {
  puts "Constraining $c"
}

proc calc_period {mhz} {
  return [expr {1000.0 / $mhz}]
}
puts [calc_period 250]   ;# 4.0</pre>
                `
              }
            ]
          },
          {
            id: 'tcl-ch2', title: 'Chapter 2: Regex, File I/O & Safe Error Handling', estMin: 6,
            sections: [
              {
                id: 'tcl_regex_file', title: '2.1 regexp, regsub, glob & File I/O',
                html: `
                  <pre class="code-block">set sv_files [glob -nocomplain rtl/*.sv]
set fp [open "run.log" r]
while {[gets $fp line] >= 0} {
  if {[regexp {ERROR\\s+(\\w+)} $line -> code]} {
    puts "Found error: $code"
  }
}
close $fp
regsub -all {old} $txt {new} txt_clean</pre>
                `
              },
              {
                id: 'tcl_error_catch', title: '2.2 catch / try & Argument Hygiene',
                html: `
                  <pre class="code-block">if {[catch {open "missing.sdc" r} err]} {
  puts "WARN: Could not open file ($err)"
}
# Variable scope inside proc: use "global" or "upvar" only when needed</pre>
                  <p>Use <code>info exists var</code> before reading optional variables in large shared EDA flow scripts.</p>
                `
              }
            ]
          },
          {
            id: 'tcl-ch3', title: 'Chapter 3: EDA Collections & SDC Constraints', estMin: 7,
            sections: [
              {
                id: 'tcl_eda_collections', title: '3.1 Synopsys / Vivado Collections (foreach_in_collection)',
                html: `
                  <pre class="code-block"># Standard EDA tool query commands (DC / PrimeTime / Vivado)
set in_ports  [get_ports * -filter "direction == in"]
set mem_cells [get_cells -hierarchical *sram*]

# Iterate EDA collections with foreach_in_collection (NOT plain foreach!)
foreach_in_collection p $in_ports {
  puts [get_object_name $p]
}</pre>
                  <div class="callout"><div class="callout-title">Top Tcl EDA Interview Question</div>Why use <code>foreach_in_collection</code> instead of <code>foreach</code>? Tool queries like <code>get_cells</code> return opaque <strong>collection handles</strong>, not plain Tcl lists!</div>
                `
              },
              {
                id: 'tcl_sdc_basics', title: '3.2 Essential SDC Constraints Written in Tcl',
                html: `
                  <pre class="code-block">create_clock -name clk_a -period 2.0 [get_ports clk_a]      ;# 500 MHz
create_generated_clock -name clk_div2 -source [get_ports clk_a] \\
  -divide_by 2 [get_pins u_div/Q]
set_clock_groups -asynchronous -group {clk_a} -group {clk_b}
set_max_delay -datapath_only 2.0 -from [get_clocks clk_a] -to [get_clocks clk_b]
set_false_path -from [get_ports scan_mode]</pre>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'sgdc-flow',
        name: 'SGDC Constraint File',
        code: 'SGDC',
        category: 'EDA Tools & Scripting',
        level: '3 Chapters',
        accent: 'rose',
        description: 'Complete SpyGlass / VC SpyGlass SGDC flow: clocks, resets, domains, abstract_port, quasi_static, case analysis, full template & triage.',
        chapters: [
          {
            id: 'sgdc-ch1', title: 'Chapter 1: SGDC Full Flow Architecture', estMin: 7,
            sections: [
              {
                id: 'sgdc_flow_svg', title: '1.1 End-to-End SGDC Sign-Off Flow Diagram',
                html: `
                  <div class="diagram-box">
                    <svg viewBox="0 0 760 156" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SGDC Constraint File Full Flow">
                      <defs>
                        <marker id="sgdcArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                          <path d="M 0 1 L 10 5 L 0 9 z" fill="#fb7185"/>
                        </marker>
                      </defs>
                      <rect x="6" y="6" width="748" height="144" rx="10" fill="rgba(15,23,42,0.45)" stroke="rgba(148,163,184,0.28)"/>
                      <text x="20" y="26" fill="#fb7185" font-size="11" font-family="monospace" font-weight="800">SpyGlass / VC SpyGlass — Complete SGDC Constraint File Sign-Off Flow</text>
                      <g font-family="monospace" font-size="9.4" text-anchor="middle" font-weight="700">
                        <rect x="18" y="48" width="102" height="58" rx="6" fill="rgba(56,189,248,0.14)" stroke="#38bdf8"/>
                        <text x="69" y="70" fill="#e2e8f0">1. RTL &amp; Libs</text>
                        <text x="69" y="84" fill="#38bdf8">filelist.f</text>
                        <text x="69" y="98" fill="#94a3b8" font-size="8.4">elaborate top</text>
                        <line x1="120" y1="77" x2="138" y2="77" stroke="#fb7185" stroke-width="1.8" marker-end="url(#sgdcArr)"/>

                        <rect x="142" y="48" width="114" height="58" rx="6" fill="rgba(251,191,36,0.16)" stroke="#fbbf24"/>
                        <text x="199" y="70" fill="#e2e8f0">2. SGDC Base</text>
                        <text x="199" y="84" fill="#fbbf24">clock / reset</text>
                        <text x="199" y="98" fill="#94a3b8" font-size="8.4">-domain / mode</text>
                        <line x1="256" y1="77" x2="274" y2="77" stroke="#fb7185" stroke-width="1.8" marker-end="url(#sgdcArr)"/>

                        <rect x="278" y="48" width="114" height="58" rx="6" fill="rgba(167,139,250,0.14)" stroke="#a78bfa"/>
                        <text x="335" y="70" fill="#e2e8f0">3. Black Boxes</text>
                        <text x="335" y="84" fill="#a78bfa">abstract_port</text>
                        <text x="335" y="98" fill="#94a3b8" font-size="8.4">quasi_static</text>
                        <line x1="392" y1="77" x2="410" y2="77" stroke="#fb7185" stroke-width="1.8" marker-end="url(#sgdcArr)"/>

                        <rect x="414" y="48" width="106" height="58" rx="6" fill="rgba(251,113,133,0.16)" stroke="#fb7185"/>
                        <text x="467" y="70" fill="#e2e8f0">4. Setup Check</text>
                        <text x="467" y="84" fill="#fb7185">cdc_setup_check</text>
                        <text x="467" y="98" fill="#94a3b8" font-size="8.4">0 missing clks!</text>
                        <line x1="520" y1="77" x2="538" y2="77" stroke="#fb7185" stroke-width="1.8" marker-end="url(#sgdcArr)"/>

                        <rect x="542" y="48" width="96" height="58" rx="6" fill="rgba(56,189,248,0.14)" stroke="#38bdf8"/>
                        <text x="590" y="70" fill="#e2e8f0">5. Structural</text>
                        <text x="590" y="84" fill="#38bdf8">+ RDC/Formal</text>
                        <text x="590" y="98" fill="#94a3b8" font-size="8.4">Fix RTL bugs</text>
                        <line x1="638" y1="77" x2="656" y2="77" stroke="#fb7185" stroke-width="1.8" marker-end="url(#sgdcArr)"/>

                        <rect x="660" y="48" width="82" height="58" rx="6" fill="rgba(52,211,153,0.18)" stroke="#34d399"/>
                        <text x="701" y="70" fill="#e2e8f0">6. Sign-Off</text>
                        <text x="701" y="84" fill="#34d399">Audited</text>
                        <text x="701" y="98" fill="#94a3b8" font-size="8.4">Waivers ✓</text>
                      </g>
                      <text x="380" y="132" fill="#94a3b8" font-size="9.4" font-family="monospace" text-anchor="middle">Rule #1: Never trust CDC violation counts until Stage 4 (Setup &amp; Constraints) is 100% clean!</text>
                    </svg>
                    <div class="diagram-caption">Figure E.1 — End-to-End SGDC Constraint Creation, Validation &amp; Sign-Off Flow</div>
                  </div>
                `
              },
              {
                id: 'sgdc_core_cmds', title: '1.2 Core SGDC Command Reference Table',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>SGDC Command</th><th>Purpose</th><th>Key Danger / Best Practice</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">current_design</td><td>Selects top-level module for constraints</td><td>Always first line in SGDC file!</td></tr>
                        <tr><td class="mono">clock</td><td>Defines clock pin, <code>-period</code>, <code>-domain</code>, <code>-tag</code></td><td>Never put unrelated async clocks in same <code>-domain</code>!</td></tr>
                        <tr><td class="mono">reset</td><td>Declares reset pin, polarity (<code>-value 0/1</code>), <code>-async</code></td><td>Match exact RTL polarity (active-low = <code>-value 0</code>)</td></tr>
                        <tr><td class="mono">set_case_analysis</td><td>Fixes mode/test pins (e.g., <code>scan_mode=0</code>)</td><td>Prevents fake DFT mux crossings during functional run</td></tr>
                        <tr><td class="mono">abstract_port</td><td>Assigns clock domain on black-box macro pins</td><td>Mandatory for SRAMs/PLLs/PHYs without RTL</td></tr>
                        <tr><td class="mono">quasi_static</td><td>Marks static boot-time config registers</td><td>NEVER apply to live toggling data/control!</td></tr>
                        <tr><td class="mono">qualifier</td><td>Declares custom enable/valid handshake qualifier</td><td>Verify qualifier itself is properly synchronized!</td></tr>
                        <tr><td class="mono">input / output</td><td>Constrains top-level IO port clock domains</td><td>Prevents false unsync alerts on primary IOs</td></tr>
                        <tr><td class="mono">waive</td><td>Suppresses reviewed non-bug alerts</td><td>Always narrow scope (rule + exact signal) + owner!</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          },
          {
            id: 'sgdc-ch2', title: 'Chapter 2: Clocks, Resets, Black Boxes & Modes', estMin: 7,
            sections: [
              {
                id: 'sgdc_clocks_resets', title: '2.1 Clock Domains, Generated Clocks & Resets',
                html: `
                  <ul>
                    <li><strong>Clock Domain Grouping (<code>-domain</code>):</strong> Put clocks with a guaranteed synchronous phase/edge relationship in the <strong>same</strong> domain (e.g., <code>d_core</code>). Put independent oscillators/PLLs in <strong>distinct</strong> domains (<code>d_axi</code> vs <code>d_pcie</code>).</li>
                    <li><strong>Active-Low vs Active-High Reset:</strong> Declare active-low <code>rst_n</code> with <code>-value 0</code> (asserted value) and active-high <code>rst</code> with <code>-value 1</code>; add <code>-async</code> for asynchronous clears.</li>
                    <li><strong>Why Domain Errors Are Fatal:</strong> Merging two truly async clocks into one <code>-domain</code> hides real metastability bugs silently (false clean!).</li>
                  </ul>
                `
              },
              {
                id: 'sgdc_bbox_modes_qs', title: '2.2 Black Boxes (abstract_port), Case Analysis & quasi_static',
                html: `
                  <ul>
                    <li><strong><code>abstract_port</code>:</strong> Tells the CDC engine which clock launches an output pin or samples an input pin of an unmodeled macro (SRAM, PLL, analog PHY). Without it, crossings stop blindly at the macro boundary or trigger bogus unconstrained alerts.</li>
                    <li><strong><code>set_case_analysis</code>:</strong> Run separate SGDC mode configs for <em>functional mode</em> (<code>scan_mode = 0</code>) vs <em>DFT scan mode</em> (<code>scan_mode = 1</code>) so test muxes don't pollute functional sign-off.</li>
                    <li><strong><code>quasi_static</code>:</strong> Safe <em>only</em> for CSR/mode bits programmed once before traffic starts and guaranteed stable while consumers run — formally prove or review every single waiver!</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'sgdc-ch3', title: 'Chapter 3: Full SGDC Template, Waivers & Debug', estMin: 8,
            sections: [
              {
                id: 'sgdc_full_template', title: '3.1 Complete Copy-Paste Production SGDC Template',
                html: `
                  <pre class="code-block"># ============================================================
# Top-Level SGDC Constraint File — Example SoC Block
# ============================================================
current_design soc_dma_top

# 1. Primary & Asynchronous Clocks
clock -name clk_sys  -domain D_SYS  -period 2.0  -tag SYS_CLK
clock -name clk_dma  -domain D_DMA  -period 4.0  -tag DMA_CLK
clock -name clk_apb  -domain D_APB  -period 10.0 -tag APB_CLK

# 2. Resets (match RTL polarity carefully!)
reset -name sys_rst_n -value 0 -async
reset -name dma_rst_n -value 0 -async
reset -name apb_rst_n -value 0

# 3. Functional Mode Setup (exclude DFT scan clock mux paths)
set_case_analysis -name scan_mode -value 0
set_case_analysis -name test_en   -value 0

# 4. Primary IO Port Domains
input  -name apb_paddr[*] -clock clk_apb
input  -name irq_dma_en   -clock clk_sys
output -name dma_done_irq -clock clk_dma

# 5. Black-Box Macro Pin Modeling (e.g., SRAM / PHY)
abstract_port -module sram_1p_1024x64 -ports dout[*] -clock clk_dma -direction output
abstract_port -module sram_1p_1024x64 -ports din[*]  -clock clk_dma -direction input

# 6. Quasi-Static Boot Configuration (reviewed & justified!)
quasi_static -name u_csr/cfg_burst_mode_q

# 7. Narrow, Auditable Waiver Example (NEVER blanket wildcard!)
# waive -rule Ac_unsync01 -msg "*u_dbg_led*" -comment "LED debug only; owner=rtl_team"</pre>
                `
              },
              {
                id: 'sgdc_debug_errors', title: '3.2 Top 6 SGDC Mistakes & How to Fix Them',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>SGDC Mistake</th><th>Symptom in Tool</th><th>Correct Fix</th></tr></thead>
                      <tbody>
                        <tr><td>Missing <code>clock</code> definition</td><td>Hundreds of unconstrained / dead-end flop alerts</td><td>Define every primary &amp; generated clock (check <code>setup_check</code>)</td></tr>
                        <tr><td>Async clocks in same <code>-domain</code></td><td><strong>False clean!</strong> Real CDC bugs hidden</td><td>Put independent clocks in distinct <code>-domain</code> names</td></tr>
                        <tr><td>Wrong reset <code>-value</code> polarity</td><td>Inverted RDC / reset-deassertion analysis</td><td>Active-low <code>rst_n</code> → <code>-value 0</code>; active-high → <code>-value 1</code></td></tr>
                        <tr><td>Missing <code>abstract_port</code> on macro</td><td>Unknown clock domain at SRAM/PLL pins</td><td>Model every boundary pin direction &amp; clock</td></tr>
                        <tr><td>Abusing <code>quasi_static</code></td><td>Masks real metastability on live buses</td><td>Use 2-FF, DMUX, or Async FIFO for toggling signals</td></tr>
                        <tr><td>Blanket module-level <code>waive</code></td><td>Hides future bugs added inside same module</td><td>Scope waivers narrowly to exact rule + signal + owner</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          }
        ]
      },
      {
        id: 'makefile',
        name: 'Makefile',
        code: 'MAKE',
        category: 'EDA Tools & Scripting',
        level: '3 Chapters',
        accent: 'amber',
        description: 'GNU Make automation for ASIC/FPGA/DV flows: targets, TAB rules, .PHONY, variables, automatic vars, pattern rules, VLSI template & debug.',
        chapters: [
          {
            id: 'make-ch1', title: 'Chapter 1: Rules, .PHONY & Variables', estMin: 6,
            sections: [
              {
                id: 'make_targets_deps', title: '1.1 Targets, Prerequisites, TAB Rule & .PHONY',
                html: `
                  <pre class="code-block">.PHONY: all lint cdc sim clean

all: lint cdc sim

sim: build/simv
	./build/simv +ntb_random_seed=\$(SEED)

build/simv: rtl/top.sv tb/tb_top.sv
	vcs -sverilog \$^ -o \$@

clean:
	rm -rf build/ *.log</pre>
                  <ul>
                    <li><strong>Mandatory TAB Rule:</strong> Every recipe command line <em>must</em> start with a literal <strong>TAB</strong> character (not spaces!), or Make aborts with <code>missing separator</code>.</li>
                    <li><strong>Incremental Builds:</strong> Make compares file timestamps — it rebuilds a target only when a prerequisite is newer than the target (or the target doesn't exist).</li>
                    <li><strong><code>.PHONY</code>:</strong> Tells Make targets like <code>clean</code>, <code>sim</code>, and <code>lint</code> are action names, not real files on disk (otherwise a file named <code>clean</code> stops <code>make clean</code> from running!).</li>
                  </ul>
                `
              },
              {
                id: 'make_vars_assign', title: '1.2 Assignment Operators (=, :=, ?=, +=) & Automatic Vars',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Syntax</th><th>Meaning</th><th>Best Use Case in EDA Makefiles</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">VAR = val</td><td>Recursive (lazy) expansion</td><td>Evaluated every time used (careful w/ <code>\$(shell)</code>!)</td></tr>
                        <tr><td class="mono">VAR := val</td><td>Simple (immediate) expansion</td><td>Evaluated once at parse time — faster &amp; predictable</td></tr>
                        <tr><td class="mono">VAR ?= val</td><td>Assign only if unset</td><td><code>TOP ?= soc_top</code>, <code>SEED ?= 1</code> (CLI overridable!)</td></tr>
                        <tr><td class="mono">VAR += val</td><td>Append to variable</td><td>Accumulate tool flags (<code>VCS_OPTS += -debug_all</code>)</td></tr>
                        <tr><td class="mono">\$@</td><td>Current target name</td><td>Output binary/report path (<code>-o \$@</code>)</td></tr>
                        <tr><td class="mono">\$&lt;</td><td>First prerequisite only</td><td>Pattern rules (<code>%.o: %.c</code>)</td></tr>
                        <tr><td class="mono">\$^</td><td>All prerequisites (deduped)</td><td>Link/compile all listed RTL/TB files</td></tr>
                        <tr><td class="mono">\$\$var</td><td>Escaped bash variable</td><td>Use <code>\$\$</code> for shell loop vars inside recipes!</td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          },
          {
            id: 'make-ch2', title: 'Chapter 2: Pattern Rules, Functions & Flags', estMin: 6,
            sections: [
              {
                id: 'make_patterns_funcs', title: '2.1 Pattern Rules, Built-In Functions & Conditionals',
                html: `
                  <pre class="code-block">RTL_SRCS := \$(wildcard rtl/*.sv)
LOGS     := \$(patsubst rtl/%.sv,logs/%.log,\$(RTL_SRCS))
WAVES    ?= 0

ifeq (\$(WAVES),1)
  SIM_FLAGS += +fsdb_dump
endif

# Generic pattern rule (% acts as stem wildcard)
logs/%.log: rtl/%.sv
	@mkdir -p logs
	@echo "[RUN] Compiling \$&lt; -> \$@"
	-some_checker \$&lt; > \$@</pre>
                  <ul>
                    <li><strong><code>@</code> prefix:</strong> Silences echoing the command itself before running it.</li>
                    <li><strong><code>-</code> prefix:</strong> Tells Make to ignore a non-zero exit code and keep executing later recipe lines.</li>
                    <li><strong><code>\$(wildcard ...)</code> / <code>\$(patsubst ...)</code> / <code>\$(filter ...)</code>:</strong> Build clean file lists dynamically without hardcoding every module.</li>
                  </ul>
                `
              }
            ]
          },
          {
            id: 'make-ch3', title: 'Chapter 3: Production VLSI Makefile & Debug', estMin: 6,
            sections: [
              {
                id: 'make_vlsi_template', title: '3.1 Complete Copy-Paste ASIC / DV Flow Makefile',
                html: `
                  <pre class="code-block">TOP  ?= axi_dma_top
SEED ?= 1
DIR  := out/\$(TOP)

.PHONY: all lint cdc sim sta clean help

all: lint cdc sim ## Run full pre-synth sign-off flow

lint: ## Run RTL lint check
	@mkdir -p \$(DIR)/lint
	@echo "[LINT] Running lint on \$(TOP)..."

cdc: ## Run VC SpyGlass CDC with SGDC constraints
	@mkdir -p \$(DIR)/cdc
	@echo "[CDC] Running CDC on \$(TOP) w/ sgdc/\$(TOP).sgdc..."

sim: ## Run simulation (override: make sim SEED=42)
	@mkdir -p \$(DIR)/sim
	@echo "[SIM] Running \$(TOP) seed=\$(SEED)..."

sta: ## Run Static Timing Analysis
	@echo "[STA] Running PrimeTime on \$(TOP)..."

clean: ## Remove generated outputs
	rm -rf out/

help: ## Show available Make targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' \$(MAKEFILE_LIST) | awk 'BEGIN {FS=":.*?## "}; {printf "  %-10s %s\\n", \$\$1, \$\$2}'</pre>
                `
              },
              {
                id: 'make_debug_tips', title: '3.2 Top Makefile Debug Flags & Common Mistakes',
                html: `
                  <div class="signal-table-wrap">
                    <table class="signal-table">
                      <thead><tr><th>Flag / Error</th><th>Meaning / Root Cause</th><th>Fix / Usage</th></tr></thead>
                      <tbody>
                        <tr><td class="mono">make -n</td><td>Dry run — prints commands without executing</td><td>Always preview risky <code>clean</code> or flow changes!</td></tr>
                        <tr><td class="mono">make -j4</td><td>Run up to 4 independent targets in parallel</td><td>Speeds up regressions &amp; multi-block lint/compile</td></tr>
                        <tr><td class="mono">make -B</td><td>Force unconditional rebuild of all targets</td><td>Useful when tool version or env changed</td></tr>
                        <tr><td class="mono">missing separator</td><td>Spaces used instead of literal TAB in recipe</td><td>Replace leading spaces with a real TAB character</td></tr>
                        <tr><td class="mono">Nothing to be done</td><td>File exists with same name as target</td><td>Add target to <code>.PHONY:</code></td></tr>
                        <tr><td class="mono">Empty bash loop var</td><td>Wrote <code>\$i</code> instead of <code>\$\$i</code> inside recipe</td><td>Escape shell variables with double dollar <code>\$\$</code></td></tr>
                      </tbody>
                    </table>
                  </div>
                `
              }
            ]
          }
        ]
      }
    ];

    function findProtocol(id) { return PROTOCOLS.find((p) => p.id === id) || PROTOCOLS[0]; }
    function findChapter(protoId, chId) {
      const p = findProtocol(protoId);
      return p.chapters.find((c) => c.id === chId) || p.chapters[0];
    }
    function totalChapters() { return PROTOCOLS.reduce((sum, p) => sum + p.chapters.length, 0); }

    return { CATEGORIES, PROTOCOLS, findProtocol, findChapter, totalChapters };
  })();

