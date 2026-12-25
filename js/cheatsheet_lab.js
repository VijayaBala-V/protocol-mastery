'use strict';
/**
 * PM.CheatLab — Interview Whiteboard & Quick-Reference Cheat Sheets (PM 2.0 — Feature F11)
 *
 * Covers:
 *   1) 6 compact offline semiconductor cheat sheets (AXI4, CDC, STA/SDC, Verilog, APB/AHB, FIFO/Gray)
 *   2) Structured 5-stage Whiteboard Interview Timer (Clarify → Block Diagram → Edge Cases → Timing → Verify)
 *
 * Low-RAM Android design: pure Vanilla JS, single safe timer auto-stopped on detach/hide/switch.
 */
window.PM = window.PM || {};

PM.CheatLab = (function () {
  const S = PM.Sec;
  let subTab = 'sheets'; // 'sheets' | 'wb'
  let wbPromptIdx = 0;
  let wbStageIdx = 0;
  let wbSec = 300;
  let wbTimer = null;
  let wbNotes = '';

  function stop() {
    if (wbTimer) {
      clearInterval(wbTimer);
      wbTimer = null;
    }
  }

  const SHEETS = [
    {
      id: 'cs_axi',
      title: 'AMBA AXI4 Quick Rules',
      tag: 'AXI4',
      lines: [
        '5 independent VALID/READY channels: AW, W, B, AR, R.',
        'Transfer occurs ONLY when VALID && READY at posedge ACLK.',
        'VALID must NEVER wait for READY (deadlock rule).',
        'While VALID=1 && READY=0, VALID and payload MUST remain stable.',
        'Bursts MUST NOT cross a 4KB (0x1000) address boundary.',
        'WRAP bursts allow only 2, 4, 8, or 16 beats & aligned start addr.',
        'Write: 1 BRESP per burst. Read: per-beat RRESP + RLAST on final beat.',
        'Responses: OKAY (00), EXOKAY (01), SLVERR (10), DECERR (11).'
      ]
    },
    {
      id: 'cs_cdc',
      title: 'CDC & RDC Structure Matrix',
      tag: 'CDC / RDC',
      lines: [
        '1-bit slow level       → 2-FF sync (CDC-SYNC-01). Fan out from FF2 ONLY!',
        '1-bit fast→slow pulse  → Toggle sync + 2-FF + XOR edge detect (CDC-PULSE-01).',
        'Multi-bit infrequent   → DMUX (hold data static, sync 1-bit enable).',
        'Multi-bit w/ backpres. → Req/Ack 4-phase handshake synchronizer.',
        'Multi-bit streaming    → Power-of-2 Async FIFO w/ registered Gray pointers.',
        'Same clk, diff resets  → RDC hazard: isolate/sequence or sync reset bridge.',
        'Never feed combinational logic directly into synchronizer FF1.',
        'Bound Gray pointer skew with set_max_delay -datapath_only < 1 launch clk.'
      ]
    },
    {
      id: 'cs_sta',
      title: 'STA Equations & SDC Essentials',
      tag: 'STA / SDC',
      lines: [
        'Setup Req  = T_clk + t_skew − t_su − t_unc_setup',
        'Setup Arr  = t_cq_max + t_comb_max  |  Slack = Req − Arr',
        'Hold Arr   = t_cq_min + t_comb_min  |  Req = t_skew + t_h + t_unc_hold',
        'Hold Slack = Arr − Req  (independent of T_clk!)',
        'Fmax (MHz) = 1000 / (t_cq_max + t_comb_max + t_su + t_unc − t_skew)',
        'Multicycle: ALWAYS pair -setup N with -hold (N−1) for 0 ns hold anchor.',
        'Async clocks: set_clock_groups -asynchronous (never fake CDC hardware!).',
        'Gray buses: set_max_delay -datapath_only (NOT blind set_false_path).'
      ]
    },
    {
      id: 'cs_vlog',
      title: 'SystemVerilog RTL Hygiene',
      tag: 'RTL / Lint',
      lines: [
        'always_ff   → Non-blocking (<=) strictly; single constant reset value.',
        'always_comb → Blocking (=) strictly; assign default at top (no latches).',
        'Avoid casex (X-propagation mismatch) and full_case / parallel_case pragmas.',
        'Mixing signed + unsigned promotes ENTIRE expression to unsigned!',
        'Use unsized fill literals (’0, ’1) for parameterizable widths.',
        'Never drive logic from multiple blocks; never gate clk with raw AND gate.',
        'Async-assert / sync-deassert reset bridge prevents recovery/removal bugs.'
      ]
    },
    {
      id: 'cs_apb',
      title: 'APB4 & AHB-Lite Cheat Sheet',
      tag: 'APB / AHB',
      lines: [
        'APB4: Non-pipelined 2-phase (IDLE → SETUP → ACCESS).',
        'APB4 SETUP: PSEL=1, PENABLE=0 (exact 1 cycle).',
        'APB4 Transfer completes ONLY when PSEL && PENABLE && PREADY.',
        'Hold PADDR/PWRITE/PWDATA/PSEL frozen during PREADY=0 wait states.',
        'Back-to-back APB4: ACCESS(done) → SETUP directly (skip IDLE).',
        'AHB-Lite: Pipelined Address & Data phases; stall freezes BOTH phases!'
      ]
    },
    {
      id: 'cs_fifo',
      title: 'FIFO Sizing & Gray Code',
      tag: 'FIFO / RAM',
      lines: [
        'Depth ≥ ceil(Burst − (Burst / f_wr) × f_rd_eff)  (+2..4 async margin).',
        'Sync pointer width: addr_bits + 1 extra MSB.',
        'EMPTY: wr_ptr == rd_ptr  |  FULL: MSB diff, lower bits equal.',
        'Bin → Gray: g = b ^ (b >> 1)   (always Hamming-distance 1 on power-of-2 wrap).',
        'Async FULL (Gray): wr_gray == {~rd_gray_sync[N:N-1], rd_gray_sync[N-2:0]}.',
        'Always handle simultaneous push+pop cleanly (count unchanged!).'
      ]
    }
  ];

  const WB_STAGES = [
    { name: '1. Clarify',       min: 5, prompt: 'Confirm widths, clock domains, throughput, latency, reset polarity, error handling, and assumptions.' },
    { name: '2. Block Diagram', min: 8, prompt: 'Sketch top-level ports, FSM states, pointers/FIFOs, registers, and data vs control paths.' },
    { name: '3. Corner Cases',  min: 7, prompt: 'Full/empty + simultaneous R/W, backpressure, unaligned/4KB wrap, reset mid-transfer, overflow.' },
    { name: '4. Timing / CDC',  min: 5, prompt: 'Critical path, pipelining, ICG clock gating, 2-FF/Gray/DMUX crossing, SDC max_delay constraints.' },
    { name: '5. Verification',  min: 5, prompt: 'Directed + random tests, SVA properties, functional covergroups, scoreboard reference model.' }
  ];

  const WB_PROMPTS = [
    { title: 'Design a Parameterized Async Gray FIFO', scope: 'Dual clocks (wr_clk / rd_clk), depth 2^N, almost-full/empty flags, zero overflow.' },
    { title: 'Design an AXI4-Lite to APB4 Bridge', scope: 'Handle backpressure, PREADY wait states, PSLVERR → SLVERR mapping, zero deadlock.' },
    { title: 'Design a 4-Requester Round-Robin Arbiter', scope: 'Single-cycle grant, starvation-free mask rotation, back-to-back request handling.' },
    { title: 'Design a Sync Pulse Synchronizer w/ Busy', scope: 'Fast-to-slow clock domain, prevent dropped pulses using toggle + feedback ack.' }
  ];

  function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function renderSheets() {
    return `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
        ${SHEETS.map((sh) => `
          <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
              <strong style="font-size:0.92rem">${S.esc(sh.title)}</strong>
              <button type="button" class="btn btn-sm btn-ghost" data-cs-copy="${S.esc(sh.id)}" style="padding:2px 8px;font-size:0.68rem">Copy</button>
            </div>
            <ul style="margin:0;padding-left:16px;font-size:0.79rem;line-height:1.5;color:var(--text-2)" class="mono">
              ${sh.lines.map((ln) => `<li style="margin-bottom:3px">${S.esc(ln)}</li>`).join('')}
            </ul>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderWb() {
    const pr = WB_PROMPTS[wbPromptIdx % WB_PROMPTS.length];
    const st = WB_STAGES[wbStageIdx % WB_STAGES.length];
    return `
      <div class="lab-controls-grid">
        <div class="field"><label for="wbPrSel">Whiteboard Prompt</label>
          <select class="select" id="wbPrSel">
            ${WB_PROMPTS.map((p, i) => `<option value="${i}" ${i === wbPromptIdx ? 'selected' : ''}>${S.esc(p.title)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Stage Timer</label>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span class="badge badge-primary mono" style="font-size:0.9rem;padding:6px 10px">${fmtMMSS(wbSec)}</span>
            <button type="button" class="btn btn-sm ${wbTimer ? 'btn-danger' : 'btn-emerald'}" id="wbToggleBtn">${wbTimer ? 'Pause' : 'Start'}</button>
            <button type="button" class="btn btn-sm btn-ghost" id="wbRstBtn">Reset</button>
          </div>
        </div>
      </div>
      <div class="panel" style="padding:12px;background:var(--surface-2)">
        <strong style="font-size:0.95rem">${S.esc(pr.title)}</strong>
        <p style="margin:4px 0 0;font-size:0.83rem;color:var(--text-2)">${S.esc(pr.scope)}</p>
      </div>
      <div class="cdclab-tabs">
        ${WB_STAGES.map((s, i) => `<button type="button" class="cdclab-tab ${i === wbStageIdx ? 'active' : ''}" data-wb-st="${i}">${S.esc(s.name)} (${s.min}m)</button>`).join('')}
      </div>
      <div class="cdclab-tip" style="margin:0"><strong>Focus (${S.esc(st.name)}):</strong> ${S.esc(st.prompt)}</div>
      <textarea class="textarea mono" id="wbNotesIn" maxlength="4000" placeholder="Scratchpad: ports, states, equations, corner cases…" style="min-height:130px;background:var(--code-bg);color:var(--code-text)">${S.esc(wbNotes)}</textarea>
    `;
  }

  function render(mount, opts) {
    if (!mount) return;
    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Interview Prep &amp; Reference</span>
              <span class="badge badge-neutral">Offline Ready</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">Quick-Reference Cheat Sheets &amp; Whiteboard Timer</h2>
          </div>
          <div class="cdclab-tabs">
            <button type="button" class="cdclab-tab ${subTab === 'sheets' ? 'active' : ''}" data-cs-tab="sheets">Cheat Sheets (${SHEETS.length})</button>
            <button type="button" class="cdclab-tab ${subTab === 'wb' ? 'active' : ''}" data-cs-tab="wb">Whiteboard Mode</button>
          </div>
        </div>
        ${subTab === 'sheets' ? renderSheets() : renderWb()}
      </div>
    `;

    mount.querySelectorAll('[data-cs-tab]').forEach((b) => {
      b.addEventListener('click', () => { stop(); subTab = b.dataset.csTab; render(mount, opts); });
    });
    mount.querySelectorAll('[data-cs-copy]').forEach((b) => {
      b.addEventListener('click', () => {
        const sh = SHEETS.find((x) => x.id === b.dataset.csCopy);
        if (!sh) return;
        const txt = `${sh.title}\n` + sh.lines.map((l) => `- ${l}`).join('\n');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).catch(() => {});
        }
        if (opts && typeof opts.onToast === 'function') opts.onToast(`Copied ${sh.title}!`, 'success');
      });
    });

    const prSel = mount.querySelector('#wbPrSel');
    if (prSel) prSel.addEventListener('change', (e) => { stop(); wbPromptIdx = Number(e.target.value) || 0; render(mount, opts); });
    mount.querySelectorAll('[data-wb-st]').forEach((b) => {
      b.addEventListener('click', () => {
        stop();
        wbStageIdx = Number(b.dataset.wbSt) || 0;
        wbSec = WB_STAGES[wbStageIdx].min * 60;
        render(mount, opts);
      });
    });
    const notesIn = mount.querySelector('#wbNotesIn');
    if (notesIn) notesIn.addEventListener('input', (e) => { wbNotes = e.target.value; });
    const tBtn = mount.querySelector('#wbToggleBtn');
    if (tBtn) tBtn.addEventListener('click', () => {
      if (wbTimer) { stop(); render(mount, opts); return; }
      wbTimer = setInterval(() => {
        if (!document.body.contains(mount) || document.visibilityState === 'hidden') { stop(); return; }
        if (wbSec > 0) wbSec -= 1;
        else stop();
        render(mount, opts);
      }, 1000);
      render(mount, opts);
    });
    const rBtn = mount.querySelector('#wbRstBtn');
    if (rBtn) rBtn.addEventListener('click', () => { stop(); wbSec = WB_STAGES[wbStageIdx].min * 60; render(mount, opts); });
  }

  return { SHEETS, WB_STAGES, WB_PROMPTS, stop, render };
})();
