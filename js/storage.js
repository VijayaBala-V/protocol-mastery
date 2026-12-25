/* ==========================================================================
   PROTOCOL MASTERY — LocalStorage Persistence & Backup Manager
   ========================================================================== */

window.PM = window.PM || {};

(function (PM) {
  const STORAGE_KEY = 'protocol_mastery_state_v1';

  function todayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function dateKeyOffset(daysAgo) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - daysAgo);
    return todayKey(d);
  }

  function defaultData() {
    return {
      version: 1,
      progress: {},        // { [cardId]: srsState }
      customCards: [],     // array of user-created card objects
      history: {},         // { ['YYYY-MM-DD']: { reviews, correct, newStudied } }
      settings: {
        theme: 'dark',
        dailyGoal: 25,
        dailyNewLimit: 15,
        typeToRecall: false,
        autoHint: false,
        shuffleQueue: true
      }
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw);
      const base = defaultData();
      return {
        version: 1,
        progress: parsed && typeof parsed.progress === 'object' && parsed.progress ? parsed.progress : base.progress,
        customCards: Array.isArray(parsed && parsed.customCards) ? parsed.customCards : [],
        history: parsed && typeof parsed.history === 'object' && parsed.history ? parsed.history : base.history,
        settings: Object.assign({}, base.settings, (parsed && parsed.settings) || {})
      };
    } catch (err) {
      return defaultData();
    }
  }

  function save(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (err) {
      return false;
    }
  }

  function recordReview(data, { isCorrect, isNew }) {
    const key = todayKey();
    if (!data.history[key]) {
      data.history[key] = { reviews: 0, correct: 0, newStudied: 0 };
    }
    data.history[key].reviews += 1;
    if (isCorrect) data.history[key].correct += 1;
    if (isNew) data.history[key].newStudied += 1;
  }

  function getTodayStats(data) {
    return data.history[todayKey()] || { reviews: 0, correct: 0, newStudied: 0 };
  }

  function computeStreak(data) {
    let streak = 0;
    const today = data.history[todayKey()];
    let offset = (today && today.reviews > 0) ? 0 : 1;

    while (offset < 3650) {
      const entry = data.history[dateKeyOffset(offset)];
      if (entry && entry.reviews > 0) {
        streak += 1;
        offset += 1;
      } else {
        break;
      }
    }
    return streak;
  }

  function computeRetention(data) {
    let total = 0;
    let correct = 0;
    Object.values(data.history).forEach((d) => {
      total += d.reviews || 0;
      correct += d.correct || 0;
    });
    if (total === 0) return { pct: null, total: 0, correct: 0 };
    return { pct: Math.round((correct / total) * 100), total, correct };
  }

  function exportJson(data) {
    return JSON.stringify(Object.assign({}, data, { exportedAt: new Date().toISOString() }), null, 2);
  }

  function validateImport(text) {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid JSON structure.');
    }
    const base = defaultData();
    return {
      version: 1,
      progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : base.progress,
      customCards: Array.isArray(parsed.customCards) ? parsed.customCards : [],
      history: parsed.history && typeof parsed.history === 'object' ? parsed.history : base.history,
      settings: Object.assign({}, base.settings, parsed.settings || {})
    };
  }

  PM.Storage = {
    STORAGE_KEY,
    todayKey,
    dateKeyOffset,
    defaultData,
    load,
    save,
    recordReview,
    getTodayStats,
    computeStreak,
    computeRetention,
    exportJson,
    validateImport
  };
})(window.PM);
