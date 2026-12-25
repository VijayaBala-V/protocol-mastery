window.PM = window.PM || {};
  PM.UI = (function () {
    const { DB, Auth, Content, Questions, Quiz, WaveSim, CdcLab, VlogLab } = PM;

    let state = null;
    let currentView = 'dashboard';
    let libFilterCat = 'All';
    let libSearch = '';

    // Active Reader context
    let readerCtx = {
      protocolId: 'axi4',
      chapterId: 'axi-ch1'
    };

    // Real 5-minute assessment timer
    let timerInterval = null;
    let timerRemainingSec = 300;
    let timerRunning = false;
    let timerReadyPrompted = false;
    let timerIntervalSeq = 1;
    let timerQuizGenerated = false;
    let isGeneratingQuiz = false;
    let lastSaveTick = 0;

    // Long-session (> 1 hour) cognitive pacing & milestone state
    let continuousSessionSec = 0;
    let sessionIntervalsCompleted = 0;
    let halfHourToastCount = 0;
    let hourlyMilestoneCount = 0;

    // Section IntersectionObserver
    let sectionObserver = null;

    // Interactive AXI4 Clock-by-Clock Waveform Simulator
    let waveSimTimer = null;
    let waveSimCtx = '';
    let waveSimState = {
      key: 'write_stall',
      idx: 0,
      running: false,
      stall: false,
      speedMs: 1100
    };

    // Active Exam context
    let exam = null; // { mode, isFinal, attemptKey, scopeKey, protocolId, protocolName, chapterId, chapterTitle, questions, idx, answers, startedAt, endsAt, passPct, attemptNum, result, difficulty }
    let finalExamTick = null;
    let isSubmittingExam = false;
    let debouncedSaveTimer = null;

    // ----------------------------------------------------------------------
    // Helpers
    // ----------------------------------------------------------------------
    function setSaveStatus(mode, text) {
      const chip = document.getElementById('saveStatusChip');
      const lbl = document.getElementById('saveStatusText');
      if (!chip || !lbl) return;
      chip.className = `save-status-chip ${mode || 'saved'}`;
      lbl.textContent = text || (mode === 'saving' ? 'Saving...' : mode === 'error' ? 'Storage error' : 'All changes saved');
    }

    function esc(str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function fmtMMSS(sec) {
      const s = Math.max(0, Math.floor(sec));
      return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }

    function fmtHoursMins(sec) {
      const totalMin = Math.floor((sec || 0) / 60);
      const h = Math.floor(totalMin / 60);
      const m = totalMin % 60;
      return h > 0 ? `${h}h ${m}m` : `${m}m`;
    }

    function toast(msg, type = 'info') {
      const wrap = document.getElementById('toastWrap');
      const el = document.createElement('div');
      el.className = `toast ${type}`;
      el.textContent = msg;
      wrap.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(8px)';
        el.style.transition = 'all 200ms ease';
        setTimeout(() => el.remove(), 220);
      }, 3400);
    }

    function openModal({ title, bodyHtml, footHtml = '', closable = true, wide = false }) {
      document.getElementById('modalCard').classList.toggle('wide', Boolean(wide));
      document.getElementById('modalTitle').textContent = title;
      document.getElementById('modalBody').innerHTML = bodyHtml;
      document.getElementById('modalCloseBtn').classList.toggle('hidden', !closable);
      const foot = document.getElementById('modalFoot');
      if (footHtml) {
        foot.innerHTML = footHtml;
        foot.classList.remove('hidden');
      } else {
        foot.innerHTML = '';
        foot.classList.add('hidden');
      }
      document.getElementById('modalBackdrop').classList.remove('hidden');
      document.getElementById('modalBackdrop').dataset.closable = closable ? '1' : '0';
    }

    function closeModal() {
      document.getElementById('modalCard').classList.remove('wide');
      document.getElementById('modalBackdrop').classList.add('hidden');
    }

    function confirmModal(title, message, label, onYes, danger = true) {
      openModal({
        title,
        bodyHtml: `<p style="margin:0;color:var(--text-2)">${esc(message)}</p>`,
        footHtml: `
          <button class="btn" id="mCancel" type="button">Cancel</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="mConfirm" type="button">${esc(label)}</button>
        `
      });
      document.getElementById('mCancel').addEventListener('click', closeModal);
      document.getElementById('mConfirm').addEventListener('click', () => { closeModal(); onYes(); });
    }

    function applyTheme(t) {
      document.documentElement.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
    }

    function saveState() {
      if (debouncedSaveTimer) {
        clearTimeout(debouncedSaveTimer);
        debouncedSaveTimer = null;
      }
      return DB.save(state);
    }

    function scheduleSave(delayMs = 350) {
      setSaveStatus('saving', 'Saving...');
      if (debouncedSaveTimer) clearTimeout(debouncedSaveTimer);
      debouncedSaveTimer = setTimeout(() => {
        debouncedSaveTimer = null;
        DB.save(state);
      }, delayMs);
    }

    // Scroll tracking state
    let scrollRafId = null;
    let scrollSaveTimer = null;
    let activeSectionId = null;

    function ensureChapterProgress(protoId, chId) {
      if (!state.progress[protoId]) state.progress[protoId] = {};
      if (!state.progress[protoId][chId]) {
        state.progress[protoId][chId] = {
          completed: false,
          viewedSections: [],
          readingPct: 0,
          maxScrollPct: 0,
          lastScrollY: 0,
          updatedAt: Date.now()
        };
      } else {
        const cp = state.progress[protoId][chId];
        if (!Array.isArray(cp.viewedSections)) cp.viewedSections = [];
        if (typeof cp.maxScrollPct !== 'number') cp.maxScrollPct = cp.readingPct || 0;
        if (typeof cp.lastScrollY !== 'number') cp.lastScrollY = 0;
      }
      return state.progress[protoId][chId];
    }

    function getStreak() {
      let streak = 0;
      const t = state.activity[DB.todayKey()];
      let off = (t && (t.seconds > 0 || t.questions > 0)) ? 0 : 1;
      while (off < 3650) {
        const a = state.activity[DB.dateKeyOffset(off)];
        if (a && (a.seconds > 0 || a.questions > 0)) { streak += 1; off += 1; }
        else break;
      }
      return streak;
    }

    function updateChrome() {
      const p = state.profile;
      const avatar = document.getElementById('sidebarAvatar');
      const nameEl = document.getElementById('sidebarUserName');
      const idEl = document.getElementById('sidebarUserId');
      if (p) {
        if (!p.studentId) p.studentId = DB.makeStudentId();
        const initials = p.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'PM';
        avatar.textContent = initials;
        nameEl.textContent = p.name;
        idEl.textContent = p.studentId;
      } else {
        avatar.textContent = 'PM';
        nameEl.textContent = 'Create Account';
        idEl.textContent = 'Password protected locally';
      }
      document.getElementById('headerStreak').textContent = `${getStreak()}d`;
      document.getElementById('navBookmarkCount').textContent = String((state.bookmarks || []).length);
      document.getElementById('navProtoCount').textContent = String(Content.PROTOCOLS.length);
      const ivCnt = document.getElementById('navInterviewCount');
      if (ivCnt) ivCnt.textContent = String(Questions.BANK.length);
    }

    function getAllViewedSectionsForProtocol(protoId, activeChapterId) {
      // Primarily pull sections viewed in the current chapter; keeps quiz tightly scoped to what user just studied
      const cp = ensureChapterProgress(protoId, activeChapterId);
      return cp.viewedSections.slice();
    }

    function computeOverallStats() {
      let protocolsStudied = 0;
      let protocolsCompleted = 0;
      let chaptersCompleted = 0;
      Content.PROTOCOLS.forEach((p) => {
        const pp = state.progress[p.id];
        if (!pp) return;
        let touched = false;
        let protoDoneCount = 0;
        p.chapters.forEach((c) => {
          const cp = pp[c.id];
          if (cp && (cp.viewedSections.length > 0 || cp.completed)) touched = true;
          if (cp && cp.completed) { chaptersCompleted += 1; protoDoneCount += 1; }
        });
        if (touched) protocolsStudied += 1;
        if (protoDoneCount >= p.chapters.length && p.chapters.length > 0) protocolsCompleted += 1;
      });
      const allAssess = state.assessments.concat(state.finalExams || []);
      const totalQuestions = allAssess.reduce((s, a) => s + a.total, 0);
      const avgScore = allAssess.length
        ? Math.round(allAssess.reduce((s, a) => s + a.pct, 0) / allAssess.length)
        : null;
      const totalChapters = Content.totalChapters();
      const overallPct = Math.round((chaptersCompleted / Math.max(1, totalChapters)) * 100);
      return {
        protocolsStudied,
        protocolsCompleted,
        chaptersCompleted,
        totalChapters,
        overallPct,
        totalQuestions,
        avgScore,
        certificatesEarned: (state.certificates || []).length
      };
    }

    function getCourseCertStatus(proto) {
      const target = proto || Content.PROTOCOLS[0];
      const totalCh = target.chapters.length;
      const doneCh = target.chapters.filter((c) => state.progress[target.id] && state.progress[target.id][c.id] && state.progress[target.id][c.id].completed).length;
      const chaptersMet = doneCh >= totalCh && totalCh > 0;
      const passPct = Math.max(50, Math.min(95, Number(state.settings.finalPassPct) || 70));
      const chAssessCount = state.assessments.filter((a) => a.protocolId === target.id && a.chapterId !== 'interview-bank' && a.passed).length;
      const assessMet = chAssessCount >= 1;
      const matchingFinals = (state.finalExams || []).filter((f) => f.scopeKey === target.id || f.scopeKey === 'platform-master' || (f.scopeKey === `cat::${target.category}`));
      const bestFinal = matchingFinals.slice().sort((a, b) => b.pct - a.pct)[0] || null;
      const finalMet = Boolean(bestFinal && bestFinal.pct >= passPct);
      const existingCert = (state.certificates || []).find((c) => c.protocolId === target.id) || null;
      return {
        doneCh, totalCh, chaptersMet,
        chAssessCount, assessMet,
        passPct, bestFinal, finalMet,
        eligible: chaptersMet && assessMet && finalMet,
        existingCert
      };
    }

    function mintOrGetCertificate(proto, status) {
      const target = proto || Content.PROTOCOLS[0];
      if (!state.certificates) state.certificates = [];
      const existing = state.certificates.find((c) => c.protocolId === target.id);
      if (existing) return existing;
      const p = state.profile || { name: 'Distinguished Engineer', studentId: DB.makeStudentId() };
      const studentId = p.studentId || DB.makeStudentId();
      const attemptId = (status && status.bestFinal && status.bestFinal.id) || 'N/A';
      const certId = makeCredentialId(p.name, target.code, studentId, attemptId);
      const bestScore = status && status.bestFinal ? status.bestFinal.pct : (computeOverallStats().avgScore || 0);
      const rec = {
        certId,
        scopeKey: target.id,
        protocolId: target.id,
        courseTitle: `${target.name} Master Track`,
        studentName: p.name,
        studentId,
        issuedAt: Date.now(),
        scorePct: bestScore,
        totalQuestions: (status && status.bestFinal && status.bestFinal.total) || 50,
        studySeconds: state.totalStudySeconds || 0,
        attemptId: (status && status.bestFinal && status.bestFinal.id) || 'N/A',
        verifyUrl: `protocol-mastery://local-verify/${certId}`
      };
      state.certificates.push(rec);
      saveState();
      return rec;
    }

    function recommendedChapter() {
      // Prioritize user's chosen category first, then first incomplete chapter
      const cat = state.profile ? state.profile.category : 'AMBA Protocols';
      const ordered = Content.PROTOCOLS.slice().sort((a, b) => (a.category === cat ? -1 : 1) - (b.category === cat ? -1 : 1));
      for (const p of ordered) {
        for (const c of p.chapters) {
          const cp = state.progress[p.id] && state.progress[p.id][c.id];
          if (!cp || !cp.completed) return { protocol: p, chapter: c };
        }
      }
      return { protocol: Content.PROTOCOLS[0], chapter: Content.PROTOCOLS[0].chapters[0] };
    }

    // ----------------------------------------------------------------------
    // Persistent Local Session Helpers (delegates to PM.Auth isolated storage;
    // auth session is kept strictly separate from IndexedDB learning progress)
    // ----------------------------------------------------------------------
    let activeAuthSession = null;

    function activateLocalSession(method, stayDays) {
      const days = [0, 1, 7, 30, 90, -1].includes(Number(stayDays))
        ? Number(stayDays)
        : (state.settings.staySignedInDays != null ? Number(state.settings.staySignedInDays) : 30);
      state.settings.staySignedInDays = days;
      state.settings.requireLoginEveryTime = (days === 0);
      state.sessionLocked = false;
      activeAuthSession = Auth.createSession(state.profile, method, days);
      document.body.classList.remove('pm-locked');
    }

    function clearLocalSession(lockNow = true) {
      Auth.clearSession();
      activeAuthSession = null;
      state.sessionLocked = Boolean(lockNow);
      if (lockNow) document.body.classList.add('pm-locked');
    }

    function isPersistentSessionValid() {
      if (!state.profile || !state.profile.passwordHash) return false;
      const res = Auth.loadSession(state.profile);
      if (!res.valid) {
        activeAuthSession = null;
        return false;
      }
      activeAuthSession = res.session;
      return true;
    }

    function formatSessionStatus() {
      const res = Auth.loadSession(state.profile);
      if (!res.valid || !res.session) {
        if (res.reason === 'expired') return 'Session expired';
        if (res.reason === 'corrupted_json' || res.reason === 'invalid_schema') return 'Session reset';
        return 'Signed out / Ask every launch';
      }
      if (res.session.expiresAt === null) return 'Signed in · Until logout';
      return 'Signed in · Expires ' + new Date(res.session.expiresAt).toLocaleDateString();
    }

    // ----------------------------------------------------------------------
    // Profile Registration, Password Credential & Lock/Unlock Modals
    // ----------------------------------------------------------------------
    function openProfileModal(isFirstRun = false) {
      const p = state.profile || { name: '', email: '', category: 'AMBA Protocols' };
      const hasPw = Boolean(p.passwordHash && p.salt);
      const requireNewPw = isFirstRun || !hasPw;

      openModal({
        title: isFirstRun ? 'Create Local Account — PROTOCOL MASTERY' : 'Edit Profile & Password',
        closable: !isFirstRun && !state.sessionLocked,
        bodyHtml: `
          <div class="privacy-note">
            <strong>100% Local &amp; Private:</strong> Your password is salted and hashed right in your browser (never stored in plaintext and never sent to any server). Clearing browser site data removes locally stored records.
          </div>
          <div class="field">
            <label for="profName">Student Name *</label>
            <input class="input" id="profName" type="text" placeholder="e.g., Arjun Mehta" value="${esc(p.name)}" autocomplete="name" required />
          </div>
          ${hasPw && !isFirstRun ? `
            <div class="field">
              <label for="profCurPw">Current Password (only needed to change password)</label>
              <input class="input" id="profCurPw" type="password" placeholder="Enter current password" autocomplete="current-password" />
            </div>
          ` : ''}
          <div class="field">
            <label for="profPw">${requireNewPw ? 'Create Password * (min 4 chars)' : 'New Password (optional)'}</label>
            <div style="display:flex;gap:6px">
              <input class="input" id="profPw" type="password" placeholder="${requireNewPw ? 'Choose a password' : 'Leave blank to keep current password'}" autocomplete="new-password" style="flex:1" />
              <button class="btn btn-sm" id="toggleProfPw" type="button" aria-label="Toggle password visibility">Show</button>
            </div>
          </div>
          <div class="field">
            <label for="profPwConfirm">${requireNewPw ? 'Confirm Password *' : 'Confirm New Password'}</label>
            <input class="input" id="profPwConfirm" type="password" placeholder="Re-enter password" autocomplete="new-password" />
          </div>
          <div class="field">
            <label for="profEmail">Email (Optional)</label>
            <input class="input" id="profEmail" type="email" placeholder="you@example.com" value="${esc(p.email || '')}" autocomplete="email" />
          </div>
          <div class="field">
            <label for="profCat">Protocol Learning Category</label>
            <select class="select" id="profCat">
              ${Content.CATEGORIES.map((c) => `<option value="${esc(c)}" ${p.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
          </div>
        `,
        footHtml: `
          ${isFirstRun ? '' : '<button class="btn" id="profCancel" type="button">Cancel</button>'}
          <button class="btn btn-primary" id="profSave" type="button">${isFirstRun ? 'Create Account &amp; Start →' : 'Save Changes'}</button>
        `
      });

      const toggleBtn = document.getElementById('toggleProfPw');
      const pwInput = document.getElementById('profPw');
      const pwConfirm = document.getElementById('profPwConfirm');
      toggleBtn.addEventListener('click', () => {
        const show = pwInput.type === 'password';
        pwInput.type = show ? 'text' : 'password';
        pwConfirm.type = show ? 'text' : 'password';
        toggleBtn.textContent = show ? 'Hide' : 'Show';
      });

      if (!isFirstRun) {
        document.getElementById('profCancel').addEventListener('click', closeModal);
      }
      document.getElementById('profSave').addEventListener('click', async () => {
        const name = document.getElementById('profName').value.trim();
        const email = document.getElementById('profEmail').value.trim();
        const newPw = pwInput.value;
        const confirmPw = pwConfirm.value;

        if (!name) {
          toast('Please enter your Student Name.', 'error');
          return;
        }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          toast('Please enter a valid email address or leave it blank.', 'error');
          return;
        }

        let passwordHash = p.passwordHash || '';
        let salt = p.salt || '';

        if (requireNewPw || newPw.length > 0 || confirmPw.length > 0) {
          if (hasPw && !isFirstRun) {
            const curEl = document.getElementById('profCurPw');
            const curOk = await Auth.verify(curEl ? curEl.value : '', p);
            if (!curOk) {
              toast('Current password is incorrect.', 'error');
              return;
            }
          }
          if (newPw.length < 4) {
            toast('Password must be at least 4 characters.', 'error');
            return;
          }
          if (newPw !== confirmPw) {
            toast('Passwords do not match.', 'error');
            return;
          }
          const cred = await Auth.createCredential(newPw);
          passwordHash = cred.passwordHash;
          salt = cred.salt;
        }

        state.profile = {
          name,
          studentId: (state.profile && state.profile.studentId) || DB.makeStudentId(),
          email,
          category: document.getElementById('profCat').value,
          passwordHash,
          salt,
          biometricCredId: p.biometricCredId || '',
          biometricEnabled: Boolean(p.biometricEnabled && p.biometricCredId),
          biometricRegisteredAt: p.biometricRegisteredAt || 0,
          createdAt: (state.profile && state.profile.createdAt) || Date.now()
        };
        if (state.settings && state.settings.requireLoginEveryTime === undefined) {
          state.settings.requireLoginEveryTime = true;
        }
        if (isFirstRun || !state.sessionLocked) {
          activateLocalSession('create', state.settings.staySignedInDays || 30);
        } else {
          state.sessionLocked = false;
          document.body.classList.remove('pm-locked');
        }
        saveState();
        updateChrome();
        closeModal();
        toast(isFirstRun ? `Welcome, ${name}! Local account secured.` : 'Profile & credentials updated.', 'success');
        if (currentView === 'dashboard') renderDashboard();
        if (currentView === 'settings') renderSettingsView();
      });
    }

    function openUnlockModal() {
      const p = state.profile;
      if (!p || !p.passwordHash) {
        openProfileModal(true);
        return;
      }
      const hasBio = Boolean(p.biometricEnabled && p.biometricCredId);
      document.body.classList.add('pm-locked');
      pauseTimer();
      pauseWaveSim();
      openModal({
        title: 'Sign In to Study — PROTOCOL MASTERY',
        closable: false,
        bodyHtml: `
          <p style="margin:0;color:var(--text-2)">
            Welcome back, <strong>${esc(p.name)}</strong>. Sign in with your <strong>password</strong>${hasBio ? ' or <strong>fingerprint</strong>' : ''} to start studying.
          </p>
          ${hasBio ? `
            <button class="btn btn-emerald" id="unlockBioBtn" type="button" style="width:100%;justify-content:center;padding:12px 14px;font-size:0.94rem">
              👆 Unlock with Fingerprint / Biometric
            </button>
            <div style="text-align:center;font-size:0.74rem;color:var(--text-3);margin:2px 0">— or use password —</div>
          ` : `
            <div id="unlockBioHint" style="font-size:0.76rem;color:var(--text-3);padding:8px 10px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border)">
              Tip: Enable <strong>Fingerprint Login</strong> in <strong>Settings → Security</strong> after signing in (works on <code>http://localhost:8000</code> / HTTPS in Android Chrome).
            </div>
          `}
          <div class="field">
            <label for="unlockPw">Password</label>
            <div style="display:flex;gap:6px">
              <input class="input" id="unlockPw" type="password" placeholder="Enter your password" autocomplete="current-password" style="flex:1" />
              <button class="btn btn-sm" id="toggleUnlockPw" type="button">Show</button>
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 10px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border)">
            <label style="display:flex;align-items:center;gap:8px;font-size:0.82rem;cursor:pointer;margin:0">
              <input type="checkbox" id="unlockRememberChk" ${(state.settings.staySignedInDays !== 0 && state.settings.requireLoginEveryTime === false) || state.settings.staySignedInDays > 0 || state.settings.staySignedInDays === -1 ? 'checked' : ''} />
              <span>Keep me signed in on this device</span>
            </label>
            <select class="select" id="unlockStayDaysSel" style="width:auto;padding:4px 8px;font-size:0.78rem" aria-label="Session duration">
              <option value="1" ${Number(state.settings.staySignedInDays) === 1 ? 'selected' : ''}>24 hours</option>
              <option value="7" ${Number(state.settings.staySignedInDays) === 7 ? 'selected' : ''}>7 days</option>
              <option value="30" ${![1, 7, 90, -1].includes(Number(state.settings.staySignedInDays)) ? 'selected' : ''}>30 days</option>
              <option value="90" ${Number(state.settings.staySignedInDays) === 90 ? 'selected' : ''}>90 days</option>
              <option value="-1" ${Number(state.settings.staySignedInDays) === -1 ? 'selected' : ''}>Until I logout</option>
            </select>
          </div>
          <div style="font-size:0.72rem;color:var(--text-3)">
            Local convenience lock only — browser storage cannot protect against someone with OS/DevTools access.
          </div>
          <div style="font-size:0.78rem;color:var(--text-3)">
            Forgot local password? You can <button id="forgotResetLink" type="button" style="background:none;border:none;color:var(--rose);padding:0;text-decoration:underline">reset local account &amp; data</button>.
          </div>
        `,
        footHtml: `<button class="btn btn-primary" id="unlockSubmitBtn" type="button">Unlock with Password →</button>`
      });

      const finishUnlock = (methodLabel) => {
        const remChk = document.getElementById('unlockRememberChk');
        const daysSel = document.getElementById('unlockStayDaysSel');
        const chosenDays = (remChk && remChk.checked) ? Number((daysSel && daysSel.value) || 30) : 0;
        const mKey = String(methodLabel || '').toLowerCase().includes('finger') ? 'biometric' : 'password';
        activateLocalSession(mKey, chosenDays);
        saveState();
        closeModal();
        toast(`Unlocked via ${methodLabel} — welcome back, ${p.name}!${chosenDays === 0 ? '' : ' (Session remembered)'}`, 'success');
        if (currentView === 'reader' && timerRemainingSec > 0) resumeTimer();
      };

      const bioBtn = document.getElementById('unlockBioBtn');
      if (bioBtn) {
        bioBtn.addEventListener('click', async () => {
          bioBtn.disabled = true;
          bioBtn.textContent = 'Waiting for Fingerprint…';
          const res = await Auth.verifyBiometric(p);
          if (res.ok) {
            finishUnlock('Fingerprint');
            return;
          }
          bioBtn.disabled = false;
          bioBtn.textContent = '👆 Unlock with Fingerprint / Biometric';
          toast(res.reason || 'Fingerprint unlock failed — use password instead.', 'warning');
        });
      }

      const unlockInput = document.getElementById('unlockPw');
      const toggleUnlock = document.getElementById('toggleUnlockPw');
      toggleUnlock.addEventListener('click', () => {
        const show = unlockInput.type === 'password';
        unlockInput.type = show ? 'text' : 'password';
        toggleUnlock.textContent = show ? 'Hide' : 'Show';
      });

      const attemptUnlock = async () => {
        const vRes = await Auth.verifyAndUpgrade(unlockInput.value, p);
        if (!vRes.ok) {
          toast('Incorrect password. Please try again.', 'error');
          unlockInput.select();
          return;
        }
        if (vRes.upgraded) { p.salt = vRes.salt; p.passwordHash = vRes.passwordHash; saveState(); }
        finishUnlock('Password');
      };

      document.getElementById('unlockSubmitBtn').addEventListener('click', attemptUnlock);
      unlockInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); attemptUnlock(); }
      });
      document.getElementById('forgotResetLink').addEventListener('click', () => {
        confirmModal(
          'Reset Local Account & Data',
          'Because passwords are stored strictly offline with no server recovery, resetting will clear your local account, password, fingerprint link, and saved progress.',
          'Reset Everything',
          () => {
            state = DB.defaultState();
            Auth.clearSession();
            activeAuthSession = null;
            document.body.classList.remove('pm-locked');
            exam = null;
            timerRemainingSec = 300;
            timerIntervalSeq = 1;
            timerQuizGenerated = false;
            timerReadyPrompted = false;
            timerRunning = false;
            saveState(); updateChrome(); syncTimerUI();
            renderDashboard();
            openProfileModal(true);
          }
        );
      });
      setTimeout(() => { try { unlockInput.focus(); } catch (err) {} }, 60);
    }

    // ----------------------------------------------------------------------
    // Intelligent 5-Minute Learning Timer Engine
    // ----------------------------------------------------------------------
    function syncTimerUI() {
      const pill = document.getElementById('headerTimerPill');
      const txt = document.getElementById('headerTimerText');
      const dot = document.getElementById('headerTimerDot');
      const showPill = currentView === 'reader';
      pill.classList.toggle('hidden', !showPill);
      pill.classList.toggle('paused', showPill && !timerRunning && timerRemainingSec > 0);
      pill.classList.toggle('ready', showPill && timerRemainingSec <= 0);
      txt.textContent = timerRemainingSec <= 0 ? 'QUIZ READY' : fmtMMSS(timerRemainingSec);
      dot.textContent = timerRemainingSec <= 0 ? '★' : (timerRunning ? '●' : '❚❚');

      const bigEl = document.getElementById('readerTimerBig');
      if (bigEl) bigEl.textContent = timerRemainingSec <= 0 ? '00:00' : fmtMMSS(timerRemainingSec);
      const bannerEl = document.getElementById('readerTimerBanner');
      if (bannerEl) bannerEl.classList.toggle('ready', timerRemainingSec <= 0);
      const stateLabel = document.getElementById('readerTimerState');
      if (stateLabel) {
        stateLabel.textContent = timerRemainingSec <= 0
          ? '5 minutes complete — assessment unlocked!'
          : timerRunning ? 'Active reading countdown (auto-pauses if tab hidden)' : 'Timer paused';
      }
      const toggleBtn = document.getElementById('readerTimerToggle');
      if (toggleBtn) toggleBtn.textContent = timerRemainingSec <= 0 ? 'Reset 5m' : (timerRunning ? 'Pause' : 'Resume');

      const sessionEl = document.getElementById('readerSessionInfo');
      if (sessionEl) {
        const sMin = Math.floor(continuousSessionSec / 60);
        const nextHrMin = Math.max(1, 60 - (sMin % 60));
        const ivNum = sessionIntervalsCompleted + 1;
        sessionEl.textContent = `Session: ${sMin}m • Interval #${ivNum} (10 MCQs) • Hourly milestone in ${nextHrMin}m`;
      }
    }

    function persistTimer() {
      state.timer = {
        protocolId: readerCtx.protocolId,
        chapterId: readerCtx.chapterId,
        remainingSec: Math.max(0, Math.floor(timerRemainingSec)),
        running: timerRunning,
        intervalSeq: timerIntervalSeq,
        quizGenerated: timerQuizGenerated,
        updatedAt: Date.now()
      };
      state.sessionStats = {
        continuousSec: continuousSessionSec,
        intervals: sessionIntervalsCompleted,
        halfHourCount: halfHourToastCount,
        hourlyCount: hourlyMilestoneCount
      };
      saveState();
    }

    function startTimerLoop() {
      if (timerInterval) clearInterval(timerInterval);
      timerInterval = setInterval(() => {
        if (!timerRunning || currentView !== 'reader' || document.visibilityState === 'hidden') return;

        // Track actual study seconds (lifetime + daily + continuous session for >1 hr pacing)
        state.totalStudySeconds = (state.totalStudySeconds || 0) + 1;
        continuousSessionSec += 1;
        const tk = DB.todayKey();
        if (!state.activity[tk]) state.activity[tk] = { seconds: 0, questions: 0, correct: 0 };
        state.activity[tk].seconds += 1;

        if (timerRemainingSec > 0) {
          timerRemainingSec -= 1;
        }
        syncTimerUI();

        const now = Date.now();
        if (now - lastSaveTick > 4000) {
          lastSaveTick = now;
          persistTimer();
        }

        // 30-minute gentle break reminder (20-20-20 eye rest rule)
        if (continuousSessionSec >= (halfHourToastCount + 1) * 1800 && (continuousSessionSec % 3600) !== 0) {
          halfHourToastCount += 1;
          toast('30-min study check: rest your eyes for 20s and stretch!', 'info');
        }

        // 1-hour (60-min) cognitive load & mastery milestone check
        if (continuousSessionSec >= (hourlyMilestoneCount + 1) * 3600) {
          hourlyMilestoneCount += 1;
          timerRunning = false;
          persistTimer();
          syncTimerUI();
          notifyHourlyMilestone();
          return;
        }

        // Strict one-quiz-per-5-minute-interval lock (prevents overlapping/duplicate prompts)
        if (timerRemainingSec <= 0 && !timerReadyPrompted && !timerQuizGenerated) {
          timerReadyPrompted = true;
          timerQuizGenerated = true;
          timerRunning = false;
          persistTimer();
          syncTimerUI();
          notifyFiveMinutesComplete();
        }
      }, 1000);
    }

    function pauseTimer() {
      if (timerRunning) {
        timerRunning = false;
        persistTimer();
        syncTimerUI();
      }
    }

    function resumeTimer() {
      if (timerRemainingSec > 0) {
        timerRunning = true;
        persistTimer();
        syncTimerUI();
      }
    }

    function resetTimerForChapter() {
      timerRemainingSec = Math.max(60, Number(state.settings.assessmentDurationSec) || 300);
      timerReadyPrompted = false;
      timerQuizGenerated = false;
      timerIntervalSeq += 1;
      timerRunning = (currentView === 'reader' && document.visibilityState === 'visible');
      persistTimer();
      syncTimerUI();
    }

    function notifyFiveMinutesComplete() {
      const proto = Content.findProtocol(readerCtx.protocolId);
      const ch = Content.findChapter(readerCtx.protocolId, readerCtx.chapterId);
      const viewed = getAllViewedSectionsForProtocol(proto.id, ch.id);
      const eligible = Questions.forViewedSections(proto.name, ch.id, viewed, state.settings.defaultDifficulty || 'all');

      toast('⏰ 5 minutes complete! Ready for your section-aware assessment.', 'success');

      openModal({
        title: '5-Minute Assessment Ready!',
        bodyHtml: `
          <p style="margin:0;color:var(--text-2)">
            You completed 5 minutes of study in <strong>${esc(proto.name)} — ${esc(ch.title)}</strong>.
          </p>
          <div class="callout tip" style="margin-top:4px">
            <div class="callout-title">Strict Section Visibility Verified</div>
            You have viewed <strong>${viewed.length} of ${ch.sections.length}</strong> section(s). Only questions tied to those viewed sections (${eligible.length} eligible) will be selected—never unread material!
          </div>
        `,
        footHtml: `
          <button class="btn" id="deferQuizBtn" type="button">Keep Reading (+Reset 5m)</button>
          <button class="btn btn-emerald" id="launchAutoQuizBtn" type="button">Start Assessment Now →</button>
        `
      });
      document.getElementById('deferQuizBtn').addEventListener('click', () => {
        closeModal();
        resetTimerForChapter();
      });
      document.getElementById('launchAutoQuizBtn').addEventListener('click', () => {
        closeModal();
        launchSectionAssessment(proto.id, ch.id, state.settings.defaultDifficulty || 'all');
      });
    }

    function notifyHourlyMilestone() {
      const proto = Content.findProtocol(readerCtx.protocolId);
      const ch = Content.findChapter(readerCtx.protocolId, readerCtx.chapterId);
      const hrs = Math.floor(continuousSessionSec / 3600);
      const missedCount = (state.missedQuestionIds || []).length;

      toast(`🏆 ${hrs} hour${hrs > 1 ? 's' : ''} of focused study reached!`, 'success');

      openModal({
        title: `${hrs}-Hour Mastery Milestone!`,
        bodyHtml: `
          <p style="margin:0;color:var(--text-2)">
            Outstanding endurance! You have completed <strong>${hrs} hour${hrs > 1 ? 's' : ''}</strong> (${Math.floor(continuousSessionSec / 60)} min, ${sessionIntervalsCompleted} assessment interval${sessionIntervalsCompleted === 1 ? '' : 's'}) in this continuous session.
          </p>
          <div class="callout info" style="margin-top:4px">
            <div class="callout-title">Smart Long-Session Mode Active</div>
            To avoid burnout and repetition beyond 1 hour, your assessments automatically prioritize <strong>unseen questions</strong>, then <strong>${missedCount} previously missed question(s)</strong> for remediation, then cross-chapter retention review with re-shuffled options.
          </div>
        `,
        footHtml: `
          <button class="btn" id="hrBreakBtn" type="button">Take 5m Break (Paused)</button>
          <button class="btn btn-primary" id="hrContinueBtn" type="button">Continue Reading</button>
          <button class="btn btn-emerald" id="hrCheckpointBtn" type="button">Hourly Mastery Quiz (10)</button>
        `
      });

      document.getElementById('hrBreakBtn').addEventListener('click', () => {
        closeModal();
        toast('Timer paused — enjoy your 5-minute recharge!', 'info');
      });
      document.getElementById('hrContinueBtn').addEventListener('click', () => {
        closeModal();
        if (timerRemainingSec > 0) resumeTimer();
        else resetTimerForChapter();
      });
      document.getElementById('hrCheckpointBtn').addEventListener('click', () => {
        closeModal();
        launchSectionAssessment(proto.id, ch.id, state.settings.defaultDifficulty || 'all', true);
      });
    }

    // ----------------------------------------------------------------------
    // Section Visibility Tracker (IntersectionObserver + Scroll Fallback)
    // ----------------------------------------------------------------------
    function teardownObserver() {
      if (sectionObserver) {
        sectionObserver.disconnect();
        sectionObserver = null;
      }
    }

    // ----------------------------------------------------------------------
    // Interactive Clock-by-Clock AXI4 Waveform Simulator Controller
    // ----------------------------------------------------------------------
    function stopWaveSimInterval() {
      if (waveSimTimer) {
        clearInterval(waveSimTimer);
        waveSimTimer = null;
      }
    }

    function teardownWaveSim() {
      stopWaveSimInterval();
      waveSimState.running = false;
      waveSimCtx = '';
    }

    function pauseWaveSim(rerender = true) {
      const wasRunning = waveSimState.running || Boolean(waveSimTimer);
      stopWaveSimInterval();
      waveSimState.running = false;
      if (rerender && wasRunning) {
        const mount = document.querySelector('#view-reader [data-axi-wavesim]') || (currentView === 'labs' && labsActiveTab === 'wave' ? document.getElementById('labsMount') : null);
        if (mount) renderWaveSim(mount);
      }
    }

    function advanceWaveSim(mount) {
      if (!mount || !document.body.contains(mount) || (currentView !== 'reader' && currentView !== 'labs') || document.visibilityState === 'hidden') {
        pauseWaveSim(false);
        return;
      }
      const sc = WaveSim.SCENARIOS[waveSimState.key];
      if (!sc || !sc.cycles || !sc.cycles.length) {
        pauseWaveSim(false);
        return;
      }
      // Backpressure hold: when FORCE STALL is ON, clock edge stays locked on this cycle
      if (waveSimState.stall) return;

      if (waveSimState.idx < sc.cycles.length - 1) {
        waveSimState.idx += 1;
        if (waveSimState.idx >= sc.cycles.length - 1) {
          stopWaveSimInterval();
          waveSimState.running = false;
        }
        renderWaveSim(mount);
      } else {
        stopWaveSimInterval();
        waveSimState.running = false;
        renderWaveSim(mount);
      }
    }

    function startWaveSim(mount, focusAttr = '') {
      const sc = WaveSim.SCENARIOS[waveSimState.key];
      if (!sc || !sc.cycles || !sc.cycles.length) return;
      stopWaveSimInterval();
      if (waveSimState.idx >= sc.cycles.length - 1) {
        waveSimState.idx = 0;
      }
      waveSimState.running = true;
      renderWaveSim(mount, focusAttr);
      waveSimTimer = setInterval(() => advanceWaveSim(mount), waveSimState.speedMs);
    }

    function renderWaveSim(mount, focusAttr = '') {
      if (!mount) return;
      const sc = WaveSim.SCENARIOS[waveSimState.key] || WaveSim.SCENARIOS.write_stall;
      const maxT = sc.cycles.length - 1;
      if (waveSimState.idx < 0) waveSimState.idx = 0;
      if (waveSimState.idx > maxT) waveSimState.idx = maxT;

      const prevWrap = mount.querySelector('.wavesim-svg-wrap');
      const prevScrollLeft = prevWrap ? prevWrap.scrollLeft : 0;

      const c = sc.cycles[waveSimState.idx];
      const effReady = waveSimState.stall ? 0 : c.ready;
      const isXfer = Boolean(c.valid && effReady);
      const isStall = Boolean(c.valid && !effReady);
      const phaseLabel = (waveSimState.stall && c.valid) ? 'STALL' : c.phase;
      const hsLabel = isXfer ? 'XFER ✓' : isStall ? 'WAIT (HOLD)' : 'IDLE';
      const hsColor = isXfer ? 'var(--emerald)' : isStall ? 'var(--rose)' : 'var(--text-2)';
      const noteClass = (waveSimState.stall && c.valid)
        ? 'stall'
        : (c.status === 'xfer' ? 'xfer' : c.status === 'stall' ? 'stall' : c.status === 'done' ? 'done' : '');
      const noteText = (waveSimState.stall && c.valid)
        ? `FORCE STALL active (READY=0): VALID held HIGH and payload (${c.data}) frozen at T${c.t} — clock holds here until stall is switched OFF.`
        : (waveSimState.stall && !c.valid)
          ? `FORCE STALL active (READY=0): Channel is idle (VALID=0) at T${c.t}, so no transfer is pending. ${c.note}`
          : c.note;

      const scenarioOpts = Object.keys(WaveSim.SCENARIOS).map((k) => (
        `<option value="${esc(k)}" ${waveSimState.key === k ? 'selected' : ''}>${esc(WaveSim.SCENARIOS[k].label)}</option>`
      )).join('');

      mount.innerHTML = `
        <div class="wavesim-box">
          <div class="wavesim-head">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="badge badge-primary">Live Waveform Lab</span>
              <select class="select" data-ws-scenario style="width:auto;padding:5px 10px;font-size:0.8rem" aria-label="AXI4 waveform scenario">
                ${scenarioOpts}
              </select>
            </div>
            <span class="badge ${isXfer ? 'badge-emerald' : isStall ? 'badge-rose' : 'badge-neutral'} mono">T${c.t}/${maxT} · ${esc(hsLabel)}</span>
          </div>

          <div class="wavesim-controls">
            <button class="wavesim-switch ${waveSimState.running ? 'on' : ''}" data-ws-clock type="button" aria-pressed="${waveSimState.running ? 'true' : 'false'}">
              <span class="ws-dot"></span>
              <span>CLOCK: ${waveSimState.running ? 'ON' : 'OFF'}</span>
            </button>
            <button class="wavesim-switch ${waveSimState.stall ? 'stall-on' : ''}" data-ws-stall type="button" aria-pressed="${waveSimState.stall ? 'true' : 'false'}">
              <span class="ws-dot"></span>
              <span>FORCE STALL: ${waveSimState.stall ? 'ON' : 'OFF'}</span>
            </button>
            <button class="btn btn-sm" data-ws-prev type="button" ${waveSimState.idx <= 0 ? 'disabled' : ''}>◀ Prev</button>
            <button class="btn btn-sm" data-ws-next type="button" ${waveSimState.idx >= maxT ? 'disabled' : ''}>Next ▶</button>
            <button class="btn btn-sm" data-ws-reset type="button">↺ Reset</button>
            <select class="select" data-ws-speed style="width:auto;padding:5px 9px;font-size:0.78rem" aria-label="Clock speed">
              ${[600, 1100, 1600, 2200].map((ms) => `<option value="${ms}" ${waveSimState.speedMs === ms ? 'selected' : ''}>${ms}ms/clk</option>`).join('')}
            </select>
          </div>

          <div class="wavesim-strip">
            <div class="wavesim-stat">
              <div class="wavesim-stat-lbl">Clock</div>
              <div class="wavesim-stat-val">T${c.t}</div>
            </div>
            <div class="wavesim-stat">
              <div class="wavesim-stat-lbl">Phase</div>
              <div class="wavesim-stat-val">${esc(phaseLabel)}</div>
            </div>
            <div class="wavesim-stat">
              <div class="wavesim-stat-lbl">Address / ID</div>
              <div class="wavesim-stat-val">${esc(c.addr)}</div>
            </div>
            <div class="wavesim-stat">
              <div class="wavesim-stat-lbl">Beat</div>
              <div class="wavesim-stat-val">${esc(c.beat)}</div>
            </div>
            <div class="wavesim-stat">
              <div class="wavesim-stat-lbl">Data / Cmd</div>
              <div class="wavesim-stat-val">${esc(c.data)}</div>
            </div>
            <div class="wavesim-stat">
              <div class="wavesim-stat-lbl">WSTRB / RESP</div>
              <div class="wavesim-stat-val">${esc(c.resp)}</div>
            </div>
            <div class="wavesim-stat">
              <div class="wavesim-stat-lbl">Handshake</div>
              <div class="wavesim-stat-val" style="color:${hsColor}">${esc(hsLabel)}</div>
            </div>
          </div>

          <div class="wavesim-svg-wrap">
            ${WaveSim.buildWaveSvg(sc, waveSimState.idx, waveSimState.stall)}
          </div>

          <div class="wavesim-note ${noteClass}">
            ${esc(noteText)}
          </div>
        </div>
      `;

      // Preserve scroll and keep active rising-edge column visible on narrow mobile viewports
      const newWrap = mount.querySelector('.wavesim-svg-wrap');
      if (newWrap) {
        newWrap.scrollLeft = prevScrollLeft;
        const colLeft = 104 + waveSimState.idx * 68;
        const colRight = colLeft + 68;
        if (colLeft < newWrap.scrollLeft + 96) {
          newWrap.scrollLeft = Math.max(0, colLeft - 110);
        } else if (colRight > newWrap.scrollLeft + newWrap.clientWidth - 16) {
          newWrap.scrollLeft = colRight - newWrap.clientWidth + 24;
        }
      }

      mount.querySelector('[data-ws-scenario]').addEventListener('change', (e) => {
        const nextKey = e.target.value;
        stopWaveSimInterval();
        waveSimState.key = WaveSim.SCENARIOS[nextKey] ? nextKey : 'write_stall';
        waveSimState.idx = 0;
        waveSimState.running = false;
        waveSimState.stall = false;
        waveSimCtx = `${readerCtx.protocolId}::${readerCtx.chapterId}::${waveSimState.key}`;
        renderWaveSim(mount, 'data-ws-scenario');
      });

      mount.querySelector('[data-ws-clock]').addEventListener('click', () => {
        if (waveSimState.running) {
          stopWaveSimInterval();
          waveSimState.running = false;
          renderWaveSim(mount, 'data-ws-clock');
        } else {
          startWaveSim(mount, 'data-ws-clock');
        }
      });

      mount.querySelector('[data-ws-stall]').addEventListener('click', () => {
        waveSimState.stall = !waveSimState.stall;
        renderWaveSim(mount, 'data-ws-stall');
      });

      mount.querySelector('[data-ws-prev]').addEventListener('click', () => {
        if (waveSimState.idx > 0) {
          waveSimState.idx -= 1;
          renderWaveSim(mount, waveSimState.idx > 0 ? 'data-ws-prev' : 'data-ws-next');
        }
      });

      mount.querySelector('[data-ws-next]').addEventListener('click', () => {
        if (waveSimState.idx < maxT) {
          waveSimState.idx += 1;
          if (waveSimState.idx >= maxT && waveSimState.running) {
            stopWaveSimInterval();
            waveSimState.running = false;
          }
          renderWaveSim(mount, waveSimState.idx < maxT ? 'data-ws-next' : 'data-ws-reset');
        }
      });

      mount.querySelector('[data-ws-reset]').addEventListener('click', () => {
        stopWaveSimInterval();
        waveSimState.idx = 0;
        waveSimState.running = false;
        waveSimState.stall = false;
        renderWaveSim(mount, 'data-ws-clock');
      });

      mount.querySelector('[data-ws-speed]').addEventListener('change', (e) => {
        waveSimState.speedMs = Math.max(250, Math.min(4000, Number(e.target.value) || 1100));
        if (waveSimState.running) {
          stopWaveSimInterval();
          waveSimTimer = setInterval(() => advanceWaveSim(mount), waveSimState.speedMs);
        }
      });

      if (focusAttr) {
        const focusEl = mount.querySelector(`[${focusAttr}]`);
        if (focusEl && !focusEl.disabled) {
          try { focusEl.focus({ preventScroll: true }); } catch (err) {}
        }
      }
    }

    function mountWaveSims() {
      const mounts = document.querySelectorAll('#view-reader [data-axi-wavesim]');
      if (!mounts.length) {
        teardownWaveSim();
        return;
      }
      const el = mounts[0];
      const rawKey = el.dataset.axiWavesim || 'write_stall';
      const defaultKey = WaveSim.SCENARIOS[rawKey] ? rawKey : 'write_stall';
      const chapterCtxPrefix = `${readerCtx.protocolId}::${readerCtx.chapterId}::`;
      stopWaveSimInterval();
      waveSimState.running = false;
      if (!waveSimCtx.startsWith(chapterCtxPrefix)) {
        waveSimState.key = defaultKey;
        waveSimState.idx = 0;
        waveSimState.stall = false;
        waveSimCtx = `${chapterCtxPrefix}${defaultKey}`;
      }
      renderWaveSim(el);
    }

    // ----------------------------------------------------------------------
    // Interactive VC SpyGlass CDC Error Guide & Verilog Fix Lab Controller
    // ----------------------------------------------------------------------
    let cdcLabState = {
      errId: 'unsync',
      mode: 'buggy', // 'buggy' | 'fixed' | 'compare'
      stepIdx: 0
    };

    function renderCdcLab(mount, focusSel = '') {
      if (!mount || !CdcLab || !Array.isArray(CdcLab.ERRORS) || !CdcLab.ERRORS.length) return;
      const errObj = CdcLab.ERRORS.find((e) => e.id === cdcLabState.errId) || CdcLab.ERRORS[0];
      cdcLabState.errId = errObj.id;
      const isFixed = cdcLabState.mode === 'fixed';
      const isCompare = cdcLabState.mode === 'compare';
      const steps = isFixed ? errObj.fixedSteps : errObj.buggySteps;
      if (cdcLabState.stepIdx >= steps.length) cdcLabState.stepIdx = 0;

      const tabsHtml = CdcLab.ERRORS.map((e) => `
        <button class="cdclab-tab ${e.id === errObj.id ? 'active' : ''}" data-cdc-tab="${esc(e.id)}" type="button">
          <span>${esc(e.tab)}</span>
        </button>
      `).join('');

      const stepsHtml = steps.map((s, i) => `
        <button class="cdclab-step ${i === cdcLabState.stepIdx ? 'active ' + (isFixed ? 'fixed' : 'buggy') : ''}" data-cdc-step="${i}" type="button">
          <span class="st-num">${isFixed ? 'Fix' : 'Fail'} Step ${i + 1}</span>
          <span>${esc(s)}</span>
        </button>
      `).join('');

      const copyCodeBtn = (key, label) => `<button class="btn btn-sm btn-ghost" data-cdc-copy="${key}" type="button" style="padding:2px 8px;font-size:0.68rem">${label}</button>`;

      const codeSectionHtml = isCompare
        ? `
          <div class="cdclab-code-grid">
            <div class="cdclab-code-card buggy">
              <div class="cdclab-code-head"><span>❌ BUGGY VERILOG / SDC</span>${copyCodeBtn('buggy', 'Copy')}</div>
              <pre><code>${esc(errObj.buggyCode)}</code></pre>
            </div>
            <div class="cdclab-code-card fixed">
              <div class="cdclab-code-head"><span>✅ FIXED VERILOG / SDC</span>${copyCodeBtn('fixed', 'Copy')}</div>
              <pre><code>${esc(errObj.fixedCode)}</code></pre>
            </div>
          </div>
        `
        : isFixed
          ? `
            <div class="cdclab-code-card fixed">
              <div class="cdclab-code-head"><span>✅ FIXED VERILOG / SDC</span>${copyCodeBtn('fixed', 'Copy Fixed Code')}</div>
              <pre><code>${esc(errObj.fixedCode)}</code></pre>
            </div>
          `
          : `
            <div class="cdclab-code-card buggy">
              <div class="cdclab-code-head"><span>❌ BUGGY VERILOG / SDC (Triggers ${esc(errObj.rule)})</span>${copyCodeBtn('buggy', 'Copy Buggy')}</div>
              <pre><code>${esc(errObj.buggyCode)}</code></pre>
            </div>
          `;

      mount.innerHTML = `
        <div class="cdclab-box">
          <div class="cdclab-tabs" role="tablist" aria-label="CDC error types">${tabsHtml}</div>

          <div class="cdclab-head">
            <div style="flex:1;min-width:240px">
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:4px">
                <span class="badge ${errObj.severity === 'CRITICAL' ? 'badge-rose' : 'badge-amber'}">${esc(errObj.severity)}</span>
                <span class="badge badge-neutral mono">${esc(errObj.rule)}</span>
              </div>
              <h3 style="margin:0 0 4px;font-size:1.05rem">${esc(errObj.title)}</h3>
              <p style="margin:0;font-size:0.84rem;color:var(--text-2)">${esc(errObj.shortDesc)}</p>
            </div>
            <div class="cdclab-toggle-group" role="group" aria-label="View buggy or fixed">
              <button class="cdclab-mode-btn buggy ${cdcLabState.mode === 'buggy' ? 'active' : ''}" data-cdc-mode="buggy" type="button">BUGGY ❌</button>
              <button class="cdclab-mode-btn fixed ${cdcLabState.mode === 'fixed' ? 'active' : ''}" data-cdc-mode="fixed" type="button">FIXED ✅</button>
              <button class="cdclab-mode-btn compare ${cdcLabState.mode === 'compare' ? 'active' : ''}" data-cdc-mode="compare" type="button">Compare Diff</button>
            </div>
          </div>

          ${isCompare ? `
            <div class="cdclab-code-grid">
              <div>
                <div style="font-size:0.7rem;font-weight:800;color:var(--rose);margin-bottom:4px;font-family:var(--font-mono)">BEFORE — BUGGY TOPOLOGY</div>
                <div class="cdclab-svg-wrap">${errObj.buildSvg(false)}</div>
              </div>
              <div>
                <div style="font-size:0.7rem;font-weight:800;color:var(--emerald);margin-bottom:4px;font-family:var(--font-mono)">AFTER — FIXED TOPOLOGY</div>
                <div class="cdclab-svg-wrap">${errObj.buildSvg(true)}</div>
              </div>
            </div>
          ` : `
            <div class="cdclab-svg-wrap">
              ${errObj.buildSvg(isFixed)}
            </div>
          `}

          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap">
              <span style="font-size:0.72rem;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:var(--text-3)">
                ${isFixed ? 'How the Fix Works (click any step)' : 'How the Error Happens (click any step)'}
              </span>
              <button class="btn btn-sm" data-cdc-nextstep type="button">Next Step → (${cdcLabState.stepIdx + 1}/${steps.length})</button>
            </div>
            <div class="cdclab-steps">${stepsHtml}</div>
          </div>

          ${codeSectionHtml}

          <div class="cdclab-tip">
            <strong>Sign-Off / Constraint Tip:</strong> ${esc(errObj.sgdcTip)}
          </div>
        </div>
      `;

      mount.querySelectorAll('[data-cdc-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          cdcLabState.errId = b.dataset.cdcTab;
          cdcLabState.stepIdx = 0;
          renderCdcLab(mount, `[data-cdc-tab="${cdcLabState.errId}"]`);
        });
      });
      mount.querySelectorAll('[data-cdc-mode]').forEach((b) => {
        b.addEventListener('click', () => {
          cdcLabState.mode = b.dataset.cdcMode;
          cdcLabState.stepIdx = 0;
          renderCdcLab(mount, `[data-cdc-mode="${cdcLabState.mode}"]`);
        });
      });
      mount.querySelectorAll('[data-cdc-step]').forEach((b) => {
        b.addEventListener('click', () => {
          cdcLabState.stepIdx = Number(b.dataset.cdcStep) || 0;
          renderCdcLab(mount, `[data-cdc-step="${cdcLabState.stepIdx}"]`);
        });
      });
      const nextBtn = mount.querySelector('[data-cdc-nextstep]');
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          cdcLabState.stepIdx = (cdcLabState.stepIdx + 1) % steps.length;
          renderCdcLab(mount, '[data-cdc-nextstep]');
        });
      }
      mount.querySelectorAll('[data-cdc-copy]').forEach((b) => {
        b.addEventListener('click', () => {
          const text = b.dataset.cdcCopy === 'fixed' ? errObj.fixedCode : errObj.buggyCode;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(
              () => toast('Verilog / SDC code copied!', 'success'),
              () => toast('Clipboard unavailable — select code manually.', 'warning')
            );
          } else {
            toast('Clipboard unavailable — select code manually.', 'warning');
          }
        });
      });

      if (focusSel) {
        const fel = mount.querySelector(focusSel);
        if (fel) {
          try { fel.focus({ preventScroll: true }); } catch (e) {}
        }
      }
    }

    function mountCdcLabs() {
      const mounts = document.querySelectorAll('#view-reader [data-cdc-errorlab]');
      if (!mounts.length) return;
      mounts.forEach((el) => {
        const startId = el.dataset.cdcErrorlab;
        if (startId && !cdcLabState._inited) {
          cdcLabState.errId = startId;
          cdcLabState._inited = true;
        }
        renderCdcLab(el);
      });
    }

    // ----------------------------------------------------------------------
    // Interactive Verilog Clock Diagrams & Visual Bug-Fix Lab Controller
    // ----------------------------------------------------------------------
    let vlogLabState = {
      labId: 'nba_shift',
      mode: 'buggy', // 'buggy' | 'fixed' | 'compare'
      stepIdx: 0,
      _inited: false
    };

    function renderVlogLab(mount, focusSel = '') {
      if (!mount || !VlogLab || !Array.isArray(VlogLab.LABS) || !VlogLab.LABS.length) return;
      const lab = VlogLab.LABS.find((l) => l.id === vlogLabState.labId) || VlogLab.LABS[0];
      vlogLabState.labId = lab.id;
      const isFixed = vlogLabState.mode === 'fixed';
      const isCompare = vlogLabState.mode === 'compare';
      const maxSteps = Math.min(lab.tracksBuggy[0].vals.length, lab.tracksFixed[0].vals.length);
      if (vlogLabState.stepIdx >= maxSteps) vlogLabState.stepIdx = 0;
      if (vlogLabState.stepIdx < 0) vlogLabState.stepIdx = 0;
      const idx = vlogLabState.stepIdx;

      const tabsHtml = VlogLab.LABS.map((l) => `
        <button class="cdclab-tab ${l.id === lab.id ? 'active' : ''}" data-vl-tab="${esc(l.id)}" type="button">
          <span>${esc(l.tab)}</span>
        </button>
      `).join('');

      const cycleBtnsHtml = Array.from({ length: maxSteps }, (_, i) => `
        <button class="btn btn-sm ${i === idx ? 'btn-primary' : ''}" data-vl-step="${i}" type="button" style="min-width:44px;font-family:var(--font-mono)">T${i}</button>
      `).join('');

      const copyBtn = (which, label) => `<button class="btn btn-sm btn-ghost" data-vl-copy="${which}" type="button" style="padding:2px 8px;font-size:0.68rem">${label}</button>`;

      const waveHtml = isCompare
        ? `
          <div class="cdclab-code-grid">
            <div>
              <div style="font-size:0.7rem;font-weight:800;color:var(--rose);margin-bottom:4px;font-family:var(--font-mono)">${esc(lab.buggyLabel)}</div>
              <div class="cdclab-svg-wrap">${VlogLab.buildClockWaveSvg(lab.tracksBuggy, idx, esc(lab.title + ' — ' + lab.buggyLabel))}</div>
              <div class="cdclab-tip" style="margin-top:6px;border-left-color:var(--rose)"><strong>T${idx}:</strong> ${esc(lab.notesBuggy[idx] || '')}</div>
            </div>
            <div>
              <div style="font-size:0.7rem;font-weight:800;color:var(--emerald);margin-bottom:4px;font-family:var(--font-mono)">${esc(lab.fixedLabel)}</div>
              <div class="cdclab-svg-wrap">${VlogLab.buildClockWaveSvg(lab.tracksFixed, idx, esc(lab.title + ' — ' + lab.fixedLabel))}</div>
              <div class="cdclab-tip" style="margin-top:6px;border-left-color:var(--emerald)"><strong>T${idx}:</strong> ${esc(lab.notesFixed[idx] || '')}</div>
            </div>
          </div>
        `
        : `
          <div class="cdclab-svg-wrap">
            ${VlogLab.buildClockWaveSvg(isFixed ? lab.tracksFixed : lab.tracksBuggy, idx, esc(lab.title))}
          </div>
          <div class="cdclab-tip" style="border-left-color:${isFixed ? 'var(--emerald)' : 'var(--rose)'}">
            <strong>T${idx} Explanation:</strong> ${esc((isFixed ? lab.notesFixed : lab.notesBuggy)[idx] || '')}
          </div>
        `;

      const codeHtml = isCompare
        ? `
          <div class="cdclab-code-grid">
            <div class="cdclab-code-card buggy">
              <div class="cdclab-code-head"><span>${esc(lab.buggyLabel)}</span>${copyBtn('buggy', 'Copy')}</div>
              <pre><code>${esc(lab.buggyCode)}</code></pre>
            </div>
            <div class="cdclab-code-card fixed">
              <div class="cdclab-code-head"><span>${esc(lab.fixedLabel)}</span>${copyBtn('fixed', 'Copy')}</div>
              <pre><code>${esc(lab.fixedCode)}</code></pre>
            </div>
          </div>
        `
        : isFixed
          ? `
            <div class="cdclab-code-card fixed">
              <div class="cdclab-code-head"><span>${esc(lab.fixedLabel)}</span>${copyBtn('fixed', 'Copy Verilog')}</div>
              <pre><code>${esc(lab.fixedCode)}</code></pre>
            </div>
          `
          : `
            <div class="cdclab-code-card buggy">
              <div class="cdclab-code-head"><span>${esc(lab.buggyLabel)}</span>${copyBtn('buggy', 'Copy Verilog')}</div>
              <pre><code>${esc(lab.buggyCode)}</code></pre>
            </div>
          `;

      mount.innerHTML = `
        <div class="cdclab-box">
          <div class="cdclab-tabs" role="tablist" aria-label="Interactive Verilog labs">${tabsHtml}</div>

          <div class="cdclab-head">
            <div style="flex:1;min-width:240px">
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:4px">
                <span class="badge badge-emerald">IEEE 1364</span>
                <span class="badge badge-neutral mono">T0–T${maxSteps - 1} Clock Lab</span>
              </div>
              <h3 style="margin:0 0 4px;font-size:1.05rem">${esc(lab.title)}</h3>
              <p style="margin:0;font-size:0.84rem;color:var(--text-2)">${esc(lab.shortDesc)}</p>
            </div>
            <div class="cdclab-toggle-group" role="group" aria-label="Compare Verilog modes">
              <button class="cdclab-mode-btn buggy ${vlogLabState.mode === 'buggy' ? 'active' : ''}" data-vl-mode="buggy" type="button">${esc(lab.buggyLabel.split('—')[0].trim())}</button>
              <button class="cdclab-mode-btn fixed ${vlogLabState.mode === 'fixed' ? 'active' : ''}" data-vl-mode="fixed" type="button">${esc(lab.fixedLabel.split('—')[0].trim())}</button>
              <button class="cdclab-mode-btn compare ${vlogLabState.mode === 'compare' ? 'active' : ''}" data-vl-mode="compare" type="button">Compare Both</button>
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <button class="btn btn-sm" data-vl-prev type="button" ${idx === 0 ? 'disabled' : ''}>◀ Prev</button>
              ${cycleBtnsHtml}
              <button class="btn btn-sm" data-vl-next type="button" ${idx >= maxSteps - 1 ? 'disabled' : ''}>Next Edge ▶</button>
            </div>
            <button class="btn btn-sm btn-ghost" data-vl-reset type="button">↺ Reset to T0</button>
          </div>

          ${waveHtml}
          ${codeHtml}
        </div>
      `;

      mount.querySelectorAll('[data-vl-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          vlogLabState.labId = b.dataset.vlTab;
          vlogLabState.stepIdx = 0;
          renderVlogLab(mount, `[data-vl-tab="${vlogLabState.labId}"]`);
        });
      });
      mount.querySelectorAll('[data-vl-mode]').forEach((b) => {
        b.addEventListener('click', () => {
          vlogLabState.mode = b.dataset.vlMode;
          renderVlogLab(mount, `[data-vl-mode="${vlogLabState.mode}"]`);
        });
      });
      mount.querySelectorAll('[data-vl-step]').forEach((b) => {
        b.addEventListener('click', () => {
          vlogLabState.stepIdx = Number(b.dataset.vlStep) || 0;
          renderVlogLab(mount, `[data-vl-step="${vlogLabState.stepIdx}"]`);
        });
      });
      const vlPrev = mount.querySelector('[data-vl-prev]');
      if (vlPrev) {
        vlPrev.addEventListener('click', () => {
          if (vlogLabState.stepIdx > 0) {
            vlogLabState.stepIdx -= 1;
            renderVlogLab(mount, vlogLabState.stepIdx === 0 ? `[data-vl-step="0"]` : '[data-vl-prev]');
          }
        });
      }
      const vlNext = mount.querySelector('[data-vl-next]');
      if (vlNext) {
        vlNext.addEventListener('click', () => {
          if (vlogLabState.stepIdx < maxSteps - 1) {
            vlogLabState.stepIdx += 1;
            renderVlogLab(mount, vlogLabState.stepIdx >= maxSteps - 1 ? `[data-vl-step="${vlogLabState.stepIdx}"]` : '[data-vl-next]');
          }
        });
      }
      const vlReset = mount.querySelector('[data-vl-reset]');
      if (vlReset) {
        vlReset.addEventListener('click', () => {
          vlogLabState.stepIdx = 0;
          renderVlogLab(mount, '[data-vl-reset]');
        });
      }
      mount.querySelectorAll('[data-vl-copy]').forEach((b) => {
        b.addEventListener('click', () => {
          const text = b.dataset.vlCopy === 'fixed' ? lab.fixedCode : lab.buggyCode;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(
              () => toast('Verilog code copied!', 'success'),
              () => toast('Clipboard unavailable — select code manually.', 'warning')
            );
          } else {
            toast('Clipboard unavailable — select code manually.', 'warning');
          }
        });
      });

      if (focusSel) {
        const fel = mount.querySelector(focusSel);
        if (fel) {
          try { fel.focus({ preventScroll: true }); } catch (e) {}
        }
      }
    }

    function mountVlogLabs() {
      const mounts = document.querySelectorAll('#view-reader [data-vlog-lab]');
      if (!mounts.length) return;
      mounts.forEach((el) => {
        const startId = el.dataset.vlogLab;
        if (startId && !vlogLabState._inited) {
          vlogLabState.labId = startId;
          vlogLabState._inited = true;
        }
        renderVlogLab(el);
      });
    }

    function markSectionViewed(protoId, chId, secId) {
      if (!secId) return;
      const ch = Content.findChapter(protoId, chId);
      const cp = ensureChapterProgress(protoId, chId);
      if (cp.viewedSections.includes(secId)) {
        return; // Avoid redundant IndexedDB writes during continuous scrolling
      }
      cp.viewedSections.push(secId);
      cp.readingPct = Math.round((cp.viewedSections.length / Math.max(1, ch.sections.length)) * 100);
      cp.updatedAt = Date.now();
      saveState();

      const card = document.querySelector(`[data-section-id="${PM.Sec.cssEsc(secId)}"]`);
      if (card) {
        card.classList.add('viewed');
        const badge = card.querySelector('.sec-viewed-badge');
        if (badge) {
          badge.className = 'badge badge-emerald sec-viewed-badge';
          badge.textContent = '✓ Viewed';
        }
      }

      const outlineItem = document.querySelector(`.outline-item[data-outline-sec="${PM.Sec.cssEsc(secId)}"]`);
      if (outlineItem) outlineItem.classList.add('viewed');

      updateReaderStatsUI();
    }

    function setActiveOutlineSection(secId) {
      if (!secId || secId === activeSectionId) return;
      activeSectionId = secId;
      if (state && state.lastSession && state.lastSession.protocolId === readerCtx.protocolId && state.lastSession.chapterId === readerCtx.chapterId) {
        state.lastSession.sectionId = secId;
        scheduleSave(600);
      }
      document.querySelectorAll('.outline-item[data-outline-sec]').forEach((item) => {
        item.classList.toggle('active', item.dataset.outlineSec === secId);
      });
    }

    function updateReaderStatsUI() {
      const proto = Content.findProtocol(readerCtx.protocolId);
      const ch = Content.findChapter(readerCtx.protocolId, readerCtx.chapterId);
      const cp = ensureChapterProgress(proto.id, ch.id);
      const eligibleAll = Questions.forViewedSections(proto.name, ch.id, cp.viewedSections, 'all');

      const pill = document.getElementById('readerViewedInfo');
      if (pill) {
        const allRead = cp.viewedSections.length >= ch.sections.length;
        pill.textContent = `${cp.viewedSections.length}/${ch.sections.length} sections viewed • ${eligibleAll.length} eligible MCQs${allRead ? ' • All read ✓' : ''}`;
      }
      const progBar = document.getElementById('readerChapterProg');
      if (progBar) progBar.style.width = `${cp.readingPct}%`;
      const pctText = document.getElementById('readerChapterPct');
      if (pctText) pctText.textContent = `${cp.readingPct}%`;
      const depthEl = document.getElementById('readerMaxScrollPct');
      if (depthEl) depthEl.textContent = `${cp.maxScrollPct || 0}%`;

      // Gently elevate Mark Complete button when every section has been viewed
      const markBtn = document.getElementById('markCompleteBtn');
      if (markBtn && !cp.completed && cp.viewedSections.length >= ch.sections.length) {
        markBtn.classList.add('btn-primary');
      }
    }

    function scheduleScrollSave() {
      if (scrollSaveTimer) clearTimeout(scrollSaveTimer);
      scrollSaveTimer = setTimeout(() => {
        scrollSaveTimer = null;
        if (currentView === 'reader') saveState();
      }, 650);
    }

    function setupSectionObserver(protoId, chId) {
      teardownObserver();
      activeSectionId = null;
      const ch = Content.findChapter(protoId, chId);
      const sections = document.querySelectorAll('#view-reader .study-section');
      if (!sections.length) return;

      // Always mark first section viewed & active as soon as user opens chapter
      if (ch.sections[0]) {
        markSectionViewed(protoId, chId, ch.sections[0].id);
        setActiveOutlineSection(ch.sections[0].id);
      }

      if ('IntersectionObserver' in window) {
        sectionObserver = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && entry.intersectionRatio >= 0.2) {
              const sid = entry.target.dataset.sectionId;
              if (sid) markSectionViewed(protoId, chId, sid);
            }
          });
        }, { threshold: [0.2, 0.45] });
        sections.forEach((el) => sectionObserver.observe(el));
      }
    }

    function updateScrollProgressBar() {
      const rail = document.getElementById('readingProgressRail');
      const fill = document.getElementById('readingProgressFill');
      const chip = document.getElementById('readingPctChip');
      if (currentView !== 'reader') {
        rail.classList.add('hidden');
        if (chip) chip.classList.add('hidden');
        return;
      }
      rail.classList.remove('hidden');
      if (chip) chip.classList.remove('hidden');

      const doc = document.documentElement;
      const scrollTop = Math.max(0, window.scrollY || doc.scrollTop || 0);
      const maxScroll = doc.scrollHeight - window.innerHeight;
      // Short chapters that fit cleanly on screen count as 100% scrolled
      const pct = maxScroll <= 40 ? 100 : Math.min(100, Math.max(0, Math.round((scrollTop / maxScroll) * 100)));

      fill.style.width = `${pct}%`;
      if (chip) chip.textContent = `${pct}% read`;

      // Persist deepest scroll depth & last position (debounced for Android performance)
      const cp = ensureChapterProgress(readerCtx.protocolId, readerCtx.chapterId);
      let dirty = false;
      if (pct > (cp.maxScrollPct || 0)) {
        cp.maxScrollPct = pct;
        dirty = true;
      }
      if (Math.abs((cp.lastScrollY || 0) - Math.round(scrollTop)) > 24) {
        cp.lastScrollY = Math.round(scrollTop);
        dirty = true;
      }
      if (dirty) {
        cp.updatedAt = Date.now();
        const depthEl = document.getElementById('readerMaxScrollPct');
        if (depthEl) depthEl.textContent = `${cp.maxScrollPct}%`;
        scheduleScrollSave();
      }

      // Scroll-spy active section + viewed fallback for older mobile browsers
      const spyLine = window.innerHeight * 0.34;
      let currentSec = null;
      const secEls = document.querySelectorAll('#view-reader .study-section');
      secEls.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= spyLine && rect.bottom >= 80) {
          currentSec = el.dataset.sectionId;
        }
        if (rect.top < window.innerHeight * 0.78 && rect.bottom > 80) {
          markSectionViewed(readerCtx.protocolId, readerCtx.chapterId, el.dataset.sectionId);
        }
      });
      if (!currentSec && pct >= 98 && secEls.length) {
        currentSec = secEls[secEls.length - 1].dataset.sectionId;
      }
      if (currentSec) setActiveOutlineSection(currentSec);
    }

    function onWindowScroll() {
      if (scrollRafId !== null) return;
      scrollRafId = requestAnimationFrame(() => {
        scrollRafId = null;
        updateScrollProgressBar();
      });
    }

    // ----------------------------------------------------------------------
    // Navigation
    // ----------------------------------------------------------------------
    function openMobileSidebar() {
      const sb = document.getElementById('sidebar');
      const bd = document.getElementById('sidebarBackdrop');
      const mb = document.getElementById('menuBtn');
      if (sb) sb.classList.add('open');
      if (bd) bd.classList.add('open');
      if (mb) { mb.setAttribute('aria-expanded', 'true'); mb.setAttribute('aria-label', 'Close menu'); }
      document.body.classList.add('pm-nav-open');
    }

    function closeMobileSidebar() {
      const sb = document.getElementById('sidebar');
      const bd = document.getElementById('sidebarBackdrop');
      const mb = document.getElementById('menuBtn');
      if (sb) sb.classList.remove('open');
      if (bd) bd.classList.remove('open');
      if (mb) { mb.setAttribute('aria-expanded', 'false'); mb.setAttribute('aria-label', 'Open menu'); }
      document.body.classList.remove('pm-nav-open');
    }

    function switchView(view, opts = {}) {
      // Auto-pause reading timer when leaving Read Mode
      if (currentView === 'reader' && view !== 'reader') {
        pauseTimer();
        teardownObserver();
        teardownWaveSim();
      }
      if (currentView === 'labs' && view !== 'labs') {
        teardownWaveSim();
        if (PM.EngLabs && PM.EngLabs.stop) PM.EngLabs.stop();
        if (PM.LowPowerLab && PM.LowPowerLab.stop) PM.LowPowerLab.stop();
        if (PM.CheatLab && PM.CheatLab.stop) PM.CheatLab.stop();
        if (PM.WaveformEngine && PM.WaveformEngine.stop) PM.WaveformEngine.stop();
        if (PM.InterviewPlus && PM.InterviewPlus.stopMockTimer) PM.InterviewPlus.stopMockTimer();
        if (PM.RtlInterviewSim && PM.RtlInterviewSim.stop) PM.RtlInterviewSim.stop();
        const lm = document.getElementById('labsMount');
        if (lm) lm.textContent = '';
      }
      if (currentView === 'bughunt' && view !== 'bughunt') {
        if (PM.BugHunt && PM.BugHunt.stop) PM.BugHunt.stop();
        if (PM.LintLab && PM.LintLab.stop) PM.LintLab.stop();
        const bm = document.getElementById('bhMount');
        if (bm) bm.textContent = '';
      }
      if (currentView === 'search' && view !== 'search') {
        const sm = document.getElementById('view-search');
        if (sm) sm.textContent = '';
      }
      if (currentView === 'notebook' && view !== 'notebook') {
        const nm = document.getElementById('view-notebook');
        if (nm) nm.textContent = '';
      }
      if (currentView === 'graph' && view !== 'graph') {
        const gm = document.getElementById('view-graph');
        if (gm) gm.textContent = '';
      }
      if (currentView === 'review' && view !== 'review') {
        const rm = document.getElementById('view-review');
        if (rm) rm.textContent = '';
      }
      if (currentView === 'daily' && view !== 'daily') {
        const dm = document.getElementById('view-daily');
        if (dm) dm.textContent = '';
      }
      if (currentView === 'ivenv' && view !== 'ivenv') {
        const im = document.getElementById('view-ivenv');
        if (im) im.textContent = '';
      }

      currentView = view;
      closeMobileSidebar();

      // Persist exact active view so refreshing stays on the same page
      state.lastView = view;
      try {
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', '#' + view);
        } else {
          window.location.hash = view;
        }
      } catch (err) {}
      saveState();

      document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
      const target = document.getElementById(`view-${view}`);
      if (target) target.classList.add('active');

      document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.view === view);
      });

      const titles = {
        dashboard: 'Dashboard',
        search: 'Global Engineering Search',
        notebook: 'Engineering Notebook',
        graph: 'Protocol Knowledge Graph',
        review: 'RTL Code Review Simulator',
        daily: 'Daily Engineering Challenge',
        ivenv: 'Interview Prep Environment',
        library: 'Protocol Library',
        reader: 'Read Mode',
        assessment: 'Assessment Lab',
        interview: 'Interview Questions Bank',
        progress: 'My Progress & Analytics',
        bookmarks: 'Bookmarks & Notes',
        labs: 'Engineering Labs',
        bughunt: 'Bug Hunter & Lint',
        roadmap: 'Personalized Roadmap',
        settings: 'Settings & Data Management'
      };
      document.getElementById('topbarTitle').textContent = titles[view] || 'PROTOCOL MASTERY';

      document.getElementById('readingProgressRail').classList.toggle('hidden', view !== 'reader');
      const pctChip = document.getElementById('readingPctChip');
      if (pctChip) pctChip.classList.toggle('hidden', view !== 'reader');
      if (view !== 'reader' && scrollSaveTimer) {
        clearTimeout(scrollSaveTimer);
        scrollSaveTimer = null;
        saveState();
      }
      syncTimerUI();
      updateChrome();

      if (view === 'dashboard') renderDashboard();
      if (view === 'search') renderSearchView();
      if (view === 'notebook') renderNotebookView();
      if (view === 'graph') renderGraphView();
      if (view === 'review') renderReviewView();
      if (view === 'daily') renderDailyView();
      if (view === 'ivenv') renderIvEnvView();
      if (view === 'library') renderLibrary();
      if (view === 'reader') openReader(opts.protocolId || readerCtx.protocolId, opts.chapterId || readerCtx.chapterId, false, Boolean(opts.restoreScroll));
      if (view === 'assessment') renderAssessmentView();
      if (view === 'interview') renderInterviewView();
      if (view === 'progress') renderProgressView();
      if (view === 'bookmarks') renderBookmarksView();
      if (view === 'labs') renderLabsView();
      if (view === 'bughunt') renderBugHuntView();
      if (view === 'roadmap') renderRoadmapView();
      if (view === 'settings') renderSettingsView();

      if (!opts.restoreScroll) {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    }

    // ----------------------------------------------------------------------
    // View: Dashboard
    // ----------------------------------------------------------------------
    function renderDashboard() {
      const el = document.getElementById('view-dashboard');
      const stats = computeOverallStats();
      const rec = recommendedChapter();
      const todaySec = (state.activity[DB.todayKey()] && state.activity[DB.todayKey()].seconds) || 0;
      const goalMin = Number(state.settings.dailyGoalMinutes) || 30;
      const todayMin = Math.floor(todaySec / 60);
      const goalPct = Math.min(100, Math.round((todayMin / Math.max(1, goalMin)) * 100));

      const contProto = state.lastSession ? Content.findProtocol(state.lastSession.protocolId) : rec.protocol;
      const contCh = state.lastSession ? Content.findChapter(contProto.id, state.lastSession.chapterId) : rec.chapter;

      // 7-day chart
      const days = [];
      let maxMin = 10;
      for (let i = 6; i >= 0; i--) {
        const k = DB.dateKeyOffset(i);
        const mins = Math.round(((state.activity[k] && state.activity[k].seconds) || 0) / 60);
        if (mins > maxMin) maxMin = mins;
        const dObj = new Date(); dObj.setDate(dObj.getDate() - i);
        days.push({ k, mins, label: i === 0 ? 'Today' : dObj.toLocaleDateString(undefined, { weekday: 'short' }), today: i === 0 });
      }

      const recent = state.assessments.concat(state.finalExams || [])
        .slice()
        .sort((a, b) => (b.date || 0) - (a.date || 0))
        .slice(0, 6);
      const qStats = Questions.statsSummary();
      const stuId = (state.profile && state.profile.studentId) ? state.profile.studentId : 'Not assigned yet';

      el.innerHTML = `
        <div class="hero-banner">
          <div class="hero-card">
            <div>
              <div class="hero-eyebrow">● Learn. Understand. Practice. Master. · ID: ${esc(stuId)}</div>
              <h1 class="hero-title">Welcome back, ${esc(state.profile ? state.profile.name : 'Engineer')}</h1>
              <p class="hero-desc">
                Master semiconductor protocols with section-aware 5-minute assessments, ${qStats.total} verified MCQs (BEGINNER–EXPERT), 50-MCQ final exams, and offline print-to-PDF certificates.
              </p>
            </div>
            <div class="hero-actions">
              <button class="btn btn-primary btn-lg" id="dashContinueBtn" type="button">Continue: ${esc(contProto.name)} →</button>
              <button class="btn btn-lg" id="dashLibBtn" type="button">Browse All ${Content.PROTOCOLS.length} Protocols</button>
              <button class="btn btn-lg btn-emerald" id="dashCertBtn" type="button">Download Certificates (${stats.certificatesEarned})</button>
            </div>
          </div>

          <div class="rec-card">
            <div>
              <span class="badge badge-emerald">Recommended Next</span>
              <h3 style="margin:10px 0 4px;font-size:1.1rem">${esc(rec.protocol.name)}</h3>
              <p style="margin:0;font-size:0.86rem;color:var(--text-2)">${esc(rec.chapter.title)}</p>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-3);margin-bottom:5px">
                <span>Overall Course Progress</span>
                <span class="mono">${stats.overallPct}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${stats.overallPct}%"></div></div>
              <div style="display:flex;justify-content:space-between;font-size:0.74rem;color:var(--text-3);margin:8px 0 4px">
                <span>Daily Goal (${todayMin}/${goalMin}m)</span>
                <span class="mono">${goalPct}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${goalPct}%"></div></div>
            </div>
            <button class="btn btn-sm btn-primary" id="dashRecBtn" type="button">Open Chapter</button>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Total Study Hours</div>
            <div class="kpi-value" style="color:var(--primary)">${fmtHoursMins(state.totalStudySeconds)}</div>
            <div class="kpi-foot">${todayMin}m today</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Courses Enrolled</div>
            <div class="kpi-value">${stats.protocolsStudied}<span style="font-size:0.86rem;color:var(--text-3)">/${Content.PROTOCOLS.length}</span></div>
            <div class="kpi-foot">${stats.protocolsCompleted} completed</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Overall Progress</div>
            <div class="kpi-value" style="color:var(--emerald)">${stats.overallPct}%</div>
            <div class="kpi-foot">${stats.chaptersCompleted}/${stats.totalChapters} chapters</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Assessment Avg</div>
            <div class="kpi-value" style="color:var(--violet)">${stats.avgScore == null ? '—' : stats.avgScore + '%'}</div>
            <div class="kpi-foot">${stats.totalQuestions} answered (${qStats.total} bank)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Certificates Earned</div>
            <div class="kpi-value" style="color:var(--amber)">${stats.certificatesEarned}</div>
            <div class="kpi-foot">${(state.finalExams || []).length} final exam attempt${(state.finalExams || []).length === 1 ? '' : 's'}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Learning Streak</div>
            <div class="kpi-value" style="color:var(--amber)">${getStreak()}d</div>
            <div class="kpi-foot">Keep studying daily</div>
          </div>
        </div>

        <div class="dash-grid-2">
          <div class="panel">
            <div class="section-head">
              <h2 class="section-title">7-Day Study Activity (Minutes)</h2>
              <span class="badge badge-neutral">${todayMin}m today</span>
            </div>
            <div class="bar-chart">
              ${days.map((d) => {
                const h = d.mins === 0 ? 5 : Math.max(14, Math.round((d.mins / maxMin) * 100));
                return `
                  <div class="bar-col" title="${d.k}: ${d.mins} min">
                    <span class="bar-val">${d.mins > 0 ? d.mins + 'm' : ''}</span>
                    <div class="bar-fill ${d.today && d.mins > 0 ? 'today' : d.mins > 0 ? 'active' : ''}" style="height:${h}%"></div>
                    <span class="bar-day">${esc(d.label)}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="panel">
            <div class="section-head">
              <h2 class="section-title">Category Completion</h2>
            </div>
            <div class="cat-bar-list">
              ${Content.CATEGORIES.map((cat) => {
                const protos = Content.PROTOCOLS.filter((p) => p.category === cat);
                let tot = 0, done = 0;
                protos.forEach((p) => p.chapters.forEach((c) => {
                  tot += 1;
                  if (state.progress[p.id] && state.progress[p.id][c.id] && state.progress[p.id][c.id].completed) done += 1;
                }));
                const pct = Math.round((done / Math.max(1, tot)) * 100);
                return `
                  <div class="cat-bar-row">
                    <div class="cat-bar-top"><span>${esc(cat)}</span><span class="mono">${done}/${tot} (${pct}%)</span></div>
                    <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="section-head">
            <h2 class="section-title">Recent Assessment Results</h2>
            <button class="btn btn-sm btn-ghost" id="dashViewAllProgBtn" type="button">Full History →</button>
          </div>
          ${recent.length === 0 ? `
            <p style="margin:0;color:var(--text-2);font-size:0.9rem">No assessments completed yet. Open <strong>AMBA AXI4</strong> in Read Mode to start your 5-minute intelligent assessment timer!</p>
          ` : `
            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>Date</th><th>Protocol / Chapter</th><th>Score</th><th>Percentage</th><th>Status</th></tr></thead>
                <tbody>
                  ${recent.map((a) => `
                    <tr>
                      <td class="mono" style="font-size:0.78rem;color:var(--text-3)">${new Date(a.date).toLocaleDateString()}</td>
                      <td><strong>${esc(a.protocolName)}</strong> — <span style="color:var(--text-2)">${esc(a.chapterTitle)}</span></td>
                      <td class="mono">${a.score}/${a.total}</td>
                      <td class="mono">${PM.Sec.clampPct(a.pct)}%</td>
                      <td><span class="badge ${a.passed ? 'badge-emerald' : 'badge-rose'}">${a.passed ? 'PASS' : 'REVIEW'}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      document.getElementById('dashContinueBtn').addEventListener('click', () => {
        openReader(contProto.id, contCh.id, true);
      });
      document.getElementById('dashRecBtn').addEventListener('click', () => {
        openReader(rec.protocol.id, rec.chapter.id, true);
      });
      document.getElementById('dashLibBtn').addEventListener('click', () => switchView('library'));
      document.getElementById('dashCertBtn').addEventListener('click', () => openCertificatesHub());
      document.getElementById('dashViewAllProgBtn').addEventListener('click', () => switchView('progress'));
    }

    // ----------------------------------------------------------------------
    // View: Protocol Library
    // ----------------------------------------------------------------------
    function renderLibrary() {
      const el = document.getElementById('view-library');
      const q = libSearch.trim().toLowerCase();
      const catsToShow = libFilterCat === 'All' ? Content.CATEGORIES : [libFilterCat];

      el.innerHTML = `
        <div class="page-head">
          <div>
            <h1 class="page-title">Protocol Library</h1>
            <p class="page-sub">Select any protocol to enter structured Read Mode with signal tables, diagrams, RTL examples, and 5-minute assessments.</p>
          </div>
          <input class="input" id="libSearchInput" type="search" style="max-width:290px" placeholder="Search AXI4, PCIe, FIFO, CDC…" value="${esc(libSearch)}" />
        </div>

        <div class="filter-bar">
          <div class="filter-pills">
            ${['All'].concat(Content.CATEGORIES).map((c) => `
              <button class="pill ${libFilterCat === c ? 'active' : ''}" data-cat="${esc(c)}" type="button">${esc(c)}</button>
            `).join('')}
          </div>
        </div>

        ${catsToShow.map((cat) => {
          const list = Content.PROTOCOLS.filter((p) => {
            if (p.category !== cat) return false;
            if (!q) return true;
            return `${p.name} ${p.code} ${p.description} ${p.category}`.toLowerCase().includes(q);
          });
          if (!list.length) return '';
          return `
            <div class="cat-section">
              <div class="cat-header">
                <h2 class="cat-title">${esc(cat)}</h2>
                <span class="badge badge-neutral">${list.length}</span>
              </div>
              <div class="protocol-grid">
                ${list.map((p) => {
                  const done = p.chapters.filter((c) => state.progress[p.id] && state.progress[p.id][c.id] && state.progress[p.id][c.id].completed).length;
                  const pct = Math.round((done / Math.max(1, p.chapters.length)) * 100);
                  const qCount = Questions.countByProtocol(p.name);
                  return `
                    <article class="protocol-card">
                      <div class="proto-top">
                        <div class="proto-icon" style="color:var(--${p.accent})">${esc(p.code)}</div>
                        <div>
                          <h3 class="proto-name">${esc(p.name)}</h3>
                          <div class="proto-meta">${p.chapters.length} ch • ${qCount} MCQs</div>
                        </div>
                      </div>
                      <p class="proto-desc">${esc(p.description)}</p>
                      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                      <div class="proto-foot">
                        <span class="mono" style="font-size:0.74rem;color:var(--text-3)">${done}/${p.chapters.length} done (${pct}%)</span>
                        <button class="btn btn-sm btn-primary open-proto-btn" data-id="${esc(p.id)}" type="button">Read Mode →</button>
                      </div>
                    </article>
                  `;
                }).join('')}
              </div>
            </div>
          `;
        }).join('')}
      `;

      const searchEl = document.getElementById('libSearchInput');
      searchEl.addEventListener('input', (e) => {
        const s = e.target.selectionStart, ed = e.target.selectionEnd;
        libSearch = e.target.value;
        state.libFilter = { category: libFilterCat, search: libSearch };
        saveState();
        renderLibrary();
        const ni = document.getElementById('libSearchInput');
        if (ni) {
          ni.focus();
          if (typeof s === 'number' && typeof ed === 'number') {
            try { ni.setSelectionRange(s, ed); } catch (err) {}
          }
        }
      });
      el.querySelectorAll('.pill[data-cat]').forEach((b) => b.addEventListener('click', () => {
        libFilterCat = b.dataset.cat;
        state.libFilter = { category: libFilterCat, search: libSearch };
        saveState();
        renderLibrary();
      }));
      el.querySelectorAll('.open-proto-btn').forEach((b) => b.addEventListener('click', () => {
        openReader(b.dataset.id, null, true);
      }));
    }

    // ----------------------------------------------------------------------
    // View: Read Mode (Structured Chapters + Timer + Tracking + Notes)
    // ----------------------------------------------------------------------
    function openReader(protocolId, chapterId = null, switchNow = true, restoreScroll = false) {
      const proto = Content.findProtocol(protocolId);
      const ch = chapterId ? Content.findChapter(proto.id, chapterId) : proto.chapters[0];
      const changedChapter = (readerCtx.protocolId !== proto.id || readerCtx.chapterId !== ch.id);
      if (changedChapter) teardownWaveSim();

      readerCtx = { protocolId: proto.id, chapterId: ch.id };
      state.lastSession = { protocolId: proto.id, chapterId: ch.id, sectionId: (ch.sections[0] && ch.sections[0].id) || '' };
      state.lastView = 'reader';
      try {
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', '#reader');
        } else {
          window.location.hash = 'reader';
        }
      } catch (err) {}

      // Capture saved scroll offset before render/scroll events
      const savedCp = ensureChapterProgress(proto.id, ch.id);
      const targetRestoreY = restoreScroll ? (savedCp.lastScrollY || 0) : 0;

      // Restore persisted timer if same chapter, else start fresh 5-minute countdown
      const dur = Math.max(60, Number(state.settings.assessmentDurationSec) || 300);
      if (state.timer && state.timer.protocolId === proto.id && state.timer.chapterId === ch.id && !changedChapter) {
        timerRemainingSec = Math.max(0, Math.min(dur, Number(state.timer.remainingSec)));
        timerIntervalSeq = Number(state.timer.intervalSeq) || 1;
        timerQuizGenerated = Boolean(state.timer.quizGenerated) || (timerRemainingSec <= 0);
        timerReadyPrompted = timerQuizGenerated;
      } else if (state.timer && state.timer.protocolId === proto.id && state.timer.chapterId === ch.id && Number(state.timer.remainingSec) > 0) {
        timerRemainingSec = Math.max(0, Math.min(dur, Number(state.timer.remainingSec)));
        timerIntervalSeq = Number(state.timer.intervalSeq) || 1;
        timerQuizGenerated = Boolean(state.timer.quizGenerated);
        timerReadyPrompted = timerQuizGenerated;
      } else {
        timerRemainingSec = dur;
        timerIntervalSeq += 1;
        timerQuizGenerated = false;
        timerReadyPrompted = false;
      }

      if (switchNow && currentView !== 'reader') {
        currentView = 'reader';
        closeMobileSidebar();
        document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
        document.getElementById('view-reader').classList.add('active');
        document.querySelectorAll('.nav-item[data-view]').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === 'reader'));
        document.getElementById('topbarTitle').textContent = `${proto.name} — Read Mode`;
        document.getElementById('readingProgressRail').classList.remove('hidden');
        const pctChip = document.getElementById('readingPctChip');
        if (pctChip) pctChip.classList.remove('hidden');
      }

      timerRunning = timerRemainingSec > 0 && document.visibilityState === 'visible' && !state.sessionLocked;
      persistTimer();

      renderReader();
      setupSectionObserver(proto.id, ch.id);
      syncTimerUI();
      if (restoreScroll && targetRestoreY > 0) {
        setTimeout(() => {
          window.scrollTo({ top: targetRestoreY, behavior: 'instant' });
          updateScrollProgressBar();
        }, 40);
      } else {
        updateScrollProgressBar();
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    }

    function isBookmarked(protoId, chId, secId) {
      const key = `${protoId}::${chId}::${secId}`;
      return state.bookmarks.some((b) => b.key === key);
    }

    function renderReader() {
      stopWaveSimInterval();
      waveSimState.running = false;
      const el = document.getElementById('view-reader');
      const proto = Content.findProtocol(readerCtx.protocolId);
      const chIdx = proto.chapters.findIndex((c) => c.id === readerCtx.chapterId);
      const ch = proto.chapters[Math.max(0, chIdx)];
      const cp = ensureChapterProgress(proto.id, ch.id);
      const noteKey = `${proto.id}::${ch.id}`;
      const noteText = (state.notes[noteKey] && state.notes[noteKey].text) || '';
      const eligibleCount = Questions.forViewedSections(proto.name, ch.id, cp.viewedSections, 'all').length;

      document.getElementById('topbarTitle').textContent = `${proto.name} — ${ch.title}`;

      const prevCh = chIdx > 0 ? proto.chapters[chIdx - 1] : null;
      const nextCh = chIdx < proto.chapters.length - 1 ? proto.chapters[chIdx + 1] : null;

      el.innerHTML = `
        <div class="reader-layout">
          <aside class="chapter-rail">
            <div class="panel" style="padding:14px">
              <button class="btn btn-sm btn-ghost" id="readerBackLib" type="button" style="margin-bottom:8px">← Protocol Library</button>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
                <span class="badge badge-${esc(proto.accent)}">${esc(proto.code)}</span>
                <strong style="font-size:0.96rem">${esc(proto.name)}</strong>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px">
                ${proto.chapters.map((c) => {
                  const st = state.progress[proto.id] && state.progress[proto.id][c.id];
                  const done = st && st.completed;
                  return `
                    <button class="chapter-btn ${c.id === ch.id ? 'active' : ''} ${done ? 'done' : ''}" data-ch="${esc(c.id)}" type="button">
                      <span class="ch-check">${done ? '✓' : ''}</span>
                      <span>${esc(c.title)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
              <div style="margin-top:12px">
                <div style="display:flex;justify-content:space-between;font-size:0.74rem;color:var(--text-3);margin-bottom:4px">
                  <span>Sections viewed</span>
                  <span class="mono" id="readerChapterPct">${PM.Sec.clampPct(cp.readingPct)}%</span>
                </div>
                <div class="progress-track"><div class="progress-fill" id="readerChapterProg" style="width:${PM.Sec.clampPct(cp.readingPct)}%"></div></div>
                <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-3);margin-top:6px">
                  <span>Deepest scroll depth</span>
                  <span class="mono" id="readerMaxScrollPct">${PM.Sec.clampPct(cp.maxScrollPct)}%</span>
                </div>
              </div>
            </div>

            <div class="panel" style="padding:14px">
              <div class="section-head" style="margin-bottom:6px">
                <h3 style="margin:0;font-size:0.86rem">Section Outline</h3>
                <span class="mono" style="font-size:0.68rem;color:var(--text-3)">Scroll-Spy</span>
              </div>
              <div class="outline-list">
                ${ch.sections.map((sec) => {
                  const viewed = cp.viewedSections.includes(sec.id);
                  return `
                    <button class="outline-item ${viewed ? 'viewed' : ''} ${activeSectionId === sec.id ? 'active' : ''}" data-outline-sec="${esc(sec.id)}" type="button">
                      <span class="outline-dot"></span>
                      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sec.title)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <div class="panel" style="padding:14px">
              <div class="section-head" style="margin-bottom:6px">
                <h3 style="margin:0;font-size:0.86rem">Chapter Notes</h3>
              </div>
              <textarea class="textarea" id="readerNoteInput" style="min-height:92px;font-size:0.82rem" placeholder="Jot down formulas, signal tips, or debug notes…">${esc(noteText)}</textarea>
              <button class="btn btn-sm btn-primary" id="readerSaveNoteBtn" type="button" style="width:100%;margin-top:8px">Save Note Locally</button>
            </div>
          </aside>

          <div class="reader-main">
            ${cp.lastScrollY > 140 ? `
              <div class="resume-scroll-bar" id="resumeScrollBar">
                <span>Saved reading position detected (${PM.Sec.clampPct(cp.maxScrollPct || cp.readingPct)}% deepest scroll).</span>
                <div style="display:flex;gap:6px">
                  <button class="btn btn-sm btn-primary" id="resumeScrollBtn" type="button">Resume Position</button>
                  <button class="btn btn-sm btn-ghost" id="dismissResumeBtn" type="button">Dismiss</button>
                </div>
              </div>
            ` : ''}

            <!-- Intelligent 5-Min Timer Banner -->
            <div class="timer-banner ${timerRemainingSec <= 0 ? 'ready' : ''}" id="readerTimerBanner">
              <div>
                <div class="timer-big" id="readerTimerBig">${fmtMMSS(timerRemainingSec)}</div>
                <div style="font-size:0.78rem;color:var(--text-2)" id="readerTimerState">Active reading countdown (auto-pauses if tab hidden)</div>
                <div style="font-size:0.76rem;font-family:var(--font-mono);color:var(--emerald);margin-top:3px" id="readerViewedInfo">
                  ${cp.viewedSections.length}/${ch.sections.length} sections viewed • ${eligibleCount} eligible MCQs
                </div>
                <div style="font-size:0.72rem;font-family:var(--font-mono);color:var(--text-3);margin-top:2px" id="readerSessionInfo">
                  Session: ${Math.floor(continuousSessionSec / 60)}m • Interval #${sessionIntervalsCompleted + 1} (10 MCQs) • Hourly milestone in ${Math.max(1, 60 - (Math.floor(continuousSessionSec / 60) % 60))}m
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                <select class="select" id="readerDiffSelect" style="width:auto;padding:6px 10px;font-size:0.8rem" aria-label="Question difficulty">
                  <option value="all" ${state.settings.defaultDifficulty === 'all' ? 'selected' : ''}>All Levels</option>
                  <option value="BEGINNER" ${['easy','BEGINNER'].includes(state.settings.defaultDifficulty) ? 'selected' : ''}>BEGINNER</option>
                  <option value="INTERMEDIATE" ${['medium','INTERMEDIATE'].includes(state.settings.defaultDifficulty) ? 'selected' : ''}>INTERMEDIATE</option>
                  <option value="ADVANCED" ${['hard','ADVANCED'].includes(state.settings.defaultDifficulty) ? 'selected' : ''}>ADVANCED</option>
                  <option value="EXPERT" ${state.settings.defaultDifficulty === 'EXPERT' ? 'selected' : ''}>EXPERT</option>
                </select>
                <button class="btn btn-sm" id="readerTimerToggle" type="button">${timerRemainingSec <= 0 ? 'Reset 5m' : (timerRunning ? 'Pause' : 'Resume')}</button>
                <button class="btn btn-sm btn-emerald" id="readerTakeQuizBtn" type="button">Assess Viewed Sections</button>
              </div>
            </div>

            <div class="panel" style="padding:18px 22px">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                <div>
                  <span class="badge badge-primary">${esc(proto.category)}</span>
                  <h1 style="margin:6px 0 2px;font-size:1.45rem;font-weight:800">${esc(proto.name)} — ${esc(ch.title)}</h1>
                  <div style="font-size:0.82rem;color:var(--text-3)">Est. ${ch.estMin || 5} min read • Scroll sections below to unlock section-aware MCQs</div>
                </div>
                <button class="btn btn-sm ${cp.completed ? 'btn-emerald' : ''}" id="markCompleteBtn" type="button">
                  ${cp.completed ? '✓ Chapter Completed' : 'Mark Complete'}
                </button>
                <button class="btn btn-sm" id="viewSyllabusBtn" type="button">Course Syllabus</button>
              </div>
            </div>

            ${ch.sections.map((sec) => {
              const viewed = cp.viewedSections.includes(sec.id);
              const bm = isBookmarked(proto.id, ch.id, sec.id);
              return `
                <article class="study-section ${viewed ? 'viewed' : ''}" data-section-id="${esc(sec.id)}" id="sec-${esc(sec.id)}">
                  <div class="study-sec-head">
                    <h2 class="study-sec-title">${esc(sec.title)}</h2>
                    <div style="display:flex;gap:6px;align-items:center">
                      <span class="badge ${viewed ? 'badge-emerald' : 'badge-neutral'} sec-viewed-badge">${viewed ? '✓ Viewed' : 'Unread'}</span>
                      <button class="btn btn-sm btn-ghost bm-sec-btn" data-sec="${esc(sec.id)}" data-title="${esc(sec.title)}" type="button" title="Bookmark section">
                        ${bm ? '★ Saved' : '☆ Bookmark'}
                      </button>
                    </div>
                  </div>
                  ${sec.html}
                </article>
              `;
            }).join('')}

            <div class="reader-footer-nav">
              <div>
                ${prevCh ? `<button class="btn" id="prevChBtn" type="button">← ${esc(prevCh.title)}</button>` : ''}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn btn-emerald" id="footerTakeQuizBtn" type="button">Take 10-MCQ Assessment</button>
                ${nextCh ? `<button class="btn btn-primary" id="nextChBtn" type="button">${esc(nextCh.title)} →</button>` : `<button class="btn btn-primary" id="certFinishBtn" type="button">View Completion Certificate</button>`}
              </div>
            </div>
          </div>
        </div>
      `;

      document.getElementById('readerBackLib').addEventListener('click', () => switchView('library'));
      el.querySelectorAll('.chapter-btn').forEach((b) => b.addEventListener('click', () => {
        openReader(proto.id, b.dataset.ch, true);
      }));
      el.querySelectorAll('.outline-item[data-outline-sec]').forEach((b) => b.addEventListener('click', () => {
        const targetSec = document.getElementById(`sec-${b.dataset.outlineSec}`);
        if (targetSec) {
          targetSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          setActiveOutlineSection(b.dataset.outlineSec);
        }
      }));
      const savedResumeY = cp.lastScrollY || 0;
      const resumeBtn = document.getElementById('resumeScrollBtn');
      if (resumeBtn) {
        resumeBtn.addEventListener('click', () => {
          window.scrollTo({ top: savedResumeY, behavior: 'smooth' });
          const bar = document.getElementById('resumeScrollBar');
          if (bar) bar.remove();
        });
      }
      const dismissBtn = document.getElementById('dismissResumeBtn');
      if (dismissBtn) {
        dismissBtn.addEventListener('click', () => {
          const bar = document.getElementById('resumeScrollBar');
          if (bar) bar.remove();
        });
      }

      document.getElementById('readerDiffSelect').addEventListener('change', (e) => {
        state.settings.defaultDifficulty = e.target.value;
        saveState();
      });

      document.getElementById('readerTimerToggle').addEventListener('click', () => {
        if (timerRemainingSec <= 0) {
          resetTimerForChapter();
        } else if (timerRunning) {
          pauseTimer();
        } else {
          resumeTimer();
        }
      });

      document.getElementById('readerTakeQuizBtn').addEventListener('click', () => {
        launchSectionAssessment(proto.id, ch.id, state.settings.defaultDifficulty || 'all');
      });
      document.getElementById('footerTakeQuizBtn').addEventListener('click', () => {
        launchSectionAssessment(proto.id, ch.id, state.settings.defaultDifficulty || 'all');
      });

      document.getElementById('markCompleteBtn').addEventListener('click', () => {
        cp.completed = !cp.completed;
        cp.updatedAt = Date.now();
        saveState();
        toast(cp.completed ? 'Chapter marked complete!' : 'Chapter marked incomplete', cp.completed ? 'success' : 'info');
        renderReader();
        setupSectionObserver(proto.id, ch.id);
      });
      const sylBtn = document.getElementById('viewSyllabusBtn');
      if (sylBtn) sylBtn.addEventListener('click', () => openSyllabusModal(proto));

      document.getElementById('readerSaveNoteBtn').addEventListener('click', () => {
        state.notes[noteKey] = {
          protocolId: proto.id,
          protocolName: proto.name,
          chapterId: ch.id,
          chapterTitle: ch.title,
          text: document.getElementById('readerNoteInput').value.trim(),
          updatedAt: Date.now()
        };
        saveState();
        toast('Note saved locally!', 'success');
      });

      el.querySelectorAll('.bm-sec-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = `${proto.id}::${ch.id}::${btn.dataset.sec}`;
          const idx = state.bookmarks.findIndex((b) => b.key === key);
          if (idx !== -1) {
            state.bookmarks.splice(idx, 1);
            btn.textContent = '☆ Bookmark';
            toast('Bookmark removed');
          } else {
            state.bookmarks.push({
              key, protocolId: proto.id, protocolName: proto.name,
              chapterId: ch.id, chapterTitle: ch.title,
              sectionId: btn.dataset.sec, sectionTitle: btn.dataset.title,
              createdAt: Date.now()
            });
            btn.textContent = '★ Saved';
            toast('Section bookmarked!', 'success');
          }
          saveState();
          updateChrome();
        });
      });

      const prevBtn = document.getElementById('prevChBtn');
      if (prevBtn) prevBtn.addEventListener('click', () => openReader(proto.id, prevCh.id, true));
      const nextBtn = document.getElementById('nextChBtn');
      if (nextBtn) nextBtn.addEventListener('click', () => openReader(proto.id, nextCh.id, true));
      const certBtn = document.getElementById('certFinishBtn');
      if (certBtn) certBtn.addEventListener('click', () => openCertificateModal(proto));
      mountWaveSims();
      mountCdcLabs();
      mountVlogLabs();
    }

    // ----------------------------------------------------------------------
    // Course Syllabus Map (incl. 15-Module AXI4 Master Course)
    // ----------------------------------------------------------------------
    function openSyllabusModal(proto) {
      const target = proto || Content.PROTOCOLS[0];
      const certSt = getCourseCertStatus(target);
      const qCount = Questions.countByProtocol(target.name);
      const modules = target.id === 'axi4'
        ? [
            ['Module 1', 'Intro, Clock/Reset & Architecture', 'axi-ch1'],
            ['Module 2', 'Handshake & Deadlock Rules', 'axi-ch2'],
            ['Module 3', 'Bursts, 4KB & Narrow Transfers', 'axi-ch3'],
            ['Module 4', 'IDs, Ordering & Exclusive Access', 'axi-ch4'],
            ['Module 5', 'RTL Slave & Skid Buffer Design', 'axi-ch5'],
            ['Module 6', 'Write Address Channel (AW)', 'axi-ch6'],
            ['Module 7', 'Write Data Channel (W) & WSTRB', 'axi-ch7'],
            ['Module 8', 'Write Response (B) & Errors', 'axi-ch8'],
            ['Module 9', 'Read Address Channel (AR)', 'axi-ch9'],
            ['Module 10', 'Read Data (R) & Interleaving', 'axi-ch10'],
            ['Module 11', 'Variants, Crossbars & CDC Bridges', 'axi-ch11'],
            ['Module 12', 'FSMs & Transaction Timelines', 'axi-ch12'],
            ['Module 13', 'Outstanding Depth & STA Slices', 'axi-ch13'],
            ['Module 14', 'Verification, SVA & Sign-Off', 'axi-ch14'],
            ['Module 15', 'Real-World, Debug & Interviews', 'axi-ch15']
          ]
        : target.chapters.map((c, idx) => [`Module ${idx + 1}`, `${c.title} (${c.sections.length} sections)`, c.id]);

      openModal({
        title: `${target.name} — Course Syllabus & Certification`,
        wide: true,
        bodyHtml: `
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <span class="badge badge-${esc(target.accent)}">${esc(target.code)}</span>
            <span class="badge badge-neutral">${target.chapters.length} Chapters</span>
            <span class="badge badge-primary">${qCount} MCQs in Bank</span>
            <span class="badge ${certSt.eligible ? 'badge-emerald' : 'badge-amber'}">${certSt.eligible ? 'Certificate Eligible ✓' : 'In Progress'}</span>
          </div>
          <p style="margin:0;color:var(--text-2);font-size:0.86rem">
            Complete all chapters (${certSt.doneCh}/${certSt.totalCh}), pass at least 1 section assessment (${certSt.chAssessCount}), and score ≥${certSt.passPct}% on the Final Examination to unlock your official Protocol Mastery certificate.
          </p>
          <div class="syllabus-grid">
            ${modules.map(([num, label, chId]) => {
              const cp = state.progress[target.id] && state.progress[target.id][chId];
              const done = cp && cp.completed;
              return `
                <button class="syllabus-item" data-syl-ch="${esc(chId)}" type="button" style="text-align:left;cursor:pointer">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <span class="mono" style="font-size:0.68rem;font-weight:700;color:var(--primary)">${esc(num)}</span>
                    <span style="font-size:0.7rem;color:${done ? 'var(--emerald)' : 'var(--text-3)'}">${done ? '✓ Done' : 'Open'}</span>
                  </div>
                  <strong style="font-size:0.8rem;color:var(--text)">${esc(label)}</strong>
                </button>
              `;
            }).join('')}
          </div>
        `,
        footHtml: `
          <button class="btn" id="sylCloseBtn" type="button">Close</button>
          <button class="btn btn-emerald" id="sylFinalBtn" type="button">Start Final Exam</button>
        `
      });
      document.getElementById('sylCloseBtn').addEventListener('click', closeModal);
      document.getElementById('sylFinalBtn').addEventListener('click', () => {
        closeModal();
        if (target.id === 'axi4') {
          launchFinalExam({ scopeKey: 'axi4', title: 'AMBA AXI4 Master Certification', protocolNames: ['AMBA AXI4'], maxCount: 50, durationSec: 3600 });
        } else {
          const catProtos = Content.PROTOCOLS.filter((x) => x.category === target.category).map((x) => x.name);
          launchFinalExam({ scopeKey: target.id, title: `${target.name} Course Exam`, protocolNames: [target.name], maxCount: Math.min(50, qCount), durationSec: Math.max(600, qCount * 72), catHint: catProtos.length });
        }
      });
      document.querySelectorAll('.syllabus-item[data-syl-ch]').forEach((b) => {
        b.addEventListener('click', () => {
          closeModal();
          openReader(target.id, b.dataset.sylCh, true);
        });
      });
    }

    // ----------------------------------------------------------------------
    // Final Examination Timer (60-min persisted via exam.endsAt)
    // ----------------------------------------------------------------------
    function stopFinalExamTimer() {
      if (finalExamTick) {
        clearInterval(finalExamTick);
        finalExamTick = null;
      }
    }

    function syncFinalExamDeadline() {
      if (!exam || !exam.isFinal || exam.mode !== 'active') return false;
      if (!exam.endsAt) {
        const dur = Math.max(60, Number(exam.durationSec) || 3600);
        exam.endsAt = (exam.startedAt || Date.now()) + dur * 1000;
        state.savedExam = exam;
        saveState();
      }
      const rem = Math.max(0, Math.floor((exam.endsAt - Date.now()) / 1000));
      const badge = document.getElementById('finalExamTimerBadge');
      if (badge) {
        badge.textContent = `⏱ ${fmtMMSS(rem)}`;
        badge.classList.toggle('urgent', rem <= 300);
      }
      if (rem <= 0) {
        stopFinalExamTimer();
        toast('⏰ Final Examination time is up — auto-submitting answers!', 'warning');
        submitCurrentExam();
        return true;
      }
      return false;
    }

    function startFinalExamTimer() {
      if (!exam || !exam.isFinal || exam.mode !== 'active') {
        stopFinalExamTimer();
        return;
      }
      if (syncFinalExamDeadline()) return;
      if (finalExamTick) return; // Avoid recreating interval on repeated renders
      finalExamTick = setInterval(() => {
        if (!exam || !exam.isFinal || exam.mode !== 'active') {
          stopFinalExamTimer();
          return;
        }
        syncFinalExamDeadline();
      }, 1000);
    }

    function launchFinalExam({ scopeKey, title, protocolNames, maxCount = 50, durationSec = 3600 }) {
      const qs = Quiz.generateFinalExam({ protocolNames, maxCount });
      if (!qs.length) {
        toast('No questions available for the selected course syllabus.', 'warning');
        return;
      }
      const now = Date.now();
      const prevAttempts = (state.finalExams || []).filter((f) => f.scopeKey === scopeKey).length;
      const primaryProto = Content.PROTOCOLS.find((p) => p.id === scopeKey) || Content.findProtocol(readerCtx.protocolId);
      const passPct = Math.max(50, Math.min(95, Number(state.settings.finalPassPct) || 70));
      exam = {
        mode: 'active',
        isFinal: true,
        attemptKey: `FINKEY-${now}-${Math.floor(Math.random() * 100000)}`,
        scopeKey,
        protocolId: primaryProto.id,
        protocolName: title,
        chapterId: 'final-exam',
        chapterTitle: `Final Exam (Attempt #${prevAttempts + 1})`,
        difficulty: 'ALL LEVELS',
        passPct,
        attemptNum: prevAttempts + 1,
        durationSec,
        endsAt: now + durationSec * 1000,
        questions: qs,
        idx: 0,
        answers: {},
        startedAt: now,
        result: null,
        isRetry: false
      };
      state.savedExam = exam;
      saveState();
      switchView('assessment');
      startFinalExamTimer();
      toast(`Final Exam started: ${qs.length} MCQs • ${Math.round(durationSec / 60)} min • Pass ${passPct}%`, 'info');
    }

    function submitCurrentExam() {
      if (isSubmittingExam || !exam || exam.mode !== 'active') return;
      isSubmittingExam = true;
      const subBtn = document.getElementById('examSubmitBtn');
      if (subBtn) subBtn.disabled = true;
      try {
        stopFinalExamTimer();
        const passPct = exam.passPct || Math.max(50, Math.min(95, Number(state.settings.finalPassPct) || 70));
        const res = Quiz.grade(exam.questions, exam.answers, passPct);
        exam.result = res;
        exam.mode = 'results';

        const tk = DB.todayKey();
        if (!state.activity[tk]) state.activity[tk] = { seconds: 0, questions: 0, correct: 0 };

        if (exam.isFinal) {
          if (!state.finalExams) state.finalExams = [];
          const alreadySaved = exam.attemptKey && state.finalExams.some((f) => f.attemptKey === exam.attemptKey);
          if (!alreadySaved) {
            const elapsed = Math.min(
              exam.durationSec || 3600,
              Math.max(1, Math.round((Date.now() - (exam.startedAt || Date.now())) / 1000))
            );
            state.finalExams.push({
              id: `FIN-${Date.now()}`,
              attemptKey: exam.attemptKey || `FINKEY-${Date.now()}`,
              scopeKey: exam.scopeKey,
              protocolId: exam.protocolId,
              protocolName: exam.protocolName,
              chapterTitle: exam.chapterTitle,
              date: Date.now(),
              score: res.score,
              total: res.total,
              pct: res.pct,
              passed: res.passed,
              passPct,
              durationSec: elapsed,
              attemptNum: exam.attemptNum || 1,
              difficulty: 'FINAL EXAM',
              details: res.details
            });
            state.activity[tk].questions += res.total;
            state.activity[tk].correct += res.score;
          }
          if (res.passed) {
            const targetProto = Content.PROTOCOLS.find((p) => p.id === exam.scopeKey) || Content.findProtocol(exam.protocolId);
            const certSt = getCourseCertStatus(targetProto);
            if (certSt.eligible) {
              mintOrGetCertificate(targetProto, certSt);
              toast(`🏆 Congratulations! Passed (${res.pct}%) & Certificate Unlocked!`, 'success');
            } else {
              toast(`Final Exam Passed (${res.pct}%)! Complete remaining chapters/assessments to unlock certificate.`, 'success');
            }
          }
        } else if (!exam.isRetry) {
          const alreadyAsm = exam.attemptKey && state.assessments.some((a) => a.attemptKey === exam.attemptKey);
          if (!alreadyAsm) {
            state.assessments.push({
              id: `ASM-${Date.now()}`,
              attemptKey: exam.attemptKey || `ASMKEY-${Date.now()}`,
              protocolId: exam.protocolId,
              protocolName: exam.protocolName,
              chapterId: exam.chapterId,
              chapterTitle: exam.chapterTitle,
              date: Date.now(),
              score: res.score,
              total: res.total,
              pct: res.pct,
              passed: res.passed,
              difficulty: exam.difficulty,
              details: res.details
            });
            const ids = exam.questions.map((x) => x.id);
            state.recentQuestionIds = ids.concat(state.recentQuestionIds.filter((x) => !ids.includes(x))).slice(0, 200);
            const missedSet = new Set(state.missedQuestionIds || []);
            res.details.forEach((d) => {
              if (d.isCorrect) missedSet.delete(d.id);
              else missedSet.add(d.id);
            });
            state.missedQuestionIds = Array.from(missedSet).slice(-120);
            sessionIntervalsCompleted += 1;

            state.activity[tk].questions += res.total;
            state.activity[tk].correct += res.score;

            timerRemainingSec = Math.max(60, Number(state.settings.assessmentDurationSec) || 300);
            timerIntervalSeq += 1;
            timerQuizGenerated = false;
            timerReadyPrompted = false;
            timerRunning = false;
            persistTimer();
          }
        }
        state.savedExam = exam;
        saveState();
        toast(`Assessment submitted: ${res.score}/${res.total} (${res.pct}%)`, res.passed ? 'success' : 'warning');
        renderAssessmentView();
        window.scrollTo({ top: 0, behavior: 'instant' });
      } finally {
        isSubmittingExam = false;
      }
    }

    // ----------------------------------------------------------------------
    // Intelligent Assessment Execution & Results
    // ----------------------------------------------------------------------
    function launchSectionAssessment(protocolId, chapterId, difficulty = 'all', isHourlyCheckpoint = false) {
      if (isGeneratingQuiz) return; // Prevent double-tap overlapping quiz generation
      isGeneratingQuiz = true;
      try {
        const proto = Content.findProtocol(protocolId);
        const ch = Content.findChapter(proto.id, chapterId);
        const cp = ensureChapterProgress(proto.id, ch.id);
        const viewed = getAllViewedSectionsForProtocol(proto.id, ch.id);
        const allChapterSectionsViewed = cp.viewedSections.length >= ch.sections.length;

        const generated = Quiz.generate({
          protocol: proto,
          chapterId: ch.id,
          viewedSections: viewed,
          difficulty,
          recentIds: state.recentQuestionIds,
          missedIds: state.missedQuestionIds || [],
          allowRetentionExpand: isHourlyCheckpoint || allChapterSectionsViewed,
          maxCount: 10
        });

        if (generated.questions.length === 0) {
          toast('No matching questions for the viewed sections & difficulty filter. Try "All Diff" or read more sections.', 'warning');
          return;
        }

        if (generated.retentionExpanded) {
          toast('10 MCQs ready: includes retention review from this protocol!', 'info');
        } else if (generated.questions.length < 10) {
          toast(`Generated ${generated.questions.length} MCQ(s) strictly from your viewed sections.`, 'info');
        }

        // Mark current interval consumed so timer cannot re-prompt for this interval
        timerQuizGenerated = true;
        timerReadyPrompted = true;
        timerRunning = false;

        exam = {
          mode: 'active',
          isFinal: false,
          attemptKey: `ASMKEY-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
          protocolId: proto.id,
          protocolName: proto.name,
          chapterId: ch.id,
          chapterTitle: isHourlyCheckpoint ? 'Hourly Mastery Checkpoint' : ch.title,
          difficulty,
          intervalSeq: timerIntervalSeq,
          questions: generated.questions,
          idx: 0,
          answers: {},
          startedAt: Date.now(),
          result: null,
          isRetry: false
        };

        state.savedExam = exam;
        persistTimer();
        switchView('assessment');
      } finally {
        isGeneratingQuiz = false;
      }
    }

    function launchRetryIncorrect(prevDetails) {
      const wrong = prevDetails.filter((d) => !d.isCorrect).map((d) => ({
        id: d.id,
        protocol: d.protocol || exam.protocolName,
        chapter: exam.chapterTitle,
        section: d.section,
        topic: d.topic || d.section,
        type: d.type || 'conceptual',
        specRef: d.specRef || '',
        difficulty: d.difficulty,
        difficultyLevel: d.difficultyLevel || 'INTERMEDIATE',
        question: d.question,
        options: d.options,
        answer: d.correctIndex,
        explanation: d.explanation
      }));
      if (!wrong.length) return;

      stopFinalExamTimer();
      exam = Object.assign({}, exam, {
        mode: 'active',
        isFinal: false,
        questions: wrong,
        idx: 0,
        answers: {},
        startedAt: Date.now(),
        endsAt: null,
        result: null,
        isRetry: true
      });
      state.savedExam = exam;
      saveState();
      renderAssessmentView();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function renderAssessmentView() {
      const el = document.getElementById('view-assessment');

      if (!exam) {
        stopFinalExamTimer();
        const proto = Content.findProtocol(readerCtx.protocolId);
        const ch = Content.findChapter(proto.id, readerCtx.chapterId);
        const cp = ensureChapterProgress(proto.id, ch.id);
        const eligible = Questions.forViewedSections(proto.name, ch.id, cp.viewedSections, 'all');
        const qStats = Questions.statsSummary();
        const passPct = Math.max(50, Math.min(95, Number(state.settings.finalPassPct) || 70));
        const finalAttempts = (state.finalExams || []).slice().reverse().slice(0, 6);

        el.innerHTML = `
          <div class="exam-shell">
            <h1 class="page-title">Assessment &amp; Certification Lab</h1>
            <p class="page-sub">Section-aware 5-minute quizzes, ${qStats.total} structured MCQs (BEGINNER–EXPERT), and 50-MCQ timed Final Examinations.</p>

            <div class="panel" style="margin-top:16px">
              <div class="section-head">
                <div>
                  <span class="badge badge-primary">Active Chapter Context (5-Minute Mode)</span>
                  <h2 style="margin:8px 0 4px">${esc(proto.name)} — ${esc(ch.title)}</h2>
                  <p style="margin:0;color:var(--text-2);font-size:0.88rem">
                    ${cp.viewedSections.length}/${ch.sections.length} sections viewed • <strong>${eligible.length}</strong> eligible question(s) unlocked
                  </p>
                </div>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
                <select class="select" id="labDiffSelect" style="width:auto">
                  <option value="all">All Levels (BEGINNER–EXPERT)</option>
                  <option value="BEGINNER">BEGINNER (${qStats.byLevel.BEGINNER})</option>
                  <option value="INTERMEDIATE">INTERMEDIATE (${qStats.byLevel.INTERMEDIATE})</option>
                  <option value="ADVANCED">ADVANCED (${qStats.byLevel.ADVANCED})</option>
                  <option value="EXPERT">EXPERT (${qStats.byLevel.EXPERT})</option>
                </select>
                <button class="btn btn-emerald" id="labStartViewedBtn" type="button">Start From Viewed Sections</button>
                <button class="btn btn-primary" id="labFullAxiBtn" type="button">AXI4 Practice (10 MCQs)</button>
                <button class="btn" id="labGoReadBtn" type="button">Back to Read Mode</button>
              </div>
            </div>

            <div class="final-exam-banner">
              <div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">
                  <span class="badge badge-amber">Official Final Examination</span>
                  <span class="badge badge-neutral">50 MCQs • 60 min • ${passPct}% Pass</span>
                </div>
                <h2 style="margin:0 0 4px;font-size:1.12rem">Certification Final Exams (Course-Scoped)</h2>
                <p style="margin:0;color:var(--text-2);font-size:0.85rem">Randomized exclusively from the selected syllabus. Live countdown persists across refreshes; retakes save as separate attempts.</p>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn btn-primary" id="finalAxiBtn" type="button">AXI4 Final (50 MCQs)</button>
                <button class="btn btn-emerald" id="finalArchBtn" type="button">RTL Arch Track (CDC/RAM/FIFO)</button>
                <button class="btn btn-emerald" id="finalAmbaBtn" type="button">AMBA Track (50)</button>
                <button class="btn" id="finalRtlBtn" type="button">RTL/CDC Track (50)</button>
                <button class="btn" id="finalMasterBtn" type="button">Platform Master (50)</button>
              </div>
            </div>

            <div class="panel" style="margin-top:16px">
              <h2 class="section-title" style="margin-bottom:10px">Question Bank Distribution (${qStats.total} Verified MCQs)</h2>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <span class="badge badge-diff-BEGINNER">BEGINNER: ${qStats.byLevel.BEGINNER}</span>
                <span class="badge badge-diff-INTERMEDIATE">INTERMEDIATE: ${qStats.byLevel.INTERMEDIATE}</span>
                <span class="badge badge-diff-ADVANCED">ADVANCED: ${qStats.byLevel.ADVANCED}</span>
                <span class="badge badge-diff-EXPERT">EXPERT: ${qStats.byLevel.EXPERT}</span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
                <span class="badge badge-neutral">Conceptual: ${qStats.byType.conceptual}</span>
                <span class="badge badge-neutral">RTL: ${qStats.byType.rtl}</span>
                <span class="badge badge-neutral">Debug: ${qStats.byType.debug}</span>
                <span class="badge badge-neutral">Waveform/Timing: ${qStats.byType.waveform}</span>
                <span class="badge badge-neutral">Scenario: ${qStats.byType.scenario}</span>
              </div>
            </div>

            ${finalAttempts.length > 0 ? `
              <div class="panel" style="margin-top:16px">
                <h2 class="section-title" style="margin-bottom:10px">Recent Final Exam Attempts (${(state.finalExams || []).length})</h2>
                <div class="data-table-wrap">
                  <table class="data-table">
                    <thead><tr><th>Date</th><th>Exam</th><th>Attempt</th><th>Score</th><th>Status</th></tr></thead>
                    <tbody>
                      ${finalAttempts.map((f) => `
                        <tr>
                          <td class="mono" style="font-size:0.78rem;color:var(--text-3)">${new Date(f.date).toLocaleDateString()}</td>
                          <td><strong>${esc(f.protocolName)}</strong></td>
                          <td class="mono">#${PM.Sec.clampInt(f.attemptNum, 1, 10000, 1)}</td>
                          <td class="mono">${PM.Sec.clampInt(f.score, 0, 500, 0)}/${PM.Sec.clampInt(f.total, 1, 500, 1)} (${PM.Sec.clampPct(f.pct)}%)</td>
                          <td><span class="badge ${f.passed ? 'badge-emerald' : 'badge-rose'}">${f.passed ? 'PASS' : 'RETAKE'}</span></td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            ` : ''}
          </div>
        `;

        document.getElementById('labStartViewedBtn').addEventListener('click', () => {
          launchSectionAssessment(proto.id, ch.id, document.getElementById('labDiffSelect').value);
        });
        document.getElementById('labFullAxiBtn').addEventListener('click', () => {
          const diff = document.getElementById('labDiffSelect').value;
          const pool = Questions.forProtocol('AMBA AXI4').filter((q) => Questions.matchesDifficulty(q, diff));
          const picked = Quiz.shuffle(pool).slice(0, 10).map((q) => Quiz.randomizeOptions(q));
          if (!picked.length) { toast('No questions match filter.', 'warning'); return; }
          exam = {
            mode: 'active', isFinal: false, scopeKey: 'axi4', protocolId: 'axi4', protocolName: 'AMBA AXI4',
            chapterId: 'axi-ch1', chapterTitle: 'Comprehensive Practice',
            difficulty: diff, questions: picked, idx: 0, answers: {},
            startedAt: Date.now(), result: null, isRetry: false
          };
          state.savedExam = exam;
          saveState();
          renderAssessmentView();
        });
        document.getElementById('labGoReadBtn').addEventListener('click', () => openReader(proto.id, ch.id, true));
        document.getElementById('finalAxiBtn').addEventListener('click', () => {
          launchFinalExam({ scopeKey: 'axi4', title: 'AMBA AXI4 Master Certification', protocolNames: ['AMBA AXI4'], maxCount: 50, durationSec: 3600 });
        });
        document.getElementById('finalArchBtn').addEventListener('click', () => {
          const names = Content.PROTOCOLS.filter((p) => p.category === 'RTL Design & Microarchitecture').map((p) => p.name);
          const poolCount = Questions.forProtocolList(names).length;
          launchFinalExam({ scopeKey: 'cat::RTL Design & Microarchitecture', title: 'RTL Design & Microarchitecture Final', protocolNames: names, maxCount: Math.min(50, poolCount), durationSec: Math.max(1200, Math.min(50, poolCount) * 72) });
        });
        document.getElementById('finalAmbaBtn').addEventListener('click', () => {
          const names = Content.PROTOCOLS.filter((p) => p.category === 'AMBA Protocols').map((p) => p.name);
          launchFinalExam({ scopeKey: 'cat::AMBA Protocols', title: 'AMBA Protocols Track Final', protocolNames: names, maxCount: 50, durationSec: 3600 });
        });
        document.getElementById('finalRtlBtn').addEventListener('click', () => {
          const names = Content.PROTOCOLS.filter((p) => p.category === 'Digital Design Fundamentals').map((p) => p.name);
          launchFinalExam({ scopeKey: 'cat::Digital Design Fundamentals', title: 'Digital Design & RTL Track Final', protocolNames: names, maxCount: 50, durationSec: 3600 });
        });
        document.getElementById('finalMasterBtn').addEventListener('click', () => {
          const names = Content.PROTOCOLS.map((p) => p.name);
          launchFinalExam({ scopeKey: 'platform-master', title: 'Protocol Mastery Platform Final', protocolNames: names, maxCount: 50, durationSec: 3600 });
        });
        return;
      }

      if (exam.mode === 'results' && exam.result) {
        stopFinalExamTimer();
        const r = exam.result;
        const passThreshold = r.passPct || exam.passPct || 70;
        el.innerHTML = `
          <div class="exam-shell">
            <div class="panel result-hero">
              <div class="score-ring ${r.passed ? '' : 'fail'}">
                <div class="score-pct" style="color:var(--${r.passed ? 'emerald' : 'rose'})">${PM.Sec.clampPct(r.pct)}%</div>
                <div class="score-frac">${PM.Sec.clampInt(r.score, 0, 500, 0)}/${PM.Sec.clampInt(r.total, 1, 500, 1)}</div>
              </div>
              <span class="badge ${r.passed ? 'badge-emerald' : 'badge-rose'}" style="font-size:0.82rem;padding:4px 12px">
                ${r.passed ? 'PASSED — Great Mastery!' : `REVIEW NEEDED — Pass is ${passThreshold}%`}
              </span>
              <h1 style="margin:10px 0 4px;font-size:1.45rem">${esc(exam.protocolName)} — ${esc(exam.chapterTitle)}</h1>
              <p style="margin:0;color:var(--text-2);font-size:0.9rem">
                Correct: <strong>${r.score}</strong> • Incorrect: <strong>${r.incorrect}</strong> • Unanswered: <strong>${r.details.filter((d) => d.pickedIndex === -1).length}</strong>
              </p>
              <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px">
                ${r.incorrect > 0 ? `<button class="btn btn-danger" id="retryWrongBtn" type="button">Retry ${r.incorrect} Incorrect Question${r.incorrect === 1 ? '' : 's'}</button>` : ''}
                ${exam.isFinal ? `<button class="btn" id="retakeFinalBtn" type="button">Retake Final Exam</button>` : ''}
                <button class="btn btn-primary" id="continueStudyBtn" type="button">${exam.isFinal ? 'Back to Assessment Lab' : 'Continue Reading (Reset 5m Timer)'}</button>
                <button class="btn btn-emerald" id="viewCertBtn" type="button">Certificate Status</button>
              </div>
            </div>

            <h2 class="section-title" style="margin-bottom:12px">Detailed Review &amp; Explanations</h2>
            ${r.details.map((d, i) => `
              <div class="review-card ${d.isCorrect ? 'correct' : 'incorrect'}">
                <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px">
                  <span class="badge ${d.isCorrect ? 'badge-emerald' : 'badge-rose'}">Q${i + 1} • ${d.isCorrect ? 'Correct' : 'Incorrect'}</span>
                  <div style="display:flex;gap:5px;flex-wrap:wrap">
                    ${(Array.isArray(d.tags) ? d.tags.slice(0, 3) : [d.primaryTag || 'RTL']).map((tg) => `<span class="q-tag ${Questions.tagCssClass(tg)}">${esc(tg)}</span>`).join('')}
                    <span class="badge badge-diff-${PM.Sec.safeDifficulty(d.difficultyLevel)}">${esc(d.difficultyLevel || d.difficulty)}</span>
                    <span class="badge badge-neutral mono">${esc(d.id)} • ${esc(d.type || 'conceptual')} • ${esc(d.topic || d.section)}</span>
                  </div>
                </div>
                <div style="font-weight:700;margin-bottom:8px">${esc(d.question)}</div>
                <div style="font-size:0.86rem;color:var(--text-2)">
                  <div>Your Answer: <strong style="color:var(--${d.isCorrect ? 'emerald' : 'rose'})">${d.pickedIndex >= 0 ? String.fromCharCode(65 + d.pickedIndex) + '. ' + esc(d.options[d.pickedIndex]) : 'Not answered'}</strong></div>
                  ${!d.isCorrect ? `<div>Correct Answer: <strong style="color:var(--emerald)">${String.fromCharCode(65 + d.correctIndex)}. ${esc(d.options[d.correctIndex])}</strong></div>` : ''}
                </div>
                <div class="review-explain">
                  <strong>Explanation:</strong> ${esc(d.explanation)}
                  ${d.specRef ? `<div style="margin-top:4px;font-size:0.74rem;color:var(--text-3);font-family:var(--font-mono)">${esc(d.specRef)}</div>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        `;

        const retryBtn = document.getElementById('retryWrongBtn');
        if (retryBtn) retryBtn.addEventListener('click', () => launchRetryIncorrect(r.details));
        const retakeBtn = document.getElementById('retakeFinalBtn');
        if (retakeBtn) {
          retakeBtn.addEventListener('click', () => {
            const sk = exam.scopeKey || exam.protocolId || 'axi4';
            const title = exam.protocolName;
            const names = sk === 'platform-master'
              ? Content.PROTOCOLS.map((p) => p.name)
              : sk.startsWith('cat::')
                ? Content.PROTOCOLS.filter((p) => p.category === sk.slice(5)).map((p) => p.name)
                : [Content.findProtocol(sk).name];
            launchFinalExam({ scopeKey: sk, title, protocolNames: names, maxCount: 50, durationSec: exam.durationSec || 3600 });
          });
        }
        document.getElementById('continueStudyBtn').addEventListener('click', () => {
          const wasFinal = exam.isFinal;
          exam = null;
          state.savedExam = null;
          saveState();
          if (wasFinal) {
            renderAssessmentView();
          } else {
            openReader(readerCtx.protocolId, readerCtx.chapterId, true);
            resetTimerForChapter();
          }
        });
        document.getElementById('viewCertBtn').addEventListener('click', () => {
          openCertificateModal(Content.findProtocol(exam.protocolId));
        });
        return;
      }

      // Active Exam UI — immediately auto-submit if absolute Final Exam deadline already expired
      if (exam.isFinal && exam.endsAt && Date.now() >= exam.endsAt) {
        submitCurrentExam();
        return;
      }
      const q = exam.questions[exam.idx];
      const total = exam.questions.length;
      const answeredCount = Object.keys(exam.answers).length;
      const letters = ['A', 'B', 'C', 'D'];
      const remSec = exam.isFinal && exam.endsAt ? Math.max(0, Math.floor((exam.endsAt - Date.now()) / 1000)) : 0;

      el.innerHTML = `
        <div class="exam-shell">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              <span class="badge badge-primary">${esc(exam.protocolName)}</span>
              <span class="badge ${exam.isFinal ? 'badge-amber' : 'badge-neutral'}">${exam.isFinal ? esc(exam.chapterTitle) : (exam.isRetry ? 'Retry Incorrect' : 'Section-Aware Quiz')}</span>
            </div>
            <div style="display:flex;gap:10px;align-items:center">
              ${exam.isFinal ? `<span class="exam-timer-badge ${remSec <= 300 ? 'urgent' : ''}" id="finalExamTimerBadge">⏱ ${fmtMMSS(remSec)}</span>` : ''}
              <span class="mono" id="examAnsweredCount" style="font-size:0.84rem;color:var(--text-2)">Answered: ${answeredCount}/${total}</span>
            </div>
          </div>

          <div class="progress-track"><div class="progress-fill" style="width:${Math.round(((exam.idx + 1) / total) * 100)}%"></div></div>

          <div class="exam-q-nav">
            ${exam.questions.map((_, i) => `
              <button class="q-dot ${i === exam.idx ? 'current' : (typeof exam.answers[i] === 'number' ? 'answered' : '')}" data-qi="${i}" type="button">${i + 1}</button>
            `).join('')}
          </div>

          <div class="panel" style="padding:24px">
            <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px">
              <span class="mono" style="font-size:0.78rem;font-weight:700;color:var(--primary)">QUESTION ${exam.idx + 1} OF ${total}</span>
              <div style="display:flex;gap:5px;flex-wrap:wrap">
                ${(Array.isArray(q.tags) ? q.tags.slice(0, 3) : [q.primaryTag || 'RTL']).map((tg) => `<span class="q-tag ${Questions.tagCssClass(tg)}">${esc(tg)}</span>`).join('')}
                <span class="badge badge-diff-${PM.Sec.safeDifficulty(q.difficultyLevel)}">${esc(q.difficultyLevel || q.difficulty)}</span>
                <span class="badge badge-neutral mono">${esc(q.id)} • ${esc(q.type || 'conceptual')} • ${esc(q.topic || q.section)}</span>
              </div>
            </div>
            <h2 style="margin:0;font-size:1.22rem;line-height:1.4">${esc(q.question)}</h2>

            <div class="option-list">
              ${q.options.map((opt, oi) => `
                <button class="option-card ${exam.answers[exam.idx] === oi ? 'selected' : ''}" data-oi="${oi}" type="button">
                  <span class="opt-letter">${letters[oi]}</span>
                  <span style="font-size:0.94rem;padding-top:2px">${esc(opt)}</span>
                </button>
              `).join('')}
            </div>

            <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--border)">
              <button class="btn" id="examPrevBtn" type="button" ${exam.idx === 0 ? 'disabled' : ''}>← Previous</button>
              <div style="display:flex;gap:8px">
                ${exam.idx < total - 1
                  ? `<button class="btn btn-primary" id="examNextBtn" type="button">Next →</button>`
                  : ''}
                <button class="btn btn-emerald" id="examSubmitBtn" type="button">${exam.isFinal ? 'Submit Final Exam' : 'Submit Assessment'}</button>
              </div>
            </div>
          </div>
        </div>
      `;

      if (exam.isFinal) startFinalExamTimer();

      el.querySelectorAll('.q-dot').forEach((d) => d.addEventListener('click', () => {
        exam.idx = Number(d.dataset.qi);
        state.savedExam = exam;
        saveState();
        renderAssessmentView();
      }));
      el.querySelectorAll('.option-card').forEach((opt) => opt.addEventListener('click', () => {
        const picked = Number(opt.dataset.oi);
        exam.answers[exam.idx] = picked;
        state.savedExam = exam;
        saveState();
        // Targeted DOM update avoids full re-render on low-RAM Android devices
        el.querySelectorAll('.option-card').forEach((c) => {
          c.classList.toggle('selected', Number(c.dataset.oi) === picked);
        });
        const dot = el.querySelector(`.q-dot[data-qi="${exam.idx}"]`);
        if (dot && !dot.classList.contains('current')) dot.classList.add('answered');
        const cnt = document.getElementById('examAnsweredCount');
        if (cnt) cnt.textContent = `Answered: ${Object.keys(exam.answers).length}/${total}`;
      }));
      document.getElementById('examPrevBtn').addEventListener('click', () => {
        if (exam.idx > 0) {
          exam.idx -= 1;
          state.savedExam = exam;
          saveState();
          renderAssessmentView();
        }
      });
      const nextBtn = document.getElementById('examNextBtn');
      if (nextBtn) nextBtn.addEventListener('click', () => {
        if (exam.idx < total - 1) {
          exam.idx += 1;
          state.savedExam = exam;
          saveState();
          renderAssessmentView();
        }
      });
      document.getElementById('examSubmitBtn').addEventListener('click', submitCurrentExam);
    }

    // ----------------------------------------------------------------------
    // View: Progress, Topic Analytics, Report Download & Certificate
    // ----------------------------------------------------------------------
    function renderProgressView() {
      const el = document.getElementById('view-progress');
      const stats = computeOverallStats();

      // Topic-wise accuracy by protocol
      const topicMap = {};
      state.assessments.forEach((a) => {
        if (!topicMap[a.protocolName]) topicMap[a.protocolName] = { correct: 0, total: 0, attempts: 0 };
        topicMap[a.protocolName].correct += a.score;
        topicMap[a.protocolName].total += a.total;
        topicMap[a.protocolName].attempts += 1;
      });
      const topics = Object.entries(topicMap).map(([name, t]) => ({
        name, attempts: t.attempts, total: t.total, pct: Math.round((t.correct / Math.max(1, t.total)) * 100)
      })).sort((a, b) => b.pct - a.pct);

      el.innerHTML = `
        <div class="page-head">
          <div>
            <h1 class="page-title">My Progress &amp; Analytics</h1>
            <p class="page-sub">Topic-wise mastery, full assessment history, downloadable report, and completion certificates.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" id="dlReportBtn" type="button">Download Progress Report</button>
            <button class="btn btn-primary" id="openCertBtn" type="button">View Certificate</button>
          </div>
        </div>

        <div class="dash-grid-2">
          <div class="panel">
            <h2 class="section-title" style="margin-bottom:12px">Topic-Wise Assessment Accuracy</h2>
            ${topics.length === 0 ? `<p style="margin:0;color:var(--text-2);font-size:0.9rem">Complete an assessment to view per-protocol accuracy analytics.</p>` : `
              <div class="cat-bar-list">
                ${topics.map((t) => `
                  <div class="cat-bar-row">
                    <div class="cat-bar-top"><span>${esc(t.name)} <span style="color:var(--text-3);font-weight:500">(${t.attempts} quiz)</span></span><span class="mono">${t.pct}%</span></div>
                    <div class="progress-track"><div class="progress-fill" style="width:${t.pct}%"></div></div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          <div class="panel">
            <h2 class="section-title" style="margin-bottom:12px">Summary Snapshot</h2>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <div class="kpi-card"><div class="kpi-label">Total Time</div><div class="kpi-value" style="color:var(--primary)">${fmtHoursMins(state.totalStudySeconds)}</div></div>
              <div class="kpi-card"><div class="kpi-label">Avg Score</div><div class="kpi-value" style="color:var(--emerald)">${stats.avgScore == null ? '—' : stats.avgScore + '%'}</div></div>
              <div class="kpi-card"><div class="kpi-label">Chapters Done</div><div class="kpi-value">${stats.chaptersCompleted}/${stats.totalChapters}</div></div>
              <div class="kpi-card"><div class="kpi-label">Questions</div><div class="kpi-value">${stats.totalQuestions}</div></div>
            </div>
          </div>
        </div>

        <div class="panel">
          <h2 class="section-title" style="margin-bottom:12px">Assessment History (${state.assessments.length})</h2>
          ${state.assessments.length === 0 ? `<div class="empty-state">No assessments recorded yet.</div>` : `
            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>Date</th><th>Protocol</th><th>Chapter</th><th>Difficulty</th><th>Score</th><th>Status</th></tr></thead>
                <tbody>
                  ${state.assessments.slice().reverse().map((a) => `
                    <tr>
                      <td class="mono" style="font-size:0.78rem;color:var(--text-3)">${new Date(a.date).toLocaleString()}</td>
                      <td><strong>${esc(a.protocolName)}</strong></td>
                      <td>${esc(a.chapterTitle)}</td>
                      <td><span class="badge badge-neutral">${esc(a.difficulty)}</span></td>
                      <td class="mono">${PM.Sec.clampInt(a.score, 0, 500, 0)}/${PM.Sec.clampInt(a.total, 1, 500, 1)} (${PM.Sec.clampPct(a.pct)}%)</td>
                      <td><span class="badge ${a.passed ? 'badge-emerald' : 'badge-rose'}">${a.passed ? 'PASS' : 'REVIEW'}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      const skHost = document.createElement('div'); el.appendChild(skHost); if (PM.Analytics) PM.Analytics.renderSkillDashboard(skHost, state);
      document.getElementById('dlReportBtn').addEventListener('click', downloadProgressReport);
      document.getElementById('openCertBtn').addEventListener('click', () => openCertificateModal(Content.findProtocol(readerCtx.protocolId)));
    }

    function downloadProgressReport() {
      const p = state.profile || { name: 'Learner', category: 'General', passwordHash: '' };
      const stats = computeOverallStats();
      const lines = [
        'PROTOCOL MASTERY — PROGRESS REPORT',
        '==================================',
        `Student Name:       ${p.name}`,
        `Auth Credential:    ${p.passwordHash ? 'Local Password Protected' : 'Not Set'}`,
        `Focus Category:     ${p.category}`,
        `Generated:          ${new Date().toLocaleString()}`,
        '',
        `Total Study Time:   ${fmtHoursMins(state.totalStudySeconds)}`,
        `Protocols Studied:  ${stats.protocolsStudied}/${Content.PROTOCOLS.length}`,
        `Chapters Completed: ${stats.chaptersCompleted}/${stats.totalChapters}`,
        `Questions Answered: ${stats.totalQuestions}`,
        `Average Score:      ${stats.avgScore == null ? 'N/A' : stats.avgScore + '%'}`,
        `Current Streak:     ${getStreak()} days`,
        '',
        'ASSESSMENT HISTORY',
        '------------------',
        ...state.assessments.slice().reverse().map((a) =>
          `${new Date(a.date).toLocaleDateString()} | ${a.protocolName} - ${a.chapterTitle} | ${a.score}/${a.total} (${a.pct}%) | ${a.passed ? 'PASS' : 'REVIEW'}`
        )
      ];
      try {
        const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `protocol-mastery-report-${DB.todayKey()}.txt`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => { try { URL.revokeObjectURL(url); } catch (revErr) {} }, 1500);
        toast('Progress report downloaded!', 'success');
      } catch (err) {
        toast('Could not download report: ' + (err && err.message ? err.message : 'browser blocked download.'), 'error');
      }
    }

    function makeCredentialId(name, protoCode, studentId = '', attemptId = '') {
      const existingIds = new Set((state.certificates || []).map((c) => c.certId));
      const cleanCode = String(protoCode || 'SPEC').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6);
      let attempt = 0;
      while (attempt < 20) {
        const seed = `${name}|${cleanCode}|${studentId}|${attemptId}|${Date.now()}|${attempt}|${Math.random()}`;
        let h = 2166136261;
        for (let i = 0; i < seed.length; i++) {
          h ^= seed.charCodeAt(i);
          h = Math.imul(h, 16777619) >>> 0;
        }
        const hex = h.toString(16).toUpperCase().padStart(8, '0');
        const id = `PM-${cleanCode}-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
        if (!existingIds.has(id)) return id;
        attempt += 1;
      }
      return `PM-${cleanCode}-${Date.now().toString(36).toUpperCase().slice(-8)}`;
    }

    function openCertificatesHub() {
      const earned = state.certificates || [];
      const rows = Content.PROTOCOLS.map((p) => ({ p, st: getCourseCertStatus(p) }));
      openModal({
        title: `Certificates & Credentials (${earned.length} Earned)`,
        wide: true,
        bodyHtml: `
          ${earned.length > 0 ? `
            <div style="margin-bottom:8px">
              <h3 style="margin:0 0 8px;font-size:0.92rem;color:var(--emerald)">Earned Certificates</h3>
              <div style="display:flex;flex-direction:column;gap:8px">
                ${earned.map((c) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:var(--emerald-soft);border:1px solid rgba(52,211,153,0.35)">
                    <div>
                      <strong>${esc(c.courseTitle)}</strong>
                      <div class="mono" style="font-size:0.72rem;color:var(--text-2)">${esc(c.certId)} • Score ${PM.Sec.clampPct(c.scorePct)}% • ${new Date(c.issuedAt).toLocaleDateString()}</div>
                    </div>
                    <button class="btn btn-sm btn-emerald cert-hub-open-btn" data-pid="${esc(c.protocolId)}" type="button">View / Print PDF</button>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : `
            <p style="margin:0;color:var(--text-2);font-size:0.88rem">No certificates earned yet. Select any course below to view eligibility requirements or take its Final Exam.</p>
          `}
          <h3 style="margin:8px 0 6px;font-size:0.9rem">All Courses Eligibility</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px">
            ${rows.map(({ p, st }) => `
              <div style="padding:10px 12px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border);display:flex;flex-direction:column;gap:6px">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <strong style="font-size:0.86rem">${esc(p.name)}</strong>
                  <span class="badge ${st.eligible || st.existingCert ? 'badge-emerald' : 'badge-neutral'}">${st.eligible || st.existingCert ? 'READY' : `${st.doneCh}/${st.totalCh} ch`}</span>
                </div>
                <button class="btn btn-sm cert-hub-open-btn" data-pid="${esc(p.id)}" type="button">${st.eligible || st.existingCert ? 'Open Certificate' : 'View Requirements'}</button>
              </div>
            `).join('')}
          </div>
        `,
        footHtml: `<button class="btn" id="certHubCloseBtn" type="button">Close</button>`
      });
      document.getElementById('certHubCloseBtn').addEventListener('click', closeModal);
      document.querySelectorAll('.cert-hub-open-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const proto = Content.findProtocol(b.dataset.pid);
          openCertificateModal(proto);
        });
      });
    }

    function openCertificateModal(proto) {
      const targetProto = proto || Content.PROTOCOLS[0];
      const certSt = getCourseCertStatus(targetProto);
      const p = state.profile || { name: 'Distinguished Engineer', studentId: DB.makeStudentId(), passwordHash: '' };
      if (!p.studentId) p.studentId = DB.makeStudentId();

      // If not eligible yet, show clear eligibility checklist + button to launch Final Exam (while preserving preview honesty)
      if (!certSt.eligible && !certSt.existingCert) {
        openModal({
          title: `Certificate Eligibility — ${targetProto.name}`,
          bodyHtml: `
            <p style="margin:0;color:var(--text-2);font-size:0.9rem">
              Complete all requirements below to earn your official <strong>Protocol Mastery</strong> landscape credential for <strong>${esc(targetProto.name)}</strong>:
            </p>
            <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px">
              <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border)">
                <span>1. Complete all course chapters</span>
                <span class="badge ${certSt.chaptersMet ? 'badge-emerald' : 'badge-amber'}">${certSt.doneCh}/${certSt.totalCh}</span>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border)">
                <span>2. Pass mandatory section assessment</span>
                <span class="badge ${certSt.assessMet ? 'badge-emerald' : 'badge-amber'}">${certSt.chAssessCount} passed</span>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border)">
                <span>3. Pass Final Examination (≥${certSt.passPct}%)</span>
                <span class="badge ${certSt.finalMet ? 'badge-emerald' : 'badge-amber'}">${certSt.bestFinal ? certSt.bestFinal.pct + '%' : 'Not attempted'}</span>
              </div>
            </div>
            <div class="privacy-note" style="margin-top:4px">
              <strong>Local Credential Notice:</strong> Certificates are issued locally by <em>Protocol Mastery</em> for self-paced technical training — not by Coursera, a university, or an accredited certification body.
            </div>
          `,
          footHtml: `
            <button class="btn" id="certEligCloseBtn" type="button">Close</button>
            <button class="btn btn-primary" id="certEligReadBtn" type="button">Go to Course</button>
            <button class="btn btn-emerald" id="certEligExamBtn" type="button">Take Final Exam</button>
          `
        });
        document.getElementById('certEligCloseBtn').addEventListener('click', closeModal);
        document.getElementById('certEligReadBtn').addEventListener('click', () => { closeModal(); openReader(targetProto.id, null, true); });
        document.getElementById('certEligExamBtn').addEventListener('click', () => {
          closeModal();
          const qCount = Questions.countByProtocol(targetProto.name);
          launchFinalExam({
            scopeKey: targetProto.id,
            title: targetProto.id === 'axi4' ? 'AMBA AXI4 Master Certification' : `${targetProto.name} Course Exam`,
            protocolNames: [targetProto.name],
            maxCount: Math.min(50, qCount),
            durationSec: targetProto.id === 'axi4' ? 3600 : Math.max(600, qCount * 72)
          });
        });
        return;
      }

      const certRec = mintOrGetCertificate(targetProto, certSt);
      const stats = computeOverallStats();
      const credId = certRec.certId;
      const issueDate = new Date(certRec.issuedAt || Date.now()).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
      const verifyUrl = certRec.verifyUrl || `protocol-mastery://local-verify/${credId}`;
      const qrPayload = `PM-LOCAL:${credId}|${certRec.studentId}|${certRec.scorePct}%`;
      const qrSvg = PM.QR ? PM.QR.toSvg(qrPayload, 92) : '';
      const totalEstMin = targetProto.chapters.reduce((s, c) => s + (c.estMin || 6), 0);
      const estHours = Math.max(0.5, Math.round((totalEstMin / 60) * 10) / 10);
      const courseDuration = `${fmtHoursMins(certRec.studySeconds || state.totalStudySeconds)} studied (est. ${estHours.toFixed(1)}h core)`;
      const customSkillsMap = {
        'axi4': ['AXI4 5-Channel Arch', 'VALID/READY Handshake', '4KB & Burst Rules', 'Out-of-Order IDs', 'RTL & SVA'],
        'cdc-eng': ['Metastability & MTBF', 'Single/Pulse Sync', 'Gray-Code & Multi-Bit', 'Reset Bridge & RDC', 'Static CDC Concepts'],
        'fifo-design': ['Sync FIFO Architecture', 'Async Gray FIFO', 'Full/Empty Equations', 'FWFT & Variants', 'Self-Checking TB'],
        'ram-arch': ['SRAM vs DRAM', '1P / SDP / TDP RAM', 'Byte Enables & RDW', 'Macro Wrappers', 'Arbitration & TB'],
        'flow-ctrl': ['READY/VALID Stability', 'Backpressure Control', 'Pipeline Stall Logic', '2-Entry Skid Buffer', 'Credit-Based Flow'],
        'rtl-fundamentals': ['4/2-Phase Handshakes', 'Moore/Mealy FSMs', 'Round-Robin Arbiter', 'Reset & Coding Style', 'Lint Hygiene']
      };
      const skills = customSkillsMap[targetProto.id] || [targetProto.name, targetProto.category, 'Protocol Timing', 'Digital Design', 'Exam Verified'];

      const certHtml = `
        <div class="cert-shell" id="printableCert">
          <div class="cert-main">
            <div class="cert-top-row">
              <div class="cert-issuer">
                <div class="cert-issuer-mark" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="6" y="6" width="12" height="12" rx="2"></rect>
                    <path d="M9 1v5M15 1v5M9 18v5M15 18v5M1 9h5M1 15h5M18 9h5M18 15h5"></path>
                  </svg>
                </div>
                <div>
                  <div class="cert-brand">PROTOCOL MASTERY</div>
                  <div class="cert-brand-sub">Semiconductor &amp; Digital Design Training Platform</div>
                </div>
              </div>
              <span class="cert-date-tag">Issued ${esc(issueDate)}</span>
            </div>

            <div class="cert-body-content">
              <div class="cert-eyebrow">Certificate of Technical Completion</div>
              <h2 class="cert-title">${esc(certRec.courseTitle || targetProto.name)}</h2>
              <p class="cert-subline">This credential certifies that</p>
              <div class="cert-name">${esc(certRec.studentName || p.name)}</div>
              <p class="cert-statement">
                Student ID <strong class="mono">${esc(certRec.studentId || p.studentId)}</strong> has completed all required modules, technical reading checkpoints, and the final examination in
                <strong>${esc(targetProto.name)}</strong> (${esc(targetProto.category)}) on <strong>PROTOCOL MASTERY</strong>.
              </p>

              <div class="cert-skills">
                ${skills.map((sk) => `<span class="cert-skill-chip">${esc(sk)}</span>`).join('')}
              </div>

              <div class="cert-stats-row">
                <div class="cert-stat-box">
                  <div class="cert-stat-lbl">Final Score</div>
                  <div class="cert-stat-val" style="color:#059669">${PM.Sec.clampPct(certRec.scorePct)}%</div>
                </div>
                <div class="cert-stat-box">
                  <div class="cert-stat-lbl">Chapters</div>
                  <div class="cert-stat-val">${certSt.doneCh}/${certSt.totalCh}</div>
                </div>
                <div class="cert-stat-box">
                  <div class="cert-stat-lbl">Assessments</div>
                  <div class="cert-stat-val">${state.assessments.length}</div>
                </div>
                <div class="cert-stat-box">
                  <div class="cert-stat-lbl">Duration</div>
                  <div class="cert-stat-val" style="font-size:0.74rem">${esc(courseDuration)}</div>
                </div>
              </div>

              <div class="cert-sig-row">
                <div class="cert-sig-block">
                  <svg viewBox="0 0 180 38" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <path d="M6 28 C20 6, 30 34, 42 18 C50 8, 56 30, 70 20 C82 12, 92 26, 108 16 C122 8, 134 26, 168 18" stroke="#0b1930" stroke-width="2" stroke-linecap="round"/>
                  </svg>
                  <div class="cert-sig-line">Authorized Issuer — Protocol Mastery</div>
                  <div class="cert-sig-role">Curriculum &amp; Assessment Board</div>
                </div>
                <div class="cert-sig-block">
                  <svg viewBox="0 0 180 38" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <path d="M10 24 C28 10, 32 30, 52 14 C64 6, 70 30, 88 20 C102 12, 118 28, 138 14 C150 6, 162 24, 174 20" stroke="#0369a1" stroke-width="2" stroke-linecap="round"/>
                  </svg>
                  <div class="cert-sig-line">Assessment Engine Verification</div>
                  <div class="cert-sig-role">${p.passwordHash ? 'Local Account Protected' : 'Offline Training Record'}</div>
                </div>
              </div>

              <div class="cert-disclaimer">
                <strong>Issuing Platform Disclaimer:</strong> Issued strictly by <strong>Protocol Mastery</strong> as a self-paced offline technical training credential. It is <em>not</em> issued by Coursera, a university, or an accredited certification body.
              </div>
            </div>
          </div>

          <aside class="cert-ribbon">
            <div>
              <div class="cert-ribbon-kicker">Protocol Track</div>
              <div class="cert-ribbon-track">${esc(targetProto.name)}</div>
            </div>

            <div class="cert-seal-wrap" aria-hidden="true">
              <svg viewBox="0 0 140 120" width="110" height="96" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#fde68a"/>
                    <stop offset="50%" stop-color="#f59e0b"/>
                    <stop offset="100%" stop-color="#b45309"/>
                  </linearGradient>
                </defs>
                <circle cx="70" cy="58" r="44" fill="url(#goldGrad)"/>
                <circle cx="70" cy="58" r="37" fill="#0b1930" stroke="#fde68a" stroke-width="2"/>
                <circle cx="70" cy="58" r="30" fill="none" stroke="rgba(56,189,248,0.55)" stroke-width="1.2" stroke-dasharray="3 2"/>
                <text x="70" y="54" fill="#fde68a" font-size="11" font-family="monospace" font-weight="800" text-anchor="middle" letter-spacing="1">${esc(targetProto.code)}</text>
                <text x="70" y="68" fill="#e2e8f0" font-size="7" font-family="sans-serif" font-weight="700" text-anchor="middle" letter-spacing="1.4">VERIFIED</text>
                <text x="70" y="79" fill="#38bdf8" font-size="6.5" font-family="monospace" font-weight="700" text-anchor="middle">MASTERY</text>
              </svg>
            </div>

            <div class="cert-verify-box">
              <div class="cert-verify-label">Certificate ID</div>
              <div class="cert-verify-id">${esc(credId)}</div>
              <div class="cert-qr-box">${qrSvg}</div>
              <div class="cert-verify-url">${esc(verifyUrl)}</div>
              <div class="cert-verify-note">Local-only verification URL<br/>(no external verification server)</div>
            </div>
          </aside>
        </div>
      `;

      openModal({
        title: 'Official Certificate Preview (Landscape Print-to-PDF)',
        wide: true,
        bodyHtml: certHtml,
        footHtml: `
          <button class="btn" id="certCloseBtn" type="button">Close</button>
          <button class="btn" id="certDownloadBtn" type="button">Download (.html)</button>
          <button class="btn btn-primary" id="certPrintBtn" type="button">Print / Save as PDF</button>
        `
      });
      document.getElementById('certCloseBtn').addEventListener('click', closeModal);
      document.getElementById('certPrintBtn').addEventListener('click', () => window.print());
      document.getElementById('certDownloadBtn').addEventListener('click', () => {
        try {
          const cssText = PM.Sec.sanitizeStyleText(Array.from(document.querySelectorAll('style')).map((s) => s.textContent || '').join('\n'));
          const standalone = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; base-uri 'none'; form-action 'none';"/><title>Certificate — ${esc(certRec.studentName)} — ${esc(targetProto.name)}</title><style>${cssText}body{padding:20px;display:grid;place-items:center;min-height:100vh;background:#0f172a;}.cert-shell{max-width:980px;width:100%;}@media print{body{padding:0;background:#fff;}}</style></head><body>${certHtml}</body></html>`;
          const blob = new Blob([standalone], { type: 'text/html' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `certificate-${targetProto.code.toLowerCase()}-${DB.todayKey()}.html`;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => { try { URL.revokeObjectURL(url); } catch (revErr) {} }, 1500);
          toast('Certificate downloaded (.html — open & Print to PDF)!', 'success');
        } catch (err) {
          toast('Could not download certificate: ' + (err && err.message ? err.message : 'browser blocked download.'), 'error');
        }
      });
    }

    // ----------------------------------------------------------------------
    // View: Bookmarks & Notes
    // ----------------------------------------------------------------------
    function renderBookmarksView() {
      const el = document.getElementById('view-bookmarks');
      const noteEntries = Object.entries(state.notes).filter(([, n]) => n && n.text);

      el.innerHTML = `
        <h1 class="page-title">Bookmarks &amp; Study Notes</h1>
        <p class="page-sub">Quick access to saved technical sections and personal engineering notes.</p>

        <div class="dash-grid-2">
          <div class="panel">
            <h2 class="section-title" style="margin-bottom:12px">Bookmarked Sections (${state.bookmarks.length})</h2>
            ${state.bookmarks.length === 0 ? `<p style="margin:0;color:var(--text-2);font-size:0.9rem">No bookmarks yet. Click <strong>☆ Bookmark</strong> on any section inside Read Mode.</p>` : `
              <div style="display:flex;flex-direction:column;gap:8px">
                ${state.bookmarks.map((b, i) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border)">
                    <div style="min-width:0">
                      <div style="font-size:0.75rem;color:var(--primary);font-family:var(--font-mono)">${esc(b.protocolName)}</div>
                      <div style="font-weight:700;font-size:0.88rem">${esc(b.sectionTitle)}</div>
                    </div>
                    <div style="display:flex;gap:6px;flex-shrink:0">
                      <button class="btn btn-sm btn-primary bm-open-btn" data-p="${esc(b.protocolId)}" data-c="${esc(b.chapterId)}" data-s="${esc(b.sectionId)}" type="button">Open</button>
                      <button class="btn btn-sm btn-ghost bm-del-btn" data-i="${i}" type="button">✕</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          <div class="panel">
            <h2 class="section-title" style="margin-bottom:12px">Chapter Notes (${noteEntries.length})</h2>
            ${noteEntries.length === 0 ? `<p style="margin:0;color:var(--text-2);font-size:0.9rem">No notes saved yet. Use the Notes box in the Read Mode sidebar.</p>` : `
              <div style="display:flex;flex-direction:column;gap:10px">
                ${noteEntries.map(([key, n]) => `
                  <div style="padding:12px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border)">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
                      <strong style="font-size:0.84rem;color:var(--primary)">${esc(n.protocolName)} — ${esc(n.chapterTitle)}</strong>
                      <button class="btn btn-sm btn-ghost note-jump-btn" data-p="${esc(n.protocolId)}" data-c="${esc(n.chapterId)}" type="button">Jump</button>
                    </div>
                    <div style="font-size:0.86rem;color:var(--text-2);white-space:pre-wrap">${esc(n.text)}</div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>
      `;

      el.querySelectorAll('.bm-open-btn').forEach((b) => b.addEventListener('click', () => {
        openReader(b.dataset.p, b.dataset.c, true);
        setTimeout(() => {
          const sec = document.getElementById(`sec-${b.dataset.s}`);
          if (sec) sec.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      }));
      el.querySelectorAll('.bm-del-btn').forEach((b) => b.addEventListener('click', () => {
        state.bookmarks.splice(Number(b.dataset.i), 1);
        saveState();
        updateChrome();
        renderBookmarksView();
      }));
      el.querySelectorAll('.note-jump-btn').forEach((b) => b.addEventListener('click', () => {
        openReader(b.dataset.p, b.dataset.c, true);
      }));
    }

    // ----------------------------------------------------------------------
    // View: Interview Questions Bank (Clean Q&A + MCQ + Compact Table)
    // ----------------------------------------------------------------------
    let ivPageLimit = 25;
    let ivRevealAll = false; // Answers strictly hidden until user explicitly reveals
    let ivViewMode = 'qa'; // 'qa' | 'mcq' | 'table' | 'sim'
    let ivSearchTimer = null;
    const ivRevealedIds = new Set();
    let ivSimIdx = 0;
    let ivSimRevealed = false;
    let ivSimFollowUpOpen = false;
    let ivSimDraft = '';

    function getInterviewFiltered() {
      const f = state.interviewFilter || { tag: 'ALL', difficulty: 'all', type: 'all', status: 'all', search: '' };
      const masteredSet = new Set(Array.isArray(state.interviewMastered) ? state.interviewMastered : []);
      const qStr = String(f.search || '').trim().toLowerCase();
      return Questions.BANK.filter((q) => {
        if (f.tag && f.tag !== 'ALL' && !(Array.isArray(q.tags) && q.tags.includes(f.tag))) return false;
        if (f.difficulty && f.difficulty !== 'all' && !Questions.matchesDifficulty(q, f.difficulty)) return false;
        if (f.type && f.type !== 'all' && q.type !== f.type) return false;
        if (f.status === 'mastered' && !masteredSet.has(q.id)) return false;
        if (f.status === 'unmastered' && masteredSet.has(q.id)) return false;
        if (qStr) {
          const isShown = ivRevealAll || ivRevealedIds.has(q.id);
          const hay = (isShown
            ? `${q.id} ${q.protocol} ${q.topic || ''} ${q.chapter || ''} ${q.question} ${q.shortAnswer || ''} ${q.explanation} ${(q.tags || []).join(' ')}`
            : `${q.id} ${q.protocol} ${q.topic || ''} ${q.chapter || ''} ${q.question} ${(q.tags || []).join(' ')}`
          ).toLowerCase();
          if (!hay.includes(qStr)) return false;
        }
        return true;
      });
    }

    function exportInterviewMarkdown(filteredList, activeTag) {
      if (!filteredList.length) {
        toast('Nothing to export for the current filter.', 'warning');
        return;
      }
      const tagTitle = activeTag && activeTag !== 'ALL' ? activeTag : 'ALL Domains';
      let includedAns = 0;
      const lines = [
        `# Protocol Mastery — Interview Questions Sheet (${tagTitle})`,
        `Exported: ${new Date().toLocaleString()} | Questions: ${filteredList.length}`,
        ''
      ];
      filteredList.forEach((q, idx) => {
        const showAns = ivRevealAll || ivRevealedIds.has(q.id);
        lines.push(`## ${idx + 1}. [${q.id}] ${q.question}`);
        lines.push(`- **Tags:** ${(q.tags || []).join(', ')} | **Level:** ${q.difficultyLevel || q.difficulty} | **Protocol:** ${q.protocol}`);
        if (showAns) {
          includedAns += 1;
          lines.push(`- **Short Answer:** ${q.shortAnswer || q.options[q.answer]}`);
          lines.push(`- **Spec Points / Explanation:** ${q.explanation}`);
          if (q.specRef) lines.push(`- **Spec Reference:** ${q.specRef}`);
        } else {
          lines.push(`- **Answer:** *(Hidden — reveal in app before exporting if you want answers included)*`);
        }
        lines.push('');
      });
      try {
        const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `interview-qa-${String(tagTitle).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${DB.todayKey()}.md`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => { try { URL.revokeObjectURL(url); } catch (revErr) {} }, 1500);
        toast(`Exported ${filteredList.length} Qs (${includedAns} with revealed answers & spec points).`, 'success');
      } catch (err) {
        toast('Export failed: ' + (err && err.message ? err.message : 'browser blocked download.'), 'error');
      }
    }

    function launchInterviewQuiz(filteredList, activeTag) {
      if (!filteredList.length) {
        toast('No interview questions match the current filter.', 'warning');
        return;
      }
      const picked = Quiz.shuffle(filteredList).slice(0, Math.min(10, filteredList.length)).map((q) => Quiz.randomizeOptions(q));
      const now = Date.now();
      const firstProto = Content.PROTOCOLS.find((p) => p.name === picked[0].protocol) || Content.findProtocol(readerCtx.protocolId);
      const label = activeTag && activeTag !== 'ALL' ? `${activeTag} Interview Practice` : 'Mixed Interview Practice';
      stopFinalExamTimer();
      exam = {
        mode: 'active',
        isFinal: false,
        attemptKey: `IVKEY-${now}-${Math.floor(Math.random() * 100000)}`,
        scopeKey: firstProto.id,
        protocolId: firstProto.id,
        protocolName: label,
        chapterId: 'interview-bank',
        chapterTitle: `${picked.length} Tagged MCQ${picked.length === 1 ? '' : 's'}`,
        difficulty: (state.interviewFilter && state.interviewFilter.difficulty) || 'all',
        questions: picked,
        idx: 0,
        answers: {},
        startedAt: now,
        result: null,
        isRetry: false
      };
      state.savedExam = exam;
      saveState();
      switchView('assessment');
    }

    function renderInterviewView() {
      const el = document.getElementById('view-interview');
      if (!el) return;
      if (!state.interviewFilter || typeof state.interviewFilter !== 'object') {
        state.interviewFilter = { tag: 'ALL', difficulty: 'all', type: 'all', status: 'all', search: '' };
      }
      if (!Array.isArray(state.interviewMastered)) state.interviewMastered = [];

      const f = state.interviewFilter;
      const counts = Questions.tagCounts();
      const masteredSet = new Set(state.interviewMastered);
      const filtered = getInterviewFiltered();
      const visible = filtered.slice(0, ivPageLimit);
      const letters = ['A', 'B', 'C', 'D'];
      const signOffTags = ['Lint', 'CDC', 'STA', 'Reset', 'DFT', 'Low Power', 'Synthesis', 'FIFO', 'FSM', 'RAM', 'Flow Control', 'Backpressure', 'Arbiter', 'RTL', 'Verilog', 'SystemVerilog', 'SVA', 'Timing', 'Handshake', 'Debug'];
      const protoTags = Questions.DOMAIN_TAGS.filter((t) => !signOffTags.includes(t));
      const totalBank = Questions.BANK.length;
      const masteredPct = Math.round((masteredSet.size / Math.max(1, totalBank)) * 100);
      const coreSignOffTotal = Questions.BANK.filter((q) => (q.tags || []).some((t) => t === 'Lint' || t === 'CDC' || t === 'STA')).length;

      const renderCardList = () => {
        if (ivViewMode === 'sim') {
          if (!state.rtlSimStats || typeof state.rtlSimStats !== 'object') {
            state.rtlSimStats = { attempted: 0, selfPassed: 0, selfReview: 0, lastIdx: 0 };
          }
          const simIdx = Math.max(0, Math.min(filtered.length - 1, ivSimIdx));
          const sq = filtered[simIdx];
          const isMastered = masteredSet.has(sq.id);
          const shortAns = sq.shortAnswer || (sq.options && sq.options[sq.answer]) || '';
          const simAcc = state.rtlSimStats.attempted > 0
            ? Math.round((state.rtlSimStats.selfPassed / state.rtlSimStats.attempted) * 100)
            : 0;
          return `
            <div class="sim-shell">
              <div class="sim-stats-strip">
                <div class="iv-kpi-card"><div class="iv-kpi-lbl">Simulator Q</div><div class="iv-kpi-val" style="color:var(--primary)">${simIdx + 1}/${filtered.length}</div></div>
                <div class="iv-kpi-card"><div class="iv-kpi-lbl">Evaluated</div><div class="iv-kpi-val">${state.rtlSimStats.attempted}</div></div>
                <div class="iv-kpi-card"><div class="iv-kpi-lbl">Self-Passed</div><div class="iv-kpi-val" style="color:var(--emerald)">${state.rtlSimStats.selfPassed} (${simAcc}%)</div></div>
                <div class="iv-kpi-card"><div class="iv-kpi-lbl">Flagged Review</div><div class="iv-kpi-val" style="color:var(--amber)">${state.rtlSimStats.selfReview}</div></div>
              </div>
              <div class="sim-card">
                <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                    <span class="badge badge-neutral mono">${esc(sq.id)}</span>
                    <span class="badge badge-diff-${PM.Sec.safeDifficulty(sq.difficultyLevel)}">${esc(sq.difficultyLevel || sq.difficulty)}</span>
                    <span class="badge badge-primary">${esc(sq.protocol)}</span>
                    <span class="badge badge-neutral">${esc(sq.topic || sq.chapter)}</span>
                  </div>
                  <div style="display:flex;gap:5px;flex-wrap:wrap">
                    ${(sq.tags || []).slice(0, 3).map((tg) => `<span class="q-tag ${Questions.tagCssClass(tg)}">${esc(tg)}</span>`).join('')}
                  </div>
                </div>
                <h2 style="margin:0;font-size:1.18rem;line-height:1.45">${esc(sq.question)}</h2>
                <div class="field" style="margin:0">
                  <label for="simDraftInput" style="font-size:0.78rem;color:var(--text-3)">Your Answer Draft (optional — type key engineering points before evaluating)</label>
                  <textarea class="sim-textarea" id="simDraftInput" placeholder="Explain root cause, architecture trade-off, signal stability rule, or Verilog snippet...">${esc(ivSimDraft)}</textarea>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                  <button class="btn btn-primary" id="simEvalBtn" type="button">${ivSimRevealed ? 'Hide Answer' : 'Evaluate / Reveal Answer →'}</button>
                  <button class="btn" id="simPrevBtn" type="button" ${simIdx === 0 ? 'disabled' : ''}>← Prev</button>
                  <button class="btn" id="simNextBtn" type="button">Next Q →</button>
                  <button class="btn btn-ghost" id="simShuffleBtn" type="button">Shuffle Jump</button>
                </div>
                ${ivSimRevealed ? `
                  <div class="iv-short-ans">
                    <div class="iv-short-lbl">Correct Answer</div>
                    <div>${esc(shortAns)}</div>
                  </div>
                  <div class="iv-explain-note">
                    <strong>Underlying Engineering Explanation:</strong> ${esc(sq.explanation)}
                    ${sq.specRef ? `<div class="mono" style="margin-top:5px;font-size:0.72rem;color:var(--text-3)">${esc(sq.specRef)}</div>` : ''}
                  </div>
                  ${sq.rtlCode ? `
                    <div>
                      <span class="code-label">Reference Verilog / SystemVerilog</span>
                      <pre class="code-block">${esc(sq.rtlCode)}</pre>
                    </div>
                  ` : ''}
                  ${sq.followUp ? `
                    <div class="sim-followup-box">
                      <div style="font-size:0.72rem;font-family:var(--font-mono);font-weight:800;color:var(--violet);text-transform:uppercase;margin-bottom:4px">Interviewer Follow-Up Question</div>
                      <div style="font-weight:700;margin-bottom:6px">${esc(sq.followUp)}</div>
                      ${ivSimFollowUpOpen
                        ? `<div style="font-size:0.86rem;color:var(--text-2);padding-top:6px;border-top:1px solid rgba(167,139,250,0.3)"><strong>Suggested Answer:</strong> ${esc(sq.followUpAns || '')}</div>`
                        : `<button class="btn btn-sm" id="simFollowUpBtn" type="button">Reveal Follow-Up Answer</button>`}
                    </div>
                  ` : ''}
                  <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--border);align-items:center">
                    <span style="font-size:0.8rem;color:var(--text-3)">Self-Evaluate:</span>
                    <button class="btn btn-sm btn-emerald" id="simPassBtn" type="button">✓ Got It (Mark Mastered)</button>
                    <button class="btn btn-sm btn-danger" id="simReviewBtn" type="button">↺ Needs Review</button>
                    ${isMastered ? `<span class="badge badge-emerald">Already Mastered</span>` : ''}
                  </div>
                ` : ''}
              </div>
            </div>
          `;
        }
        if (ivViewMode === 'table') {
          return `
            <div class="iv-table-wrap">
              <table class="iv-table">
                <thead>
                  <tr>
                    <th style="width:92px">ID</th>
                    <th style="width:150px">Tags</th>
                    <th>Question</th>
                    <th style="width:36%">Answer &amp; Spec Points</th>
                    <th style="width:96px">Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${visible.map((q) => {
                    const isMastered = masteredSet.has(q.id);
                    const isShown = ivRevealAll || ivRevealedIds.has(q.id);
                    const shortAns = q.shortAnswer || q.options[q.answer] || '';
                    return `
                      <tr class="${isMastered ? 'mastered' : ''}">
                        <td class="mono" style="font-size:0.75rem;color:var(--text-3);white-space:nowrap">${esc(q.id)}</td>
                        <td>
                          <div style="display:flex;gap:4px;flex-wrap:wrap">
                            ${(q.tags || []).slice(0, 3).map((tg) => `<button class="q-tag ${Questions.tagCssClass(tg)}" data-iv-tag="${esc(tg)}" type="button">${esc(tg)}</button>`).join('')}
                          </div>
                        </td>
                        <td style="font-weight:600;color:var(--text)">${esc(q.question)}</td>
                        <td style="color:${isShown ? 'var(--text)' : 'var(--text-3)'}">
                          ${isShown
                            ? `
                              <div style="display:flex;flex-direction:column;gap:4px">
                                <div><strong>${esc(shortAns)}</strong></div>
                                <div style="font-size:0.78rem;color:var(--text-2)"><strong>Spec Points:</strong> ${esc(q.explanation)}</div>
                                ${q.specRef ? `<div class="mono" style="font-size:0.7rem;color:var(--text-3)">${esc(q.specRef)} • ${esc(q.topic || q.chapter)}</div>` : ''}
                                <div><button class="btn btn-sm btn-ghost iv-reveal-btn" data-id="${esc(q.id)}" type="button" style="padding:2px 8px;font-size:0.7rem">Hide Answer</button></div>
                              </div>
                            `
                            : `<button class="btn btn-sm iv-reveal-btn" data-id="${esc(q.id)}" type="button">Reveal Answer &amp; Spec Points</button>`}
                        </td>
                        <td>
                          <button class="btn btn-sm ${isMastered ? 'btn-emerald' : ''} iv-master-btn" data-id="${esc(q.id)}" type="button">${isMastered ? '✓' : 'Mark'}</button>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `;
        }

        if (ivViewMode === 'qa') {
          return `
            <div class="iv-list" id="ivList">
              ${visible.map((q) => {
                const isMastered = masteredSet.has(q.id);
                const isShown = ivRevealAll || ivRevealedIds.has(q.id);
                const shortAns = q.shortAnswer || q.options[q.answer] || '';
                return `
                  <article class="iv-card ${isMastered ? 'mastered' : ''}" data-iv-id="${esc(q.id)}">
                    <div class="iv-card-top">
                      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                        <span class="badge badge-neutral mono">${esc(q.id)}</span>
                        <span class="badge badge-diff-${PM.Sec.safeDifficulty(q.difficultyLevel)}">${esc(q.difficultyLevel || q.difficulty)}</span>
                        <span class="badge badge-primary">${esc(q.protocol)}</span>
                      </div>
                      <div style="display:flex;gap:5px;flex-wrap:wrap">
                        ${(q.tags || []).slice(0, 4).map((tg) => `<button class="q-tag ${Questions.tagCssClass(tg)}" data-iv-tag="${esc(tg)}" type="button" title="Filter by ${esc(tg)}">${esc(tg)}</button>`).join('')}
                      </div>
                    </div>

                    <h3 class="iv-question">${esc(q.question)}</h3>

                    ${isShown ? `
                      <div class="iv-short-ans">
                        <div class="iv-short-lbl">Answer</div>
                        <div>${esc(shortAns)}</div>
                      </div>
                      <div class="iv-explain-note">
                        <strong>Spec Points:</strong> ${esc(q.explanation)}
                        ${q.specRef ? `<div class="mono" style="margin-top:5px;font-size:0.72rem;color:var(--text-3)">${esc(q.specRef)} • ${esc(q.topic || q.chapter)}</div>` : ''}
                      </div>
                    ` : `
                      <div style="font-size:0.8rem;color:var(--text-3);font-style:italic">Answer hidden — try solving it yourself first, then click below to reveal with spec points.</div>
                    `}

                    <div class="iv-card-foot">
                      <div style="display:flex;gap:7px;flex-wrap:wrap">
                        <button class="btn btn-sm ${isShown ? '' : 'btn-primary'} iv-reveal-btn" data-id="${esc(q.id)}" type="button">${isShown ? 'Hide Answer' : 'Reveal Answer &amp; Spec Points'}</button>
                      </div>
                      <button class="btn btn-sm ${isMastered ? 'btn-emerald' : ''} iv-master-btn" data-id="${esc(q.id)}" type="button">${isMastered ? '✓ Mastered' : 'Mark Mastered'}</button>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          `;
        }

        // Default full MCQ cards mode
        return `
          <div class="iv-list" id="ivList">
            ${visible.map((q) => {
              const isMastered = masteredSet.has(q.id);
              const isShown = ivRevealAll || ivRevealedIds.has(q.id);
              const shortAns = q.shortAnswer || q.options[q.answer] || '';
              return `
                <article class="iv-card ${isMastered ? 'mastered' : ''}" data-iv-id="${esc(q.id)}">
                  <div class="iv-card-top">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                      <span class="badge badge-neutral mono">${esc(q.id)}</span>
                      <span class="badge badge-diff-${PM.Sec.safeDifficulty(q.difficultyLevel)}">${esc(q.difficultyLevel || q.difficulty)}</span>
                      <span class="badge badge-neutral">${esc(q.type || 'conceptual')}</span>
                      <span class="badge badge-primary">${esc(q.protocol)}</span>
                    </div>
                    <div style="display:flex;gap:5px;flex-wrap:wrap">
                      ${(q.tags || []).slice(0, 4).map((tg) => `<button class="q-tag ${Questions.tagCssClass(tg)}" data-iv-tag="${esc(tg)}" type="button" title="Filter by ${esc(tg)}">${esc(tg)}</button>`).join('')}
                    </div>
                  </div>
                  <h3 class="iv-question">${esc(q.question)}</h3>
                  <div class="iv-opts">
                    ${q.options.map((opt, oi) => `
                      <div class="iv-opt ${isShown && oi === q.answer ? 'correct' : ''}">
                        <span class="mono" style="font-weight:800;margin-right:5px">${letters[oi]}.</span>${esc(opt)}
                      </div>
                    `).join('')}
                  </div>
                  ${isShown ? `
                    <div class="iv-short-ans">
                      <div class="iv-short-lbl">Answer ${letters[q.answer]} — Short Takeaway</div>
                      <div>${esc(shortAns)}</div>
                    </div>
                    <div class="iv-explain-note">
                      <strong>Spec Points:</strong> ${esc(q.explanation)}
                      ${q.specRef ? `<div class="mono" style="margin-top:4px;font-size:0.72rem;color:var(--text-3)">${esc(q.specRef)} • ${esc(q.topic || q.chapter)}</div>` : ''}
                    </div>
                  ` : ''}
                  <div class="iv-card-foot">
                    <button class="btn btn-sm ${isShown ? '' : 'btn-primary'} iv-reveal-btn" data-id="${esc(q.id)}" type="button">${isShown ? 'Hide Answer' : 'Reveal Answer &amp; Spec Points'}</button>
                    <button class="btn btn-sm ${isMastered ? 'btn-emerald' : ''} iv-master-btn" data-id="${esc(q.id)}" type="button">${isMastered ? '✓ Mastered' : 'Mark Mastered'}</button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `;
      };

      el.innerHTML = `
        <div class="iv-shell">
          <div class="iv-header">
            <div style="flex:1;min-width:260px">
              <h1 class="page-title" style="margin-bottom:4px">Interview Questions Bank</h1>
              <p class="page-sub" style="margin:0">
                Clean, short-answer study space covering <strong>${totalBank}</strong> verified questions across <span class="mono">Lint</span>, <span class="mono">CDC</span>, <span class="mono">STA</span>, <span class="mono">Reset</span>, <span class="mono">DFT</span>, <span class="mono">Low Power</span>, <span class="mono">SVA</span>, and protocols.
              </p>
              <div class="iv-progress-bar-wrap">
                <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--text-3)">
                  <span>Mastery Progress</span>
                  <span class="mono">${masteredSet.size}/${totalBank} mastered (${masteredPct}%)</span>
                </div>
                <div class="progress-track"><div class="progress-fill" style="width:${masteredPct}%"></div></div>
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <div class="iv-mode-tabs" role="tablist" aria-label="Study layout mode">
                <button class="iv-mode-btn ${ivViewMode === 'qa' ? 'active' : ''}" data-iv-mode="qa" type="button">Neat Q&amp;A</button>
                <button class="iv-mode-btn ${ivViewMode === 'mcq' ? 'active' : ''}" data-iv-mode="mcq" type="button">MCQ Cards</button>
                <button class="iv-mode-btn ${ivViewMode === 'table' ? 'active' : ''}" data-iv-mode="table" type="button">Compact Table</button>
                <button class="iv-mode-btn ${ivViewMode === 'sim' ? 'active' : ''}" data-iv-mode="sim" type="button">Simulator</button>
              </div>
              <button class="btn btn-sm" id="ivToggleAllBtn" type="button">${ivRevealAll ? 'Hide All Answers' : 'Reveal All Answers'}</button>
              <button class="btn btn-sm" id="ivExportBtn" type="button">Export (.md)</button>
              <button class="btn btn-emerald btn-sm" id="ivQuizBtn" type="button">Practice Quiz (${Math.min(10, filtered.length)}) →</button>
            </div>
          </div>

          <div class="iv-kpi-grid">
            <div class="iv-kpi-card">
              <div class="iv-kpi-lbl">Total Verified Bank</div>
              <div class="iv-kpi-val">${totalBank}</div>
            </div>
            <div class="iv-kpi-card">
              <div class="iv-kpi-lbl">Lint / CDC / STA Core</div>
              <div class="iv-kpi-val" style="color:var(--amber)">${coreSignOffTotal}</div>
            </div>
            <div class="iv-kpi-card">
              <div class="iv-kpi-lbl">Matching Filter</div>
              <div class="iv-kpi-val" style="color:var(--primary)">${filtered.length}</div>
            </div>
            <div class="iv-kpi-card">
              <div class="iv-kpi-lbl">Mastered</div>
              <div class="iv-kpi-val" style="color:var(--emerald)">${masteredSet.size}</div>
            </div>
          </div>

          <div class="panel iv-filter-panel">
            <div>
              <div class="iv-filter-group-lbl">Engineering &amp; Sign-Off Domains</div>
              <div class="tag-chip-row">
                <button class="tag-chip ${f.tag === 'ALL' ? 'active' : ''}" data-iv-tag="ALL" type="button">
                  <span>ALL</span><span class="tc-cnt">${totalBank}</span>
                </button>
                ${signOffTags.filter((t) => (counts[t] || 0) > 0).map((t) => `
                  <button class="tag-chip ${f.tag === t ? 'active' : ''}" data-iv-tag="${esc(t)}" type="button">
                    <span>${esc(t)}</span><span class="tc-cnt">${counts[t]}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div>
              <div class="iv-filter-group-lbl">Protocol Tags</div>
              <div class="tag-chip-row">
                ${protoTags.filter((t) => (counts[t] || 0) > 0).map((t) => `
                  <button class="tag-chip ${f.tag === t ? 'active' : ''}" data-iv-tag="${esc(t)}" type="button">
                    <span>${esc(t)}</span><span class="tc-cnt">${counts[t]}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="iv-toolbar">
              <input class="input" id="ivSearchInput" type="search" placeholder="Search question, short answer, Lint, CDC, STA, signal, or ID..." value="${esc(f.search || '')}" style="flex:1;min-width:210px" />
              <select class="select" id="ivDiffSelect" style="width:auto;min-width:136px" aria-label="Filter by difficulty">
                <option value="all" ${f.difficulty === 'all' ? 'selected' : ''}>All Difficulties</option>
                <option value="BEGINNER" ${f.difficulty === 'BEGINNER' ? 'selected' : ''}>BEGINNER</option>
                <option value="INTERMEDIATE" ${f.difficulty === 'INTERMEDIATE' ? 'selected' : ''}>INTERMEDIATE</option>
                <option value="ADVANCED" ${f.difficulty === 'ADVANCED' ? 'selected' : ''}>ADVANCED</option>
                <option value="EXPERT" ${f.difficulty === 'EXPERT' ? 'selected' : ''}>EXPERT</option>
              </select>
              <select class="select" id="ivTypeSelect" style="width:auto;min-width:124px" aria-label="Filter by question type">
                <option value="all" ${f.type === 'all' ? 'selected' : ''}>All Types</option>
                ${Questions.QUESTION_TYPES.map((tp) => `<option value="${esc(tp)}" ${f.type === tp ? 'selected' : ''}>${esc(tp)}</option>`).join('')}
              </select>
              <select class="select" id="ivStatusSelect" style="width:auto;min-width:126px" aria-label="Filter by mastery status">
                <option value="all" ${f.status === 'all' ? 'selected' : ''}>All Status</option>
                <option value="unmastered" ${f.status === 'unmastered' ? 'selected' : ''}>Unmastered</option>
                <option value="mastered" ${f.status === 'mastered' ? 'selected' : ''}>Mastered</option>
              </select>
              <button class="btn btn-sm" id="ivResetFilterBtn" type="button">Reset</button>
            </div>
          </div>

          ${visible.length === 0 ? `
            <div class="panel" style="padding:36px 24px;text-align:center;color:var(--text-2)">
              <strong>No questions match your current filter.</strong>
              <div style="margin-top:8px">Try clearing the search box or clicking <code>ALL</code> tags.</div>
            </div>
          ` : `
            ${renderCardList()}
            ${ivViewMode === 'sim' ? '' : `
            <div class="iv-footer-bar">
              ${filtered.length > visible.length ? `
                <button class="btn btn-primary" id="ivLoadMoreBtn" type="button">Show ${Math.min(25, filtered.length - visible.length)} More</button>
                ${filtered.length - visible.length > 25 ? `<button class="btn" id="ivLoad50Btn" type="button">Show ${Math.min(50, filtered.length - visible.length)} More</button>` : ''}
              ` : ''}
              <span class="mono" style="font-size:0.78rem;color:var(--text-3)">Showing ${visible.length} of ${filtered.length}</span>
              <button class="btn btn-sm btn-ghost" id="ivTopBtn" type="button">Back to Top ↑</button>
            </div>
            `}
          `}

          <div style="font-size:0.76rem;color:var(--text-3);text-align:center;padding:4px 10px 10px">
            100% offline-first bank: <strong>${totalBank}</strong> hand-verified questions with concise short answers. No repetitive filler or fake generated items.
          </div>
        </div>
      `;

      // View mode switch
      el.querySelectorAll('[data-iv-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ivViewMode = btn.dataset.ivMode || 'qa';
          renderInterviewView();
        });
      });

      // Tag filter buttons (top chips + inline tags on cards/table)
      el.querySelectorAll('[data-iv-tag]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.interviewFilter.tag = btn.dataset.ivTag || 'ALL';
          ivPageLimit = 25;
          saveState();
          renderInterviewView();
        });
      });

      const searchEl = document.getElementById('ivSearchInput');
      if (searchEl) {
        searchEl.addEventListener('input', () => {
          state.interviewFilter.search = searchEl.value;
          ivPageLimit = 25;
          scheduleSave(400);
          if (ivSearchTimer) clearTimeout(ivSearchTimer);
          ivSearchTimer = setTimeout(() => {
            ivSearchTimer = null;
            renderInterviewView();
            const again = document.getElementById('ivSearchInput');
            if (again) {
              again.focus();
              const len = again.value.length;
              try { again.setSelectionRange(len, len); } catch (err) {}
            }
          }, 220);
        });
      }

      document.getElementById('ivDiffSelect').addEventListener('change', (e) => {
        state.interviewFilter.difficulty = e.target.value;
        ivPageLimit = 25;
        saveState();
        renderInterviewView();
      });
      document.getElementById('ivTypeSelect').addEventListener('change', (e) => {
        state.interviewFilter.type = e.target.value;
        ivPageLimit = 25;
        saveState();
        renderInterviewView();
      });
      document.getElementById('ivStatusSelect').addEventListener('change', (e) => {
        state.interviewFilter.status = e.target.value;
        ivPageLimit = 25;
        saveState();
        renderInterviewView();
      });
      document.getElementById('ivResetFilterBtn').addEventListener('click', () => {
        state.interviewFilter = { tag: 'ALL', difficulty: 'all', type: 'all', status: 'all', search: '' };
        ivPageLimit = 25;
        saveState();
        renderInterviewView();
      });
      document.getElementById('ivToggleAllBtn').addEventListener('click', () => {
        ivRevealAll = !ivRevealAll;
        if (!ivRevealAll) ivRevealedIds.clear();
        renderInterviewView();
      });
      document.getElementById('ivExportBtn').addEventListener('click', () => {
        exportInterviewMarkdown(filtered, f.tag);
      });
      document.getElementById('ivQuizBtn').addEventListener('click', () => {
        launchInterviewQuiz(filtered, f.tag);
      });
      el.querySelectorAll('.iv-reveal-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.id;
          if (ivRevealAll) {
            ivRevealAll = false;
            ivRevealedIds.clear();
            Questions.BANK.forEach((item) => {
              if (item.id !== id) ivRevealedIds.add(item.id);
            });
          } else if (ivRevealedIds.has(id)) {
            ivRevealedIds.delete(id);
          } else {
            ivRevealedIds.add(id);
          }
          renderInterviewView();
        });
      });
      el.querySelectorAll('.iv-master-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.id;
          const idx = state.interviewMastered.indexOf(id);
          if (idx >= 0) state.interviewMastered.splice(idx, 1);
          else state.interviewMastered.push(id);
          saveState();
          renderInterviewView();
        });
      });
      const moreBtn = document.getElementById('ivLoadMoreBtn');
      if (moreBtn) {
        moreBtn.addEventListener('click', () => {
          ivPageLimit += 25;
          renderInterviewView();
        });
      }
      const more50Btn = document.getElementById('ivLoad50Btn');
      if (more50Btn) {
        more50Btn.addEventListener('click', () => {
          ivPageLimit += 50;
          renderInterviewView();
        });
      }
      const topBtn = document.getElementById('ivTopBtn');
      if (topBtn) {
        topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
      }
      // Interactive Interview Simulator listeners (active when ivViewMode === 'sim')
      const simDraftEl = document.getElementById('simDraftInput');
      if (simDraftEl) {
        simDraftEl.addEventListener('input', () => { ivSimDraft = simDraftEl.value; });
      }
      const simEvalBtn = document.getElementById('simEvalBtn');
      if (simEvalBtn) {
        simEvalBtn.addEventListener('click', () => {
          ivSimRevealed = !ivSimRevealed;
          renderInterviewView();
        });
      }
      const simPrevBtn = document.getElementById('simPrevBtn');
      if (simPrevBtn) {
        simPrevBtn.addEventListener('click', () => {
          ivSimIdx = Math.max(0, ivSimIdx - 1);
          ivSimRevealed = false;
          ivSimFollowUpOpen = false;
          ivSimDraft = '';
          renderInterviewView();
        });
      }
      const simNextBtn = document.getElementById('simNextBtn');
      if (simNextBtn) {
        simNextBtn.addEventListener('click', () => {
          ivSimIdx = filtered.length ? (ivSimIdx + 1) % filtered.length : 0;
          ivSimRevealed = false;
          ivSimFollowUpOpen = false;
          ivSimDraft = '';
          renderInterviewView();
        });
      }
      const simShuffleBtn = document.getElementById('simShuffleBtn');
      if (simShuffleBtn) {
        simShuffleBtn.addEventListener('click', () => {
          if (filtered.length > 1) ivSimIdx = Math.floor(Math.random() * filtered.length);
          ivSimRevealed = false;
          ivSimFollowUpOpen = false;
          ivSimDraft = '';
          renderInterviewView();
        });
      }
      const simFollowUpBtn = document.getElementById('simFollowUpBtn');
      if (simFollowUpBtn) {
        simFollowUpBtn.addEventListener('click', () => {
          ivSimFollowUpOpen = true;
          renderInterviewView();
        });
      }
      const simPassBtn = document.getElementById('simPassBtn');
      if (simPassBtn) {
        simPassBtn.addEventListener('click', () => {
          const sq = filtered[Math.max(0, Math.min(filtered.length - 1, ivSimIdx))];
          state.rtlSimStats.attempted += 1;
          state.rtlSimStats.selfPassed += 1;
          if (sq && !state.interviewMastered.includes(sq.id)) state.interviewMastered.push(sq.id);
          saveState();
          toast('Marked Got It & Mastered!', 'success');
          ivSimIdx = filtered.length ? (ivSimIdx + 1) % filtered.length : 0;
          ivSimRevealed = false;
          ivSimFollowUpOpen = false;
          ivSimDraft = '';
          renderInterviewView();
        });
      }
      const simReviewBtn = document.getElementById('simReviewBtn');
      if (simReviewBtn) {
        simReviewBtn.addEventListener('click', () => {
          state.rtlSimStats.attempted += 1;
          state.rtlSimStats.selfReview += 1;
          saveState();
          toast('Flagged for Review — keep drilling!', 'info');
          ivSimIdx = filtered.length ? (ivSimIdx + 1) % filtered.length : 0;
          ivSimRevealed = false;
          ivSimFollowUpOpen = false;
          ivSimDraft = '';
          renderInterviewView();
        });
      }
    }

    // ----------------------------------------------------------------------
    // View: Settings & Data Management
    // ----------------------------------------------------------------------
    function renderSettingsView() {
      const el = document.getElementById('view-settings');
      el.innerHTML = `
        <h1 class="page-title">Settings &amp; Data Management</h1>
        <p class="page-sub">Storage Engine: <strong class="mono">${esc(DB.getEngineName())}</strong> • All data stays strictly on your device.</p>

        <div class="privacy-note" style="margin-bottom:16px">
          <strong>Privacy &amp; Persistence Notice:</strong> PROTOCOL MASTERY never transmits personal information or scores to any server. However, clearing your browser cache/site data may permanently delete locally stored records—use <strong>Export Data as JSON</strong> periodically to keep a backup.
        </div>

        <div class="panel" style="margin-bottom:16px">
          <div class="section-head">
            <h2 class="section-title">Preferences &amp; Goals</h2>
            <button class="btn btn-sm" id="setEditProfileBtn" type="button">Edit Student Profile</button>
          </div>
          <div class="settings-grid">
            <div class="field">
              <label for="setGoalMin">Daily Learning Goal (minutes)</label>
              <input class="input" id="setGoalMin" type="number" min="5" max="360" value="${Number(state.settings.dailyGoalMinutes) || 30}" />
            </div>
            <div class="field">
              <label for="setTimerSec">Assessment Interval (seconds; default 300 = 5 min)</label>
              <input class="input" id="setTimerSec" type="number" min="60" max="1800" step="60" value="${Number(state.settings.assessmentDurationSec) || 300}" />
            </div>
            <div class="field">
              <label for="setDefDiff">Default Question Difficulty</label>
              <select class="select" id="setDefDiff">
                <option value="all" ${state.settings.defaultDifficulty === 'all' ? 'selected' : ''}>All Levels</option>
                <option value="BEGINNER" ${['easy','BEGINNER'].includes(state.settings.defaultDifficulty) ? 'selected' : ''}>BEGINNER</option>
                <option value="INTERMEDIATE" ${['medium','INTERMEDIATE'].includes(state.settings.defaultDifficulty) ? 'selected' : ''}>INTERMEDIATE</option>
                <option value="ADVANCED" ${['hard','ADVANCED'].includes(state.settings.defaultDifficulty) ? 'selected' : ''}>ADVANCED</option>
                <option value="EXPERT" ${state.settings.defaultDifficulty === 'EXPERT' ? 'selected' : ''}>EXPERT</option>
              </select>
            </div>
            <div class="field">
              <label for="setPassPct">Final Exam Pass Percentage (%)</label>
              <input class="input" id="setPassPct" type="number" min="50" max="95" step="5" value="${Number(state.settings.finalPassPct) || 70}" />
            </div>
            <div class="field">
              <label>Color Theme</label>
              <button class="btn" id="setThemeToggleBtn" type="button">Current: ${state.settings.theme === 'light' ? 'Light Mode' : 'Dark Mode'} (Toggle)</button>
            </div>
          </div>
        </div>

        <div class="panel" style="margin-bottom:16px">
          <div class="section-head">
            <h2 class="section-title">Persistent Login Session &amp; Fingerprint</h2>
            <span class="badge ${isPersistentSessionValid() ? 'badge-emerald' : 'badge-neutral'}">
              ${esc(formatSessionStatus())}
            </span>
          </div>
          <div class="settings-grid">
            <div class="field">
              <label for="setStayDaysSel">Stay Signed In Duration (This Device)</label>
              <select class="select" id="setStayDaysSel">
                <option value="0" ${state.settings.requireLoginEveryTime === true || Number(state.settings.staySignedInDays) === 0 ? 'selected' : ''}>Ask every launch (Strictest)</option>
                <option value="1" ${state.settings.requireLoginEveryTime === false && Number(state.settings.staySignedInDays) === 1 ? 'selected' : ''}>24 hours</option>
                <option value="7" ${state.settings.requireLoginEveryTime === false && Number(state.settings.staySignedInDays) === 7 ? 'selected' : ''}>7 days</option>
                <option value="30" ${state.settings.requireLoginEveryTime === false && Number(state.settings.staySignedInDays) === 30 ? 'selected' : ''}>30 days (Default)</option>
                <option value="90" ${state.settings.requireLoginEveryTime === false && Number(state.settings.staySignedInDays) === 90 ? 'selected' : ''}>90 days</option>
                <option value="-1" ${state.settings.requireLoginEveryTime === false && Number(state.settings.staySignedInDays) === -1 ? 'selected' : ''}>Until I explicitly Log Out</option>
              </select>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
                <button class="btn btn-sm btn-danger" id="setLockNowBtn" type="button">Log Out / Lock Now</button>
              </div>
              <div style="font-size:0.74rem;color:var(--text-3);margin-top:4px">
                Auth session is stored separately in <code>localStorage</code> (key <code>protocol_mastery_auth_session_v1</code>) with zero passwords — separate from IndexedDB progress. Static GitHub Pages cannot enforce server-side access control; use a server-side auth provider if true protected access is needed.
              </div>
            </div>
            <div class="field">
              <label>Fingerprint / Biometric Unlock (WebAuthn)</label>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${state.profile && state.profile.biometricEnabled && state.profile.biometricCredId ? `
                  <button class="btn btn-primary" id="setBioTestBtn" type="button">👆 Test Fingerprint</button>
                  <button class="btn btn-danger" id="setBioRemoveBtn" type="button">Remove Fingerprint</button>
                ` : `
                  <button class="btn btn-emerald" id="setBioEnableBtn" type="button">👆 Enable Fingerprint Login</button>
                `}
              </div>
              <div id="setBioStatusMsg" style="font-size:0.75rem;color:var(--text-3);margin-top:4px">Checking device biometric capability…</div>
            </div>
          </div>
        </div>

        <div class="panel" style="margin-bottom:16px">
          <h2 class="section-title" style="margin-bottom:12px">Backup, Restore &amp; Granular Reset</h2>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
            <button class="btn btn-primary" id="exportJsonBtn" type="button">Export All Data as JSON</button>
            <label class="btn" style="cursor:pointer">
              Import &amp; Validate JSON Backup
              <input id="importJsonInput" type="file" accept="application/json" hidden />
            </label>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding-top:12px;border-top:1px solid var(--border)">
            <select class="select" id="resetSingleCourseSel" style="width:auto;min-width:200px" aria-label="Select course to reset">
              ${Content.PROTOCOLS.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}
            </select>
            <button class="btn" id="resetSingleCourseBtn" type="button">Reset Selected Course</button>
            <button class="btn btn-danger" id="resetProgBtn" type="button">Reset All Course Progress</button>
            <button class="btn btn-danger" id="resetProfileAllBtn" type="button">Reset Profile &amp; Account</button>
          </div>
        </div>
      `;

      document.getElementById('setEditProfileBtn').addEventListener('click', () => openProfileModal(false));
      document.getElementById('setGoalMin').addEventListener('change', (e) => {
        state.settings.dailyGoalMinutes = Math.max(5, Math.min(360, Number(e.target.value) || 30));
        saveState(); toast('Daily goal saved', 'success');
      });
      document.getElementById('setTimerSec').addEventListener('change', (e) => {
        state.settings.assessmentDurationSec = Math.max(60, Math.min(1800, Number(e.target.value) || 300));
        saveState(); toast('Timer interval updated', 'success');
      });
      document.getElementById('setDefDiff').addEventListener('change', (e) => {
        state.settings.defaultDifficulty = e.target.value;
        saveState();
      });
      document.getElementById('setPassPct').addEventListener('change', (e) => {
        state.settings.finalPassPct = Math.max(50, Math.min(95, Number(e.target.value) || 70));
        saveState(); toast(`Final exam pass threshold set to ${state.settings.finalPassPct}%`, 'success');
      });
      document.getElementById('setThemeToggleBtn').addEventListener('click', () => {
        state.settings.theme = state.settings.theme === 'light' ? 'dark' : 'light';
        applyTheme(state.settings.theme); saveState(); renderSettingsView();
      });

      document.getElementById('setStayDaysSel').addEventListener('change', (e) => {
        const days = Number(e.target.value);
        if (days === 0) {
          state.settings.staySignedInDays = 0;
          state.settings.requireLoginEveryTime = true;
          Auth.clearSession();
          activeAuthSession = null;
          toast('Login will be required every time you open the app.', 'info');
        } else {
          activateLocalSession((activeAuthSession && activeAuthSession.method) || 'password', days);
          toast(days === -1 ? 'Persistent session enabled until you logout.' : `Session will stay signed in for ${days} day${days === 1 ? '' : 's'}.`, 'success');
        }
        saveState();
        renderSettingsView();
      });
      document.getElementById('setLockNowBtn').addEventListener('click', () => {
        if (!state.profile || !state.profile.passwordHash) {
          openProfileModal(true);
          return;
        }
        clearLocalSession(true);
        saveState();
        openUnlockModal();
      });

      Auth.getBiometricStatus().then((st) => {
        const msgEl = document.getElementById('setBioStatusMsg');
        if (msgEl) {
          msgEl.textContent = st.reason;
          msgEl.style.color = st.supported ? 'var(--emerald)' : 'var(--amber)';
        }
      });

      const bioEnableBtn = document.getElementById('setBioEnableBtn');
      if (bioEnableBtn) {
        bioEnableBtn.addEventListener('click', async () => {
          if (!state.profile || !state.profile.passwordHash) {
            toast('Please set a local password first.', 'warning');
            openProfileModal(true);
            return;
          }
          bioEnableBtn.disabled = true;
          const res = await Auth.registerBiometric(state.profile);
          bioEnableBtn.disabled = false;
          if (!res.ok) {
            toast(res.reason || 'Could not enable fingerprint login.', 'warning');
            return;
          }
          state.profile.biometricCredId = res.credId;
          state.profile.biometricEnabled = true;
          state.profile.biometricRegisteredAt = Date.now();
          saveState();
          toast('Fingerprint login enabled! Use it whenever you sign in.', 'success');
          renderSettingsView();
        });
      }

      const bioTestBtn = document.getElementById('setBioTestBtn');
      if (bioTestBtn) {
        bioTestBtn.addEventListener('click', async () => {
          const res = await Auth.verifyBiometric(state.profile);
          toast(res.ok ? 'Fingerprint verified successfully!' : (res.reason || 'Verification failed.'), res.ok ? 'success' : 'warning');
        });
      }

      const bioRemoveBtn = document.getElementById('setBioRemoveBtn');
      if (bioRemoveBtn) {
        bioRemoveBtn.addEventListener('click', () => {
          if (state.profile) {
            state.profile.biometricCredId = '';
            state.profile.biometricEnabled = false;
            state.profile.biometricRegisteredAt = 0;
            saveState();
            toast('Fingerprint credential removed (password still active).', 'info');
            renderSettingsView();
          }
        });
      }

      document.getElementById('exportJsonBtn').addEventListener('click', () => {
        try {
          const payload = JSON.stringify(Object.assign({}, state, { exportedAt: new Date().toISOString() }), null, 2);
          const blob = new Blob([payload], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `protocol-mastery-backup-${DB.todayKey()}.json`;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => { try { URL.revokeObjectURL(url); } catch (revErr) {} }, 1500);
          toast('Backup exported as JSON!', 'success');
        } catch (err) {
          toast('Could not export backup: ' + (err && err.message ? err.message : 'browser blocked download.'), 'error');
        }
      });

      document.getElementById('importJsonInput').addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const fChk = PM.Sec.validateImportFile(file);
        if (!fChk.ok) { toast(fChk.reason, 'error'); e.target.value = ''; return; }
        const reader = new FileReader();
        reader.onerror = () => {
          toast('Failed to read selected file.', 'error');
        };
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result));
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              throw new Error('Backup must be a JSON object.');
            }
            const recognized = ['profile', 'progress', 'assessments', 'finalExams', 'certificates', 'settings', 'activity', 'notes', 'bookmarks'];
            if (!recognized.some((k) => k in parsed)) {
              throw new Error('File does not look like a PROTOCOL MASTERY backup.');
            }
            if (parsed.profile !== undefined && parsed.profile !== null && (typeof parsed.profile !== 'object' || Array.isArray(parsed.profile))) {
              throw new Error('Invalid profile object in backup.');
            }
            if (parsed.settings !== undefined && (parsed.settings === null || typeof parsed.settings !== 'object' || Array.isArray(parsed.settings))) {
              throw new Error('Invalid settings object in backup.');
            }
            if (parsed.progress !== undefined && (parsed.progress === null || typeof parsed.progress !== 'object' || Array.isArray(parsed.progress))) {
              throw new Error('Invalid progress format in backup.');
            }
            if (parsed.activity !== undefined && (parsed.activity === null || typeof parsed.activity !== 'object' || Array.isArray(parsed.activity))) {
              throw new Error('Invalid activity format in backup.');
            }
            if (parsed.notes !== undefined && (parsed.notes === null || typeof parsed.notes !== 'object' || Array.isArray(parsed.notes))) {
              throw new Error('Invalid notes format in backup.');
            }
            if (parsed.bookmarks !== undefined && !Array.isArray(parsed.bookmarks)) {
              throw new Error('Invalid bookmarks array in backup.');
            }
            if (parsed.assessments !== undefined && !Array.isArray(parsed.assessments)) {
              throw new Error('Invalid assessments array in backup.');
            }
            if (parsed.finalExams !== undefined && !Array.isArray(parsed.finalExams)) {
              throw new Error('Invalid finalExams array in backup.');
            }
            if (parsed.certificates !== undefined && !Array.isArray(parsed.certificates)) {
              throw new Error('Invalid certificates array in backup.');
            }
            if (parsed.savedExam !== undefined && parsed.savedExam !== null && (typeof parsed.savedExam !== 'object' || Array.isArray(parsed.savedExam))) {
              throw new Error('Invalid savedExam object in backup.');
            }
            if (parsed.interviewMastered !== undefined && !Array.isArray(parsed.interviewMastered)) {
              throw new Error('Invalid interviewMastered array in backup.');
            }
            if (parsed.interviewFilter !== undefined && (parsed.interviewFilter === null || typeof parsed.interviewFilter !== 'object' || Array.isArray(parsed.interviewFilter))) {
              throw new Error('Invalid interviewFilter object in backup.');
            }
            state = DB.mergeWithDefaults(parsed, { fromImport: true });
            Auth.clearSession();
            activeAuthSession = null;
            stopFinalExamTimer();
            state.settings.dailyGoalMinutes = Math.max(5, Math.min(360, Number(state.settings.dailyGoalMinutes) || 30));
            state.settings.assessmentDurationSec = Math.max(60, Math.min(1800, Number(state.settings.assessmentDurationSec) || 300));
            state.settings.finalPassPct = Math.max(50, Math.min(95, Number(state.settings.finalPassPct) || 70));
            if (state.lastSession && state.lastSession.protocolId && state.lastSession.chapterId) {
              readerCtx = { protocolId: state.lastSession.protocolId, chapterId: state.lastSession.chapterId };
            }
            libFilterCat = (state.libFilter && state.libFilter.category) || 'All';
            libSearch = (state.libFilter && state.libFilter.search) || '';
            continuousSessionSec = (state.sessionStats && Number(state.sessionStats.continuousSec)) || 0;
            sessionIntervalsCompleted = (state.sessionStats && Number(state.sessionStats.intervals)) || 0;
            halfHourToastCount = (state.sessionStats && Number(state.sessionStats.halfHourCount)) || 0;
            hourlyMilestoneCount = (state.sessionStats && Number(state.sessionStats.hourlyCount)) || 0;
            exam = state.savedExam || null;
            if (state.timer && state.timer.protocolId === readerCtx.protocolId && state.timer.chapterId === readerCtx.chapterId) {
              timerRemainingSec = Math.max(0, Math.min(state.settings.assessmentDurationSec, Number(state.timer.remainingSec) || 0));
              timerIntervalSeq = Number(state.timer.intervalSeq) || 1;
              timerQuizGenerated = Boolean(state.timer.quizGenerated) || (timerRemainingSec <= 0);
              timerReadyPrompted = timerQuizGenerated;
            } else {
              timerRemainingSec = state.settings.assessmentDurationSec;
              timerIntervalSeq = 1;
              timerQuizGenerated = false;
              timerReadyPrompted = false;
            }
            applyTheme(state.settings.theme);
            saveState();
            updateChrome();
            syncTimerUI();
            if (exam && exam.isFinal && exam.mode === 'active') startFinalExamTimer();
            toast('Backup validated and imported successfully!', 'success');
            renderSettingsView();
          } catch (err) {
            toast('Import error: ' + (err && err.message ? err.message : 'Invalid JSON backup file.'), 'error');
          }
        };
        reader.readAsText(file);
        e.target.value = '';
      });

      document.getElementById('resetSingleCourseBtn').addEventListener('click', () => {
        const pid = document.getElementById('resetSingleCourseSel').value;
        const p = Content.findProtocol(pid);
        confirmModal(
          `Reset ${p.name} Progress`,
          `This will clear chapter completion, section views, assessments, final exam attempts, and certificates for ${p.name} only. All other courses and your profile stay intact.`,
          `Reset ${p.code}`,
          () => {
            delete state.progress[pid];
            state.assessments = state.assessments.filter((a) => a.protocolId !== pid);
            state.finalExams = (state.finalExams || []).filter((f) => f.scopeKey !== pid);
            state.certificates = (state.certificates || []).filter((c) => c.protocolId !== pid);
            if (exam && (exam.scopeKey === pid || (!exam.isFinal && exam.protocolId === pid))) {
              stopFinalExamTimer();
              exam = null;
              state.savedExam = null;
            }
            saveState();
            toast(`${p.name} progress reset.`, 'warning');
            renderSettingsView();
          }
        );
      });

      document.getElementById('resetProgBtn').addEventListener('click', () => {
        confirmModal(
          'Reset All Course Progress',
          'This clears all chapter progress, assessments, final exams, certificates, study time, bookmarks, notes, and streaks. Your profile, Student ID, password, and theme remain preserved.',
          'Reset Course Progress',
          () => {
            const prof = state.profile;
            const sets = state.settings;
            stopFinalExamTimer();
            state = DB.defaultState();
            state.profile = prof;
            state.settings = sets;
            state.lastView = 'settings';
            exam = null;
            libFilterCat = 'All';
            libSearch = '';
            continuousSessionSec = 0;
            sessionIntervalsCompleted = 0;
            halfHourToastCount = 0;
            hourlyMilestoneCount = 0;
            timerRemainingSec = Math.max(60, Number(state.settings.assessmentDurationSec) || 300);
            timerIntervalSeq = 1;
            timerQuizGenerated = false;
            timerReadyPrompted = false;
            timerRunning = false;
            saveState(); updateChrome(); syncTimerUI();
            toast('All course progress reset (profile preserved).', 'warning');
            renderSettingsView();
          }
        );
      });

      document.getElementById('resetProfileAllBtn').addEventListener('click', () => {
        confirmModal(
          'Reset Profile & Local Account',
          'This permanently deletes your local student profile, Student ID, password, and all saved data on this device. Export a JSON backup first if needed.',
          'Delete Account & Data',
          () => {
            stopFinalExamTimer();
            state = DB.defaultState();
            Auth.clearSession();
            activeAuthSession = null;
            document.body.classList.remove('pm-locked');
            exam = null;
            libFilterCat = 'All';
            libSearch = '';
            continuousSessionSec = 0;
            sessionIntervalsCompleted = 0;
            halfHourToastCount = 0;
            hourlyMilestoneCount = 0;
            timerRemainingSec = 300;
            timerIntervalSeq = 1;
            timerQuizGenerated = false;
            timerReadyPrompted = false;
            timerRunning = false;
            saveState(); updateChrome(); syncTimerUI();
            renderDashboard();
            openProfileModal(true);
          }
        );
      });

      if (PM.BackupRecovery) {
        let brMount = document.getElementById('pmBackupRecoveryMount');
        if (!brMount) {
          brMount = document.createElement('div');
          brMount.id = 'pmBackupRecoveryMount';
          el.appendChild(brMount);
        }
        PM.BackupRecovery.render(brMount, {
          state,
          confirmFn: confirmModal,
          onToast: toast,
          onRestore: async (cleanData) => {
            stopFinalExamTimer();
            state = cleanData;
            state.lastView = 'settings';
            exam = null;
            applyTheme(state.settings.theme);
            await DB.save(state);
            updateChrome();
            syncTimerUI();
            renderSettingsView();
          }
        });
      }
    }


    // ----------------------------------------------------------------------
    // v4 Modular Views: Engineering Labs, Bug Hunter & Lint, Roadmap
    // ----------------------------------------------------------------------
    let labsActiveTab = 'eng';
    function renderLabsView() {
      const el = document.getElementById('view-labs');
      if (!el) return;
      el.innerHTML = `
        <div class="page-head">
          <div>
            <h1 class="page-title">Engineering Labs</h1>
            <p class="page-sub">Interactive protocol visualizers, hands-on combinational/sequential/APB4/CDC labs, behavioral RTL playground, memory pointers, and FSM designer. All run offline in JavaScript.</p>
          </div>
        </div>
        <div class="cdclab-tabs" style="margin-bottom:14px">
          <button type="button" class="cdclab-tab ${labsActiveTab === 'eng' ? 'active' : ''}" data-lt="eng">Eng Labs Suite (7)</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'axi' ? 'active' : ''}" data-lt="axi">AXI4 Builder</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'prta' ? 'active' : ''}" data-lt="prta">Proto Academy</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'weng' ? 'active' : ''}" data-lt="weng">Wave Engine</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'wave' ? 'active' : ''}" data-lt="wave">AXI / AHB / APB Wave</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'cdc' ? 'active' : ''}" data-lt="cdc">CDC Visual Lab</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'mem' ? 'active' : ''}" data-lt="mem">FIFO &amp; RAM</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'mema' ? 'active' : ''}" data-lt="mema">Mem Academy</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'pg' ? 'active' : ''}" data-lt="pg">RTL Playground</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'svacad' ? 'active' : ''}" data-lt="svacad">SV Academy</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'fsm' ? 'active' : ''}" data-lt="fsm">FSM Designer</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'sta' ? 'active' : ''}" data-lt="sta">STA &amp; SDC</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'staa' ? 'active' : ''}" data-lt="staa">STA Academy</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'pd' ? 'active' : ''}" data-lt="pd">PD Academy</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'pdfund' ? 'active' : ''}" data-lt="pdfund">PD Flow</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'sva' ? 'active' : ''}" data-lt="sva">SVA Lab</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'ma' ? 'active' : ''}" data-lt="ma">Pipeline &amp; Cache</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'soc' ? 'active' : ''}" data-lt="soc">SoC Arbiter</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'soca' ? 'active' : ''}" data-lt="soca">SoC Academy</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'uvm' ? 'active' : ''}" data-lt="uvm">UVM Lab</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'dva' ? 'active' : ''}" data-lt="dva">DV Academy</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'lp' ? 'active' : ''}" data-lt="lp">Low-Power</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'lpa' ? 'active' : ''}" data-lt="lpa">LP Academy</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'dft' ? 'active' : ''}" data-lt="dft">DFT Lab</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'drills' ? 'active' : ''}" data-lt="drills">Problem Drills</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'sheets' ? 'active' : ''}" data-lt="sheets">Cheat Sheets</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'mock' ? 'active' : ''}" data-lt="mock">Mock &amp; SM-2</button>
          <button type="button" class="cdclab-tab ${labsActiveTab === 'rtliv' ? 'active' : ''}" data-lt="rtliv">RTL Interview</button>
        </div>
        <div id="labsMount"></div>
      `;
      el.querySelectorAll('[data-lt]').forEach((b) => {
        b.addEventListener('click', () => {
          if (labsActiveTab === 'eng' && b.dataset.lt !== 'eng' && PM.EngLabs && PM.EngLabs.stop) PM.EngLabs.stop();
          if (labsActiveTab === 'lp' && b.dataset.lt !== 'lp' && PM.LowPowerLab && PM.LowPowerLab.stop) PM.LowPowerLab.stop();
          if (labsActiveTab === 'sheets' && b.dataset.lt !== 'sheets' && PM.CheatLab && PM.CheatLab.stop) PM.CheatLab.stop();
          if (labsActiveTab === 'wave' && b.dataset.lt !== 'wave') teardownWaveSim();
          if (labsActiveTab === 'weng' && b.dataset.lt !== 'weng' && PM.WaveformEngine && PM.WaveformEngine.stop) PM.WaveformEngine.stop();
          if (labsActiveTab === 'mock' && b.dataset.lt !== 'mock' && PM.InterviewPlus && PM.InterviewPlus.stopMockTimer) PM.InterviewPlus.stopMockTimer();
          if (labsActiveTab === 'rtliv' && b.dataset.lt !== 'rtliv' && PM.RtlInterviewSim && PM.RtlInterviewSim.stop) PM.RtlInterviewSim.stop();
          labsActiveTab = b.dataset.lt;
          renderLabsView();
        });
      });
      const m = document.getElementById('labsMount');
      if (labsActiveTab === 'eng' && PM.EngLabs) PM.EngLabs.render(m, {
        labState: state.labProgress,
        onSave: saveState,
        onJumpTab: (t) => {
          if (PM.EngLabs && PM.EngLabs.stop) PM.EngLabs.stop();
          labsActiveTab = t;
          renderLabsView();
        }
      });
      else if (labsActiveTab === 'axi' && PM.AxiLab) PM.AxiLab.render(m);
      else if (labsActiveTab === 'prta' && PM.ProtoAcademy) PM.ProtoAcademy.render(m, {
        labState: state.labProgress,
        onSave: saveState,
        onJumpTab: (t) => { labsActiveTab = t; renderLabsView(); }
      });
      else if (labsActiveTab === 'weng' && PM.WaveformEngine) PM.WaveformEngine.render(m);
      else if (labsActiveTab === 'wave') renderWaveSim(m);
      else if (labsActiveTab === 'cdc') renderCdcLab(m);
      else if (labsActiveTab === 'mem' && PM.MemLab) PM.MemLab.render(m);
      else if (labsActiveTab === 'mema' && PM.MemAcademy) PM.MemAcademy.render(m, {
        labState: state.labProgress,
        onSave: saveState,
        onJumpTab: (t) => { labsActiveTab = t; renderLabsView(); }
      });
      else if (labsActiveTab === 'pg' && PM.Playground) PM.Playground.render(m, {
        initialPreset: (state.labProgress && state.labProgress.playgroundPreset) || 'dff_en',
        onPresetChange: (id) => { state.labProgress.playgroundPreset = id; saveState(); }
      });
      else if (labsActiveTab === 'svacad' && PM.SvAcademy) PM.SvAcademy.render(m, {
        labState: state.labProgress,
        onSave: saveState,
        onJumpTab: (t) => { labsActiveTab = t; renderLabsView(); }
      });
      else if (labsActiveTab === 'fsm' && PM.FsmLab) PM.FsmLab.render(m, { onToast: toast });
      else if (labsActiveTab === 'sta' && PM.StaLab) PM.StaLab.render(m, { onToast: toast });
      else if (labsActiveTab === 'staa' && PM.StaAcademy) PM.StaAcademy.render(m, {
        labState: state.labProgress,
        onSave: saveState,
        onJumpTab: (t) => { labsActiveTab = t; renderLabsView(); }
      });
      else if (labsActiveTab === 'pd' && PM.PdAcademy) PM.PdAcademy.render(m, { labState: state.labProgress, onSave: saveState });
      else if (labsActiveTab === 'pdfund' && PM.PdFundAcademy) PM.PdFundAcademy.render(m, {
        labState: state.labProgress,
        onSave: saveState,
        onJumpTab: (t) => { labsActiveTab = t; renderLabsView(); }
      });
      else if (labsActiveTab === 'sva' && PM.SvaLab) PM.SvaLab.render(m);
      else if (labsActiveTab === 'ma' && PM.MicroArchLab) PM.MicroArchLab.render(m);
      else if (labsActiveTab === 'soc' && PM.SocLab) PM.SocLab.render(m);
      else if (labsActiveTab === 'soca' && PM.SocAcademy) PM.SocAcademy.render(m, {
        labState: state.labProgress,
        onSave: saveState,
        onJumpTab: (t) => { labsActiveTab = t; renderLabsView(); }
      });
      else if (labsActiveTab === 'uvm' && PM.UvmLab) PM.UvmLab.render(m);
      else if (labsActiveTab === 'dva' && PM.DvAcademy) PM.DvAcademy.render(m, {
        labState: state.labProgress,
        onSave: saveState,
        onJumpTab: (t) => { labsActiveTab = t; renderLabsView(); }
      });
      else if (labsActiveTab === 'lp' && PM.LowPowerLab) PM.LowPowerLab.render(m);
      else if (labsActiveTab === 'lpa' && PM.LpAcademy) PM.LpAcademy.render(m, {
        labState: state.labProgress,
        onSave: saveState,
        onJumpTab: (t) => { labsActiveTab = t; renderLabsView(); }
      });
      else if (labsActiveTab === 'dft' && PM.DftLab) PM.DftLab.render(m);
      else if (labsActiveTab === 'drills' && PM.DrillsLab) PM.DrillsLab.render(m, { labState: state.labProgress, onSave: saveState });
      else if (labsActiveTab === 'sheets' && PM.CheatLab) PM.CheatLab.render(m, { onToast: toast });
      else if (labsActiveTab === 'mock' && PM.InterviewPlus) PM.InterviewPlus.render(m, { state, onSave: saveState });
      else if (labsActiveTab === 'rtliv' && PM.RtlInterviewSim) PM.RtlInterviewSim.render(m, { labState: state.labProgress, onSave: saveState });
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
          <button type="button" class="cdclab-tab ${bhActiveTab === 'lint' ? 'active' : ''}" data-bht="lint">Lint Academy (18 Rules)</button>
        </div>
        <div id="bhMount"></div>
      `;
      el.querySelectorAll('[data-bht]').forEach((b) => {
        b.addEventListener('click', () => {
          if (bhActiveTab === 'hunt' && b.dataset.bht !== 'hunt' && PM.BugHunt && PM.BugHunt.stop) PM.BugHunt.stop();
          if (bhActiveTab === 'lint' && b.dataset.bht !== 'lint' && PM.LintLab && PM.LintLab.stop) PM.LintLab.stop();
          bhActiveTab = b.dataset.bht;
          renderBugHuntView();
        });
      });
      const m = document.getElementById('bhMount');
      if (bhActiveTab === 'hunt' && PM.BugHunt) PM.BugHunt.render(m, { labState: state.labProgress, onSave: saveState });
      else if (bhActiveTab === 'lint' && PM.LintLab) PM.LintLab.render(m, { labState: state.labProgress, onSave: saveState });
    }

    let rmActiveTab = 'engine';
    function renderRoadmapView() {
      const el = document.getElementById('view-roadmap');
      if (!el || !PM.Analytics) return;
      el.innerHTML = `
        <div class="cdclab-tabs" style="margin-bottom:14px" role="tablist" aria-label="Roadmap views">
          <button type="button" class="cdclab-tab ${rmActiveTab === 'engine' ? 'active' : ''}" data-rmt="engine">Intelligent Learning Engine</button>
          <button type="button" class="cdclab-tab ${rmActiveTab === 'adaptive' ? 'active' : ''}" data-rmt="adaptive">Adaptive Recs</button>
          <button type="button" class="cdclab-tab ${rmActiveTab === 'revision' ? 'active' : ''}" data-rmt="revision">Revision</button>
          <button type="button" class="cdclab-tab ${rmActiveTab === 'heatmap' ? 'active' : ''}" data-rmt="heatmap">Heatmap</button>
          <button type="button" class="cdclab-tab ${rmActiveTab === 'mastery' ? 'active' : ''}" data-rmt="mastery">Mastery</button>
          <button type="button" class="cdclab-tab ${rmActiveTab === 'readiness' ? 'active' : ''}" data-rmt="readiness">Readiness</button>
          <button type="button" class="cdclab-tab ${rmActiveTab === 'plan' ? 'active' : ''}" data-rmt="plan">Study Plan</button>
          <button type="button" class="cdclab-tab ${rmActiveTab === 'classic' ? 'active' : ''}" data-rmt="classic">Classic Role Roadmap</button>
        </div>
        <div id="rmMount"></div>
      `;
      el.querySelectorAll('[data-rmt]').forEach((b) => {
        b.addEventListener('click', () => { rmActiveTab = b.dataset.rmt; renderRoadmapView(); });
      });
      const m = document.getElementById('rmMount');
      const handleRmNav = (nav) => {
        if (!nav || !nav.view) return;
        if (nav.view === 'reader' && nav.protocolId) {
          switchView('reader', { protocolId: nav.protocolId, chapterId: nav.chapterId });
          return;
        }
        if (nav.view === 'labs' && nav.labTab) labsActiveTab = nav.labTab;
        if (nav.view === 'bughunt' && nav.bhTab) bhActiveTab = nav.bhTab;
        switchView(nav.view);
      };
      if (rmActiveTab === 'engine' && PM.LearningEngine) {
        PM.LearningEngine.render(m, { state, onNavigate: handleRmNav });
      } else if (rmActiveTab === 'adaptive' && PM.AdaptiveRec) {
        PM.AdaptiveRec.render(m, { state, onNavigate: handleRmNav });
      } else if (rmActiveTab === 'revision' && PM.RevisionScheduler) {
        PM.RevisionScheduler.render(m, { labState: state.labProgress, onSave: saveState, onNavigate: handleRmNav, onToast: toast });
      } else if (rmActiveTab === 'heatmap' && PM.Heatmap) {
        PM.Heatmap.render(m, { state });
      } else if (rmActiveTab === 'mastery' && PM.ConceptMastery) {
        PM.ConceptMastery.render(m, { state, onNavigate: handleRmNav });
      } else if (rmActiveTab === 'readiness' && PM.InterviewReadiness) {
        PM.InterviewReadiness.render(m, { state, onNavigate: handleRmNav });
      } else if (rmActiveTab === 'plan' && PM.StudyPlans) {
        PM.StudyPlans.render(m, { state, onSave: saveState, onToast: toast });
      } else {
        PM.Analytics.renderRoadmap(m, state, {
          onTrackChange: (trackId) => { state.roadmapTrack = trackId; saveState(); renderRoadmapView(); },
          onNavigate: (viewName) => switchView(viewName)
        });
      }
    }

    function renderSearchView() {
      const el = document.getElementById('view-search');
      if (!el || !PM.GlobalSearch) return;
      PM.GlobalSearch.render(el, {
        labState: state.labProgress,
        onSave: saveState,
        onNavigate: (nav) => {
          if (!nav || !nav.view) return;
          if (nav.view === 'reader' && nav.protocolId) {
            switchView('reader', { protocolId: nav.protocolId, chapterId: nav.chapterId });
            return;
          }
          if (nav.view === 'labs' && nav.labTab) labsActiveTab = nav.labTab;
          if (nav.view === 'bughunt' && nav.bhTab) bhActiveTab = nav.bhTab;
          switchView(nav.view);
        }
      });
    }

    function renderNotebookView() {
      const el = document.getElementById('view-notebook');
      if (!el || !PM.Notebook) return;
      PM.Notebook.render(el, {
        labState: state.labProgress,
        onSave: saveState,
        onToast: toast,
        onOpenLesson: (protocolId, chapterId) => switchView('reader', { protocolId, chapterId })
      });
    }

    function renderGraphView() {
      const el = document.getElementById('view-graph');
      if (!el || !PM.KnowledgeGraph) return;
      PM.KnowledgeGraph.render(el, {
        progress: state.progress,
        onNavigate: (nav) => {
          if (!nav || !nav.view) return;
          if (nav.view === 'reader' && nav.protocolId) {
            const proto = (Content.PROTOCOLS || []).find((p) => p.id === nav.protocolId);
            if (proto && proto.chapters && proto.chapters[0]) {
              switchView('reader', { protocolId: proto.id, chapterId: nav.chapterId || proto.chapters[0].id });
            } else {
              switchView('library');
            }
            return;
          }
          if (nav.view === 'labs' && nav.labTab) labsActiveTab = nav.labTab;
          if (nav.view === 'bughunt' && nav.bhTab) bhActiveTab = nav.bhTab;
          switchView(nav.view);
        }
      });
    }

    function renderReviewView() {
      const el = document.getElementById('view-review');
      if (!el || !PM.CodeReview) return;
      PM.CodeReview.render(el, {
        labState: state.labProgress,
        onSave: saveState
      });
    }

    function renderDailyView() {
      const el = document.getElementById('view-daily');
      if (!el || !PM.DailyChallenge) return;
      PM.DailyChallenge.render(el, {
        labState: state.labProgress,
        onSave: saveState
      });
    }

    function renderIvEnvView() {
      const el = document.getElementById('view-ivenv');
      if (!el || !PM.InterviewEnv) return;
      PM.InterviewEnv.render(el, {
        labState: state.labProgress,
        onSave: saveState,
        onToast: toast
      });
    }

    // ----------------------------------------------------------------------
    // Boot & Global Events
    // ----------------------------------------------------------------------
    async function init() {
      DB.setStatusListener(setSaveStatus);
      window.addEventListener('error', (ev) => {
        if (ev && ev.message) toast(PM.Sec.safeErrorMsg(ev.message, 'Unexpected runtime error.'), 'error');
      });
      window.addEventListener('unhandledrejection', (ev) => {
        const msg = PM.Sec.safeErrorMsg(ev && ev.reason, 'Unexpected async error.');
        toast(msg, 'error');
      });

      try {
        state = await DB.load();
      } catch (err) {
        state = DB.defaultState();
        toast('Could not load saved data — starting fresh.', 'warning');
      }
      applyTheme(state.settings.theme);
      updateChrome();

      if (state.lastSession) {
        readerCtx = { protocolId: state.lastSession.protocolId, chapterId: state.lastSession.chapterId };
      }
      // Restore library filters, >1hr session pacing stats, and any active/completed exam
      libFilterCat = (state.libFilter && state.libFilter.category) || 'All';
      libSearch = (state.libFilter && state.libFilter.search) || '';
      continuousSessionSec = (state.sessionStats && Number(state.sessionStats.continuousSec)) || 0;
      sessionIntervalsCompleted = (state.sessionStats && Number(state.sessionStats.intervals)) || 0;
      halfHourToastCount = (state.sessionStats && Number(state.sessionStats.halfHourCount)) || 0;
      hourlyMilestoneCount = (state.sessionStats && Number(state.sessionStats.hourlyCount)) || 0;
      exam = state.savedExam || null;
      if (state.timer && state.timer.protocolId === readerCtx.protocolId && state.timer.chapterId === readerCtx.chapterId) {
        const maxDur = Math.max(60, Number(state.settings.assessmentDurationSec) || 300);
        timerRemainingSec = Math.max(0, Math.min(maxDur, Number(state.timer.remainingSec) || 0));
        timerIntervalSeq = Number(state.timer.intervalSeq) || 1;
        timerQuizGenerated = Boolean(state.timer.quizGenerated) || (timerRemainingSec <= 0);
        timerReadyPrompted = timerQuizGenerated;
      } else {
        timerRemainingSec = Math.max(60, Number(state.settings.assessmentDurationSec) || 300);
        timerIntervalSeq = 1;
        timerQuizGenerated = false;
        timerReadyPrompted = false;
      }

      // Sidebar Navigation
      document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
        btn.addEventListener('click', () => switchView(btn.dataset.view));
      });
      document.querySelectorAll('.nav-item[data-cat-jump]').forEach((btn) => {
        btn.addEventListener('click', () => {
          libFilterCat = btn.dataset.catJump;
          state.libFilter = { category: libFilterCat, search: libSearch };
          saveState();
          switchView('library');
        });
      });

      // Mobile drawer (smooth toggle, Escape, backdrop, resize reset)
      const sidebar = document.getElementById('sidebar');
      const backdrop = document.getElementById('sidebarBackdrop');
      document.getElementById('menuBtn').addEventListener('click', () => {
        if (sidebar.classList.contains('open')) closeMobileSidebar();
        else openMobileSidebar();
      });
      backdrop.addEventListener('click', closeMobileSidebar);
      window.addEventListener('resize', () => {
        if (window.innerWidth > 820 && sidebar.classList.contains('open')) {
          closeMobileSidebar();
        }
      });

      // Theme, Profile, Header timer pill
      document.getElementById('themeBtn').addEventListener('click', () => {
        state.settings.theme = state.settings.theme === 'light' ? 'dark' : 'light';
        applyTheme(state.settings.theme); saveState();
      });
      document.getElementById('sidebarProfileBtn').addEventListener('click', () => openProfileModal(false));
      document.getElementById('lockSessionBtn').addEventListener('click', () => {
        if (!state.profile || !state.profile.passwordHash) {
          openProfileModal(true);
          return;
        }
        clearLocalSession(true);
        saveState();
        openUnlockModal();
      });
      document.getElementById('headerTimerPill').addEventListener('click', () => {
        if (currentView !== 'reader') return;
        if (timerRemainingSec <= 0) {
          launchSectionAssessment(readerCtx.protocolId, readerCtx.chapterId, state.settings.defaultDifficulty || 'all');
        } else if (timerRunning) {
          pauseTimer();
        } else {
          resumeTimer();
        }
      });

      // Modal dismiss (including Escape key when closable)
      const modalBackdrop = document.getElementById('modalBackdrop');
      document.getElementById('modalCloseBtn').addEventListener('click', () => {
        if (modalBackdrop.dataset.closable !== '0') closeModal();
      });
      modalBackdrop.addEventListener('click', (e) => {
        if (e.target.id === 'modalBackdrop' && e.target.dataset.closable !== '0') closeModal();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const sb = document.getElementById('sidebar');
        if (sb && sb.classList.contains('open')) {
          closeMobileSidebar();
          return;
        }
        if (!modalBackdrop.classList.contains('hidden') && modalBackdrop.dataset.closable !== '0') {
          closeModal();
        }
      });

      // Pause reading timer when hidden; enforce absolute Final Exam deadline on return
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          pauseTimer();
          pauseWaveSim();
          if (PM.EngLabs && PM.EngLabs.stop) PM.EngLabs.stop();
          if (PM.LowPowerLab && PM.LowPowerLab.stop) PM.LowPowerLab.stop();
          if (PM.CheatLab && PM.CheatLab.stop) PM.CheatLab.stop();
          if (PM.WaveformEngine && PM.WaveformEngine.stop) PM.WaveformEngine.stop();
          if (PM.BugHunt && PM.BugHunt.stop) PM.BugHunt.stop();
          if (PM.LintLab && PM.LintLab.stop) PM.LintLab.stop();
        } else {
          if (exam && exam.isFinal && exam.mode === 'active') {
            startFinalExamTimer();
          }
          if (state.profile && state.profile.passwordHash && !state.sessionLocked && state.settings.requireLoginEveryTime === false && !isPersistentSessionValid()) {
            clearLocalSession(true);
            saveState();
            openUnlockModal();
            toast('Your saved login session expired — please sign in again.', 'info');
            return;
          }
          if (currentView === 'reader' && timerRemainingSec > 0 && !state.sessionLocked) {
            resumeTimer();
          }
        }
      });
      const flushSessionState = () => {
        if (scrollSaveTimer) {
          clearTimeout(scrollSaveTimer);
          scrollSaveTimer = null;
        }
        if (debouncedSaveTimer) {
          clearTimeout(debouncedSaveTimer);
          debouncedSaveTimer = null;
        }
        persistTimer();
      };
      window.addEventListener('beforeunload', flushSessionState);
      window.addEventListener('pagehide', flushSessionState);
      window.addEventListener('scroll', onWindowScroll, { passive: true });

      startTimerLoop();
      // Restore exact page the user was on before refresh (hash takes priority, then persisted lastView)
      const VALID_VIEWS = PM.Sec.VALID_VIEWS;
      const hashView = (window.location.hash || '').replace(/^#/, '').trim();
      const initialView = VALID_VIEWS.has(hashView)
        ? hashView
        : (VALID_VIEWS.has(state.lastView) ? state.lastView : 'dashboard');
      switchView(initialView, {
        protocolId: readerCtx.protocolId,
        chapterId: readerCtx.chapterId,
        restoreScroll: initialView === 'reader'
      });

      // Enforce active Final Exam deadline immediately on restore regardless of landing view
      if (exam && exam.isFinal && exam.mode === 'active') {
        startFinalExamTimer();
      }

      // Enforce persistent session from isolated PM.Auth session store
      if (!state.profile || !state.profile.passwordHash) {
        Auth.clearSession();
        openProfileModal(true);
      } else {
        const sCheck = Auth.loadSession(state.profile);
        if (!sCheck.valid) {
          clearLocalSession(true);
          saveState();
          openUnlockModal();
          if (sCheck.reason === 'expired') toast('Your saved login session expired — please sign in again.', 'info');
          else if (sCheck.reason === 'corrupted_json' || sCheck.reason === 'invalid_schema' || sCheck.reason === 'credential_changed') {
            toast('Saved session was invalid or reset — please sign in again.', 'warning');
          }
        } else {
          activeAuthSession = sCheck.session;
          state.sessionLocked = false;
          document.body.classList.remove('pm-locked');
          Auth.touchSession(state.profile);
          if (state.settings.remindersEnabled) {
            const todayMin = Math.floor(((state.activity[DB.todayKey()] && state.activity[DB.todayKey()].seconds) || 0) / 60);
            if (todayMin < (Number(state.settings.dailyGoalMinutes) || 30)) {
              setTimeout(() => {
                toast(`Daily Goal Reminder: ${todayMin}/${state.settings.dailyGoalMinutes}m studied today.`, 'info');
              }, 1200);
            }
          }
        }
      }
    }

    document.addEventListener('DOMContentLoaded', init);
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) { window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); }); }
    return { init, switchView, openReader };
  })();
