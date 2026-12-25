'use strict';
/**
 * PM.Heatmap — Learning Activity Heatmap & Streak History (Feature #17)
 *
 * Displays a GitHub-style inline SVG daily learning heatmap built strictly
 * from real local IndexedDB records (read-only, zero schema changes):
 *   - state.activity[YYYY-MM-DD] = { seconds, questions, correct }
 *   - state.progress[protoId][chapterId] = { completed, updatedAt }
 *   - state.labProgress.dailyHistory = [{ date, correct, ... }]
 *
 * Features:
 *   - 12 / 26 / 52-week toggle
 *   - Tap/click any day cell to inspect exact study time, questions & lessons
 *   - Current streak, longest streak, active days & total study time KPIs
 *   - Pure inline SVG + theme-aware CSS variables (dark & light modes)
 */
window.PM = window.PM || {};

PM.Heatmap = (function () {
  const S = PM.Sec;
  const DAY_MS = 86400000;

  let weeks = 16; // 12 | 16 | 26 | 52
  let selectedDay = '';

  function dateKey(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function levelForMinutes(mins, lessons, questions) {
    const score = mins + (lessons * 15) + (questions * 1.5);
    if (score <= 0) return 0;
    if (score < 10) return 1;
    if (score < 25) return 2;
    if (score < 50) return 3;
    return 4;
  }

  function computeData(state, numWeeks, refDate) {
    const st = state || {};
    const act = S.isPlainObject(st.activity) ? st.activity : {};
    const prog = S.isPlainObject(st.progress) ? st.progress : {};
    const dcHist = (st.labProgress && Array.isArray(st.labProgress.dailyHistory)) ? st.labProgress.dailyHistory : [];

    // Aggregate completed lessons by date from state.progress updatedAt
    const lessonsByDay = S.safeDict();
    let totalLessonsDone = 0;
    S.safeKeys(prog).forEach((pid) => {
      const pObj = prog[pid];
      if (!S.isPlainObject(pObj)) return;
      S.safeKeys(pObj).forEach((cid) => {
        const ch = pObj[cid];
        if (!S.isPlainObject(ch) || !ch.completed) return;
        totalLessonsDone += 1;
        if (ch.updatedAt) {
          const dk = dateKey(new Date(ch.updatedAt));
          lessonsByDay[dk] = (lessonsByDay[dk] || 0) + 1;
        }
      });
    });

    const dcByDay = S.safeDict();
    dcHist.forEach((h) => {
      if (!h || !h.date) return;
      if (!dcByDay[h.date]) dcByDay[h.date] = h.correct ? 'solved' : 'tried';
      else if (h.correct) dcByDay[h.date] = 'solved';
    });

    const today = refDate ? new Date(refDate.getTime()) : new Date();
    today.setHours(12, 0, 0, 0);
    const totalDays = Math.max(7, Math.min(365, numWeeks * 7));

    // Align grid start to Sunday of the starting week
    const start = new Date(today.getTime() - (totalDays - 1) * DAY_MS);
    while (start.getDay() !== 0) start.setTime(start.getTime() - DAY_MS);

    const days = [];
    const byKey = S.safeDict();
    let activeDays = 0;
    let totalSeconds = 0;
    const allActiveSet = new Set();

    // Collect full active date set for accurate streak math
    S.safeKeys(act).forEach((k) => {
      const a = act[k];
      if (a && (a.seconds > 0 || a.questions > 0)) allActiveSet.add(k);
    });
    S.safeKeys(lessonsByDay).forEach((k) => allActiveSet.add(k));
    S.safeKeys(dcByDay).forEach((k) => { if (dcByDay[k] === 'solved') allActiveSet.add(k); });

    const cur = new Date(start.getTime());
    while (cur.getTime() <= today.getTime() + 1000) {
      const k = dateKey(cur);
      const a = act[k] || { seconds: 0, questions: 0, correct: 0 };
      const secs = Math.max(0, Number(a.seconds) || 0);
      const qs = Math.max(0, Number(a.questions) || 0);
      const cor = Math.max(0, Number(a.correct) || 0);
      const less = lessonsByDay[k] || 0;
      const dc = dcByDay[k] || '';
      const mins = secs / 60;
      const lvl = levelForMinutes(mins, less, qs + (dc === 'solved' ? 5 : 0));
      if (lvl > 0) activeDays += 1;
      totalSeconds += secs;
      const rec = { key: k, dow: cur.getDay(), seconds: secs, mins: Math.round(mins), questions: qs, correct: cor, lessons: less, dc, level: lvl };
      days.push(rec);
      byKey[k] = rec;
      cur.setTime(cur.getTime() + DAY_MS);
    }

    // Current streak (ending today, or yesterday if today not yet active)
    let currentStreak = 0;
    const sc = new Date(today.getTime());
    if (!allActiveSet.has(dateKey(sc))) sc.setTime(sc.getTime() - DAY_MS);
    while (allActiveSet.has(dateKey(sc))) {
      currentStreak += 1;
      sc.setTime(sc.getTime() - DAY_MS);
    }

    // Longest streak across all known active dates
    let longestStreak = 0;
    const sortedDates = Array.from(allActiveSet).sort();
    let run = 0;
    let prevMs = null;
    sortedDates.forEach((dk) => {
      const ms = new Date(dk + 'T12:00:00').getTime();
      if (prevMs !== null && Math.round((ms - prevMs) / DAY_MS) === 1) run += 1;
      else run = 1;
      if (run > longestStreak) longestStreak = run;
      prevMs = ms;
    });

    const totalStudySecAll = Math.max(totalSeconds, Number(st.totalStudySeconds) || 0);

    return {
      days,
      byKey,
      todayKey: dateKey(today),
      activeDays,
      currentStreak,
      longestStreak,
      totalStudyHours: Math.round((totalStudySecAll / 3600) * 10) / 10,
      totalLessonsDone
    };
  }

  function colorForLevel(lvl) {
    if (lvl === 1) return 'rgba(52, 211, 153, 0.28)';
    if (lvl === 2) return 'rgba(52, 211, 153, 0.50)';
    if (lvl === 3) return 'rgba(52, 211, 153, 0.75)';
    if (lvl >= 4) return 'var(--emerald)';
    return 'var(--surface)';
  }

  function fmtDur(secs) {
    const s = Math.max(0, Math.round(secs || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m`;
    return s > 0 ? `${s}s` : '0m';
  }

  function buildSvg(data, selKey) {
    const cell = 13;
    const gap = 3;
    const step = cell + gap;
    const cols = Math.ceil(data.days.length / 7);
    const leftPad = 28;
    const topPad = 18;
    const width = leftPad + cols * step + 10;
    const height = topPad + 7 * step + 8;

    const dowLabels = [
      { y: 1, lbl: 'Mon' },
      { y: 3, lbl: 'Wed' },
      { y: 5, lbl: 'Fri' }
    ].map((d) => `<text x="2" y="${topPad + d.y * step + 10}" fill="var(--text-3)" font-size="9">${d.lbl}</text>`).join('');

    let lastMonth = '';
    const monthLabels = [];
    const cells = data.days.map((d, i) => {
      const col = Math.floor(i / 7);
      const row = d.dow;
      const x = leftPad + col * step;
      const y = topPad + row * step;
      const mo = d.key.slice(0, 7);
      if (row === 0 && mo !== lastMonth) {
        lastMonth = mo;
        monthLabels.push(`<text x="${x}" y="11" fill="var(--text-3)" font-size="8.5">${S.escXml(d.key.slice(5, 7))}/${S.escXml(d.key.slice(2, 4))}</text>`);
      }
      const isSel = d.key === selKey;
      const tip = `${d.key}: ${fmtDur(d.seconds)}, ${d.lessons} lesson(s), ${d.questions} Q(s)`;
      return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${colorForLevel(d.level)}" stroke="${isSel ? 'var(--primary)' : 'var(--border)'}" stroke-width="${isSel ? 2 : 0.8}" data-hm-day="${S.escXml(d.key)}" style="cursor:pointer"><title>${S.escXml(tip)}</title></rect>`;
    }).join('');

    return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Daily learning activity heatmap">${dowLabels}${monthLabels.join('')}${cells}</svg>`;
  }

  function render(mount, opts) {
    if (!mount) return;
    const state = (opts && opts.state) || {};
    const data = computeData(state, weeks);
    if (!selectedDay || !data.byKey[selectedDay]) selectedDay = data.todayKey;
    const sel = data.byKey[selectedDay] || { key: data.todayKey, seconds: 0, lessons: 0, questions: 0, correct: 0, dc: '' };

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-emerald">Feature #17</span>
              <span class="badge badge-neutral mono">Local Activity History</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.25rem">Learning Activity Heatmap</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Daily study time, completed lessons, answered questions, and streak history from IndexedDB.</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${[12, 16, 26, 52].map((w) => `<button type="button" class="eng-lab-pill ${weeks === w ? 'active' : ''}" data-hm-w="${w}">${w}w</button>`).join('')}
          </div>
        </div>

        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Current Streak</div><div class="iv-kpi-val" style="color:var(--amber)">${data.currentStreak}d</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Longest Streak</div><div class="iv-kpi-val" style="color:var(--emerald)">${data.longestStreak}d</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Active Days (${weeks}w)</div><div class="iv-kpi-val" style="color:var(--primary)">${data.activeDays}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Total Study Time</div><div class="iv-kpi-val" style="color:var(--violet)">${data.totalStudyHours}h</div><div class="kpi-foot">${data.totalLessonsDone} lessons done</div></div>
        </div>

        <div class="panel" style="padding:12px;background:var(--surface-2);overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain">
          ${buildSvg(data, selectedDay)}
          <div style="display:flex;align-items:center;gap:6px;margin-top:8px;font-size:0.74rem;color:var(--text-3);justify-content:flex-end">
            <span>Less</span>
            ${[0, 1, 2, 3, 4].map((lv) => `<span style="width:11px;height:11px;border-radius:2px;display:inline-block;border:1px solid var(--border);background:${colorForLevel(lv)}"></span>`).join('')}
            <span>More</span>
          </div>
        </div>

        <div class="panel" style="padding:13px 14px;background:var(--surface-2);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div>
            <div style="font-size:0.74rem;font-weight:700;color:var(--text-3);text-transform:uppercase">Selected Day</div>
            <strong class="mono" style="font-size:1rem">${S.esc(sel.key)}</strong>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <span class="badge badge-primary mono">Study: ${fmtDur(sel.seconds)}</span>
            <span class="badge badge-emerald mono">Lessons: ${sel.lessons}</span>
            <span class="badge badge-neutral mono">Quiz Qs: ${sel.correct}/${sel.questions}</span>
            ${sel.dc ? `<span class="badge ${sel.dc === 'solved' ? 'badge-emerald' : 'badge-amber'}">Daily: ${S.esc(sel.dc)}</span>` : ''}
          </div>
        </div>
      </div>
    `;

    mount.querySelectorAll('[data-hm-w]').forEach((b) => {
      b.addEventListener('click', () => { weeks = Number(b.dataset.hmW) || 16; render(mount, opts); });
    });
    mount.querySelectorAll('[data-hm-day]').forEach((r) => {
      r.addEventListener('click', () => { selectedDay = r.getAttribute('data-hm-day'); render(mount, opts); });
    });
  }

  return { computeData, levelForMinutes, render };
})();
