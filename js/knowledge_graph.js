'use strict';
/**
 * PM.KnowledgeGraph — Interactive Semiconductor Concept Knowledge Graph
 * (Platform Enhancement #3)
 *
 * Features:
 *   - Pure inline SVG relationship map across RTL, AMBA/SoC, Storage/HSIO,
 *     Verification/Debug, and Sign-Off/EDA concepts.
 *   - Smooth zoom (+/- / Reset / mouse wheel) and pan (pointer/touch drag)
 *     via direct transform updates (no full DOM re-render during drag).
 *   - Node selection highlights 1-hop dependencies/neighbors and opens an
 *     inspector panel with summary, related concepts, and one-tap navigation
 *     into Read Mode, Engineering Labs, or Bug Hunter & Lint.
 *   - Domain filter tabs for focused subgraph exploration.
 *   - Completion indicator badge pulled read-only from state.progress.
 *   - Zero external libraries, zero timers, zero IndexedDB schema changes.
 */
window.PM = window.PM || {};

PM.KnowledgeGraph = (function () {
  const S = PM.Sec;

  const FILTERS = [
    { id: 'all', label: 'All Concepts' },
    { id: 'rtl', label: 'RTL & Timing' },
    { id: 'amba', label: 'AMBA / SoC' },
    { id: 'hsio', label: 'Storage & HSIO' },
    { id: 'dv', label: 'DV, Power & DFT' }
  ];

  const DOMAIN_META = {
    core: { label: 'RTL Core', colorClass: 'kg-d-emerald' },
    amba: { label: 'AMBA / SoC', colorClass: 'kg-d-primary' },
    hsio: { label: 'Storage / HSIO', colorClass: 'kg-d-amber' },
    signoff: { label: 'Sign-Off / EDA', colorClass: 'kg-d-violet' },
    dv: { label: 'DV & Debug', colorClass: 'kg-d-rose' }
  };

  // Logical canvas 1060 x 620 — spaced cleanly to avoid label collisions
  const NODES = [
    // RTL Core (left / upper-left)
    { id: 'rtl', label: 'RTL Core', domain: 'core', groups: ['all', 'rtl', 'amba', 'dv'], x: 110, y: 120, desc: 'Combinational & sequential Verilog/SystemVerilog coding foundations.', nav: { view: 'reader', protocolId: 'rtl-fundamentals' } },
    { id: 'fsm', label: 'FSM Design', domain: 'core', groups: ['all', 'rtl'], x: 110, y: 240, desc: 'Moore vs Mealy machines, encoding styles, deadlock & reset safety.', nav: { view: 'labs', labTab: 'fsm' } },
    { id: 'fifo', label: 'FIFO Design', domain: 'core', groups: ['all', 'rtl', 'amba'], x: 265, y: 160, desc: 'Sync & async FIFOs, Gray pointers, full/empty math, fall-through.', nav: { view: 'reader', protocolId: 'fifo-design' } },
    { id: 'ram', label: 'RAM Arch', domain: 'core', groups: ['all', 'rtl', 'hsio'], x: 265, y: 295, desc: 'SP/DP/SDP SRAM, read/write latency, byte enables, banking.', nav: { view: 'reader', protocolId: 'ram-arch' } },
    { id: 'flow', label: 'Flow Control', domain: 'core', groups: ['all', 'rtl', 'amba'], x: 420, y: 120, desc: 'VALID/READY handshakes, credits, skid buffers & backpressure.', nav: { view: 'reader', protocolId: 'flow-ctrl' } },
    { id: 'ma', label: 'Pipeline/Cache', domain: 'core', groups: ['all', 'rtl'], x: 265, y: 425, desc: '5-stage hazards, forwarding, branch flush & LRU cache sets.', nav: { view: 'labs', labTab: 'ma' } },

    // Sign-Off / EDA (lower-left & top-center-left)
    { id: 'cdc', label: 'CDC & RDC', domain: 'signoff', groups: ['all', 'rtl', 'dv'], x: 420, y: 245, desc: 'Metastability, 2-FF sync, pulse/handshake/Gray CDC & reset bridges.', nav: { view: 'reader', protocolId: 'cdc-eng' } },
    { id: 'sta', label: 'STA & SDC', domain: 'signoff', groups: ['all', 'rtl'], x: 420, y: 370, desc: 'Setup/hold slack, OCV derate, multicycle & generated clocks.', nav: { view: 'labs', labTab: 'sta' } },
    { id: 'sgdc', label: 'SGDC Rules', domain: 'signoff', groups: ['all', 'rtl', 'dv'], x: 420, y: 495, desc: 'Clock/reset domain definitions & static sign-off constraints.', nav: { view: 'reader', protocolId: 'sgdc' } },
    { id: 'tcl', label: 'Tcl / Auto', domain: 'signoff', groups: ['all', 'rtl'], x: 265, y: 540, desc: 'EDA flow scripting, constraint generation & regression automation.', nav: { view: 'reader', protocolId: 'tcl' } },

    // AMBA / SoC (center)
    { id: 'axi4', label: 'AMBA AXI4', domain: 'amba', groups: ['all', 'amba', 'hsio', 'dv'], x: 585, y: 110, desc: '5-channel bursts, IDs, out-of-order responses & ordering rules.', nav: { view: 'reader', protocolId: 'axi4' } },
    { id: 'axil', label: 'AXI4-Lite', domain: 'amba', groups: ['all', 'amba'], x: 585, y: 215, desc: 'Single-beat register-mapped AXI subset for CSR buses.', nav: { view: 'reader', protocolId: 'axi4-lite' } },
    { id: 'axis', label: 'AXI4-Stream', domain: 'amba', groups: ['all', 'amba'], x: 585, y: 315, desc: 'Unaddressed streaming data with TLAST/TKEEP/TUSER sidebands.', nav: { view: 'reader', protocolId: 'axi4-stream' } },
    { id: 'ahb', label: 'AMBA AHB', domain: 'amba', groups: ['all', 'amba'], x: 585, y: 420, desc: 'Pipelined address/data bus with HREADY wait states & bursts.', nav: { view: 'reader', protocolId: 'ahb' } },
    { id: 'apb', label: 'AMBA APB', domain: 'amba', groups: ['all', 'amba'], x: 585, y: 525, desc: 'Low-power SETUP/ACCESS peripheral bus with PREADY & PSLVERR.', nav: { view: 'reader', protocolId: 'apb' } },
    { id: 'soc', label: 'Interconnect', domain: 'amba', groups: ['all', 'amba'], x: 750, y: 205, desc: 'Fixed/RR/WRR arbiters, starvation, QoS & 2x2 crossbar routing.', nav: { view: 'labs', labTab: 'soc' } },

    // Verification, Low-Power & DFT (top / bottom right)
    { id: 'lint', label: 'Lint Academy', domain: 'dv', groups: ['all', 'rtl', 'dv'], x: 110, y: 365, desc: '18 tool-neutral RTL rules: latches, width mismatch, comb loops.', nav: { view: 'bughunt', bhTab: 'lint' } },
    { id: 'bh', label: 'Bug Hunter', domain: 'dv', groups: ['all', 'rtl', 'dv'], x: 110, y: 485, desc: '22 debugging labs covering races, deadlocks, CDC & AXI bugs.', nav: { view: 'bughunt', bhTab: 'hunt' } },
    { id: 'sva', label: 'SVA Assert', domain: 'dv', groups: ['all', 'amba', 'dv'], x: 750, y: 110, desc: 'Concurrent assertions, implications, stability & protocol checks.', nav: { view: 'labs', labTab: 'sva' } },
    { id: 'uvm', label: 'UVM & Cov', domain: 'dv', groups: ['all', 'dv'], x: 920, y: 110, desc: 'Driver/monitor/scoreboard topology, TLM ports, phases & closure.', nav: { view: 'labs', labTab: 'uvm' } },
    { id: 'lp', label: 'Low-Power', domain: 'signoff', groups: ['all', 'rtl', 'dv'], x: 750, y: 560, desc: 'Clock gating (ICG), isolation, retention & power-domain UPF.', nav: { view: 'labs', labTab: 'lp' } },
    { id: 'dft', label: 'DFT / JTAG', domain: 'signoff', groups: ['all', 'dv'], x: 920, y: 560, desc: 'Scan chains, 16-state IEEE 1149.1 JTAG TAP & MBIST March C-.', nav: { view: 'labs', labTab: 'dft' } },

    // Storage & HSIO (right)
    { id: 'ddr', label: 'DDR Memory', domain: 'hsio', groups: ['all', 'hsio', 'amba'], x: 920, y: 215, desc: 'DRAM banks, tRCD/tRP/CL timing, refresh & memory controller.', nav: { view: 'reader', protocolId: 'ddr' } },
    { id: 'pcie', label: 'PCIe', domain: 'hsio', groups: ['all', 'hsio'], x: 920, y: 315, desc: 'TLP/DLLP/PHY layers, credit flow control, LTSSM & lanes.', nav: { view: 'reader', protocolId: 'pcie' } },
    { id: 'cxl', label: 'CXL', domain: 'hsio', groups: ['all', 'hsio'], x: 920, y: 420, desc: 'Cache-coherent .io/.cache/.mem protocols layered over PCIe PHY.', nav: { view: 'reader', protocolId: 'cxl' } },
    { id: 'ufs', label: 'UFS Host', domain: 'hsio', groups: ['all', 'hsio'], x: 750, y: 295, desc: 'Storage command layer, UPIUs, doorbell & queue scheduling.', nav: { view: 'reader', protocolId: 'ufs-host' } },
    { id: 'unipro', label: 'UniPro', domain: 'hsio', groups: ['all', 'hsio'], x: 750, y: 385, desc: 'MIPI link/transport stack bridging UFS Host and M-PHY lanes.', nav: { view: 'reader', protocolId: 'unipro' } },
    { id: 'mphy', label: 'M-PHY', domain: 'hsio', groups: ['all', 'hsio'], x: 750, y: 472, desc: 'HS-Gear & PWM serial PHY modes, power states & lane timing.', nav: { view: 'reader', protocolId: 'mphy' } },
    { id: 'usb', label: 'USB', domain: 'hsio', groups: ['all', 'hsio'], x: 1060, y: 365, desc: 'Host/device enumeration, endpoints, packets & link power.', nav: { view: 'reader', protocolId: 'usb' } }
  ];

  const EDGES = [
    ['rtl', 'fsm', 'models'],
    ['rtl', 'fifo', 'builds'],
    ['rtl', 'ram', 'builds'],
    ['rtl', 'flow', 'guides'],
    ['rtl', 'lint', 'checks'],
    ['lint', 'bh', 'debugs'],
    ['fsm', 'flow', 'controls'],
    ['fsm', 'apb', 'drives'],
    ['fifo', 'flow', 'buffers'],
    ['fifo', 'cdc', 'async gray'],
    ['ram', 'fifo', 'storage'],
    ['ram', 'ma', 'cache'],
    ['ram', 'ddr', 'scales to'],
    ['cdc', 'sgdc', 'constrained by'],
    ['cdc', 'sta', 'sign-off'],
    ['sta', 'sgdc', 'timing'],
    ['tcl', 'sta', 'automates'],
    ['tcl', 'sgdc', 'generates'],
    ['flow', 'axi4', 'valid/ready'],
    ['flow', 'axis', 'streams'],
    ['flow', 'pcie', 'credits'],
    ['axi4', 'axil', 'subset'],
    ['axi4', 'axis', 'family'],
    ['axi4', 'soc', 'routed by'],
    ['axi4', 'sva', 'verified by'],
    ['axi4', 'ddr', 'memory ctrl'],
    ['ahb', 'apb', 'bridge'],
    ['ahb', 'soc', 'interconnect'],
    ['soc', 'ddr', 'targets'],
    ['sva', 'uvm', 'coverage'],
    ['sva', 'bh', 'catches'],
    ['uvm', 'dft', 'silicon test'],
    ['lp', 'cdc', 'isolation'],
    ['lp', 'dft', 'scan power'],
    ['ufs', 'unipro', 'transport'],
    ['unipro', 'mphy', 'phy layer'],
    ['axi4', 'ufs', 'host dma'],
    ['pcie', 'cxl', 'coherent'],
    ['pcie', 'usb', 'hsio peer']
  ];

  const VIEW_W = 1150;
  const VIEW_H = 620;
  const NODE_W = 112;
  const NODE_H = 38;

  // State
  let activeFilter = 'all';
  let selectedId = 'axi4';
  let viewState = { scale: 1, tx: 0, ty: 0 };

  function clampScale(s) {
    return Math.max(0.55, Math.min(2.4, Number.isFinite(s) ? s : 1));
  }

  function getVisibleGraph(filterId) {
    const f = FILTERS.some((x) => x.id === filterId) ? filterId : 'all';
    const nodes = f === 'all' ? NODES.slice() : NODES.filter((n) => n.groups.includes(f));
    const idSet = new Set(nodes.map((n) => n.id));
    const edges = EDGES.filter((e) => idSet.has(e[0]) && idSet.has(e[1]));
    return { filter: f, nodes, edges };
  }

  function getNeighbors(nodeId, edges) {
    const out = [];
    const seen = new Set();
    (edges || EDGES).forEach(([a, b, rel]) => {
      if (a === nodeId && !seen.has(b)) { seen.add(b); out.push({ id: b, dir: 'out', rel }); }
      else if (b === nodeId && !seen.has(a)) { seen.add(a); out.push({ id: a, dir: 'in', rel }); }
    });
    return out;
  }

  function getProtoPct(node, progressMap) {
    if (!node || !node.nav || !node.nav.protocolId || !progressMap) return null;
    if (!PM.Content || !Array.isArray(PM.Content.PROTOCOLS)) return null;
    const proto = PM.Content.PROTOCOLS.find((p) => p.id === node.nav.protocolId);
    if (!proto || !Array.isArray(proto.chapters) || !proto.chapters.length) return null;
    const pState = progressMap[proto.id] || {};
    const done = proto.chapters.filter((c) => pState[c.id] && pState[c.id].completed).length;
    return Math.round((done / proto.chapters.length) * 100);
  }

  function resolveNavLabel(node) {
    if (!node || !node.nav) return 'Open';
    if (node.nav.view === 'reader') return 'Open Lesson →';
    if (node.nav.view === 'labs') return 'Open Lab →';
    if (node.nav.view === 'bughunt') return node.nav.bhTab === 'lint' ? 'Open Lint Academy →' : 'Open Bug Hunter →';
    return 'Open →';
  }

  function buildGraphSvg(graph, selId, progressMap) {
    const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
    const neighborSet = new Set();
    if (selId && nodeMap.has(selId)) {
      graph.edges.forEach(([a, b]) => {
        if (a === selId) neighborSet.add(b);
        if (b === selId) neighborSet.add(a);
      });
    }

    const edgeLines = graph.edges.map(([a, b, rel]) => {
      const na = nodeMap.get(a);
      const nb = nodeMap.get(b);
      if (!na || !nb) return '';
      const active = a === selId || b === selId;
      const mx = Math.round((na.x + nb.x) / 2);
      const my = Math.round((na.y + nb.y) / 2);
      return `
        <g class="kg-edge ${active ? 'is-active' : (selId ? 'is-dim' : '')}">
          <line x1="${na.x}" y1="${na.y}" x2="${nb.x}" y2="${nb.y}" marker-end="${active ? 'url(#kgArrowActive)' : 'url(#kgArrow)'}" />
          ${active ? `<text x="${mx}" y="${my - 4}" text-anchor="middle" class="kg-edge-lbl">${S.escXml(rel)}</text>` : ''}
        </g>
      `;
    }).join('');

    const nodeEls = graph.nodes.map((n) => {
      const meta = DOMAIN_META[n.domain] || DOMAIN_META.core;
      const isSel = n.id === selId;
      const isNbr = neighborSet.has(n.id);
      const dimmed = Boolean(selId && !isSel && !isNbr);
      const pct = getProtoPct(n, progressMap);
      const x0 = Math.round(n.x - NODE_W / 2);
      const y0 = Math.round(n.y - NODE_H / 2);
      return `
        <g class="kg-node ${meta.colorClass} ${isSel ? 'is-selected' : ''} ${isNbr ? 'is-neighbor' : ''} ${dimmed ? 'is-dim' : ''}"
           data-kg-node="${S.escXml(n.id)}" role="button" tabindex="0"
           aria-label="${S.escXml(n.label + ' — ' + meta.label)}">
          <rect x="${x0}" y="${y0}" width="${NODE_W}" height="${NODE_H}" rx="9" ry="9" />
          <text x="${n.x}" y="${n.y + (pct != null ? -2 : 4)}" text-anchor="middle" class="kg-node-lbl">${S.escXml(n.label)}</text>
          ${pct != null ? `<text x="${n.x}" y="${n.y + 12}" text-anchor="middle" class="kg-node-sub">${pct}% done</text>` : ''}
        </g>
      `;
    }).join('');

    return `
      <svg id="kgSvg" class="kg-svg" viewBox="0 0 ${VIEW_W} ${VIEW_H}" role="img" aria-label="Protocol Knowledge Graph">
        <defs>
          <marker id="kgArrow" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" opacity="0.45"></path>
          </marker>
          <marker id="kgArrowActive" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor"></path>
          </marker>
        </defs>
        <g id="kgViewportG" transform="translate(${viewState.tx} ${viewState.ty}) scale(${viewState.scale})">
          <g class="kg-edges">${edgeLines}</g>
          <g class="kg-nodes">${nodeEls}</g>
        </g>
      </svg>
    `;
  }

  function applyTransform(mount) {
    const g = mount.querySelector('#kgViewportG');
    if (g) g.setAttribute('transform', `translate(${viewState.tx.toFixed(1)} ${viewState.ty.toFixed(1)}) scale(${viewState.scale.toFixed(2)})`);
    const zLbl = mount.querySelector('#kgZoomLbl');
    if (zLbl) zLbl.textContent = `${Math.round(viewState.scale * 100)}%`;
  }

  function render(mount, opts) {
    if (!mount) return;
    const progressMap = (opts && opts.progress) || {};
    const onNavigate = (opts && typeof opts.onNavigate === 'function') ? opts.onNavigate : () => {};

    const graph = getVisibleGraph(activeFilter);
    if (!graph.nodes.some((n) => n.id === selectedId)) {
      selectedId = graph.nodes[0] ? graph.nodes[0].id : '';
    }
    const selNode = graph.nodes.find((n) => n.id === selectedId) || null;
    const neighbors = selNode ? getNeighbors(selNode.id, graph.edges) : [];
    const nodeById = new Map(NODES.map((n) => [n.id, n]));
    const selPct = selNode ? getProtoPct(selNode, progressMap) : null;

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Knowledge Graph</span>
              <span class="badge badge-neutral mono">${graph.nodes.length} nodes · ${graph.edges.length} links</span>
            </div>
            <h1 class="page-title" style="margin:2px 0 4px;font-size:1.3rem">Semiconductor Concept &amp; Protocol Map</h1>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Drag to pan, pinch/scroll or use +/- to zoom, and tap any node to explore dependencies and jump straight into lessons or labs.</p>
          </div>
          <div class="kg-controls">
            <button type="button" class="btn btn-sm" id="kgZoomOut" aria-label="Zoom out">−</button>
            <span class="badge badge-neutral mono" id="kgZoomLbl">${Math.round(viewState.scale * 100)}%</span>
            <button type="button" class="btn btn-sm" id="kgZoomIn" aria-label="Zoom in">+</button>
            <button type="button" class="btn btn-sm" id="kgZoomReset">Reset</button>
          </div>
        </div>

        <div class="cdclab-tabs" role="tablist" aria-label="Filter concept map">
          ${FILTERS.map((f) => `<button type="button" class="cdclab-tab ${activeFilter === f.id ? 'active' : ''}" data-kg-filter="${S.esc(f.id)}">${S.esc(f.label)}</button>`).join('')}
        </div>

        <div class="kg-legend" aria-label="Domain legend">
          ${Object.keys(DOMAIN_META).map((k) => `<span class="kg-legend-item ${DOMAIN_META[k].colorClass}"><i></i>${S.esc(DOMAIN_META[k].label)}</span>`).join('')}
        </div>

        <div class="kg-canvas-wrap" id="kgCanvasWrap">
          ${buildGraphSvg(graph, selectedId, progressMap)}
        </div>

        ${selNode ? `
          <div class="panel kg-inspector" style="padding:14px;background:var(--surface-2)">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
              <div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:4px">
                  <strong style="font-size:1.02rem">${S.esc(selNode.label)}</strong>
                  <span class="badge badge-neutral">${S.esc((DOMAIN_META[selNode.domain] || DOMAIN_META.core).label)}</span>
                  ${selPct != null ? `<span class="badge badge-emerald mono">${selPct}% completed</span>` : ''}
                </div>
                <p style="margin:0;color:var(--text-2);font-size:0.86rem;line-height:1.5">${S.esc(selNode.desc)}</p>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="kgOpenNode">${S.esc(resolveNavLabel(selNode))}</button>
            </div>
            ${neighbors.length ? `
              <div style="margin-top:10px">
                <div style="font-size:0.74rem;font-weight:700;color:var(--text-3);margin-bottom:6px;text-transform:uppercase;letter-spacing:.04em">Connected Concepts (${neighbors.length})</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  ${neighbors.map((nb) => {
                    const target = nodeById.get(nb.id);
                    if (!target) return '';
                    const arrow = nb.dir === 'out' ? '→' : '←';
                    return `<button type="button" class="btn btn-sm" data-kg-jump="${S.esc(nb.id)}">${arrow} ${S.esc(target.label)} <span style="color:var(--text-3);font-size:0.74rem">(${S.esc(nb.rel)})</span></button>`;
                  }).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        ` : ''}
      </div>
    `;

    // Domain filter tabs
    mount.querySelectorAll('[data-kg-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        activeFilter = b.dataset.kgFilter;
        viewState = { scale: 1, tx: 0, ty: 0 };
        render(mount, opts);
      });
    });

    // Node click & keyboard select
    let lastDragEndAt = 0;
    mount.querySelectorAll('[data-kg-node]').forEach((el) => {
      const pick = () => {
        selectedId = el.getAttribute('data-kg-node') || selectedId;
        render(mount, opts);
      };
      el.addEventListener('click', () => {
        if (Date.now() - lastDragEndAt < 180) return;
        pick();
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
      });
    });

    // Connected concept chips
    mount.querySelectorAll('[data-kg-jump]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedId = b.dataset.kgJump;
        render(mount, opts);
      });
    });

    // Lesson / Lab navigation button
    const openBtn = mount.querySelector('#kgOpenNode');
    if (openBtn && selNode) {
      openBtn.addEventListener('click', () => onNavigate(selNode.nav));
    }

    // Zoom controls
    mount.querySelector('#kgZoomIn').addEventListener('click', () => {
      viewState.scale = clampScale(viewState.scale * 1.2);
      applyTransform(mount);
    });
    mount.querySelector('#kgZoomOut').addEventListener('click', () => {
      viewState.scale = clampScale(viewState.scale / 1.2);
      applyTransform(mount);
    });
    mount.querySelector('#kgZoomReset').addEventListener('click', () => {
      viewState = { scale: 1, tx: 0, ty: 0 };
      applyTransform(mount);
    });

    // Pan (pointer/touch drag) & wheel zoom — mutates SVG transform directly
    const wrap = mount.querySelector('#kgCanvasWrap');
    if (wrap) {
      let dragging = false;
      let moved = false;
      let captured = false;
      let startX = 0, startY = 0, baseTx = 0, baseTy = 0;

      wrap.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        dragging = true;
        moved = false;
        captured = false;
        startX = e.clientX;
        startY = e.clientY;
        baseTx = viewState.tx;
        baseTy = viewState.ty;
      });

      wrap.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const rect = wrap.getBoundingClientRect();
        const scaleX = VIEW_W / Math.max(1, rect.width);
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (!moved && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
          moved = true;
          try { wrap.setPointerCapture(e.pointerId); captured = true; } catch (err) {}
        }
        if (!moved) return;
        viewState.tx = Math.max(-900, Math.min(900, baseTx + dx * scaleX));
        viewState.ty = Math.max(-550, Math.min(550, baseTy + dy * scaleX));
        applyTransform(mount);
      });

      const endDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        if (moved) lastDragEndAt = Date.now();
        if (captured) {
          try { wrap.releasePointerCapture(e.pointerId); } catch (err) {}
          captured = false;
        }
      };
      wrap.addEventListener('pointerup', endDrag);
      wrap.addEventListener('pointercancel', endDrag);

      wrap.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        viewState.scale = clampScale(viewState.scale * factor);
        applyTransform(mount);
      }, { passive: false });
    }
  }

  return { NODES, EDGES, FILTERS, getVisibleGraph, getNeighbors, render };
})();
