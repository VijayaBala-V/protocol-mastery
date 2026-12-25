/* ==========================================================================
   PROTOCOL MASTERY — Interactive Application Controller
   Zero-dependency SPA supporting file:// and static HTTP servers
   ========================================================================== */

(function () {
  'use strict';

  const PM = window.PM;
  const { DECKS, BUILTIN_CARDS, SRS, Storage } = PM;

  // ------------------------------------------------------------------------
  // App State
  // ------------------------------------------------------------------------
  let store = Storage.load();
  let currentView = 'dashboard';

  // Study Session state
  let session = {
    active: false,
    deckId: 'all',          // 'all' or specific deck.id
    mode: 'srs',            // 'srs' | 'cram'
    filter: 'all',          // 'all' | 'core' | 'intermediate' | 'advanced' | 'leeches'
    queue: [],              // array of card objects
    currentCard: null,
    flipped: false,
    hintShown: false,
    typedRecall: '',
    reviewedCount: 0,
    correctCount: 0,
    missedIds: [],
    startedAt: 0,
    undoStack: [],          // [{ card, prevState, prevHistoryDay, wasCorrect, wasNew, requeued }]
    initialTotal: 0,
    bypassNewCap: false
  };

  // Browser filters
  let browserFilter = {
    query: '',
    deckId: 'all',
    status: 'all',
    difficulty: 'all'
  };

  // ------------------------------------------------------------------------
  // Utilities
  // ------------------------------------------------------------------------
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function allCards() {
    return BUILTIN_CARDS.concat(store.customCards || []);
  }

  function getDeck(deckId) {
    return DECKS.find((d) => d.id === deckId) || DECKS[0];
  }

  function getCardState(cardId) {
    return store.progress[cardId] || SRS.defaultCardState();
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function formatDuration(ms) {
    const totalSec = Math.max(1, Math.round(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
  }

  function showToast(message, variant = '') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${variant ? 'toast-' + variant : ''}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 200ms ease';
      setTimeout(() => el.remove(), 220);
    }, 2600);
  }

  function persist() {
    Storage.save(store);
    updateHeaderStreak();
  }

  function updateHeaderStreak() {
    const streak = Storage.computeStreak(store);
    const el = document.getElementById('headerStreakValue');
    if (el) el.textContent = `${streak}d`;
  }

  // ------------------------------------------------------------------------
  // Modal Helpers (no native alert/confirm)
  // ------------------------------------------------------------------------
  function openModal({ title, bodyHtml, footerHtml = '' }) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    const footer = document.getElementById('modalFooter');
    if (footerHtml) {
      footer.innerHTML = footerHtml;
      footer.classList.remove('hidden');
    } else {
      footer.innerHTML = '';
      footer.classList.add('hidden');
    }
    document.getElementById('modalBackdrop').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
  }

  function openConfirmModal({ title, message, confirmLabel = 'Confirm', danger = true, onConfirm }) {
    openModal({
      title,
      bodyHtml: `<p style="margin:0;color:var(--text-secondary)">${esc(message)}</p>`,
      footerHtml: `
        <button class="btn" id="modalCancelAction" type="button">Cancel</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="modalConfirmAction" type="button">${esc(confirmLabel)}</button>
      `
    });
    document.getElementById('modalCancelAction').addEventListener('click', closeModal);
    document.getElementById('modalConfirmAction').addEventListener('click', () => {
      closeModal();
      onConfirm();
    });
  }

  function openShortcutsModal() {
    openModal({
      title: 'Keyboard Shortcuts',
      bodyHtml: `
        <div class="shortcut-row"><span>Reveal / Flip Flashcard</span><span><kbd class="kbd">Space</kbd> or <kbd class="kbd">Enter</kbd></span></div>
        <div class="shortcut-row"><span>Rate Again / Hard / Good / Easy</span><span><kbd class="kbd">1</kbd> <kbd class="kbd">2</kbd> <kbd class="kbd">3</kbd> <kbd class="kbd">4</kbd></span></div>
        <div class="shortcut-row"><span>Show / Hide Hint</span><span><kbd class="kbd">H</kbd></span></div>
        <div class="shortcut-row"><span>Toggle Type-to-Recall Box</span><span><kbd class="kbd">C</kbd></span></div>
        <div class="shortcut-row"><span>Undo Last Card Rating</span><span><kbd class="kbd">Z</kbd></span></div>
        <div class="shortcut-row"><span>Close Modal / Exit Study</span><span><kbd class="kbd">Esc</kbd></span></div>
      `,
      footerHtml: `<button class="btn btn-primary" id="shortcutsDoneBtn" type="button">Got it</button>`
    });
    document.getElementById('shortcutsDoneBtn').addEventListener('click', closeModal);
  }

  // ------------------------------------------------------------------------
  // Stats & Deck Computations
  // ------------------------------------------------------------------------
  function computeDeckStats(deckId = 'all') {
    const now = Date.now();
    const cards = deckId === 'all' ? allCards() : allCards().filter((c) => c.deckId === deckId);
    let total = cards.length;
    let newCount = 0;
    let learningCount = 0;
    let dueCount = 0;
    let masteredCount = 0;
    let leechCount = 0;

    cards.forEach((c) => {
      const s = store.progress[c.id];
      if (!s || s.status === 'new') {
        newCount += 1;
      } else {
        if (SRS.isMastered(s)) masteredCount += 1;
        if (s.status === 'learning' || s.status === 'relearning') learningCount += 1;
        if (SRS.isDue(s, now)) dueCount += 1;
        if (SRS.isLeech(s)) leechCount += 1;
      }
    });

    const today = Storage.getTodayStats(store);
    const remainingNewAllowance = Math.max(0, store.settings.dailyNewLimit - (today.newStudied || 0));
    const actionableNew = Math.min(newCount, remainingNewAllowance);
    const readyToday = dueCount + actionableNew;

    return {
      total,
      newCount,
      learningCount,
      dueCount,
      masteredCount,
      leechCount,
      actionableNew,
      readyToday,
      masteryPct: total ? Math.round((masteredCount / total) * 100) : 0,
      learningPct: total ? Math.round(((total - newCount - masteredCount) / total) * 100) : 0
    };
  }

  // ------------------------------------------------------------------------
  // Navigation
  // ------------------------------------------------------------------------
  function switchView(view) {
    currentView = view;
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    const target = document.getElementById(`view-${view}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-tab, .mobile-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });

    if (view === 'dashboard') renderDashboard();
    if (view === 'study') {
      if (!session.active && !session.currentCard) {
        startSession({ deckId: session.deckId || 'all', mode: session.mode || 'srs', filter: session.filter || 'all' });
      } else {
        renderStudy();
      }
    }
    if (view === 'reference') renderReference();
    if (view === 'browser') renderBrowser();
    if (view === 'stats') renderStats();

    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // ------------------------------------------------------------------------
  // View: Dashboard
  // ------------------------------------------------------------------------
  function renderDashboard() {
    const el = document.getElementById('view-dashboard');
    const globalStats = computeDeckStats('all');
    const today = Storage.getTodayStats(store);
    const streak = Storage.computeStreak(store);
    const retention = Storage.computeRetention(store);

    const goal = Math.max(1, Number(store.settings.dailyGoal) || 25);
    const goalPct = Math.min(100, Math.round((today.reviews / goal) * 100));
    const radius = 44;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (goalPct / 100) * circumference;

    // Last 14 days bars
    const days = [];
    let maxReviews = 5;
    for (let i = 13; i >= 0; i--) {
      const key = Storage.dateKeyOffset(i);
      const count = (store.history[key] && store.history[key].reviews) || 0;
      if (count > maxReviews) maxReviews = count;
      const dObj = new Date();
      dObj.setDate(dObj.getDate() - i);
      days.push({
        key,
        count,
        label: i === 0 ? 'Now' : dObj.toLocaleDateString(undefined, { weekday: 'narrow' }),
        isToday: i === 0
      });
    }

    const heroHeadline = globalStats.readyToday > 0
      ? `${globalStats.readyToday} card${globalStats.readyToday === 1 ? '' : 's'} ready for review`
      : 'All caught up for today';

    const heroCopy = globalStats.dueCount > 0
      ? `${globalStats.dueCount} scheduled review${globalStats.dueCount === 1 ? '' : 's'} due now plus ${globalStats.actionableNew} new protocol cards queued within your daily limit.`
      : globalStats.actionableNew > 0
        ? `No overdue reviews! Dive into ${globalStats.actionableNew} new networking cards to build your long-term retention.`
        : `You hit your scheduled queue across ${globalStats.total} cards. Run a quick Cram drill or jump ahead with extra new cards.`;

    el.innerHTML = `
      <div class="hero-grid">
        <div class="hero-card">
          <div>
            <span class="hero-eyebrow">● SM-2 Spaced Repetition</span>
            <h1 class="hero-headline">${esc(heroHeadline)}</h1>
            <p class="hero-copy">${esc(heroCopy)}</p>
          </div>
          <div class="hero-actions">
            <button class="btn btn-primary" id="heroStartBtn" type="button">
              ${globalStats.readyToday > 0 ? 'Start Review Session →' : 'Study Extra New Cards →'}
            </button>
            <button class="btn" id="heroCramBtn" type="button">Free Cram Drill</button>
            <button class="btn btn-ghost" id="heroAddCardBtn" type="button">+ Custom Card</button>
          </div>
        </div>

        <div class="goal-card">
          <div class="ring-wrap">
            <svg class="ring-svg" width="108" height="108" viewBox="0 0 108 108">
              <circle class="ring-track" cx="54" cy="54" r="${radius}"></circle>
              <circle class="ring-fill" cx="54" cy="54" r="${radius}"
                stroke-dasharray="${circumference.toFixed(2)}"
                stroke-dashoffset="${dashOffset.toFixed(2)}"></circle>
            </svg>
            <div class="ring-label">
              <span class="ring-value">${today.reviews}/${goal}</span>
              <span class="ring-sub">TODAY</span>
            </div>
          </div>
          <div class="goal-details">
            <h3>Daily Review Goal</h3>
            <p>${goalPct >= 100
              ? 'Goal crushed! Keep the momentum going or explore Protocol Reference flows.'
              : `${goal - today.reviews} more review${goal - today.reviews === 1 ? '' : 's'} to complete today’s target.`}</p>
            <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
              <span class="badge badge-primary">${today.newStudied || 0}/${store.settings.dailyNewLimit} new</span>
              <span class="badge badge-emerald">${retention.pct == null ? '—' : retention.pct + '%'} acc</span>
            </div>
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Mastered</div>
          <div class="kpi-value" style="color:var(--emerald)">${globalStats.masteredCount}<span style="font-size:0.9rem;color:var(--text-muted)">/${globalStats.total}</span></div>
          <div class="kpi-foot">${globalStats.masteryPct}% with 21d+ interval</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Due Now</div>
          <div class="kpi-value" style="color:${globalStats.dueCount > 0 ? 'var(--rose)' : 'var(--text)'}">${globalStats.dueCount}</div>
          <div class="kpi-foot">${globalStats.learningCount} currently in learning</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Retention Rate</div>
          <div class="kpi-value" style="color:var(--primary)">${retention.pct == null ? '—' : retention.pct + '%'}</div>
          <div class="kpi-foot">${retention.total} total review${retention.total === 1 ? '' : 's'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Study Streak</div>
          <div class="kpi-value" style="color:var(--amber)">${streak}d</div>
          <div class="kpi-foot">${globalStats.leechCount} leech card${globalStats.leechCount === 1 ? '' : 's'} flagged</div>
        </div>
      </div>

      <div class="panel mini-chart-panel">
        <div class="section-header" style="margin-bottom:6px">
          <h2 class="section-title">14-Day Review Activity</h2>
          <span class="mono" style="font-size:0.76rem;color:var(--text-muted)">${today.reviews} today</span>
        </div>
        <div class="bar-chart">
          ${days.map((d) => {
            const h = d.count === 0 ? 5 : Math.max(12, Math.round((d.count / maxReviews) * 100));
            return `
              <div class="bar-col" title="${d.key}: ${d.count} review${d.count === 1 ? '' : 's'}">
                <div class="bar-fill ${d.isToday && d.count > 0 ? 'today' : d.count > 0 ? 'active' : ''}" style="height:${h}%"></div>
                <span class="bar-day">${esc(d.label)}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="section-header">
        <h2 class="section-title">Protocol Decks (${DECKS.length})</h2>
        <button class="btn btn-sm" id="dashRefBtn" type="button">View Reference Lab</button>
      </div>

      <div class="deck-grid">
        ${DECKS.map((deck) => {
          const st = computeDeckStats(deck.id);
          return `
            <article class="deck-card">
              <div class="deck-top">
                <div class="deck-icon" style="color:var(--${deck.accent === 'primary' ? 'primary' : deck.accent})">${esc(deck.code)}</div>
                <div class="deck-title-wrap">
                  <h3 class="deck-title">${esc(deck.title)}</h3>
                  <div class="deck-meta">${esc(deck.layers)} • ${st.total} cards</div>
                </div>
              </div>
              <p class="deck-desc">${esc(deck.description)}</p>
              <div class="deck-counts">
                ${st.dueCount > 0 ? `<span class="badge badge-rose">${st.dueCount} due</span>` : ''}
                ${st.newCount > 0 ? `<span class="badge badge-primary">${st.newCount} new</span>` : ''}
                ${st.masteredCount > 0 ? `<span class="badge badge-emerald">${st.masteredCount} mastered</span>` : ''}
                ${st.leechCount > 0 ? `<span class="badge badge-amber">${st.leechCount} leech</span>` : ''}
              </div>
              <div class="progress-bar" title="${st.masteryPct}% mastered">
                <div class="progress-seg-mastered" style="width:${st.masteryPct}%"></div>
                <div class="progress-seg-learning" style="width:${st.learningPct}%"></div>
              </div>
              <div class="deck-footer">
                <span class="deck-pct">${st.masteryPct}% mastered</span>
                <div style="display:flex;gap:6px">
                  <button class="btn btn-sm btn-ghost deck-cram-btn" data-deck="${esc(deck.id)}" type="button">Cram</button>
                  <button class="btn btn-sm btn-primary deck-study-btn" data-deck="${esc(deck.id)}" type="button">Study</button>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;

    document.getElementById('heroStartBtn').addEventListener('click', () => {
      startSession({ deckId: 'all', mode: 'srs', filter: 'all', bypassNewCap: globalStats.readyToday === 0 });
      switchView('study');
    });
    document.getElementById('heroCramBtn').addEventListener('click', () => {
      startSession({ deckId: 'all', mode: 'cram', filter: 'all' });
      switchView('study');
    });
    document.getElementById('heroAddCardBtn').addEventListener('click', () => openCardEditorModal());
    document.getElementById('dashRefBtn').addEventListener('click', () => switchView('reference'));

    el.querySelectorAll('.deck-study-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const deckId = btn.dataset.deck;
        const st = computeDeckStats(deckId);
        startSession({ deckId, mode: 'srs', filter: 'all', bypassNewCap: st.dueCount === 0 && st.actionableNew === 0 && st.newCount > 0 });
        switchView('study');
      });
    });

    el.querySelectorAll('.deck-cram-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        startSession({ deckId: btn.dataset.deck, mode: 'cram', filter: 'all' });
        switchView('study');
      });
    });
  }

  // ------------------------------------------------------------------------
  // Study Session Logic & View
  // ------------------------------------------------------------------------
  function buildQueue({ deckId, mode, filter, bypassNewCap, customIds = null }) {
    const now = Date.now();
    let pool = deckId === 'all' ? allCards() : allCards().filter((c) => c.deckId === deckId);

    if (customIds) {
      const idSet = new Set(customIds);
      pool = pool.filter((c) => idSet.has(c.id));
    }

    if (filter === 'leeches') {
      pool = pool.filter((c) => SRS.isLeech(store.progress[c.id]));
    } else if (filter !== 'all') {
      pool = pool.filter((c) => c.difficulty === filter);
    }

    if (mode === 'cram' || customIds) {
      return store.settings.shuffleQueue ? shuffle(pool) : pool;
    }

    const due = [];
    const learning = [];
    const fresh = [];

    pool.forEach((c) => {
      const s = store.progress[c.id];
      if (!s || s.status === 'new') {
        fresh.push(c);
      } else if (s.status === 'learning' || s.status === 'relearning') {
        learning.push(c);
      } else if (SRS.isDue(s, now)) {
        due.push(c);
      }
    });

    const today = Storage.getTodayStats(store);
    const remainingNew = bypassNewCap ? fresh.length : Math.max(0, store.settings.dailyNewLimit - (today.newStudied || 0));
    const orderedFresh = (store.settings.shuffleQueue ? shuffle(fresh) : fresh).slice(0, remainingNew);
    const orderedDue = store.settings.shuffleQueue ? shuffle(due) : due;
    const orderedLearn = learning.sort((a, b) => (getCardState(a.id).due || 0) - (getCardState(b.id).due || 0));

    return orderedLearn.concat(orderedDue, orderedFresh);
  }

  function startSession({ deckId = 'all', mode = 'srs', filter = 'all', bypassNewCap = false, customIds = null } = {}) {
    const queue = buildQueue({ deckId, mode, filter, bypassNewCap, customIds });
    session = {
      active: queue.length > 0,
      deckId,
      mode,
      filter,
      queue,
      currentCard: queue[0] || null,
      flipped: false,
      hintShown: Boolean(store.settings.autoHint),
      typedRecall: '',
      reviewedCount: 0,
      correctCount: 0,
      missedIds: [],
      startedAt: Date.now(),
      undoStack: [],
      initialTotal: queue.length,
      bypassNewCap
    };
    if (currentView === 'study') renderStudy();
  }

  function flipCard(force) {
    if (!session.currentCard) return;
    const next = typeof force === 'boolean' ? force : !session.flipped;
    session.flipped = next;

    const cardEl = document.getElementById('activeFlashcard');
    if (cardEl) {
      cardEl.classList.toggle('flipped', next);
    }

    // Re-render control panel so rating buttons & user recall comparison appear
    const panel = document.getElementById('studyActionPanel');
    if (panel) panel.innerHTML = renderStudyActionPanelHtml();
    bindStudyActionHandlers();

    const recallMirror = document.getElementById('recallMirrorSlot');
    if (recallMirror && session.typedRecall.trim()) {
      recallMirror.innerHTML = `<div class="user-recall-box"><strong>Your recall:</strong> ${esc(session.typedRecall.trim())}</div>`;
    }
  }

  function toggleHint() {
    if (!session.currentCard || !session.currentCard.hint) return;
    session.hintShown = !session.hintShown;
    const slot = document.getElementById('hintSlot');
    if (slot) {
      slot.innerHTML = session.hintShown
        ? `<div class="card-hint-box"><strong>Hint:</strong> ${esc(session.currentCard.hint)}</div>`
        : '';
    }
  }

  function rateCurrentCard(rating) {
    if (!session.currentCard) return;
    const card = session.currentCard;
    const prevState = SRS.cloneState(store.progress[card.id]);
    const isNew = !store.progress[card.id] || store.progress[card.id].status === 'new';
    const dayKey = Storage.todayKey();
    const prevHistoryDay = store.history[dayKey] ? Object.assign({}, store.history[dayKey]) : null;
    const isCorrect = rating >= SRS.RATINGS.GOOD;
    let requeued = false;

    if (session.mode === 'srs') {
      const result = SRS.calculateNext(prevState, rating, Date.now());
      store.progress[card.id] = result.state;
      Storage.recordReview(store, { isCorrect, isNew });

      if (result.requeue) {
        requeued = true;
        // Re-insert 2–3 cards later so user reinforces immediately
        const insertAt = Math.min(session.queue.length, 3);
        session.queue.splice(insertAt, 0, card);
      }
      persist();
    } else {
      // Cram mode: do not modify SM-2 intervals; requeue only if Again
      if (rating === SRS.RATINGS.AGAIN) {
        requeued = true;
        const insertAt = Math.min(session.queue.length, 3);
        session.queue.splice(insertAt, 0, card);
      }
    }

    session.undoStack.push({ card, prevState, prevHistoryDay, wasCorrect: isCorrect, requeued, mode: session.mode });
    session.reviewedCount += 1;
    if (isCorrect) {
      session.correctCount += 1;
    } else if (!session.missedIds.includes(card.id)) {
      session.missedIds.push(card.id);
    }

    // Pop completed card from front
    session.queue.shift();
    session.currentCard = session.queue[0] || null;
    session.active = Boolean(session.currentCard);
    session.flipped = false;
    session.hintShown = Boolean(store.settings.autoHint);
    session.typedRecall = '';

    renderStudy();
  }

  function undoLastRating() {
    if (session.undoStack.length === 0) return;
    const last = session.undoStack.pop();

    if (last.requeued) {
      // Remove the requeued copy if present
      const idx = session.queue.findIndex((c, i) => c.id === last.card.id);
      if (idx !== -1) session.queue.splice(idx, 1);
    }

    session.queue.unshift(last.card);
    session.currentCard = last.card;
    session.active = true;
    session.flipped = true;
    session.reviewedCount = Math.max(0, session.reviewedCount - 1);
    if (last.wasCorrect) session.correctCount = Math.max(0, session.correctCount - 1);

    if (last.mode === 'srs') {
      if (last.prevState.status === 'new' && last.prevState.reps === 0 && last.prevState.lapses === 0 && !last.prevState.note) {
        delete store.progress[last.card.id];
      } else {
        store.progress[last.card.id] = last.prevState;
      }
      const dayKey = Storage.todayKey();
      if (last.prevHistoryDay) {
        store.history[dayKey] = last.prevHistoryDay;
      } else {
        delete store.history[dayKey];
      }
      persist();
    }

    showToast('Undid last rating');
    renderStudy();
  }

  function renderStudyActionPanelHtml() {
    if (!session.currentCard) return '';
    if (!session.flipped) {
      return `
        <button class="btn btn-primary reveal-btn-full" id="revealAnswerBtn" type="button">
          Show Answer <kbd class="kbd" style="background:rgba(255,255,255,0.18);color:#fff;border-color:rgba(255,255,255,0.3)">Space</kbd>
        </button>
      `;
    }

    const st = getCardState(session.currentCard.id);
    const previews = session.mode === 'srs'
      ? SRS.previewIntervals(st)
      : { 1: 'Again', 2: 'Done', 3: 'Done', 4: 'Done' };

    return `
      <div class="rating-grid">
        <button class="rate-btn rate-again" data-rate="1" type="button">
          <span class="rate-label">Again</span>
          <span class="rate-interval">${esc(previews[1])}</span>
          <span class="rate-key">Key 1</span>
        </button>
        <button class="rate-btn rate-hard" data-rate="2" type="button">
          <span class="rate-label">Hard</span>
          <span class="rate-interval">${esc(previews[2])}</span>
          <span class="rate-key">Key 2</span>
        </button>
        <button class="rate-btn rate-good" data-rate="3" type="button">
          <span class="rate-label">Good</span>
          <span class="rate-interval">${esc(previews[3])}</span>
          <span class="rate-key">Key 3</span>
        </button>
        <button class="rate-btn rate-easy" data-rate="4" type="button">
          <span class="rate-label">Easy</span>
          <span class="rate-interval">${esc(previews[4])}</span>
          <span class="rate-key">Key 4</span>
        </button>
      </div>
    `;
  }

  function bindStudyActionHandlers() {
    const revealBtn = document.getElementById('revealAnswerBtn');
    if (revealBtn) revealBtn.addEventListener('click', () => flipCard(true));

    document.querySelectorAll('.rate-btn').forEach((btn) => {
      btn.addEventListener('click', () => rateCurrentCard(Number(btn.dataset.rate)));
    });
  }

  function renderStudy() {
    const el = document.getElementById('view-study');

    const toolbarHtml = `
      <div class="study-toolbar">
        <div class="study-controls-left">
          <select class="select" id="studyDeckSelect" style="width:auto;min-width:190px" aria-label="Choose deck">
            <option value="all" ${session.deckId === 'all' ? 'selected' : ''}>All Protocol Decks</option>
            ${DECKS.map((d) => `<option value="${esc(d.id)}" ${session.deckId === d.id ? 'selected' : ''}>${esc(d.title)}</option>`).join('')}
          </select>
          <button class="btn btn-sm ${session.mode === 'srs' ? 'btn-primary' : ''}" id="modeSrsBtn" type="button" title="Spaced Repetition scheduling">SRS Mode</button>
          <button class="btn btn-sm ${session.mode === 'cram' ? 'btn-primary' : ''}" id="modeCramBtn" type="button" title="Practice without altering intervals">Cram</button>
        </div>
        <div class="study-controls-right">
          <button class="btn btn-sm ${store.settings.typeToRecall ? 'btn-primary' : ''}" id="toggleRecallBtn" type="button" title="Shortcut: C">Type Recall</button>
          <button class="btn btn-sm btn-ghost" id="studyExitBtn" type="button">← Dashboard</button>
        </div>
      </div>

      <div class="filter-pills">
        ${['all', 'core', 'intermediate', 'advanced', 'leeches'].map((f) => `
          <button class="pill ${session.filter === f ? 'active' : ''}" data-filter="${f}" type="button">
            ${f === 'all' ? 'All Levels' : f === 'leeches' ? 'Leeches' : f[0].toUpperCase() + f.slice(1)}
          </button>
        `).join('')}
      </div>
    `;

    if (!session.currentCard) {
      const doneSession = session.reviewedCount > 0;
      const elapsed = formatDuration(Date.now() - session.startedAt);
      const acc = session.reviewedCount > 0 ? Math.round((session.correctCount / session.reviewedCount) * 100) : 0;

      el.innerHTML = `
        <div class="study-shell">
          ${toolbarHtml}
          <div class="panel session-complete-card">
            <div class="complete-icon">${doneSession ? '🎯' : '✓'}</div>
            <h2 class="page-title">${doneSession ? 'Session Complete!' : 'Queue Clear'}</h2>
            <p class="page-subtitle" style="margin-bottom:0">
              ${doneSession
                ? `Great recall work in ${session.mode === 'srs' ? 'Spaced Repetition' : 'Cram'} mode.`
                : 'No cards match this deck/filter right now.'}
            </p>
            ${doneSession ? `
              <div class="complete-stats">
                <div class="kpi-card">
                  <div class="kpi-label">Reviewed</div>
                  <div class="kpi-value">${session.reviewedCount}</div>
                </div>
                <div class="kpi-card">
                  <div class="kpi-label">Accuracy</div>
                  <div class="kpi-value" style="color:var(--emerald)">${acc}%</div>
                </div>
                <div class="kpi-card">
                  <div class="kpi-label">Time</div>
                  <div class="kpi-value" style="color:var(--primary)">${elapsed}</div>
                </div>
              </div>
            ` : ''}
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px">
              ${session.missedIds.length > 0 ? `<button class="btn btn-primary" id="retryMissedBtn" type="button">Drill ${session.missedIds.length} Missed Card${session.missedIds.length === 1 ? '' : 's'}</button>` : ''}
              <button class="btn ${session.missedIds.length ? '' : 'btn-primary'}" id="studyExtraNewBtn" type="button">Study Extra New Cards</button>
              <button class="btn" id="startCramAllBtn" type="button">Cram Full Deck</button>
              <button class="btn btn-ghost" id="completeHomeBtn" type="button">Back to Dashboard</button>
            </div>
          </div>
        </div>
      `;

      bindStudyToolbar();
      const retryBtn = document.getElementById('retryMissedBtn');
      if (retryBtn) {
        retryBtn.addEventListener('click', () => startSession({
          deckId: session.deckId, mode: 'cram', filter: 'all', customIds: session.missedIds.slice()
        }));
      }
      document.getElementById('studyExtraNewBtn').addEventListener('click', () => {
        startSession({ deckId: session.deckId, mode: 'srs', filter: session.filter, bypassNewCap: true });
      });
      document.getElementById('startCramAllBtn').addEventListener('click', () => {
        startSession({ deckId: session.deckId, mode: 'cram', filter: session.filter });
      });
      document.getElementById('completeHomeBtn').addEventListener('click', () => switchView('dashboard'));
      return;
    }

    const card = session.currentCard;
    const deck = getDeck(card.deckId);
    const st = getCardState(card.id);
    const diffBadge = card.difficulty === 'core' ? 'badge-emerald' : card.difficulty === 'intermediate' ? 'badge-amber' : 'badge-rose';
    const progressPct = session.initialTotal > 0
      ? Math.min(100, Math.round((session.reviewedCount / Math.max(session.initialTotal, session.reviewedCount + session.queue.length)) * 100))
      : 0;

    let qNew = 0, qLearn = 0, qRev = 0;
    session.queue.forEach((c) => {
      const cs = store.progress[c.id];
      if (!cs || cs.status === 'new') qNew += 1;
      else if (cs.status === 'learning' || cs.status === 'relearning') qLearn += 1;
      else qRev += 1;
    });

    el.innerHTML = `
      <div class="study-shell">
        ${toolbarHtml}

        <div class="study-progress-row">
          <div class="study-progress-track">
            <div class="study-progress-fill" style="width:${progressPct}%"></div>
          </div>
          <div class="study-queue-counts" title="Remaining queue: New / Learning / Review">
            <span class="q-new">${qNew} new</span>
            <span class="q-learn">${qLearn} lrn</span>
            <span class="q-review">${qRev} rev</span>
          </div>
        </div>

        <div class="flashcard-stage">
          <div class="flashcard ${session.flipped ? 'flipped' : ''}" id="activeFlashcard">
            <!-- Front -->
            <div class="card-face card-front">
              <div class="card-face-header">
                <div class="card-meta-badges">
                  <span class="badge badge-primary">${esc(deck.code)} • ${esc(deck.title)}</span>
                  <span class="badge ${diffBadge}">${esc(card.difficulty)}</span>
                  <span class="badge badge-neutral">${esc(card.tag || card.type)}</span>
                  ${SRS.isLeech(st) ? `<span class="badge badge-rose">Leech (${st.lapses})</span>` : ''}
                </div>
                <span class="mono" style="font-size:0.74rem;color:var(--text-muted)">
                  ${session.mode === 'cram' ? 'CRAM' : esc(SRS.formatRelativeDue(st))}
                </span>
              </div>

              <div class="card-face-body">
                <span class="card-prompt-label">Question / Prompt</span>
                <h2 class="card-question">${esc(card.front)}</h2>
                <div id="hintSlot">
                  ${session.hintShown && card.hint ? `<div class="card-hint-box"><strong>Hint:</strong> ${esc(card.hint)}</div>` : ''}
                </div>
              </div>

              <div class="card-face-footer">
                <span>${card.hint ? 'Press H for hint' : 'Active recall prompt'}</span>
                <span>Click card or Space to flip</span>
              </div>
            </div>

            <!-- Back -->
            <div class="card-face card-back">
              <div class="card-face-header">
                <div class="card-meta-badges">
                  <span class="badge badge-emerald">Answer</span>
                  <span class="badge badge-neutral">${esc(card.tag || deck.code)}</span>
                </div>
                <span class="mono" style="font-size:0.74rem;color:var(--text-muted)">
                  Ease ${st.ease.toFixed(2)} • Int ${SRS.formatIntervalDays(st.interval)} • Reps ${st.reps}
                </span>
              </div>

              <div class="card-face-body">
                <div id="recallMirrorSlot">
                  ${session.typedRecall.trim() ? `<div class="user-recall-box"><strong>Your recall:</strong> ${esc(session.typedRecall.trim())}</div>` : ''}
                </div>
                <p class="card-answer">${esc(card.back)}</p>
                ${card.keyFact ? `<div class="card-key-fact">${esc(card.keyFact)}</div>` : ''}
                ${card.detail ? `<p class="card-detail">${esc(card.detail)}</p>` : ''}
                ${st.note ? `<div class="card-note-box"><strong>Your note:</strong> ${esc(st.note)}</div>` : ''}
              </div>

              <div class="card-face-footer">
                <span>Rate honestly to optimize SM-2 intervals</span>
                <span>Click card to peek front</span>
              </div>
            </div>
          </div>
        </div>

        ${store.settings.typeToRecall && !session.flipped ? `
          <div class="recall-input-panel">
            <input class="input" id="typedRecallInput" type="text" placeholder="Type your answer from memory before revealing…" value="${esc(session.typedRecall)}" />
            <button class="btn" id="checkRecallBtn" type="button">Compare</button>
          </div>
        ` : ''}

        <div class="rating-panel" id="studyActionPanel">
          ${renderStudyActionPanelHtml()}
        </div>

        <div class="study-subactions">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${card.hint ? `<button class="btn btn-sm btn-ghost" id="toggleHintBtn" type="button">Hint <kbd class="kbd">H</kbd></button>` : ''}
            <button class="btn btn-sm btn-ghost" id="editNoteBtn" type="button">${st.note ? 'Edit Note' : '+ Add Note'}</button>
            <button class="btn btn-sm btn-ghost" id="undoRatingBtn" type="button" ${session.undoStack.length === 0 ? 'disabled' : ''}>Undo <kbd class="kbd">Z</kbd></button>
          </div>
          <span class="mono" style="font-size:0.74rem;color:var(--text-muted)">
            Reviewed this session: ${session.reviewedCount}
          </span>
        </div>
      </div>
    `;

    bindStudyToolbar();
    bindStudyActionHandlers();

    document.getElementById('activeFlashcard').addEventListener('click', (e) => {
      if (e.target.closest('button, input, textarea')) return;
      flipCard();
    });

    const recallInput = document.getElementById('typedRecallInput');
    if (recallInput) {
      recallInput.addEventListener('input', (e) => {
        session.typedRecall = e.target.value;
      });
      recallInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          flipCard(true);
        }
      });
      const checkBtn = document.getElementById('checkRecallBtn');
      if (checkBtn) checkBtn.addEventListener('click', () => flipCard(true));
    }

    const hintBtn = document.getElementById('toggleHintBtn');
    if (hintBtn) hintBtn.addEventListener('click', toggleHint);

    document.getElementById('editNoteBtn').addEventListener('click', () => openNoteModal(card));
    document.getElementById('undoRatingBtn').addEventListener('click', undoLastRating);
  }

  function bindStudyToolbar() {
    document.getElementById('studyDeckSelect').addEventListener('change', (e) => {
      startSession({ deckId: e.target.value, mode: session.mode, filter: session.filter });
    });
    document.getElementById('modeSrsBtn').addEventListener('click', () => {
      startSession({ deckId: session.deckId, mode: 'srs', filter: session.filter });
    });
    document.getElementById('modeCramBtn').addEventListener('click', () => {
      startSession({ deckId: session.deckId, mode: 'cram', filter: session.filter });
    });
    document.getElementById('toggleRecallBtn').addEventListener('click', () => {
      store.settings.typeToRecall = !store.settings.typeToRecall;
      persist();
      renderStudy();
    });
    document.getElementById('studyExitBtn').addEventListener('click', () => switchView('dashboard'));
    document.querySelectorAll('#view-study .pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        startSession({ deckId: session.deckId, mode: session.mode, filter: pill.dataset.filter });
      });
    });
  }

  function openNoteModal(card) {
    const st = getCardState(card.id);
    openModal({
      title: 'Personal Study Note',
      bodyHtml: `
        <p style="margin:0;font-size:0.86rem;color:var(--text-secondary)">${esc(card.front)}</p>
        <div class="field">
          <label for="cardNoteTextarea">Mnemonic, command, or real-world reminder</label>
          <textarea class="textarea" id="cardNoteTextarea" placeholder="e.g., Remember: 587 STARTTLS, 465 implicit TLS...">${esc(st.note || '')}</textarea>
        </div>
      `,
      footerHtml: `
        <button class="btn" id="cancelNoteBtn" type="button">Cancel</button>
        <button class="btn btn-primary" id="saveNoteBtn" type="button">Save Note</button>
      `
    });
    document.getElementById('cancelNoteBtn').addEventListener('click', closeModal);
    document.getElementById('saveNoteBtn').addEventListener('click', () => {
      const next = SRS.cloneState(store.progress[card.id]);
      next.note = document.getElementById('cardNoteTextarea').value.trim();
      store.progress[card.id] = next;
      persist();
      closeModal();
      showToast('Note saved', 'emerald');
      if (currentView === 'study') renderStudy();
      if (currentView === 'browser') renderBrowser();
    });
  }

  // ------------------------------------------------------------------------
  // View: Protocol Reference Lab
  // ------------------------------------------------------------------------
  function renderReference() {
    const el = document.getElementById('view-reference');
    el.innerHTML = `
      <h1 class="page-title">Protocol Reference Lab</h1>
      <p class="page-subtitle">High-signal architectural flows, default ports, and layer summaries to review right alongside your SRS decks.</p>
      <div class="ref-grid">
        ${DECKS.map((d) => {
          const st = computeDeckStats(d.id);
          return `
            <article class="panel ref-card">
              <div class="deck-top">
                <div class="deck-icon" style="color:var(--${d.accent})">${esc(d.code)}</div>
                <div class="deck-title-wrap">
                  <h2 class="deck-title">${esc(d.title)}</h2>
                  <div class="deck-meta">${esc(d.layers)} • ${st.masteredCount}/${st.total} mastered (${st.masteryPct}%)</div>
                </div>
                <button class="btn btn-sm btn-primary ref-study-btn" data-deck="${esc(d.id)}" type="button">Drill Deck</button>
              </div>
              <p class="deck-desc">${esc(d.description)}</p>
              <div class="ref-ports">
                ${d.ports.map((p) => `<span class="badge badge-neutral mono">${esc(p)}</span>`).join('')}
              </div>
              <div>
                <div class="card-prompt-label" style="margin-bottom:8px">${esc(d.flowTitle)}</div>
                <div class="ref-flow">
                  ${d.flow.map((step, i) => `
                    <div class="flow-step">
                      <span class="flow-num">${i + 1}</span>
                      <div>
                        <div class="flow-code">${esc(step.code)}</div>
                        <div class="flow-desc">${esc(step.desc)}</div>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;

    el.querySelectorAll('.ref-study-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        startSession({ deckId: btn.dataset.deck, mode: 'srs', filter: 'all', bypassNewCap: true });
        switchView('study');
      });
    });
  }

  // ------------------------------------------------------------------------
  // View: Card Browser & Custom Card Creator
  // ------------------------------------------------------------------------
  function renderBrowser() {
    const el = document.getElementById('view-browser');
    const now = Date.now();
    const q = browserFilter.query.trim().toLowerCase();

    const cards = allCards().filter((c) => {
      if (browserFilter.deckId !== 'all' && c.deckId !== browserFilter.deckId) return false;
      if (browserFilter.difficulty !== 'all' && c.difficulty !== browserFilter.difficulty) return false;
      const st = store.progress[c.id];
      const displayStatus = SRS.getDisplayStatus(st, now);
      if (browserFilter.status === 'leech') {
        if (!SRS.isLeech(st)) return false;
      } else if (browserFilter.status !== 'all' && displayStatus !== browserFilter.status) {
        return false;
      }
      if (q) {
        const hay = `${c.front} ${c.back} ${c.detail || ''} ${c.keyFact || ''} ${c.tag || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    el.innerHTML = `
      <div class="section-header">
        <div>
          <h1 class="page-title" style="margin-bottom:2px">Card Browser</h1>
          <p class="page-subtitle" style="margin-bottom:0">${cards.length} of ${allCards().length} cards shown (including ${(store.customCards || []).length} custom)</p>
        </div>
        <button class="btn btn-primary" id="browserAddBtn" type="button">+ New Custom Card</button>
      </div>

      <div class="browser-toolbar">
        <input class="input" id="browserSearch" type="search" placeholder="Search questions, ports, RFCs, tags…" value="${esc(browserFilter.query)}" />
        <select class="select" id="browserDeck">
          <option value="all" ${browserFilter.deckId === 'all' ? 'selected' : ''}>All Decks</option>
          ${DECKS.map((d) => `<option value="${esc(d.id)}" ${browserFilter.deckId === d.id ? 'selected' : ''}>${esc(d.title)}</option>`).join('')}
        </select>
        <select class="select" id="browserStatus">
          <option value="all" ${browserFilter.status === 'all' ? 'selected' : ''}>All Statuses</option>
          <option value="new" ${browserFilter.status === 'new' ? 'selected' : ''}>New</option>
          <option value="due" ${browserFilter.status === 'due' ? 'selected' : ''}>Due</option>
          <option value="learning" ${browserFilter.status === 'learning' ? 'selected' : ''}>Learning</option>
          <option value="review" ${browserFilter.status === 'review' ? 'selected' : ''}>Review</option>
          <option value="mastered" ${browserFilter.status === 'mastered' ? 'selected' : ''}>Mastered</option>
          <option value="leech" ${browserFilter.status === 'leech' ? 'selected' : ''}>Leeches</option>
        </select>
        <select class="select" id="browserDifficulty">
          <option value="all" ${browserFilter.difficulty === 'all' ? 'selected' : ''}>All Levels</option>
          <option value="core" ${browserFilter.difficulty === 'core' ? 'selected' : ''}>Core</option>
          <option value="intermediate" ${browserFilter.difficulty === 'intermediate' ? 'selected' : ''}>Intermediate</option>
          <option value="advanced" ${browserFilter.difficulty === 'advanced' ? 'selected' : ''}>Advanced</option>
        </select>
        <button class="btn" id="browserResetFilters" type="button">Clear</button>
      </div>

      <div class="browser-list">
        ${cards.length === 0 ? `<div class="panel empty-state">No flashcards match your current filters.</div>` : cards.map((c) => {
          const d = getDeck(c.deckId);
          const st = getCardState(c.id);
          const status = SRS.getDisplayStatus(st, now);
          const isCustom = String(c.id).startsWith('custom-');
          const statusClass = status === 'mastered' ? 'badge-emerald'
            : status === 'due' ? 'badge-rose'
            : status === 'learning' ? 'badge-amber'
            : status === 'review' ? 'badge-violet'
            : 'badge-primary';

          return `
            <div class="browser-row">
              <div>
                <div class="card-meta-badges">
                  <span class="badge ${statusClass}">${esc(status)}</span>
                  <span class="badge badge-neutral">${esc(d.code)}</span>
                  <span class="badge badge-neutral">${esc(c.difficulty)}</span>
                  ${c.tag ? `<span class="badge badge-neutral">${esc(c.tag)}</span>` : ''}
                  ${isCustom ? `<span class="badge badge-violet">Custom</span>` : ''}
                  ${SRS.isLeech(st) ? `<span class="badge badge-rose">Leech</span>` : ''}
                </div>
                <div class="browser-q">${esc(c.front)}</div>
                <p class="browser-a">${esc(c.back)}</p>
                <div class="browser-srs-meta">
                  <span>Next: ${esc(SRS.formatRelativeDue(st, now))}</span>
                  <span>Int: ${esc(SRS.formatIntervalDays(st.interval))}</span>
                  <span>Ease: ${st.ease.toFixed(2)}</span>
                  <span>Reps: ${st.reps}</span>
                  <span>Lapses: ${st.lapses}</span>
                  ${st.note ? `<span style="color:var(--violet)">Has note</span>` : ''}
                </div>
              </div>
              <div class="browser-actions">
                <button class="btn btn-sm btn-ghost br-note-btn" data-id="${esc(c.id)}" type="button">Note</button>
                <button class="btn btn-sm btn-ghost br-reset-btn" data-id="${esc(c.id)}" type="button">Reset</button>
                ${isCustom ? `
                  <button class="btn btn-sm btn-ghost br-edit-btn" data-id="${esc(c.id)}" type="button">Edit</button>
                  <button class="btn btn-sm btn-danger br-del-btn" data-id="${esc(c.id)}" type="button">Delete</button>
                ` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    document.getElementById('browserAddBtn').addEventListener('click', () => openCardEditorModal());
    document.getElementById('browserSearch').addEventListener('input', (e) => {
      const caretStart = e.target.selectionStart;
      const caretEnd = e.target.selectionEnd;
      browserFilter.query = e.target.value;
      renderBrowser();
      const input = document.getElementById('browserSearch');
      input.focus();
      const posStart = typeof caretStart === 'number' ? caretStart : input.value.length;
      const posEnd = typeof caretEnd === 'number' ? caretEnd : posStart;
      input.setSelectionRange(posStart, posEnd);
    });
    document.getElementById('browserDeck').addEventListener('change', (e) => { browserFilter.deckId = e.target.value; renderBrowser(); });
    document.getElementById('browserStatus').addEventListener('change', (e) => { browserFilter.status = e.target.value; renderBrowser(); });
    document.getElementById('browserDifficulty').addEventListener('change', (e) => { browserFilter.difficulty = e.target.value; renderBrowser(); });
    document.getElementById('browserResetFilters').addEventListener('click', () => {
      browserFilter = { query: '', deckId: 'all', status: 'all', difficulty: 'all' };
      renderBrowser();
    });

    el.querySelectorAll('.br-note-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const card = allCards().find((c) => c.id === btn.dataset.id);
        if (card) openNoteModal(card);
      });
    });

    el.querySelectorAll('.br-reset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        delete store.progress[btn.dataset.id];
        persist();
        showToast('Card SRS progress reset');
        renderBrowser();
      });
    });

    el.querySelectorAll('.br-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const card = (store.customCards || []).find((c) => c.id === btn.dataset.id);
        if (card) openCardEditorModal(card);
      });
    });

    el.querySelectorAll('.br-del-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        openConfirmModal({
          title: 'Delete Custom Card',
          message: 'Remove this custom flashcard and its review history permanently?',
          confirmLabel: 'Delete',
          onConfirm: () => {
            store.customCards = store.customCards.filter((c) => c.id !== id);
            delete store.progress[id];
            persist();
            showToast('Custom card deleted', 'rose');
            renderBrowser();
          }
        });
      });
    });
  }

  function openCardEditorModal(existing = null) {
    openModal({
      title: existing ? 'Edit Custom Card' : 'Create Custom Flashcard',
      bodyHtml: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div class="field">
            <label for="ccDeck">Deck</label>
            <select class="select" id="ccDeck">
              ${DECKS.map((d) => `<option value="${esc(d.id)}" ${existing && existing.deckId === d.id ? 'selected' : ''}>${esc(d.title)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="ccDiff">Difficulty</label>
            <select class="select" id="ccDiff">
              <option value="core" ${existing && existing.difficulty === 'core' ? 'selected' : ''}>Core</option>
              <option value="intermediate" ${!existing || existing.difficulty === 'intermediate' ? 'selected' : ''}>Intermediate</option>
              <option value="advanced" ${existing && existing.difficulty === 'advanced' ? 'selected' : ''}>Advanced</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label for="ccTag">Tag (short label)</label>
          <input class="input" id="ccTag" type="text" placeholder="e.g., IPsec, Subnetting, HTTP/3" value="${esc(existing ? existing.tag || '' : '')}" />
        </div>
        <div class="field">
          <label for="ccFront">Front (Question / Prompt) *</label>
          <textarea class="textarea" id="ccFront" placeholder="Ask a clear, atomic recall question…">${esc(existing ? existing.front : '')}</textarea>
        </div>
        <div class="field">
          <label for="ccBack">Back (Primary Answer) *</label>
          <textarea class="textarea" id="ccBack" placeholder="Concise, direct answer…">${esc(existing ? existing.back : '')}</textarea>
        </div>
        <div class="field">
          <label for="ccKeyFact">Key Fact / Port / Mnemonic (optional)</label>
          <input class="input mono" id="ccKeyFact" type="text" placeholder="e.g., TCP/443 • 1-RTT handshake" value="${esc(existing ? existing.keyFact || '' : '')}" />
        </div>
        <div class="field">
          <label for="ccHint">Hint (optional)</label>
          <input class="input" id="ccHint" type="text" placeholder="Brief cue before flipping" value="${esc(existing ? existing.hint || '' : '')}" />
        </div>
        <div class="field">
          <label for="ccDetail">Explanation / Context (optional)</label>
          <textarea class="textarea" id="ccDetail" placeholder="Nuance, real-world gotchas, CLI examples…">${esc(existing ? existing.detail || '' : '')}</textarea>
        </div>
      `,
      footerHtml: `
        <button class="btn" id="ccCancelBtn" type="button">Cancel</button>
        <button class="btn btn-primary" id="ccSaveBtn" type="button">${existing ? 'Save Changes' : 'Create Card'}</button>
      `
    });

    document.getElementById('ccCancelBtn').addEventListener('click', closeModal);
    document.getElementById('ccSaveBtn').addEventListener('click', () => {
      const front = document.getElementById('ccFront').value.trim();
      const back = document.getElementById('ccBack').value.trim();
      if (!front || !back) {
        showToast('Both Front and Back are required.', 'rose');
        return;
      }

      const cardData = {
        id: existing ? existing.id : `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        deckId: document.getElementById('ccDeck').value,
        difficulty: document.getElementById('ccDiff').value,
        type: 'custom',
        tag: document.getElementById('ccTag').value.trim() || 'Custom',
        front,
        back,
        keyFact: document.getElementById('ccKeyFact').value.trim(),
        hint: document.getElementById('ccHint').value.trim(),
        detail: document.getElementById('ccDetail').value.trim()
      };

      if (existing) {
        const idx = store.customCards.findIndex((c) => c.id === existing.id);
        if (idx !== -1) store.customCards[idx] = cardData;
        showToast('Custom card updated', 'emerald');
      } else {
        store.customCards.push(cardData);
        showToast('Custom card added!', 'emerald');
      }

      persist();
      closeModal();
      if (currentView === 'browser') renderBrowser();
      if (currentView === 'dashboard') renderDashboard();
    });
  }

  // ------------------------------------------------------------------------
  // View: Stats & Settings
  // ------------------------------------------------------------------------
  function renderStats() {
    const el = document.getElementById('view-stats');
    const cards = allCards();
    const now = Date.now();

    let countNew = 0, countLearning = 0, countReview = 0, countMastered = 0;
    const leeches = [];
    cards.forEach((c) => {
      const s = store.progress[c.id];
      const status = SRS.getDisplayStatus(s, now);
      if (status === 'new') countNew += 1;
      else if (status === 'learning') countLearning += 1;
      else if (status === 'mastered') countMastered += 1;
      else countReview += 1;
      if (SRS.isLeech(s)) leeches.push({ card: c, state: s });
    });

    const total = Math.max(1, cards.length);
    const retention = Storage.computeRetention(store);
    const streak = Storage.computeStreak(store);

    // 28-day heatmap
    const heatCells = [];
    for (let i = 27; i >= 0; i--) {
      const key = Storage.dateKeyOffset(i);
      const count = (store.history[key] && store.history[key].reviews) || 0;
      const lvl = count === 0 ? '' : count < 8 ? 'heat-l1' : count < 18 ? 'heat-l2' : count < 30 ? 'heat-l3' : 'heat-l4';
      heatCells.push(`<div class="heat-cell ${lvl}" title="${key}: ${count} review${count === 1 ? '' : 's'}">${count > 0 ? count : ''}</div>`);
    }

    el.innerHTML = `
      <h1 class="page-title">Statistics &amp; Settings</h1>
      <p class="page-subtitle">Track long-term memory retention, inspect difficult leech cards, tune SM-2 limits, or back up your progress.</p>

      <div class="stats-grid">
        <div class="panel">
          <div class="section-header" style="margin-bottom:4px">
            <h2 class="section-title">28-Day Activity Heatmap</h2>
            <span class="badge badge-amber">Streak: ${streak}d</span>
          </div>
          <p style="margin:0;font-size:0.82rem;color:var(--text-secondary)">${retention.total} total reviews • ${retention.pct == null ? 'No data yet' : `${retention.pct}% retention`}</p>
          <div class="heatmap-grid">${heatCells.join('')}</div>
        </div>

        <div class="panel">
          <div class="section-header">
            <h2 class="section-title">Card Mastery Distribution</h2>
            <span class="mono" style="font-size:0.78rem;color:var(--text-muted)">${cards.length} cards</span>
          </div>
          <div class="dist-list">
            <div class="dist-row">
              <span>Mastered</span>
              <div class="dist-bar"><div class="dist-fill" style="width:${(countMastered / total) * 100}%;background:var(--emerald)"></div></div>
              <span class="mono" style="text-align:right">${countMastered}</span>
            </div>
            <div class="dist-row">
              <span>Review</span>
              <div class="dist-bar"><div class="dist-fill" style="width:${(countReview / total) * 100}%;background:var(--violet)"></div></div>
              <span class="mono" style="text-align:right">${countReview}</span>
            </div>
            <div class="dist-row">
              <span>Learning</span>
              <div class="dist-bar"><div class="dist-fill" style="width:${(countLearning / total) * 100}%;background:var(--amber)"></div></div>
              <span class="mono" style="text-align:right">${countLearning}</span>
            </div>
            <div class="dist-row">
              <span>New</span>
              <div class="dist-bar"><div class="dist-fill" style="width:${(countNew / total) * 100}%;background:var(--primary)"></div></div>
              <span class="mono" style="text-align:right">${countNew}</span>
            </div>
          </div>
        </div>
      </div>

      ${leeches.length > 0 ? `
        <div class="panel" style="margin-bottom:16px">
          <div class="section-header">
            <h2 class="section-title">Flagged Leech Cards (${leeches.length})</h2>
            <button class="btn btn-sm btn-primary" id="drillLeechesBtn" type="button">Drill Leeches</button>
          </div>
          <div class="browser-list">
            ${leeches.map(({ card, state }) => `
              <div class="browser-row" style="padding:10px 14px">
                <div>
                  <span class="badge badge-rose">${state.lapses} lapses</span>
                  <div class="browser-q" style="margin-bottom:0">${esc(card.front)}</div>
                </div>
                <span class="mono" style="font-size:0.76rem;color:var(--text-muted)">Ease ${state.ease.toFixed(2)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="panel">
        <div class="section-header">
          <h2 class="section-title">Study Preferences &amp; Data</h2>
        </div>

        <div class="settings-grid">
          <div class="field">
            <label for="setDailyGoal">Daily Review Goal</label>
            <input class="input" id="setDailyGoal" type="number" min="5" max="300" value="${Number(store.settings.dailyGoal) || 25}" />
          </div>
          <div class="field">
            <label for="setNewLimit">Daily New Card Limit</label>
            <input class="input" id="setNewLimit" type="number" min="1" max="100" value="${Number(store.settings.dailyNewLimit) || 15}" />
          </div>
          <div class="toggle-row">
            <div>
              <div style="font-weight:600;font-size:0.88rem">Type-to-Recall Box</div>
              <div style="font-size:0.78rem;color:var(--text-muted)">Prompt typing answer before flip</div>
            </div>
            <input id="setTypeRecall" type="checkbox" ${store.settings.typeToRecall ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--primary)" />
          </div>
          <div class="toggle-row">
            <div>
              <div style="font-weight:600;font-size:0.88rem">Auto-Show Hints</div>
              <div style="font-size:0.78rem;color:var(--text-muted)">Display card hint automatically</div>
            </div>
            <input id="setAutoHint" type="checkbox" ${store.settings.autoHint ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--primary)" />
          </div>
          <div class="toggle-row">
            <div>
              <div style="font-weight:600;font-size:0.88rem">Shuffle Study Queue</div>
              <div style="font-size:0.78rem;color:var(--text-muted)">Randomize due &amp; new card order</div>
            </div>
            <input id="setShuffle" type="checkbox" ${store.settings.shuffleQueue ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--primary)" />
          </div>
        </div>

        <div class="data-actions">
          <button class="btn" id="exportDataBtn" type="button">Export Backup (JSON)</button>
          <label class="btn" style="cursor:pointer">
            Import Backup (JSON)
            <input id="importDataInput" type="file" accept="application/json" hidden />
          </label>
          <button class="btn btn-danger" id="resetAllBtn" type="button" style="margin-left:auto">Reset All Progress</button>
        </div>
      </div>
    `;

    const drillLeechesBtn = document.getElementById('drillLeechesBtn');
    if (drillLeechesBtn) {
      drillLeechesBtn.addEventListener('click', () => {
        startSession({ deckId: 'all', mode: 'cram', filter: 'leeches' });
        switchView('study');
      });
    }

    document.getElementById('setDailyGoal').addEventListener('change', (e) => {
      store.settings.dailyGoal = Math.max(5, Math.min(300, Number(e.target.value) || 25));
      persist();
      showToast('Daily goal updated');
    });
    document.getElementById('setNewLimit').addEventListener('change', (e) => {
      store.settings.dailyNewLimit = Math.max(1, Math.min(100, Number(e.target.value) || 15));
      persist();
      showToast('Daily new card limit updated');
    });
    document.getElementById('setTypeRecall').addEventListener('change', (e) => {
      store.settings.typeToRecall = e.target.checked;
      persist();
    });
    document.getElementById('setAutoHint').addEventListener('change', (e) => {
      store.settings.autoHint = e.target.checked;
      persist();
    });
    document.getElementById('setShuffle').addEventListener('change', (e) => {
      store.settings.shuffleQueue = e.target.checked;
      persist();
    });

    document.getElementById('exportDataBtn').addEventListener('click', () => {
      const json = Storage.exportJson(store);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `protocol-mastery-backup-${Storage.todayKey()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Backup exported', 'emerald');
    });

    document.getElementById('importDataInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          store = Storage.validateImport(String(reader.result));
          applyTheme(store.settings.theme);
          persist();
          session.active = false;
          session.currentCard = null;
          showToast('Backup restored!', 'emerald');
          renderStats();
        } catch (err) {
          showToast('Invalid backup file', 'rose');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('resetAllBtn').addEventListener('click', () => {
      openConfirmModal({
        title: 'Reset All Progress',
        message: 'This clears all spaced-repetition intervals, streaks, and review history (your custom cards and theme stay intact).',
        confirmLabel: 'Reset Progress',
        onConfirm: () => {
          store.progress = {};
          store.history = {};
          session.active = false;
          session.currentCard = null;
          persist();
          showToast('All review progress cleared', 'rose');
          renderStats();
        }
      });
    });
  }

  // ------------------------------------------------------------------------
  // Global Event Listeners & Keyboard Shortcuts
  // ------------------------------------------------------------------------
  function init() {
    applyTheme(store.settings.theme);
    updateHeaderStreak();

    document.getElementById('brandHomeBtn').addEventListener('click', () => switchView('dashboard'));

    document.querySelectorAll('.nav-tab, .mobile-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    document.getElementById('themeToggleBtn').addEventListener('click', () => {
      store.settings.theme = store.settings.theme === 'light' ? 'dark' : 'light';
      applyTheme(store.settings.theme);
      persist();
    });

    document.getElementById('shortcutsBtn').addEventListener('click', openShortcutsModal);
    document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });

    document.addEventListener('keydown', (e) => {
      const modalOpen = !document.getElementById('modalBackdrop').classList.contains('hidden');
      if (e.key === 'Escape') {
        if (modalOpen) {
          closeModal();
        } else if (currentView === 'study') {
          switchView('dashboard');
        }
        return;
      }

      if (modalOpen) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (currentView !== 'study' || !session.currentCard) return;

      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        flipCard();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        toggleHint();
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        store.settings.typeToRecall = !store.settings.typeToRecall;
        persist();
        renderStudy();
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        undoLastRating();
      } else if (session.flipped && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        rateCurrentCard(Number(e.key));
      }
    });

    renderDashboard();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
