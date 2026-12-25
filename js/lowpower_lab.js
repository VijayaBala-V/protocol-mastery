'use strict';
/**
 * PM.LowPowerLab — Interactive Low-Power Design Lab (PM 2.0 — Feature F7)
 *
 * Covers:
 *   1) Integrated Clock Gating (ICG) vs Glitchy AND-Gate Clock (reuses PM.WaveformEngine)
 *   2) Switched Power Domain (PD_SW -> PD_ON) Sequencing: Save, Isolate, Power Off,
 *      Power On, Restore, Reset, Release Isolation + live hazard checks
 *   3) Conceptual UPF Power-Intent Reference & Interview Q&A
 *
 * Low-RAM Android design: pure deterministic JS + inline SVG, renders lazily.
 * Clearly labeled as an educational model (NOT VCS NLP / UPF sign-off / PrimePower).
 */
window.PM = window.PM || {};

PM.LowPowerLab = (function () {
  const S = PM.Sec;
  let subTab = 'seq'; // 'icg' | 'seq' | 'upf'
  let seqIdx = 0;
  let isoEn = true;
  let retEn = true;
  let miniPlayer = null;

  function stop() {
    if (miniPlayer && typeof miniPlayer.stop === 'function') {
      miniPlayer.stop();
      miniPlayer = null;
    }
  }

  const ICG_WAVE = {
    id: 'lp_icg_wave',
    title: 'Integrated Clock Gating (Latch-Based ICG) vs Raw AND Gate',
    protocol: 'Low-Power Clock',
    periodNs: 4,
    validSig: '',
    readySig: '',
    correct: {
      label: 'ICG Cell (Clean) ✓',
      notes: [
        'T0 (0 ns): clk=0 — neg-edge latch transparent; en=1 captured cleanly.',
        'T1 (4 ns): clk=1 — latch HOLDS en_lat=1; en glitches mid-HIGH have ZERO effect on gclk!',
        'T2 (8 ns): clk=0 — en drops to 0; gclk stays cleanly LOW.',
        'T3 (12 ns): clk=1 — en_lat=0 blocks rising pulse cleanly (zero runt pulse!).'
      ],
      signals: [
        { name: 'clk',    kind: 'clk', role: 'Root clock',          color: '#e2e8f0', vals: [0,1,0,1] },
        { name: 'en',     kind: 'bit', role: 'Enable (changes mid)',color: '#38bdf8', vals: [1,1,0,0] },
        { name: 'en_lat', kind: 'bit', role: 'Neg-edge latch Q',    color: '#fbbf24', vals: [1,1,0,0] },
        { name: 'gclk',   kind: 'bit', role: 'Clean gated clock',   color: '#34d399', vals: [0,1,0,0] }
      ]
    },
    incorrect: {
      label: 'Raw AND (Glitch!) ✗',
      notes: [
        'T0 (0 ns): clk=0, en=1.',
        'T1 (4 ns): clk=1, en toggles mid-HIGH → RUNT GLITCH pulse straight onto gclk!',
        'T2 (8 ns): False extra clock edge advances FFs unexpectedly!',
        'T3 (12 ns): Breaks STA/hold closure & corrupts silicon state.'
      ],
      signals: [
        { name: 'clk',  kind: 'clk', role: 'Root clock',      color: '#e2e8f0', vals: [0,1,0,1] },
        { name: 'en',   kind: 'bit', role: 'Glitchy enable!', color: '#fb7185', vals: [1,0,1,0], badIdx: [1] },
        { name: 'gclk', kind: 'bus', role: 'Runt pulse!',     color: '#fb7185', vals: ['0','GLITCH!','0','0'], badIdx: [1] }
      ]
    }
  };

  const PWR_SEQ = [
    { id: 'ACTIVE',      lbl: 'ACTIVE',       pd: 'ON',  iso: 0, ret: 0, rst: 0, note: 'Both PD_SW and PD_ON powered and running normally.' },
    { id: 'SAVE_RET',    lbl: 'SAVE_RET',     pd: 'ON',  iso: 0, ret: 1, rst: 0, note: 'Assert SAVE so retention flip-flops latch state into always-on balloon latches.' },
    { id: 'ISOLATE',     lbl: 'ISOLATE',      pd: 'ON',  iso: 1, ret: 0, rst: 0, note: 'Clamp PD_SW outputs to safe constant (0/1) BEFORE dropping power — blocks X-propagation!' },
    { id: 'ASSERT_RST',  lbl: 'ASSERT_RST',   pd: 'ON',  iso: 1, ret: 0, rst: 1, note: 'Hold PD_SW logic in reset cleanly before power switch opens.' },
    { id: 'POWER_OFF',   lbl: 'POWER_OFF',    pd: 'OFF', iso: 1, ret: 0, rst: 1, note: 'Power switch cuts VDD_SW; PD_SW internal rails collapse (near-zero leakage).' },
    { id: 'POWER_ON',    lbl: 'POWER_ON',     pd: 'ON',  iso: 1, ret: 0, rst: 1, note: 'Ramp VDD_SW back up while isolation stays ON and reset remains asserted.' },
    { id: 'RESTORE',     lbl: 'RESTORE',      pd: 'ON',  iso: 1, ret: 1, rst: 1, note: 'Assert RESTORE to reload saved state from always-on retention latches.' },
    { id: 'DEASSERT_RST',lbl: 'DEASSERT_RST', pd: 'ON',  iso: 1, ret: 0, rst: 0, note: 'Release reset cleanly after power & retention state stabilize.' },
    { id: 'RELEASE_ISO', lbl: 'RELEASE_ISO',  pd: 'ON',  iso: 0, ret: 0, rst: 0, note: 'Drop isolation clamp — PD_SW safely resumes driving PD_ON!' }
  ];

  function checkPowerSeq(opts) {
    const iso = Boolean(opts && opts.isoEnabled);
    const ret = Boolean(opts && opts.retEnabled);
    const hazards = [];
    if (!iso) hazards.push('X-LEAK HAZARD: Powering down PD_SW without Isolation clamps lets floating X/crowbar voltages corrupt PD_ON!');
    if (!ret) hazards.push('STATE-LOSS HAZARD: Without Retention save/restore, all PD_SW flip-flop state is lost on wake-up (must cold-reboot!).');
    return { safe: hazards.length === 0, hazards };
  }

  const UPF_SNIPPET = `# Conceptual IEEE 1801 UPF Power-Intent Sketch (verify in your low-power flow)
create_power_domain PD_TOP -include_scope
create_power_domain PD_SW  -elements {u_accel}

# Isolation cell clamping PD_SW -> PD_ON outputs to 0 when sleep_iso=1
set_isolation iso_sw -domain PD_SW -clamp_value 0 -applies_to outputs \\
  -isolation_signal sleep_iso -isolation_sense high -location parent

# Retention registers preserving state on always-on backup rail
set_retention ret_sw -domain PD_SW -retention_supply_set ss_aon \\
  -save_signal {ret_save high} -restore_signal {ret_restore high}

# Level shifter for differing voltage domains (e.g., 0.75V <-> 0.90V)
set_level_shifter ls_sw -domain PD_SW -applies_to outputs -rule low_to_high`;

  function buildDomainSvg(step, isoOk, retOk) {
    const pdCol = step.pd === 'OFF' ? '#6e83a6' : '#34d399';
    const isoActive = step.iso && isoOk;
    const isoCol = isoActive ? '#fbbf24' : (!isoOk && step.pd === 'OFF' ? '#fb7185' : '#38bdf8');
    return `
      <div class="eng-svg-box">
        <svg viewBox="0 0 700 156" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Switchable Power Domain PD_SW to Always-On PD_ON">
          <rect x="20" y="18" width="210" height="118" rx="10" fill="${step.pd === 'OFF' ? 'rgba(100,116,139,0.12)' : 'rgba(52,211,153,0.12)'}" stroke="${pdCol}" stroke-width="2" stroke-dasharray="${step.pd === 'OFF' ? '5 4' : 'none'}"/>
          <text x="125" y="42" fill="${pdCol}" font-size="11" font-family="monospace" font-weight="800" text-anchor="middle">PD_SW (${step.pd})</text>
          <rect x="52" y="58" width="146" height="58" rx="6" fill="rgba(56,189,248,0.1)" stroke="${retOk ? '#a78bfa' : '#fb7185'}" stroke-width="1.6"/>
          <text x="125" y="84" fill="currentColor" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">${retOk ? 'RETENTION FFs' : 'STANDARD FFs'}</text>
          <text x="125" y="100" fill="#94a3b8" font-size="8" font-family="monospace" text-anchor="middle">${step.ret ? 'SAVE/RESTORE!' : step.rst ? 'RESET=1' : 'rst=0'}</text>

          <rect x="292" y="48" width="116" height="62" rx="8" fill="rgba(251,191,36,0.14)" stroke="${isoCol}" stroke-width="2"/>
          <text x="350" y="75" fill="${isoCol}" font-size="9.5" font-family="monospace" font-weight="800" text-anchor="middle">ISO + LS</text>
          <text x="350" y="92" fill="#94a3b8" font-size="8" font-family="monospace" text-anchor="middle">${isoActive ? 'CLAMP=0 ✓' : (!isoOk && step.pd === 'OFF' ? 'X-LEAK!' : 'PASS-THRU')}</text>

          <rect x="470" y="18" width="210" height="118" rx="10" fill="rgba(56,189,248,0.1)" stroke="#38bdf8" stroke-width="2"/>
          <text x="575" y="42" fill="#38bdf8" font-size="11" font-family="monospace" font-weight="800" text-anchor="middle">PD_ON (ALWAYS-ON)</text>
          <text x="575" y="86" fill="currentColor" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">PMU / CPU / BUS</text>

          <line x1="230" y1="79" x2="292" y2="79" stroke="${isoCol}" stroke-width="2.2"/>
          <line x1="408" y1="79" x2="470" y2="79" stroke="${isoCol}" stroke-width="2.2"/>
        </svg>
      </div>
    `;
  }

  function renderSeq() {
    const step = PWR_SEQ[seqIdx % PWR_SEQ.length];
    const chk = checkPowerSeq({ isoEnabled: isoEn, retEnabled: retEn });
    return `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button type="button" class="btn btn-sm ${isoEn ? 'btn-emerald' : 'btn-danger'}" id="lpIsoBtn">Isolation Cells: ${isoEn ? 'ON' : 'SKIPPED!'}</button>
        <button type="button" class="btn btn-sm ${retEn ? 'btn-emerald' : 'btn-danger'}" id="lpRetBtn">Retention FFs: ${retEn ? 'ON' : 'SKIPPED!'}</button>
        <button type="button" class="btn btn-sm" id="lpPrevBtn" ${seqIdx === 0 ? 'disabled' : ''}>◀ Prev</button>
        <button type="button" class="btn btn-sm btn-primary" id="lpNextBtn" ${seqIdx >= PWR_SEQ.length - 1 ? 'disabled' : ''}>Next Step ▶</button>
        <button type="button" class="btn btn-sm btn-ghost" id="lpRstBtn">↺ Reset</button>
      </div>
      ${buildDomainSvg(step, isoEn, retEn)}
      ${chk.safe ? '' : `<div class="rtl-bug-card" style="margin:0">${chk.hazards.map((h) => `<div style="font-size:0.83rem">${S.esc(h)}</div>`).join('')}</div>`}
      <div class="eng-truth-wrap">
        <table class="eng-truth-table">
          <thead><tr><th>#</th><th>Phase</th><th>PD_SW</th><th>ISO</th><th>RET</th><th>RST</th></tr></thead>
          <tbody>
            ${PWR_SEQ.map((s, i) => `
              <tr class="${i === seqIdx ? 'eng-row-active' : ''}" data-lp-seq="${i}" style="cursor:pointer">
                <td class="mono">${i + 1}</td>
                <td class="mono" style="font-weight:700">${S.esc(s.lbl)}</td>
                <td class="mono">${s.pd}</td>
                <td class="mono">${isoEn ? s.iso : 'OFF!'}</td>
                <td class="mono">${retEn ? s.ret : 'OFF!'}</td>
                <td class="mono">${s.rst}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="cdclab-tip" style="margin:0"><strong>Step ${seqIdx + 1}/${PWR_SEQ.length} (${S.esc(step.lbl)}):</strong> ${S.esc(step.note)}</div>
    `;
  }

  function renderUpf() {
    return `
      <div class="cdclab-code-card fixed">
        <div class="cdclab-code-head"><span>CONCEPTUAL UPF POWER INTENT</span></div>
        <pre><code>${S.esc(UPF_SNIPPET)}</code></pre>
      </div>
      <details class="eng-faq-item">
        <summary>Interview Question: Why must Isolation assert BEFORE power shuts off, and release AFTER reset/restore?</summary>
        <p>When VDD_SW drops, internal nets collapse to undefined voltages that can propagate X values and cause static crowbar current in PD_ON input gates. Keeping ISO clamped until PD_SW power, retention restore, and reset deassertion finish guarantees clean logic edges.</p>
      </details>
      <details class="eng-faq-item">
        <summary>Interview Question: When do you choose dynamic clock gating vs power gating?</summary>
        <p>Clock gating (ICG) cuts dynamic switching power (P = αCV²f) with 1-cycle wake-up latency and preserves all flip-flop state. Power gating cuts static leakage power during longer idle windows at the cost of isolation/retention area and multi-cycle wake-up sequencing.</p>
      </details>
    `;
  }

  function render(mount) {
    if (!mount) return;
    stop();
    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-emerald">Low-Power Design Lab</span>
              <span class="badge badge-amber">Behavioral &amp; UPF Guide</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:1.12rem">Clock Gating (ICG), Isolation, Retention &amp; UPF</h2>
          </div>
          <div class="cdclab-tabs">
            <button type="button" class="cdclab-tab ${subTab === 'seq' ? 'active' : ''}" data-lp-tab="seq">Power Sequence</button>
            <button type="button" class="cdclab-tab ${subTab === 'icg' ? 'active' : ''}" data-lp-tab="icg">ICG Clock Gate</button>
            <button type="button" class="cdclab-tab ${subTab === 'upf' ? 'active' : ''}" data-lp-tab="upf">UPF &amp; FAQ</button>
          </div>
        </div>
        ${subTab === 'seq' ? renderSeq() : subTab === 'icg' ? '<div id="lpWaveMount"></div>' : renderUpf()}
      </div>
    `;

    if (subTab === 'icg' && PM.WaveformEngine && PM.WaveformEngine.mountMiniPlayer) {
      const wm = mount.querySelector('#lpWaveMount');
      if (wm) miniPlayer = PM.WaveformEngine.mountMiniPlayer(wm, ICG_WAVE, { zoom: 0.9 });
    }

    mount.querySelectorAll('[data-lp-tab]').forEach((b) => {
      b.addEventListener('click', () => { subTab = b.dataset.lpTab; render(mount); });
    });
    const bi = mount.querySelector('#lpIsoBtn');
    if (bi) bi.addEventListener('click', () => { isoEn = !isoEn; render(mount); });
    const br = mount.querySelector('#lpRetBtn');
    if (br) br.addEventListener('click', () => { retEn = !retEn; render(mount); });
    const bp = mount.querySelector('#lpPrevBtn');
    if (bp) bp.addEventListener('click', () => { seqIdx = Math.max(0, seqIdx - 1); render(mount); });
    const bn = mount.querySelector('#lpNextBtn');
    if (bn) bn.addEventListener('click', () => { seqIdx = Math.min(PWR_SEQ.length - 1, seqIdx + 1); render(mount); });
    const rs = mount.querySelector('#lpRstBtn');
    if (rs) rs.addEventListener('click', () => { seqIdx = 0; render(mount); });
    mount.querySelectorAll('[data-lp-seq]').forEach((tr) => {
      tr.addEventListener('click', () => { seqIdx = Number(tr.dataset.lpSeq) || 0; render(mount); });
    });
  }

  return { ICG_WAVE, PWR_SEQ, checkPowerSeq, stop, render };
})();
