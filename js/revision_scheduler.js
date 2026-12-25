'use strict';
/**
 * PM.RevisionScheduler — Spaced-Repetition Technical Revision Scheduler (#16)
 *
 * Reuses PM.Analytics.sm2Review() for deterministic SM-2 intervals.
 * Features:
 *   - 18 curated core semiconductor revision topics across all domains
 *   - Add custom personal revision topics (stored locally)
 *   - One-tap "Understood" (Good=3), "Easy" (Easy=4), or "Needs Revision" (Again=1)
 *   - Filter by Due Now, Needs Revision, Scheduled, or All
 *   - Additive backward-compatible IndexedDB persistence:
 *     state.labProgress.revisionCards & state.labProgress.revisionCustom
 *     (leaves existing state.srsCards completely untouched!)
 */
window.PM = window.PM || {};

PM.RevisionScheduler = (function () {
  const S = PM.Sec;
  const MAX_CUSTOM = 60;
  const DAY_MS = 86400000;

  const SEED_TOPICS = [
    { id: 'rev_axi_hs',     domain: 'Protocols',     title: 'AXI4 VALID/READY Stability & Deadlock Rule',     nav: { view: 'labs', labTab: 'prta' } },
    { id: 'rev_axi_4kb',    domain: 'Protocols',     title: 'AXI4 4 KB Boundary & Burst Byte Math',           nav: { view: 'labs', labTab: 'axi' } },
    { id: 'rev_apb_fsm',    domain: 'Protocols',     title: 'APB4 SETUP → ACCESS & PREADY/PSLVERR Timing',    nav: { view: 'labs', labTab: 'eng' } },
    { id: 'rev_pcie_fc',    domain: 'Protocols',     title: 'PCIe Credit Flow Control & LTSSM Bring-Up',      nav: { view: 'labs', labTab: 'prta' } },
    { id: 'rev_cdc_2ff',    domain: 'CDC',           title: '2-FF Synchronizer, MTBF & Pulse CDC',            nav: { view: 'labs', labTab: 'cdc' } },
    { id: 'rev_cdc_gray',   domain: 'CDC',           title: 'Async FIFO Gray Pointer Full/Empty Logic',       nav: { view: 'labs', labTab: 'eng' } },
    { id: 'rev_rdc_rst',    domain: 'CDC',           title: 'Async-Assert / Sync-Deassert Reset Bridge',      nav: { view: 'labs', labTab: 'weng' } },
    { id: 'rev_sta_su_hld', domain: 'STA',           title: 'Setup/Hold Equations, Skew & Uncertainty',       nav: { view: 'labs', labTab: 'staa' } },
    { id: 'rev_sta_mcp',    domain: 'STA',           title: 'Multicycle Path (-setup N / -hold N-1)',         nav: { view: 'labs', labTab: 'sta' } },
    { id: 'rev_pd_crpr',    domain: 'PD',            title: 'CTS, CRPR Credit & Useful Skew Window',          nav: { view: 'labs', labTab: 'pd' } },
    { id: 'rev_rtl_nba',    domain: 'RTL',           title: 'Blocking (=) vs Non-Blocking (<=) Scheduling',   nav: { view: 'review' } },
    { id: 'rev_rtl_latch',  domain: 'RTL',           title: 'Avoiding Inferred Latches in always_comb',       nav: { view: 'bughunt', bhTab: 'lint' } },
    { id: 'rev_rtl_signed', domain: 'RTL',           title: 'Mixed Signed/Unsigned Expression Trap',          nav: { view: 'review' } },
    { id: 'rev_sv_dist',    domain: 'SystemVerilog', title: 'Constraints dist (:= vs :/) & solve-before',     nav: { view: 'labs', labTab: 'svacad' } },
    { id: 'rev_sv_oop',     domain: 'SystemVerilog', title: 'SV Handles, Deep Copy & virtual Methods',        nav: { view: 'labs', labTab: 'svacad' } },
    { id: 'rev_mem_ecc',    domain: 'Memory',        title: 'SECDED Hamming ECC & Partial-Write RMW',         nav: { view: 'labs', labTab: 'mema' } },
    { id: 'rev_lp_iso',     domain: 'Low Power',     title: 'ICG Latch, Isolation Clamps & SRFF Ordering',    nav: { view: 'labs', labTab: 'lpa' } },
    { id: 'rev_dv_sva',     domain: 'Verification',  title: 'SVA |-> vs |=>, Vacuous Pass & Coverage Holes',  nav: { view: 'labs', labTab: 'dva' } }
  ];

  let filterMode = 'due'; // due | weak | scheduled | all

  function getAllTopics(labState) {
    const custom = Array.isArray(labState && labState.revisionCustom) ? labState.revisionCustom : [];
    return SEED_TOPICS.concat(custom);
  }

  function classifyCard(card, nowMs) {
    const now = nowMs || Date.now();
    if (!card) return 'due';
    if (card.reps === 0 && card.lapses > 0) return 'weak';
    if (card.dueAt <= now) return 'due';
    return 'scheduled';
  }

  function fmtInterval(card, nowMs) {
    if (!card) return 'Not scheduled yet';
    const now = nowMs || Date.now();
    const diffMs = card.dueAt - now;
    if (diffMs <= 0) return 'Due now';
    const mins = Math.round(diffMs / 60000);
    if (mins < 60) return `In ${Math.max(1, mins)}m`;
    const hrs = Math.round(diffMs / 3600000);
    if (hrs < 48) return `In ${hrs}h`;
    const days = Math.round(diffMs / DAY_MS);
    return `In ${days}d`;
  }

  function reviewTopic(labState, topicId, quality) {
    if (!labState.revisionCards || !S.isPlainObject(labState.revisionCards)) labState.revisionCards = {};
    const prev = labState.revisionCards[topicId] || null;
    const next = PM.Analytics
      ? PM.Analytics.sm2Review(prev, quality)
      : { reps: quality === 1 ? 0 : 1, intervalDays: quality === 1 ? 0.01 : 1, ease: 2.5, dueAt: Date.now() + (quality === 1 ? 900000 : DAY_MS), lapses: quality === 1 ? 1 : 0, lastReviewedAt: Date.now() };
    labState.revisionCards[topicId] = next;
    return next;
  }

  function summarize(topics, cards, nowMs) {
    const now = nowMs || Date.now();
    let due = 0, weak = 0, scheduled = 0;
    topics.forEach((t) => {
      const cls = classifyCard(cards[t.id], now);
      if (cls === 'weak') weak += 1;
      else if (cls === 'due') due += 1;
      else scheduled += 1;
    });
    return { due, weak, scheduled, total: topics.length };
  }

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    const onNavigate = (opts && typeof opts.onNavigate === 'function') ? opts.onNavigate : () => {};
    const onToast = (opts && typeof opts.onToast === 'function') ? opts.onToast : () => {};
    if (!labState.revisionCards || !S.isPlainObject(labState.revisionCards)) labState.revisionCards = {};
    if (!Array.isArray(labState.revisionCustom)) labState.revisionCustom = [];

    const now = Date.now();
    const topics = getAllTopics(labState);
    const cards = labState.revisionCards;
    const stats = summarize(topics, cards, now);

    const visible = topics.filter((t) => {
      const cls = classifyCard(cards[t.id], now);
      if (filterMode === 'all') return true;
      if (filterMode === 'due') return cls === 'due' || cls === 'weak';
      return cls === filterMode;
    }).sort((a, b) => {
      const ca = cards[a.id], cb = cards[b.id];
      const da = ca ? ca.dueAt : 0;
      const db = cb ? cb.dueAt : 0;
      return da - db;
    });

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-primary">Feature #16</span>
              <span class="badge badge-emerald mono">SM-2 Spaced Repetition</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.25rem">Technical Revision Scheduler</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Mark topics as <strong>Understood</strong> to lengthen review intervals or <strong>Needs Revision</strong> to bring them right back into queue.</p>
          </div>
        </div>

        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Due / Action</div><div class="iv-kpi-val" style="color:var(--amber)">${stats.due + stats.weak}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Needs Revision</div><div class="iv-kpi-val" style="color:var(--rose)">${stats.weak}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Scheduled</div><div class="iv-kpi-val" style="color:var(--emerald)">${stats.scheduled}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Total Topics</div><div class="iv-kpi-val" style="color:var(--primary)">${stats.total}</div></div>
        </div>

        <form id="revAddForm" class="panel" style="padding:12px;background:var(--surface-2);display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <input class="input" id="revNewTitle" maxlength="100" placeholder="Add custom topic (e.g., DDR5 bank group refresh)" style="flex:1;min-width:190px" />
          <select class="select" id="revNewDomain" style="width:auto;min-width:130px" aria-label="Topic domain">
            ${['RTL', 'SystemVerilog', 'CDC', 'Protocols', 'STA', 'PD', 'Memory', 'Low Power', 'Verification'].map((d) => `<option value="${S.esc(d)}">${S.esc(d)}</option>`).join('')}
          </select>
          <button type="submit" class="btn btn-primary btn-sm">+ Add Topic</button>
        </form>

        <div class="cdclab-tabs" role="tablist" aria-label="Revision queue filter">
          <button type="button" class="cdclab-tab ${filterMode === 'due' ? 'active' : ''}" data-rvf="due">Due Now (${stats.due + stats.weak})</button>
          <button type="button" class="cdclab-tab ${filterMode === 'weak' ? 'active' : ''}" data-rvf="weak">Needs Revision (${stats.weak})</button>
          <button type="button" class="cdclab-tab ${filterMode === 'scheduled' ? 'active' : ''}" data-rvf="scheduled">Scheduled (${stats.scheduled})</button>
          <button type="button" class="cdclab-tab ${filterMode === 'all' ? 'active' : ''}" data-rvf="all">All (${stats.total})</button>
        </div>

        ${visible.length === 0
          ? '<div class="empty-state" style="padding:20px">Nothing in this queue right now — great job staying caught up!</div>'
          : `<div style="display:flex;flex-direction:column;gap:8px">
              ${visible.map((t) => {
                const c = cards[t.id];
                const cls = classifyCard(c, now);
                const isCustom = !SEED_TOPICS.some((s) => s.id === t.id);
                return `
                  <div class="panel" style="padding:12px 14px;background:var(--surface-2);border-left:4px solid ${cls === 'weak' ? 'var(--rose)' : cls === 'due' ? 'var(--amber)' : 'var(--emerald)'};display:flex;flex-direction:column;gap:8px">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
                      <div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:3px">
                          <span class="badge badge-neutral">${S.esc(t.domain)}</span>
                          <span class="badge ${cls === 'weak' ? 'badge-rose' : cls === 'due' ? 'badge-amber' : 'badge-emerald'} mono">${S.esc(fmtInterval(c, now))}</span>
                          ${c ? `<span class="badge badge-neutral mono">reps: ${c.reps} · ease: ${c.ease}</span>` : ''}
                        </div>
                        <strong style="font-size:0.92rem">${S.esc(t.title)}</strong>
                      </div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <button type="button" class="btn btn-sm" style="border-color:var(--rose);color:var(--rose)" data-rv-q="1" data-rv-id="${S.esc(t.id)}">Needs Revision</button>
                        <button type="button" class="btn btn-sm btn-emerald" data-rv-q="3" data-rv-id="${S.esc(t.id)}">Understood</button>
                        <button type="button" class="btn btn-sm" data-rv-q="4" data-rv-id="${S.esc(t.id)}">Easy</button>
                        ${t.nav ? `<button type="button" class="btn btn-sm" data-rv-go="${S.esc(t.id)}">Review →</button>` : ''}
                        ${isCustom ? `<button type="button" class="btn btn-sm btn-danger" data-rv-del="${S.esc(t.id)}">Del</button>` : ''}
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>`}
      </div>
    `;

    mount.querySelector('#revAddForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = S.safeStr(mount.querySelector('#revNewTitle').value, 100, '').trim();
      const domain = S.safeStr(mount.querySelector('#revNewDomain').value, 32, 'RTL');
      if (!title) { onToast('Enter a topic title first.', 'warning'); return; }
      if (labState.revisionCustom.length >= MAX_CUSTOM) { onToast(`Custom topic limit (${MAX_CUSTOM}) reached.`, 'warning'); return; }
      labState.revisionCustom.unshift({ id: 'revc_' + Date.now() + '_' + Math.floor(Math.random() * 999), domain, title, nav: null });
      onSave();
      onToast('Revision topic added.', 'success');
      render(mount, opts);
    });

    mount.querySelectorAll('[data-rvf]').forEach((b) => {
      b.addEventListener('click', () => { filterMode = b.dataset.rvf; render(mount, opts); });
    });

    mount.querySelectorAll('[data-rv-q]').forEach((b) => {
      b.addEventListener('click', () => {
        const q = Number(b.dataset.rvQ);
        const id = b.dataset.rvId;
        const next = reviewTopic(labState, id, q);
        onSave();
        onToast(q === 1 ? 'Marked Needs Revision (~15 min).' : `Scheduled next review: ${fmtInterval(next)}.`, q === 1 ? 'info' : 'success');
        render(mount, opts);
      });
    });

    mount.querySelectorAll('[data-rv-go]').forEach((b) => {
      b.addEventListener('click', () => {
        const t = topics.find((x) => x.id === b.dataset.rvGo);
        if (t && t.nav) onNavigate(t.nav);
      });
    });

    mount.querySelectorAll('[data-rv-del]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.rvDel;
        labState.revisionCustom = labState.revisionCustom.filter((x) => x.id !== id);
        delete labState.revisionCards[id];
        onSave();
        onToast('Custom topic removed.', 'info');
        render(mount, opts);
      });
    });
  }

  return { SEED_TOPICS, classifyCard, reviewTopic, summarize, render };
})();
