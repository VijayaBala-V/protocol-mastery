'use strict';
/**
 * PM.BackupRecovery — Offline Backup, Verification & Safe Recovery (#21)
 *
 * Features:
 *   - Versioned JSON backup export (protocol-mastery-backup-v2) with SHA-256
 *     integrity checksum (via Web Crypto when available) + record summary
 *   - Backup verification & preview before restoring (accepts both v2
 *     checksummed envelopes AND legacy raw v1 backups; rejects corrupted or
 *     prototype-polluted payloads)
 *   - Automatic pre-restore safety snapshot + journal flag detecting
 *     interrupted restores across browser reloads
 *   - Explicit user confirmation before any overwrite or snapshot discard
 *   - Strictly local & offline — never uploads data, never touches auth session
 */
window.PM = window.PM || {};

PM.BackupRecovery = (function () {
  const S = PM.Sec;
  const FORMAT_V2 = 'protocol-mastery-backup-v2';
  const SNAPSHOT_KEY = 'protocol_mastery_recovery_snapshot_v1';
  const JOURNAL_KEY = 'protocol_mastery_restore_journal_v1';

  let pendingVerify = null; // { ok, status, message, summary, data, filename }

  async function sha256Hex(text) {
    try {
      if (window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined') {
        const buf = new TextEncoder().encode(String(text));
        const dig = await window.crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(dig)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (err) {}
    return 'unavailable';
  }

  function hasDangerousKey(obj, depth) {
    if (depth > 8 || !obj || typeof obj !== 'object') return false;
    if (Array.isArray(obj)) {
      for (let i = 0; i < Math.min(obj.length, 50); i++) {
        if (hasDangerousKey(obj[i], depth + 1)) return true;
      }
      return false;
    }
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return true;
      if (hasDangerousKey(obj[k], depth + 1)) return true;
    }
    return false;
  }

  function summarizeState(data) {
    const d = S.isPlainObject(data) ? data : {};
    const prog = S.isPlainObject(d.progress) ? d.progress : {};
    const lp = S.isPlainObject(d.labProgress) ? d.labProgress : {};
    let lessonsDone = 0;
    S.safeKeys(prog).forEach((pid) => {
      const po = prog[pid];
      if (!S.isPlainObject(po)) return;
      S.safeKeys(po).forEach((cid) => { if (po[cid] && po[cid].completed) lessonsDone += 1; });
    });
    return {
      lessonsDone,
      protocols: S.safeKeys(prog).length,
      assessments: Array.isArray(d.assessments) ? d.assessments.length : 0,
      finalExams: Array.isArray(d.finalExams) ? d.finalExams.length : 0,
      certificates: Array.isArray(d.certificates) ? d.certificates.length : 0,
      notebookEntries: Array.isArray(lp.notebookEntries) ? lp.notebookEntries.length : 0,
      dailyHistory: Array.isArray(lp.dailyHistory) ? lp.dailyHistory.length : 0,
      revisionCards: S.isPlainObject(lp.revisionCards) ? S.safeKeys(lp.revisionCards).length : 0,
      studyHours: Math.round(((Number(d.totalStudySeconds) || 0) / 3600) * 10) / 10
    };
  }

  async function buildBackupBundle(state) {
    const safeData = PM.DB ? PM.DB.mergeWithDefaults(state) : state;
    const dataJson = JSON.stringify(safeData);
    const hash = await sha256Hex(dataJson);
    const meta = (PM.META) || { version: '4.48.0', storageSchemaVersion: 2, stateVersion: 4 };
    return {
      backupFormat: FORMAT_V2,
      appVersion: meta.version,
      schemaVersion: meta.storageSchemaVersion,
      stateVersion: meta.stateVersion,
      exportedAt: new Date().toISOString(),
      summary: summarizeState(safeData),
      sha256: hash,
      data: safeData
    };
  }

  async function verifyBackupPayload(rawText) {
    let parsed;
    try {
      parsed = JSON.parse(String(rawText || ''));
    } catch (err) {
      return { ok: false, status: 'INVALID', message: 'Malformed JSON — file could not be parsed.' };
    }
    if (!S.isPlainObject(parsed)) {
      return { ok: false, status: 'INVALID', message: 'Backup root must be a JSON object.' };
    }
    if (hasDangerousKey(parsed, 0)) {
      return { ok: false, status: 'INVALID', message: 'Rejected: payload contains forbidden prototype-pollution keys.' };
    }

    // Checksummed v2 envelope
    if (parsed.backupFormat === FORMAT_V2 && S.isPlainObject(parsed.data)) {
      const expected = typeof parsed.sha256 === 'string' ? parsed.sha256.trim().toLowerCase() : '';
      const computed = await sha256Hex(JSON.stringify(parsed.data));
      if (expected && expected !== 'unavailable' && computed !== 'unavailable' && expected !== computed) {
        return {
          ok: false,
          status: 'CORRUPTED',
          message: 'Integrity check FAILED (SHA-256 mismatch) — file was modified or truncated. Restore blocked.',
          summary: summarizeState(parsed.data)
        };
      }
      const clean = PM.DB ? PM.DB.mergeWithDefaults(parsed.data, { fromImport: true }) : parsed.data;
      return {
        ok: true,
        status: (expected && expected !== 'unavailable' && computed === expected) ? 'VERIFIED' : 'VALID_NO_HASH',
        message: (expected && expected !== 'unavailable' && computed === expected)
          ? `Verified v2 backup (SHA-256 OK, exported ${S.safeStr(parsed.exportedAt, 32, 'unknown')}).`
          : 'Valid v2 backup structure (Web Crypto SHA-256 unavailable in this browser context).',
        summary: summarizeState(clean),
        data: clean
      };
    }

    // Legacy raw v1 backup compatibility
    const recognized = ['profile', 'progress', 'assessments', 'finalExams', 'certificates', 'settings', 'activity', 'notes', 'bookmarks', 'labProgress'];
    if (!recognized.some((k) => k in parsed)) {
      return { ok: false, status: 'INVALID', message: 'Unrecognized JSON file — missing Protocol Mastery records.' };
    }
    const clean = PM.DB ? PM.DB.mergeWithDefaults(parsed, { fromImport: true }) : parsed;
    return {
      ok: true,
      status: 'LEGACY',
      message: 'Valid legacy backup (no SHA-256 checksum). Schema will be safely upgraded on restore.',
      summary: summarizeState(clean),
      data: clean
    };
  }

  function saveSnapshot(state, reason) {
    try {
      const snap = {
        savedAt: new Date().toISOString(),
        reason: S.safeStr(reason, 60, 'manual'),
        summary: summarizeState(state),
        data: state
      };
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snap));
      return { ok: true, snap };
    } catch (err) {
      return { ok: false, reason: 'Local storage full or blocked — export a JSON file instead.' };
    }
  }

  function loadSnapshot() {
    try {
      const raw = localStorage.getItem(SNAPSHOT_KEY);
      if (!raw) return null;
      const snap = JSON.parse(raw);
      if (!S.isPlainObject(snap) || !S.isPlainObject(snap.data)) return null;
      return snap;
    } catch (err) {
      return null;
    }
  }

  function clearSnapshot() {
    try { localStorage.removeItem(SNAPSHOT_KEY); } catch (err) {}
  }

  function setJournal(active, detail) {
    try {
      if (active) localStorage.setItem(JOURNAL_KEY, JSON.stringify({ startedAt: new Date().toISOString(), detail: S.safeStr(detail, 80, '') }));
      else localStorage.removeItem(JOURNAL_KEY);
    } catch (err) {}
  }

  function readJournal() {
    try {
      const raw = localStorage.getItem(JOURNAL_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function statusBadge(st) {
    if (st === 'VERIFIED') return 'badge-emerald';
    if (st === 'LEGACY' || st === 'VALID_NO_HASH') return 'badge-amber';
    return 'badge-rose';
  }

  function render(mount, opts) {
    if (!mount) return;
    const state = (opts && opts.state) || {};
    const onRestore = (opts && typeof opts.onRestore === 'function') ? opts.onRestore : async () => {};
    const onToast = (opts && typeof opts.onToast === 'function') ? opts.onToast : () => {};
    const confirmFn = (opts && typeof opts.confirmFn === 'function') ? opts.confirmFn : (title, msg, okLbl, cb) => {
      if (typeof window.confirm !== 'function' || window.confirm(`${title}\n\n${msg}`)) cb();
    };

    const curSum = summarizeState(state);
    const snap = loadSnapshot();
    const journal = readJournal();

    mount.innerHTML = `
      <div class="panel" style="margin-top:16px;display:flex;flex-direction:column;gap:12px">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-emerald">Feature #21</span>
              <span class="badge badge-neutral mono">SHA-256 Offline Recovery</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.12rem">Offline Backup Verification &amp; Recovery Center</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Export integrity-checked JSON backups, inspect files before restoring, and roll back cleanly from an automatic pre-restore snapshot. All data stays 100% local.</p>
          </div>
        </div>

        ${journal ? `
          <div class="panel" style="padding:12px;background:var(--surface-2);border-left:4px solid var(--rose)">
            <strong style="color:var(--rose)">Interrupted Restore Detected</strong>
            <div style="font-size:0.83rem;color:var(--text-2);margin-top:3px">A previous restore started at ${S.esc(journal.startedAt || 'unknown')} did not finish cleanly. ${snap ? 'Use "Restore Snapshot" below to roll back safely.' : 'No local snapshot found — import your latest verified JSON backup.'}</div>
          </div>
        ` : ''}

        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Lessons Done</div><div class="iv-kpi-val" style="color:var(--primary)">${curSum.lessonsDone}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Quizzes / Exams</div><div class="iv-kpi-val" style="color:var(--emerald)">${curSum.assessments}/${curSum.finalExams}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Notes / Daily</div><div class="iv-kpi-val" style="color:var(--violet)">${curSum.notebookEntries}/${curSum.dailyHistory}</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Certificates</div><div class="iv-kpi-val" style="color:var(--amber)">${curSum.certificates}</div></div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary btn-sm" id="brExportV2">Export Verified Backup (v2 + SHA-256)</button>
          <label class="btn btn-sm" style="cursor:pointer;margin:0">
            Verify Backup File…
            <input type="file" id="brVerifyFile" accept=".json,application/json" style="display:none" />
          </label>
          <button type="button" class="btn btn-sm" id="brSaveSnap">Save Recovery Snapshot</button>
        </div>

        ${pendingVerify ? `
          <div class="panel" style="padding:12px 14px;background:var(--surface-2);border-left:4px solid ${pendingVerify.ok ? 'var(--emerald)' : 'var(--rose)'};display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              <span class="badge ${statusBadge(pendingVerify.status)}">${S.esc(pendingVerify.status)}</span>
              <strong style="font-size:0.88rem">${S.esc(pendingVerify.filename || 'backup.json')}</strong>
            </div>
            <div style="font-size:0.83rem;color:var(--text-2)">${S.esc(pendingVerify.message)}</div>
            ${pendingVerify.summary ? `
              <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:0.76rem" class="mono">
                <span class="badge badge-neutral">Lessons: ${pendingVerify.summary.lessonsDone}</span>
                <span class="badge badge-neutral">Assessments: ${pendingVerify.summary.assessments}</span>
                <span class="badge badge-neutral">Exams: ${pendingVerify.summary.finalExams}</span>
                <span class="badge badge-neutral">Notes: ${pendingVerify.summary.notebookEntries}</span>
                <span class="badge badge-neutral">Certs: ${pendingVerify.summary.certificates}</span>
              </div>
            ` : ''}
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${pendingVerify.ok ? '<button type="button" class="btn btn-emerald btn-sm" id="brApplyRestore">Confirm &amp; Safe Restore</button>' : ''}
              <button type="button" class="btn btn-sm btn-ghost" id="brCancelVerify">Dismiss</button>
            </div>
          </div>
        ` : ''}

        <div class="panel" style="padding:12px 14px;background:var(--surface-2);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div>
            <strong style="font-size:0.88rem">Local Recovery Snapshot</strong>
            <div style="font-size:0.8rem;color:var(--text-2)">
              ${snap
                ? `Saved ${S.esc(snap.savedAt)} (${S.esc(snap.reason)}) — ${snap.summary ? snap.summary.lessonsDone + ' lessons, ' + snap.summary.assessments + ' quizzes' : 'ready'}.`
                : 'No local recovery snapshot saved yet. Automatically created before any verified restore.'}
            </div>
          </div>
          ${snap ? `
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn btn-sm" id="brRestoreSnap">Restore Snapshot</button>
              <button type="button" class="btn btn-sm btn-danger" id="brDelSnap">Delete</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    mount.querySelector('#brExportV2').addEventListener('click', async () => {
      try {
        const bundle = await buildBackupBundle(state);
        const json = JSON.stringify(bundle, null, 2);
        const fname = `protocol-mastery-v2-${new Date().toISOString().slice(0, 10)}.json`;
        if (S.downloadBlob) S.downloadBlob(json, fname, 'application/json');
        onToast(bundle.sha256 === 'unavailable' ? 'Backup exported (no SHA-256 in this context).' : 'Verified v2 backup exported with SHA-256!', 'success');
      } catch (err) {
        onToast('Could not export backup: ' + S.safeErrorMsg(err, 'export error'), 'error');
      }
    });

    mount.querySelector('#brVerifyFile').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const chk = S.validateImportFile(file);
      if (!chk.ok) {
        pendingVerify = { ok: false, status: 'INVALID', filename: file.name, message: chk.reason };
        e.target.value = '';
        render(mount, opts);
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => {
        pendingVerify = { ok: false, status: 'INVALID', filename: file.name, message: 'Failed to read selected file.' };
        render(mount, opts);
      };
      reader.onload = async () => {
        const res = await verifyBackupPayload(String(reader.result));
        res.filename = file.name;
        pendingVerify = res;
        e.target.value = '';
        render(mount, opts);
      };
      reader.readAsText(file);
    });

    mount.querySelector('#brSaveSnap').addEventListener('click', () => {
      const res = saveSnapshot(state, 'manual');
      onToast(res.ok ? 'Local recovery snapshot saved.' : res.reason, res.ok ? 'success' : 'warning');
      render(mount, opts);
    });

    const cancelBtn = mount.querySelector('#brCancelVerify');
    if (cancelBtn) cancelBtn.addEventListener('click', () => { pendingVerify = null; render(mount, opts); });

    const applyBtn = mount.querySelector('#brApplyRestore');
    if (applyBtn && pendingVerify && pendingVerify.ok) {
      applyBtn.addEventListener('click', () => {
        const toRestore = pendingVerify;
        confirmFn(
          'Restore Verified Backup',
          `An automatic safety snapshot of your current progress will be saved first. Replace current local records with ${toRestore.filename} (${toRestore.summary.lessonsDone} lessons, ${toRestore.summary.assessments} quizzes)?`,
          'Save Snapshot & Restore',
          async () => {
            saveSnapshot(state, 'pre-restore');
            setJournal(true, toRestore.filename);
            try {
              await onRestore(toRestore.data);
              setJournal(false);
              pendingVerify = null;
              onToast('Backup restored safely! Pre-restore snapshot preserved.', 'success');
              render(mount, opts);
            } catch (err) {
              onToast('Restore interrupted — rollback snapshot is available below!', 'error');
              render(mount, opts);
            }
          }
        );
      });
    }

    const rSnapBtn = mount.querySelector('#brRestoreSnap');
    if (rSnapBtn && snap) {
      rSnapBtn.addEventListener('click', () => {
        confirmFn(
          'Restore Recovery Snapshot',
          `Restore device progress back to snapshot saved at ${snap.savedAt}?`,
          'Restore Snapshot',
          async () => {
            const clean = PM.DB ? PM.DB.mergeWithDefaults(snap.data) : snap.data;
            await onRestore(clean);
            setJournal(false);
            onToast('Rolled back to recovery snapshot!', 'success');
            render(mount, opts);
          }
        );
      });
    }

    const dSnapBtn = mount.querySelector('#brDelSnap');
    if (dSnapBtn) {
      dSnapBtn.addEventListener('click', () => {
        confirmFn(
          'Delete Recovery Snapshot',
          'Remove the local pre-restore snapshot? Your active IndexedDB progress is NOT affected.',
          'Delete Snapshot',
          () => {
            clearSnapshot();
            onToast('Recovery snapshot deleted.', 'info');
            render(mount, opts);
          }
        );
      });
    }
  }

  return { FORMAT_V2, SNAPSHOT_KEY, JOURNAL_KEY, summarizeState, buildBackupBundle, verifyBackupPayload, saveSnapshot, loadSnapshot, clearSnapshot, render };
})();
