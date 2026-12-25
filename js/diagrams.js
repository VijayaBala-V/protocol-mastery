window.PM = window.PM || {};
  PM.Diagrams = (function () {
    function axiChannels() {
      return `
        <svg viewBox="0 0 740 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="AMBA AXI4 5-Channel Architecture">
          <defs>
            <marker id="arrB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/>
            </marker>
            <marker id="arrG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 1 L10 5 L0 9 z" fill="#34d399"/>
            </marker>
          </defs>
          <rect x="20" y="20" width="160" height="210" rx="14" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" stroke-width="2"/>
          <text x="100" y="116" fill="currentColor" font-size="16" font-weight="800" text-anchor="middle">AXI4</text>
          <text x="100" y="138" fill="currentColor" font-size="14" font-weight="700" text-anchor="middle">MANAGER</text>
          <text x="100" y="158" fill="#6e83a6" font-size="11" font-family="monospace" text-anchor="middle">(Master)</text>

          <rect x="560" y="20" width="160" height="210" rx="14" fill="rgba(52,211,153,0.12)" stroke="#34d399" stroke-width="2"/>
          <text x="640" y="116" fill="currentColor" font-size="16" font-weight="800" text-anchor="middle">AXI4</text>
          <text x="640" y="138" fill="currentColor" font-size="14" font-weight="700" text-anchor="middle">SUBORDINATE</text>
          <text x="640" y="158" fill="#6e83a6" font-size="11" font-family="monospace" text-anchor="middle">(Slave)</text>

          <!-- AW -->
          <line x1="184" y1="48" x2="554" y2="48" stroke="#38bdf8" stroke-width="2.5" marker-end="url(#arrB)"/>
          <text x="370" y="40" fill="#38bdf8" font-size="12" font-family="monospace" font-weight="700" text-anchor="middle">AW: Write Address (AWADDR, AWLEN, AWBURST, AWVALID/AWREADY)</text>
          <!-- W -->
          <line x1="184" y1="90" x2="554" y2="90" stroke="#38bdf8" stroke-width="2.5" marker-end="url(#arrB)"/>
          <text x="370" y="82" fill="#38bdf8" font-size="12" font-family="monospace" font-weight="700" text-anchor="middle">W: Write Data (WDATA, WSTRB, WLAST, WVALID/WREADY)</text>
          <!-- B -->
          <line x1="556" y1="132" x2="186" y2="132" stroke="#34d399" stroke-width="2.5" marker-end="url(#arrG)"/>
          <text x="370" y="124" fill="#34d399" font-size="12" font-family="monospace" font-weight="700" text-anchor="middle">B: Write Response (BID, BRESP, BVALID/BREADY)</text>
          <!-- AR -->
          <line x1="184" y1="176" x2="554" y2="176" stroke="#38bdf8" stroke-width="2.5" marker-end="url(#arrB)"/>
          <text x="370" y="168" fill="#38bdf8" font-size="12" font-family="monospace" font-weight="700" text-anchor="middle">AR: Read Address (ARADDR, ARLEN, ARSIZE, ARVALID/ARREADY)</text>
          <!-- R -->
          <line x1="556" y1="216" x2="186" y2="216" stroke="#34d399" stroke-width="2.5" marker-end="url(#arrG)"/>
          <text x="370" y="208" fill="#34d399" font-size="12" font-family="monospace" font-weight="700" text-anchor="middle">R: Read Data + Resp (RID, RDATA, RRESP, RLAST, RVALID/RREADY)</text>
        </svg>
      `;
    }

    function axiHandshakeWave() {
      return `
        <svg viewBox="0 0 740 210" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="AXI VALID READY Handshake Timing Diagram">
          <!-- Vertical grid -->
          <g stroke="rgba(148,163,184,0.2)" stroke-dasharray="4 4">
            <line x1="140" y1="18" x2="140" y2="195"/><line x1="250" y1="18" x2="250" y2="195"/>
            <line x1="360" y1="18" x2="360" y2="195"/><line x1="470" y1="18" x2="470" y2="195"/>
            <line x1="580" y1="18" x2="580" y2="195"/><line x1="690" y1="18" x2="690" y2="195"/>
          </g>
          <!-- Labels -->
          <text x="16" y="42" fill="currentColor" font-size="12" font-family="monospace" font-weight="700">ACLK</text>
          <text x="16" y="88" fill="#38bdf8" font-size="12" font-family="monospace" font-weight="700">VALID</text>
          <text x="16" y="132" fill="#34d399" font-size="12" font-family="monospace" font-weight="700">READY</text>
          <text x="16" y="176" fill="#fbbf24" font-size="12" font-family="monospace" font-weight="700">DATA</text>

          <!-- ACLK -->
          <polyline fill="none" stroke="currentColor" stroke-width="2"
            points="90,48 140,48 140,24 195,24 195,48 250,48 250,24 305,24 305,48 360,48 360,24 415,24 415,48 470,48 470,24 525,24 525,48 580,48 580,24 635,24 635,48 690,48 690,24 720,24"/>

          <!-- VALID -->
          <polyline fill="none" stroke="#38bdf8" stroke-width="2.5"
            points="90,94 140,94 140,70 470,70 470,94 580,94 580,70 690,70 690,94 720,94"/>

          <!-- READY -->
          <polyline fill="none" stroke="#34d399" stroke-width="2.5"
            points="90,138 250,138 250,114 360,114 360,138 580,138 580,114 720,114"/>

          <!-- DATA boxes -->
          <rect x="140" y="158" width="220" height="26" rx="5" fill="rgba(251,191,36,0.16)" stroke="#fbbf24" stroke-width="1.8"/>
          <text x="250" y="175" fill="#fbbf24" font-size="11" font-family="monospace" font-weight="700" text-anchor="middle">D0 (WAIT → XFER @ T2)</text>
          <rect x="360" y="158" width="110" height="26" rx="5" fill="rgba(251,191,36,0.10)" stroke="#fbbf24" stroke-width="1.4" stroke-dasharray="4 2"/>
          <text x="415" y="175" fill="#fbbf24" font-size="11" font-family="monospace" text-anchor="middle">D1 wait</text>
          <rect x="580" y="158" width="110" height="26" rx="5" fill="rgba(52,211,153,0.18)" stroke="#34d399" stroke-width="1.8"/>
          <text x="635" y="175" fill="#34d399" font-size="11" font-family="monospace" font-weight="700" text-anchor="middle">D1 XFER @ T5</text>

          <!-- Transfer markers -->
          <circle cx="360" cy="70" r="4" fill="#34d399"/><circle cx="360" cy="114" r="4" fill="#34d399"/>
          <text x="360" y="14" fill="#34d399" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">Beat 0 ✓</text>
          <circle cx="690" cy="70" r="4" fill="#34d399"/><circle cx="690" cy="114" r="4" fill="#34d399"/>
          <text x="690" y="14" fill="#34d399" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">Beat 1 ✓</text>
          <text x="140" y="206" fill="#6e83a6" font-size="10" font-family="monospace" text-anchor="middle">T1</text>
          <text x="250" y="206" fill="#6e83a6" font-size="10" font-family="monospace" text-anchor="middle">T2</text>
          <text x="360" y="206" fill="#6e83a6" font-size="10" font-family="monospace" text-anchor="middle">T3</text>
          <text x="470" y="206" fill="#6e83a6" font-size="10" font-family="monospace" text-anchor="middle">T4</text>
          <text x="580" y="206" fill="#6e83a6" font-size="10" font-family="monospace" text-anchor="middle">T5</text>
          <text x="690" y="206" fill="#6e83a6" font-size="10" font-family="monospace" text-anchor="middle">T6</text>
        </svg>
      `;
    }

    function cdcTwoFF() {
      return `
        <svg viewBox="0 0 720 140" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Two-Flip-Flop CDC Synchronizer">
          <rect x="20" y="34" width="110" height="60" rx="10" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" stroke-width="2"/>
          <text x="75" y="60" fill="currentColor" font-size="12" font-weight="700" text-anchor="middle">Source FF</text>
          <text x="75" y="78" fill="#38bdf8" font-size="10" font-family="monospace" text-anchor="middle">clk_src</text>

          <line x1="130" y1="64" x2="260" y2="64" stroke="#fb7185" stroke-width="2.5"/>
          <text x="195" y="54" fill="#fb7185" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">async crossing</text>

          <rect x="260" y="18" width="420" height="104" rx="14" fill="rgba(52,211,153,0.06)" stroke="#34d399" stroke-width="1.5" stroke-dasharray="6 4"/>
          <text x="470" y="34" fill="#34d399" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">Destination Domain (clk_dst) — ASYNC_REG = TRUE</text>

          <rect x="290" y="44" width="120" height="58" rx="10" fill="rgba(52,211,153,0.15)" stroke="#34d399" stroke-width="2"/>
          <text x="350" y="70" fill="currentColor" font-size="12" font-weight="700" text-anchor="middle">Sync FF1</text>
          <text x="350" y="88" fill="#fbbf24" font-size="10" font-family="monospace" text-anchor="middle">settle window</text>

          <line x1="410" y1="73" x2="490" y2="73" stroke="#34d399" stroke-width="2.5"/>
          <rect x="490" y="44" width="120" height="58" rx="10" fill="rgba(52,211,153,0.15)" stroke="#34d399" stroke-width="2"/>
          <text x="550" y="70" fill="currentColor" font-size="12" font-weight="700" text-anchor="middle">Sync FF2</text>
          <text x="550" y="88" fill="#34d399" font-size="10" font-family="monospace" text-anchor="middle">clean output</text>

          <line x1="610" y1="73" x2="700" y2="73" stroke="#34d399" stroke-width="2.5"/>
          <text x="692" y="64" fill="currentColor" font-size="10" font-family="monospace" text-anchor="end">dst_q</text>
        </svg>
      `;
    }

    function asyncFifo() {
      return `
        <svg viewBox="0 0 740 165" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Asynchronous FIFO with Gray-Code Pointers">
          <rect x="20" y="20" width="165" height="125" rx="12" fill="rgba(56,189,248,0.11)" stroke="#38bdf8" stroke-width="2"/>
          <text x="102" y="54" fill="currentColor" font-size="13" font-weight="800" text-anchor="middle">Write Domain</text>
          <text x="102" y="75" fill="#38bdf8" font-size="11" font-family="monospace" text-anchor="middle">wr_clk / wr_en</text>
          <text x="102" y="96" fill="currentColor" font-size="11" font-family="monospace" text-anchor="middle">bin → gray(wr_ptr)</text>
          <text x="102" y="122" fill="#fb7185" font-size="11" font-family="monospace" font-weight="700" text-anchor="middle">full flag logic</text>

          <rect x="265" y="20" width="210" height="72" rx="12" fill="rgba(167,139,250,0.12)" stroke="#a78bfa" stroke-width="2"/>
          <text x="370" y="52" fill="currentColor" font-size="13" font-weight="800" text-anchor="middle">Dual-Port Memory</text>
          <text x="370" y="72" fill="#a78bfa" font-size="11" font-family="monospace" text-anchor="middle">Depth = 2^N words</text>

          <rect x="265" y="106" width="210" height="39" rx="9" fill="rgba(251,191,36,0.12)" stroke="#fbbf24" stroke-width="1.5"/>
          <text x="370" y="130" fill="#fbbf24" font-size="11" font-family="monospace" font-weight="700" text-anchor="middle">2-FF Sync (Gray Pointers)</text>

          <rect x="555" y="20" width="165" height="125" rx="12" fill="rgba(52,211,153,0.11)" stroke="#34d399" stroke-width="2"/>
          <text x="637" y="54" fill="currentColor" font-size="13" font-weight="800" text-anchor="middle">Read Domain</text>
          <text x="637" y="75" fill="#34d399" font-size="11" font-family="monospace" text-anchor="middle">rd_clk / rd_en</text>
          <text x="637" y="96" fill="currentColor" font-size="11" font-family="monospace" text-anchor="middle">bin → gray(rd_ptr)</text>
          <text x="637" y="122" fill="#34d399" font-size="11" font-family="monospace" font-weight="700" text-anchor="middle">empty flag logic</text>

          <line x1="185" y1="56" x2="265" y2="56" stroke="#38bdf8" stroke-width="2"/>
          <line x1="475" y1="56" x2="555" y2="56" stroke="#34d399" stroke-width="2"/>
          <line x1="185" y1="125" x2="265" y2="125" stroke="#fbbf24" stroke-width="2"/>
          <line x1="475" y1="125" x2="555" y2="125" stroke="#fbbf24" stroke-width="2"/>
        </svg>
      `;
    }

    function pcieStack() {
      return `
        <svg viewBox="0 0 640 160" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="PCIe Layered Protocol Stack">
          <rect x="80" y="12" width="480" height="40" rx="8" fill="rgba(167,139,250,0.16)" stroke="#a78bfa" stroke-width="2"/>
          <text x="320" y="37" fill="currentColor" font-size="13" font-weight="700" text-anchor="middle">Transaction Layer (TLP) — Memory / IO / Config / Messages</text>
          <rect x="80" y="60" width="480" height="40" rx="8" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" stroke-width="2"/>
          <text x="320" y="85" fill="currentColor" font-size="13" font-weight="700" text-anchor="middle">Data Link Layer (DLLP) — Seq#, LCRC, ACK/NAK, Flow Credits</text>
          <rect x="80" y="108" width="480" height="40" rx="8" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-width="2"/>
          <text x="320" y="133" fill="currentColor" font-size="13" font-weight="700" text-anchor="middle">Physical Layer (PHY) — LTSSM, Scrambling, 128b/130b or PAM4, SerDes</text>
        </svg>
      `;
    }

    function ufsStack() {
      return `
        <svg viewBox="0 0 640 160" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UFS UniPro M-PHY Stack">
          <rect x="80" y="12" width="480" height="38" rx="8" fill="rgba(251,191,36,0.16)" stroke="#fbbf24" stroke-width="2"/>
          <text x="320" y="36" fill="currentColor" font-size="13" font-weight="700" text-anchor="middle">UFS Application Layer (UCS / SCSI Commands / UPIU Packets)</text>
          <rect x="80" y="59" width="480" height="38" rx="8" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" stroke-width="2"/>
          <text x="320" y="83" fill="currentColor" font-size="13" font-weight="700" text-anchor="middle">MIPI UniPro (L4 Transport · L3 Network · L2 Data Link · L1.5 Adapter)</text>
          <rect x="80" y="106" width="480" height="38" rx="8" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-width="2"/>
          <text x="320" y="130" fill="currentColor" font-size="13" font-weight="700" text-anchor="middle">MIPI M-PHY (High-Speed HS-G1..G5 Serial + Low-Power PWM Gears)</text>
        </svg>
      `;
    }

    function cdcPulseToggle() {
      return `
        <svg viewBox="0 0 740 165" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Toggle Pulse Synchronizer Fast to Slow Clock Domain">
          <defs>
            <marker id="arrTglG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#34d399"/></marker>
            <marker id="arrTglB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker>
          </defs>
          <rect x="16" y="16" width="215" height="132" rx="12" fill="rgba(56,189,248,0.07)" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="6 4"/>
          <text x="123" y="34" fill="#38bdf8" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">FAST DOMAIN (clk_fast)</text>
          <line x1="28" y1="84" x2="72" y2="84" stroke="#38bdf8" stroke-width="2" marker-end="url(#arrTglB)"/>
          <text x="32" y="74" fill="#38bdf8" font-size="9.5" font-family="monospace">pulse_in</text>
          <rect x="74" y="54" width="60" height="58" rx="8" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" stroke-width="2"/>
          <text x="104" y="80" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">XOR</text>
          <text x="104" y="96" fill="#38bdf8" font-size="9" font-family="monospace" text-anchor="middle">tog^p</text>
          <line x1="134" y1="84" x2="152" y2="84" stroke="#38bdf8" stroke-width="2" marker-end="url(#arrTglB)"/>
          <rect x="154" y="54" width="62" height="58" rx="8" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" stroke-width="2"/>
          <text x="185" y="80" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">T-FF</text>
          <text x="185" y="96" fill="#38bdf8" font-size="9" font-family="monospace" text-anchor="middle">tog_q</text>
          <path d="M216,84 L224,84 L224,132 L104,132 L104,114" fill="none" stroke="#38bdf8" stroke-width="1.6" marker-end="url(#arrTglB)"/>

          <line x1="216" y1="84" x2="294" y2="84" stroke="#fbbf24" stroke-width="2.5" marker-end="url(#arrTglG)"/>
          <text x="255" y="72" fill="#fbbf24" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">level toggle</text>

          <rect x="278" y="16" width="446" height="132" rx="12" fill="rgba(52,211,153,0.07)" stroke="#34d399" stroke-width="1.5" stroke-dasharray="6 4"/>
          <text x="501" y="34" fill="#34d399" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">SLOW DOMAIN (clk_slow) — 2-FF Sync + Edge Detect</text>
          <rect x="296" y="54" width="76" height="58" rx="8" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-width="2"/>
          <text x="334" y="80" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">FF1</text>
          <text x="334" y="96" fill="#fbbf24" font-size="9" font-family="monospace" text-anchor="middle">sync_q[0]</text>
          <line x1="372" y1="84" x2="398" y2="84" stroke="#34d399" stroke-width="2" marker-end="url(#arrTglG)"/>
          <rect x="400" y="54" width="76" height="58" rx="8" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-width="2"/>
          <text x="438" y="80" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">FF2</text>
          <text x="438" y="96" fill="#34d399" font-size="9" font-family="monospace" text-anchor="middle">sync_q[1]</text>
          <line x1="476" y1="84" x2="504" y2="84" stroke="#34d399" stroke-width="2" marker-end="url(#arrTglG)"/>
          <rect x="506" y="54" width="76" height="58" rx="8" fill="rgba(52,211,153,0.14)" stroke="#34d399" stroke-width="2"/>
          <text x="544" y="80" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">FF3</text>
          <text x="544" y="96" fill="#34d399" font-size="9" font-family="monospace" text-anchor="middle">sync_q[2]</text>
          <path d="M490,84 L490,126 L632,126 L632,110" fill="none" stroke="#34d399" stroke-width="1.8" marker-end="url(#arrTglG)"/>
          <line x1="582" y1="84" x2="606" y2="84" stroke="#34d399" stroke-width="2" marker-end="url(#arrTglG)"/>
          <rect x="608" y="58" width="54" height="50" rx="8" fill="rgba(167,139,250,0.18)" stroke="#a78bfa" stroke-width="2"/>
          <text x="635" y="87" fill="#a78bfa" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">XOR</text>
          <line x1="662" y1="84" x2="714" y2="84" stroke="#34d399" stroke-width="2.4" marker-end="url(#arrTglG)"/>
          <text x="690" y="72" fill="#34d399" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">pulse_out</text>
        </svg>
      `;
    }

    function cdcHandshakeReqAck() {
      return `
        <svg viewBox="0 0 740 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Closed-Loop Handshake CDC Architecture">
          <defs>
            <marker id="arrHsB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker>
            <marker id="arrHsG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#34d399"/></marker>
            <marker id="arrHsA" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#fbbf24"/></marker>
          </defs>
          <rect x="18" y="18" width="210" height="154" rx="12" fill="rgba(56,189,248,0.08)" stroke="#38bdf8" stroke-width="1.8"/>
          <text x="123" y="38" fill="#38bdf8" font-size="11" font-family="monospace" font-weight="800" text-anchor="middle">SOURCE DOMAIN (clk_src)</text>
          <rect x="38" y="52" width="170" height="36" rx="7" fill="rgba(251,191,36,0.14)" stroke="#fbbf24" stroke-width="1.6"/>
          <text x="123" y="74" fill="currentColor" font-size="10.5" font-family="monospace" font-weight="700" text-anchor="middle">data_hold_q [W-1:0]</text>
          <rect x="38" y="98" width="170" height="28" rx="6" fill="rgba(56,189,248,0.15)" stroke="#38bdf8" stroke-width="1.5"/>
          <text x="123" y="116" fill="currentColor" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">req_src_q (FSM)</text>
          <rect x="38" y="134" width="170" height="28" rx="6" fill="rgba(52,211,153,0.14)" stroke="#34d399" stroke-width="1.5"/>
          <text x="123" y="152" fill="#34d399" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">2-FF Sync (ack_sync)</text>

          <rect x="512" y="18" width="210" height="154" rx="12" fill="rgba(52,211,153,0.08)" stroke="#34d399" stroke-width="1.8"/>
          <text x="617" y="38" fill="#34d399" font-size="11" font-family="monospace" font-weight="800" text-anchor="middle">DEST DOMAIN (clk_dst)</text>
          <rect x="532" y="52" width="170" height="36" rx="7" fill="rgba(251,191,36,0.14)" stroke="#fbbf24" stroke-width="1.6"/>
          <text x="617" y="74" fill="currentColor" font-size="10.5" font-family="monospace" font-weight="700" text-anchor="middle">dst_capture_q [W-1:0]</text>
          <rect x="532" y="98" width="170" height="28" rx="6" fill="rgba(56,189,248,0.15)" stroke="#38bdf8" stroke-width="1.5"/>
          <text x="617" y="116" fill="#38bdf8" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">2-FF Sync (req_sync)</text>
          <rect x="532" y="134" width="170" height="28" rx="6" fill="rgba(52,211,153,0.15)" stroke="#34d399" stroke-width="1.5"/>
          <text x="617" y="152" fill="currentColor" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">ack_dst_q</text>

          <line x1="208" y1="70" x2="530" y2="70" stroke="#fbbf24" stroke-width="3" marker-end="url(#arrHsA)"/>
          <text x="370" y="61" fill="#fbbf24" font-size="10" font-family="monospace" font-weight="800" text-anchor="middle">data_bus (held stable until ack!)</text>
          <line x1="208" y1="112" x2="530" y2="112" stroke="#38bdf8" stroke-width="2.4" marker-end="url(#arrHsB)"/>
          <text x="370" y="104" fill="#38bdf8" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">1) req (single-bit control) →</text>
          <line x1="532" y1="148" x2="210" y2="148" stroke="#34d399" stroke-width="2.4" marker-end="url(#arrHsG)"/>
          <text x="370" y="166" fill="#34d399" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">← 2) ack (release &amp; load next word)</text>
        </svg>
      `;
    }

    function cdcGrayPointerSync() {
      return `
        <svg viewBox="0 0 740 165" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Binary to Gray Code Pointer Synchronization">
          <defs>
            <marker id="arrGrG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#34d399"/></marker>
          </defs>
          <rect x="16" y="18" width="290" height="128" rx="12" fill="rgba(56,189,248,0.08)" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="6 4"/>
          <text x="161" y="36" fill="#38bdf8" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">LAUNCH DOMAIN (wr_clk)</text>
          <rect x="34" y="54" width="94" height="58" rx="8" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" stroke-width="2"/>
          <text x="81" y="79" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">Bin Ptr</text>
          <text x="81" y="96" fill="#38bdf8" font-size="9" font-family="monospace" text-anchor="middle">wr_bin[N:0]</text>
          <line x1="128" y1="83" x2="156" y2="83" stroke="#34d399" stroke-width="2" marker-end="url(#arrGrG)"/>
          <rect x="158" y="54" width="128" height="58" rx="8" fill="rgba(167,139,250,0.16)" stroke="#a78bfa" stroke-width="2"/>
          <text x="222" y="78" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">bin ^ (bin&gt;&gt;1)</text>
          <text x="222" y="96" fill="#a78bfa" font-size="9" font-family="monospace" text-anchor="middle">Registered wr_gray_q</text>

          <line x1="286" y1="83" x2="404" y2="83" stroke="#fbbf24" stroke-width="3" marker-end="url(#arrGrG)"/>
          <text x="345" y="67" fill="#fbbf24" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">Δ = 1 bit max</text>
          <text x="345" y="102" fill="#94a3b8" font-size="8.5" font-family="monospace" text-anchor="middle">skew &lt; 1 src clk</text>

          <rect x="386" y="18" width="338" height="128" rx="12" fill="rgba(52,211,153,0.08)" stroke="#34d399" stroke-width="1.5" stroke-dasharray="6 4"/>
          <text x="555" y="36" fill="#34d399" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">CAPTURE DOMAIN (rd_clk)</text>
          <rect x="406" y="54" width="84" height="58" rx="8" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-width="2"/>
          <text x="448" y="80" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">Sync FF1</text>
          <text x="448" y="96" fill="#fbbf24" font-size="9" font-family="monospace" text-anchor="middle">[N:0]</text>
          <line x1="490" y1="83" x2="516" y2="83" stroke="#34d399" stroke-width="2" marker-end="url(#arrGrG)"/>
          <rect x="518" y="54" width="84" height="58" rx="8" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-width="2"/>
          <text x="560" y="80" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">Sync FF2</text>
          <text x="560" y="96" fill="#34d399" font-size="9" font-family="monospace" text-anchor="middle">wr_gray_s2</text>
          <line x1="602" y1="83" x2="626" y2="83" stroke="#34d399" stroke-width="2" marker-end="url(#arrGrG)"/>
          <rect x="628" y="54" width="80" height="58" rx="8" fill="rgba(52,211,153,0.12)" stroke="#34d399" stroke-width="2"/>
          <text x="668" y="80" fill="currentColor" font-size="10.5" font-weight="800" text-anchor="middle">Empty</text>
          <text x="668" y="96" fill="#34d399" font-size="9" font-family="monospace" text-anchor="middle">Compare</text>
        </svg>
      `;
    }

    function ramSinglePort() {
      return `
        <svg viewBox="0 0 740 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Single-Port Synchronous RAM Block Diagram">
          <defs>
            <marker id="arrRamB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker>
            <marker id="arrRamG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#34d399"/></marker>
          </defs>
          <rect x="240" y="20" width="260" height="150" rx="14" fill="rgba(167,139,250,0.12)" stroke="#a78bfa" stroke-width="2"/>
          <text x="370" y="52" fill="currentColor" font-size="14" font-weight="800" text-anchor="middle">SINGLE-PORT RAM</text>
          <text x="370" y="72" fill="#a78bfa" font-size="11" font-family="monospace" text-anchor="middle">mem [DEPTH-1:0] × DATA_W</text>
          <rect x="270" y="88" width="200" height="32" rx="6" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" stroke-width="1.3"/>
          <text x="370" y="108" fill="#38bdf8" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">Shared Address Decoder (2^AW)</text>
          <rect x="270" y="128" width="200" height="28" rx="6" fill="rgba(251,191,36,0.12)" stroke="#fbbf24" stroke-width="1.3"/>
          <text x="370" y="146" fill="#fbbf24" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">Byte-Lane Write Mask (BE)</text>

          <line x1="90" y1="45" x2="238" y2="45" stroke="#38bdf8" stroke-width="2.2" marker-end="url(#arrRamB)"/>
          <text x="82" y="49" fill="#38bdf8" font-size="10.5" font-family="monospace" font-weight="700" text-anchor="end">clk</text>
          <line x1="90" y1="76" x2="238" y2="76" stroke="#38bdf8" stroke-width="2.2" marker-end="url(#arrRamB)"/>
          <text x="82" y="80" fill="#38bdf8" font-size="10.5" font-family="monospace" font-weight="700" text-anchor="end">addr[AW-1:0]</text>
          <line x1="90" y1="107" x2="238" y2="107" stroke="#38bdf8" stroke-width="2.2" marker-end="url(#arrRamB)"/>
          <text x="82" y="111" fill="#38bdf8" font-size="10.5" font-family="monospace" font-weight="700" text-anchor="end">din[DW-1:0]</text>
          <line x1="90" y1="138" x2="238" y2="138" stroke="#38bdf8" stroke-width="2.2" marker-end="url(#arrRamB)"/>
          <text x="82" y="142" fill="#38bdf8" font-size="10.5" font-family="monospace" font-weight="700" text-anchor="end">en, we, be[]</text>

          <line x1="502" y1="96" x2="650" y2="96" stroke="#34d399" stroke-width="2.6" marker-end="url(#arrRamG)"/>
          <text x="658" y="100" fill="#34d399" font-size="11" font-family="monospace" font-weight="700">dout[DW-1:0]</text>
          <text x="576" y="86" fill="#94a3b8" font-size="9.5" font-family="monospace" text-anchor="middle">1-cyc sync read</text>
        </svg>
      `;
    }

    function ramDualPort() {
      return `
        <svg viewBox="0 0 740 196" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dual-Port Dual-Clock RAM Architecture">
          <defs>
            <marker id="arrDpB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker>
            <marker id="arrDpG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#34d399"/></marker>
          </defs>
          <rect x="24" y="22" width="150" height="150" rx="12" fill="rgba(56,189,248,0.1)" stroke="#38bdf8" stroke-width="1.8"/>
          <text x="99" y="54" fill="#38bdf8" font-size="12" font-weight="800" text-anchor="middle">PORT A</text>
          <text x="99" y="76" fill="currentColor" font-size="10" font-family="monospace" text-anchor="middle">clk_a</text>
          <text x="99" y="96" fill="currentColor" font-size="10" font-family="monospace" text-anchor="middle">addr_a / we_a</text>
          <text x="99" y="116" fill="currentColor" font-size="10" font-family="monospace" text-anchor="middle">din_a / be_a</text>
          <text x="99" y="142" fill="#38bdf8" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">(RW in TDP)</text>

          <rect x="250" y="22" width="240" height="150" rx="14" fill="rgba(167,139,250,0.13)" stroke="#a78bfa" stroke-width="2"/>
          <text x="370" y="58" fill="currentColor" font-size="13.5" font-weight="800" text-anchor="middle">SHARED MEMORY ARRAY</text>
          <text x="370" y="80" fill="#a78bfa" font-size="10.5" font-family="monospace" text-anchor="middle">DEPTH × DATA_W bits</text>
          <rect x="278" y="98" width="184" height="52" rx="8" fill="rgba(251,113,133,0.11)" stroke="#fb7185" stroke-width="1.4" stroke-dasharray="5 3"/>
          <text x="370" y="121" fill="#fb7185" font-size="10" font-family="monospace" font-weight="800" text-anchor="middle">Conflict Zone:</text>
          <text x="370" y="137" fill="#fb7185" font-size="9.2" font-family="monospace" text-anchor="middle">same addr_a == addr_b + wr</text>

          <rect x="566" y="22" width="150" height="150" rx="12" fill="rgba(52,211,153,0.1)" stroke="#34d399" stroke-width="1.8"/>
          <text x="641" y="54" fill="#34d399" font-size="12" font-weight="800" text-anchor="middle">PORT B</text>
          <text x="641" y="76" fill="currentColor" font-size="10" font-family="monospace" text-anchor="middle">clk_b</text>
          <text x="641" y="96" fill="currentColor" font-size="10" font-family="monospace" text-anchor="middle">addr_b / re_b</text>
          <text x="641" y="116" fill="currentColor" font-size="10" font-family="monospace" text-anchor="middle">dout_b</text>
          <text x="641" y="142" fill="#34d399" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">(RW in TDP)</text>

          <line x1="174" y1="84" x2="248" y2="84" stroke="#38bdf8" stroke-width="2.4" marker-end="url(#arrDpB)"/>
          <line x1="250" y1="126" x2="176" y2="126" stroke="#38bdf8" stroke-width="2" stroke-dasharray="4 3" marker-end="url(#arrDpB)"/>
          <line x1="566" y1="84" x2="492" y2="84" stroke="#34d399" stroke-width="2.4" marker-end="url(#arrDpG)"/>
          <line x1="490" y1="126" x2="564" y2="126" stroke="#34d399" stroke-width="2.4" marker-end="url(#arrDpG)"/>
        </svg>
      `;
    }

    function syncFifoArch() {
      return `
        <svg viewBox="0 0 740 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Synchronous FIFO Architecture Diagram">
          <defs>
            <marker id="arrSfB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker>
            <marker id="arrSfG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#34d399"/></marker>
          </defs>
          <rect x="190" y="18" width="360" height="154" rx="14" fill="rgba(56,189,248,0.06)" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="6 4"/>
          <text x="370" y="36" fill="#38bdf8" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">SINGLE CLOCK DOMAIN (clk / rst_n)</text>

          <rect x="212" y="52" width="90" height="48" rx="8" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" stroke-width="1.8"/>
          <text x="257" y="74" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">wr_ptr</text>
          <text x="257" y="90" fill="#38bdf8" font-size="9" font-family="monospace" text-anchor="middle">[AW:0]</text>

          <rect x="318" y="48" width="104" height="60" rx="8" fill="rgba(167,139,250,0.16)" stroke="#a78bfa" stroke-width="2"/>
          <text x="370" y="75" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">RAM Array</text>
          <text x="370" y="93" fill="#a78bfa" font-size="9.2" font-family="monospace" text-anchor="middle">DEPTH × DW</text>

          <rect x="438" y="52" width="90" height="48" rx="8" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-width="1.8"/>
          <text x="483" y="74" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">rd_ptr</text>
          <text x="483" y="90" fill="#34d399" font-size="9" font-family="monospace" text-anchor="middle">[AW:0]</text>

          <rect x="260" y="120" width="220" height="38" rx="8" fill="rgba(251,191,36,0.14)" stroke="#fbbf24" stroke-width="1.8"/>
          <text x="370" y="143" fill="#fbbf24" font-size="10.2" font-family="monospace" font-weight="800" text-anchor="middle">Occupancy / Full &amp; Empty Logic</text>

          <line x1="88" y1="68" x2="210" y2="68" stroke="#38bdf8" stroke-width="2.2" marker-end="url(#arrSfB)"/>
          <text x="80" y="72" fill="#38bdf8" font-size="10" font-family="monospace" font-weight="700" text-anchor="end">wr_en</text>
          <line x1="88" y1="90" x2="316" y2="90" stroke="#38bdf8" stroke-width="2.2" marker-end="url(#arrSfB)"/>
          <text x="80" y="94" fill="#38bdf8" font-size="10" font-family="monospace" font-weight="700" text-anchor="end">wr_data</text>
          <line x1="258" y1="139" x2="90" y2="139" stroke="#fb7185" stroke-width="2.2" marker-end="url(#arrSfB)"/>
          <text x="80" y="143" fill="#fb7185" font-size="10" font-family="monospace" font-weight="700" text-anchor="end">full</text>

          <line x1="650" y1="68" x2="530" y2="68" stroke="#34d399" stroke-width="2.2" marker-end="url(#arrSfG)"/>
          <text x="658" y="72" fill="#34d399" font-size="10" font-family="monospace" font-weight="700">rd_en</text>
          <line x1="422" y1="90" x2="650" y2="90" stroke="#34d399" stroke-width="2.2" marker-end="url(#arrSfG)"/>
          <text x="658" y="94" fill="#34d399" font-size="10" font-family="monospace" font-weight="700">rd_data</text>
          <line x1="482" y1="139" x2="650" y2="139" stroke="#fbbf24" stroke-width="2.2" marker-end="url(#arrSfG)"/>
          <text x="658" y="143" fill="#fbbf24" font-size="10" font-family="monospace" font-weight="700">empty</text>

          <line x1="257" y1="100" x2="292" y2="120" stroke="#fbbf24" stroke-width="1.6"/>
          <line x1="483" y1="100" x2="448" y2="120" stroke="#fbbf24" stroke-width="1.6"/>
        </svg>
      `;
    }

    function flowBackpressureChain() {
      return `
        <svg viewBox="0 0 740 165" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Producer to FIFO Buffer to Consumer Backpressure Flow">
          <defs>
            <marker id="arrFpB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker>
            <marker id="arrFpR" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#fb7185"/></marker>
          </defs>
          <rect x="20" y="34" width="150" height="96" rx="12" fill="rgba(56,189,248,0.13)" stroke="#38bdf8" stroke-width="2"/>
          <text x="95" y="74" fill="currentColor" font-size="13" font-weight="800" text-anchor="middle">PRODUCER</text>
          <text x="95" y="96" fill="#38bdf8" font-size="9.5" font-family="monospace" text-anchor="middle">holds data if !ready</text>

          <rect x="285" y="28" width="170" height="108" rx="12" fill="rgba(167,139,250,0.13)" stroke="#a78bfa" stroke-width="2"/>
          <text x="370" y="64" fill="currentColor" font-size="13" font-weight="800" text-anchor="middle">FIFO BUFFER</text>
          <text x="370" y="84" fill="#a78bfa" font-size="9.5" font-family="monospace" text-anchor="middle">Full / Empty / Pointers</text>
          <text x="370" y="106" fill="#fbbf24" font-size="9.2" font-family="monospace" font-weight="700" text-anchor="middle">in_ready = ~full</text>

          <rect x="570" y="34" width="150" height="96" rx="12" fill="rgba(52,211,153,0.13)" stroke="#34d399" stroke-width="2"/>
          <text x="645" y="74" fill="currentColor" font-size="13" font-weight="800" text-anchor="middle">CONSUMER</text>
          <text x="645" y="96" fill="#34d399" font-size="9.5" font-family="monospace" text-anchor="middle">out_ready backpressure</text>

          <line x1="170" y1="64" x2="283" y2="64" stroke="#38bdf8" stroke-width="2.6" marker-end="url(#arrFpB)"/>
          <text x="226" y="54" fill="#38bdf8" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">DATA + VALID</text>
          <line x1="285" y1="100" x2="172" y2="100" stroke="#fb7185" stroke-width="2.4" marker-end="url(#arrFpR)"/>
          <text x="226" y="118" fill="#fb7185" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">← READY (~full)</text>

          <line x1="455" y1="64" x2="568" y2="64" stroke="#38bdf8" stroke-width="2.6" marker-end="url(#arrFpB)"/>
          <text x="512" y="54" fill="#38bdf8" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">DATA + VALID</text>
          <line x1="570" y1="100" x2="457" y2="100" stroke="#fb7185" stroke-width="2.4" marker-end="url(#arrFpR)"/>
          <text x="512" y="118" fill="#fb7185" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">← READY (stall)</text>

          <text x="370" y="156" fill="#94a3b8" font-size="9.5" font-family="monospace" text-anchor="middle">Consumer stalls → FIFO fills → full=1 → Producer READY drops → zero data loss!</text>
        </svg>
      `;
    }

    function skidBufferArch() {
      return `
        <svg viewBox="0 0 740 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Full-Bandwidth 2-Entry Skid Buffer Architecture">
          <defs>
            <marker id="arrSkB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker>
            <marker id="arrSkG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#34d399"/></marker>
          </defs>
          <rect x="190" y="16" width="360" height="158" rx="14" fill="rgba(56,189,248,0.06)" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="6 4"/>
          <text x="370" y="34" fill="#38bdf8" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">2-ENTRY SKID BUFFER (Zero-Bubble Registered Slice)</text>

          <rect x="220" y="96" width="120" height="50" rx="8" fill="rgba(251,191,36,0.15)" stroke="#fbbf24" stroke-width="2"/>
          <text x="280" y="118" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">Skid Reg</text>
          <text x="280" y="135" fill="#fbbf24" font-size="9" font-family="monospace" text-anchor="middle">spare_data / vld</text>

          <rect x="372" y="54" width="52" height="72" rx="8" fill="rgba(167,139,250,0.16)" stroke="#a78bfa" stroke-width="2"/>
          <text x="398" y="94" fill="#a78bfa" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">MUX</text>

          <rect x="444" y="60" width="90" height="60" rx="8" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-width="2"/>
          <text x="489" y="87" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">Out Reg</text>
          <text x="489" y="104" fill="#34d399" font-size="9" font-family="monospace" text-anchor="middle">m_data / vld</text>

          <line x1="88" y1="68" x2="370" y2="68" stroke="#38bdf8" stroke-width="2.4" marker-end="url(#arrSkB)"/>
          <text x="80" y="72" fill="#38bdf8" font-size="10" font-family="monospace" font-weight="700" text-anchor="end">s_data/vld</text>
          <path d="M198,68 L198,121 L218,121" fill="none" stroke="#fbbf24" stroke-width="2" marker-end="url(#arrSkB)"/>
          <path d="M340,121 L356,121 L356,108 L370,108" fill="none" stroke="#fbbf24" stroke-width="2" marker-end="url(#arrSkB)"/>
          <line x1="424" y1="90" x2="442" y2="90" stroke="#34d399" stroke-width="2.2" marker-end="url(#arrSkG)"/>
          <line x1="534" y1="90" x2="652" y2="90" stroke="#34d399" stroke-width="2.4" marker-end="url(#arrSkG)"/>
          <text x="660" y="94" fill="#34d399" font-size="10" font-family="monospace" font-weight="700">m_data/vld</text>

          <line x1="220" y1="146" x2="90" y2="146" stroke="#fb7185" stroke-width="2.2" marker-end="url(#arrSkB)"/>
          <text x="80" y="150" fill="#fb7185" font-size="10" font-family="monospace" font-weight="700" text-anchor="end">s_ready (reg)</text>
          <line x1="652" y1="146" x2="489" y2="146" stroke="#fb7185" stroke-width="2.2" marker-end="url(#arrSkB)"/>
          <text x="660" y="150" fill="#fb7185" font-size="10" font-family="monospace" font-weight="700">m_ready</text>
          <text x="370" y="164" fill="#94a3b8" font-size="9" font-family="monospace" text-anchor="middle">When m_ready=0, in-flight beat "skids" into Skid Reg; s_ready drops next cycle</text>
        </svg>
      `;
    }

    function twoStagePipeline() {
      return `
        <svg viewBox="0 0 740 165" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Two-Stage Pipeline with Stall Backpressure">
          <defs>
            <marker id="arrPpB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker>
            <marker id="arrPpR" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#fb7185"/></marker>
          </defs>
          <rect x="64" y="34" width="130" height="72" rx="10" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" stroke-width="2"/>
          <text x="129" y="66" fill="currentColor" font-size="12" font-weight="800" text-anchor="middle">Stage 1</text>
          <text x="129" y="85" fill="#38bdf8" font-size="9.5" font-family="monospace" text-anchor="middle">Comb + Reg1</text>

          <rect x="298" y="34" width="130" height="72" rx="10" fill="rgba(167,139,250,0.12)" stroke="#a78bfa" stroke-width="2"/>
          <text x="363" y="66" fill="currentColor" font-size="12" font-weight="800" text-anchor="middle">Stage 2</text>
          <text x="363" y="85" fill="#a78bfa" font-size="9.5" font-family="monospace" text-anchor="middle">Comb + Reg2</text>

          <rect x="532" y="34" width="130" height="72" rx="10" fill="rgba(52,211,153,0.12)" stroke="#34d399" stroke-width="2"/>
          <text x="597" y="66" fill="currentColor" font-size="12" font-weight="800" text-anchor="middle">Sink</text>
          <text x="597" y="85" fill="#34d399" font-size="9.5" font-family="monospace" text-anchor="middle">out_ready</text>

          <line x1="16" y1="68" x2="62" y2="68" stroke="#38bdf8" stroke-width="2.4" marker-end="url(#arrPpB)"/>
          <line x1="194" y1="68" x2="296" y2="68" stroke="#38bdf8" stroke-width="2.4" marker-end="url(#arrPpB)"/>
          <text x="245" y="57" fill="#38bdf8" font-size="9.2" font-family="monospace" text-anchor="middle">s1_vld/data</text>
          <line x1="428" y1="68" x2="530" y2="68" stroke="#38bdf8" stroke-width="2.4" marker-end="url(#arrPpB)"/>
          <text x="479" y="57" fill="#38bdf8" font-size="9.2" font-family="monospace" text-anchor="middle">s2_vld/data</text>

          <path d="M597,106 L597,132 L363,132 L363,108" fill="none" stroke="#fb7185" stroke-width="2" marker-end="url(#arrPpR)"/>
          <path d="M363,132 L129,132 L129,108" fill="none" stroke="#fb7185" stroke-width="2" marker-end="url(#arrPpR)"/>
          <text x="370" y="152" fill="#fb7185" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">ready = ~valid || next_ready  (enable-gated stall propagation)</text>
        </svg>
      `;
    }

    function rrArbiterArch() {
      return `
        <svg viewBox="0 0 740 175" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Round-Robin Arbiter Architecture">
          <defs>
            <marker id="arrArb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker>
          </defs>
          <rect x="130" y="34" width="150" height="58" rx="9" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" stroke-width="2"/>
          <text x="205" y="60" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle">Mask Logic</text>
          <text x="205" y="77" fill="#38bdf8" font-size="9" font-family="monospace" text-anchor="middle">req &amp; mask_q</text>

          <rect x="330" y="26" width="170" height="74" rx="10" fill="rgba(167,139,250,0.14)" stroke="#a78bfa" stroke-width="2"/>
          <text x="415" y="57" fill="currentColor" font-size="11.5" font-weight="800" text-anchor="middle">Fixed-Priority</text>
          <text x="415" y="75" fill="#a78bfa" font-size="9.2" font-family="monospace" text-anchor="middle">Masked || Unmasked</text>

          <rect x="330" y="116" width="170" height="44" rx="9" fill="rgba(251,191,36,0.14)" stroke="#fbbf24" stroke-width="1.8"/>
          <text x="415" y="142" fill="#fbbf24" font-size="10.2" font-family="monospace" font-weight="800" text-anchor="middle">Priority Mask Reg</text>

          <line x1="26" y1="63" x2="128" y2="63" stroke="#38bdf8" stroke-width="2.4" marker-end="url(#arrArb)"/>
          <text x="76" y="52" fill="#38bdf8" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">req[N-1:0]</text>
          <path d="M90,63 L90,22 L328,22 L328,44" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#arrArb)"/>
          <text x="208" y="16" fill="#94a3b8" font-size="9" font-family="monospace" text-anchor="middle">fallback unmasked req</text>
          <line x1="280" y1="63" x2="328" y2="63" stroke="#38bdf8" stroke-width="2.2" marker-end="url(#arrArb)"/>
          <line x1="500" y1="63" x2="700" y2="63" stroke="#34d399" stroke-width="2.6" marker-end="url(#arrArb)"/>
          <text x="605" y="52" fill="#34d399" font-size="10" font-family="monospace" font-weight="800" text-anchor="middle">gnt[N-1:0] (1-hot)</text>
          <path d="M560,63 L560,138 L502,138" fill="none" stroke="#fbbf24" stroke-width="2" marker-end="url(#arrArb)"/>
          <path d="M330,138 L205,138 L205,94" fill="none" stroke="#fbbf24" stroke-width="2" marker-end="url(#arrArb)"/>
          <text x="266" y="156" fill="#fbbf24" font-size="9" font-family="monospace" text-anchor="middle">rotate past winner</text>
        </svg>
      `;
    }

    function fsmStateDiagram() {
      return `
        <svg viewBox="0 0 740 165" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="4-State Protocol FSM Diagram">
          <defs>
            <marker id="arrFsm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker>
          </defs>
          <circle cx="105" cy="76" r="38" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" stroke-width="2.2"/>
          <text x="105" y="73" fill="currentColor" font-size="11.5" font-weight="800" text-anchor="middle">IDLE</text>
          <text x="105" y="88" fill="#38bdf8" font-size="8.5" font-family="monospace" text-anchor="middle">out=0</text>

          <circle cx="285" cy="76" r="38" fill="rgba(251,191,36,0.14)" stroke="#fbbf24" stroke-width="2.2"/>
          <text x="285" y="73" fill="currentColor" font-size="11.5" font-weight="800" text-anchor="middle">REQ</text>
          <text x="285" y="88" fill="#fbbf24" font-size="8.5" font-family="monospace" text-anchor="middle">valid=1</text>

          <circle cx="465" cy="76" r="38" fill="rgba(167,139,250,0.14)" stroke="#a78bfa" stroke-width="2.2"/>
          <text x="465" y="73" fill="currentColor" font-size="11.5" font-weight="800" text-anchor="middle">BUSY</text>
          <text x="465" y="88" fill="#a78bfa" font-size="8.5" font-family="monospace" text-anchor="middle">run=1</text>

          <circle cx="640" cy="76" r="38" fill="rgba(52,211,153,0.14)" stroke="#34d399" stroke-width="2.2"/>
          <text x="640" y="73" fill="currentColor" font-size="11.5" font-weight="800" text-anchor="middle">DONE</text>
          <text x="640" y="88" fill="#34d399" font-size="8.5" font-family="monospace" text-anchor="middle">done=1</text>

          <line x1="143" y1="76" x2="245" y2="76" stroke="#38bdf8" stroke-width="2" marker-end="url(#arrFsm)"/>
          <text x="194" y="67" fill="#38bdf8" font-size="9" font-family="monospace" text-anchor="middle">start==1</text>
          <line x1="323" y1="76" x2="425" y2="76" stroke="#38bdf8" stroke-width="2" marker-end="url(#arrFsm)"/>
          <text x="374" y="67" fill="#38bdf8" font-size="9" font-family="monospace" text-anchor="middle">ready==1</text>
          <line x1="503" y1="76" x2="600" y2="76" stroke="#38bdf8" stroke-width="2" marker-end="url(#arrFsm)"/>
          <text x="551" y="67" fill="#38bdf8" font-size="9" font-family="monospace" text-anchor="middle">last==1</text>
          <path d="M640,114 C640,152 105,152 105,116" fill="none" stroke="#34d399" stroke-width="2" marker-end="url(#arrFsm)"/>
          <text x="372" y="156" fill="#34d399" font-size="9.5" font-family="monospace" text-anchor="middle">ack==1 (return to IDLE) | default illegal state → IDLE</text>
        </svg>
      `;
    }

    return {
      axiChannels, axiHandshakeWave, cdcTwoFF, asyncFifo, pcieStack, ufsStack,
      cdcPulseToggle, cdcHandshakeReqAck, cdcGrayPointerSync,
      ramSinglePort, ramDualPort, syncFifoArch,
      flowBackpressureChain, skidBufferArch, twoStagePipeline,
      rrArbiterArch, fsmStateDiagram
    };
  })();

