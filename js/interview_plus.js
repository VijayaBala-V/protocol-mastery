'use strict';
/**
 * PM.InterviewPlus — Role-Based Timed Mock Interview Round & SM-2 SRS Flashcards (Roadmap #8)
 * Reuses PM.Questions.BANK and PM.Analytics.sm2Review() with zero duplicated content.
 */
window.PM = window.PM || {};

PM.InterviewPlus = (function () {
  const S = PM.Sec;
  let subTab = 'mock'; // 'mock' | 'srs'

  // Timed Mock Interview state
  let mock = null; // { trackId, trackName, items, idx, revealed, scores, remainingSec, timerId, done }
  // SRS Flashcard state
  let srs = { currentId: null, revealed: false, reviewedToday: 0 };

  function stopMockTimer() {
    if (mock && mock.timerId) {
      clearInterval(mock.timerId);
      mock.timerId = null;
    }
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }

  function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function buildDueQueue(state) {
    const bank = (PM.Questions && PM.Questions.BANK) || [];
    const cards = (state && state.srsCards) || {};
    const now = Date.now();
    const due = [];
    const unseen = [];
    bank.forEach((q) => {
      const c = cards[q.id];
      if (!c) unseen.push(q);
      else if (c.dueAt <= now) due.push({ q, dueAt: c.dueAt });
    });
    due.sort((a, b) => a.dueAt - b.dueAt);
    return {
      due: due.map((x) => x.q),
      unseen
    };
  }

  function startMockRound(trackId, count, durationMin, state) {
    stopMockTimer();
    const tracks = (PM.Analytics && PM.Analytics.TRACKS) || [];
    const track = tracks.find((t) => t.id === trackId) || tracks[0] || { id: 'rtl-design', name: 'RTL Design Engineer', focusTags: ['RTL'] };
    const tagSet = new Set(track.focusTags || []);
    const pool = ((PM.Questions && PM.Questions.BANK) || []).filter((q) =>
      (q.tags || []).some((tg) => tagSet.has(tg))
    );
    const picked = shuffle(pool.length >= count ? pool : (PM.Questions.BANK || [])).slice(0, count);
    mock = {
      trackId: track.id,
      trackName: track.name,
      items: picked,
      idx: 0,
      revealed: false,
      scores: {}, // { [idx]: 'strong' | 'partial' | 'review' }
      remainingSec: durationMin * 60,
      timerId: null,
      done: false
    };
  }

  function renderMock(mount, state, onSave, rerender) {
    const tracks = (PM.Analytics && PM.Analytics.TRACKS) || [];
    if (!mock) {
      return `
        <div class="lab-card">
          <div class="lab-head">
            <div>
              <span class="badge badge-primary">Timed Mock Interview</span>
              <h2 style="margin:6px 0 4px;font-size:1.12rem">Simulate a Focused Semiconductor Interview Round</h2>
              <p style="margin:0;color:var(--text-2);font-size:0.86rem">5 domain-targeted questions · 15-minute pacing clock · persistent draft notes · self-scored debrief &amp; weak-tag summary.</p>
            </div>
          </div>
          <div class="lab-controls-grid">
            <div class="field">
              <label for="mpTrackSel">Target Interview Track</label>
              <select class="select" id="mpTrackSel">
                ${tracks.map((t) => `<option value="${S.esc(t.id)}" ${t.id === state.roadmapTrack ? 'selected' : ''}>${S.esc(t.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="mpCountSel">Questions</label>
              <select class="select" id="mpCountSel">
                <option value="5" selected>5 Questions (Standard)</option>
                <option value="8">8 Questions (Deep Dive)</option>
              </select>
            </div>
            <div class="field">
              <label for="mpMinSel">Time Limit</label>
              <select class="select" id="mpMinSel">
                <option value="10">10 min (Rapid)</option>
                <option value="15" selected>15 min (Standard)</option>
                <option value="25">25 min (Deep Dive)</option>
              </select>
            </div>
          </div>
          <div>
            <button type="button" class="btn btn-emerald" id="mpStartBtn">Start Mock Interview Round →</button>
          </div>
        </div>
      `;
    }

    if (mock.done) {
      stopMockTimer();
      let strong = 0, partial = 0, review = 0;
      const weakTags = S.safeDict();
      mock.items.forEach((q, i) => {
        const sc = mock.scores[i] || 'review';
        if (sc === 'strong') strong += 1;
        else if (sc === 'partial') partial += 1;
        else {
          review += 1;
          (q.tags || []).slice(0, 2).forEach((tg) => {
            if (S.safeKeys({ [tg]: 1 }).length) weakTags[tg] = (weakTags[tg] || 0) + 1;
          });
        }
      });
      const weakList = Object.keys(weakTags).sort((a, b) => weakTags[b] - weakTags[a]).slice(0, 5);
      const pct = Math.round(((strong + partial * 0.5) / Math.max(1, mock.items.length)) * 100);
      return `
        <div class="lab-card">
          <div class="lab-head">
            <div>
              <span class="badge badge-emerald">Mock Round Debrief</span>
              <h2 style="margin:6px 0 4px;font-size:1.15rem">${S.esc(mock.trackName)} — Readiness ${pct}%</h2>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="mpNewBtn">New Round</button>
          </div>
          <div class="wavesim-strip">
            <div class="wavesim-stat"><div class="wavesim-stat-lbl">Strong</div><div class="wavesim-stat-val" style="color:var(--emerald)">${strong}</div></div>
            <div class="wavesim-stat"><div class="wavesim-stat-lbl">Partial</div><div class="wavesim-stat-val" style="color:var(--amber)">${partial}</div></div>
            <div class="wavesim-stat"><div class="wavesim-stat-lbl">Needs Review</div><div class="wavesim-stat-val" style="color:var(--rose)">${review}</div></div>
          </div>
          ${weakList.length ? `<div class="rtl-bug-card" style="margin:0"><strong>Tags to Revise Next:</strong> ${weakList.map((t) => `<span class="badge badge-rose">${S.esc(t)}</span>`).join(' ')}</div>` : `<div class="rtl-fix-card" style="margin:0"><strong>Clean Sweep!</strong> Zero questions flagged for review in this round.</div>`}
        </div>
      `;
    }

    const q = mock.items[mock.idx];
    const drafts = state.interviewDrafts || {};
    const draftText = (drafts[q.id] && drafts[q.id].text) || '';
    const shortAns = q.shortAnswer || (q.options && q.options[q.answer]) || '';
    const curScore = mock.scores[mock.idx] || '';

    return `
      <div class="lab-card">
        <div class="lab-head">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <span class="badge badge-primary">${S.esc(mock.trackName)}</span>
            <span class="badge badge-neutral mono">Q${mock.idx + 1}/${mock.items.length}</span>
            <span class="badge badge-diff-${S.safeDifficulty(q.difficultyLevel)}">${S.esc(q.difficultyLevel || 'INTERMEDIATE')}</span>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <span class="exam-timer-badge ${mock.remainingSec <= 120 ? 'urgent' : ''}" id="mpTimerBadge">⏱ ${fmtMMSS(mock.remainingSec)}</span>
            <button type="button" class="btn btn-sm btn-ghost" id="mpEndBtn">Finish Round</button>
          </div>
        </div>
        <h2 style="margin:0;font-size:1.12rem;line-height:1.45">${S.esc(q.question)}</h2>
        <div class="field">
          <label for="mpDraft">Your Answer Draft (auto-saved locally for this question)</label>
          <textarea class="textarea" id="mpDraft" maxlength="4000" placeholder="Structure your verbal answer: root cause, edge cases, protocol/timing rules, fix...">${S.esc(draftText)}</textarea>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary" id="mpRevealBtn">${mock.revealed ? 'Hide Reference Answer' : 'Reveal Reference Answer'}</button>
          <button type="button" class="btn" id="mpPrevBtn" ${mock.idx === 0 ? 'disabled' : ''}>← Prev</button>
          <button type="button" class="btn" id="mpNextBtn">${mock.idx >= mock.items.length - 1 ? 'Complete Debrief →' : 'Next Q →'}</button>
        </div>
        ${mock.revealed ? `
          <div class="iv-short-ans">
            <div class="iv-short-lbl">Key Takeaway</div>
            <div>${S.esc(shortAns)}</div>
          </div>
          <div class="iv-explain-note">
            <strong>Spec Points:</strong> ${S.esc(q.explanation)}
            ${q.followUp ? `<div style="margin-top:8px;padding-top:6px;border-top:1px solid var(--border)"><strong>Follow-Up:</strong> ${S.esc(q.followUp)}</div>` : ''}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <span style="font-size:0.8rem;color:var(--text-3)">Self-Score:</span>
            <button type="button" class="btn btn-sm ${curScore === 'strong' ? 'btn-emerald' : ''}" data-mp-score="strong">Strong</button>
            <button type="button" class="btn btn-sm ${curScore === 'partial' ? 'btn-primary' : ''}" data-mp-score="partial">Partial</button>
            <button type="button" class="btn btn-sm ${curScore === 'review' ? 'btn-danger' : ''}" data-mp-score="review">Needs Review</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderSrs(state) {
    const qInfo = buildDueQueue(state);
    const totalDue = qInfo.due.length;
    const pool = qInfo.due.length ? qInfo.due : qInfo.unseen;
    if (!pool.length) {
      return `
        <div class="lab-card">
          <span class="badge badge-emerald">All Caught Up</span>
          <h2 style="margin:6px 0">Zero SM-2 flashcards due right now!</h2>
          <p style="margin:0;color:var(--text-2)">Come back when scheduled intervals expire, or drill the Interview Bank.</p>
        </div>
      `;
    }
    let cardQ = pool.find((x) => x.id === srs.currentId) || pool[0];
    srs.currentId = cardQ.id;
    const prev = (state.srsCards || {})[cardQ.id] || null;
    const shortAns = cardQ.shortAnswer || (cardQ.options && cardQ.options[cardQ.answer]) || '';

    return `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">SM-2 Spaced Repetition</span>
              <span class="badge badge-primary mono">Due: ${totalDue}</span>
              <span class="badge badge-neutral mono">New: ${qInfo.unseen.length}</span>
              <span class="badge badge-emerald mono">Session: ${srs.reviewedToday}</span>
            </div>
            <div style="font-size:0.78rem;color:var(--text-3)">${S.esc(cardQ.protocol)} · ${S.esc(cardQ.id)} · ${S.esc(cardQ.difficultyLevel || 'INTERMEDIATE')}</div>
          </div>
          ${prev ? `<span class="mono" style="font-size:0.74rem;color:var(--text-3)">Ease ${prev.ease} · Reps ${prev.reps}</span>` : '<span class="badge badge-neutral">New Card</span>'}
        </div>
        <h2 style="margin:4px 0;font-size:1.14rem;line-height:1.45">${S.esc(cardQ.question)}</h2>
        ${!srs.revealed
          ? `<div><button type="button" class="btn btn-primary" id="srsFlipBtn">Show Answer</button></div>`
          : `
            <div class="iv-short-ans">
              <div class="iv-short-lbl">Answer</div>
              <div>${S.esc(shortAns)}</div>
            </div>
            <div class="iv-explain-note">${S.esc(cardQ.explanation)}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-sm btn-danger" data-srs-q="1">Again (15m)</button>
              <button type="button" class="btn btn-sm" data-srs-q="2">Hard</button>
              <button type="button" class="btn btn-sm btn-primary" data-srs-q="3">Good</button>
              <button type="button" class="btn btn-sm btn-emerald" data-srs-q="4">Easy</button>
            </div>
          `}
      </div>
    `;
  }

  function render(mount, opts) {
    if (!mount) return;
    const state = (opts && opts.state) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};

    if (subTab === 'mock' && mock && !mock.done && !mock.timerId) {
      mock.timerId = setInterval(() => {
        if (!document.body.contains(mount) || !mock || mock.done) {
          stopMockTimer();
          return;
        }
        mock.remainingSec = Math.max(0, mock.remainingSec - 1);
        const badge = mount.querySelector('#mpTimerBadge');
        if (badge) {
          badge.textContent = `⏱ ${fmtMMSS(mock.remainingSec)}`;
          badge.classList.toggle('urgent', mock.remainingSec <= 120);
        }
        if (mock.remainingSec <= 0) {
          mock.done = true;
          stopMockTimer();
          render(mount, opts);
        }
      }, 1000);
    }

    const qInfo = buildDueQueue(state);
    mount.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px">
        <div class="cdclab-tabs">
          <button type="button" class="cdclab-tab ${subTab === 'mock' ? 'active' : ''}" data-ip-tab="mock">Timed Mock Interview</button>
          <button type="button" class="cdclab-tab ${subTab === 'srs' ? 'active' : ''}" data-ip-tab="srs">SM-2 Flashcards (${qInfo.due.length} due)</button>
        </div>
        ${subTab === 'mock' ? renderMock(mount, state, onSave) : renderSrs(state)}
      </div>
    `;

    mount.querySelectorAll('[data-ip-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        if (subTab === 'mock' && b.dataset.ipTab !== 'mock') stopMockTimer();
        subTab = b.dataset.ipTab;
        render(mount, opts);
      });
    });

    const startBtn = mount.querySelector('#mpStartBtn');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        const tid = mount.querySelector('#mpTrackSel').value;
        const cnt = S.clampInt(mount.querySelector('#mpCountSel').value, 3, 12, 5);
        const mins = S.clampInt(mount.querySelector('#mpMinSel').value, 5, 60, 15);
        startMockRound(tid, cnt, mins, state);
        render(mount, opts);
      });
    }
    const newBtn = mount.querySelector('#mpNewBtn');
    if (newBtn) newBtn.addEventListener('click', () => { stopMockTimer(); mock = null; render(mount, opts); });
    const endBtn = mount.querySelector('#mpEndBtn');
    if (endBtn) endBtn.addEventListener('click', () => { mock.done = true; stopMockTimer(); render(mount, opts); });
    const revBtn = mount.querySelector('#mpRevealBtn');
    if (revBtn) revBtn.addEventListener('click', () => { mock.revealed = !mock.revealed; render(mount, opts); });
    const prevBtn = mount.querySelector('#mpPrevBtn');
    if (prevBtn) prevBtn.addEventListener('click', () => { mock.idx = Math.max(0, mock.idx - 1); mock.revealed = false; render(mount, opts); });
    const nextBtn = mount.querySelector('#mpNextBtn');
    if (nextBtn) nextBtn.addEventListener('click', () => {
      if (mock.idx >= mock.items.length - 1) { mock.done = true; stopMockTimer(); }
      else { mock.idx += 1; mock.revealed = false; }
      render(mount, opts);
    });
    const draftEl = mount.querySelector('#mpDraft');
    if (draftEl && mock) {
      draftEl.addEventListener('input', () => {
        const q = mock.items[mock.idx];
        if (!state.interviewDrafts || !S.isPlainObject(state.interviewDrafts)) state.interviewDrafts = {};
        state.interviewDrafts[q.id] = { text: S.safeStr(draftEl.value, 4000, ''), updatedAt: Date.now() };
        onSave();
      });
    }
    mount.querySelectorAll('[data-mp-score]').forEach((b) => {
      b.addEventListener('click', () => {
        mock.scores[mock.idx] = b.dataset.mpScore;
        render(mount, opts);
      });
    });

    const flipBtn = mount.querySelector('#srsFlipBtn');
    if (flipBtn) flipBtn.addEventListener('click', () => { srs.revealed = true; render(mount, opts); });
    mount.querySelectorAll('[data-srs-q]').forEach((b) => {
      b.addEventListener('click', () => {
        const qual = S.clampInt(b.dataset.srsQ, 1, 4, 3);
        if (!state.srsCards || !S.isPlainObject(state.srsCards)) state.srsCards = {};
        state.srsCards[srs.currentId] = PM.Analytics.sm2Review(state.srsCards[srs.currentId], qual);
        srs.reviewedToday += 1;
        srs.revealed = false;
        srs.currentId = null;
        onSave();
        render(mount, opts);
      });
    });
  }

  return { render, stopMockTimer };
})();
