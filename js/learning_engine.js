'use strict';
/**
 * PM.LearningEngine — Adaptive Deterministic Study & Mastery Coach
 *
 * Unifies real local learner telemetry across:
 *   - Core protocol chapters (state.progress)
 *   - Quiz/Final Exam domain accuracy & SM-2 due cards (PM.Analytics)
 *   - Hands-On Labs, Bug Hunter, Lint Academy & CDC Triage
 *   - All 9 Advanced Academies (PD, STA, LP, SoC, DV, SV, Mem, PD Flow, Proto)
 *   - RTL Code Reviews, Quantitative Drills & Daily Challenge streak
 *
 * Uses transparent, deterministic priority scoring (NO black-box AI claims,
 * NO external APIs, NO fabricated scores, ZERO IndexedDB schema changes).
 */
window.PM = window.PM || {};

PM.LearningEngine = (function () {
  const S = PM.Sec;

  const ACADEMIES = [
    { id: 'pd',     key: 'pdAcademyDone',     label: 'PD Academy (CTS/ECO/SI/IR)', total: 6, tracks: ['rtl-design', 'cdc-signoff'], tags: ['STA', 'Timing', 'Low Power'] },
    { id: 'staa',   key: 'staAcademyDone',    label: 'STA Academy',                total: 6, tracks: ['rtl-design', 'cdc-signoff'], tags: ['STA', 'Timing'] },
    { id: 'lpa',    key: 'lpAcademyDone',     label: 'Low Power RTL Academy',      total: 6, tracks: ['rtl-design'],                tags: ['Low Power', 'Reset'] },
    { id: 'soca',   key: 'socAcademyDone',    label: 'SoC Architecture Academy',   total: 6, tracks: ['amba-soc', 'storage-hsio'],  tags: ['Handshake', 'Backpressure'] },
    { id: 'dva',    key: 'dvAcademyDone',     label: 'DV Academy',                 total: 6, tracks: ['dv-sva'],                    tags: ['SVA', 'Debug'] },
    { id: 'svacad', key: 'svAcademyDone',     label: 'SystemVerilog Academy',      total: 6, tracks: ['rtl-design', 'dv-sva'],      tags: ['SystemVerilog', 'RTL'] },
    { id: 'mema',   key: 'memAcademyDone',    label: 'Memory Design Academy',      total: 6, tracks: ['rtl-design', 'storage-hsio'],tags: ['RAM', 'FIFO'] },
    { id: 'pdfund', key: 'pdFundAcademyDone', label: 'Physical Design Flow',       total: 6, tracks: ['rtl-design', 'cdc-signoff'], tags: ['STA', 'Timing'] },
    { id: 'prta',   key: 'protoAcademyDone',  label: 'Advanced Protocol Academy',  total: 6, tracks: ['amba-soc', 'storage-hsio'],  tags: ['Handshake', 'Backpressure', 'Timing'] }
  ];

  const TAG_ROUTES = {
    STA:           { nav: { view: 'labs', labTab: 'staa' },    title: 'Review STA Academy & Slack Equations' },
    Timing:        { nav: { view: 'labs', labTab: 'pd' },      title: 'Practice Timing Closure in PD Academy' },
    'Low Power':   { nav: { view: 'labs', labTab: 'lpa' },     title: 'Study Low Power RTL Academy (ICG/ISO/UPF)' },
    CDC:           { nav: { view: 'labs', labTab: 'cdc' },     title: 'Inspect CDC Visual Lab Scenarios' },
    Reset:         { nav: { view: 'labs', labTab: 'eng' },     title: 'Review Reset & Sequential Lab' },
    Handshake:     { nav: { view: 'labs', labTab: 'prta' },    title: 'Drill Handshakes in Protocol Academy' },
    Backpressure:  { nav: { view: 'labs', labTab: 'weng' },    title: 'Step Through Backpressure Waveforms' },
    FIFO:          { nav: { view: 'labs', labTab: 'mema' },    title: 'Strengthen Memory & FIFO Fundamentals' },
    RAM:           { nav: { view: 'labs', labTab: 'mema' },    title: 'Study SRAM Banking & RDW in Mem Academy' },
    FSM:           { nav: { view: 'labs', labTab: 'fsm' },     title: 'Build & Test FSMs in FSM Designer' },
    SVA:           { nav: { view: 'labs', labTab: 'sva' },     title: 'Evaluate Assertions in SVA Lab' },
    SystemVerilog: { nav: { view: 'labs', labTab: 'svacad' },  title: 'Review SystemVerilog Academy' },
    RTL:           { nav: { view: 'review' },                  title: 'Sharpen RTL Instincts in Code Review' },
    Verilog:       { nav: { view: 'labs', labTab: 'pg' },      title: 'Practice RTL Playground Presets' },
    Lint:          { nav: { view: 'bughunt', bhTab: 'lint' },  title: 'Drill Tool-Neutral Rules in Lint Academy' },
    Debug:         { nav: { view: 'bughunt', bhTab: 'hunt' },  title: 'Solve RTL Bugs in Bug Hunter' }
  };

  let sessionMins = 30;

  function computeUnifiedProfile(state) {
    const st = state || {};
    const lp = st.labProgress || {};
    const sp = PM.Analytics ? PM.Analytics.computeSkillProfile(st) : { domains: [], weakest: [], srsDue: 0 };
    const lr = PM.Analytics ? PM.Analytics.computeLabReadiness(st) : { engDone: 0, engTotal: 7, bhDone: 0, bhTotal: 22, lintDone: 0, lintTotal: 18, triageDone: 0, triageTotal: 3, overallPct: 0 };

    // Core chapter completion
    let chTotal = 0, chDone = 0;
    if (PM.Content && Array.isArray(PM.Content.PROTOCOLS)) {
      PM.Content.PROTOCOLS.forEach((p) => {
        (p.chapters || []).forEach((c) => {
          chTotal += 1;
          if (st.progress && st.progress[p.id] && st.progress[p.id][c.id] && st.progress[p.id][c.id].completed) chDone += 1;
        });
      });
    }
    const corePct = chTotal ? Math.round((chDone / chTotal) * 100) : 0;

    // Advanced Academies progress (all 9)
    let acDone = 0, acTotal = 0;
    const academyRows = ACADEMIES.map((a) => {
      const arr = Array.isArray(lp[a.key]) ? lp[a.key] : [];
      const done = Math.min(a.total, arr.length);
      acDone += done;
      acTotal += a.total;
      return { id: a.id, label: a.label, done, total: a.total, pct: Math.round((done / a.total) * 100), tracks: a.tracks, tags: a.tags };
    });
    const acPct = acTotal ? Math.round((acDone / acTotal) * 100) : 0;

    // Reviews, Drills, Daily Challenge & Notebook
    const revTotal = (PM.CodeReview && Array.isArray(PM.CodeReview.SCENARIOS)) ? PM.CodeReview.SCENARIOS.length : 8;
    const revDone = Math.min(revTotal, Array.isArray(lp.reviewsDone) ? lp.reviewsDone.length : 0);
    const drillTotal = (PM.DrillsLab && Array.isArray(PM.DrillsLab.DRILLS)) ? PM.DrillsLab.DRILLS.length : 8;
    const drillDone = Math.min(drillTotal, Array.isArray(lp.drillsDone) ? lp.drillsDone.length : 0);
    const dcStats = PM.DailyChallenge ? PM.DailyChallenge.computeStats(lp.dailyHistory || []) : { streak: 0, totalPoints: 0, todayDone: false, attempts: 0, accuracyPct: 0 };
    const nbCount = Array.isArray(lp.notebookEntries) ? lp.notebookEntries.length : 0;

    // Practice & Review composite % (reviews 40%, drills 40%, daily-today 20%)
    const practicePct = Math.round(
      ((revDone / Math.max(1, revTotal)) * 40) +
      ((drillDone / Math.max(1, drillTotal)) * 40) +
      (dcStats.todayDone ? 20 : 0)
    );

    // Weighted overall readiness (transparent equal 25% pillars)
    const readinessPct = Math.round((corePct * 0.25) + (lr.overallPct * 0.25) + (acPct * 0.25) + (practicePct * 0.25));

    let tier = 'Foundation';
    if (readinessPct >= 80) tier = 'Senior Ready';
    else if (readinessPct >= 55) tier = 'Proficient';
    else if (readinessPct >= 25) tier = 'Developing';

    return {
      readinessPct, tier,
      coreDone: chDone, coreTotal: chTotal, corePct,
      lr, sp,
      acDone, acTotal, acPct, academyRows,
      revDone, revTotal, drillDone, drillTotal,
      dcStats, nbCount, practicePct,
      trackId: st.roadmapTrack || 'rtl-design'
    };
  }

  function generateRecommendations(profile) {
    const recs = [];
    const seen = new Set();
    const push = (id, priority, score, title, reason, estMins, nav) => {
      if (seen.has(id)) return;
      seen.add(id);
      recs.push({ id, priority, score, title, reason, estMins, nav });
    };

    // 1. Spaced-repetition due cards (memory retention priority)
    if (profile.sp && profile.sp.srsDue > 0) {
      push('srs_due', 'URGENT', 100,
        `Review ${profile.sp.srsDue} Due SM-2 Card(s)`,
        'Spaced repetition predicts these concepts are approaching their forgetting threshold.',
        Math.min(20, Math.max(5, profile.sp.srsDue * 2)),
        { view: 'labs', labTab: 'mock' }
      );
    }

    // 2. Daily Challenge pending
    if (!profile.dcStats.todayDone) {
      push('daily_pick', 'HIGH', 90,
        "Complete Today's Daily Challenge",
        profile.dcStats.streak > 0 ? `Keep your ${profile.dcStats.streak}-day engineering streak alive.` : 'Build momentum with one verified daily exercise.',
        10,
        { view: 'daily' }
      );
    }

    // 3. Lowest-accuracy weak domains (<75%) from quiz/exam history
    (profile.sp.weakest || []).slice(0, 3).forEach((w, idx) => {
      const route = TAG_ROUTES[w.tag] || { nav: { view: 'library' }, title: `Remediate ${w.tag} Fundamentals` };
      push(`weak_${w.tag}`, 'HIGH', 88 - idx * 4,
        route.title,
        `Your recorded accuracy in ${w.tag} is ${w.pct}% (${w.ok}/${w.tot}) — below the 75% mastery threshold.`,
        15,
        route.nav
      );
    });

    // 4. Role-aligned incomplete Academies
    const roleAcads = profile.academyRows
      .filter((a) => a.done < a.total)
      .sort((a, b) => {
        const aMatch = a.tracks.includes(profile.trackId) ? 1 : 0;
        const bMatch = b.tracks.includes(profile.trackId) ? 1 : 0;
        if (bMatch !== aMatch) return bMatch - aMatch;
        return a.done - b.done;
      });
    roleAcads.slice(0, 3).forEach((a, idx) => {
      push(`acad_${a.id}`, a.tracks.includes(profile.trackId) ? 'HIGH' : 'NORMAL', 76 - idx * 3,
        `Continue ${a.label}`,
        `Progress: ${a.done}/${a.total} (${a.pct}%)${a.tracks.includes(profile.trackId) ? ' — matches your target role track.' : '.'}`,
        15,
        { view: 'labs', labTab: a.id }
      );
    });

    // 5. Bug Hunter / Lint / Reviews / Drills consolidation
    if (profile.lr.bhDone < profile.lr.bhTotal) {
      push('bughunt_next', 'NORMAL', 62,
        `Debug Next RTL Challenge (${profile.lr.bhDone}/${profile.lr.bhTotal})`,
        'Active debugging builds stronger intuition than passive reading.',
        15,
        { view: 'bughunt', bhTab: 'hunt' }
      );
    }
    if (profile.revDone < profile.revTotal) {
      push('review_next', 'NORMAL', 58,
        `Run RTL Code Review (${profile.revDone}/${profile.revTotal})`,
        'Compare A vs B RTL trade-offs across functional, synthesis, and timing.',
        10,
        { view: 'review' }
      );
    }
    if (profile.drillDone < profile.drillTotal) {
      push('drill_next', 'NORMAL', 55,
        `Solve Quantitative Drills (${profile.drillDone}/${profile.drillTotal})`,
        'Sharpen hand-calculation speed for FIFO depth, STA slack, and AXI math.',
        10,
        { view: 'labs', labTab: 'drills' }
      );
    }
    if (profile.readinessPct >= 70) {
      push('final_exam', 'HIGH', 82,
        'Attempt a Course-Scoped Final Exam',
        `Overall readiness is ${profile.readinessPct}% — validate mastery & earn an offline certificate.`,
        25,
        { view: 'assessment' }
      );
    }

    recs.sort((a, b) => b.score - a.score);
    return recs;
  }

  function buildStudyPlan(recs, budgetMins) {
    const budget = S.clampInt(budgetMins, 10, 180, 30);
    const picked = [];
    let used = 0;
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      if (used + r.estMins <= budget || picked.length === 0) {
        picked.push(r);
        used += r.estMins;
      }
      if (used >= budget) break;
    }
    return { budget, used, items: picked };
  }

  function prioBadge(p) {
    if (p === 'URGENT') return 'badge-rose';
    if (p === 'HIGH') return 'badge-amber';
    return 'badge-primary';
  }

  function render(mount, opts) {
    if (!mount) return;
    const state = (opts && opts.state) || {};
    const onNavigate = (opts && typeof opts.onNavigate === 'function') ? opts.onNavigate : () => {};

    const prof = computeUnifiedProfile(state);
    const allRecs = generateRecommendations(prof);
    const plan = buildStudyPlan(allRecs, sessionMins);

    const pillars = [
      { label: 'Core Protocol Lessons (25%)', val: `${prof.coreDone}/${prof.coreTotal}`, pct: prof.corePct, color: 'var(--primary)' },
      { label: 'Labs, Bug Hunter & Lint (25%)', val: `${prof.lr.overallPct}%`, pct: prof.lr.overallPct, color: 'var(--rose)' },
      { label: '9 Advanced Academies (25%)', val: `${prof.acDone}/${prof.acTotal}`, pct: prof.acPct, color: 'var(--violet)' },
      { label: 'Reviews, Drills & Daily (25%)', val: `${prof.practicePct}%`, pct: prof.practicePct, color: 'var(--emerald)' }
    ];

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">Intelligent Learning Engine</span>
              <span class="badge badge-emerald mono">${prof.readinessPct}% · ${S.esc(prof.tier)}</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.25rem">Adaptive Mastery Coach &amp; Study Planner</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">100% offline, deterministic recommendation engine driven by your real quiz accuracy, SM-2 queue, labs, academies, and daily streak.</p>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span style="font-size:0.78rem;color:var(--text-2);font-weight:700">Session:</span>
            ${[15, 30, 60, 90].map((m) => `<button type="button" class="eng-lab-pill ${sessionMins === m ? 'active' : ''}" data-le-mins="${m}">${m}m</button>`).join('')}
          </div>
        </div>

        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Unified Readiness</div><div class="iv-kpi-val" style="color:var(--emerald)">${prof.readinessPct}%</div><div class="kpi-foot">${S.esc(prof.tier)}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">SM-2 Due</div><div class="iv-kpi-val" style="color:${prof.sp.srsDue > 0 ? 'var(--rose)' : 'var(--emerald)'}">${prof.sp.srsDue}</div><div class="kpi-foot">Cards to review</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Daily Streak</div><div class="iv-kpi-val" style="color:var(--amber)">${prof.dcStats.streak}d</div><div class="kpi-foot">${prof.dcStats.todayDone ? 'Solved today' : 'Pending today'}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Notes Saved</div><div class="iv-kpi-val" style="color:var(--primary)">${prof.nbCount}</div><div class="kpi-foot">Eng Notebook</div></div>
        </div>

        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <strong style="font-size:0.95rem">Generated ${plan.budget}-Minute Study Plan (${plan.used}m scheduled)</strong>
            <span class="badge badge-primary mono">${plan.items.length} action(s)</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${plan.items.map((it, idx) => `
              <div class="panel" style="padding:11px 13px;background:var(--surface);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                <div style="min-width:0;flex:1">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:3px">
                    <span class="badge badge-neutral mono">#${idx + 1}</span>
                    <span class="badge ${prioBadge(it.priority)}">${S.esc(it.priority)}</span>
                    <span class="badge badge-neutral mono">~${it.estMins}m</span>
                  </div>
                  <strong style="font-size:0.9rem">${S.esc(it.title)}</strong>
                  <div style="font-size:0.8rem;color:var(--text-2);margin-top:2px">${S.esc(it.reason)}</div>
                </div>
                <button type="button" class="btn btn-primary btn-sm" data-le-go="${idx}">Start →</button>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="dash-grid-2">
          <div class="panel" style="padding:14px;background:var(--surface-2)">
            <div style="font-weight:700;font-size:0.9rem;margin-bottom:10px">4-Pillar Mastery Breakdown</div>
            <div class="cat-bar-list">
              ${pillars.map((p) => `
                <div class="cat-bar-row">
                  <div class="cat-bar-top"><span>${S.esc(p.label)}</span><span class="mono">${S.esc(p.val)} (${p.pct}%)</span></div>
                  <div class="progress-track"><div class="progress-fill" style="width:${p.pct}%;background:${p.color}"></div></div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="panel" style="padding:14px;background:var(--surface-2)">
            <div style="font-weight:700;font-size:0.9rem;margin-bottom:10px">9 Advanced Academies Progress</div>
            <div class="cat-bar-list">
              ${prof.academyRows.map((a) => `
                <div class="cat-bar-row">
                  <div class="cat-bar-top">
                    <button type="button" class="btn-link" style="background:none;border:0;padding:0;color:var(--text);font-weight:600;cursor:pointer;text-align:left;font-size:0.81rem" data-le-acad="${S.esc(a.id)}">${S.esc(a.label)} →</button>
                    <span class="mono">${a.done}/${a.total}</span>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${a.pct}%"></div></div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="lab-honesty-note"><strong>How recommendations work:</strong> Deterministic local priority rules rank (1) due SM-2 cards, (2) pending Daily Challenge, (3) lowest-accuracy quiz domains (&lt;75%), (4) incomplete academies matching your target role, and (5) debugging/review/exam milestones. No cloud calls or black-box AI are used.</div>
      </div>
    `;

    mount.querySelectorAll('[data-le-mins]').forEach((b) => {
      b.addEventListener('click', () => { sessionMins = Number(b.dataset.leMins) || 30; render(mount, opts); });
    });
    mount.querySelectorAll('[data-le-go]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = plan.items[Number(b.dataset.leGo)];
        if (it && it.nav) onNavigate(it.nav);
      });
    });
    mount.querySelectorAll('[data-le-acad]').forEach((b) => {
      b.addEventListener('click', () => onNavigate({ view: 'labs', labTab: b.dataset.leAcad }));
    });
  }

  return { ACADEMIES, computeUnifiedProfile, generateRecommendations, buildStudyPlan, render };
})();
