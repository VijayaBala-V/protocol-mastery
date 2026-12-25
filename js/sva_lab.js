'use strict';
/**
 * PM.SvaLab — Interactive SVA & Protocol Assertion Trace Lab (PM 2.0 — Feature F2)
 *
 * Evaluates classic SystemVerilog Assertion (SVA) operators cycle-by-cycle over
 * user-editable finite traces in pure deterministic JavaScript:
 *   - Overlapping implication (|->) vs Non-overlapping (|=>)
 *   - Bounded delay window (##[1:3])
 *   - Sampled value functions ($stable, $past, $onehot0)
 *   - Pass vs Fail vs Vacuous Pass vs Pending (finite trace end)
 *
 * Low-RAM Android design: zero background timers, renders only when active tab opens.
 * Clearly labeled as a deterministic JS finite-trace evaluator — NOT formal proof,
 * VCS, Questa, Xcelium, Verilator, or JasperGold.
 */
window.PM = window.PM || {};

PM.SvaLab = (function () {
  const S = PM.Sec;
  const CYCLES = 8;

  function popcount(n) {
    let x = n >>> 0;
    let c = 0;
    while (x) { c += x & 1; x >>>= 1; }
    return c;
  }

  function hexByte(v) {
    return '0x' + (v & 0xFF).toString(16).toUpperCase().padStart(2, '0');
  }

  const PROPERTIES = [
    {
      id: 'axi_valid_hold',
      title: 'AXI4 Handshake Hold ($stable)',
      category: 'AMBA AXI4',
      operator: '|=> & $stable()',
      sva: `assert property (@(posedge ACLK) disable iff (!ARESETn)\n  (WVALID && !WREADY) |=> (WVALID && $stable(WDATA))\n);`,
      plain: 'Whenever WVALID=1 and WREADY=0 (backpressure stall), on the NEXT clock cycle WVALID must still be 1 and WDATA must remain unchanged.',
      trap: 'Using overlapping |-> instead of |=> checks the SAME cycle (always true trivially) instead of the next clock edge!',
      signals: [
        { key: 'WVALID', label: 'WVALID', kind: 'bit' },
        { key: 'WREADY', label: 'WREADY', kind: 'bit' },
        { key: 'WDATA',  label: 'WDATA',  kind: 'bus', options: ['0xA0', '0xB1', '0xC2'] }
      ],
      presets: {
        pass: {
          WVALID: [0, 1, 1, 1, 1, 0, 0, 0],
          WREADY: [1, 0, 0, 1, 1, 1, 1, 1],
          WDATA:  ['0xA0', '0xB1', '0xB1', '0xB1', '0xC2', '0xC2', '0xC2', '0xC2']
        },
        fail: {
          WVALID: [0, 1, 0, 1, 1, 0, 0, 0],
          WREADY: [1, 0, 0, 1, 1, 1, 1, 1],
          WDATA:  ['0xA0', '0xB1', '0xC2', '0xC2', '0xC2', '0xC2', '0xC2', '0xC2']
        },
        vacuous: {
          WVALID: [0, 0, 0, 0, 0, 0, 0, 0],
          WREADY: [1, 1, 1, 1, 1, 1, 1, 1],
          WDATA:  ['0xA0', '0xA0', '0xA0', '0xA0', '0xA0', '0xA0', '0xA0', '0xA0']
        }
      },
      interview: {
        q: 'What is a vacuous pass in SVA and why is it dangerous in verification?',
        a: 'In an implication (A |=> B), if antecedent A is FALSE on every cycle, the assertion reports a pass without ever exercising B. Always pair assertions with cover properties (cover property (A)) to prove the scenario actually occurred.'
      }
    },
    {
      id: 'apb_setup_access',
      title: 'APB4 SETUP → ACCESS Transition',
      category: 'AMBA APB4',
      operator: '|=>',
      sva: `assert property (@(posedge PCLK) disable iff (!PRESETn)\n  (PSEL && !PENABLE) |=> (PSEL && PENABLE)\n);`,
      plain: 'After exactly 1 SETUP cycle (PSEL=1, PENABLE=0), the very next cycle MUST enter ACCESS phase (PSEL=1, PENABLE=1).',
      trap: 'Dropping PSEL on the cycle after SETUP aborts the register transfer mid-protocol and confuses subordinate decoders.',
      signals: [
        { key: 'PSEL',    label: 'PSEL',    kind: 'bit' },
        { key: 'PENABLE', label: 'PENABLE', kind: 'bit' }
      ],
      presets: {
        pass:    { PSEL: [0, 1, 1, 1, 0, 1, 1, 0], PENABLE: [0, 0, 1, 1, 0, 0, 1, 0] },
        fail:    { PSEL: [0, 1, 1, 0, 0, 1, 0, 0], PENABLE: [0, 0, 0, 0, 0, 0, 0, 0] },
        vacuous: { PSEL: [0, 0, 0, 0, 0, 0, 0, 0], PENABLE: [0, 0, 0, 0, 0, 0, 0, 0] }
      },
      interview: {
        q: 'Why can PSEL stay 1 for multiple cycles while PENABLE stays 1?',
        a: 'During ACCESS wait states (PREADY=0), APB4 requires PSEL=1 and PENABLE=1 to remain asserted until PREADY samples HIGH.'
      }
    },
    {
      id: 'req_ack_within',
      title: 'Bounded Req/Ack Window (##[1:3])',
      category: 'Handshake',
      operator: '|-> ##[1:3]',
      sva: `assert property (@(posedge clk) disable iff (!rst_n)\n  req |-> ##[1:3] ack\n);`,
      plain: 'Whenever req=1 on cycle T, ack MUST assert HIGH within 1 to 3 clock cycles (T+1, T+2, or T+3).',
      trap: 'Unbounded ##[1:$] creates a liveness property that never fails cleanly on finite simulation traces without end-of-test checks.',
      signals: [
        { key: 'req', label: 'req', kind: 'bit' },
        { key: 'ack', label: 'ack', kind: 'bit' }
      ],
      presets: {
        pass:    { req: [0, 1, 0, 0, 1, 0, 0, 0], ack: [0, 0, 0, 1, 0, 1, 0, 0] },
        fail:    { req: [0, 1, 0, 0, 0, 0, 0, 0], ack: [0, 0, 0, 0, 0, 1, 0, 0] },
        vacuous: { req: [0, 0, 0, 0, 0, 0, 0, 0], ack: [0, 0, 1, 0, 0, 0, 0, 0] }
      },
      interview: {
        q: 'What is the difference between req |-> ##[1:3] ack and req |-> ##[0:3] ack?',
        a: '##[1:3] requires ack strictly 1, 2, or 3 cycles AFTER req (never same cycle); ##[0:3] also allows same-cycle combinational ack (T+0).'
      }
    },
    {
      id: 'fifo_no_ovf',
      title: 'FIFO Overflow Prohibition',
      category: 'FIFO Design',
      operator: 'Safety (!A)',
      sva: `assert property (@(posedge clk) disable iff (!rst_n)\n  !(wr_en && full && !rd_en)\n);`,
      plain: 'A write request must never push into a FULL FIFO when no simultaneous read is freeing a slot.',
      trap: 'Forgetting && !rd_en flags false errors on architectures that legally allow simultaneous push+pop at full depth (or strict drop-on-full guards).',
      signals: [
        { key: 'wr_en', label: 'wr_en', kind: 'bit' },
        { key: 'full',  label: 'full',  kind: 'bit' },
        { key: 'rd_en', label: 'rd_en', kind: 'bit' }
      ],
      presets: {
        pass:    { wr_en: [1, 1, 0, 1, 0, 0, 1, 0], full: [0, 0, 1, 1, 1, 0, 0, 0], rd_en: [0, 0, 0, 1, 1, 0, 0, 0] },
        fail:    { wr_en: [1, 1, 1, 0, 0, 0, 0, 0], full: [0, 0, 1, 1, 0, 0, 0, 0], rd_en: [0, 0, 0, 1, 0, 0, 0, 0] },
        vacuous: { wr_en: [0, 0, 0, 0, 0, 0, 0, 0], full: [0, 0, 0, 0, 0, 0, 0, 0], rd_en: [0, 0, 0, 0, 0, 0, 0, 0] }
      },
      interview: {
        q: 'Why check disable iff (!rst_n) on every synchronous SVA property?',
        a: 'During active reset, internal pointers and control flops may initialize asymmetrically; disabling checks during reset avoids bogus X/glitch failures.'
      }
    },
    {
      id: 'fifo_no_unf',
      title: 'FIFO Underflow Prohibition',
      category: 'FIFO Design',
      operator: 'Safety (!A)',
      sva: `assert property (@(posedge clk) disable iff (!rst_n)\n  !(rd_en && empty)\n);`,
      plain: 'A read request must never pop from an EMPTY FIFO (prevents garbage output & backward pointer wrap).',
      trap: 'Checking rd_en without qualifying !rst_n can trigger spurious failures right as reset deasserts.',
      signals: [
        { key: 'rd_en', label: 'rd_en', kind: 'bit' },
        { key: 'empty', label: 'empty', kind: 'bit' }
      ],
      presets: {
        pass:    { rd_en: [0, 0, 1, 1, 0, 0, 1, 0], empty: [1, 0, 0, 0, 1, 0, 0, 1] },
        fail:    { rd_en: [0, 1, 1, 0, 0, 0, 0, 0], empty: [1, 1, 0, 0, 1, 1, 0, 0] },
        vacuous: { rd_en: [0, 0, 0, 0, 0, 0, 0, 0], empty: [1, 1, 1, 1, 1, 1, 1, 1] }
      },
      interview: {
        q: 'Should an underflow assertion be placed on raw rd_en or internal pop_fire?',
        a: 'Monitor the consumer interface contract (raw rd_en && empty) if the upstream must never read empty; verify internal pop_fire separately for safe masking.'
      }
    },
    {
      id: 'gray_onehot0',
      title: 'Gray-Code Pointer ±1 Bit ($onehot0)',
      category: 'CDC / FIFO',
      operator: '$onehot0 & $past',
      sva: `assert property (@(posedge wr_clk) disable iff (!rst_n)\n  $onehot0(wr_gray ^ $past(wr_gray))\n);`,
      plain: 'Between consecutive clock edges, a Gray-coded pointer may change AT MOST 1 bit (0 bits if held, 1 bit if incremented — never 2+ bits!).',
      trap: 'Using $onehot instead of $onehot0 falsely fails on every idle cycle where wr_gray holds steady (0 bits changed).',
      signals: [
        { key: 'wr_gray', label: 'wr_gray', kind: 'bus', options: ['0000', '0001', '0011', '0010', '0110', '1111'] }
      ],
      presets: {
        pass:    { wr_gray: ['0000', '0001', '0001', '0011', '0010', '0110', '0110', '0110'] },
        fail:    { wr_gray: ['0000', '0001', '0010', '0011', '1111', '1111', '1111', '1111'] },
        vacuous: { wr_gray: ['0000', '0000', '0000', '0000', '0000', '0000', '0000', '0000'] }
      },
      interview: {
        q: 'Why does $onehot0(ptr ^ $past(ptr)) NOT prove an async FIFO is completely CDC-safe?',
        a: 'It proves single-bit RTL transitions at the launch flop, but you still need bounded routing skew (set_max_delay -datapath_only) and a glitch-free registered launch.'
      }
    }
  ];

  function evaluateProperty(prop, trace) {
    const n = CYCLES;
    const cycles = [];
    const failCycles = [];
    let passCount = 0;
    let vacCount = 0;
    let pendingCount = 0;

    for (let t = 0; t < n; t++) {
      let outcome = 'PASS';
      let ant = false;
      let detail = '';

      if (prop.id === 'axi_valid_hold') {
        ant = Boolean(trace.WVALID[t] && !trace.WREADY[t]);
        if (!ant) {
          outcome = 'VACUOUS';
          detail = `WVALID=${trace.WVALID[t]}, WREADY=${trace.WREADY[t]} (no stall).`;
        } else if (t + 1 >= n) {
          outcome = 'PENDING';
          detail = 'Stall at final cycle T7 — next cycle outside finite trace.';
        } else {
          const ok = Boolean(trace.WVALID[t + 1] && trace.WDATA[t + 1] === trace.WDATA[t]);
          outcome = ok ? 'PASS' : 'FAIL';
          detail = ok
            ? `Held WVALID=1 & WDATA=${trace.WDATA[t]} at T${t + 1}.`
            : `Violation at T${t + 1}: WVALID=${trace.WVALID[t + 1]}, WDATA=${trace.WDATA[t]}→${trace.WDATA[t + 1]}.`;
        }
      } else if (prop.id === 'apb_setup_access') {
        ant = Boolean(trace.PSEL[t] && !trace.PENABLE[t]);
        if (!ant) {
          outcome = 'VACUOUS';
          detail = 'Not in SETUP phase.';
        } else if (t + 1 >= n) {
          outcome = 'PENDING';
          detail = 'SETUP at final cycle T7 — ACCESS check outside trace.';
        } else {
          const ok = Boolean(trace.PSEL[t + 1] && trace.PENABLE[t + 1]);
          outcome = ok ? 'PASS' : 'FAIL';
          detail = ok
            ? `Entered ACCESS (PSEL=1, PENABLE=1) at T${t + 1}.`
            : `Violation at T${t + 1}: PSEL=${trace.PSEL[t + 1]}, PENABLE=${trace.PENABLE[t + 1]}.`;
        }
      } else if (prop.id === 'req_ack_within') {
        ant = Boolean(trace.req[t]);
        if (!ant) {
          outcome = 'VACUOUS';
          detail = 'req=0 (antecedent false).';
        } else {
          const hit = [1, 2, 3].find((d) => (t + d < n) && trace.ack[t + d]);
          if (hit) {
            outcome = 'PASS';
            detail = `ack=1 arrived at T${t + hit} (+${hit} cyc).`;
          } else if (t + 3 >= n) {
            outcome = 'PENDING';
            detail = `Window [T${t + 1}..T${t + 3}] extends past trace end T${n - 1}.`;
          } else {
            outcome = 'FAIL';
            detail = `No ack in T${t + 1}..T${t + 3}!`;
          }
        }
      } else if (prop.id === 'fifo_no_ovf') {
        const bad = Boolean(trace.wr_en[t] && trace.full[t] && !trace.rd_en[t]);
        ant = Boolean(trace.wr_en[t] && trace.full[t]);
        outcome = bad ? 'FAIL' : (ant ? 'PASS' : 'PASS');
        detail = bad ? 'OVERFLOW: wr_en=1 while full=1 and rd_en=0!' : (ant ? 'Safe simultaneous R+W at full depth.' : 'No overflow condition.');
      } else if (prop.id === 'fifo_no_unf') {
        const bad = Boolean(trace.rd_en[t] && trace.empty[t]);
        ant = Boolean(trace.rd_en[t]);
        outcome = bad ? 'FAIL' : (ant ? 'PASS' : 'VACUOUS');
        detail = bad ? 'UNDERFLOW: rd_en=1 while empty=1!' : (ant ? 'Valid read (empty=0).' : 'rd_en=0 (idle).');
      } else if (prop.id === 'gray_onehot0') {
        if (t === 0) {
          outcome = 'VACUOUS';
          detail = 'T0 initial sample ($past unavailable).';
        } else {
          const prev = parseInt(trace.wr_gray[t - 1], 2) || 0;
          const cur = parseInt(trace.wr_gray[t], 2) || 0;
          const diff = popcount(prev ^ cur);
          if (diff <= 1) {
            outcome = diff === 0 ? 'PASS' : 'PASS';
            detail = diff === 0 ? `Held steady (${trace.wr_gray[t]}).` : `Clean 1-bit Δ (${trace.wr_gray[t - 1]}→${trace.wr_gray[t]}).`;
          } else {
            outcome = 'FAIL';
            detail = `${diff} bits changed (${trace.wr_gray[t - 1]}→${trace.wr_gray[t]}) — violates Gray ±1!`;
          }
        }
      }

      if (outcome === 'PASS') passCount += 1;
      else if (outcome === 'FAIL') failCycles.push(t);
      else if (outcome === 'VACUOUS') vacCount += 1;
      else pendingCount += 1;

      cycles.push({ t, ant, outcome, detail });
    }

    let status = 'VACUOUS';
    if (failCycles.length > 0) status = 'FAIL';
    else if (passCount > 0) status = 'PASS';
    else if (pendingCount > 0) status = 'PENDING';

    return { status, cycles, failCycles, passCount, vacCount, pendingCount };
  }

  function buildEvalSvg(prop, trace, res) {
    const cw = 64, padL = 96, rowH = 38, topY = 28;
    const W = padL + CYCLES * cw + 16;
    const H = topY + (prop.signals.length + 1) * rowH + 22;

    let grid = '';
    for (let t = 0; t < CYCLES; t++) {
      const x = padL + t * cw;
      const out = res.cycles[t].outcome;
      const badgeCol = out === 'FAIL' ? '#fb7185' : out === 'PASS' ? '#34d399' : out === 'PENDING' ? '#fbbf24' : '#6e83a6';
      const bgFill = out === 'FAIL' ? 'rgba(251,113,133,0.12)' : out === 'PASS' ? 'rgba(52,211,153,0.06)' : 'transparent';
      grid += `<rect x="${x}" y="18" width="${cw}" height="${H - 40}" fill="${bgFill}"/>`;
      grid += `<line x1="${x}" y1="18" x2="${x}" y2="${H - 22}" stroke="rgba(148,163,184,0.18)" stroke-dasharray="3 3"/>`;
      grid += `<text x="${x + cw / 2}" y="13" fill="${badgeCol}" font-size="8.5" font-family="monospace" font-weight="800" text-anchor="middle">${out === 'VACUOUS' ? 'VAC' : out}</text>`;
      grid += `<text x="${x + cw / 2}" y="${H - 6}" fill="#94a3b8" font-size="9.5" font-family="monospace" text-anchor="middle">T${t}</text>`;
    }

    let rows = '';
    // Clock row
    const clkBy = topY + 24;
    rows += `<text x="8" y="${clkBy - 7}" fill="#e2e8f0" font-size="10" font-family="monospace" font-weight="700">clk</text>`;
    const cPts = [];
    for (let t = 0; t < CYCLES; t++) {
      const x = padL + t * cw;
      cPts.push(`${x},${clkBy}`, `${x},${clkBy - 20}`, `${x + cw / 2},${clkBy - 20}`, `${x + cw / 2},${clkBy}`, `${x + cw},${clkBy}`);
    }
    rows += `<polyline fill="none" stroke="#e2e8f0" stroke-width="2" points="${cPts.join(' ')}"/>`;

    prop.signals.forEach((sig, si) => {
      const by = topY + (si + 1) * rowH + 24;
      const col = si % 2 === 0 ? '#38bdf8' : '#a78bfa';
      rows += `<text x="8" y="${by - 7}" fill="${col}" font-size="10" font-family="monospace" font-weight="700">${S.escXml(sig.label)}</text>`;
      if (sig.kind === 'bus') {
        for (let t = 0; t < CYCLES; t++) {
          const x = padL + t * cw + 3;
          const isBad = res.cycles[t].outcome === 'FAIL';
          rows += `<rect x="${x}" y="${by - 21}" width="${cw - 6}" height="22" rx="4" fill="${isBad ? 'rgba(251,113,133,0.18)' : 'rgba(56,189,248,0.12)'}" stroke="${isBad ? '#fb7185' : col}" stroke-width="1.4"/>`;
          rows += `<text x="${x + (cw - 6) / 2}" y="${by - 6}" fill="${isBad ? '#fb7185' : col}" font-size="9" font-family="monospace" font-weight="800" text-anchor="middle">${S.escXml(trace[sig.key][t])}</text>`;
        }
      } else {
        const pts = [];
        for (let t = 0; t < CYCLES; t++) {
          const x0 = padL + t * cw;
          const y = trace[sig.key][t] ? (by - 20) : by;
          pts.push(`${x0},${y}`, `${x0 + cw},${y}`);
        }
        rows += `<polyline fill="none" stroke="${col}" stroke-width="2.4" points="${pts.join(' ')}"/>`;
      }
    });

    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${S.escXml(prop.title)}">${grid}${rows}</svg>`;
  }

  let activeId = PROPERTIES[0].id;
  let traceMap = {};

  function getTrace(prop, presetName) {
    if (presetName && prop.presets[presetName]) {
      const copy = {};
      Object.keys(prop.presets[presetName]).forEach((k) => { copy[k] = prop.presets[presetName][k].slice(); });
      traceMap[prop.id] = copy;
    } else if (!traceMap[prop.id]) {
      return getTrace(prop, 'pass');
    }
    return traceMap[prop.id];
  }

  function render(mount) {
    if (!mount) return;
    const prop = PROPERTIES.find((p) => p.id === activeId) || PROPERTIES[0];
    const trace = getTrace(prop);
    const res = evaluateProperty(prop, trace);

    const statusBadge = res.status === 'FAIL'
      ? `<span class="badge badge-rose mono">FAIL @ ${res.failCycles.map((t) => 'T' + t).join(', ')}</span>`
      : res.status === 'PASS'
        ? `<span class="badge badge-emerald mono">PASS (${res.passCount} active)</span>`
        : res.status === 'PENDING'
          ? `<span class="badge badge-amber mono">PENDING (trace end)</span>`
          : `<span class="badge badge-neutral mono">VACUOUS PASS (${res.vacCount})</span>`;

    const stimRows = prop.signals.map((sig) => `
      <tr>
        <td class="mono" style="font-weight:700;color:var(--primary)">${S.esc(sig.label)}</td>
        ${Array.from({ length: CYCLES }, (_, t) => {
          const val = trace[sig.key][t];
          if (sig.kind === 'bus') {
            return `<td><button type="button" class="pg-bit-btn high" style="width:auto;min-width:44px;padding:0 5px;font-size:0.7rem" data-sva-k="${S.esc(sig.key)}" data-sva-t="${t}">${S.esc(val)}</button></td>`;
          }
          return `<td><button type="button" class="pg-bit-btn ${val ? 'high' : 'low'}" data-sva-k="${S.esc(sig.key)}" data-sva-t="${t}">${val ? 1 : 0}</button></td>`;
        }).join('')}
      </tr>
    `).join('');

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">SVA Assertion Lab</span>
              <span class="badge badge-neutral">${S.esc(prop.category)}</span>
              <span class="badge badge-primary mono">${S.esc(prop.operator)}</span>
              ${statusBadge}
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">${S.esc(prop.title)}</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">${S.esc(prop.plain)}</p>
          </div>
          <select class="select" id="svaPropSel" style="width:auto;min-width:210px" aria-label="Select SVA property">
            ${PROPERTIES.map((p) => `<option value="${S.esc(p.id)}" ${p.id === prop.id ? 'selected' : ''}>${S.esc(p.title)}</option>`).join('')}
          </select>
        </div>

        <div class="lab-honesty-note">
          <strong>Evaluation Scope:</strong> Deterministic JavaScript finite-trace evaluator (T0–T7) for learning SVA semantics. It does <strong>not</strong> run formal proofs or replace VCS, Questa, Xcelium, Verilator, or JasperGold.
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn btn-sm btn-emerald" data-sva-pre="pass">Load Pass Trace</button>
          <button type="button" class="btn btn-sm btn-danger" data-sva-pre="fail">Load Fail Trace</button>
          <button type="button" class="btn btn-sm" data-sva-pre="vacuous">Load Vacuous Trace</button>
        </div>

        <div class="cdclab-code-card fixed">
          <div class="cdclab-code-head"><span>SYSTEMVERILOG ASSERTION</span></div>
          <pre><code>${S.esc(prop.sva)}</code></pre>
        </div>

        <div class="data-table-wrap">
          <table class="data-table pg-stim-table">
            <thead><tr><th>Signal (tap to toggle)</th>${Array.from({ length: CYCLES }, (_, t) => `<th class="mono">T${t}</th>`).join('')}</tr></thead>
            <tbody>${stimRows}</tbody>
          </table>
        </div>

        <div class="wavesim-svg-wrap">${buildEvalSvg(prop, trace, res)}</div>

        <div class="eng-truth-wrap">
          <table class="eng-truth-table">
            <thead><tr><th>Clock</th><th>Outcome</th><th>Cycle Evaluation</th></tr></thead>
            <tbody>
              ${res.cycles.map((c) => `
                <tr class="${c.outcome === 'FAIL' ? 'eng-row-active' : ''}">
                  <td class="mono">T${c.t}</td>
                  <td class="mono" style="color:${c.outcome === 'FAIL' ? 'var(--rose)' : c.outcome === 'PASS' ? 'var(--emerald)' : c.outcome === 'PENDING' ? 'var(--amber)' : 'var(--text-3)'};font-weight:800">${c.outcome}</td>
                  <td style="text-align:left;white-space:normal">${S.esc(c.detail)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="cdclab-tip" style="margin:0;border-left-color:var(--amber)">
          <strong>Common DV Trap:</strong> ${S.esc(prop.trap)}
        </div>

        <details class="eng-faq-item">
          <summary>Interview Question: ${S.esc(prop.interview.q)}</summary>
          <p>${S.esc(prop.interview.a)}</p>
        </details>
      </div>
    `;

    mount.querySelector('#svaPropSel').addEventListener('change', (e) => { activeId = e.target.value; render(mount); });
    mount.querySelectorAll('[data-sva-pre]').forEach((b) => {
      b.addEventListener('click', () => { getTrace(prop, b.dataset.svaPre); render(mount); });
    });
    mount.querySelectorAll('[data-sva-k]').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.svaK;
        const t = Number(b.dataset.svaT);
        const sig = prop.signals.find((s) => s.key === k);
        if (!sig) return;
        if (sig.kind === 'bus') {
          const idx = sig.options.indexOf(trace[k][t]);
          trace[k][t] = sig.options[(idx + 1) % sig.options.length];
        } else {
          trace[k][t] = trace[k][t] ? 0 : 1;
        }
        render(mount);
      });
    });
  }

  return { PROPERTIES, evaluateProperty, render };
})();
