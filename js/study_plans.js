'use strict';
/**
 * PM.StudyPlans — Personalized Weekly Study Plans & Goal Tracker (#20)
 *
 * Features:
 *   - Configurable weekly goals (study minutes/day, study days/week, weekly
 *     quizzes, weekly lab/challenge target, focus track note)
 *   - Live progress bars calculated from real IndexedDB activity for the
 *     current week (Monday–Sunday)
 *   - Personal weekly task checklist (add, toggle, delete, confirmed reset)
 *   - Additive backward-compatible storage: state.labProgress.studyPlan
 *     (never silently overwrites user progress; preserves schema v2 / state v4)
 */
window.PM = window.PM || {};

PM.StudyPlans = (function () {
  const S = PM.Sec;
  const DAY_MS = 86400000;
  const MAX_TASKS = 30;

  function defaultPlan() {
    return {
      daysPerWeek: 5,
      dailyMinutes: 45,
      weeklyQuizGoal: 3,
      weeklyLabGoal: 4,
      weeklyFocus: 'Build consistent RTL + CDC + AXI4 mastery',
      tasks: []
    };
  }

  function sanitizePlan(raw) {
    const base = defaultPlan();
    if (!S.isPlainObject(raw)) return base;
    const tasks = Array.isArray(raw.tasks)
      ? raw.tasks.slice(0, MAX_TASKS).map((t) => {
          if (!S.isPlainObject(t)) return null;
          const text = S.safeStr(t.text, 120, '').trim();
          const id = S.safeStr(t.id, 40, '').trim();
          if (!text || !id) return null;
          return { id, text, done: Boolean(t.done) };
        }).filter(Boolean)
      : [];
    return {
      daysPerWeek: S.clampInt(raw.daysPerWeek, 1, 7, base.daysPerWeek),
      dailyMinutes: S.clampInt(raw.dailyMinutes, 10, 360, base.dailyMinutes),
      weeklyQuizGoal: S.clampInt(raw.weeklyQuizGoal, 1, 50, base.weeklyQuizGoal),
      weeklyLabGoal: S.clampInt(raw.weeklyLabGoal, 1, 50, base.weeklyLabGoal),
      weeklyFocus: S.safeStr(raw.weeklyFocus, 140, base.weeklyFocus),
      tasks
    };
  }

  function dateKey(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getWeekBounds(refDate) {
    const d = refDate ? new Date(refDate.getTime()) : new Date();
    d.setHours(12, 0, 0, 0);
    const dow = (d.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
    const start = new Date(d.getTime() - dow * DAY_MS);
    const keys = [];
    for (let i = 0; i < 7; i++) keys.push(dateKey(new Date(start.getTime() + i * DAY_MS)));
    return { startMs: new Date(keys[0] + 'T00:00:00').getTime(), endMs: new Date(keys[6] + 'T23:59:59').getTime(), keys, startKey: keys[0], endKey: keys[6] };
  }

  function computeWeeklyProgress(state, plan, refDate) {
    const st = state || {};
    const p = sanitizePlan(plan);
    const wk = getWeekBounds(refDate);
    const act = S.isPlainObject(st.activity) ? st.activity : {};

    let weekSeconds = 0;
    let activeDays = 0;
    const dayRows = wk.keys.map((k) => {
      const rec = act[k] || { seconds: 0 };
      const secs = Math.max(0, Number(rec.seconds) || 0);
      const mins = Math.round(secs / 60);
      weekSeconds += secs;
      if (mins >= Math.min(5, p.dailyMinutes)) activeDays += 1;
      return { key: k, mins, hitTarget: mins >= p.dailyMinutes };
    });

    const weekMins = Math.round(weekSeconds / 60);
    const plannedWeekMins = p.daysPerWeek * p.dailyMinutes;

    const allAssess = (Array.isArray(st.assessments) ? st.assessments : []).concat(Array.isArray(st.finalExams) ? st.finalExams : []);
    const weekQuizzes = allAssess.filter((a) => a && Number(a.date) >= wk.startMs && Number(a.date) <= wk.endMs).length;

    const dcHist = (st.labProgress && Array.isArray(st.labProgress.dailyHistory)) ? st.labProgress.dailyHistory : [];
    const wkKeySet = new Set(wk.keys);
    const weekDailySolved = dcHist.filter((h) => h && h.correct && wkKeySet.has(h.date)).length;
    const tasksDone = p.tasks.filter((t) => t.done).length;

    const todayK = dateKey(refDate || new Date());
    const todayMins = Math.round(((act[todayK] && Number(act[todayK].seconds)) || 0) / 60);

    return {
      weekStart: wk.startKey,
      weekEnd: wk.endKey,
      plannedWeekMins,
      weekMins,
      weekMinsPct: Math.min(100, Math.round((weekMins / Math.max(1, plannedWeekMins)) * 100)),
      todayMins,
      todayPct: Math.min(100, Math.round((todayMins / Math.max(1, p.dailyMinutes)) * 100)),
      activeDays,
      daysPct: Math.min(100, Math.round((activeDays / Math.max(1, p.daysPerWeek)) * 100)),
      weekQuizzes,
      quizPct: Math.min(100, Math.round((weekQuizzes / Math.max(1, p.weeklyQuizGoal)) * 100)),
      weekDailySolved,
      labGoalPct: Math.min(100, Math.round(((weekDailySolved + tasksDone) / Math.max(1, p.weeklyLabGoal)) * 100)),
      tasksDone,
      tasksTotal: p.tasks.length,
      dayRows
    };
  }

  function render(mount, opts) {
    if (!mount) return;
    const state = (opts && opts.state) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    const onToast = (opts && typeof opts.onToast === 'function') ? opts.onToast : () => {};
    if (!state.labProgress) state.labProgress = {};
    state.labProgress.studyPlan = sanitizePlan(state.labProgress.studyPlan);
    const plan = state.labProgress.studyPlan;
    const pr = computeWeeklyProgress(state, plan);
    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-emerald">Feature #20</span>
              <span class="badge badge-neutral mono">${S.esc(pr.weekStart)} → ${S.esc(pr.weekEnd)}</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.25rem">Personalized Weekly Study Plan</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem"><strong>Focus:</strong> ${S.esc(plan.weeklyFocus)} · Planned: <strong>${Math.round((pr.plannedWeekMins / 60) * 10) / 10} hrs/week</strong></p>
          </div>
        </div>

        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Today</div><div class="iv-kpi-val" style="color:${pr.todayPct >= 100 ? 'var(--emerald)' : 'var(--amber)'}">${pr.todayMins}/${plan.dailyMinutes}m</div><div class="kpi-foot">${pr.todayPct}% of daily target</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Week Time</div><div class="iv-kpi-val" style="color:var(--primary)">${pr.weekMins}/${pr.plannedWeekMins}m</div><div class="kpi-foot">${pr.weekMinsPct}% planned</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Active Days</div><div class="iv-kpi-val" style="color:var(--violet)">${pr.activeDays}/${plan.daysPerWeek}</div><div class="kpi-foot">This week</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Quizzes</div><div class="iv-kpi-val" style="color:var(--emerald)">${pr.weekQuizzes}/${plan.weeklyQuizGoal}</div><div class="kpi-foot">${pr.tasksDone}/${pr.tasksTotal} tasks done</div></div>
        </div>

        <div class="panel" style="padding:14px;background:var(--surface-2)">
          <div style="font-weight:700;font-size:0.9rem;margin-bottom:8px">This Week's Daily Study Rhythm</div>
          <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px">
            ${pr.dayRows.map((d, i) => `
              <div style="text-align:center;padding:8px 4px;border-radius:6px;border:1px solid ${d.hitTarget ? 'var(--emerald)' : 'var(--border)'};background:${d.hitTarget ? 'rgba(52,211,153,0.16)' : 'var(--surface)'}">
                <div style="font-size:0.7rem;color:var(--text-3);font-weight:700">${dayLabels[i]}</div>
                <div class="mono" style="font-size:0.82rem;font-weight:800;margin-top:2px;color:${d.hitTarget ? 'var(--emerald)' : 'var(--text)'}">${d.mins}m</div>
              </div>
            `).join('')}
          </div>
          <div class="cat-bar-list" style="margin-top:12px">
            <div class="cat-bar-row"><div class="cat-bar-top"><span>Weekly Study Time</span><span class="mono">${pr.weekMins}/${pr.plannedWeekMins}m (${pr.weekMinsPct}%)</span></div><div class="progress-track"><div class="progress-fill" style="width:${pr.weekMinsPct}%"></div></div></div>
            <div class="cat-bar-row"><div class="cat-bar-top"><span>Weekly Quizzes</span><span class="mono">${pr.weekQuizzes}/${plan.weeklyQuizGoal} (${pr.quizPct}%)</span></div><div class="progress-track"><div class="progress-fill" style="width:${pr.quizPct}%;background:var(--violet)"></div></div></div>
            <div class="cat-bar-row"><div class="cat-bar-top"><span>Daily Challenges + Plan Tasks</span><span class="mono">${pr.weekDailySolved + pr.tasksDone}/${plan.weeklyLabGoal} (${pr.labGoalPct}%)</span></div><div class="progress-track"><div class="progress-fill" style="width:${pr.labGoalPct}%;background:var(--emerald)"></div></div></div>
          </div>
        </div>

        <form id="spGoalForm" class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <strong style="font-size:0.9rem">Configure Weekly &amp; Daily Targets</strong>
          <div class="lab-controls-grid">
            <div class="field"><label for="spDailyMin">Daily Minutes</label><input class="input mono" id="spDailyMin" type="number" min="10" max="360" value="${plan.dailyMinutes}" /></div>
            <div class="field"><label for="spDaysWk">Study Days / Week</label><input class="input mono" id="spDaysWk" type="number" min="1" max="7" value="${plan.daysPerWeek}" /></div>
            <div class="field"><label for="spQuizWk">Weekly Quizzes Goal</label><input class="input mono" id="spQuizWk" type="number" min="1" max="50" value="${plan.weeklyQuizGoal}" /></div>
            <div class="field"><label for="spLabWk">Weekly Labs/Tasks Goal</label><input class="input mono" id="spLabWk" type="number" min="1" max="50" value="${plan.weeklyLabGoal}" /></div>
          </div>
          <div class="field"><label for="spFocus">Weekly Focus Statement</label><input class="input" id="spFocus" maxlength="140" value="${S.esc(plan.weeklyFocus)}" /></div>
          <div><button type="submit" class="btn btn-primary btn-sm">Save Study Targets</button></div>
        </form>

        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <strong style="font-size:0.9rem">Weekly Action Checklist (${pr.tasksDone}/${pr.tasksTotal})</strong>
            ${plan.tasks.length ? '<button type="button" class="btn btn-sm btn-danger" id="spClearTasks">Clear Completed</button>' : ''}
          </div>
          <form id="spTaskForm" style="display:flex;gap:8px;flex-wrap:wrap">
            <input class="input" id="spTaskTxt" maxlength="120" placeholder="Add study task (e.g., Finish STA Academy Ch 3–5 + quiz)" style="flex:1;min-width:190px" />
            <button type="submit" class="btn btn-sm btn-primary">+ Add</button>
          </form>
          ${plan.tasks.length === 0
            ? '<p style="margin:0;color:var(--text-2);font-size:0.84rem">No personal tasks yet. Add concrete targets for this week above!</p>'
            : `<div style="display:flex;flex-direction:column;gap:6px">
                ${plan.tasks.map((t) => `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:6px;background:var(--surface);border:1px solid var(--border)">
                    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1;min-width:0;font-size:0.86rem;text-decoration:${t.done ? 'line-through' : 'none'};color:${t.done ? 'var(--text-3)' : 'var(--text)'}">
                      <input type="checkbox" data-sp-chk="${S.esc(t.id)}" ${t.done ? 'checked' : ''} />
                      <span>${S.esc(t.text)}</span>
                    </label>
                    <button type="button" class="btn btn-sm btn-ghost" data-sp-del="${S.esc(t.id)}" aria-label="Remove task">✕</button>
                  </div>
                `).join('')}
              </div>`}
        </div>
      </div>
    `;

    mount.querySelector('#spGoalForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.labProgress.studyPlan = sanitizePlan({
        ...plan,
        dailyMinutes: mount.querySelector('#spDailyMin').value,
        daysPerWeek: mount.querySelector('#spDaysWk').value,
        weeklyQuizGoal: mount.querySelector('#spQuizWk').value,
        weeklyLabGoal: mount.querySelector('#spLabWk').value,
        weeklyFocus: mount.querySelector('#spFocus').value
      });
      if (state.settings) state.settings.dailyGoalMinutes = state.labProgress.studyPlan.dailyMinutes;
      onSave();
      onToast('Study plan targets saved.', 'success');
      render(mount, opts);
    });

    mount.querySelector('#spTaskForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const txt = S.safeStr(mount.querySelector('#spTaskTxt').value, 120, '').trim();
      if (!txt) return;
      if (plan.tasks.length >= MAX_TASKS) { onToast(`Task limit (${MAX_TASKS}) reached.`, 'warning'); return; }
      plan.tasks.unshift({ id: 'spt_' + Date.now() + '_' + Math.floor(Math.random() * 999), text: txt, done: false });
      onSave();
      render(mount, opts);
    });

    mount.querySelectorAll('[data-sp-chk]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const t = plan.tasks.find((x) => x.id === cb.dataset.spChk);
        if (t) { t.done = cb.checked; onSave(); render(mount, opts); }
      });
    });

    mount.querySelectorAll('[data-sp-del]').forEach((b) => {
      b.addEventListener('click', () => {
        plan.tasks = plan.tasks.filter((x) => x.id !== b.dataset.spDel);
        onSave();
        render(mount, opts);
      });
    });

    const clrBtn = mount.querySelector('#spClearTasks');
    if (clrBtn) {
      clrBtn.addEventListener('click', () => {
        const doneCount = plan.tasks.filter((t) => t.done).length;
        if (!doneCount) { onToast('No completed tasks to clear.', 'info'); return; }
        if (typeof window.confirm === 'function' && !window.confirm(`Clear ${doneCount} completed task(s)?`)) return;
        plan.tasks = plan.tasks.filter((t) => !t.done);
        onSave();
        onToast(`Cleared ${doneCount} completed task(s).`, 'info');
        render(mount, opts);
      });
    }
  }

  return { defaultPlan, sanitizePlan, getWeekBounds, computeWeeklyProgress, render };
})();
