'use strict';
/**
 * PM.AdaptiveRec — Adaptive Learning Recommendations (Feature #15)
 *
 * Analyzes real local learner evidence across:
 *   - Completed quizzes & final exams (state.assessments, state.finalExams)
 *   - Missed question IDs (state.missedQuestionIds vs PM.Questions.BANK)
 *   - Lab performance (Bug Hunter accuracy, Lint, Eng Labs, CDC Triage, Drills)
 *   - Weak domain topics (<75% accuracy)
 *
 * Recommends exact matching Protocol Library lessons (Read Mode), Labs, and
 * Academies with transparent rule evidence — ZERO fabricated data, ZERO cloud
 * calls, ZERO IndexedDB schema changes.
 */
window.PM = window.PM || {};

PM.AdaptiveRec = (function () {
  const S = PM.Sec;

  // Map domain/protocol keywords to exact Read Mode protocol IDs & labs
  const TOPIC_MAP = {
    STA:           { proto: 'sgdc',             lab: { view: 'labs', labTab: 'staa' },   label: 'STA Academy' },
    Timing:        { proto: 'sgdc',             lab: { view: 'labs', labTab: 'pd' },     label: 'PD Academy' },
    CDC:           { proto: 'cdc-eng',          lab: { view: 'labs', labTab: 'cdc' },    label: 'CDC Visual Lab' },
    Reset:         { proto: 'cdc-eng',          lab: { view: 'labs', labTab: 'eng' },    label: 'Engineering Labs' },
    FIFO:          { proto: 'fifo-design',      lab: { view: 'labs', labTab: 'mem' },    label: 'FIFO & RAM Lab' },
    RAM:           { proto: 'ram-arch',         lab: { view: 'labs', labTab: 'mema' },   label: 'Memory Academy' },
    FSM:           { proto: 'rtl-fundamentals', lab: { view: 'labs', labTab: 'fsm' },    label: 'FSM Designer' },
    Handshake:     { proto: 'flow-ctrl',        lab: { view: 'labs', labTab: 'prta' },   label: 'Protocol Academy' },
    Backpressure:  { proto: 'flow-ctrl',        lab: { view: 'labs', labTab: 'weng' },   label: 'Waveform Engine' },
    AXI4:          { proto: 'axi4',             lab: { view: 'labs', labTab: 'axi' },    label: 'AXI4 Builder' },
    APB:           { proto: 'apb',              lab: { view: 'labs', labTab: 'eng' },    label: 'APB4 Lab' },
    AHB:           { proto: 'ahb',              lab: { view: 'labs', labTab: 'wave' },   label: 'Wave Visualizer' },
    RTL:           { proto: 'rtl-fundamentals', lab: { view: 'review' },                 label: 'RTL Code Review' },
    Verilog:       { proto: 'rtl-fundamentals', lab: { view: 'labs', labTab: 'pg' },     label: 'RTL Playground' },
    SystemVerilog: { proto: 'rtl-fundamentals', lab: { view: 'labs', labTab: 'svacad' }, label: 'SV Academy' },
    SVA:           { proto: 'rtl-fundamentals', lab: { view: 'labs', labTab: 'sva' },    label: 'SVA Evaluator Lab' },
    'Low Power':   { proto: 'rtl-fundamentals', lab: { view: 'labs', labTab: 'lpa' },    label: 'Low Power Academy' },
    Lint:          { proto: 'rtl-fundamentals', lab: { view: 'bughunt', bhTab: 'lint' }, label: 'Lint Academy' },
    Debug:         { proto: 'rtl-fundamentals', lab: { view: 'bughunt', bhTab: 'hunt' }, label: 'Bug Hunter' },
    PCIe:          { proto: 'pcie',             lab: { view: 'labs', labTab: 'prta' },   label: 'Protocol Academy' },
    CXL:           { proto: 'cxl',              lab: { view: 'labs', labTab: 'prta' },   label: 'Protocol Academy' },
    UFS:           { proto: 'ufs-host',         lab: { view: 'labs', labTab: 'prta' },   label: 'Protocol Academy' },
    DDR:           { proto: 'ddr',              lab: { view: 'labs', labTab: 'mema' },   label: 'Memory Academy' }
  };

  function resolveLesson(protoId) {
    if (!protoId || !PM.Content || !Array.isArray(PM.Content.PROTOCOLS)) return null;
    const p = PM.Content.PROTOCOLS.find((x) => x.id === protoId);
    if (!p || !Array.isArray(p.chapters) || !p.chapters.length) return null;
    return { view: 'reader', protocolId: p.id, chapterId: p.chapters[0].id, title: `${p.name}: ${p.chapters[0].title}` };
  }

  function resolveTopicLessonByName(protoName) {
    if (!protoName || !PM.Content || !Array.isArray(PM.Content.PROTOCOLS)) return null;
    const low = String(protoName).toLowerCase();
    const p = PM.Content.PROTOCOLS.find((x) => (x.name || '').toLowerCase() === low || (x.code || '').toLowerCase() === low || (x.name || '').toLowerCase().includes(low));
    if (!p || !Array.isArray(p.chapters) || !p.chapters.length) return null;
    return { view: 'reader', protocolId: p.id, chapterId: p.chapters[0].id, title: `${p.name}: ${p.chapters[0].title}` };
  }

  function analyze(state) {
    const st = state || {};
    const lp = st.labProgress || {};
    const allAssess = (Array.isArray(st.assessments) ? st.assessments : []).concat(Array.isArray(st.finalExams) ? st.finalExams : []);

    // 1. Aggregate per-protocol & per-tag quiz accuracy
    const tagStats = S.safeDict();
    const protoStats = S.safeDict();
    let totalQuizItems = 0, totalQuizOk = 0;

    allAssess.forEach((a) => {
      if (a && a.protocolId) {
        const pid = S.safeStr(a.protocolId, 80, '');
        if (pid) {
          if (!protoStats[pid]) protoStats[pid] = { id: pid, name: S.safeStr(a.protocolName, 100, pid), ok: 0, tot: 0 };
          protoStats[pid].ok += S.clampInt(a.score, 0, 1000, 0);
          protoStats[pid].tot += S.clampInt(a.total, 0, 1000, 0);
        }
      }
      if (a && Array.isArray(a.details)) {
        a.details.forEach((d) => {
          totalQuizItems += 1;
          if (d.isCorrect) totalQuizOk += 1;
          const tags = Array.isArray(d.tags) && d.tags.length ? d.tags : (d.primaryTag ? [d.primaryTag] : []);
          tags.forEach((tg) => {
            if (!S.safeKeys({ [tg]: 1 }).length) return;
            if (!tagStats[tg]) tagStats[tg] = { tag: tg, ok: 0, tot: 0 };
            tagStats[tg].tot += 1;
            if (d.isCorrect) tagStats[tg].ok += 1;
          });
        });
      }
    });

    // 2. Analyze missedQuestionIds against PM.Questions.BANK (if loaded)
    const missedIds = Array.isArray(st.missedQuestionIds) ? st.missedQuestionIds : [];
    const missedByProto = S.safeDict();
    const missedByTag = S.safeDict();
    if (missedIds.length && PM.Questions && Array.isArray(PM.Questions.BANK)) {
      const bankMap = new Map(PM.Questions.BANK.map((q) => [q.id, q]));
      missedIds.forEach((qid) => {
        const q = bankMap.get(qid);
        if (!q) return;
        const pn = S.safeStr(q.protocol, 80, '');
        if (pn && S.safeKeys({ [pn]: 1 }).length) {
          missedByProto[pn] = (missedByProto[pn] || 0) + 1;
        }
        (Array.isArray(q.tags) ? q.tags : []).forEach((tg) => {
          if (S.safeKeys({ [tg]: 1 }).length) missedByTag[tg] = (missedByTag[tg] || 0) + 1;
        });
      });
    }

    // 3. Lab performance signals
    const bhAttempts = Math.max(0, Number(lp.bugHuntAttempts) || 0);
    const bhCorrect = Math.max(0, Math.min(bhAttempts, Number(lp.bugHuntCorrect) || 0));
    const bhAcc = bhAttempts > 0 ? Math.round((bhCorrect / bhAttempts) * 100) : null;
    const bhSolved = Array.isArray(lp.bugHuntSolved) ? lp.bugHuntSolved.length : 0;
    const lintDone = Array.isArray(lp.lintChallengesDone) ? lp.lintChallengesDone.length : 0;
    const engDone = Array.isArray(lp.engLabsDone) ? lp.engLabsDone.length : 0;

    // 4. Build evidence-backed recommendations
    const recs = [];
    const seen = new Set();
    const addRec = (id, severity, rank, topic, title, evidence, lessonNav, labNav, labLabel) => {
      if (seen.has(id)) return;
      seen.add(id);
      recs.push({ id, severity, rank, topic, title, evidence, lessonNav, labNav, labLabel });
    };

    // Weak quiz tags (<75%)
    Object.keys(tagStats)
      .map((k) => ({ ...tagStats[k], pct: Math.round((tagStats[k].ok / Math.max(1, tagStats[k].tot)) * 100) }))
      .filter((t) => t.tot >= 1 && t.pct < 75)
      .sort((a, b) => a.pct - b.pct || b.tot - a.tot)
      .slice(0, 5)
      .forEach((t, idx) => {
        const m = TOPIC_MAP[t.tag] || { proto: 'rtl-fundamentals', lab: { view: 'labs', labTab: 'eng' }, label: 'Engineering Labs' };
        const sev = t.pct < 50 ? 'CRITICAL' : (t.pct < 65 ? 'HIGH' : 'MODERATE');
        addRec(
          `tag_${t.tag}`, sev, 100 - t.pct + Math.min(10, t.tot) - idx,
          t.tag,
          `Remediate ${t.tag} concepts & practice`,
          `Quiz/Exam accuracy: ${t.ok}/${t.tot} (${t.pct}%). Below 75% mastery target.`,
          resolveLesson(m.proto), m.lab, m.label
        );
      });

    // Weak protocols (<75%)
    Object.keys(protoStats)
      .map((k) => ({ ...protoStats[k], pct: Math.round((protoStats[k].ok / Math.max(1, protoStats[k].tot)) * 100) }))
      .filter((p) => p.tot >= 1 && p.pct < 75)
      .sort((a, b) => a.pct - b.pct)
      .slice(0, 3)
      .forEach((p) => {
        const sev = p.pct < 50 ? 'CRITICAL' : 'HIGH';
        addRec(
          `proto_${p.id}`, sev, 92 - p.pct,
          p.name,
          `Re-study ${p.name} chapters & retake assessment`,
          `Protocol score: ${p.ok}/${p.tot} (${p.pct}%) across completed quizzes/exams.`,
          resolveLesson(p.id), { view: 'assessment' }, 'Assessment Lab'
        );
      });

    // Missed question hotspots
    Object.keys(missedByProto)
      .map((k) => ({ name: k, count: missedByProto[k] }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3)
      .forEach((m) => {
        addRec(
          `miss_${m.name}`, m.count >= 3 ? 'HIGH' : 'MODERATE', 70 + Math.min(20, m.count * 3),
          m.name,
          `Review ${m.count} missed question(s) in ${m.name}`,
          `Found ${m.count} incorrect question record(s) logged in missedQuestionIds.`,
          resolveTopicLessonByName(m.name), { view: 'interview' }, 'Interview Bank'
        );
      });

    // Bug Hunter & Lint performance
    if (bhAttempts >= 3 && bhAcc !== null && bhAcc < 70) {
      addRec(
        'lab_bh_acc', 'HIGH', 85,
        'RTL Debugging',
        'Strengthen RTL root-cause debugging before advancing',
        `Bug Hunter accuracy is ${bhCorrect}/${bhAttempts} (${bhAcc}%). Review hints & before/after waveforms.`,
        resolveLesson('rtl-fundamentals'), { view: 'bughunt', bhTab: 'hunt' }, 'Bug Hunter'
      );
    } else if (bhSolved === 0) {
      addRec(
        'lab_bh_start', 'EXPLORE', 42,
        'RTL Debugging',
        'Start hands-on RTL Bug Hunter exercises',
        '0/22 debugging challenges solved so far — apply reading in practice.',
        null, { view: 'bughunt', bhTab: 'hunt' }, 'Bug Hunter'
      );
    }
    if (lintDone < 4) {
      addRec(
        'lab_lint', 'EXPLORE', 38,
        'Lint Hygiene',
        'Complete RTL Lint Academy rule challenges',
        `Only ${lintDone}/18 lint rules practiced — build clean synthesizable habits early.`,
        null, { view: 'bughunt', bhTab: 'lint' }, 'Lint Academy'
      );
    }
    if (engDone < 3) {
      addRec(
        'lab_eng', 'EXPLORE', 45,
        'Core Labs',
        'Complete Engineering Labs Suite foundations',
        `${engDone}/7 core labs completed (Comb, Seq, FIFO, RAM, AXI4, APB4, CDC).`,
        null, { view: 'labs', labTab: 'eng' }, 'Eng Labs Suite'
      );
    }

    recs.sort((a, b) => b.rank - a.rank);

    // Cold-start fallback if learner has zero records yet
    if (recs.length === 0) {
      addRec(
        'start_axi', 'EXPLORE', 50,
        'Getting Started',
        'Begin with AMBA AXI4 & Core Diagnostics',
        'No weak-topic evidence yet — complete a short quiz or lab to unlock personalized remediation.',
        resolveLesson('axi4'), { view: 'assessment' }, 'Assessment Lab'
      );
    }

    return {
      totalAssess: allAssess.length,
      totalQuizItems,
      totalQuizOk,
      overallQuizPct: totalQuizItems ? Math.round((totalQuizOk / totalQuizItems) * 100) : null,
      missedCount: missedIds.length,
      bhAcc,
      bhSolved,
      lintDone,
      engDone,
      recs
    };
  }

  function sevBadge(sev) {
    if (sev === 'CRITICAL') return 'badge-rose';
    if (sev === 'HIGH') return 'badge-amber';
    if (sev === 'MODERATE') return 'badge-primary';
    return 'badge-neutral';
  }

  function render(mount, opts) {
    if (!mount) return;
    const state = (opts && opts.state) || {};
    const onNavigate = (opts && typeof opts.onNavigate === 'function') ? opts.onNavigate : () => {};
    const res = analyze(state);

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-rose">Feature #15</span>
              <span class="badge badge-emerald mono">${res.recs.length} recommendation(s)</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.25rem">Adaptive Learning Recommendations</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Evidence-backed lesson &amp; lab suggestions computed locally from your quizzes, incorrect answers, lab accuracy, and weak topics.</p>
          </div>
        </div>

        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Quizzes Analyzed</div><div class="iv-kpi-val" style="color:var(--primary)">${res.totalAssess}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Quiz Accuracy</div><div class="iv-kpi-val" style="color:${res.overallQuizPct != null && res.overallQuizPct < 75 ? 'var(--amber)' : 'var(--emerald)'}">${res.overallQuizPct == null ? '—' : res.overallQuizPct + '%'}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Missed Bank Qs</div><div class="iv-kpi-val" style="color:${res.missedCount > 0 ? 'var(--rose)' : 'var(--emerald)'}">${res.missedCount}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Bug Hunter Acc</div><div class="iv-kpi-val" style="color:var(--violet)">${res.bhAcc == null ? '—' : res.bhAcc + '%'}</div><div class="kpi-foot">${res.bhSolved}/22 solved</div></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${res.recs.map((r, i) => `
            <div class="panel" style="padding:13px 14px;background:var(--surface-2);border-left:4px solid ${r.severity === 'CRITICAL' ? 'var(--rose)' : r.severity === 'HIGH' ? 'var(--amber)' : r.severity === 'MODERATE' ? 'var(--primary)' : 'var(--border-strong)'};display:flex;flex-direction:column;gap:8px">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
                <div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                    <span class="badge ${sevBadge(r.severity)}">${S.esc(r.severity)}</span>
                    <span class="badge badge-neutral">${S.esc(r.topic)}</span>
                  </div>
                  <strong style="font-size:0.95rem">${S.esc(r.title)}</strong>
                  <div style="font-size:0.82rem;color:var(--text-2);margin-top:3px"><strong>Evidence:</strong> ${S.esc(r.evidence)}</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  ${r.lessonNav ? `<button type="button" class="btn btn-primary btn-sm" data-ar-lesson="${i}">Open Lesson →</button>` : ''}
                  ${r.labNav ? `<button type="button" class="btn btn-sm" data-ar-lab="${i}">${S.esc(r.labLabel || 'Open Lab')}</button>` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="lab-honesty-note"><strong>Transparency note:</strong> Every recommendation lists the exact local evidence that triggered it (no opaque AI guesses). Reading alone does not raise your quiz accuracy — retake quizzes or solve debugging labs to clear remediation items.</div>
      </div>
    `;

    mount.querySelectorAll('[data-ar-lesson]').forEach((b) => {
      b.addEventListener('click', () => {
        const r = res.recs[Number(b.dataset.arLesson)];
        if (r && r.lessonNav) onNavigate(r.lessonNav);
      });
    });
    mount.querySelectorAll('[data-ar-lab]').forEach((b) => {
      b.addEventListener('click', () => {
        const r = res.recs[Number(b.dataset.arLab)];
        if (r && r.labNav) onNavigate(r.labNav);
      });
    });
  }

  return { TOPIC_MAP, analyze, render };
})();
