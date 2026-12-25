'use strict';
/**
 * PM.FsmLab — Interactive FSM Designer & State Transition Visualizer (Roadmap #6)
 * Features: add/remove states & transitions, Moore/Mealy toggle, unreachable & dead-end
 * lint checks, inline SVG circular graph, event stepper, and SystemVerilog template export.
 */
window.PM = window.PM || {};

PM.FsmLab = (function () {
  const S = PM.Sec;
  let fsm = {
    title: 'Protocol Handshake FSM',
    kind: 'moore',
    encoding: 'onehot',
    resetState: 'IDLE',
    states: [
      { name: 'IDLE', output: "out=0" },
      { name: 'REQ',  output: "valid=1" },
      { name: 'BUSY', output: "run=1" },
      { name: 'DONE', output: "done=1" }
    ],
    transitions: [
      { from: 'IDLE', to: 'REQ',  cond: 'start', output: '' },
      { from: 'REQ',  to: 'BUSY', cond: 'ready', output: '' },
      { from: 'BUSY', to: 'DONE', cond: 'last',  output: '' },
      { from: 'DONE', to: 'IDLE', cond: 'ack',   output: '' }
    ]
  };
  let activeState = 'IDLE';
  let lastTrans = '';

  function analyze(model) {
    const warnings = [];
    const adj = {};
    model.states.forEach((s) => { adj[s.name] = []; });
    model.transitions.forEach((t) => {
      if (adj[t.from]) adj[t.from].push(t);
    });
    // BFS reachability from resetState
    const seen = new Set([model.resetState]);
    const queue = [model.resetState];
    while (queue.length) {
      const cur = queue.shift();
      (adj[cur] || []).forEach((t) => {
        if (!seen.has(t.to)) { seen.add(t.to); queue.push(t.to); }
      });
    }
    model.states.forEach((s) => {
      if (!seen.has(s.name)) warnings.push(`Unreachable state: ${s.name} (no path from reset ${model.resetState}).`);
      if ((adj[s.name] || []).length === 0) warnings.push(`Dead-end (trap) state: ${s.name} has no outgoing transitions.`);
    });
    return { warnings, reachable: seen };
  }

  function buildGraphSvg(model) {
    const n = model.states.length;
    const W = 680, H = 280, cx = W / 2, cy = H / 2, rx = 215, ry = 92;
    const pos = {};
    model.states.forEach((st, i) => {
      const ang = (-Math.PI / 2) + (2 * Math.PI * i) / Math.max(1, n);
      pos[st.name] = { x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry };
    });

    let defs = `<defs><marker id="fsmArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#38bdf8"/></marker></defs>`;
    let edges = '';
    model.transitions.forEach((t) => {
      const a = pos[t.from], b = pos[t.to];
      if (!a || !b) return;
      if (t.from === t.to) {
        edges += `<path d="M${a.x - 16},${a.y - 28} C${a.x - 42},${a.y - 72} ${a.x + 42},${a.y - 72} ${a.x + 16},${a.y - 28}" fill="none" stroke="#a78bfa" stroke-width="1.8" marker-end="url(#fsmArr)"/>`;
        edges += `<text x="${a.x}" y="${a.y - 62}" fill="#a78bfa" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">${S.escXml(t.cond)}</text>`;
      } else {
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / dist, uy = dy / dist;
        const x1 = a.x + ux * 36, y1 = a.y + uy * 36;
        const x2 = b.x - ux * 38, y2 = b.y - uy * 38;
        const mx = (x1 + x2) / 2 - uy * 16;
        const my = (y1 + y2) / 2 + ux * 16;
        edges += `<path d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="none" stroke="#38bdf8" stroke-width="1.8" marker-end="url(#fsmArr)"/>`;
        edges += `<text x="${mx.toFixed(1)}" y="${(my - 4).toFixed(1)}" fill="#fbbf24" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">${S.escXml(t.cond)}</text>`;
      }
    });

    let nodes = '';
    model.states.forEach((st) => {
      const p = pos[st.name];
      const isAct = st.name === activeState;
      const isRst = st.name === model.resetState;
      const stroke = isAct ? '#34d399' : isRst ? '#fbbf24' : '#38bdf8';
      const fill = isAct ? 'rgba(52,211,153,0.22)' : 'rgba(56,189,248,0.12)';
      nodes += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="34" fill="${fill}" stroke="${stroke}" stroke-width="${isAct ? '3' : '2'}"/>`;
      nodes += `<text x="${p.x.toFixed(1)}" y="${(p.y - 2).toFixed(1)}" fill="currentColor" font-size="10.5" font-family="monospace" font-weight="800" text-anchor="middle">${S.escXml(st.name)}</text>`;
      nodes += `<text x="${p.x.toFixed(1)}" y="${(p.y + 13).toFixed(1)}" fill="#94a3b8" font-size="8" font-family="monospace" text-anchor="middle">${S.escXml(st.output)}</text>`;
    });

    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="FSM state transition diagram">${defs}${edges}${nodes}</svg>`;
  }

  function generateSV(model) {
    const n = model.states.length;
    const width = model.encoding === 'onehot' ? n : Math.max(1, Math.ceil(Math.log2(Math.max(2, n))));
    const gray = (i) => i ^ (i >> 1);
    const enumDefs = model.states.map((st, i) => {
      let val = i;
      if (model.encoding === 'onehot') val = 1 << i;
      else if (model.encoding === 'gray') val = gray(i);
      const lit = model.encoding === 'onehot'
        ? `${width}'b${val.toString(2).padStart(width, '0')}`
        : `${width}'d${val}`;
      return `    ${st.name} = ${lit}`;
    }).join(',\n');

    const cases = model.states.map((st) => {
      const outs = model.transitions.filter((t) => t.from === st.name);
      const body = outs.length
        ? outs.map((t, ti) => `      ${ti === 0 ? 'if' : 'else if'} (${t.cond}) next_state = ${t.to};`).join('\n')
        : `      next_state = ${model.resetState}; // Safe recovery`;
      return `    ${st.name}: begin\n${body}\n    end`;
    }).join('\n');

    return `// Educational SystemVerilog Template (${model.kind.toUpperCase()} / ${model.encoding})
// Verify syntax, synthesis, and formal reachability in your RTL toolchain.
typedef enum logic [${Math.max(0, width - 1)}:0] {
${enumDefs}
} state_t;

state_t state_q, next_state;

always_ff @(posedge clk or negedge rst_n) begin
  if (!rst_n) state_q <= ${model.resetState};
  else        state_q <= next_state;
end

always_comb begin
  next_state = state_q; // Default prevents unintended latch
  case (state_q)
${cases}
    default: next_state = ${model.resetState};
  endcase
end`;
  }

  function render(mount, opts) {
    if (!mount) return;
    if (!fsm.states.some((s) => s.name === activeState)) activeState = fsm.resetState;
    const analysis = analyze(fsm);
    const outgoing = fsm.transitions.filter((t) => t.from === activeState);
    const svCode = generateSV(fsm);

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">FSM Designer</span>
              <span class="badge badge-amber">Template Generator</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">${S.esc(fsm.title)}</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Design states, inspect reachability lint warnings, step transitions, and preview SystemVerilog RTL templates.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select class="select" id="fsmKindSel" style="width:auto"><option value="moore" ${fsm.kind === 'moore' ? 'selected' : ''}>Moore</option><option value="mealy" ${fsm.kind === 'mealy' ? 'selected' : ''}>Mealy</option></select>
            <select class="select" id="fsmEncSel" style="width:auto"><option value="onehot" ${fsm.encoding === 'onehot' ? 'selected' : ''}>One-Hot</option><option value="binary" ${fsm.encoding === 'binary' ? 'selected' : ''}>Binary</option><option value="gray" ${fsm.encoding === 'gray' ? 'selected' : ''}>Gray</option></select>
            <button class="btn btn-sm" id="fsmResetSimBtn" type="button">↺ Reset to ${S.esc(fsm.resetState)}</button>
          </div>
        </div>

        <div class="wavesim-svg-wrap">${buildGraphSvg(fsm)}</div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <span class="mono" style="font-size:0.82rem">Active: <strong style="color:var(--emerald)">${S.esc(activeState)}</strong></span>
          ${outgoing.length
            ? outgoing.map((t) => `<button type="button" class="btn btn-sm btn-primary" data-fsm-fire="${S.esc(t.to)}" data-fsm-cond="${S.esc(t.cond)}">${S.esc(t.cond)} → ${S.esc(t.to)}</button>`).join('')
            : '<span class="badge badge-rose">No outgoing transitions</span>'}
          ${lastTrans ? `<span class="mono" style="font-size:0.76rem;color:var(--text-3)">${S.esc(lastTrans)}</span>` : ''}
        </div>

        ${analysis.warnings.length
          ? `<div class="rtl-bug-card" style="margin:0"><strong>FSM Structural Checks:</strong><ul style="margin:6px 0 0;padding-left:18px">${analysis.warnings.map((w) => `<li>${S.esc(w)}</li>`).join('')}</ul></div>`
          : `<div class="rtl-fix-card" style="margin:0"><strong>✓ Clean Graph:</strong> All ${fsm.states.length} states reachable from <code>${S.esc(fsm.resetState)}</code> and zero dead-end states.</div>`}

        <div class="cdclab-code-grid">
          <div class="panel" style="padding:14px;background:var(--surface-2)">
            <div class="iv-filter-group-lbl" style="margin-bottom:8px">Add State / Transition</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
              <input class="input mono" id="fsmNewState" placeholder="STATE" maxlength="12" style="width:110px" />
              <input class="input mono" id="fsmNewOut" placeholder="out=1" maxlength="16" style="width:90px" />
              <button class="btn btn-sm btn-emerald" id="fsmAddStateBtn" type="button">+ State</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <select class="select" id="fsmFrom" style="width:auto">${fsm.states.map((s) => `<option value="${S.esc(s.name)}">${S.esc(s.name)}</option>`).join('')}</select>
              <select class="select" id="fsmTo" style="width:auto">${fsm.states.map((s) => `<option value="${S.esc(s.name)}">${S.esc(s.name)}</option>`).join('')}</select>
              <input class="input mono" id="fsmCond" placeholder="cond" maxlength="20" style="width:96px" />
              <button class="btn btn-sm btn-primary" id="fsmAddTrBtn" type="button">+ Edge</button>
            </div>
            <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
              ${fsm.states.map((s) => `<span class="badge badge-neutral mono">${S.esc(s.name)} ${s.name !== fsm.resetState ? `<button type="button" data-fsm-del="${S.esc(s.name)}" style="background:none;border:none;color:var(--rose);padding:0 0 0 4px;cursor:pointer" aria-label="Delete ${S.esc(s.name)}">×</button>` : '(RST)'}</span>`).join('')}
            </div>
          </div>

          <div class="cdclab-code-card fixed">
            <div class="cdclab-code-head">
              <span>SV TEMPLATE (${S.esc(fsm.encoding.toUpperCase())})</span>
              <button class="btn btn-sm btn-ghost" id="fsmCopySv" type="button" style="padding:2px 8px;font-size:0.68rem">Copy</button>
            </div>
            <pre><code>${S.esc(svCode)}</code></pre>
          </div>
        </div>

        <div class="lab-honesty-note">
          <strong>Template Notice:</strong> Generated SystemVerilog is an educational starting template — always run synthesis, lint, and simulation in your EDA toolchain.
        </div>
      </div>
    `;

    mount.querySelector('#fsmKindSel').addEventListener('change', (e) => { fsm.kind = e.target.value; render(mount, opts); });
    mount.querySelector('#fsmEncSel').addEventListener('change', (e) => { fsm.encoding = e.target.value; render(mount, opts); });
    mount.querySelector('#fsmResetSimBtn').addEventListener('click', () => { activeState = fsm.resetState; lastTrans = 'Reset asserted'; render(mount, opts); });
    mount.querySelectorAll('[data-fsm-fire]').forEach((b) => {
      b.addEventListener('click', () => {
        const prev = activeState;
        activeState = b.dataset.fsmFire;
        lastTrans = `${prev} --(${b.dataset.fsmCond})--> ${activeState}`;
        render(mount, opts);
      });
    });
    mount.querySelector('#fsmAddStateBtn').addEventListener('click', () => {
      if (fsm.states.length >= 10) return;
      const nm = S.safeStr(mount.querySelector('#fsmNewState').value, 12, '').replace(/[^A-Za-z0-9_]/g, '').toUpperCase();
      const out = S.safeStr(mount.querySelector('#fsmNewOut').value, 16, 'out=0') || 'out=0';
      if (!nm || fsm.states.some((s) => s.name === nm)) return;
      fsm.states.push({ name: nm, output: out });
      render(mount, opts);
    });
    mount.querySelector('#fsmAddTrBtn').addEventListener('click', () => {
      const from = mount.querySelector('#fsmFrom').value;
      const to = mount.querySelector('#fsmTo').value;
      const cond = S.safeStr(mount.querySelector('#fsmCond').value, 20, 'evt').trim() || 'evt';
      if (!fsm.transitions.some((t) => t.from === from && t.to === to && t.cond === cond)) {
        fsm.transitions.push({ from, to, cond, output: '' });
      }
      render(mount, opts);
    });
    mount.querySelectorAll('[data-fsm-del]').forEach((b) => {
      b.addEventListener('click', () => {
        const nm = b.dataset.fsmDel;
        if (nm === fsm.resetState) return;
        fsm.states = fsm.states.filter((s) => s.name !== nm);
        fsm.transitions = fsm.transitions.filter((t) => t.from !== nm && t.to !== nm);
        render(mount, opts);
      });
    });
    mount.querySelector('#fsmCopySv').addEventListener('click', () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(svCode).catch(() => {});
      }
      if (opts && typeof opts.onToast === 'function') opts.onToast('FSM SystemVerilog template copied!', 'success');
    });
  }

  return { analyze, generateSV, render };
})();
