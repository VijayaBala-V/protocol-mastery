/* ==========================================================================
   PROTOCOL MASTERY — SM-2 Spaced Repetition Engine
   ========================================================================== */

window.PM = window.PM || {};

(function (PM) {
  const MS_MIN = 60 * 1000;
  const MS_DAY = 24 * 60 * 60 * 1000;
  const LEECH_THRESHOLD = 4;
  const MASTERED_DAYS = 21;

  const RATINGS = {
    AGAIN: 1,
    HARD: 2,
    GOOD: 3,
    EASY: 4
  };

  function defaultCardState() {
    return {
      status: 'new',      // 'new' | 'learning' | 'review' | 'relearning'
      reps: 0,
      interval: 0,        // days
      ease: 2.5,
      lapses: 0,
      due: 0,             // timestamp (ms)
      lastReviewed: 0,    // timestamp (ms)
      stepIndex: 0,
      note: ''
    };
  }

  function cloneState(state) {
    return Object.assign(defaultCardState(), state || {});
  }

  function clampEase(val) {
    return Math.round(Math.max(1.3, Math.min(3.2, val)) * 100) / 100;
  }

  /**
   * Computes next SM-2 scheduling state for a card without mutating input.
   */
  function calculateNext(currentState, rating, now = Date.now()) {
    const s = cloneState(currentState);
    s.lastReviewed = now;

    if (s.status === 'new' || s.status === 'learning' || s.status === 'relearning') {
      if (rating === RATINGS.AGAIN) {
        s.status = s.reps > 0 ? 'relearning' : 'learning';
        s.stepIndex = 0;
        if (s.reps > 0) {
          s.lapses += 1;
          s.ease = clampEase(s.ease - 0.2);
        }
        s.interval = 0;
        s.due = now + 1 * MS_MIN;
        return { state: s, label: '1m', requeue: true };
      }

      if (rating === RATINGS.HARD) {
        s.status = s.reps > 0 ? 'relearning' : 'learning';
        s.interval = 0;
        s.due = now + 10 * MS_MIN;
        return { state: s, label: '10m', requeue: true };
      }

      if (rating === RATINGS.GOOD) {
        if (s.stepIndex === 0 && s.status === 'new') {
          s.status = 'learning';
          s.stepIndex = 1;
          s.interval = 0;
          s.due = now + 10 * MS_MIN;
          return { state: s, label: '10m', requeue: true };
        }
        // Graduate to review
        s.status = 'review';
        s.stepIndex = 0;
        s.reps += 1;
        s.interval = s.lapses > 0 ? 1 : 1;
        s.due = now + s.interval * MS_DAY;
        return { state: s, label: formatIntervalDays(s.interval), requeue: false };
      }

      // EASY — immediate graduation
      s.status = 'review';
      s.stepIndex = 0;
      s.reps += 1;
      s.interval = s.lapses > 0 ? 2 : 4;
      s.ease = clampEase(s.ease + 0.15);
      s.due = now + s.interval * MS_DAY;
      return { state: s, label: formatIntervalDays(s.interval), requeue: false };
    }

    // Standard Review state
    if (rating === RATINGS.AGAIN) {
      s.status = 'relearning';
      s.lapses += 1;
      s.reps = Math.max(0, s.reps - 1);
      s.stepIndex = 1; // 1 step back to review
      s.ease = clampEase(s.ease - 0.2);
      s.interval = Math.max(1, Math.round(s.interval * 0.2));
      s.due = now + 5 * MS_MIN;
      return { state: s, label: '5m', requeue: true };
    }

    if (rating === RATINGS.HARD) {
      s.reps += 1;
      s.ease = clampEase(s.ease - 0.15);
      s.interval = Math.max(s.interval + 1, Math.round(s.interval * 1.2));
      s.due = now + s.interval * MS_DAY;
      return { state: s, label: formatIntervalDays(s.interval), requeue: false };
    }

    if (rating === RATINGS.GOOD) {
      s.reps += 1;
      const base = Math.max(1, s.interval);
      s.interval = s.reps === 1 ? 1 : s.reps === 2 ? 6 : Math.max(base + 1, Math.round(base * s.ease));
      s.due = now + s.interval * MS_DAY;
      return { state: s, label: formatIntervalDays(s.interval), requeue: false };
    }

    // EASY
    s.reps += 1;
    s.ease = clampEase(s.ease + 0.15);
    const base = Math.max(1, s.interval);
    s.interval = s.reps === 1 ? 4 : Math.max(base + 2, Math.round(base * s.ease * 1.3));
    s.due = now + s.interval * MS_DAY;
    return { state: s, label: formatIntervalDays(s.interval), requeue: false };
  }

  function previewIntervals(currentState, now = Date.now()) {
    return {
      1: calculateNext(currentState, RATINGS.AGAIN, now).label,
      2: calculateNext(currentState, RATINGS.HARD, now).label,
      3: calculateNext(currentState, RATINGS.GOOD, now).label,
      4: calculateNext(currentState, RATINGS.EASY, now).label
    };
  }

  function formatIntervalDays(days) {
    if (days <= 0) return '< 1d';
    if (days < 30) return `${days}d`;
    if (days < 365) {
      const m = Math.round((days / 30) * 10) / 10;
      return `${m}mo`;
    }
    const y = Math.round((days / 365) * 10) / 10;
    return `${y}y`;
  }

  function isMastered(state) {
    return Boolean(state && state.status === 'review' && state.interval >= MASTERED_DAYS);
  }

  function isLeech(state) {
    return Boolean(state && state.lapses >= LEECH_THRESHOLD);
  }

  function isDue(state, now = Date.now()) {
    if (!state || state.status === 'new') return false;
    return state.due <= now;
  }

  function getDisplayStatus(state, now = Date.now()) {
    if (!state || state.status === 'new') return 'new';
    if (isMastered(state)) return isDue(state, now) ? 'due' : 'mastered';
    if (state.status === 'relearning' || state.status === 'learning') return 'learning';
    return isDue(state, now) ? 'due' : 'review';
  }

  function formatRelativeDue(state, now = Date.now()) {
    if (!state || state.status === 'new') return 'New';
    const diff = state.due - now;
    if (diff <= 0) return 'Due now';
    if (diff < MS_MIN * 60) return `in ${Math.max(1, Math.round(diff / MS_MIN))}m`;
    if (diff < MS_DAY) return `in ${Math.round(diff / (MS_MIN * 60))}h`;
    const days = Math.ceil(diff / MS_DAY);
    return `in ${formatIntervalDays(days)}`;
  }

  PM.SRS = {
    RATINGS,
    LEECH_THRESHOLD,
    MASTERED_DAYS,
    defaultCardState,
    cloneState,
    calculateNext,
    previewIntervals,
    formatIntervalDays,
    formatRelativeDue,
    isMastered,
    isLeech,
    isDue,
    getDisplayStatus
  };
})(window.PM);
