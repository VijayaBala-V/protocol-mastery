#!/usr/bin/env python3
"""
Protocol Mastery — Lossless Backup, Modular Split & Security Upgrade Script

1. Creates a timestamped backup of ~/protocol-mastery/index.html BEFORE any edit.
2. Splits legacy single-file index.html into css/styles.css, js/*.js, and data/*.js
   using exact marker verification (aborts cleanly if any marker is missing).
3. Applies Phase 2-3 security hardening and wires the v4 modular views
   (Engineering Labs, Bug Hunter & Lint, My Roadmap, Skill Analytics Dashboard).
4. Writes the new strict-CSP modular index.html shell.

Usage:
  python3 scripts/split_and_upgrade.py
"""
import datetime
import pathlib
import re
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "index.html"


def find_line_idx(lines, needle, start=0):
    for i in range(start, len(lines)):
        if needle in lines[i]:
            return i
    raise RuntimeError(f"Marker not found: {needle!r} (from line {start + 1})")


def write_text(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    print(f"  wrote {path.relative_to(ROOT)} ({len(text.splitlines())} lines)")


def main():
    if not SRC.exists():
        print(f"ERROR: {SRC} not found", file=sys.stderr)
        sys.exit(1)

    raw = SRC.read_text(encoding="utf-8")
    if "js/security.js" in raw and len(raw.splitlines()) < 600:
        print("index.html appears already modularized. Aborting to avoid overwriting.")
        sys.exit(0)

    # 1. Verified backup BEFORE modifying anything
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    backup_dir = ROOT.parent / f"{ROOT.name}.bak-{stamp}"
    shutil.copytree(ROOT, backup_dir)
    print(f"Backup created: {backup_dir}")

    lines = raw.splitlines(keepends=True)

    # 2. Verify exact structural markers
    i_style_open = find_line_idx(lines, "<style>")
    i_style_close = find_line_idx(lines, "</style>", i_style_open)
    i_body_open = find_line_idx(lines, "<body>", i_style_close)
    i_script_open = find_line_idx(lines, "<script>", i_body_open)
    i_script_close = find_line_idx(lines, "</script>", i_script_open)

    i_qr = find_line_idx(lines, "PM.QR = (function () {", i_script_open)
    i_auth_hdr = find_line_idx(lines, "MODULE 1B: PM.Auth", i_qr)
    i_diag = find_line_idx(lines, "PM.Diagrams = (function () {", i_auth_hdr)
    i_wave_hdr = find_line_idx(lines, "MODULE 2B: PM.WaveSim", i_diag)
    i_wave = find_line_idx(lines, "PM.WaveSim = (function () {", i_wave_hdr)
    i_cdc_hdr = find_line_idx(lines, "MODULE 2C: PM.CdcLab", i_wave)
    i_cdc = find_line_idx(lines, "PM.CdcLab = (function () {", i_cdc_hdr)
    i_vlog_hdr = find_line_idx(lines, "MODULE 2D: PM.VlogLab", i_cdc)
    i_vlog = find_line_idx(lines, "PM.VlogLab = (function () {", i_vlog_hdr)
    i_cnt_hdr = find_line_idx(lines, "MODULE 3: PM.Content", i_vlog)
    i_cnt = find_line_idx(lines, "PM.Content = (function () {", i_cnt_hdr)
    i_q_hdr = find_line_idx(lines, "MODULE 4: PM.Questions", i_cnt)
    i_q = find_line_idx(lines, "PM.Questions = (function () {", i_q_hdr)
    i_quiz_hdr = find_line_idx(lines, "MODULE 5: PM.Quiz", i_q)
    i_quiz = find_line_idx(lines, "PM.Quiz = (function () {", i_quiz_hdr)
    i_ui_hdr = find_line_idx(lines, "MODULE 6: PM.UI", i_quiz)
    i_ui = find_line_idx(lines, "PM.UI = (function () {", i_ui_hdr)

    # 3. Extract existing modules losslessly
    hdr_js = "window.PM = window.PM || {};\n"
    write_text(ROOT / "css" / "styles.css", "".join(lines[i_style_open + 1:i_style_close]))
    write_text(ROOT / "js" / "qr.js", hdr_js + "".join(lines[i_qr:i_auth_hdr - 1]))
    write_text(ROOT / "js" / "diagrams.js", hdr_js + "".join(lines[i_diag:i_wave_hdr - 1]))
    write_text(ROOT / "js" / "wavesim.js", hdr_js + "".join(lines[i_wave:i_cdc_hdr - 1]))
    write_text(ROOT / "js" / "cdclab.js", hdr_js + "".join(lines[i_cdc:i_vlog_hdr - 1]))
    write_text(ROOT / "js" / "vloglab.js", hdr_js + "".join(lines[i_vlog:i_cnt_hdr - 1]))

    content_js = hdr_js + "".join(lines[i_cnt:i_q_hdr - 1])
    # Fix line 9292 broken HTML tag in Vim lesson
    content_js = content_js.replace(r":%s/\<clk\>/clk_a/g", r":%s/\&lt;clk\&gt;/clk_a/g")
    content_js = content_js.replace(r":%s/\\<clk\\>/clk_a/g", r":%s/\\&lt;clk\\&gt;/clk_a/g")
    write_text(ROOT / "data" / "content.js", content_js)

    write_text(ROOT / "data" / "questions.js", hdr_js + "".join(lines[i_q:i_quiz_hdr - 1]))
    write_text(ROOT / "js" / "quiz.js", hdr_js + "".join(lines[i_quiz:i_ui_hdr - 1]))

    # 4. Extract and harden js/ui.js
    ui_js = hdr_js + "".join(lines[i_ui:i_script_close])

    replacements = [
        # CSS.escape on dynamic selectors (M-03)
        (
            'document.querySelector(`[data-section-id="${secId}"]`)',
            'document.querySelector(`[data-section-id="${PM.Sec.cssEsc(secId)}"]`)',
        ),
        (
            'document.querySelector(`.outline-item[data-outline-sec="${secId}"]`)',
            'document.querySelector(`.outline-item[data-outline-sec="${PM.Sec.cssEsc(secId)}"]`)',
        ),
        # Numeric XSS sink hardening (H-01..H-04)
        ('Score ${c.scorePct}%', 'Score ${PM.Sec.clampPct(c.scorePct)}%'),
        ('style="color:#059669">${certRec.scorePct}%</div>', 'style="color:#059669">${PM.Sec.clampPct(certRec.scorePct)}%</div>'),
        ('id="readerChapterPct">${cp.readingPct}%</span>', 'id="readerChapterPct">${PM.Sec.clampPct(cp.readingPct)}%</span>'),
        ('id="readerChapterProg" style="width:${cp.readingPct}%"', 'id="readerChapterProg" style="width:${PM.Sec.clampPct(cp.readingPct)}%"'),
        ('id="readerMaxScrollPct">${cp.maxScrollPct || 0}%</span>', 'id="readerMaxScrollPct">${PM.Sec.clampPct(cp.maxScrollPct)}%</span>'),
        ('(${cp.maxScrollPct || cp.readingPct}% deepest scroll)', '(${PM.Sec.clampPct(cp.maxScrollPct || cp.readingPct)}% deepest scroll)'),
        ('<td class="mono">${a.pct}%</td>', '<td class="mono">${PM.Sec.clampPct(a.pct)}%</td>'),
        ('<td class="mono">#${f.attemptNum || 1}</td>', '<td class="mono">#${PM.Sec.clampInt(f.attemptNum, 1, 10000, 1)}</td>'),
        ('<td class="mono">${f.score}/${f.total} (${f.pct}%)</td>', '<td class="mono">${PM.Sec.clampInt(f.score, 0, 500, 0)}/${PM.Sec.clampInt(f.total, 1, 500, 1)} (${PM.Sec.clampPct(f.pct)}%)</td>'),
        ('<td class="mono">${a.score}/${a.total} (${a.pct}%)</td>', '<td class="mono">${PM.Sec.clampInt(a.score, 0, 500, 0)}/${PM.Sec.clampInt(a.total, 1, 500, 1)} (${PM.Sec.clampPct(a.pct)}%)</td>'),
        ('>${r.pct}%</div>', '>${PM.Sec.clampPct(r.pct)}%</div>'),
        ('>${r.score}/${r.total}</div>', '>${PM.Sec.clampInt(r.score, 0, 500, 0)}/${PM.Sec.clampInt(r.total, 1, 500, 1)}</div>'),
        ("badge-diff-${esc(d.difficultyLevel || 'INTERMEDIATE')}", "badge-diff-${PM.Sec.safeDifficulty(d.difficultyLevel)}"),
        ("badge-diff-${esc(q.difficultyLevel || 'INTERMEDIATE')}", "badge-diff-${PM.Sec.safeDifficulty(q.difficultyLevel)}"),
        ("badge-diff-${esc(sq.difficultyLevel || 'INTERMEDIATE')}", "badge-diff-${PM.Sec.safeDifficulty(sq.difficultyLevel)}"),
        # Standalone certificate HTML export CSP + </style neutralization (H-01, M-01, M-03)
        (
            "const cssText = (document.querySelector('style') && document.querySelector('style').textContent) || '';",
            "const cssText = PM.Sec.sanitizeStyleText(Array.from(document.querySelectorAll('style')).map((s) => s.textContent || '').join('\\n'));",
        ),
        (
            '<meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>Certificate — ',
            '<meta name="viewport" content="width=device-width,initial-scale=1.0"/><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src \'none\'; base-uri \'none\'; form-action \'none\';"/><title>Certificate — ',
        ),
        # JSON import file size limit + fromImport flag (M-02)
        (
            "if (!file) return;\n        const reader = new FileReader();",
            "if (!file) return;\n        const fChk = PM.Sec.validateImportFile(file);\n        if (!fChk.ok) { toast(fChk.reason, 'error'); e.target.value = ''; return; }\n        const reader = new FileReader();",
        ),
        (
            "state = DB.mergeWithDefaults(parsed);",
            "state = DB.mergeWithDefaults(parsed, { fromImport: true });",
        ),
        # Sanitized error toast (M-05)
        (
            "if (ev && ev.message) toast('Unexpected error: ' + ev.message, 'error');",
            "if (ev && ev.message) toast(PM.Sec.safeErrorMsg(ev.message, 'Unexpected runtime error.'), 'error');",
        ),
        (
            "const msg = ev && ev.reason && ev.reason.message ? ev.reason.message : 'Unexpected async error';",
            "const msg = PM.Sec.safeErrorMsg(ev && ev.reason, 'Unexpected async error.');",
        ),
        # Upgrade password hash transparently on unlock + lock-screen DOM hiding (M-04)
        (
            "const ok = await Auth.verify(unlockInput.value, p);\n        if (!ok) {",
            "const vRes = await Auth.verifyAndUpgrade(unlockInput.value, p);\n        if (!vRes.ok) {",
        ),
        (
            "finishUnlock('Password');",
            "if (vRes.upgraded) { p.salt = vRes.salt; p.passwordHash = vRes.passwordHash; saveState(); }\n        finishUnlock('Password');",
        ),
        (
            "state.sessionLocked = false;\n        saveState();\n        closeModal();",
            "state.sessionLocked = false;\n        document.body.classList.remove('pm-locked');\n        saveState();\n        closeModal();",
        ),
        (
            "pauseTimer();\n      pauseWaveSim();\n      openModal({",
            "document.body.classList.add('pm-locked');\n      pauseTimer();\n      pauseWaveSim();\n      openModal({",
        ),
        # Register new modular views in switchView / VALID_VIEWS
        (
            "settings: 'Settings & Data Management'",
            "labs: 'Engineering Labs',\n        bughunt: 'Bug Hunter & Lint',\n        roadmap: 'Personalized Roadmap',\n        settings: 'Settings & Data Management'",
        ),
        (
            "if (view === 'settings') renderSettingsView();",
            "if (view === 'labs') renderLabsView();\n      if (view === 'bughunt') renderBugHuntView();\n      if (view === 'roadmap') renderRoadmapView();\n      if (view === 'settings') renderSettingsView();",
        ),
        (
            "const VALID_VIEWS = new Set(['dashboard', 'library', 'reader', 'assessment', 'interview', 'progress', 'bookmarks', 'settings']);",
            "const VALID_VIEWS = PM.Sec.VALID_VIEWS;",
        ),
    ]

    applied = 0
    for old, new in replacements:
        if old in ui_js:
            ui_js = ui_js.replace(old, new)
            applied += 1
    print(f"  applied {applied}/{len(replacements)} surgical hardening patches to js/ui.js")

    # Inject new view renderers + Skill Analytics dashboard hook right before init()
    new_views_code = r"""
    // ----------------------------------------------------------------------
    // v4 Modular Views: Engineering Labs, Bug Hunter & Lint, Roadmap
    // ----------------------------------------------------------------------
    let labsActiveTab = 'axi';
    function renderLabsView() {
      const el = document.getElementById('view-labs');
      if (!el) return;
      el.innerHTML = `
        <div class="page-head">
          <div>
            <h1 class="page-title">Engineering Labs</h1>
            <p class="page-sub">Interactive protocol visualizers, behavioral RTL playground, memory pointers, and FSM designer. All run offline in JavaScript.</p>
          </div>
        </div>
        <div class="cdclab-tabs" style="margin-bottom:14px">
          <button type="button" class="cdclab-tab ${labsActiveTab === 'axi' ? 'active' : ''}" data-lt="axi">AXI4 Builder</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'wave' ? 'active' : ''}" data-lt="wave">AXI4 Waveform</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'cdc' ? 'active' : ''}" data-lt="cdc">CDC Visual Lab</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'mem' ? 'active' : ''}" data-lt="mem">FIFO &amp; RAM</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'pg' ? 'active' : ''}" data-lt="pg">RTL Playground</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'fsm' ? 'active' : ''}" data-lt="fsm">FSM Designer</button>
        </div>
        <div id="labsMount"></div>
      `;
      el.querySelectorAll('[data-lt]').forEach((b) => {
        b.addEventListener('click', () => { labsActiveTab = b.dataset.lt; renderLabsView(); });
      });
      const m = document.getElementById('labsMount');
      if (labsActiveTab === 'axi' && PM.AxiLab) PM.AxiLab.render(m);
      else if (labsActiveTab === 'wave') renderWaveSim(m);
      else if (labsActiveTab === 'cdc') renderCdcLab(m);
      else if (labsActiveTab === 'mem' && PM.MemLab) PM.MemLab.render(m);
      else if (labsActiveTab === 'pg' && PM.Playground) PM.Playground.render(m, {
        initialPreset: (state.labProgress && state.labProgress.playgroundPreset) || 'dff_en',
        onPresetChange: (id) => { state.labProgress.playgroundPreset = id; saveState(); }
      });
      else if (labsActiveTab === 'fsm' && PM.FsmLab) PM.FsmLab.render(m, { onToast: toast });
    }

    let bhActiveTab = 'hunt';
    function renderBugHuntView() {
      const el = document.getElementById('view-bughunt');
      if (!el) return;
      el.innerHTML = `
        <div class="page-head">
          <div>
            <h1 class="page-title">Bug Hunter &amp; Lint Lab</h1>
            <p class="page-sub">Practice spotting RTL/CDC/STA bugs, sign-off triage, and heuristic coding hygiene checks.</p>
          </div>
        </div>
        <div class="cdclab-tabs" style="margin-bottom:14px">
          <button type="button" class="cdclab-tab ${bhActiveTab === 'hunt' ? 'active' : ''}" data-bht="hunt">Bug Hunter &amp; CDC Triage</button>
          <button type="button" class="cdclab-tab ${bhActiveTab === 'lint' ? 'active' : ''}" data-bht="lint">Heuristic Lint Lab</button>
        </div>
        <div id="bhMount"></div>
      `;
      el.querySelectorAll('[data-bht]').forEach((b) => {
        b.addEventListener('click', () => { bhActiveTab = b.dataset.bht; renderBugHuntView(); });
      });
      const m = document.getElementById('bhMount');
      if (bhActiveTab === 'hunt' && PM.BugHunt) PM.BugHunt.render(m, { labState: state.labProgress, onSave: saveState });
      else if (bhActiveTab === 'lint' && PM.LintLab) PM.LintLab.render(m);
    }

    function renderRoadmapView() {
      const el = document.getElementById('view-roadmap');
      if (!el || !PM.Analytics) return;
      PM.Analytics.renderRoadmap(el, state, {
        onTrackChange: (trackId) => { state.roadmapTrack = trackId; saveState(); renderRoadmapView(); },
        onNavigate: (viewName) => switchView(viewName)
      });
    }
"""
    anchor_init = "    // ----------------------------------------------------------------------\n    // Boot & Global Events"
    if anchor_init in ui_js:
        ui_js = ui_js.replace(anchor_init, new_views_code + "\n" + anchor_init, 1)

    # Mount Skill Analytics Dashboard inside renderProgressView()
    prog_anchor = "document.getElementById('dlReportBtn').addEventListener('click', downloadProgressReport);"
    if prog_anchor in ui_js:
        ui_js = ui_js.replace(
            prog_anchor,
            "const skHost = document.createElement('div'); el.appendChild(skHost); if (PM.Analytics) PM.Analytics.renderSkillDashboard(skHost, state);\n      " + prog_anchor,
            1,
        )

    # Register cache-first same-origin SW only on HTTPS or localhost
    sw_anchor = "document.addEventListener('DOMContentLoaded', init);"
    if sw_anchor in ui_js:
        ui_js = ui_js.replace(
            sw_anchor,
            sw_anchor + "\n    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) { window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); }); }",
            1,
        )

    write_text(ROOT / "js" / "ui.js", ui_js)

    # 5. Build clean modular index.html body with 3 new sidebar buttons + view sections
    body_html = "".join(lines[i_body_open:i_script_open])
    nav_anchor = '<button class="nav-item" data-view="interview" type="button">'
    new_nav_btns = """<button class="nav-item" data-view="labs" type="button">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          <span>Engineering Labs</span>
        </button>
        <button class="nav-item" data-view="bughunt" type="button">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 9v4M12 17h.01"/><circle cx="12" cy="12" r="10"/></svg>
          <span>Bug Hunter &amp; Lint</span>
        </button>
        <button class="nav-item" data-view="roadmap" type="button">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>
          <span>My Roadmap</span>
        </button>
        """
    if nav_anchor in body_html:
        body_html = body_html.replace(nav_anchor, new_nav_btns + nav_anchor, 1)

    sec_anchor = '<section class="view" id="view-interview"></section>'
    if sec_anchor in body_html:
        body_html = body_html.replace(
            sec_anchor,
            sec_anchor + '\n        <section class="view" id="view-labs"></section>\n        <section class="view" id="view-bughunt"></section>\n        <section class="view" id="view-roadmap"></section>',
            1,
        )

    new_index = f"""<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="referrer" content="no-referrer" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; manifest-src 'self'; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none';" />
  <title>PROTOCOL MASTERY — Semiconductor Engineering Learning &amp; Practice Platform</title>
  <meta name="description" content="Offline-first semiconductor protocol, RTL, CDC, FIFO/RAM, FSM, and interview mastery platform with strict client-side security." />
  <link rel="manifest" href="manifest.json" />
  <link rel="stylesheet" href="css/styles.css" />
  <link rel="stylesheet" href="css/upgrades.css" />
</head>
{body_html.lstrip().removeprefix("<body>")}"""
    # Properly ensure single <body> tag and append classic scripts
    new_index = re.sub(r"</head>\s*", "</head>\n<body>\n", new_index, count=1)
    scripts = """
  <script src="js/namespace.js"></script>
  <script src="js/security.js"></script>
  <script src="js/db.js"></script>
  <script src="js/qr.js"></script>
  <script src="js/auth.js"></script>
  <script src="js/diagrams.js"></script>
  <script src="js/wavesim.js"></script>
  <script src="js/cdclab.js"></script>
  <script src="js/vloglab.js"></script>
  <script src="data/content.js"></script>
  <script src="data/questions.js"></script>
  <script src="js/quiz.js"></script>
  <script src="js/playground.js"></script>
  <script src="js/axi_lab.js"></script>
  <script src="js/fifo_ram_lab.js"></script>
  <script src="js/bughunt.js"></script>
  <script src="js/fsm_lab.js"></script>
  <script src="js/lint_lab.js"></script>
  <script src="js/analytics.js"></script>
  <script src="js/ui.js"></script>
</body>
</html>
"""
    write_text(ROOT / "index.html", new_index + scripts)
    print("\nDONE! Next: run syntax checks with:")
    print("  for f in js/*.js data/*.js sw.js; do node --check \"$f\" || exit 1; done")


if __name__ == "__main__":
    main()
