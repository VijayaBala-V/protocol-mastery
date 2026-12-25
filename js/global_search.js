'use strict';
/**
 * PM.GlobalSearch — Unified Offline Engineering Search (Platform Enhancement #1)
 *
 * Lazily indexes all existing content across:
 *   - Protocols, chapters & lessons (PM.Content.PROTOCOLS)
 *   - RTL examples & labs (PM.EngLabs, PM.Playground, PM.CdcLab, PM.SvaLab, PM.StaLab, etc.)
 *   - Interview & MCQ bank (PM.Questions.BANK)
 *   - RTL Bug Hunter challenges (PM.BugHunt.CHALLENGES)
 *   - RTL Lint Academy rules (PM.LintLab.RULES)
 *   - Cheat Sheets & Problem Drills (PM.CheatLab, PM.DrillsLab)
 *
 * Features: category filters, search history, bookmarked results (additive IndexedDB
 * labProgress.searchHistory & labProgress.searchBookmarks), ranked results (capped at 50).
 * Zero external dependencies, zero background timers, mobile-first.
 */
window.PM = window.PM || {};

PM.GlobalSearch = (function () {
  const S = PM.Sec;
  const MAX_RESULTS = 50;
  const MAX_HISTORY = 12;
  const CATEGORIES = ['All', 'Protocols', 'Lessons', 'RTL Examples', 'Questions', 'Labs', 'Bugs', 'Lint Rules', 'Bookmarked'];

  let cachedIndex = null;
  let curQuery = '';
  let curCat = 'All';

  function stripTags(html) {
    return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function buildIndex() {
    const items = [];
    const push = (id, cat, title, subtitle, text, nav) => {
      const t = S.safeStr(title, 200, '');
      const sub = S.safeStr(subtitle, 160, '');
      const body = S.safeStr(text, 800, '');
      items.push({
        id: S.safeStr(id, 120, 'item'),
        cat,
        title: t,
        subtitle: sub,
        text: body,
        tLow: t.toLowerCase(),
        bLow: (sub + ' ' + body).toLowerCase(),
        nav
      });
    };

    // 1. Protocols & Lessons (PM.Content)
    if (PM.Content && Array.isArray(PM.Content.PROTOCOLS)) {
      PM.Content.PROTOCOLS.forEach((p) => {
        push(`proto:${p.id}`, 'Protocols', p.name, p.category || p.code || 'Protocol', p.description || '', { view: 'reader', protocolId: p.id, chapterId: p.chapters && p.chapters[0] ? p.chapters[0].id : '' });
        (p.chapters || []).forEach((ch) => {
          push(`ch:${p.id}:${ch.id}`, 'Lessons', `${p.code || p.name}: ${ch.title}`, p.name, (ch.sections || []).map((s) => s.title || '').join(' · '), { view: 'reader', protocolId: p.id, chapterId: ch.id });
          (ch.sections || []).forEach((sec) => {
            push(`sec:${p.id}:${ch.id}:${sec.id}`, 'Lessons', sec.title || ch.title, `${p.name} · ${ch.title}`, stripTags(sec.body || sec.html || ''), { view: 'reader', protocolId: p.id, chapterId: ch.id });
          });
        });
      });
    }

    // 2. Questions Bank (PM.Questions)
    if (PM.Questions && Array.isArray(PM.Questions.BANK)) {
      PM.Questions.BANK.forEach((q) => {
        push(`q:${q.id}`, 'Questions', q.question, `${q.protocol || ''} · ${q.difficulty || ''}`, (q.explanation || '') + ' ' + (q.tags || []).join(' '), { view: 'interview' });
      });
    }

    // 3. Engineering Labs & RTL Examples
    if (PM.EngLabs && Array.isArray(PM.EngLabs.LABS)) {
      PM.EngLabs.LABS.forEach((l) => {
        push(`eng:${l.id}`, 'Labs', l.title, `Eng Labs Suite · ${l.badge || ''}`, l.concept || '', { view: 'labs', labTab: 'eng' });
        if (l.code && l.code.rtl) {
          push(`rtl:eng:${l.id}`, 'RTL Examples', `${l.title} — RTL`, 'Synthesizable RTL', l.code.rtl, { view: 'labs', labTab: 'eng' });
        }
      });
    }
    if (PM.Playground && Array.isArray(PM.Playground.PRESETS)) {
      PM.Playground.PRESETS.forEach((pr) => {
        push(`rtl:pg:${pr.id}`, 'RTL Examples', pr.name, 'RTL Playground Preset', (pr.desc || '') + ' ' + (pr.rtl || ''), { view: 'labs', labTab: 'pg' });
      });
    }
    if (PM.CdcLab && Array.isArray(PM.CdcLab.ERRORS)) {
      PM.CdcLab.ERRORS.forEach((e) => {
        push(`cdc:${e.id}`, 'Labs', `${e.rule}: ${e.title}`, 'CDC Visual Lab', e.shortDesc || '', { view: 'labs', labTab: 'cdc' });
      });
    }
    if (PM.SvaLab && Array.isArray(PM.SvaLab.PROPERTIES)) {
      PM.SvaLab.PROPERTIES.forEach((p) => {
        push(`sva:${p.id}`, 'Labs', `SVA: ${p.title}`, p.category || 'SVA Lab', (p.plain || '') + ' ' + (p.sva || ''), { view: 'labs', labTab: 'sva' });
      });
    }
    if (PM.DrillsLab && Array.isArray(PM.DrillsLab.DRILLS)) {
      PM.DrillsLab.DRILLS.forEach((d) => {
        push(`dr:${d.id}`, 'Labs', d.title, `Problem Drill · ${d.topic}`, d.prompt || '', { view: 'labs', labTab: 'drills' });
      });
    }
    if (PM.CheatLab && Array.isArray(PM.CheatLab.SHEETS)) {
      PM.CheatLab.SHEETS.forEach((cs) => {
        push(`cs:${cs.id}`, 'Labs', cs.title, `Cheat Sheet · ${cs.tag}`, (cs.lines || []).join(' '), { view: 'labs', labTab: 'sheets' });
      });
    }

    // 4. Bug Hunter (PM.BugHunt)
    if (PM.BugHunt && Array.isArray(PM.BugHunt.CHALLENGES)) {
      PM.BugHunt.CHALLENGES.forEach((c) => {
        push(`bh:${c.id}`, 'Bugs', c.title, `${c.bugCat} · ${c.difficulty}`, (c.intention || '') + ' ' + (c.explain || ''), { view: 'bughunt', bhTab: 'hunt' });
      });
    }

    // 5. Lint Rules (PM.LintLab)
    if (PM.LintLab && Array.isArray(PM.LintLab.RULES)) {
      PM.LintLab.RULES.forEach((r) => {
        push(`lint:${r.id}`, 'Lint Rules', `${r.ruleId}: ${r.category}`, `Lint Academy · ${r.sev}`, (r.violation || '') + ' ' + (r.synthesis || ''), { view: 'bughunt', bhTab: 'lint' });
      });
    }

    // Additional Lab modules overview entries
    [
      ['mod:sta', 'STA & SDC Constraint Lab', 'Setup/Hold, OCV, Multicycle, Generated Clocks, SDC Checker', 'sta'],
      ['mod:staa', 'Static Timing Analysis (STA) Academy', 'Timing paths, Setup/Hold equations, WNS/TNS, Skew, Jitter, Uncertainty, SDC', 'staa'],
      ['mod:pd', 'Timing Closure & Physical Design Academy', 'CTS, CRPR, Useful Skew, ECO Fixing, SI/Crosstalk, IR Drop, EM', 'pd'],
      ['mod:ma', 'Pipeline & Cache Lab', '5-Stage Pipeline hazards, forwarding, branch flush, LRU Cache', 'ma'],
      ['mod:soc', 'SoC Interconnect & Arbiter Lab', 'Fixed/RR/WRR arbiter, starvation, 2x2 Crossbar QoS, AMBA matrix', 'soc'],
      ['mod:soca', 'SoC Architecture Academy', 'Bus hierarchy, arbitration, crossbars, NoC deadlocks, address decoding, memory maps', 'soca'],
      ['mod:uvm', 'Verification & UVM Lab', 'Topology SVG, TLM ports, 9 phases, coverage closure', 'uvm'],
      ['mod:dva', 'Design Verification (DV) Academy', 'Drivers, monitors, scoreboards, SVA assertions, functional coverage, UVM', 'dva'],
      ['mod:svacad', 'SystemVerilog Academy', 'Data types, packed/unpacked, interfaces, packages, OOP, constraints, event scheduling', 'svacad'],
      ['mod:mema', 'Advanced Memory Design Academy', '6T SRAM, banking, interleaving, RDW bypass, SECDED ECC, DRAM controllers', 'mema'],
      ['mod:pdfund', 'Physical Design Fundamentals', 'Floorplanning, placement, congestion, CTS, routing, DRC/LVS/LEC sign-off', 'pdfund'],
      ['mod:prta', 'Advanced Protocol Academy', 'AXI4, AXI4-Stream, AHB, APB, PCIe TLP/DLLP/LTSSM, ACE/CXL, UFS/UniPro/M-PHY', 'prta'],
      ['mod:lp', 'Low-Power Design Lab', 'ICG clock gating, Isolation, Retention, PD_SW sequence, UPF', 'lp'],
      ['mod:lpa', 'Low Power RTL Academy', 'Clock gating, power gating, isolation cells, retention SRFF, IEEE 1801 UPF', 'lpa'],
      ['mod:dft', 'DFT Basics Lab', 'Scan chain SE/SI/SO, 16-state JTAG TAP, MBIST March C-', 'dft'],
      ['mod:weng', 'Waveform Animation Engine', '9 deterministic scenarios, speed, zoom, truth table', 'weng']
    ].forEach(([id, title, txt, tab]) => {
      push(id, 'Labs', title, 'Engineering Lab', txt, { view: 'labs', labTab: tab });
    });
    push('mod:le', 'Labs', 'Intelligent Learning Engine', 'My Roadmap · Adaptive Coach', 'Adaptive mastery coach, 4-pillar readiness score, SM-2 queue, time-boxed study plan', { view: 'roadmap' });
    push('mod:ar', 'Labs', 'Adaptive Learning Recommendations', 'My Roadmap · Remediation', 'Analyze quizzes, missed answers, lab accuracy & weak topics to recommend lessons', { view: 'roadmap' });
    push('mod:rv', 'Labs', 'Revision Scheduler', 'My Roadmap · SM-2 Spaced Repetition', 'Schedule technical revision topics as Understood or Needs Revision', { view: 'roadmap' });
    push('mod:hm', 'Labs', 'Learning Activity Heatmap', 'My Roadmap · Streaks & Study Time', 'GitHub-style daily heatmap showing study time, lessons completed & streak history', { view: 'roadmap' });
    push('mod:cm', 'Labs', 'Concept Mastery Tracking', 'My Roadmap · Evidence-Based Proficiency', 'Track topic mastery strictly from quizzes, labs & reviews (reading = 0% weight)', { view: 'roadmap' });
    push('mod:ir', 'Labs', 'RTL Interview Readiness Score', 'My Roadmap · 7-Pillar Radar', 'Separate readiness scores for RTL, SV, CDC, Protocols, Verification, STA & Microarch', { view: 'roadmap' });
    push('mod:sp', 'Labs', 'Personalized Study Plans', 'My Roadmap · Weekly Goals', 'Weekly goals, daily targets, planned study time & action checklist', { view: 'roadmap' });
    push('mod:br', 'Labs', 'Offline Backup & Recovery', 'Settings · SHA-256 Restore', 'Validated JSON export/import, SHA-256 verification, pre-restore snapshot & rollback', { view: 'settings' });
    push('mod:rtliv', 'Labs', 'RTL Design Engineer Interview Simulator', 'Engineering Labs · Timed Loop', '12 whiteboard RTL scenarios with follow-ups, scratchpad, hints, rubrics & Hire Signal debrief', { view: 'labs', labTab: 'rtliv' });
    push('mod:ivenv', 'Labs', 'Interactive Interview Prep Environment', 'Interview Lab · 14 Categories / 6 Modes', 'Technical, RTL Coding, Debugging, Timing Analysis, Architecture & Progressive Mock with 7-dimension rubrics', { view: 'ivenv' });

    return items;
  }

  function getIndex() {
    if (!cachedIndex) cachedIndex = buildIndex();
    return cachedIndex;
  }

  function resetIndex() {
    cachedIndex = null;
  }

  function runSearch(index, query, category, bookmarks) {
    const q = S.safeStr(query, 120, '').trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean).slice(0, 6) : [];
    const bmSet = new Set(Array.isArray(bookmarks) ? bookmarks : []);
    const hits = [];

    for (let i = 0; i < index.length; i++) {
      const it = index[i];
      if (category === 'Bookmarked' && !bmSet.has(it.id)) continue;
      if (category !== 'All' && category !== 'Bookmarked' && it.cat !== category) continue;

      if (!terms.length) {
        hits.push({ item: it, score: bmSet.has(it.id) ? 2 : 1 });
        if (hits.length >= MAX_RESULTS && category === 'All') break;
        continue;
      }

      let score = 0;
      let matchedAll = true;
      for (let ti = 0; ti < terms.length; ti++) {
        const term = terms[ti];
        if (it.tLow.includes(term)) score += 10;
        else if (it.bLow.includes(term)) score += 3;
        else { matchedAll = false; break; }
      }
      if (matchedAll) {
        if (bmSet.has(it.id)) score += 4;
        hits.push({ item: it, score });
      }
    }

    hits.sort((a, b) => b.score - a.score);
    return {
      totalMatches: hits.length,
      items: hits.slice(0, MAX_RESULTS).map((h) => h.item)
    };
  }

  function addHistory(labState, query) {
    const q = S.safeStr(query, 80, '').trim();
    if (!q || !labState) return;
    if (!Array.isArray(labState.searchHistory)) labState.searchHistory = [];
    labState.searchHistory = [q].concat(labState.searchHistory.filter((x) => x.toLowerCase() !== q.toLowerCase())).slice(0, MAX_HISTORY);
  }

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    const onNavigate = (opts && typeof opts.onNavigate === 'function') ? opts.onNavigate : () => {};
    const index = getIndex();
    const bookmarks = Array.isArray(labState.searchBookmarks) ? labState.searchBookmarks : [];
    const bmSet = new Set(bookmarks);
    const history = Array.isArray(labState.searchHistory) ? labState.searchHistory : [];
    const res = runSearch(index, curQuery, curCat, bookmarks);

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Global Engineering Search</span>
              <span class="badge badge-neutral mono">${index.length} indexed items</span>
            </div>
            <h1 class="page-title" style="margin:2px 0 4px;font-size:1.3rem">Search Protocols, RTL, Questions, Labs &amp; Lint</h1>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Runs 100% offline in browser memory with lazy indexing.</p>
          </div>
        </div>

        <form id="gsForm" style="display:flex;gap:8px;flex-wrap:wrap">
          <input class="input" id="gsInput" type="search" maxlength="120" placeholder="Try: gray code, 4KB, latch, APB4, setup slack, JTAG…" value="${S.esc(curQuery)}" style="flex:1;min-width:200px" aria-label="Global engineering search" />
          <button type="submit" class="btn btn-primary btn-sm">Search</button>
          ${curQuery ? '<button type="button" class="btn btn-ghost btn-sm" id="gsClearBtn">Clear</button>' : ''}
        </form>

        <div class="cdclab-tabs" role="tablist" aria-label="Search category filter">
          ${CATEGORIES.map((c) => `<button type="button" class="cdclab-tab ${curCat === c ? 'active' : ''}" data-gs-cat="${S.esc(c)}">${S.esc(c)}${c === 'Bookmarked' ? ` (${bookmarks.length})` : ''}</button>`).join('')}
        </div>

        ${history.length ? `
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span class="mono" style="font-size:0.72rem;color:var(--text-3)">Recent:</span>
            ${history.map((h) => `<button type="button" class="tag-chip" data-gs-hist="${S.esc(h)}">${S.esc(h)}</button>`).join('')}
            <button type="button" class="btn btn-sm btn-ghost" id="gsClrHistBtn" style="padding:2px 8px;font-size:0.7rem">Clear History</button>
          </div>
        ` : ''}

        <div class="mono" style="font-size:0.78rem;color:var(--text-3)">
          Showing ${res.items.length} of ${res.totalMatches} match(es)${res.totalMatches > MAX_RESULTS ? ` (top ${MAX_RESULTS})` : ''}
        </div>

        ${res.items.length === 0
          ? '<div class="empty-state" style="padding:24px">No matching engineering items found. Try broader terms or switch category to <strong>All</strong>.</div>'
          : `<div style="display:flex;flex-direction:column;gap:8px">
              ${res.items.map((it) => {
                const isBm = bmSet.has(it.id);
                return `
                  <div class="panel" style="padding:12px 14px;background:var(--surface-2);display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
                    <div style="flex:1;min-width:190px">
                      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:3px">
                        <span class="badge badge-primary">${S.esc(it.cat)}</span>
                        <span class="mono" style="font-size:0.72rem;color:var(--text-3)">${S.esc(it.subtitle)}</span>
                      </div>
                      <strong style="font-size:0.9rem">${S.esc(it.title)}</strong>
                      ${it.text ? `<div style="font-size:0.79rem;color:var(--text-2);margin-top:3px">${S.esc(it.text.slice(0, 150))}${it.text.length > 150 ? '…' : ''}</div>` : ''}
                    </div>
                    <div style="display:flex;gap:6px;align-items:center">
                      <button type="button" class="btn btn-sm ${isBm ? 'btn-primary' : ''}" data-gs-bm="${S.esc(it.id)}" aria-label="Bookmark result">${isBm ? '★ Saved' : '☆ Save'}</button>
                      <button type="button" class="btn btn-sm btn-emerald" data-gs-go="${S.esc(it.id)}">Open →</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>`}
      </div>
    `;

    mount.querySelector('#gsForm').addEventListener('submit', (e) => {
      e.preventDefault();
      curQuery = S.safeStr(mount.querySelector('#gsInput').value, 120, '').trim();
      if (curQuery) { addHistory(labState, curQuery); onSave(); }
      render(mount, opts);
    });
    const clrBtn = mount.querySelector('#gsClearBtn');
    if (clrBtn) clrBtn.addEventListener('click', () => { curQuery = ''; render(mount, opts); });
    mount.querySelectorAll('[data-gs-cat]').forEach((b) => {
      b.addEventListener('click', () => { curCat = b.dataset.gsCat; render(mount, opts); });
    });
    mount.querySelectorAll('[data-gs-hist]').forEach((b) => {
      b.addEventListener('click', () => { curQuery = b.dataset.gsHist; render(mount, opts); });
    });
    const clrHist = mount.querySelector('#gsClrHistBtn');
    if (clrHist) clrHist.addEventListener('click', () => { labState.searchHistory = []; onSave(); render(mount, opts); });
    mount.querySelectorAll('[data-gs-bm]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.gsBm;
        if (!Array.isArray(labState.searchBookmarks)) labState.searchBookmarks = [];
        const i = labState.searchBookmarks.indexOf(id);
        if (i >= 0) labState.searchBookmarks.splice(i, 1);
        else labState.searchBookmarks.push(id);
        onSave();
        render(mount, opts);
      });
    });
    mount.querySelectorAll('[data-gs-go]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = index.find((x) => x.id === b.dataset.gsGo);
        if (item && item.nav) onNavigate(item.nav);
      });
    });
  }

  return { CATEGORIES, buildIndex, resetIndex, runSearch, render };
})();
