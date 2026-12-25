'use strict';
/**
 * PM.DB — Hardened IndexedDB v2 Primary Storage (with localStorage fallback)
 * - Non-destructive upgrades preserve all existing student records.
 * - Deep schema sanitization eliminates H-01..H-04 XSS & M-02 prototype pollution/bounds issues.
 * - Additive fields support new labs, SM-2 SRS, drafts, and personalized roadmap.
 */
window.PM = window.PM || {};

PM.DB = (function () {
  const S = PM.Sec;
  const DB_NAME = 'ProtocolMasteryDB';
  const DB_VERSION = 2;
  const FALLBACK_KEY = 'protocol_mastery_idb_fallback_v1';
  const STORE_STATE = 'kv';
  const STORE_META = 'meta';

  const LIMITS = Object.freeze({
    assessments: 2000,
    finalExams: 500,
    certificates: 200,
    bookmarks: 1000,
    notesEntries: 200,
    noteLen: 20000,
    stringIds: 500,
    activityDays: 1825,
    fsmDesigns: 25,
    interviewDrafts: 600,
    srsCards: 2000,
    examQuestions: 100
  });

  const VALID_ROADMAPS = new Set([
    'rtl-design', 'cdc-signoff', 'amba-soc', 'storage-hsio', 'dv-sva', 'eda-auto'
  ]);

  let db = null;
  let usingFallback = false;
  let statusListener = null;

  function setStatusListener(fn) {
    statusListener = typeof fn === 'function' ? fn : null;
  }

  function emitStatus(mode, msg) {
    if (statusListener) {
      try { statusListener(mode, msg); } catch (err) {}
    }
  }

  function makeStudentId() {
    const yr = new Date().getFullYear();
    const rand = S.cryptoHex(3, true).toUpperCase();
    return `PM-STU-${yr}-${rand}`;
  }

  function defaultState() {
    return {
      version: 4,
      profile: null,
      sessionLocked: false,
      settings: {
        theme: 'dark',
        dailyGoalMinutes: 30,
        defaultDifficulty: 'all',
        remindersEnabled: true,
        requireLoginEveryTime: false,
        staySignedInDays: 30,
        assessmentDurationSec: 300,
        finalPassPct: 70
      },
      progress: {},
      timer: null,
      assessments: [],
      finalExams: [],
      certificates: [],
      recentQuestionIds: [],
      missedQuestionIds: [],
      bookmarks: [],
      notes: {},
      activity: {},
      totalStudySeconds: 0,
      lastSession: null,
      lastView: 'dashboard',
      libFilter: { category: 'All', search: '' },
      interviewMastered: [],
      interviewFilter: { tag: 'ALL', difficulty: 'all', type: 'all', status: 'all', search: '' },
      rtlSimStats: { attempted: 0, selfPassed: 0, selfReview: 0, lastIdx: 0 },
      savedExam: null,
      sessionStats: { continuousSec: 0, intervals: 0, halfHourCount: 0, hourlyCount: 0 },
      // Additive v4 keys (non-destructive for v1-v3 student databases)
      labProgress: {
        bugHuntSolved: [],
        bugHuntAttempts: 0,
        bugHuntCorrect: 0,
        cdcTriageSolved: [],
        lintChallengesDone: [],
        engLabsDone: [],
        drillsDone: [],
        searchHistory: [],
        searchBookmarks: [],
        notebookEntries: [],
        reviewsDone: [],
        dailyHistory: [],
        pdAcademyDone: [],
        staAcademyDone: [],
        lpAcademyDone: [],
        socAcademyDone: [],
        dvAcademyDone: [],
        svAcademyDone: [],
        memAcademyDone: [],
        pdFundAcademyDone: [],
        protoAcademyDone: [],
        revisionCards: {},
        revisionCustom: [],
        studyPlan: null,
        rtlInterviewHistory: [],
        ivEnvHistory: [],
        fsmDesigns: [],
        playgroundPreset: 'dff_en'
      },
      srsCards: {},
      interviewDrafts: {},
      roadmapTrack: 'rtl-design'
    };
  }

  function sanitizeStrArray(arr, maxItems, maxLen = 80) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    const seen = new Set();
    for (let i = 0; i < arr.length && out.length < maxItems; i++) {
      if (typeof arr[i] !== 'string') continue;
      const v = S.safeStr(arr[i], maxLen, '').trim();
      if (v && !seen.has(v)) {
        seen.add(v);
        out.push(v);
      }
    }
    return out;
  }

  function sanitizeDetailItem(d) {
    if (!S.isPlainObject(d)) return null;
    const opts = Array.isArray(d.options)
      ? d.options.slice(0, 4).map((o) => S.safeStr(o, 1000, ''))
      : [];
    const maxIdx = Math.max(0, opts.length - 1);
    const correctIndex = S.clampInt(d.correctIndex, 0, maxIdx, 0);
    const pickedRaw = d.pickedIndex;
    const pickedIndex = (typeof pickedRaw === 'number' && Number.isInteger(pickedRaw) && pickedRaw >= -1 && pickedRaw <= maxIdx)
      ? pickedRaw
      : -1;
    return {
      id: S.safeStr(d.id, 60, 'Q'),
      protocol: S.safeStr(d.protocol, 80, ''),
      section: S.safeStr(d.section, 80, ''),
      topic: S.safeStr(d.topic, 120, ''),
      type: S.safeStr(d.type, 40, 'conceptual'),
      tags: sanitizeStrArray(d.tags, 6, 40),
      primaryTag: S.safeStr(d.primaryTag, 40, 'RTL'),
      specRef: S.safeStr(d.specRef, 160, ''),
      difficulty: S.safeStr(d.difficulty, 20, 'medium'),
      difficultyLevel: S.safeDifficulty(d.difficultyLevel, 'INTERMEDIATE'),
      question: S.safeStr(d.question, 1500, ''),
      options: opts,
      correctIndex,
      pickedIndex,
      isCorrect: Boolean(d.isCorrect) && pickedIndex === correctIndex,
      explanation: S.safeStr(d.explanation, 2500, '')
    };
  }

  function sanitizeQuestion(q) {
    if (!S.isPlainObject(q)) return null;
    const opts = Array.isArray(q.options)
      ? q.options.slice(0, 4).map((o) => S.safeStr(o, 1000, ''))
      : [];
    if (opts.length < 2) return null;
    const answer = S.clampInt(q.answer, 0, opts.length - 1, 0);
    return {
      id: S.safeStr(q.id, 60, 'Q'),
      protocol: S.safeStr(q.protocol, 80, ''),
      chapter: S.safeStr(q.chapter, 160, ''),
      section: S.safeStr(q.section, 80, ''),
      topic: S.safeStr(q.topic, 120, ''),
      type: S.safeStr(q.type, 40, 'conceptual'),
      tags: sanitizeStrArray(q.tags, 6, 40),
      primaryTag: S.safeStr(q.primaryTag, 40, 'RTL'),
      specRef: S.safeStr(q.specRef, 160, ''),
      difficulty: S.safeStr(q.difficulty, 20, 'medium'),
      difficultyLevel: S.safeDifficulty(q.difficultyLevel, 'INTERMEDIATE'),
      question: S.safeStr(q.question, 1500, ''),
      options: opts,
      answer,
      explanation: S.safeStr(q.explanation, 2500, '')
    };
  }

  function sanitizeAssessment(a, isFinal) {
    if (!S.isPlainObject(a)) return null;
    if (typeof a.total !== 'number' || typeof a.score !== 'number') return null;
    if (!Number.isFinite(a.total) || !Number.isFinite(a.score) || a.total <= 0) return null;
    const total = S.clampInt(a.total, 1, 500, 1);
    const score = S.clampInt(a.score, 0, total, 0);
    const pct = Math.round((score / total) * 100);
    const passPct = S.clampInt(a.passPct, 50, 95, 70);
    const details = Array.isArray(a.details)
      ? a.details.slice(0, 100).map(sanitizeDetailItem).filter(Boolean)
      : [];
    const base = {
      id: S.safeStr(a.id, 80, `${isFinal ? 'FIN' : 'ASM'}-${Date.now()}`),
      attemptKey: S.safeStr(a.attemptKey, 100, ''),
      protocolId: S.safeStr(a.protocolId, 80, ''),
      protocolName: S.safeStr(a.protocolName, 140, 'Protocol'),
      chapterId: S.safeStr(a.chapterId, 80, isFinal ? 'final-exam' : ''),
      chapterTitle: S.safeStr(a.chapterTitle, 160, ''),
      date: S.clampNum(a.date, 0, 4102444800000, Date.now()),
      score,
      total,
      pct,
      passed: pct >= passPct,
      passPct,
      difficulty: S.safeStr(a.difficulty, 40, isFinal ? 'FINAL EXAM' : 'all'),
      details
    };
    if (isFinal) {
      base.scopeKey = S.safeStr(a.scopeKey, 120, base.protocolId);
      base.durationSec = S.clampInt(a.durationSec, 1, 14400, 3600);
      base.attemptNum = S.clampInt(a.attemptNum, 1, 10000, 1);
    }
    return base;
  }

  function sanitizeCertificate(c) {
    if (!S.isPlainObject(c) || !c.certId || !c.courseTitle) return null;
    const certId = S.safeStr(c.certId, 80, '').trim();
    if (!certId) return null;
    return {
      certId,
      scopeKey: S.safeStr(c.scopeKey, 120, ''),
      protocolId: S.safeStr(c.protocolId, 80, ''),
      courseTitle: S.safeStr(c.courseTitle, 160, ''),
      studentName: S.safeStr(c.studentName, 120, 'Learner'),
      studentId: S.safeStr(c.studentId, 60, ''),
      issuedAt: S.clampNum(c.issuedAt, 0, 4102444800000, Date.now()),
      scorePct: S.clampPct(c.scorePct, 0),
      totalQuestions: S.clampInt(c.totalQuestions, 1, 500, 50),
      studySeconds: S.clampInt(c.studySeconds, 0, 315360000, 0),
      attemptId: S.safeStr(c.attemptId, 80, 'N/A'),
      verifyUrl: S.safeUrl(c.verifyUrl, true) || `protocol-mastery://local-verify/${encodeURIComponent(certId)}`,
      imported: Boolean(c.imported)
    };
  }

  function sanitizeProgress(raw) {
    const out = {};
    if (!S.isPlainObject(raw)) return out;
    const protoKeys = S.safeKeys(raw).slice(0, 100);
    for (let i = 0; i < protoKeys.length; i++) {
      const pid = S.safeStr(protoKeys[i], 80, '');
      const protoObj = raw[protoKeys[i]];
      if (!pid || !S.isPlainObject(protoObj)) continue;
      const chOut = {};
      const chKeys = S.safeKeys(protoObj).slice(0, 100);
      for (let j = 0; j < chKeys.length; j++) {
        const cid = S.safeStr(chKeys[j], 80, '');
        const cp = protoObj[chKeys[j]];
        if (!cid || !S.isPlainObject(cp)) continue;
        chOut[cid] = {
          completed: Boolean(cp.completed),
          viewedSections: sanitizeStrArray(cp.viewedSections, 200, 80),
          readingPct: S.clampPct(cp.readingPct, 0),
          maxScrollPct: S.clampPct(cp.maxScrollPct, 0),
          lastScrollY: S.clampInt(cp.lastScrollY, 0, 500000, 0),
          updatedAt: S.clampNum(cp.updatedAt, 0, 4102444800000, Date.now())
        };
      }
      out[pid] = chOut;
    }
    return out;
  }

  function sanitizeNotes(raw) {
    const out = {};
    if (!S.isPlainObject(raw)) return out;
    const keys = S.safeKeys(raw).slice(0, LIMITS.notesEntries);
    for (let i = 0; i < keys.length; i++) {
      const k = S.safeStr(keys[i], 160, '');
      const n = raw[keys[i]];
      if (!k || !S.isPlainObject(n)) continue;
      out[k] = {
        protocolId: S.safeStr(n.protocolId, 80, ''),
        protocolName: S.safeStr(n.protocolName, 120, ''),
        chapterId: S.safeStr(n.chapterId, 80, ''),
        chapterTitle: S.safeStr(n.chapterTitle, 160, ''),
        text: S.safeStr(n.text, LIMITS.noteLen, ''),
        updatedAt: S.clampNum(n.updatedAt, 0, 4102444800000, Date.now())
      };
    }
    return out;
  }

  function sanitizeActivity(raw) {
    const out = {};
    if (!S.isPlainObject(raw)) return out;
    const keys = S.safeKeys(raw).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).slice(-LIMITS.activityDays);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const a = raw[k];
      if (!S.isPlainObject(a)) continue;
      out[k] = {
        seconds: S.clampInt(a.seconds, 0, 86400, 0),
        questions: S.clampInt(a.questions, 0, 10000, 0),
        correct: S.clampInt(a.correct, 0, 10000, 0)
      };
    }
    return out;
  }

  function sanitizeSavedExam(raw) {
    if (!S.isPlainObject(raw) || !Array.isArray(raw.questions) || !raw.questions.length) return null;
    const questions = raw.questions.slice(0, LIMITS.examQuestions).map(sanitizeQuestion).filter(Boolean);
    if (!questions.length) return null;
    const answers = {};
    if (S.isPlainObject(raw.answers)) {
      S.safeKeys(raw.answers).forEach((k) => {
        const idx = Number(k);
        const val = raw.answers[k];
        if (Number.isInteger(idx) && idx >= 0 && idx < questions.length && Number.isInteger(val) && val >= 0 && val < 4) {
          answers[idx] = val;
        }
      });
    }
    const mode = raw.mode === 'results' ? 'results' : 'active';
    const passPct = S.clampInt(raw.passPct, 50, 95, 70);
    let result = null;
    if (mode === 'results' && S.isPlainObject(raw.result)) {
      const total = S.clampInt(raw.result.total, 1, LIMITS.examQuestions, questions.length);
      const score = S.clampInt(raw.result.score, 0, total, 0);
      const pct = Math.round((score / total) * 100);
      result = {
        score,
        total,
        incorrect: Math.max(0, total - score),
        pct,
        passed: pct >= passPct,
        passPct,
        details: Array.isArray(raw.result.details)
          ? raw.result.details.slice(0, LIMITS.examQuestions).map(sanitizeDetailItem).filter(Boolean)
          : []
      };
    }
    return {
      mode: result ? 'results' : 'active',
      isFinal: Boolean(raw.isFinal),
      attemptKey: S.safeStr(raw.attemptKey, 100, ''),
      scopeKey: S.safeStr(raw.scopeKey, 120, ''),
      protocolId: S.safeStr(raw.protocolId, 80, ''),
      protocolName: S.safeStr(raw.protocolName, 140, ''),
      chapterId: S.safeStr(raw.chapterId, 80, ''),
      chapterTitle: S.safeStr(raw.chapterTitle, 160, ''),
      difficulty: S.safeStr(raw.difficulty, 40, 'all'),
      intervalSeq: S.clampInt(raw.intervalSeq, 1, 100000, 1),
      passPct,
      attemptNum: S.clampInt(raw.attemptNum, 1, 10000, 1),
      durationSec: S.clampInt(raw.durationSec, 60, 14400, 3600),
      startedAt: S.clampNum(raw.startedAt, 0, 4102444800000, Date.now()),
      endsAt: raw.endsAt ? S.clampNum(raw.endsAt, 0, 4102444800000, 0) : null,
      questions,
      idx: S.clampInt(raw.idx, 0, questions.length - 1, 0),
      answers,
      result,
      isRetry: Boolean(raw.isRetry)
    };
  }

  function sanitizeProfile(raw) {
    if (!S.isPlainObject(raw) || !raw.name) return null;
    const name = S.safeStr(raw.name, 120, '').trim();
    if (!name) return null;
    const email = S.safeStr(raw.email, 160, '').trim();
    const studentId = S.safeStr(raw.studentId, 60, '').trim() || makeStudentId();
    const passwordHash = S.safeStr(raw.passwordHash, 260, '');
    const salt = S.safeStr(raw.salt, 120, '');
    const biometricCredId = S.safeStr(raw.biometricCredId, 512, '');
    return {
      name,
      studentId,
      email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '',
      category: S.safeStr(raw.category, 80, 'AMBA Protocols'),
      passwordHash,
      salt,
      biometricCredId,
      biometricEnabled: Boolean(raw.biometricEnabled && biometricCredId),
      biometricRegisteredAt: S.clampNum(raw.biometricRegisteredAt, 0, 4102444800000, 0),
      createdAt: S.clampNum(raw.createdAt, 0, 4102444800000, Date.now())
    };
  }

  function sanitizeFsmDesign(raw) {
    if (!S.isPlainObject(raw)) return null;
    const states = Array.isArray(raw.states)
      ? raw.states.slice(0, 12).map((st) => {
          if (!S.isPlainObject(st)) return null;
          const nm = S.safeStr(st.name, 20, '').replace(/[^A-Za-z0-9_]/g, '').toUpperCase();
          if (!nm) return null;
          return { name: nm, output: S.safeStr(st.output, 24, '0') };
        }).filter(Boolean)
      : [];
    if (!states.length) return null;
    const names = new Set(states.map((s) => s.name));
    const transitions = Array.isArray(raw.transitions)
      ? raw.transitions.slice(0, 40).map((t) => {
          if (!S.isPlainObject(t)) return null;
          const from = S.safeStr(t.from, 20, '').toUpperCase();
          const to = S.safeStr(t.to, 20, '').toUpperCase();
          if (!names.has(from) || !names.has(to)) return null;
          return {
            from,
            to,
            cond: S.safeStr(t.cond, 32, '1'),
            output: S.safeStr(t.output, 24, '')
          };
        }).filter(Boolean)
      : [];
    return {
      id: S.safeStr(raw.id, 60, `fsm-${Date.now()}`),
      title: S.safeStr(raw.title, 80, 'Custom FSM'),
      kind: raw.kind === 'mealy' ? 'mealy' : 'moore',
      encoding: ['binary', 'onehot', 'gray'].includes(raw.encoding) ? raw.encoding : 'onehot',
      resetState: names.has(String(raw.resetState || '').toUpperCase()) ? String(raw.resetState).toUpperCase() : states[0].name,
      states,
      transitions,
      updatedAt: S.clampNum(raw.updatedAt, 0, 4102444800000, Date.now())
    };
  }

  function sanitizeSrsCards(raw) {
    const out = {};
    if (!S.isPlainObject(raw)) return out;
    const keys = S.safeKeys(raw).slice(0, LIMITS.srsCards);
    for (let i = 0; i < keys.length; i++) {
      const k = S.safeStr(keys[i], 60, '');
      const c = raw[keys[i]];
      if (!k || !S.isPlainObject(c)) continue;
      out[k] = {
        reps: S.clampInt(c.reps, 0, 10000, 0),
        intervalDays: S.clampNum(c.intervalDays, 0, 3650, 0),
        ease: S.clampNum(c.ease, 1.3, 4.0, 2.5),
        dueAt: S.clampNum(c.dueAt, 0, 4102444800000, 0),
        lapses: S.clampInt(c.lapses, 0, 10000, 0),
        lastReviewedAt: S.clampNum(c.lastReviewedAt, 0, 4102444800000, 0)
      };
    }
    return out;
  }

  function sanitizeDrafts(raw) {
    const out = {};
    if (!S.isPlainObject(raw)) return out;
    const keys = S.safeKeys(raw).slice(0, LIMITS.interviewDrafts);
    for (let i = 0; i < keys.length; i++) {
      const k = S.safeStr(keys[i], 60, '');
      const d = raw[keys[i]];
      if (!k || !S.isPlainObject(d)) continue;
      out[k] = {
        text: S.safeStr(d.text, 4000, ''),
        updatedAt: S.clampNum(d.updatedAt, 0, 4102444800000, Date.now())
      };
    }
    return out;
  }

  function mergeWithDefaults(parsed, opts) {
    const isImport = Boolean(opts && opts.fromImport);
    const base = defaultState();
    if (!S.isPlainObject(parsed)) return base;

    const rawSettings = S.isPlainObject(parsed.settings) ? parsed.settings : {};
    const safeSettings = {
      theme: rawSettings.theme === 'light' ? 'light' : 'dark',
      dailyGoalMinutes: S.clampInt(rawSettings.dailyGoalMinutes, 5, 360, 30),
      defaultDifficulty: ['all', 'easy', 'medium', 'hard', 'BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'].includes(rawSettings.defaultDifficulty)
        ? rawSettings.defaultDifficulty
        : 'all',
      remindersEnabled: rawSettings.remindersEnabled !== false,
      requireLoginEveryTime: Boolean(rawSettings.requireLoginEveryTime),
      staySignedInDays: [0, 1, 7, 30, 90, -1].includes(Number(rawSettings.staySignedInDays))
        ? Number(rawSettings.staySignedInDays)
        : 30,
      assessmentDurationSec: S.clampInt(rawSettings.assessmentDurationSec, 60, 1800, 300),
      finalPassPct: S.clampInt(rawSettings.finalPassPct, 50, 95, 70)
    };

    const safeBookmarks = Array.isArray(parsed.bookmarks)
      ? parsed.bookmarks.slice(0, LIMITS.bookmarks).map((b) => {
          if (!S.isPlainObject(b) || !b.key || !b.protocolId) return null;
          return {
            key: S.safeStr(b.key, 240, ''),
            protocolId: S.safeStr(b.protocolId, 80, ''),
            protocolName: S.safeStr(b.protocolName, 120, ''),
            chapterId: S.safeStr(b.chapterId, 80, ''),
            chapterTitle: S.safeStr(b.chapterTitle, 160, ''),
            sectionId: S.safeStr(b.sectionId, 80, ''),
            sectionTitle: S.safeStr(b.sectionTitle, 180, ''),
            createdAt: S.clampNum(b.createdAt, 0, 4102444800000, Date.now())
          };
        }).filter(Boolean)
      : [];

    const safeCertificates = Array.isArray(parsed.certificates)
      ? parsed.certificates.slice(0, LIMITS.certificates).map((c) => {
          const item = sanitizeCertificate(c);
          if (item && isImport) item.imported = true;
          return item;
        }).filter(Boolean)
      : [];

    const rawLab = S.isPlainObject(parsed.labProgress) ? parsed.labProgress : {};
    const safeLab = {
      bugHuntSolved: sanitizeStrArray(rawLab.bugHuntSolved, 200, 60),
      bugHuntAttempts: S.clampInt(rawLab.bugHuntAttempts, 0, 100000, 0),
      bugHuntCorrect: S.clampInt(rawLab.bugHuntCorrect, 0, 100000, 0),
      cdcTriageSolved: sanitizeStrArray(rawLab.cdcTriageSolved, 200, 60),
      lintChallengesDone: sanitizeStrArray(rawLab.lintChallengesDone, 200, 60),
      engLabsDone: sanitizeStrArray(rawLab.engLabsDone, 300, 80),
      drillsDone: sanitizeStrArray(rawLab.drillsDone, 200, 60),
      searchHistory: sanitizeStrArray(rawLab.searchHistory, 20, 80),
      searchBookmarks: sanitizeStrArray(rawLab.searchBookmarks, 300, 120),
      notebookEntries: Array.isArray(rawLab.notebookEntries)
        ? rawLab.notebookEntries.slice(0, 200).map((n) => {
            if (!S.isPlainObject(n)) return null;
            const title = S.safeStr(n.title, 140, '').trim();
            const body = S.safeStr(n.body, 8000, '');
            const code = S.safeStr(n.code, 8000, '');
            if (!title && !body.trim() && !code.trim()) return null;
            return {
              id: S.safeStr(n.id, 60, 'nb'),
              title: title || 'Untitled Note',
              body,
              code,
              tags: sanitizeStrArray(n.tags, 8, 28),
              linkProto: S.safeStr(n.linkProto, 80, ''),
              linkChapter: S.safeStr(n.linkChapter, 80, ''),
              linkLabel: S.safeStr(n.linkLabel, 140, ''),
              updatedAt: S.clampNum(n.updatedAt, 0, 4102444800000, Date.now())
            };
          }).filter(Boolean)
        : [],
      reviewsDone: sanitizeStrArray(rawLab.reviewsDone, 100, 60),
      dailyHistory: Array.isArray(rawLab.dailyHistory)
        ? rawLab.dailyHistory.slice(0, 365).map((h) => {
            if (!S.isPlainObject(h)) return null;
            const date = S.safeStr(h.date, 16, '').trim();
            const challengeId = S.safeStr(h.challengeId, 60, '').trim();
            if (!date || !challengeId) return null;
            return {
              date,
              challengeId,
              title: S.safeStr(h.title, 120, challengeId),
              difficulty: S.safeDifficulty(h.difficulty, 'INTERMEDIATE'),
              correct: Boolean(h.correct),
              points: S.clampInt(h.points, 0, 100, 0),
              usedHint: Boolean(h.usedHint),
              completedAt: S.clampNum(h.completedAt, 0, 4102444800000, Date.now())
            };
          }).filter(Boolean)
        : [],
      pdAcademyDone: sanitizeStrArray(rawLab.pdAcademyDone, 20, 40),
      staAcademyDone: sanitizeStrArray(rawLab.staAcademyDone, 40, 40),
      lpAcademyDone: sanitizeStrArray(rawLab.lpAcademyDone, 40, 40),
      socAcademyDone: sanitizeStrArray(rawLab.socAcademyDone, 40, 40),
      dvAcademyDone: sanitizeStrArray(rawLab.dvAcademyDone, 40, 40),
      svAcademyDone: sanitizeStrArray(rawLab.svAcademyDone, 40, 40),
      memAcademyDone: sanitizeStrArray(rawLab.memAcademyDone, 40, 40),
      pdFundAcademyDone: sanitizeStrArray(rawLab.pdFundAcademyDone, 40, 40),
      protoAcademyDone: sanitizeStrArray(rawLab.protoAcademyDone, 40, 40),
      revisionCards: sanitizeSrsCards(rawLab.revisionCards),
      revisionCustom: Array.isArray(rawLab.revisionCustom)
        ? rawLab.revisionCustom.slice(0, 60).map((t) => {
            if (!S.isPlainObject(t)) return null;
            const title = S.safeStr(t.title, 100, '').trim();
            const id = S.safeStr(t.id, 60, '').trim();
            if (!title || !id) return null;
            return { id, domain: S.safeStr(t.domain, 32, 'RTL'), title, nav: null };
          }).filter(Boolean)
        : [],
      studyPlan: S.isPlainObject(rawLab.studyPlan) ? {
        daysPerWeek: S.clampInt(rawLab.studyPlan.daysPerWeek, 1, 7, 5),
        dailyMinutes: S.clampInt(rawLab.studyPlan.dailyMinutes, 10, 360, 45),
        weeklyQuizGoal: S.clampInt(rawLab.studyPlan.weeklyQuizGoal, 1, 50, 3),
        weeklyLabGoal: S.clampInt(rawLab.studyPlan.weeklyLabGoal, 1, 50, 4),
        weeklyFocus: S.safeStr(rawLab.studyPlan.weeklyFocus, 140, 'Build consistent RTL + CDC + AXI4 mastery'),
        tasks: Array.isArray(rawLab.studyPlan.tasks)
          ? rawLab.studyPlan.tasks.slice(0, 30).map((t) => {
              if (!S.isPlainObject(t)) return null;
              const text = S.safeStr(t.text, 120, '').trim();
              const id = S.safeStr(t.id, 40, '').trim();
              if (!text || !id) return null;
              return { id, text, done: Boolean(t.done) };
            }).filter(Boolean)
          : []
      } : null,
      rtlInterviewHistory: Array.isArray(rawLab.rtlInterviewHistory)
        ? rawLab.rtlInterviewHistory.slice(0, 50).map((h) => {
            if (!S.isPlainObject(h)) return null;
            const date = S.safeStr(h.date, 16, '').trim();
            if (!date) return null;
            return {
              date,
              track: S.safeStr(h.track, 60, 'Full RTL Loop'),
              pts: S.clampInt(h.pts, 0, 100, 0),
              maxPts: S.clampInt(h.maxPts, 1, 100, 12),
              pct: S.clampPct(h.pct, 0),
              signal: S.safeStr(h.signal, 32, 'Prep More')
            };
          }).filter(Boolean)
        : [],
      ivEnvHistory: Array.isArray(rawLab.ivEnvHistory)
        ? rawLab.ivEnvHistory.slice(0, 100).map((h) => {
            if (!S.isPlainObject(h)) return null;
            const id = S.safeStr(h.id, 40, '').trim();
            const date = S.safeStr(h.date, 16, '').trim();
            if (!id || !date) return null;
            const dimsOut = {};
            if (S.isPlainObject(h.dims)) {
              ['func', 'qual', 'synth', 'proto', 'edge', 'time', 'expl'].forEach((k) => {
                if (typeof h.dims[k] === 'number' && Number.isFinite(h.dims[k])) dimsOut[k] = S.clampInt(h.dims[k], 0, 3, 0);
              });
            }
            return {
              id,
              date,
              mode: ['A', 'B', 'C', 'D', 'E', 'F'].includes(h.mode) ? h.mode : 'A',
              cat: S.safeStr(h.cat, 60, 'General'),
              diff: S.safeDifficulty(h.diff, 'INTERMEDIATE'),
              pct: S.clampPct(h.pct, 0),
              dims: dimsOut
            };
          }).filter(Boolean)
        : [],
      fsmDesigns: Array.isArray(rawLab.fsmDesigns)
        ? rawLab.fsmDesigns.slice(0, LIMITS.fsmDesigns).map(sanitizeFsmDesign).filter(Boolean)
        : [],
      playgroundPreset: S.safeStr(rawLab.playgroundPreset, 40, 'dff_en')
    };

    const rawTimer = S.isPlainObject(parsed.timer) ? parsed.timer : null;
    const safeTimer = rawTimer ? {
      protocolId: S.safeStr(rawTimer.protocolId, 80, 'axi4'),
      chapterId: S.safeStr(rawTimer.chapterId, 80, 'axi-ch1'),
      remainingSec: S.clampInt(rawTimer.remainingSec, 0, 1800, safeSettings.assessmentDurationSec),
      running: Boolean(rawTimer.running),
      intervalSeq: S.clampInt(rawTimer.intervalSeq, 1, 100000, 1),
      quizGenerated: Boolean(rawTimer.quizGenerated),
      updatedAt: S.clampNum(rawTimer.updatedAt, 0, 4102444800000, Date.now())
    } : null;

    const rawLast = S.isPlainObject(parsed.lastSession) ? parsed.lastSession : null;
    const safeLast = rawLast ? {
      protocolId: S.safeStr(rawLast.protocolId, 80, 'axi4') || 'axi4',
      chapterId: S.safeStr(rawLast.chapterId, 80, 'axi-ch1') || 'axi-ch1',
      sectionId: S.safeStr(rawLast.sectionId, 80, '')
    } : null;

    const rawLib = S.isPlainObject(parsed.libFilter) ? parsed.libFilter : {};
    const rawIvF = S.isPlainObject(parsed.interviewFilter) ? parsed.interviewFilter : {};
    const rawSim = S.isPlainObject(parsed.rtlSimStats) ? parsed.rtlSimStats : {};
    const rawSs = S.isPlainObject(parsed.sessionStats) ? parsed.sessionStats : {};

    const safeProfile = sanitizeProfile(parsed.profile);

    return {
      version: 4,
      profile: safeProfile,
      sessionLocked: isImport ? Boolean(safeProfile && safeProfile.passwordHash) : Boolean(parsed.sessionLocked),
      settings: safeSettings,
      progress: sanitizeProgress(parsed.progress),
      timer: safeTimer,
      assessments: Array.isArray(parsed.assessments)
        ? parsed.assessments.slice(-LIMITS.assessments).map((a) => sanitizeAssessment(a, false)).filter(Boolean)
        : [],
      finalExams: Array.isArray(parsed.finalExams)
        ? parsed.finalExams.slice(-LIMITS.finalExams).map((a) => sanitizeAssessment(a, true)).filter(Boolean)
        : [],
      certificates: safeCertificates,
      recentQuestionIds: sanitizeStrArray(parsed.recentQuestionIds, 200, 60),
      missedQuestionIds: sanitizeStrArray(parsed.missedQuestionIds, 120, 60),
      bookmarks: safeBookmarks,
      notes: sanitizeNotes(parsed.notes),
      activity: sanitizeActivity(parsed.activity),
      totalStudySeconds: S.clampInt(parsed.totalStudySeconds, 0, 315360000, 0),
      lastSession: safeLast,
      lastView: S.safeView(parsed.lastView, 'dashboard'),
      libFilter: {
        category: S.safeStr(rawLib.category, 80, 'All') || 'All',
        search: S.safeStr(rawLib.search, 200, '')
      },
      interviewMastered: sanitizeStrArray(parsed.interviewMastered, 2000, 60),
      interviewFilter: {
        tag: S.safeStr(rawIvF.tag, 40, 'ALL') || 'ALL',
        difficulty: S.safeStr(rawIvF.difficulty, 20, 'all') || 'all',
        type: S.safeStr(rawIvF.type, 30, 'all') || 'all',
        status: S.safeStr(rawIvF.status, 20, 'all') || 'all',
        search: S.safeStr(rawIvF.search, 200, '')
      },
      rtlSimStats: {
        attempted: S.clampInt(rawSim.attempted, 0, 1000000, 0),
        selfPassed: S.clampInt(rawSim.selfPassed, 0, 1000000, 0),
        selfReview: S.clampInt(rawSim.selfReview, 0, 1000000, 0),
        lastIdx: S.clampInt(rawSim.lastIdx, 0, 10000, 0)
      },
      savedExam: sanitizeSavedExam(parsed.savedExam),
      sessionStats: {
        continuousSec: S.clampInt(rawSs.continuousSec, 0, 1000000, 0),
        intervals: S.clampInt(rawSs.intervals, 0, 100000, 0),
        halfHourCount: S.clampInt(rawSs.halfHourCount, 0, 100000, 0),
        hourlyCount: S.clampInt(rawSs.hourlyCount, 0, 100000, 0)
      },
      labProgress: safeLab,
      srsCards: sanitizeSrsCards(parsed.srsCards),
      interviewDrafts: sanitizeDrafts(parsed.interviewDrafts),
      roadmapTrack: VALID_ROADMAPS.has(parsed.roadmapTrack) ? parsed.roadmapTrack : 'rtl-design'
    };
  }

  function open() {
    return new Promise((resolve) => {
      if (!window.indexedDB) {
        usingFallback = true;
        resolve(null);
        return;
      }
      let settled = false;
      const finish = (val) => {
        if (!settled) { settled = true; resolve(val); }
      };
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const database = e.target.result;
          if (!database.objectStoreNames.contains(STORE_STATE)) {
            database.createObjectStore(STORE_STATE, { keyPath: 'key' });
          }
          if (!database.objectStoreNames.contains(STORE_META)) {
            database.createObjectStore(STORE_META, { keyPath: 'key' });
          }
          try {
            const tx = e.target.transaction;
            if (tx && database.objectStoreNames.contains(STORE_META)) {
              tx.objectStore(STORE_META).put({
                key: 'schemaHistory',
                version: DB_VERSION,
                upgradedAt: Date.now()
              });
            }
          } catch (metaErr) {}
        };
        req.onsuccess = (e) => {
          db = e.target.result;
          db.onversionchange = () => {
            try { db.close(); } catch (err) {}
            db = null;
          };
          finish(db);
        };
        req.onblocked = () => { usingFallback = true; finish(null); };
        req.onerror = () => { usingFallback = true; finish(null); };
      } catch (err) {
        usingFallback = true;
        finish(null);
      }
    });
  }

  function readFallback() {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      return raw ? mergeWithDefaults(JSON.parse(raw)) : null;
    } catch (e) {
      return null;
    }
  }

  function writeFallback(state) {
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  async function load() {
    if (!db && !usingFallback) await open();
    if (usingFallback || !db) return readFallback() || defaultState();
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_STATE, 'readonly');
        const req = tx.objectStore(STORE_STATE).get('appState');
        req.onsuccess = () => {
          const val = req.result ? req.result.value : null;
          resolve(val ? mergeWithDefaults(val) : (readFallback() || defaultState()));
        };
        req.onerror = () => resolve(readFallback() || defaultState());
        tx.onabort = () => resolve(readFallback() || defaultState());
      } catch (e) {
        resolve(readFallback() || defaultState());
      }
    });
  }

  function save(state) {
    emitStatus('saving', 'Saving...');
    if (usingFallback || !db) {
      const ok = writeFallback(state);
      emitStatus(ok ? 'saved' : 'error', ok ? 'All changes saved' : 'Storage error');
      return Promise.resolve(ok);
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_STATE, 'readwrite');
        tx.objectStore(STORE_STATE).put({ key: 'appState', value: state });
        tx.oncomplete = () => { emitStatus('saved', 'All changes saved'); resolve(true); };
        tx.onerror = () => {
          const fb = writeFallback(state);
          emitStatus(fb ? 'saved' : 'error', fb ? 'Saved (fallback)' : 'Storage error');
          resolve(fb);
        };
        tx.onabort = () => {
          const fb = writeFallback(state);
          emitStatus(fb ? 'saved' : 'error', fb ? 'Saved (fallback)' : 'Storage error');
          resolve(fb);
        };
      } catch (e) {
        usingFallback = true;
        const fb = writeFallback(state);
        emitStatus(fb ? 'saved' : 'error', fb ? 'Saved (fallback)' : 'Storage error');
        resolve(fb);
      }
    });
  }

  function getEngineName() {
    return usingFallback ? 'LocalStorage (Fallback)' : `IndexedDB v${DB_VERSION} (Primary)`;
  }

  function todayKey(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function dateKeyOffset(daysAgo) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - daysAgo);
    return todayKey(d);
  }

  return {
    open, load, save, defaultState, mergeWithDefaults,
    sanitizeFsmDesign, getEngineName, todayKey, dateKeyOffset,
    makeStudentId, setStatusListener, LIMITS
  };
})();
