'use strict';
/**
 * PM.InterviewReadiness — 7-Pillar RTL Interview Readiness Score (#19)
 *
 * Computes separate, transparent readiness scores (0–100) for:
 *   1. RTL              5. Verification
 *   2. SystemVerilog    6. STA
 *   3. CDC              7. Microarchitecture
 *   4. Protocols
 *
 * Transparent Methodology (explicitly displayed in UI):
 *   - Quiz / Exam Accuracy (confidence-scaled at >=3 Qs):  40 pts
 *   - Hands-On Labs, Bug Hunter, Lint & Academies:          35 pts
 *   - Code Reviews, Interview Mastered & SM-2 Revision:     25 pts
 *
 * Zero fabricated data, zero IndexedDB schema changes (strictly read-only).
 */
window.PM = window.PM || {};

PM.InterviewReadiness = (function () {
  const S = PM.Sec;

  const PILLARS = [
    {
      id: 'rtl', label: 'RTL', tags: ['RTL', 'Verilog', 'FSM', 'Lint'],
      bhIds: ['bh_blocking_seq', 'bh_latch_comb', 'bh_multi_drv', 'bh_width_trunc', 'bh_signed_mix', 'bh_fsm_deadlock'],
      lintIds: ['lint_blk_seq', 'lint_latch', 'lint_multi_drv', 'lint_width', 'lint_fsm'],
      engIds: ['comb', 'seq'],
      revIds: ['rev_blocking_seq', 'rev_full_case_latch', 'rev_fsm_one_block', 'rev_signed_width'],
      srsIds: ['rev_rtl_nba', 'rev_rtl_latch', 'rev_rtl_signed'],
      nav: { view: 'review' }
    },
    {
      id: 'sv', label: 'SystemVerilog', tags: ['SystemVerilog'],
      bhIds: [], lintIds: ['lint_case_incomp', 'lint_signed'], engIds: [],
      acadKey: 'svAcademyDone',
      revIds: ['rev_signed_width'],
      srsIds: ['rev_sv_dist', 'rev_sv_oop'],
      nav: { view: 'labs', labTab: 'svacad' }
    },
    {
      id: 'cdc', label: 'CDC', tags: ['CDC', 'Reset'],
      bhIds: ['bh_cdc_mbit', 'bh_reset_sync'], lintIds: ['lint_reset'], engIds: ['cdc'],
      useCdcTriage: true,
      revIds: ['rev_reset_sync_async'],
      srsIds: ['rev_cdc_2ff', 'rev_cdc_gray', 'rev_rdc_rst'],
      nav: { view: 'labs', labTab: 'cdc' }
    },
    {
      id: 'protocols', label: 'Protocols', tags: ['Handshake', 'Backpressure', 'AXI4', 'APB', 'AHB', 'PCIe', 'CXL', 'UFS'],
      bhIds: ['bh_axi_valid_drop', 'bh_apb_penable'], lintIds: [], engIds: ['axi', 'apb'],
      acadKey: 'protoAcademyDone',
      revIds: ['rev_axi_ready_comb'],
      srsIds: ['rev_axi_hs', 'rev_axi_4kb', 'rev_apb_fsm', 'rev_pcie_fc'],
      nav: { view: 'labs', labTab: 'prta' }
    },
    {
      id: 'verification', label: 'Verification', tags: ['SVA', 'Debug'],
      bhIds: ['bh_race_cond'], lintIds: [], engIds: [],
      acadKey: 'dvAcademyDone',
      revIds: [],
      srsIds: ['rev_dv_sva'],
      nav: { view: 'labs', labTab: 'dva' }
    },
    {
      id: 'sta', label: 'STA', tags: ['STA', 'Timing'],
      bhIds: ['bh_sdc_mcp'], lintIds: [], engIds: [],
      acadKey: 'staAcademyDone',
      acadKey2: 'pdAcademyDone',
      revIds: ['rev_axi_ready_comb'],
      srsIds: ['rev_sta_su_hld', 'rev_sta_mcp', 'rev_pd_crpr'],
      nav: { view: 'labs', labTab: 'staa' }
    },
    {
      id: 'microarch', label: 'Microarch', tags: ['FIFO', 'RAM', 'Low Power'],
      bhIds: ['bh_fifo_ovf', 'bh_ptr_wrap'], lintIds: [], engIds: ['fifo', 'ram'],
      acadKey: 'memAcademyDone',
      acadKey2: 'socAcademyDone',
      revIds: ['rev_fifo_full_ptr'],
      srsIds: ['rev_mem_ecc', 'rev_lp_iso'],
      nav: { view: 'labs', labTab: 'mema' }
    }
  ];

  function bandFor(score) {
    if (score >= 80) return { label: 'Interview Ready', cls: 'badge-emerald' };
    if (score >= 55) return { label: 'Progressing', cls: 'badge-primary' };
    if (score >= 25) return { label: 'Building Base', cls: 'badge-amber' };
    return { label: 'Needs Prep', cls: 'badge-rose' };
  }

  function computeReadiness(state) {
    const st = state || {};
    const lp = st.labProgress || {};

    // Aggregate quiz/exam tags
    const tagMap = S.safeDict();
    const allAssess = (Array.isArray(st.assessments) ? st.assessments : []).concat(Array.isArray(st.finalExams) ? st.finalExams : []);
    allAssess.forEach((a) => {
      if (!a || !Array.isArray(a.details)) return;
      a.details.forEach((d) => {
        const tags = Array.isArray(d.tags) && d.tags.length ? d.tags : (d.primaryTag ? [d.primaryTag] : []);
        tags.forEach((tg) => {
          if (!S.safeKeys({ [tg]: 1 }).length) return;
          if (!tagMap[tg]) tagMap[tg] = { ok: 0, tot: 0 };
          tagMap[tg].tot += 1;
          if (d.isCorrect) tagMap[tg].ok += 1;
        });
      });
    });

    const bhSet = new Set(Array.isArray(lp.bugHuntSolved) ? lp.bugHuntSolved : []);
    const lintSet = new Set(Array.isArray(lp.lintChallengesDone) ? lp.lintChallengesDone : []);
    const engSet = new Set(Array.isArray(lp.engLabsDone) ? lp.engLabsDone : []);
    const revSet = new Set(Array.isArray(lp.reviewsDone) ? lp.reviewsDone : []);
    const triageCount = Array.isArray(lp.cdcTriageSolved) ? lp.cdcTriageSolved.length : 0;
    const revCards = S.isPlainObject(lp.revisionCards) ? lp.revisionCards : {};
    const ivMastered = Array.isArray(st.interviewMastered) ? st.interviewMastered.length : 0;
    const ivBonus = Math.min(5, Math.floor(ivMastered / 10)); // Up to +5 pts within 25-pt retention bucket

    const pillars = PILLARS.map((p) => {
      // 1. Quiz / Exam accuracy (40 pts, confidence scaled >=3 Qs)
      let qOk = 0, qTot = 0;
      p.tags.forEach((tg) => { if (tagMap[tg]) { qOk += tagMap[tg].ok; qTot += tagMap[tg].tot; } });
      const qPts = qTot ? Math.round((qOk / qTot) * Math.min(1, qTot / 3) * 40) : 0;

      // 2. Hands-On Labs / Bugs / Lint / Academies (35 pts)
      let lHit = 0, lMax = 0;
      p.bhIds.forEach((id) => { lMax += 1; if (bhSet.has(id)) lHit += 1; });
      p.lintIds.forEach((id) => { lMax += 1; if (lintSet.has(id)) lHit += 1; });
      p.engIds.forEach((id) => { lMax += 1; if (engSet.has(id)) lHit += 1; });
      if (p.useCdcTriage) { lMax += 3; lHit += Math.min(3, triageCount); }
      if (p.acadKey) { lMax += 6; lHit += Math.min(6, Array.isArray(lp[p.acadKey]) ? lp[p.acadKey].length : 0); }
      if (p.acadKey2) { lMax += 6; lHit += Math.min(6, Array.isArray(lp[p.acadKey2]) ? lp[p.acadKey2].length : 0); }
      const lPts = lMax ? Math.round((lHit / lMax) * 35) : 0;

      // 3. Code Reviews / SM-2 / Interview Bank (25 pts)
      let rHit = 0, rMax = 0;
      p.revIds.forEach((id) => { rMax += 1; if (revSet.has(id)) rHit += 1; });
      p.srsIds.forEach((id) => { rMax += 1; if (revCards[id] && revCards[id].reps >= 1) rHit += 1; });
      const baseRPts = rMax ? Math.round((rHit / rMax) * 20) : 0;
      const rPts = Math.min(25, baseRPts + ivBonus);

      const score = Math.min(100, qPts + lPts + rPts);
      const band = bandFor(score);

      return {
        id: p.id, label: p.label, score, band: band.label, badge: band.cls,
        qPts, qOk, qTot, lPts, lHit, lMax, rPts, rHit, rMax, ivBonus,
        nav: p.nav
      };
    });

    const overall = pillars.length ? Math.round(pillars.reduce((s, x) => s + x.score, 0) / pillars.length) : 0;
    const weakest = pillars.slice().sort((a, b) => a.score - b.score)[0] || null;
    const strongest = pillars.slice().sort((a, b) => b.score - a.score)[0] || null;

    return { overall, band: bandFor(overall), pillars, weakest, strongest, ivMastered };
  }

  function buildRadarSvg(pillars) {
    const cx = 170, cy = 150, R = 104;
    const n = pillars.length;
    const pt = (i, frac) => {
      const ang = (-Math.PI / 2) + (i * 2 * Math.PI / n);
      return [cx + Math.cos(ang) * R * frac, cy + Math.sin(ang) * R * frac];
    };

    const rings = [0.25, 0.5, 0.75, 1.0].map((f) => {
      const pts = pillars.map((_, i) => pt(i, f).map((v) => v.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="var(--border-strong)" stroke-width="${f === 1 ? 1.4 : 0.8}" stroke-dasharray="${f < 1 ? '3 3' : 'none'}"/>`;
    }).join('');

    const axes = pillars.map((p, i) => {
      const [x, y] = pt(i, 1);
      const [lx, ly] = pt(i, 1.24);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1"/>
        <text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="700">${S.escXml(p.label)} (${p.score})</text>`;
    }).join('');

    const dataPts = pillars.map((p, i) => pt(i, Math.max(0.05, p.score / 100)).map((v) => v.toFixed(1)).join(',')).join(' ');
    const dots = pillars.map((p, i) => {
      const [x, y] = pt(i, Math.max(0.05, p.score / 100));
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="var(--primary)"/>`;
    }).join('');

    return `<svg viewBox="0 0 340 300" style="max-width:360px;width:100%;height:auto;display:block;margin:0 auto" role="img" aria-label="7-pillar RTL interview readiness radar chart">${rings}${axes}<polygon points="${dataPts}" fill="rgba(56,189,248,0.22)" stroke="var(--primary)" stroke-width="2.2"/>${dots}</svg>`;
  }

  function render(mount, opts) {
    if (!mount) return;
    const state = (opts && opts.state) || {};
    const onNavigate = (opts && typeof opts.onNavigate === 'function') ? opts.onNavigate : () => {};
    const data = computeReadiness(state);

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Feature #19</span>
              <span class="badge ${data.band.cls} mono">${data.overall}/100 · ${S.esc(data.band.label)}</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.25rem">RTL Interview Readiness Score</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Seven separate, evidence-backed engineering scores across RTL, SystemVerilog, CDC, Protocols, Verification, STA &amp; Microarchitecture.</p>
          </div>
        </div>

        <div class="dash-grid-2">
          <div class="panel" style="padding:12px;background:var(--surface-2)">
            ${buildRadarSvg(data.pillars)}
          </div>
          <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px;justify-content:center">
            <div class="iv-kpi-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
              <div class="iv-kpi-card"><div class="iv-kpi-lbl">Overall Score</div><div class="iv-kpi-val" style="color:var(--primary)">${data.overall}%</div></div>
              <div class="iv-kpi-card"><div class="iv-kpi-lbl">Bank Mastered</div><div class="iv-kpi-val" style="color:var(--emerald)">${data.ivMastered}</div><div class="kpi-foot">+${Math.min(5, Math.floor(data.ivMastered / 10))}/5 bonus</div></div>
              <div class="iv-kpi-card"><div class="iv-kpi-lbl">Strongest</div><div class="iv-kpi-val" style="font-size:0.95rem;color:var(--emerald)">${S.esc(data.strongest ? data.strongest.label : '—')}</div></div>
              <div class="iv-kpi-card"><div class="iv-kpi-lbl">Focus Next</div><div class="iv-kpi-val" style="font-size:0.95rem;color:var(--rose)">${S.esc(data.weakest ? data.weakest.label : '—')}</div></div>
            </div>
            <div class="lab-honesty-note" style="margin:0"><strong>Methodology:</strong> Each pillar = <strong>Quiz Accuracy (40 pts</strong>, confidence-scaled at ≥3 Qs) + <strong>Hands-On Labs/Bugs/Academies (35 pts)</strong> + <strong>Reviews/SM-2 (20 pts)</strong> + <strong>Interview Bank bonus (up to 5 pts)</strong>. Reading alone adds 0 pts.</div>
          </div>
        </div>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead><tr><th>Domain Pillar</th><th>Score</th><th>Status</th><th>Quiz (40)</th><th>Labs (35)</th><th>Rev+IV (25)</th><th>Action</th></tr></thead>
            <tbody>
              ${data.pillars.map((p) => `
                <tr>
                  <td><strong>${S.esc(p.label)}</strong></td>
                  <td class="mono"><strong>${p.score}</strong>/100</td>
                  <td><span class="badge ${p.badge}">${S.esc(p.band)}</span></td>
                  <td class="mono">${p.qPts} <span style="color:var(--text-3)">(${p.qOk}/${p.qTot})</span></td>
                  <td class="mono">${p.lPts} <span style="color:var(--text-3)">(${p.lHit}/${p.lMax})</span></td>
                  <td class="mono">${p.rPts} <span style="color:var(--text-3)">(${p.rHit}/${p.rMax}+${p.ivBonus})</span></td>
                  <td><button type="button" class="btn btn-sm" data-ir-go="${S.esc(p.id)}">Prep →</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    mount.querySelectorAll('[data-ir-go]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = data.pillars.find((x) => x.id === b.dataset.irGo);
        if (p && p.nav) onNavigate(p.nav);
      });
    });
  }

  return { PILLARS, computeReadiness, render };
})();
