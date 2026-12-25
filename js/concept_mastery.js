'use strict';
/**
 * PM.ConceptMastery — Evidence-Based Concept Mastery Tracking (Feature #18)
 *
 * CRITICAL DESIGN PRINCIPLE:
 *   Reading completion contributes ZERO (0%) weight to mastery!
 *   Proficiency is earned strictly through ACTIVE technical verification:
 *     - Quiz / Final Exam Accuracy:        45 pts max (scaled by confidence)
 *     - Hands-On Labs / Bugs / Lint:       35 pts max
 *     - Code Reviews / SM-2 Revision:      20 pts max
 *   Reading % is displayed separately as informational context only so learners
 *   can never mistake passive reading for verified engineering mastery.
 *
 * Zero IndexedDB schema changes (strictly read-only over existing records).
 */
window.PM = window.PM || {};

PM.ConceptMastery = (function () {
  const S = PM.Sec;

  const CONCEPTS = [
    {
      id: 'rtl_core', name: 'RTL Coding & Scheduling', tags: ['RTL', 'Verilog'],
      protos: ['rtl-fundamentals'],
      bhIds: ['bh_blocking_seq', 'bh_latch_comb', 'bh_multi_drv', 'bh_width_trunc', 'bh_signed_mix'],
      lintIds: ['lint_blk_seq', 'lint_latch', 'lint_multi_drv', 'lint_width'],
      revIds: ['rev_blocking_seq', 'rev_full_case_latch', 'rev_signed_width'],
      srsIds: ['rev_rtl_nba', 'rev_rtl_latch', 'rev_rtl_signed'],
      engIds: ['comb', 'seq'],
      nav: { view: 'review' }
    },
    {
      id: 'fsm', name: 'FSM Design & Safety', tags: ['FSM'],
      protos: ['rtl-fundamentals'],
      bhIds: ['bh_fsm_deadlock', 'bh_fsm_trans'],
      lintIds: ['lint_fsm'],
      revIds: ['rev_fsm_one_block'],
      srsIds: [],
      engIds: ['seq'],
      nav: { view: 'labs', labTab: 'fsm' }
    },
    {
      id: 'fifo_mem', name: 'FIFO & Memory Architecture', tags: ['FIFO', 'RAM'],
      protos: ['fifo-design', 'ram-arch'],
      bhIds: ['bh_fifo_ovf', 'bh_ptr_wrap'],
      lintIds: [],
      revIds: ['rev_fifo_full_ptr'],
      srsIds: ['rev_mem_ecc'],
      engIds: ['fifo', 'ram'],
      acadKey: 'memAcademyDone',
      nav: { view: 'labs', labTab: 'mema' }
    },
    {
      id: 'cdc_rdc', name: 'CDC & RDC Sign-Off', tags: ['CDC', 'Reset'],
      protos: ['cdc-eng', 'sgdc'],
      bhIds: ['bh_cdc_mbit', 'bh_reset_sync'],
      lintIds: ['lint_reset'],
      revIds: ['rev_reset_sync_async'],
      srsIds: ['rev_cdc_2ff', 'rev_cdc_gray', 'rev_rdc_rst'],
      engIds: ['cdc'],
      useCdcTriage: true,
      nav: { view: 'labs', labTab: 'cdc' }
    },
    {
      id: 'sta', name: 'Static Timing Analysis (STA)', tags: ['STA', 'Timing'],
      protos: ['sgdc'],
      bhIds: ['bh_sdc_mcp'],
      lintIds: [],
      revIds: ['rev_axi_ready_comb'],
      srsIds: ['rev_sta_su_hld', 'rev_sta_mcp'],
      engIds: [],
      acadKey: 'staAcademyDone',
      nav: { view: 'labs', labTab: 'staa' }
    },
    {
      id: 'amba', name: 'AMBA AXI4 / AHB / APB', tags: ['Handshake', 'Backpressure', 'AXI4', 'APB', 'AHB'],
      protos: ['axi4', 'axi4-lite', 'axi4-stream', 'ahb', 'apb', 'flow-ctrl'],
      bhIds: ['bh_axi_valid_drop', 'bh_apb_penable'],
      lintIds: [],
      revIds: ['rev_axi_ready_comb'],
      srsIds: ['rev_axi_hs', 'rev_axi_4kb', 'rev_apb_fsm'],
      engIds: ['axi', 'apb'],
      acadKey: 'protoAcademyDone',
      nav: { view: 'labs', labTab: 'prta' }
    },
    {
      id: 'hsio', name: 'High-Speed IO (PCIe/CXL/UFS)', tags: ['PCIe', 'CXL', 'UFS', 'DDR'],
      protos: ['pcie', 'cxl', 'usb', 'ddr', 'ufs-host', 'unipro', 'mphy'],
      bhIds: [], lintIds: [], revIds: [],
      srsIds: ['rev_pcie_fc'],
      engIds: [],
      acadKey: 'protoAcademyDone',
      nav: { view: 'labs', labTab: 'prta' }
    },
    {
      id: 'sv', name: 'SystemVerilog & OOP', tags: ['SystemVerilog'],
      protos: ['rtl-fundamentals'],
      bhIds: [], lintIds: ['lint_case_incomp', 'lint_signed'], revIds: [],
      srsIds: ['rev_sv_dist', 'rev_sv_oop'],
      engIds: [],
      acadKey: 'svAcademyDone',
      nav: { view: 'labs', labTab: 'svacad' }
    },
    {
      id: 'dv_sva', name: 'Verification, SVA & UVM', tags: ['SVA', 'Debug'],
      protos: ['axi4'],
      bhIds: ['bh_race_cond'], lintIds: [], revIds: [],
      srsIds: ['rev_dv_sva'],
      engIds: [],
      acadKey: 'dvAcademyDone',
      nav: { view: 'labs', labTab: 'dva' }
    },
    {
      id: 'low_power', name: 'Low Power RTL & UPF', tags: ['Low Power'],
      protos: ['rtl-fundamentals'],
      bhIds: [], lintIds: [], revIds: [],
      srsIds: ['rev_lp_iso'],
      engIds: [],
      acadKey: 'lpAcademyDone',
      nav: { view: 'labs', labTab: 'lpa' }
    },
    {
      id: 'soc_arch', name: 'SoC Architecture & Fabrics', tags: ['Handshake', 'Backpressure'],
      protos: ['axi4', 'ahb', 'apb'],
      bhIds: [], lintIds: [], revIds: [],
      srsIds: [],
      engIds: ['axi'],
      acadKey: 'socAcademyDone',
      nav: { view: 'labs', labTab: 'soca' }
    },
    {
      id: 'pd_flow', name: 'Physical Design & Closure', tags: ['Timing', 'STA'],
      protos: ['sgdc'],
      bhIds: [], lintIds: [], revIds: [],
      srsIds: ['rev_pd_crpr'],
      engIds: [],
      acadKey: 'pdFundAcademyDone',
      acadKey2: 'pdAcademyDone',
      nav: { view: 'labs', labTab: 'pd' }
    }
  ];

  let filterMode = 'all'; // all | unverified | needs | strong

  function levelForScore(score, hasEvidence) {
    if (!hasEvidence || score === 0) return { label: 'Unverified', badge: 'badge-neutral' };
    if (score < 40) return { label: 'Novice', badge: 'badge-rose' };
    if (score < 70) return { label: 'Practicing', badge: 'badge-amber' };
    if (score < 85) return { label: 'Proficient', badge: 'badge-primary' };
    return { label: 'Mastered', badge: 'badge-emerald' };
  }

  function computeMastery(state) {
    const st = state || {};
    const lp = st.labProgress || {};
    const prog = S.isPlainObject(st.progress) ? st.progress : {};

    // Quiz/exam per-tag stats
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

    const rows = CONCEPTS.map((c) => {
      // Informational Reading % ONLY (0% weight in mastery score!)
      let rDone = 0, rTot = 0;
      if (PM.Content && Array.isArray(PM.Content.PROTOCOLS)) {
        c.protos.forEach((pid) => {
          const p = PM.Content.PROTOCOLS.find((x) => x.id === pid);
          if (!p || !Array.isArray(p.chapters)) return;
          p.chapters.forEach((ch) => {
            rTot += 1;
            if (prog[pid] && prog[pid][ch.id] && prog[pid][ch.id].completed) rDone += 1;
          });
        });
      }
      const readPct = rTot ? Math.round((rDone / rTot) * 100) : 0;

      // 1. Quiz / Exam Evidence (0..45 pts) — confidence scales to 1.0 at >=3 Qs
      let qOk = 0, qTot = 0;
      c.tags.forEach((tg) => {
        if (tagMap[tg]) { qOk += tagMap[tg].ok; qTot += tagMap[tg].tot; }
      });
      const qAcc = qTot ? qOk / qTot : 0;
      const qConf = Math.min(1, qTot / 3);
      const quizPts = Math.round(qAcc * qConf * 45);

      // 2. Hands-On Labs / Bugs / Lint / Academy Quiz (0..35 pts)
      let labHits = 0, labMax = 0;
      c.bhIds.forEach((id) => { labMax += 1; if (bhSet.has(id)) labHits += 1; });
      c.lintIds.forEach((id) => { labMax += 1; if (lintSet.has(id)) labHits += 1; });
      c.engIds.forEach((id) => { labMax += 1; if (engSet.has(id)) labHits += 1; });
      if (c.useCdcTriage) { labMax += 3; labHits += Math.min(3, triageCount); }
      if (c.acadKey) {
        const aArr = Array.isArray(lp[c.acadKey]) ? lp[c.acadKey] : [];
        // Academy mastery quiz carries strong weight; visited chapters give partial credit
        labMax += 6;
        labHits += Math.min(6, aArr.length);
      }
      if (c.acadKey2) {
        const aArr2 = Array.isArray(lp[c.acadKey2]) ? lp[c.acadKey2] : [];
        labMax += 6;
        labHits += Math.min(6, aArr2.length);
      }
      const labPts = labMax > 0 ? Math.round((labHits / labMax) * 35) : 0;

      // 3. Reviews & Spaced-Repetition Verification (0..20 pts)
      let retHits = 0, retMax = 0;
      c.revIds.forEach((id) => { retMax += 1; if (revSet.has(id)) retHits += 1; });
      c.srsIds.forEach((id) => {
        retMax += 1;
        if (revCards[id] && revCards[id].reps >= 1) retHits += 1;
      });
      const retPts = retMax > 0 ? Math.round((retHits / retMax) * 20) : 0;

      const masteryPct = Math.min(100, quizPts + labPts + retPts);
      const hasEvidence = (qTot > 0 || labHits > 0 || retHits > 0);
      const lvl = levelForScore(masteryPct, hasEvidence);

      return {
        id: c.id,
        name: c.name,
        masteryPct,
        readPct,
        hasEvidence,
        level: lvl.label,
        badge: lvl.badge,
        quizPts, qOk, qTot,
        labPts, labHits, labMax,
        retPts, retHits, retMax,
        nav: c.nav
      };
    });

    const avgMastery = rows.length ? Math.round(rows.reduce((s, r) => s + r.masteryPct, 0) / rows.length) : 0;
    const masteredCount = rows.filter((r) => r.masteryPct >= 85).length;
    const proficientCount = rows.filter((r) => r.masteryPct >= 70).length;
    const unverifiedCount = rows.filter((r) => !r.hasEvidence || r.masteryPct === 0).length;

    return { rows, avgMastery, masteredCount, proficientCount, unverifiedCount };
  }

  function render(mount, opts) {
    if (!mount) return;
    const state = (opts && opts.state) || {};
    const onNavigate = (opts && typeof opts.onNavigate === 'function') ? opts.onNavigate : () => {};
    const data = computeMastery(state);

    const visible = data.rows.filter((r) => {
      if (filterMode === 'unverified') return !r.hasEvidence || r.masteryPct === 0;
      if (filterMode === 'needs') return r.hasEvidence && r.masteryPct > 0 && r.masteryPct < 70;
      if (filterMode === 'strong') return r.masteryPct >= 70;
      return true;
    }).sort((a, b) => b.masteryPct - a.masteryPct);

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">Feature #18</span>
              <span class="badge badge-emerald mono">Evidence-Only Scoring</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.25rem">Concept Mastery Tracking</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Proficiency is computed strictly from quizzes (45%), hands-on labs/academies (35%), and code review/SM-2 checks (20%). <strong>Reading completion = 0% mastery weight.</strong></p>
          </div>
        </div>

        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Avg Mastery</div><div class="iv-kpi-val" style="color:var(--primary)">${data.avgMastery}%</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Mastered (≥85%)</div><div class="iv-kpi-val" style="color:var(--emerald)">${data.masteredCount}/${data.rows.length}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Proficient (≥70%)</div><div class="iv-kpi-val" style="color:var(--violet)">${data.proficientCount}/${data.rows.length}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Unverified</div><div class="iv-kpi-val" style="color:var(--amber)">${data.unverifiedCount}</div></div>
        </div>

        <div class="cdclab-tabs" role="tablist" aria-label="Filter concept mastery">
          <button type="button" class="cdclab-tab ${filterMode === 'all' ? 'active' : ''}" data-cmf="all">All (${data.rows.length})</button>
          <button type="button" class="cdclab-tab ${filterMode === 'unverified' ? 'active' : ''}" data-cmf="unverified">Unverified (${data.unverifiedCount})</button>
          <button type="button" class="cdclab-tab ${filterMode === 'needs' ? 'active' : ''}" data-cmf="needs">Needs Work</button>
          <button type="button" class="cdclab-tab ${filterMode === 'strong' ? 'active' : ''}" data-cmf="strong">Proficient+ (${data.proficientCount})</button>
        </div>

        <div style="display:flex;flex-direction:column;gap:9px">
          ${visible.map((r) => `
            <div class="panel" style="padding:12px 14px;background:var(--surface-2);display:flex;flex-direction:column;gap:6px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                  <strong style="font-size:0.93rem">${S.esc(r.name)}</strong>
                  <span class="badge ${r.badge}">${S.esc(r.level)}</span>
                  <span class="badge badge-neutral mono" title="Informational only — 0% mastery weight">Read: ${r.readPct}% (0 wt)</span>
                </div>
                <div style="display:flex;gap:8px;align-items:center">
                  <strong class="mono" style="font-size:0.95rem">${r.masteryPct}%</strong>
                  <button type="button" class="btn btn-sm" data-cm-go="${S.esc(r.id)}">Practice →</button>
                </div>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${r.masteryPct}%;background:${r.masteryPct >= 85 ? 'var(--emerald)' : r.masteryPct >= 70 ? 'var(--primary)' : r.masteryPct >= 40 ? 'var(--amber)' : 'var(--rose)'}"></div></div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:0.75rem;color:var(--text-3)" class="mono">
                <span>Quiz: ${r.qOk}/${r.qTot} (${r.quizPts}/45)</span>
                <span>Labs: ${r.labHits}/${r.labMax} (${r.labPts}/35)</span>
                <span>Review/SM-2: ${r.retHits}/${r.retMax} (${r.retPts}/20)</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    mount.querySelectorAll('[data-cmf]').forEach((b) => {
      b.addEventListener('click', () => { filterMode = b.dataset.cmf; render(mount, opts); });
    });
    mount.querySelectorAll('[data-cm-go]').forEach((b) => {
      b.addEventListener('click', () => {
        const r = data.rows.find((x) => x.id === b.dataset.cmGo);
        if (r && r.nav) onNavigate(r.nav);
      });
    });
  }

  return { CONCEPTS, levelForScore, computeMastery, render };
})();
