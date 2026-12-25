'use strict';
/**
 * PM.Playground — Interactive RTL Behavioral Playground (Roadmap #1)
 *
 * Clearly distinguished as a deterministic JavaScript behavioral demonstration
 * (NOT an IEEE 1364/1800 compiler, synthesis engine, or hardware simulator).
 */
window.PM = window.PM || {};

PM.Playground = (function () {
  const S = PM.Sec;
  const CYCLES = 8;

  const PRESETS = [
    {
      id: 'dff_en',
      name: 'D Flip-Flop w/ Enable & Async Reset',
      desc: 'Toggle rst_n, en, and d across T0..T7 to observe synchronous capture vs immediate async active-low reset.',
      inputs: [
        { key: 'rst_n', label: 'rst_n', init: [0, 1, 1, 1, 1, 0, 1, 1] },
        { key: 'en',    label: 'en',    init: [1, 1, 0, 1, 1, 1, 1, 0] },
        { key: 'd',     label: 'd',     init: [1, 1, 0, 1, 0, 1, 1, 0] }
      ],
      rtl: `always_ff @(posedge clk or negedge rst_n) begin
  if (!rst_n)   q <= 1'b0;   // Async active-low reset
  else if (en)  q <= d;      // Enable-gated capture
end`,
      simulate(inp) {
        let q = 0;
        const qArr = [];
        const notes = [];
        for (let t = 0; t < CYCLES; t++) {
          if (!inp.rst_n[t]) {
            q = 0;
            notes.push(`T${t}: rst_n=0 → q forced to 0 asynchronously`);
          } else if (inp.en[t]) {
            q = inp.d[t];
            notes.push(`T${t}: en=1 → posedge captures d=${inp.d[t]} into q`);
          } else {
            notes.push(`T${t}: en=0 → q holds previous value (${q})`);
          }
          qArr.push(q);
        }
        return {
          outputs: [{ key: 'q', label: 'q (out)', color: '#34d399', kind: 'bit', vals: qArr }],
          notes
        };
      }
    },
    {
      id: 'shift_cmp',
      name: '2-FF Shift Register: NBA (<=) vs Blocking (=)',
      desc: 'Compare proper non-blocking (<=) 2-stage shift behavior against the blocking (=) collapse bug on the same stimulus.',
      inputs: [
        { key: 'rst_n', label: 'rst_n', init: [0, 1, 1, 1, 1, 1, 1, 1] },
        { key: 'd',     label: 'd',     init: [0, 1, 0, 1, 1, 0, 0, 1] }
      ],
      rtl: `// Correct (<=)                // Buggy (=)
q1 <= d;                       q1 = d;
q2 <= q1; // reads OLD q1      q2 = q1; // reads NEW q1!`,
      simulate(inp) {
        let q1n = 0, q2n = 0, q1b = 0, q2b = 0;
        const outN1 = [], outN2 = [], outB2 = [], notes = [];
        for (let t = 0; t < CYCLES; t++) {
          if (!inp.rst_n[t]) {
            q1n = 0; q2n = 0; q1b = 0; q2b = 0;
            notes.push(`T${t}: rst_n=0 → all flip-flops cleared`);
          } else {
            const oldQ1 = q1n;
            q1n = inp.d[t];
            q2n = oldQ1;
            q1b = inp.d[t];
            q2b = q1b; // Collapses immediately
            const mismatch = q2n !== q2b ? ' ⚠ MISMATCH (blocking collapsed 1 stage!)' : '';
            notes.push(`T${t}: d=${inp.d[t]} → NBA q2=${q2n}, Blocking q2=${q2b}${mismatch}`);
          }
          outN1.push(q1n); outN2.push(q2n); outB2.push(q2b);
        }
        return {
          outputs: [
            { key: 'q1_nba', label: 'q1 (<=)', color: '#fbbf24', kind: 'bit', vals: outN1 },
            { key: 'q2_nba', label: 'q2 (<=)', color: '#34d399', kind: 'bit', vals: outN2 },
            { key: 'q2_blk', label: 'q2 (=)',  color: '#fb7185', kind: 'bit', vals: outB2 }
          ],
          notes
        };
      }
    },
    {
      id: 'edge_det',
      name: 'Rising & Falling Edge Detector',
      desc: 'Generates exact 1-cycle rise_p and fall_p pulses by comparing live sig against registered sig_d.',
      inputs: [
        { key: 'rst_n', label: 'rst_n', init: [0, 1, 1, 1, 1, 1, 1, 1] },
        { key: 'sig',   label: 'sig',   init: [0, 0, 1, 1, 0, 0, 1, 0] }
      ],
      rtl: `always_ff @(posedge clk or negedge rst_n)
  if (!rst_n) sig_d <= 1'b0; else sig_d <= sig;
assign rise_p =  sig & ~sig_d;
assign fall_p = ~sig &  sig_d;`,
      simulate(inp) {
        let sigD = 0;
        const dArr = [], rArr = [], fArr = [], notes = [];
        for (let t = 0; t < CYCLES; t++) {
          const sig = inp.sig[t];
          const rise = inp.rst_n[t] ? (sig & (sigD ^ 1)) : 0;
          const fall = inp.rst_n[t] ? ((sig ^ 1) & sigD) : 0;
          dArr.push(sigD); rArr.push(rise); fArr.push(fall);
          notes.push(`T${t}: sig=${sig}, sig_d=${sigD} → rise_p=${rise}, fall_p=${fall}`);
          sigD = inp.rst_n[t] ? sig : 0;
        }
        return {
          outputs: [
            { key: 'sig_d',  label: 'sig_d',  color: '#fbbf24', kind: 'bit', vals: dArr },
            { key: 'rise_p', label: 'rise_p', color: '#34d399', kind: 'bit', vals: rArr },
            { key: 'fall_p', label: 'fall_p', color: '#a78bfa', kind: 'bit', vals: fArr }
          ],
          notes
        };
      }
    },
    {
      id: 'cntr4',
      name: '4-Bit Synchronous Up-Counter w/ Wrap',
      desc: 'Explore enable, load-zero (clr), and natural 4-bit rollover from 4’hF back to 4’h0.',
      inputs: [
        { key: 'rst_n', label: 'rst_n', init: [0, 1, 1, 1, 1, 1, 1, 1] },
        { key: 'en',    label: 'en',    init: [1, 1, 1, 0, 1, 1, 1, 1] },
        { key: 'clr',   label: 'clr',   init: [0, 0, 0, 0, 0, 0, 1, 0] }
      ],
      rtl: `always_ff @(posedge clk or negedge rst_n) begin
  if (!rst_n)    cnt <= 4'd0;
  else if (clr)  cnt <= 4'd0;   // Synchronous clear
  else if (en)   cnt <= cnt + 4'd1;
end`,
      simulate(inp) {
        let cnt = 0;
        const cArr = [], notes = [];
        for (let t = 0; t < CYCLES; t++) {
          if (!inp.rst_n[t]) { cnt = 0; notes.push(`T${t}: async reset → cnt=0`); }
          else if (inp.clr[t]) { cnt = 0; notes.push(`T${t}: sync clr=1 → cnt=0`); }
          else if (inp.en[t]) { cnt = (cnt + 1) & 0xF; notes.push(`T${t}: en=1 → cnt=${cnt}`); }
          else { notes.push(`T${t}: en=0 → hold cnt=${cnt}`); }
          cArr.push(`0x${cnt.toString(16).toUpperCase()}`);
        }
        return {
          outputs: [{ key: 'cnt', label: 'cnt[3:0]', color: '#38bdf8', kind: 'bus', vals: cArr }],
          notes
        };
      }
    }
  ];

  function buildSvg(preset, inp, simOut) {
    const cw = 64, padL = 94, rowH = 38, topY = 26;
    const rows = [
      { label: 'clk', color: '#e2e8f0', kind: 'clk', vals: Array.from({ length: CYCLES }, (_, i) => i % 2) }
    ];
    preset.inputs.forEach((d) => rows.push({ label: `${d.label} (in)`, color: '#38bdf8', kind: 'bit', vals: inp[d.key] }));
    simOut.outputs.forEach((o) => rows.push(o));
    const W = padL + CYCLES * cw + 16;
    const H = topY + rows.length * rowH + 24;

    let grid = '';
    for (let i = 0; i < CYCLES; i++) {
      const x = padL + i * cw;
      grid += `<line x1="${x}" y1="12" x2="${x}" y2="${H - 22}" stroke="rgba(148,163,184,0.2)" stroke-dasharray="3 3"/>`;
      grid += `<text x="${x + cw / 2}" y="${H - 7}" fill="#94a3b8" font-size="10" font-family="monospace" font-weight="700" text-anchor="middle">T${i}</text>`;
    }
    let body = '';
    rows.forEach((r, ri) => {
      const by = topY + ri * rowH + 24;
      body += `<text x="8" y="${by - 7}" fill="${S.escXml(r.color)}" font-size="10" font-family="monospace" font-weight="700">${S.escXml(r.label)}</text>`;
      if (r.kind === 'clk') {
        const pts = [];
        for (let i = 0; i < CYCLES; i++) {
          const x = padL + i * cw;
          pts.push(`${x},${by}`, `${x},${by - 20}`, `${x + cw / 2},${by - 20}`, `${x + cw / 2},${by}`, `${x + cw},${by}`);
        }
        body += `<polyline fill="none" stroke="${S.escXml(r.color)}" stroke-width="2" points="${pts.join(' ')}"/>`;
      } else if (r.kind === 'bus') {
        for (let i = 0; i < CYCLES; i++) {
          const x = padL + i * cw + 3;
          body += `<rect x="${x}" y="${by - 21}" width="${cw - 6}" height="22" rx="4" fill="rgba(56,189,248,0.14)" stroke="${S.escXml(r.color)}" stroke-width="1.4"/>`;
          body += `<text x="${x + (cw - 6) / 2}" y="${by - 6}" fill="${S.escXml(r.color)}" font-size="10" font-family="monospace" font-weight="800" text-anchor="middle">${S.escXml(r.vals[i])}</text>`;
        }
      } else {
        const pts = [];
        for (let i = 0; i < CYCLES; i++) {
          const x0 = padL + i * cw;
          const y = r.vals[i] ? (by - 20) : by;
          pts.push(`${x0},${y}`, `${x0 + cw},${y}`);
        }
        body += `<polyline fill="none" stroke="${S.escXml(r.color)}" stroke-width="2.4" points="${pts.join(' ')}"/>`;
      }
    });
    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Behavioral waveform demonstration">${grid}${body}</svg>`;
  }

  let activeId = PRESETS[0].id;
  let stimMap = {};

  function ensureStim(preset) {
    if (!stimMap[preset.id]) {
      const m = {};
      preset.inputs.forEach((d) => { m[d.key] = d.init.slice(); });
      stimMap[preset.id] = m;
    }
    return stimMap[preset.id];
  }

  function render(mount, opts) {
    if (!mount) return;
    const onPresetChange = opts && typeof opts.onPresetChange === 'function' ? opts.onPresetChange : null;
    if (opts && opts.initialPreset && PRESETS.some((p) => p.id === opts.initialPreset)) {
      activeId = opts.initialPreset;
    }
    const preset = PRESETS.find((p) => p.id === activeId) || PRESETS[0];
    const inp = ensureStim(preset);
    const out = preset.simulate(inp);

    const gridRows = preset.inputs.map((d) => `
      <tr>
        <td class="mono" style="font-weight:700;color:var(--primary)">${S.esc(d.label)}</td>
        ${Array.from({ length: CYCLES }, (_, t) => {
          const v = inp[d.key][t] ? 1 : 0;
          return `<td><button type="button" class="pg-bit-btn ${v ? 'high' : 'low'}" data-pg-key="${S.esc(d.key)}" data-pg-t="${t}" aria-label="${S.esc(d.label)} at T${t}">${v}</button></td>`;
        }).join('')}
      </tr>
    `).join('');

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:4px">
              <span class="badge badge-primary">Interactive RTL Playground</span>
              <span class="badge badge-amber">Behavioral JS Demo</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">${S.esc(preset.name)}</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.86rem">${S.esc(preset.desc)}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <select class="select" data-pg-preset aria-label="Select RTL preset" style="width:auto;min-width:210px">
              ${PRESETS.map((p) => `<option value="${S.esc(p.id)}" ${p.id === preset.id ? 'selected' : ''}>${S.esc(p.name)}</option>`).join('')}
            </select>
            <button class="btn btn-sm" data-pg-reset type="button">Reset Stimulus</button>
          </div>
        </div>

        <div class="lab-honesty-note">
          <strong>Simulation Scope Notice:</strong> This playground evaluates preset RTL equations deterministically in JavaScript for visual learning. It does <em>not</em> compile arbitrary SystemVerilog or replace Icarus Verilog, Verilator, VCS, Questa, or Xcelium.
        </div>

        <div class="data-table-wrap">
          <table class="data-table pg-stim-table">
            <thead>
              <tr><th>Input Signal</th>${Array.from({ length: CYCLES }, (_, t) => `<th class="mono">T${t}</th>`).join('')}</tr>
            </thead>
            <tbody>${gridRows}</tbody>
          </table>
        </div>

        <div class="wavesim-svg-wrap">${buildSvg(preset, inp, out)}</div>

        <div class="cdclab-code-grid">
          <div class="cdclab-code-card fixed">
            <div class="cdclab-code-head"><span>REFERENCE SYSTEMVERILOG</span></div>
            <pre><code>${S.esc(preset.rtl)}</code></pre>
          </div>
          <div class="panel" style="padding:12px;background:var(--surface-2)">
            <div class="iv-filter-group-lbl" style="margin-bottom:6px">Cycle-by-Cycle Evaluation Trace</div>
            <div style="display:flex;flex-direction:column;gap:4px;font-size:0.8rem;color:var(--text-2)" class="mono">
              ${out.notes.map((n) => `<div>${S.esc(n)}</div>`).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    mount.querySelector('[data-pg-preset]').addEventListener('change', (e) => {
      activeId = e.target.value;
      if (onPresetChange) onPresetChange(activeId);
      render(mount, { onPresetChange });
    });
    mount.querySelector('[data-pg-reset]').addEventListener('click', () => {
      delete stimMap[preset.id];
      render(mount, { onPresetChange });
    });
    mount.querySelectorAll('[data-pg-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.pgKey;
        const t = Number(btn.dataset.pgT);
        inp[k][t] = inp[k][t] ? 0 : 1;
        render(mount, { onPresetChange });
      });
    });
  }

  return { PRESETS, render };
})();
