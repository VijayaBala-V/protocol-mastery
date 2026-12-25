'use strict';
/**
 * PM.DailyChallenge — Curated Daily Engineering Challenge (Platform Enhancement #5)
 *
 * Features:
 *   - 12 hand-curated, mathematically verified exercises (zero fabricated answers)
 *   - Deterministic date-seeded daily challenge selection (YYYY-MM-DD)
 *   - Difficulty badges, progressive hints, exact numeric/MCQ validation
 *   - Transparent scoring (points by difficulty, minor hint penalty) & daily streak
 *   - Additive IndexedDB history (state.labProgress.dailyHistory, max 365 entries)
 *   - Also lets learners browse & practice any curated exercise in the pool
 *
 * Zero external libraries, zero background timers, safe PM.Sec.esc() rendering.
 */
window.PM = window.PM || {};

PM.DailyChallenge = (function () {
  const S = PM.Sec;
  const MAX_HISTORY = 365;
  const DIFF_POINTS = { BEGINNER: 10, INTERMEDIATE: 20, ADVANCED: 30, EXPERT: 40 };

  const CHALLENGES = [
    {
      id: 'dc_axi_burst_bytes',
      title: 'AXI4 INCR Burst Byte Count',
      topic: 'AMBA AXI4',
      difficulty: 'BEGINNER',
      type: 'numeric',
      unit: 'bytes',
      prompt: 'An AXI4 write uses AWSIZE = 3\'b011 (8 bytes/beat) and AWLEN = 7. What is the total payload transferred in bytes?',
      hint: 'Beats = AWLEN + 1; bytes per beat = 2^AWSIZE.',
      answer: 64,
      tol: 0,
      solution: 'AWLEN = 7 means 7 + 1 = 8 beats. AWSIZE = 3\'b011 means 2^3 = 8 bytes/beat. Total = 8 × 8 = 64 bytes.'
    },
    {
      id: 'dc_setup_slack',
      title: 'Single-Cycle Setup Slack',
      topic: 'STA & Timing',
      difficulty: 'BEGINNER',
      type: 'numeric',
      unit: 'ns',
      prompt: 'Given T_clk = 4.0 ns, T_clk2q = 0.6 ns, T_comb = 2.8 ns, T_setup = 0.3 ns, and T_skew = +0.1 ns (capture clock delayed relative to launch), compute setup slack in ns.',
      hint: 'Slack = Required - Arrival = (T_clk + T_skew - T_setup) - (T_clk2q + T_comb).',
      answer: 0.4,
      tol: 0.02,
      solution: 'Arrival = 0.6 + 2.8 = 3.4 ns. Required = 4.0 + 0.1 - 0.3 = 3.8 ns. Setup slack = 3.8 - 3.4 = +0.4 ns (meets timing).'
    },
    {
      id: 'dc_gray_encode',
      title: '4-Bit Binary to Gray Code',
      topic: 'Async FIFO / CDC',
      difficulty: 'BEGINNER',
      type: 'mcq',
      prompt: 'What is the 4-bit Gray-coded value for binary pointer 4\'b1011 (decimal 11)?',
      hint: 'Use g = b ^ (b >> 1).',
      options: ['4\'b1101', '4\'b1110', '4\'b1010', '4\'b0110'],
      correct: 1,
      solution: 'b = 1011, b >> 1 = 0101. Bitwise XOR: 1011 ^ 0101 = 1110 (4\'b1110). Adjacent decimal values differ by exactly 1 bit in Gray code.'
    },
    {
      id: 'dc_apb_cycles',
      title: 'APB4 Wait-State Cycle Budget',
      topic: 'AMBA APB',
      difficulty: 'BEGINNER',
      type: 'numeric',
      unit: 'cycles',
      prompt: 'A master runs 4 back-to-back APB4 writes. Each transfer takes 1 SETUP cycle, 1 ACCESS wait cycle (PREADY=0), and 1 completing ACCESS cycle (PREADY=1). How many total clock cycles are required?',
      hint: 'Count cycles per transfer, then multiply by 4 (no idle cycles between back-to-back transfers).',
      answer: 12,
      tol: 0,
      solution: 'Each transfer takes 1 (SETUP) + 1 (wait) + 1 (complete) = 3 cycles. Four back-to-back transfers take 4 × 3 = 12 cycles.'
    },
    {
      id: 'dc_fifo_depth',
      title: 'Minimum Synchronous Burst FIFO Depth',
      topic: 'FIFO Design',
      difficulty: 'INTERMEDIATE',
      type: 'numeric',
      unit: 'words',
      prompt: 'A FIFO receives back-to-back bursts of 80 words at 200 MHz (1 word/cycle). The reader drains 1 word/cycle at 100 MHz continuously during the burst. What is the minimum FIFO depth (in words) to prevent overflow?',
      hint: 'Burst duration = B / f_write. Subtract words drained during that same burst window.',
      answer: 40,
      tol: 0.5,
      solution: 'Burst duration = 80 / 200 MHz = 400 ns. Words read during 400 ns = 400 ns × 100 MHz = 40 words. Minimum depth = 80 - 40 = 40 words.'
    },
    {
      id: 'dc_axi_4kb_cross',
      title: 'AXI4 4 KB Boundary Legality Check',
      topic: 'AMBA AXI4',
      difficulty: 'INTERMEDIATE',
      type: 'mcq',
      prompt: 'An AXI4 INCR burst starts at address 0x0000_0FF0 with AWLEN = 3 (4 beats) and AWSIZE = 3\'b011 (8 bytes/beat). Is this burst legal?',
      hint: 'Compute the ending byte address and check whether it stays below 0x1000.',
      options: [
        'Legal — total transfer size is only 32 bytes.',
        'Illegal — beats 2 and 3 cross into 0x1000..0x100F, violating the AXI4 4 KB boundary rule.',
        'Legal — only WRAP bursts are restricted by 4 KB boundaries.',
        'Illegal — AWSIZE = 3\'b011 is not allowed for INCR bursts.'
      ],
      correct: 1,
      solution: 'Beat addresses: 0x0FF0 (8B), 0x0FF8 (8B), 0x1000 (8B), 0x1008 (8B). Because the single burst spans across 0x1000, it violates the AXI4 4 KB boundary rule and must be split into two 2-beat bursts.'
    },
    {
      id: 'dc_hold_slack',
      title: 'Fast-Path Hold Slack',
      topic: 'STA & Timing',
      difficulty: 'INTERMEDIATE',
      type: 'numeric',
      unit: 'ns',
      prompt: 'Given T_clk2q_min = 0.25 ns, T_comb_min = 0.15 ns, T_hold = 0.20 ns, and T_skew = +0.10 ns (capture clock delayed relative to launch), calculate hold slack in ns.',
      hint: 'Hold slack = (T_clk2q_min + T_comb_min) - (T_hold + T_skew).',
      answer: 0.1,
      tol: 0.01,
      solution: 'Fast arrival = 0.25 + 0.15 = 0.40 ns. Hold required = 0.20 + 0.10 = 0.30 ns. Hold slack = 0.40 - 0.30 = +0.10 ns (passes, though tight margin!).'
    },
    {
      id: 'dc_async_fifo_ptr',
      title: 'Gray-Code Async FIFO Full Check',
      topic: 'Async FIFO / CDC',
      difficulty: 'INTERMEDIATE',
      type: 'mcq',
      prompt: 'A depth-16 asynchronous FIFO (ADDR_W = 4) uses 5-bit Gray-coded pointers `wgray[4:0]` and `rgray[4:0]`. Which condition correctly detects FULL?',
      hint: 'Unlike binary pointers (only top MSB inverted), how many MSBs invert in reflected Gray code on wrap-around?',
      options: [
        'wgray[4] != rgray[4] && wgray[3:0] == rgray[3:0]',
        'wgray[4:3] == ~rgray[4:3] && wgray[2:0] == rgray[2:0]',
        'wgray == rgray',
        'wgray[4:2] == ~rgray[4:2] && wgray[1:0] == rgray[1:0]'
      ],
      correct: 1,
      solution: 'In reflected Gray code, wrapping halfway around the 2^(N+1) ring inverts BOTH top MSBs (bits [4:3]) while leaving the remaining lower bits [2:0] identical: wgray[4:3] == ~rgray[4:3] && wgray[2:0] == rgray[2:0].'
    },
    {
      id: 'dc_fmax_mhz',
      title: 'Maximum Clock Frequency (Fmax)',
      topic: 'STA & Timing',
      difficulty: 'INTERMEDIATE',
      type: 'numeric',
      unit: 'MHz',
      prompt: 'A synchronous block has critical path T_clk2q = 0.4 ns, T_comb = 1.4 ns, and T_setup = 0.2 ns (assume zero skew and uncertainty). What is Fmax in MHz?',
      hint: 'T_min = T_clk2q + T_comb + T_setup; Fmax (MHz) = 1000 / T_min (ns).',
      answer: 500,
      tol: 1,
      solution: 'T_min = 0.4 + 1.4 + 0.2 = 2.0 ns. Fmax = 1 / 2.0 ns = 500 MHz.'
    },
    {
      id: 'dc_axi_wrap_addr',
      title: 'AXI4 WRAP Burst Next Address',
      topic: 'AMBA AXI4',
      difficulty: 'ADVANCED',
      type: 'mcq',
      prompt: 'An AXI4 WRAP burst has AWLEN = 3 (4 beats), AWSIZE = 3\'b010 (4 bytes/beat), and start address AWADDR = 0x100C. What is the address of beat 1 (the second beat)?',
      hint: 'Wrap window size = beats × bytes_per_beat = 16 bytes aligned to 0x1000..0x100F.',
      options: ['0x1010', '0x1000', '0x1008', '0x1004'],
      correct: 1,
      solution: 'The wrap boundary is 4 × 4 = 16 bytes (`0x1000..0x100F`). Beat 0 is `0x100C`; incrementing by 4 reaches `0x1010` which wraps immediately to the start of the window: `0x1000` (followed by `0x1004` and `0x1008`).'
    },
    {
      id: 'dc_signed_expr',
      title: 'Mixed Signed/Unsigned Evaluation Trap',
      topic: 'SystemVerilog RTL',
      difficulty: 'ADVANCED',
      type: 'mcq',
      prompt: 'Given `logic signed [7:0] a = -8\'sd5; logic [3:0] b = 4\'d3; logic signed [8:0] sum = a + b;`, what decimal value is stored in `sum` (no `$signed` cast)?',
      hint: 'In SystemVerilog, mixing one signed and one unsigned operand turns the entire expression unsigned.',
      options: ['-2', '+2', '254', '-254'],
      correct: 2,
      solution: 'Because `b` is unsigned, `a + b` evaluates unsigned at width max(8, 4, 9) = 9 bits. `a` (-5 = 8\'hFB = 251) is zero-extended to `9\'d251`, giving `251 + 3 = 254` instead of `-2`! Fix with `$signed({1\'b0, b})`.'
    },
    {
      id: 'dc_cdc_2ff_pulse',
      title: 'Fast-to-Slow Pulse CDC Failure',
      topic: 'CDC Sign-Off',
      difficulty: 'ADVANCED',
      type: 'mcq',
      prompt: 'A 200 MHz clock domain emits a 1-cycle-wide pulse (5 ns) directly into a 2-FF synchronizer clocked at 50 MHz (20 ns period). What is the primary failure mode?',
      hint: 'Compare the pulse width (5 ns) with the destination capture period (20 ns).',
      options: [
        'The pulse is doubled into 2 pulses on every transfer.',
        'The narrow pulse can assert and deassert completely between two 50 MHz rising edges, silently dropping the event — use a toggle-pulse or handshake synchronizer instead.',
        'A 2-FF synchronizer removes all pulse-width requirements.',
        'The slow clock violates setup time on the source flip-flop.'
      ],
      correct: 1,
      solution: 'A 2-FF synchronizer only handles metastability on a signal held stable for at least ~1.5–2 destination clock cycles. A 5 ns pulse in a 20 ns capture domain can be completely missed; convert it to a level toggle in the source domain (or use a req/ack handshake) before synchronizing.'
    }
  ];

  let viewMode = 'today'; // 'today' | 'id'
  let activeId = '';
  let pickedOpt = null;
  let numInput = '';
  let hintOpen = false;
  let feedback = null; // { ok, msg, points }

  function todayStr(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getDailyChallenge(dateKey) {
    const key = S.safeStr(dateKey, 16, todayStr());
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = ((hash * 31) + key.charCodeAt(i)) >>> 0;
    }
    return CHALLENGES[hash % CHALLENGES.length];
  }

  function gradeChallenge(ch, userVal, usedHint) {
    const basePts = DIFF_POINTS[ch.difficulty] || 10;
    const pts = usedHint ? Math.max(5, Math.floor(basePts * 0.8)) : basePts;
    if (ch.type === 'mcq') {
      const idx = Number(userVal);
      const ok = Number.isInteger(idx) && idx === ch.correct;
      return { ok, points: ok ? pts : 0, msg: ok ? `Correct! +${pts} pts${usedHint ? ' (hint used)' : ''}.` : 'Not quite — check the worked solution below.' };
    }
    const cleaned = String(userVal == null ? '' : userVal).replace(/[^0-9eE.+-]/g, '');
    const parsed = parseFloat(cleaned);
    if (!Number.isFinite(parsed)) {
      return { ok: false, points: 0, msg: 'Enter a valid numeric value.' };
    }
    const tol = Math.max(0, Number(ch.tol) || 0);
    const ok = Math.abs(parsed - ch.answer) <= tol + 1e-9;
    return {
      ok,
      points: ok ? pts : 0,
      msg: ok ? `Exact match! +${pts} pts${usedHint ? ' (hint used)' : ''}.` : `Expected ${ch.answer} ${ch.unit || ''} (±${tol}). See derivation below.`
    };
  }

  function computeStats(history, refDateStr) {
    const hist = Array.isArray(history) ? history : [];
    const totalPoints = hist.reduce((sum, h) => sum + (Number(h.points) || 0), 0);
    const correctCount = hist.filter((h) => h.correct).length;
    const solvedDates = new Set(hist.filter((h) => h.correct && h.date).map((h) => h.date));
    let streak = 0;
    const base = refDateStr ? new Date(refDateStr + 'T12:00:00') : new Date();
    // Count consecutive days ending today (or yesterday if today not yet solved)
    let cursor = new Date(base.getTime());
    if (!solvedDates.has(todayStr(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (solvedDates.has(todayStr(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    const todayKey = refDateStr || todayStr();
    const todayDone = hist.some((h) => h.date === todayKey && h.correct);
    return {
      totalPoints,
      correctCount,
      attempts: hist.length,
      accuracyPct: hist.length ? Math.round((correctCount / hist.length) * 100) : 0,
      streak,
      todayDone
    };
  }

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    if (!Array.isArray(labState.dailyHistory)) labState.dailyHistory = [];

    const today = todayStr();
    const daily = getDailyChallenge(today);
    const ch = (viewMode === 'id' && CHALLENGES.find((c) => c.id === activeId)) || daily;
    const isToday = ch.id === daily.id;
    const stats = computeStats(labState.dailyHistory, today);
    const alreadySolved = labState.dailyHistory.some((h) => h.date === today && h.challengeId === ch.id && h.correct);
    const recentHist = labState.dailyHistory.slice(0, 12);

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-amber">Daily Challenge</span>
              <span class="badge badge-neutral mono">${S.esc(today)}</span>
            </div>
            <h1 class="page-title" style="margin:2px 0 4px;font-size:1.3rem">Curated Daily Engineering Exercise</h1>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Hand-verified RTL, AXI4, FIFO, CDC &amp; STA exercises with deterministic daily selection, hints, scoring, and local history.</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm ${isToday ? 'btn-primary' : ''}" id="dcTodayBtn">Today's Challenge</button>
          </div>
        </div>

        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Today</div><div class="iv-kpi-val" style="color:${stats.todayDone ? 'var(--emerald)' : 'var(--amber)'}">${stats.todayDone ? 'Solved' : 'Pending'}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Daily Streak</div><div class="iv-kpi-val" style="color:var(--primary)">${stats.streak}d</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Total Score</div><div class="iv-kpi-val" style="color:var(--violet)">${stats.totalPoints}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Accuracy</div><div class="iv-kpi-val" style="color:var(--emerald)">${stats.attempts ? stats.accuracyPct + '%' : '—'}</div></div>
        </div>

        <div class="rev-list" role="tablist" aria-label="Browse curated challenges">
          ${CHALLENGES.map((item) => {
            const solvedEver = labState.dailyHistory.some((h) => h.challengeId === item.id && h.correct);
            return `<button type="button" class="eng-lab-pill ${item.id === ch.id ? 'active' : ''}" data-dc-pick="${S.esc(item.id)}">${item.id === daily.id ? '★ ' : ''}${solvedEver ? '✓ ' : ''}${S.esc(item.title)}</button>`;
          }).join('')}
        </div>

        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                ${isToday ? '<span class="badge badge-amber">Today\'s Pick</span>' : '<span class="badge badge-neutral">Practice Mode</span>'}
                <span class="badge badge-primary">${S.esc(ch.topic)}</span>
                <span class="badge badge-neutral">${S.esc(ch.difficulty)} · ${DIFF_POINTS[ch.difficulty] || 10} pts</span>
                ${alreadySolved ? '<span class="badge badge-emerald">Logged Today</span>' : ''}
              </div>
              <h2 style="margin:0;font-size:1.06rem">${S.esc(ch.title)}</h2>
            </div>
            <button type="button" class="btn btn-sm" id="dcHintBtn">${hintOpen ? 'Hide Hint' : 'Show Hint (−20% pts)'}</button>
          </div>

          <p style="margin:0;font-size:0.9rem;line-height:1.55">${S.esc(ch.prompt)}</p>

          ${hintOpen ? `<div class="rev-hint"><strong>Hint:</strong> ${S.esc(ch.hint)}</div>` : ''}

          ${ch.type === 'mcq' ? `
            <div style="display:flex;flex-direction:column;gap:8px">
              ${ch.options.map((opt, idx) => {
                let cls = 'eng-mcq-opt';
                if (feedback) {
                  if (idx === ch.correct) cls += ' correct';
                  else if (idx === pickedOpt) cls += ' wrong';
                } else if (idx === pickedOpt) {
                  cls += ' rev-opt-picked';
                }
                return `<button type="button" class="${cls}" data-dc-opt="${idx}"><strong>${String.fromCharCode(65 + idx)}.</strong> ${S.esc(opt)}</button>`;
              }).join('')}
            </div>
          ` : `
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <input class="input mono" id="dcNumInput" type="text" inputmode="decimal" maxlength="32" placeholder="Enter numeric answer (${S.esc(ch.unit || '')})" value="${S.esc(numInput)}" style="max-width:240px" />
              <span class="badge badge-neutral mono">${S.esc(ch.unit || '')}</span>
            </div>
          `}

          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="dcSubmitBtn">Check Answer</button>
            <button type="button" class="btn btn-sm" id="dcResetBtn">Reset</button>
          </div>

          ${feedback ? `
            <div class="panel" style="padding:12px 14px;background:var(--surface);border-left:4px solid ${feedback.ok ? 'var(--emerald)' : 'var(--rose)'}">
              <div style="font-weight:700;font-size:0.88rem;margin-bottom:4px;color:${feedback.ok ? 'var(--emerald)' : 'var(--rose)'}">${S.esc(feedback.msg)}</div>
              <div style="font-size:0.85rem;color:var(--text-2);line-height:1.5"><strong>Worked Solution:</strong> ${S.esc(ch.solution)}</div>
            </div>
          ` : ''}
        </div>

        <div class="panel" style="padding:14px;background:var(--surface-2)">
          <div style="font-weight:700;font-size:0.92rem;margin-bottom:8px">Recent Challenge History (${labState.dailyHistory.length})</div>
          ${recentHist.length === 0
            ? '<p style="margin:0;color:var(--text-2);font-size:0.85rem">No attempts logged yet. Solve today\'s challenge above to start your streak!</p>'
            : `<div class="data-table-wrap">
                <table class="data-table">
                  <thead><tr><th>Date</th><th>Challenge</th><th>Difficulty</th><th>Result</th><th>Points</th></tr></thead>
                  <tbody>
                    ${recentHist.map((h) => `
                      <tr>
                        <td class="mono" style="font-size:0.78rem">${S.esc(h.date)}</td>
                        <td>${S.esc(h.title)}</td>
                        <td><span class="badge badge-neutral">${S.esc(h.difficulty)}</span></td>
                        <td><span class="badge ${h.correct ? 'badge-emerald' : 'badge-rose'}">${h.correct ? 'PASS' : 'MISS'}</span></td>
                        <td class="mono">+${Number(h.points) || 0}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>`}
        </div>
      </div>
    `;

    mount.querySelector('#dcTodayBtn').addEventListener('click', () => {
      viewMode = 'today';
      activeId = daily.id;
      pickedOpt = null; numInput = ''; hintOpen = false; feedback = null;
      render(mount, opts);
    });
    mount.querySelectorAll('[data-dc-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        viewMode = 'id';
        activeId = b.dataset.dcPick;
        pickedOpt = null; numInput = ''; hintOpen = false; feedback = null;
        render(mount, opts);
      });
    });
    mount.querySelector('#dcHintBtn').addEventListener('click', () => {
      const inp = mount.querySelector('#dcNumInput');
      if (inp) numInput = inp.value;
      hintOpen = !hintOpen;
      render(mount, opts);
    });
    mount.querySelectorAll('[data-dc-opt]').forEach((b) => {
      b.addEventListener('click', () => {
        if (feedback) return;
        pickedOpt = Number(b.dataset.dcOpt);
        render(mount, opts);
      });
    });
    mount.querySelector('#dcResetBtn').addEventListener('click', () => {
      pickedOpt = null; numInput = ''; feedback = null;
      render(mount, opts);
    });
    mount.querySelector('#dcSubmitBtn').addEventListener('click', () => {
      const inp = mount.querySelector('#dcNumInput');
      if (inp) numInput = inp.value;
      const val = ch.type === 'mcq' ? pickedOpt : numInput;
      if (ch.type === 'mcq' && val === null) {
        feedback = { ok: false, points: 0, msg: 'Select an option first.' };
        render(mount, opts);
        return;
      }
      const res = gradeChallenge(ch, val, hintOpen);
      feedback = res;
      // Record history (avoid duplicate points for same date + challengeId once already solved)
      const prevIdx = labState.dailyHistory.findIndex((h) => h.date === today && h.challengeId === ch.id);
      if (prevIdx >= 0) {
        if (!labState.dailyHistory[prevIdx].correct && res.ok) {
          labState.dailyHistory[prevIdx].correct = true;
          labState.dailyHistory[prevIdx].points = res.points;
          labState.dailyHistory[prevIdx].usedHint = hintOpen;
          labState.dailyHistory[prevIdx].completedAt = Date.now();
          onSave();
        }
      } else {
        labState.dailyHistory.unshift({
          date: today,
          challengeId: ch.id,
          title: ch.title,
          difficulty: ch.difficulty,
          correct: res.ok,
          points: res.points,
          usedHint: hintOpen,
          completedAt: Date.now()
        });
        if (labState.dailyHistory.length > MAX_HISTORY) labState.dailyHistory.length = MAX_HISTORY;
        onSave();
      }
      render(mount, opts);
    });
  }

  return { CHALLENGES, todayStr, getDailyChallenge, gradeChallenge, computeStats, render };
})();
