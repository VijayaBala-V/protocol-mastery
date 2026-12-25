'use strict';
/**
 * PM.Notebook — Local Technical Engineering Notebook (Platform Enhancement #2)
 *
 * Features:
 *   - Create, edit, and delete structured engineering notes (title, body, code snippet, tags)
 *   - Safe lesson linking directly to PM.Content.PROTOCOLS chapters (one-tap open)
 *   - Instant search + dynamic tag filter pills
 *   - Safe JSON & Markdown export via PM.Sec.downloadBlob()
 *   - Additive IndexedDB storage (state.labProgress.notebookEntries) — preserves existing
 *     state.notes chapter notes untouched!
 *
 * Security: renders ALL user text/code strictly via PM.Sec.esc() (zero raw HTML injection).
 */
window.PM = window.PM || {};

PM.Notebook = (function () {
  const S = PM.Sec;
  const MAX_NOTES = 200;
  let searchQ = '';
  let activeTag = 'ALL';
  let editingId = ''; // '' = new note

  function sanitizeNote(raw) {
    if (!S.isPlainObject(raw)) return null;
    const title = S.safeStr(raw.title, 140, '').trim();
    const body = S.safeStr(raw.body, 8000, '');
    const code = S.safeStr(raw.code, 8000, '');
    if (!title && !body.trim() && !code.trim()) return null;
    const tags = Array.isArray(raw.tags)
      ? raw.tags.slice(0, 8).map((t) => S.safeStr(t, 28, '').trim().toLowerCase()).filter(Boolean)
      : [];
    const seen = new Set();
    const uniqTags = tags.filter((t) => (seen.has(t) ? false : (seen.add(t), true)));
    return {
      id: S.safeStr(raw.id, 60, '') || ('nb_' + Date.now() + '_' + Math.floor(Math.random() * 9999)),
      title: title || 'Untitled Note',
      body,
      code,
      tags: uniqTags,
      linkProto: S.safeStr(raw.linkProto, 80, ''),
      linkChapter: S.safeStr(raw.linkChapter, 80, ''),
      linkLabel: S.safeStr(raw.linkLabel, 140, ''),
      updatedAt: S.clampNum(raw.updatedAt, 0, 4102444800000, Date.now())
    };
  }

  function parseTags(str) {
    return S.safeStr(str, 240, '')
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 8);
  }

  function filterNotes(notes, query, tag) {
    const q = S.safeStr(query, 120, '').trim().toLowerCase();
    const tg = S.safeStr(tag, 32, 'ALL').trim().toLowerCase();
    return (Array.isArray(notes) ? notes : []).filter((n) => {
      if (tg !== 'all' && !(n.tags || []).includes(tg)) return false;
      if (!q) return true;
      const hay = [n.title, n.body, n.code, (n.tags || []).join(' '), n.linkLabel].join(' ').toLowerCase();
      return hay.includes(q);
    }).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  function toMarkdown(notes) {
    const lines = ['# Protocol Mastery — Engineering Notebook', ''];
    (Array.isArray(notes) ? notes : []).forEach((n) => {
      lines.push(`## ${n.title}`);
      if (n.tags && n.tags.length) lines.push(`**Tags:** ${n.tags.join(', ')}`);
      if (n.linkLabel) lines.push(`**Lesson:** ${n.linkLabel}`);
      lines.push('');
      if (n.body) { lines.push(n.body); lines.push(''); }
      if (n.code) {
        lines.push('```systemverilog');
        lines.push(n.code);
        lines.push('```');
        lines.push('');
      }
      lines.push('---', '');
    });
    return lines.join('\n');
  }

  function getLessonOptions() {
    const out = [];
    if (PM.Content && Array.isArray(PM.Content.PROTOCOLS)) {
      PM.Content.PROTOCOLS.forEach((p) => {
        (p.chapters || []).forEach((ch) => {
          out.push({ proto: p.id, chapter: ch.id, label: `${p.code || p.name} — ${ch.title}` });
        });
      });
    }
    return out;
  }

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    const onOpenLesson = (opts && typeof opts.onOpenLesson === 'function') ? opts.onOpenLesson : () => {};
    const onToast = (opts && typeof opts.onToast === 'function') ? opts.onToast : () => {};
    if (!Array.isArray(labState.notebookEntries)) labState.notebookEntries = [];

    const notes = labState.notebookEntries;
    const allTagsSet = new Set();
    notes.forEach((n) => (n.tags || []).forEach((t) => allTagsSet.add(t)));
    const allTags = Array.from(allTagsSet).sort();
    const filtered = filterNotes(notes, searchQ, activeTag);
    const editObj = editingId ? notes.find((n) => n.id === editingId) : null;
    const lessons = getLessonOptions();
    const curLinkVal = editObj && editObj.linkProto ? `${editObj.linkProto}::${editObj.linkChapter}` : '';

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-emerald">Engineering Notebook</span>
              <span class="badge badge-neutral mono">${notes.length}/${MAX_NOTES} notes</span>
            </div>
            <h1 class="page-title" style="margin:2px 0 4px;font-size:1.3rem">Technical Notes, Code Snippets &amp; Lesson Links</h1>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Stored offline in IndexedDB (separate from chapter notes). Rendered safely with HTML escaping.</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm" id="nbExpJson">Export JSON</button>
            <button type="button" class="btn btn-sm" id="nbExpMd">Export .md</button>
          </div>
        </div>

        <form id="nbForm" class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <strong style="font-size:0.9rem">${editObj ? 'Edit Note' : 'New Engineering Note'}</strong>
            ${editObj ? '<button type="button" class="btn btn-sm btn-ghost" id="nbCancelEdit">Cancel Edit</button>' : ''}
          </div>
          <input class="input" id="nbTitle" maxlength="140" placeholder="Note title (e.g., AXI4 WRAP4 alignment rule)" value="${S.esc(editObj ? editObj.title : '')}" />
          <textarea class="textarea" id="nbBody" maxlength="8000" placeholder="Observations, equations, debugging notes…" style="min-height:80px">${S.esc(editObj ? editObj.body : '')}</textarea>
          <textarea class="textarea mono" id="nbCode" maxlength="8000" placeholder="Optional RTL / SDC / SVA code snippet…" style="min-height:85px;background:var(--code-bg);color:var(--code-text)">${S.esc(editObj ? editObj.code : '')}</textarea>
          <div class="lab-controls-grid">
            <div class="field"><label for="nbTags">Tags (comma-separated)</label><input class="input" id="nbTags" maxlength="240" placeholder="axi4, cdc, sta" value="${S.esc(editObj ? (editObj.tags || []).join(', ') : '')}" /></div>
            <div class="field"><label for="nbLink">Link to Lesson (optional)</label>
              <select class="select" id="nbLink">
                <option value="">— No linked lesson —</option>
                ${lessons.map((l) => {
                  const val = `${l.proto}::${l.chapter}`;
                  return `<option value="${S.esc(val)}" ${val === curLinkVal ? 'selected' : ''}>${S.esc(l.label)}</option>`;
                }).join('')}
              </select>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="submit" class="btn btn-primary btn-sm">${editObj ? 'Save Changes' : 'Save Note'}</button>
          </div>
        </form>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <input class="input" id="nbSearch" type="search" maxlength="120" placeholder="Search notes, code, tags…" value="${S.esc(searchQ)}" style="flex:1;min-width:190px" />
          <button type="button" class="btn btn-sm" id="nbSearchBtn">Filter</button>
        </div>

        ${allTags.length ? `
          <div class="cdclab-tabs" role="tablist" aria-label="Filter by tag">
            <button type="button" class="cdclab-tab ${activeTag === 'ALL' ? 'active' : ''}" data-nb-tag="ALL">All (${notes.length})</button>
            ${allTags.map((t) => `<button type="button" class="cdclab-tab ${activeTag === t ? 'active' : ''}" data-nb-tag="${S.esc(t)}">#${S.esc(t)}</button>`).join('')}
          </div>
        ` : ''}

        ${filtered.length === 0
          ? '<div class="empty-state" style="padding:20px">No notes match your filter yet. Add your first technical note above!</div>'
          : `<div style="display:flex;flex-direction:column;gap:10px">
              ${filtered.map((n) => `
                <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:8px">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
                    <div>
                      <strong style="font-size:0.95rem">${S.esc(n.title)}</strong>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">
                        ${(n.tags || []).map((t) => `<span class="badge badge-primary">#${S.esc(t)}</span>`).join('')}
                        ${n.linkLabel ? `<button type="button" class="badge badge-emerald" style="cursor:pointer" data-nb-open="${S.esc(n.linkProto)}::${S.esc(n.linkChapter)}">Open: ${S.esc(n.linkLabel)}</button>` : ''}
                      </div>
                    </div>
                    <div style="display:flex;gap:6px">
                      <button type="button" class="btn btn-sm" data-nb-edit="${S.esc(n.id)}">Edit</button>
                      <button type="button" class="btn btn-sm btn-danger" data-nb-del="${S.esc(n.id)}">Delete</button>
                    </div>
                  </div>
                  ${n.body ? `<div style="font-size:0.86rem;color:var(--text-2);white-space:pre-wrap;line-height:1.5">${S.esc(n.body)}</div>` : ''}
                  ${n.code ? `<pre class="code-block" style="margin:0"><code>${S.esc(n.code)}</code></pre>` : ''}
                </div>
              `).join('')}
            </div>`}
      </div>
    `;

    mount.querySelector('#nbForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const linkVal = mount.querySelector('#nbLink').value || '';
      const [lp, lc] = linkVal ? linkVal.split('::') : ['', ''];
      const matched = lessons.find((l) => l.proto === lp && l.chapter === lc);
      const entry = sanitizeNote({
        id: editingId || ('nb_' + Date.now() + '_' + Math.floor(Math.random() * 9999)),
        title: mount.querySelector('#nbTitle').value,
        body: mount.querySelector('#nbBody').value,
        code: mount.querySelector('#nbCode').value,
        tags: parseTags(mount.querySelector('#nbTags').value),
        linkProto: lp || '',
        linkChapter: lc || '',
        linkLabel: matched ? matched.label : '',
        updatedAt: Date.now()
      });
      if (!entry) { onToast('Enter a title, note text, or code snippet.', 'warning'); return; }
      const idx = notes.findIndex((n) => n.id === entry.id);
      if (idx >= 0) notes[idx] = entry;
      else if (notes.length < MAX_NOTES) notes.unshift(entry);
      else { onToast(`Notebook limit (${MAX_NOTES}) reached — export or delete old notes.`, 'warning'); return; }
      editingId = '';
      onSave();
      onToast(idx >= 0 ? 'Note updated.' : 'Note saved.', 'success');
      render(mount, opts);
    });

    const cancelBtn = mount.querySelector('#nbCancelEdit');
    if (cancelBtn) cancelBtn.addEventListener('click', () => { editingId = ''; render(mount, opts); });
    mount.querySelector('#nbSearchBtn').addEventListener('click', () => {
      searchQ = S.safeStr(mount.querySelector('#nbSearch').value, 120, '');
      render(mount, opts);
    });
    mount.querySelectorAll('[data-nb-tag]').forEach((b) => {
      b.addEventListener('click', () => { activeTag = b.dataset.nbTag; render(mount, opts); });
    });
    mount.querySelectorAll('[data-nb-edit]').forEach((b) => {
      b.addEventListener('click', () => { editingId = b.dataset.nbEdit; render(mount, opts); });
    });
    mount.querySelectorAll('[data-nb-del]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.nbDel;
        labState.notebookEntries = notes.filter((n) => n.id !== id);
        if (editingId === id) editingId = '';
        onSave();
        onToast('Note deleted.', 'info');
        render(mount, opts);
      });
    });
    mount.querySelectorAll('[data-nb-open]').forEach((b) => {
      b.addEventListener('click', () => {
        const [p, c] = (b.dataset.nbOpen || '').split('::');
        if (p) onOpenLesson(p, c);
      });
    });
    mount.querySelector('#nbExpJson').addEventListener('click', () => {
      if (S.downloadBlob) {
        S.downloadBlob(JSON.stringify({ exportedAt: new Date().toISOString(), notes }, null, 2), 'protocol-mastery-notebook.json', 'application/json');
        onToast('Exported notebook JSON.', 'success');
      }
    });
    mount.querySelector('#nbExpMd').addEventListener('click', () => {
      if (S.downloadBlob) {
        S.downloadBlob(toMarkdown(notes), 'protocol-mastery-notebook.md', 'text/markdown');
        onToast('Exported notebook Markdown.', 'success');
      }
    });
  }

  return { sanitizeNote, filterNotes, toMarkdown, render };
})();
