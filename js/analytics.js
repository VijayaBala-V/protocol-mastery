'use strict';
/**
 * PM.Analytics — Engineering Skill Analytics (#9), Personalized Roadmap (#10)
 * & SM-2 Spaced-Repetition Scheduler (reuses existing PM.Questions & IndexedDB records).
 */
window.PM = window.PM || {};

PM.Analytics = (function () {
  const S = PM.Sec;
  const DAY_MS = 86400000;

  const TRACKS = [
    {
      id: 'rtl-design',
      name: 'RTL Design Engineer',
      desc: 'Core digital design, CDC safety, FIFOs, RAMs, backpressure, FSMs, and synthesis lint.',
      protocols: ['rtl-fundamentals', 'fifo-design', 'ram-arch', 'flow-ctrl', 'cdc-eng'],
      focusTags: ['RTL', 'Verilog', 'SystemVerilog', 'FIFO', 'FSM', 'RAM', 'Lint']
    },
    {
      id: 'cdc-signoff',
      name: 'CDC & Sign-Off Specialist',
      desc: 'Metastability, MTBF, RDC, reconvergence, SGDC constraints, and static sign-off triage.',
      protocols: ['cdc-eng', 'sgdc', 'fifo-design'],
      focusTags: ['CDC', 'Reset', 'Lint', 'STA', 'Timing']
    },
    {
      id: 'amba-soc',
      name: 'AMBA / SoC Interconnect Engineer',
      desc: 'AXI4, AXI4-Lite, AXI4-Stream, AHB, APB, handshakes, deadlocks, and burst math.',
      protocols: ['axi4', 'axi4-lite', 'axi4-stream', 'ahb', 'apb'],
      focusTags: ['Handshake', 'Backpressure', 'Timing', 'Debug']
    },
    {
      id: 'storage-hsio',
      name: 'High-Speed Storage & IO',
      desc: 'UFS, UniPro, M-PHY, PCIe, CXL, USB, and DDR memory architecture.',
      protocols: ['ufs-host', 'unipro', 'mphy', 'pcie', 'cxl', 'usb', 'ddr'],
      focusTags: ['Timing', 'Debug', 'Low Power']
    },
    {
      id: 'dv-sva',
      name: 'Design Verification & SVA',
      desc: 'Assertions, protocol checking, debug root-cause analysis, and corner-case coverage.',
      protocols: ['axi4', 'fifo-design', 'cdc-eng'],
      focusTags: ['SVA', 'SystemVerilog', 'Debug', 'Handshake']
    },
    {
      id: 'eda-auto',
      name: 'EDA Automation & Scripting',
      desc: 'Linux/Unix, GVim, Perl, Python, Tcl/SDC, SGDC, and GNU Make regression pipelines.',
      protocols: ['unix', 'gvim', 'perl', 'python', 'tcl', 'sgdc', 'makefile'],
      focusTags: ['STA', 'Lint', 'CDC']
    }
  ];

  /** Compute SM-2 next review state. quality: 1=Again, 2=Hard, 3=Good, 4=Easy */
  function sm2Review(prevCard, quality) {
    const q = S.clampInt(quality, 1, 4, 3);
    const now = Date.now();
    let reps = prevCard ? S.clampInt(prevCard.reps, 0, 10000, 0) : 0;
    let interval = prevCard ? S.clampNum(prevCard.intervalDays, 0, 3650, 0) : 0;
    let ease = prevCard ? S.clampNum(prevCard.ease, 1.3, 4.0, 2.5) : 2.5;
    let lapses = prevCard ? S.clampInt(prevCard.lapses, 0, 10000, 0) : 0;

    if (q === 1) {
      reps = 0;
      interval = 0.01; // ~15 minutes
      lapses += 1;
      ease = Math.max(1.3, ease - 0.2);
    } else {
      if (reps === 0) interval = q === 4 ? 4 : q === 3 ? 1 : 0.5;
      else if (reps === 1) interval = q === 4 ? 10 : q === 3 ? 6 : 3;
      else interval = Math.round(interval * ease * (q === 4 ? 1.3 : q === 2 ? 0.85 : 1));
      reps += 1;
      ease = Math.max(1.3, Math.min(3.5, ease + (q === 4 ? 0.15 : q === 2 ? -0.15 : 0)));
    }
    return {
      reps,
      intervalDays: Math.min(365, Math.max(0.01, interval)),
      ease: Math.round(ease * 100) / 100,
      dueAt: now + Math.round(interval * DAY_MS),
      lapses,
      lastReviewedAt: now
    };
  }

  /** Aggregate domain tag & difficulty accuracy from existing assessment + finalExam history. */
  function computeSkillProfile(state) {
    const tagMap = S.safeDict();
    const diffMap = {
      BEGINNER: { ok: 0, tot: 0 },
      INTERMEDIATE: { ok: 0, tot: 0 },
      ADVANCED: { ok: 0, tot: 0 },
      EXPERT: { ok: 0, tot: 0 }
    };
    const all = (state.assessments || []).concat(state.finalExams || []);
    all.forEach((a) => {
      if (!Array.isArray(a.details)) return;
      a.details.forEach((d) => {
        const lvl = S.safeDifficulty(d.difficultyLevel, 'INTERMEDIATE');
        if (diffMap[lvl]) {
          diffMap[lvl].tot += 1;
          if (d.isCorrect) diffMap[lvl].ok += 1;
        }
        const tags = Array.isArray(d.tags) && d.tags.length ? d.tags : [d.primaryTag || 'RTL'];
        tags.forEach((tg) => {
          if (!S.safeKeys({ [tg]: 1 }).length) return;
          if (!tagMap[tg]) tagMap[tg] = { tag: tg, ok: 0, tot: 0 };
          tagMap[tg].tot += 1;
          if (d.isCorrect) tagMap[tg].ok += 1;
        });
      });
    });

    const domains = Object.keys(tagMap).map((k) => ({
      tag: k,
      ok: tagMap[k].ok,
      tot: tagMap[k].tot,
      pct: Math.round((tagMap[k].ok / Math.max(1, tagMap[k].tot)) * 100)
    })).sort((a, b) => a.pct - b.pct);

    const srsDue = Object.keys(state.srsCards || {}).filter((id) => {
      const c = state.srsCards[id];
      return c && c.dueAt <= Date.now();
    }).length;

    return {
      domains,
      weakest: domains.filter((d) => d.pct < 75).slice(0, 4),
      diffMap,
      srsDue
    };
  }

  /** Compute unified hands-on lab readiness from existing IndexedDB state.labProgress. */
  function computeLabReadiness(state) {
    const lp = (state && state.labProgress) || {};
    const engTotal = (PM.EngLabs && Array.isArray(PM.EngLabs.LABS)) ? PM.EngLabs.LABS.length : 7;
    const bhTotal = (PM.BugHunt && Array.isArray(PM.BugHunt.CHALLENGES)) ? PM.BugHunt.CHALLENGES.length : 22;
    const lintTotal = (PM.LintLab && Array.isArray(PM.LintLab.RULES)) ? PM.LintLab.RULES.length : 18;
    const triageTotal = (PM.BugHunt && Array.isArray(PM.BugHunt.TRIAGE)) ? PM.BugHunt.TRIAGE.length : 3;

    const engDone = Math.min(engTotal, Array.isArray(lp.engLabsDone) ? lp.engLabsDone.length : 0);
    const bhDone = Math.min(bhTotal, Array.isArray(lp.bugHuntSolved) ? lp.bugHuntSolved.length : 0);
    const lintDone = Math.min(lintTotal, Array.isArray(lp.lintChallengesDone) ? lp.lintChallengesDone.length : 0);
    const triageDone = Math.min(triageTotal, Array.isArray(lp.cdcTriageSolved) ? lp.cdcTriageSolved.length : 0);

    const bhAttempts = Math.max(0, Number(lp.bugHuntAttempts) || 0);
    const bhCorrect = Math.max(0, Math.min(bhAttempts, Number(lp.bugHuntCorrect) || 0));
    const bhAccuracyPct = bhAttempts > 0 ? Math.round((bhCorrect / bhAttempts) * 100) : null;

    const doneSum = engDone + bhDone + lintDone + triageDone;
    const totalSum = engTotal + bhTotal + lintTotal + triageTotal;
    const overallPct = totalSum > 0 ? Math.round((doneSum / totalSum) * 100) : 0;

    let nextStep = { label: 'All hands-on labs completed! Attempt a Final Exam.', view: 'assessment' };
    if (engDone < engTotal) nextStep = { label: `Finish Engineering Labs Suite (${engDone}/${engTotal} done).`, view: 'labs' };
    else if (bhDone < bhTotal) nextStep = { label: `Solve remaining Bug Hunter challenges (${bhDone}/${bhTotal} done).`, view: 'bughunt' };
    else if (lintDone < lintTotal) nextStep = { label: `Complete Lint Academy rules (${lintDone}/${lintTotal} done).`, view: 'bughunt' };
    else if (triageDone < triageTotal) nextStep = { label: `Verify CDC Sign-Off Triage (${triageDone}/${triageTotal} done).`, view: 'bughunt' };

    return {
      engDone, engTotal, engPct: Math.round((engDone / Math.max(1, engTotal)) * 100),
      bhDone, bhTotal, bhPct: Math.round((bhDone / Math.max(1, bhTotal)) * 100),
      lintDone, lintTotal, lintPct: Math.round((lintDone / Math.max(1, lintTotal)) * 100),
      triageDone, triageTotal, triagePct: Math.round((triageDone / Math.max(1, triageTotal)) * 100),
      bhAttempts, bhCorrect, bhAccuracyPct,
      doneSum, totalSum, overallPct,
      nextStep
    };
  }

  function renderSkillDashboard(mount, state) {
    if (!mount) return;
    const sp = computeSkillProfile(state);
    const lr = computeLabReadiness(state);
    const diffs = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'];
    const labRows = [
      { label: 'Engineering Labs Suite', val: `${lr.engDone}/${lr.engTotal}`, pct: lr.engPct },
      { label: 'RTL Bug Hunter', val: `${lr.bhDone}/${lr.bhTotal}`, pct: lr.bhPct },
      { label: 'RTL Lint Academy', val: `${lr.lintDone}/${lr.lintTotal}`, pct: lr.lintPct },
      { label: 'CDC Sign-Off Triage', val: `${lr.triageDone}/${lr.triageTotal}`, pct: lr.triagePct }
    ];

    mount.innerHTML = `
      <div class="panel" style="margin-top:16px">
        <div class="section-head">
          <h2 class="section-title">Engineering Skill Analytics Dashboard</h2>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <span class="badge badge-emerald mono">Lab Readiness: ${lr.overallPct}%</span>
            <span class="badge badge-primary mono">SRS Due: ${sp.srsDue}</span>
          </div>
        </div>
        <div class="iv-kpi-grid" style="margin-bottom:14px">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Eng Labs Suite</div><div class="iv-kpi-val" style="color:var(--primary)">${lr.engDone}/${lr.engTotal}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Bug Hunter Solved</div><div class="iv-kpi-val" style="color:var(--rose)">${lr.bhDone}/${lr.bhTotal}</div><div class="kpi-foot">${lr.bhAccuracyPct == null ? 'No attempts yet' : `${lr.bhAccuracyPct}% accuracy`}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Lint Academy</div><div class="iv-kpi-val" style="color:var(--amber)">${lr.lintDone}/${lr.lintTotal}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Interview Mastered</div><div class="iv-kpi-val" style="color:var(--emerald)">${(state.interviewMastered || []).length}</div><div class="kpi-foot">${sp.weakest.length} weak domain(s)</div></div>
        </div>

        <div style="margin-bottom:16px">
          <div class="iv-filter-group-lbl">Hands-On Lab Completion (${lr.doneSum}/${lr.totalSum})</div>
          <div class="cat-bar-list">
            ${labRows.map((row) => `
              <div class="cat-bar-row">
                <div class="cat-bar-top"><span>${S.esc(row.label)}</span><span class="mono">${S.esc(row.val)} (${row.pct}%)</span></div>
                <div class="progress-track"><div class="progress-fill" style="width:${row.pct}%"></div></div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="dash-grid-2">
          <div>
            <div class="iv-filter-group-lbl">Difficulty Mastery Matrix</div>
            <div class="cat-bar-list">
              ${diffs.map((lv) => {
                const d = sp.diffMap[lv];
                const pct = d.tot ? Math.round((d.ok / d.tot) * 100) : 0;
                return `
                  <div class="cat-bar-row">
                    <div class="cat-bar-top"><span>${lv}</span><span class="mono">${d.ok}/${d.tot} (${d.tot ? pct + '%' : '—'})</span></div>
                    <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div>
            <div class="iv-filter-group-lbl">Per-Domain Accuracy (Weakest First)</div>
            ${sp.domains.length === 0
              ? '<p style="margin:0;color:var(--text-2);font-size:0.86rem">Complete a quiz or final exam to populate per-domain analytics.</p>'
              : `<div class="cat-bar-list">
                  ${sp.domains.slice(0, 8).map((d) => `
                    <div class="cat-bar-row">
                      <div class="cat-bar-top"><span>${S.esc(d.tag)}</span><span class="mono">${d.ok}/${d.tot} (${d.pct}%)</span></div>
                      <div class="progress-track"><div class="progress-fill" style="width:${d.pct}%"></div></div>
                    </div>
                  `).join('')}
                </div>`}
          </div>
        </div>
      </div>
    `;
  }

  function renderRoadmap(mount, state, callbacks) {
    if (!mount) return;
    const cb = callbacks || {};
    const track = TRACKS.find((t) => t.id === state.roadmapTrack) || TRACKS[0];
    const sp = computeSkillProfile(state);
    const lr = computeLabReadiness(state);

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-emerald">Personalized Learning Roadmap</span>
              <span class="badge badge-primary mono">Hands-On: ${lr.overallPct}%</span>
            </div>
            <h1 class="page-title" style="margin:4px 0">${S.esc(track.name)}</h1>
            <p class="page-sub" style="margin:0">${S.esc(track.desc)}</p>
          </div>
          <select class="select" id="rmTrackSel" style="width:auto;min-width:220px" aria-label="Select target engineering role">
            ${TRACKS.map((t) => `<option value="${S.esc(t.id)}" ${t.id === track.id ? 'selected' : ''}>${S.esc(t.name)}</option>`).join('')}
          </select>
        </div>

        <div class="cat-bar-row">
          <div class="cat-bar-top"><span>Combined Lab Readiness</span><span class="mono">${lr.doneSum}/${lr.totalSum} (${lr.overallPct}%)</span></div>
          <div class="progress-track"><div class="progress-fill" style="width:${lr.overallPct}%"></div></div>
        </div>

        ${sp.weakest.length ? `
          <div class="callout info" style="margin:0">
            <div class="callout-title">Next Best Action — Remediation Queue</div>
            Focus next on your lowest-accuracy domains: <strong>${sp.weakest.map((w) => `${S.esc(w.tag)} (${w.pct}%)`).join(', ')}</strong>. Also recommended: ${S.esc(lr.nextStep.label)}
          </div>
        ` : `
          <div class="callout tip" style="margin:0;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <div><div class="callout-title">Next Best Action</div>${S.esc(lr.nextStep.label)}</div>
            <button type="button" class="btn btn-sm btn-emerald" data-rm-nav="${S.esc(lr.nextStep.view)}">Go →</button>
          </div>
        `}

        <div class="rm-steps">
          <div class="rm-step">
            <div class="rm-num">1</div>
            <div style="flex:1"><strong>Core Protocol &amp; Architecture Modules</strong><div style="font-size:0.82rem;color:var(--text-2)">Recommended: ${track.protocols.map((p) => `<code>${S.esc(p)}</code>`).join(', ')}</div></div>
            <button type="button" class="btn btn-sm btn-primary" data-rm-nav="library">Open Library</button>
          </div>
          <div class="rm-step">
            <div class="rm-num">2</div>
            <div style="flex:1"><strong>Engineering Labs Suite &amp; Waveform Engine</strong> <span class="badge ${lr.engDone >= lr.engTotal ? 'badge-emerald' : 'badge-primary'} mono">${lr.engDone}/${lr.engTotal}</span><div style="font-size:0.82rem;color:var(--text-2)">Combinational, Sequential, FIFO, RAM, AXI4, APB4, CDC &amp; STA/FSM labs.</div></div>
            <button type="button" class="btn btn-sm btn-primary" data-rm-nav="labs">Open Labs</button>
          </div>
          <div class="rm-step">
            <div class="rm-num">3</div>
            <div style="flex:1"><strong>Bug Hunter &amp; Lint Academy</strong> <span class="badge badge-neutral mono">Bugs ${lr.bhDone}/${lr.bhTotal} · Lint ${lr.lintDone}/${lr.lintTotal}</span><div style="font-size:0.82rem;color:var(--text-2)">20 RTL/CDC/protocol bug categories, 18 lint rules, and CDC sign-off triage (${lr.triageDone}/${lr.triageTotal}).</div></div>
            <button type="button" class="btn btn-sm btn-emerald" data-rm-nav="bughunt">Start Hunting</button>
          </div>
          <div class="rm-step">
            <div class="rm-num">4</div>
            <div style="flex:1"><strong>Interview Bank &amp; Spaced Repetition</strong> <span class="badge badge-neutral mono">${(state.interviewMastered || []).length} mastered · ${sp.srsDue} due</span><div style="font-size:0.82rem;color:var(--text-2)">Drill focus tags: ${track.focusTags.map((t) => `<span class="badge badge-neutral">${S.esc(t)}</span>`).join(' ')}</div></div>
            <button type="button" class="btn btn-sm" data-rm-nav="interview">Interview Bank</button>
          </div>
          <div class="rm-step">
            <div class="rm-num">5</div>
            <div style="flex:1"><strong>Final Exam &amp; Offline Certificate</strong><div style="font-size:0.82rem;color:var(--text-2)">Pass the course-scoped Final Exam to unlock your print-to-PDF certificate.</div></div>
            <button type="button" class="btn btn-sm btn-emerald" data-rm-nav="assessment">Assessment Lab</button>
          </div>
        </div>
      </div>
    `;

    mount.querySelector('#rmTrackSel').addEventListener('change', (e) => {
      if (typeof cb.onTrackChange === 'function') cb.onTrackChange(e.target.value);
    });
    mount.querySelectorAll('[data-rm-nav]').forEach((b) => {
      b.addEventListener('click', () => {
        if (typeof cb.onNavigate === 'function') cb.onNavigate(b.dataset.rmNav);
      });
    });
  }

  return { TRACKS, sm2Review, computeSkillProfile, computeLabReadiness, renderSkillDashboard, renderRoadmap };
})();
