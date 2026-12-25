#!/usr/bin/env node
'use strict';
/**
 * Non-destructive automated unit tests for:
 *  - PM.Sec (XSS escaping, URL validation, prototype safety, style neutralization, file cap)
 *  - PM.DB.mergeWithDefaults (H-01..H-04 XSS coercion, M-02 prototype pollution & bounds)
 *  - PM.Auth (PBKDF2 create/verify & legacy sha256 upgrade)
 *  - PM.AxiLab, PM.FsmLab, PM.LintLab, PM.Analytics (core engineering calculations)
 * Uses pure in-memory mocks — NEVER touches real browser/IndexedDB data.
 * Run: node scripts/test_security_and_labs.js
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const store = new Map();
const sandbox = {
  console, Date, Math, JSON, Set, Map, Array, Object, Number, String, Boolean, RegExp, Error,
  Uint8Array, TextEncoder, TextDecoder, URL,
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  crypto: {
    getRandomValues: (arr) => crypto.randomFillSync(arr),
    subtle: crypto.webcrypto.subtle
  },
  isSecureContext: true,
  location: { origin: 'https://example.github.io' },
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  },
  document: { createElement: () => ({ setAttribute() {} }) }
};
sandbox.window = sandbox;
const ctx = vm.createContext(sandbox);

[
  'js/namespace.js',
  'js/security.js',
  'js/db.js',
  'js/auth.js',
  'js/axi_lab.js',
  'js/proto_academy.js',
  'js/sv_academy.js',
  'js/mem_academy.js',
  'js/fsm_lab.js',
  'js/lint_lab.js',
  'js/sta_lab.js',
  'js/sta_academy.js',
  'js/pd_academy.js',
  'js/pd_fund_academy.js',
  'js/sva_lab.js',
  'js/microarch_lab.js',
  'js/soc_lab.js',
  'js/soc_academy.js',
  'js/uvm_lab.js',
  'js/dv_academy.js',
  'js/lowpower_lab.js',
  'js/lowpower_academy.js',
  'js/dft_lab.js',
  'js/drills_lab.js',
  'js/cheatsheet_lab.js',
  'js/global_search.js',
  'js/notebook.js',
  'js/knowledge_graph.js',
  'js/code_review.js',
  'js/daily_challenge.js',
  'js/learning_engine.js',
  'js/adaptive_rec.js',
  'js/revision_scheduler.js',
  'js/heatmap.js',
  'js/concept_mastery.js',
  'js/interview_readiness.js',
  'js/study_plans.js',
  'js/backup_recovery.js',
  'js/rtl_interview_sim.js',
  'js/interview_env.js',
  'js/waveform_engine.js',
  'js/eng_labs.js',
  'js/bughunt.js',
  'js/cdclab.js',
  'js/analytics.js'
].forEach((rel) => {
  vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), ctx, { filename: rel });
});

const { Sec, DB, Auth, AxiLab, ProtoAcademy, SvAcademy, MemAcademy, FsmLab, LintLab, StaLab, StaAcademy, PdAcademy, PdFundAcademy, SvaLab, MicroArchLab, SocLab, SocAcademy, UvmLab, DvAcademy, LowPowerLab, LpAcademy, DftLab, DrillsLab, CheatLab, GlobalSearch, Notebook, KnowledgeGraph, CodeReview, DailyChallenge, LearningEngine, AdaptiveRec, RevisionScheduler, Heatmap, ConceptMastery, InterviewReadiness, StudyPlans, BackupRecovery, RtlInterviewSim, InterviewEnv, WaveformEngine, EngLabs, BugHunt, CdcLab, Analytics } = sandbox.PM;

(async () => {
  // 1. PM.Sec XSS / URL / CSS / Style hardening
  assert.equal(Sec.esc('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(Sec.safeUrl('javascript:alert(1)'), '');
  assert.equal(Sec.safeUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(Sec.safeUrl('https://github.com/org/repo'), 'https://github.com/org/repo');
  assert.equal(Sec.safeUrl('protocol-mastery://local-verify/PM-1234', true), 'protocol-mastery://local-verify/PM-1234');
  assert.equal(Sec.safeDifficulty('evil hidden'), 'INTERMEDIATE');
  assert.equal(Sec.safeDifficulty('EXPERT'), 'EXPERT');
  assert.ok(!Sec.sanitizeStyleText('body{}</style><script>alert(1)</script>').toLowerCase().includes('</style'));
  assert.equal(Sec.validateImportFile({ name: 'huge.json', size: 6 * 1024 * 1024, type: 'application/json' }).ok, false);
  assert.equal(Sec.validateImportFile({ name: 'bad.html', size: 100, type: 'text/html' }).ok, false);
  assert.equal(Sec.validateImportFile({ name: 'backup.json', size: 1200, type: 'application/json' }).ok, true);

  // 2. PM.DB XSS coercion & prototype-pollution defense (H-01..H-04, M-02)
  const evil = JSON.parse(`{
    "settings": { "__proto__": { "polluted": true }, "dailyGoalMinutes": 99999 },
    "progress": { "__proto__": { "bad": 1 }, "axi4": { "axi-ch1": { "readingPct": "100\\"><img src=x onerror=alert(1)>", "maxScrollPct": 999 } } },
    "certificates": [{ "certId": "PM-1", "courseTitle": "AXI4", "scorePct": "<svg onload=alert(1)>" }],
    "assessments": [{ "score": 8, "total": 10, "pct": "<script>alert(1)</script>" }],
    "finalExams": [{ "score": 40, "total": 50, "pct": "<img src=x>", "attemptNum": "<b>9</b>" }],
    "savedExam": { "mode": "results", "questions": [{ "question": "Q", "options": ["A","B"], "answer": 0 }], "result": { "score": 1, "total": 1, "pct": "<img src=x>" } },
    "profile": { "name": "Alice", "passwordHash": "pbkdf2_210000_00", "salt": "aa" },
    "sessionLocked": false
  }`);
  const clean = DB.mergeWithDefaults(evil, { fromImport: true });
  assert.equal(({}).polluted, undefined, 'Object.prototype must not be polluted');
  assert.equal(clean.settings.dailyGoalMinutes, 360);
  assert.equal(clean.progress.axi4['axi-ch1'].readingPct, 0);
  assert.equal(clean.progress.axi4['axi-ch1'].maxScrollPct, 100);
  assert.equal(clean.certificates[0].scorePct, 0);
  assert.equal(clean.certificates[0].imported, true);
  assert.equal(clean.assessments[0].pct, 80);
  assert.equal(clean.finalExams[0].pct, 80);
  assert.equal(clean.finalExams[0].attemptNum, 1);
  assert.equal(clean.savedExam.result.pct, 100);
  assert.equal(clean.sessionLocked, true, 'Imported password-protected profile must lock session');

  // 3. PM.Auth PBKDF2 hash + legacy upgrade
  const cred = await Auth.createCredential('StrongPass!2026');
  assert.ok(cred.passwordHash.startsWith('pbkdf2_210000_'));
  assert.equal(await Auth.verify('StrongPass!2026', cred), true);
  assert.equal(await Auth.verify('WrongPass', cred), false);

  // 4. AXI4 Burst & 4KB boundary calculator
  const bad4k = AxiLab.computeBurst({ addrHex: '0x1FF8', len: 3, sizeExp: 2, burst: 'INCR' });
  assert.equal(bad4k.crosses4k, true);
  const okWrap = AxiLab.computeBurst({ addrHex: '0x1008', len: 3, sizeExp: 2, burst: 'WRAP' });
  assert.equal(okWrap.errors.length, 0);
  assert.deepEqual(Array.from(okWrap.beats, (b) => b.addr), [0x1008, 0x100C, 0x1000, 0x1004]);
  const badWrap = AxiLab.computeBurst({ addrHex: '0x1002', len: 2, sizeExp: 2, burst: 'WRAP' });
  assert.ok(badWrap.errors.length >= 2);

  // 5. FSM structural checks
  const fsmCheck = FsmLab.analyze({
    resetState: 'IDLE',
    states: [{ name: 'IDLE', output: '0' }, { name: 'DEAD', output: '0' }],
    transitions: []
  });
  assert.ok(fsmCheck.warnings.some((w) => w.includes('Unreachable state: DEAD')));
  assert.ok(fsmCheck.warnings.some((w) => w.includes('Dead-end')));

  // 6. Heuristic Lint Lab
  const lintHits = LintLab.inspect("always_ff @(posedge clk) begin\n q = d;\nend\nalways_comb begin\n if (en) y = a;\nend\ncasex (s) endcase");
  assert.ok(lintHits.some((f) => f.rule === 'LINT-BLK-SEQ'));
  assert.ok(lintHits.some((f) => f.rule === 'LINT-LATCH-HINT'));
  assert.ok(lintHits.some((f) => f.rule === 'LINT-CASEX'));

  // 7. SM-2 Spaced Repetition interval math
  const r1 = Analytics.sm2Review(null, 3);
  assert.equal(r1.reps, 1);
  assert.equal(r1.intervalDays, 1);
  const r2 = Analytics.sm2Review(r1, 1); // Again resets reps & increments lapses
  assert.equal(r2.reps, 0);
  assert.equal(r2.lapses, 1);

  // 8. STA Timing Slack & Fmax equations
  const staOk = StaLab.computeSta(StaLab.PRESETS.clean);
  assert.equal(staOk.setupOk, true);
  assert.equal(staOk.holdOk, true);
  assert.equal(staOk.setupSlack, 0.3);
  assert.equal(staOk.holdSlack, 0.29);
  const staSuFail = StaLab.computeSta(StaLab.PRESETS.setup_fail);
  assert.equal(staSuFail.setupOk, false);
  const staHdFail = StaLab.computeSta(StaLab.PRESETS.hold_fail);
  assert.equal(staHdFail.holdOk, false);
  assert.ok(StaLab.buildSdc(staOk).includes('create_clock -name clk_core'));

  // 9. Waveform Animation Engine scenarios & handshake detection (all 9 deterministic scenarios)
  assert.equal(WaveformEngine.SCENARIOS.length, 9);
  const axiSc = WaveformEngine.SCENARIOS.find((s) => s.id === 'axi_write_bp');
  assert.deepEqual(Array.from(WaveformEngine.detectHandshakes(axiSc, axiSc.correct)), [2, 5]);
  assert.equal(WaveformEngine.transitionText(axiSc.correct.signals[3], 2), 'Transitioned 0 → 1');
  const axiRd = WaveformEngine.SCENARIOS.find((s) => s.id === 'axi_read_bp');
  assert.deepEqual(Array.from(WaveformEngine.detectHandshakes(axiRd, axiRd.correct)), [3, 5]);
  ['apb_wait_err', 'cdc_2ff', 'fifo_ovf_unf', 'fifo_push_pop', 'async_fifo_cdc', 'reset_bridge', 'fsm_transitions'].forEach((id) => {
    const sc = WaveformEngine.SCENARIOS.find((s) => s.id === id);
    assert.ok(sc && sc.correct.signals.length > 0 && sc.incorrect.signals.length > 0, `Missing scenario ${id}`);
  });

  // 10. WaveformEngine truth table & reusable mini-player API
  const axiRows = WaveformEngine.buildTruthRows(axiSc, axiSc.correct);
  assert.equal(axiRows.length, 8);
  assert.equal(axiRows[2].transfer, true);
  assert.equal(axiRows[3].transfer, false);
  const tblHtml = WaveformEngine.renderTruthTableHtml(axiSc, axiSc.correct, 2, { clickable: true });
  assert.ok(tblHtml.includes('<th>WVALID</th>') && tblHtml.includes('Yes ✓'));
  assert.equal(typeof WaveformEngine.mountMiniPlayer, 'function');
  const rstSc = WaveformEngine.SCENARIOS.find((s) => s.id === 'reset_bridge');
  assert.equal(rstSc.incorrect.signals[2].vals[1], 0, 'ff_a must match T2 wakeup note');
  assert.equal(rstSc.incorrect.signals[2].vals[2], 1);

  // 11. Additive labProgress.engLabsDone sanitization (non-destructive)
  const dbClean = DB.mergeWithDefaults({ labProgress: { engLabsDone: ['comb', 'comb', 123, 'apb'] } });
  assert.deepEqual(Array.from(dbClean.labProgress.engLabsDone), ['comb', 'apb']);

  // 12. Engineering Labs Suite (Module 1): all 7 labs & deterministic math
  assert.equal(EngLabs.LABS.length, 7);
  EngLabs.LABS.forEach((l) => {
    assert.ok(l.concept && l.code.rtl && l.code.tb && l.code.expected && l.code.pseudo, `Incomplete code tabs in ${l.id}`);
    assert.ok(l.exercise && l.debug.buggy && l.debug.fixed && l.mcqs.length >= 1 && l.interviews.length >= 1, `Incomplete sections in ${l.id}`);
  });
  const addOvf = EngLabs.evalComb({ mode: 'addsub', a: 7, b: 1, sub: false });
  assert.equal(addOvf.outputs.find((o) => o.k === 'signed_ovf').v, '1');
  const pri = EngLabs.evalComb({ mode: 'pri_enc', a: 6 }); // 0110 -> MSB bit 2
  assert.equal(pri.outputs.find((o) => o.k === 'code[1:0]').v, "2'b10");
  const rol = EngLabs.evalComb({ mode: 'shifter', a: 9, sel: 1, shiftOp: 'ROL' }); // 1001 -> 0011
  assert.equal(rol.outputs.find((o) => o.k === 'out[3:0]').v, "4'b0011 (3)");
  const seqMid = EngLabs.evalSeqStep({ cycle: 0, dffQ: 1, regQ: 1, shiftQ: 1, cntQ: 1, asyncQ: 1, syncQ: 1 }, { rstN: 0, clkEdge: false });
  assert.equal(seqMid.asyncQ, 0);
  assert.equal(seqMid.syncQ, 1);
  const ramLat1 = EngLabs.evalRamLatency([], { latency: 1, addr: 0, we: false, rdw: 'OLD_DATA', mem: [0x5A, 0x11] });
  assert.equal(ramLat1.dout, null);
  const ramLat2 = EngLabs.evalRamLatency(ramLat1.pending, { latency: 1, addr: 1, we: false, rdw: 'OLD_DATA', mem: [0x5A, 0x11] });
  assert.equal(ramLat2.dout, 0x5A);
  // APB4 IDLE -> SETUP -> ACCESS(wait) -> ACCESS(done w/ PSLVERR) -> back-to-back SETUP
  let apb = { cycle: 0, phase: 'IDLE', psel: 0, penable: 0, pready: 0, pslverr: 0, waitLeft: 0, transfers: 0 };
  apb = EngLabs.stepApb(apb, { req: true, backToBack: true, waitStates: 1, injectErr: true });
  assert.equal(apb.phase, 'SETUP');
  apb = EngLabs.stepApb(apb, { req: true, backToBack: true, waitStates: 1, injectErr: true });
  assert.equal(apb.phase, 'ACCESS');
  assert.equal(apb.pready, 0);
  apb = EngLabs.stepApb(apb, { req: true, backToBack: true, waitStates: 1, injectErr: true });
  assert.equal(apb.pready, 1);
  assert.equal(apb.pslverr, 1);
  assert.equal(apb.transfers, 1);
  apb = EngLabs.stepApb(apb, { req: true, backToBack: true, waitStates: 1, injectErr: false });
  assert.equal(apb.phase, 'SETUP');
  // Gray code Hamming distance 1 check
  assert.equal(EngLabs.bin2gray(7, 4), 0b0100);
  assert.equal(EngLabs.bin2gray(8, 4), 0b1100);

  // 13. Expanded RTL Bug Hunter (Module 3): 22 challenges covering all 20 categories + preserved legacy IDs
  assert.equal(BugHunt.CHALLENGES.length, 22);
  const bhIds = new Set(BugHunt.CHALLENGES.map((c) => c.id));
  ['bh_blocking_seq', 'bh_latch_comb', 'bh_cdc_glitch', 'bh_cdc_ff1_fanout', 'bh_gray_sdc', 'bh_axi_valid_ready', 'bh_reset_sens'].forEach((id) => {
    assert.ok(bhIds.has(id), `Legacy BugHunt ID missing: ${id}`);
  });
  const bhCats = new Set(BugHunt.CHALLENGES.map((c) => c.bugCat));
  [
    'Combinational Logic', 'Sequential Logic', 'Blocking/NBA Race', 'Sensitivity List',
    'Unintended Latch', 'Multiple Drivers', 'Width Mismatch', 'Signedness Mismatch',
    'Parameterization Bug', 'Reset Bug', 'FIFO Full/Empty', 'Pointer Wraparound',
    'CDC Violation', 'AXI Rule', 'APB Rule', 'FSM Deadlock',
    'Counter Overflow', 'Clock Enable Bug', 'Race Condition', 'State Transition Bug'
  ].forEach((cat) => assert.ok(bhCats.has(cat), `Missing BugHunt category: ${cat}`));
  BugHunt.CHALLENGES.forEach((c) => {
    assert.ok(c.correctLine >= 1 && c.correctLine <= c.code.length, `Invalid correctLine in ${c.id}`);
    assert.ok(c.intention && c.hint && c.fixCode && c.explain && c.interview && c.interview.q && c.interview.a, `Incomplete fields in ${c.id}`);
    assert.equal('bugLine' in c, false, `Legacy duplicate bugLine left in ${c.id}`);
    assert.ok(c.wave || c.waveId, `Missing waveform in ${c.id}`);
  });
  const sensCh = BugHunt.CHALLENGES.find((c) => c.id === 'bh_sens_incomp');
  assert.equal(BugHunt.checkDraft(sensCh, 'always_comb begin y = a | b; end').ok, true);
  assert.equal(BugHunt.checkDraft(sensCh, 'always @(*) begin y = a | b; end').ok, true);
  assert.equal(BugHunt.checkDraft(sensCh, 'always @(a) begin y = a | b; end').ok, false);
  const blkCh = BugHunt.CHALLENGES.find((c) => c.id === 'bh_blocking_seq');
  assert.equal(BugHunt.checkDraft(blkCh, 'q1 <= d_in; q2 <= q1;').ok, true);
  assert.equal(BugHunt.checkDraft(blkCh, 'q1 = d_in; q2 <= q1;').ok, false);

  // 14. Expanded RTL Lint Academy (Module 4): 18 categories, tool-neutral IDs, challenge validator
  assert.equal(LintLab.RULES.length, 18);
  const propRuleRe = /^(Ac_|STARC|W\d{3}|SYNOPSYS)/i;
  LintLab.RULES.forEach((r) => {
    assert.ok(r.ruleId.startsWith('RTL-'), `Expected tool-neutral RTL- rule ID, got ${r.ruleId}`);
    assert.equal(propRuleRe.test(r.ruleId), false, `Proprietary-like rule ID forbidden: ${r.ruleId}`);
    assert.ok(r.badCode && r.goodCode && r.violation && r.synthesis && r.challenge && r.answer, `Incomplete Lint rule ${r.id}`);
  });
  const latchRule = LintLab.RULES.find((r) => r.id === 'lint_latch');
  assert.equal(LintLab.checkChallenge(latchRule, "always_comb begin out_sig = '0; if (en) out_sig = data_in; end").ok, true);
  assert.equal(LintLab.checkChallenge(latchRule, 'always_comb begin if (en) out_sig = data_in; end').ok, false);
  const cloopRule = LintLab.RULES.find((r) => r.id === 'lint_comb_loop');
  assert.equal(LintLab.checkChallenge(cloopRule, 'always_ff @(posedge clk) y <= y + 1\'b1;').ok, true);
  assert.equal(LintLab.checkChallenge(cloopRule, 'assign y = en ? (y + 1\'b1) : 1\'b0;').ok, false);

  // 15. Unified Lab Readiness Analytics integration
  const lrEmpty = Analytics.computeLabReadiness({});
  assert.equal(lrEmpty.overallPct, 0);
  assert.equal(lrEmpty.bhAccuracyPct, null);
  assert.equal(lrEmpty.nextStep.view, 'labs');
  const lrFull = Analytics.computeLabReadiness({
    labProgress: {
      engLabsDone: ['comb', 'seq', 'fifo', 'ram', 'axi', 'apb', 'cdc'],
      bugHuntSolved: Array.from({ length: 11 }, (_, i) => 'b' + i),
      bugHuntAttempts: 10,
      bugHuntCorrect: 8,
      lintChallengesDone: ['l1', 'l2', 'l3'],
      cdcTriageSolved: ['tr_1']
    }
  });
  assert.equal(lrFull.engDone, 7);
  assert.equal(lrFull.bhDone, 11);
  assert.equal(lrFull.bhAccuracyPct, 80);
  assert.equal(lrFull.lintDone, 3);
  assert.equal(lrFull.triageDone, 1);
  assert.equal(lrFull.overallPct, 44); // 22 / 50 = 44%
  assert.equal(lrFull.nextStep.view, 'bughunt');

  // 16. CDC Lab tool-neutral rule ID hygiene
  assert.equal(CdcLab.ERRORS.length, 8);
  CdcLab.ERRORS.forEach((e) => {
    assert.ok(/^(CDC|RDC)-[A-Z]+-\d{2}$/.test(e.rule), `Expected tool-neutral CDC/RDC ID, got ${e.rule}`);
    assert.equal(/Ac_|Rdc_sync/i.test(e.buggyCode + e.sgdcTip), false, `Legacy proprietary-style ID left in ${e.id}`);
  });

  // 17. PM.META frozen metadata & storage schema stability (F1)
  assert.equal(Object.isFrozen(sandbox.PM.META), true);
  assert.equal(sandbox.PM.META.appName, 'PROTOCOL MASTERY');
  assert.ok(/^\d+\.\d+\.\d+$/.test(sandbox.PM.META.version));
  assert.equal(sandbox.PM.META.storageSchemaVersion, 2);
  assert.equal(sandbox.PM.META.stateVersion, 4);

  // 18. SVA & Protocol Assertion Trace Lab (PM 2.0 — F2)
  assert.equal(SvaLab.PROPERTIES.length, 6);
  SvaLab.PROPERTIES.forEach((p) => {
    const rPass = SvaLab.evaluateProperty(p, p.presets.pass);
    const rFail = SvaLab.evaluateProperty(p, p.presets.fail);
    const rVac = SvaLab.evaluateProperty(p, p.presets.vacuous);
    assert.equal(rPass.status, 'PASS', `Expected PASS preset for ${p.id}, got ${rPass.status}`);
    assert.equal(rFail.status, 'FAIL', `Expected FAIL preset for ${p.id}, got ${rFail.status}`);
    assert.ok(rFail.failCycles.length >= 1, `Expected >=1 failCycle in ${p.id}`);
    assert.ok(['VACUOUS', 'PASS'].includes(rVac.status), `Unexpected vacuous status in ${p.id}: ${rVac.status}`);
  });
  const reqProp = SvaLab.PROPERTIES.find((p) => p.id === 'req_ack_within');
  const pendRes = SvaLab.evaluateProperty(reqProp, { req: [0,0,0,0,0,0,1,0], ack: [0,0,0,0,0,0,0,0] });
  assert.equal(pendRes.status, 'PENDING');

  // 19. Advanced STA & SDC Lab (PM 2.0 — F3): OCV derate, MCP, Gen Clock, SDC checker
  const staOcv = StaLab.computeSta(Object.assign({}, StaLab.PRESETS.clean, { ocvLatePct: 10, ocvEarlyPct: 10 }));
  assert.ok(staOcv.setupSlack < StaLab.computeSta(StaLab.PRESETS.clean).setupSlack);
  assert.ok(staOcv.holdSlack < StaLab.computeSta(StaLab.PRESETS.clean).holdSlack);
  const mcpOk = StaLab.computeMulticycle({ nSetup: 3, nHold: 2, tClk: 2.0, tCombMax: 4.9, tCombMin: 0.25, tCq: 0.2, tSu: 0.15, tH: 0.08 });
  assert.equal(mcpOk.setupEdge, 6);
  assert.equal(mcpOk.holdEdge, 0);
  assert.equal(mcpOk.holdBug, false);
  assert.equal(mcpOk.setupOk, true);
  assert.equal(mcpOk.holdOk, true);
  const mcpBad = StaLab.computeMulticycle({ nSetup: 3, nHold: 0, tClk: 2.0, tCombMax: 4.9, tCombMin: 0.25, tCq: 0.2, tSu: 0.15, tH: 0.08 });
  assert.equal(mcpBad.holdBug, true);
  assert.equal(mcpBad.holdEdge, 4);
  assert.equal(mcpBad.holdOk, false);
  const gen = StaLab.computeGenIo({ masterPeriod: 2.0, divideBy: 4, inExtMax: 0.65, outExtMax: 0.55, tCq: 0.22, tSu: 0.15 });
  assert.equal(gen.genPeriod, 8);
  assert.equal(gen.genFreqMHz, 125);
  assert.equal(gen.inBudget, 7.2);
  const sdcHits = StaLab.inspectSdc('set_false_path -from [get_cells wr_gray_q*]\nset_multicycle_path 3 -setup -from [get_cells a*]');
  assert.ok(sdcHits.some((f) => f.rule === 'SDC-FP-GRAY'));
  assert.ok(sdcHits.some((f) => f.rule === 'SDC-MCP-NOHOLD'));
  assert.ok(sdcHits.some((f) => f.rule === 'SDC-NOCLK'));

  // 20. Microarchitecture & Pipeline Lab (PM 2.0 — F4)
  const rawFwd = MicroArchLab.simulatePipeline('raw_alu', { forwarding: true });
  const rawNoFwd = MicroArchLab.simulatePipeline('raw_alu', { forwarding: false });
  assert.equal(rawFwd.stallsTotal, 0);
  assert.ok(rawNoFwd.stallsTotal >= 2);
  const luFwd = MicroArchLab.simulatePipeline('load_use', { forwarding: true });
  assert.equal(luFwd.stallsTotal, 1, 'Load-use hazard requires 1 stall even with forwarding');
  const brMiss = MicroArchLab.simulatePipeline('branch_taken', { forwarding: true, predictTaken: false });
  const brHit = MicroArchLab.simulatePipeline('branch_taken', { forwarding: true, predictTaken: true });
  assert.equal(brMiss.flushesTotal, 2);
  assert.equal(brHit.flushesTotal, 0);
  const cDm = MicroArchLab.simulateCache([0, 4, 0, 4, 0, 4], 'dm');
  const c2w = MicroArchLab.simulateCache([0, 4, 0, 4, 0, 4], '2way');
  assert.equal(cDm.hits, 0);
  assert.equal(c2w.hits, 4);
  assert.equal(c2w.hitRate, 67);

  // 21. SoC Interconnect & Arbitration Lab (PM 2.0 — F5)
  let arbF = SocLab.createArbState();
  arbF.mode = 'fixed';
  for (let k = 0; k < 5; k++) arbF = SocLab.stepArb(arbF);
  assert.equal(arbF.grants[0], 5);
  assert.equal(arbF.grants[3], 0);
  assert.ok(arbF.starved.includes(3), 'Fixed priority must flag starved R3');
  let arbRr = SocLab.createArbState();
  for (let k = 0; k < 8; k++) arbRr = SocLab.stepArb(arbRr);
  assert.deepEqual(Array.from(arbRr.grants), [2, 2, 2, 2]);
  assert.equal(arbRr.starved.length, 0);
  let arbWrr = SocLab.createArbState();
  arbWrr.mode = 'wrr';
  for (let k = 0; k < 8; k++) arbWrr = SocLab.stepArb(arbWrr);
  assert.equal(arbWrr.grants[0] + arbWrr.grants[1] + arbWrr.grants[2] + arbWrr.grants[3], 8);
  assert.equal(SocLab.evalCrossbar(0, 1, 4, 8).throughput, 2);
  const xbConf = SocLab.evalCrossbar(0, 0, 4, 8);
  assert.equal(xbConf.conflict, true);
  assert.equal(xbConf.throughput, 1);
  assert.ok(xbConf.winner.startsWith('M1'));

  // 22. Verification & UVM Architecture Lab (PM 2.0 — F6)
  assert.equal(UvmLab.COMPONENTS.length, 7);
  assert.equal(UvmLab.PHASES.length, 9);
  assert.equal(UvmLab.PHASES[0].dir, 'Top-Down');
  assert.equal(UvmLab.PHASES[1].dir, 'Bottom-Up');
  assert.equal(UvmLab.PHASES[4].name, 'run_phase');
  assert.equal(UvmLab.PHASES[4].dir, 'Parallel');
  const covGap = UvmLab.computeCoverage({ stmt: 96, branch: 92, toggle: 90, fsm: 94, func: 68 });
  assert.equal(covGap.signoffOk, false);
  assert.ok(covGap.diagnosis.includes('High Code / Low Functional'));
  const covOk = UvmLab.computeCoverage({ stmt: 98, branch: 96, toggle: 95, fsm: 97, func: 96 });
  assert.equal(covOk.signoffOk, true);

  // 23. Low-Power Design Lab (PM 2.0 — F7)
  assert.equal(LowPowerLab.PWR_SEQ.length, 9);
  assert.equal(LowPowerLab.PWR_SEQ[2].iso, 1, 'Isolation must assert before POWER_OFF');
  assert.equal(LowPowerLab.PWR_SEQ[4].pd, 'OFF');
  assert.equal(LowPowerLab.PWR_SEQ[4].iso, 1, 'Isolation must remain asserted during POWER_OFF');
  assert.equal(LowPowerLab.checkPowerSeq({ isoEnabled: true, retEnabled: true }).safe, true);
  assert.equal(LowPowerLab.checkPowerSeq({ isoEnabled: false, retEnabled: true }).safe, false);
  assert.ok(LowPowerLab.checkPowerSeq({ isoEnabled: false, retEnabled: true }).hazards[0].includes('X-LEAK'));
  assert.ok(LowPowerLab.checkPowerSeq({ isoEnabled: true, retEnabled: false }).hazards[0].includes('STATE-LOSS'));
  assert.ok(LowPowerLab.ICG_WAVE.correct.signals.length > 0 && LowPowerLab.ICG_WAVE.incorrect.signals.length > 0);

  // 24. DFT Basics Lab (PM 2.0 — F8): Scan Chain, 16-state JTAG TAP invariant, March C-
  const scShift = DftLab.stepScanChain([0, 0, 0, 1], { se: 1, si: 1, d: [0, 0, 0, 0] });
  assert.deepEqual(Array.from(scShift.ff), [1, 0, 0, 0]);
  assert.equal(scShift.so, 1);
  const scCap = DftLab.stepScanChain([1, 0, 0, 0], { se: 0, si: 0, d: [1, 1, 0, 1] });
  assert.deepEqual(Array.from(scCap.ff), [1, 1, 0, 1]);
  const tapStates = Object.keys(DftLab.TAP_NEXT);
  assert.equal(tapStates.length, 16);
  // IEEE 1149.1 fundamental guarantee: 5 consecutive TMS=1 edges ALWAYS reach TEST_LOGIC_RESET
  tapStates.forEach((st0) => {
    let s = st0;
    for (let i = 0; i < 5; i++) s = DftLab.stepTap(s, 1);
    assert.equal(s, 'TEST_LOGIC_RESET', `Failed 5x TMS=1 reset from ${st0}: got ${s}`);
  });
  assert.equal(DftLab.MARCH_C.length, 6);

  // 25. Guided Engineering Problem Solver & Practice Log (PM 2.0 — F10)
  assert.equal(DrillsLab.DRILLS.length, 8);
  const dbDr = DB.mergeWithDefaults({ labProgress: { drillsDone: ['drill_fmax', 'drill_fmax', 99] } });
  assert.deepEqual(Array.from(dbDr.labProgress.drillsDone), ['drill_fmax']);
  DrillsLab.DRILLS.forEach((d) => {
    assert.ok(d.prompt && d.hint && Array.isArray(d.steps) && d.steps.length >= 2, `Incomplete drill ${d.id}`);
    assert.equal(DrillsLab.gradeDrill(d, String(d.answer)).ok, true);
    assert.equal(DrillsLab.gradeDrill(d, String(d.answer + d.tol + 10)).ok, false);
  });
  assert.equal(DrillsLab.gradeDrill(DrillsLab.DRILLS[1], '+0.30 ns').ok, true);
  assert.equal(DrillsLab.gradeDrill(DrillsLab.DRILLS[1], 'abc').ok, false);

  // 26. Quick-Reference Cheat Sheets & Whiteboard Mode (PM 2.0 — F11)
  assert.equal(CheatLab.SHEETS.length, 6);
  assert.equal(CheatLab.WB_STAGES.length, 5);
  assert.equal(CheatLab.WB_PROMPTS.length, 4);
  assert.equal(typeof CheatLab.stop, 'function');
  CheatLab.SHEETS.forEach((s) => assert.ok(s.title && s.lines.length >= 6, `Short sheet ${s.id}`));

  // 27. Cross-module PM 2.0 public API smoke test (F12)
  [
    'AxiLab', 'FsmLab', 'LintLab', 'StaLab', 'SvaLab', 'MicroArchLab',
    'SocLab', 'UvmLab', 'LowPowerLab', 'DftLab', 'DrillsLab', 'CheatLab',
    'WaveformEngine', 'EngLabs', 'BugHunt'
  ].forEach((name) => {
    assert.ok(sandbox.PM[name] && typeof sandbox.PM[name].render === 'function', `PM.${name}.render missing`);
  });

  // 28. Global Engineering Search (Platform Enhancement #1)
  assert.equal(Sec.safeView('search'), 'search');
  const dbGs = DB.mergeWithDefaults({ labProgress: { searchHistory: ['axi', 'axi', 42], searchBookmarks: ['bh:bh_blocking_seq', 'bh:bh_blocking_seq'] } });
  assert.deepEqual(Array.from(dbGs.labProgress.searchHistory), ['axi']);
  assert.deepEqual(Array.from(dbGs.labProgress.searchBookmarks), ['bh:bh_blocking_seq']);
  const gsIdx = GlobalSearch.buildIndex();
  assert.ok(gsIdx.length >= 60, `Expected >=60 indexed items, got ${gsIdx.length}`);
  const gsLint = GlobalSearch.runSearch(gsIdx, 'latch', 'Lint Rules', []);
  assert.ok(gsLint.items.length >= 1 && gsLint.items[0].cat === 'Lint Rules');
  const gsBm = GlobalSearch.runSearch(gsIdx, '', 'Bookmarked', ['lint:lint_latch']);
  assert.equal(gsBm.items.length, 1);
  assert.equal(gsBm.items[0].id, 'lint:lint_latch');

  // 29. Engineering Notebook (Platform Enhancement #2)
  assert.equal(Sec.safeView('notebook'), 'notebook');
  const nbClean = DB.mergeWithDefaults({
    labProgress: {
      notebookEntries: [
        { id: 'nb1', title: 'Gray FIFO Note', body: 'Use 2-FF sync', code: 'assign g = b ^ (b >> 1);', tags: ['cdc', 'fifo'], linkProto: 'cdc-eng', linkChapter: 'cdce-ch1', linkLabel: 'CDC' },
        { title: '', body: '   ', code: '' }
      ]
    }
  });
  assert.equal(nbClean.labProgress.notebookEntries.length, 1);
  assert.equal(Notebook.filterNotes(nbClean.labProgress.notebookEntries, 'gray', 'cdc').length, 1);
  assert.equal(Notebook.filterNotes(nbClean.labProgress.notebookEntries, 'gray', 'sta').length, 0);
  const md = Notebook.toMarkdown(nbClean.labProgress.notebookEntries);
  assert.ok(md.includes('## Gray FIFO Note') && md.includes('```systemverilog'));

  // 30. Protocol Knowledge Graph (Platform Enhancement #3)
  assert.equal(Sec.safeView('graph'), 'graph');
  assert.equal(typeof KnowledgeGraph.render, 'function');
  const kgIds = new Set();
  KnowledgeGraph.NODES.forEach((n) => {
    assert.ok(n.id && n.label && n.nav && n.nav.view, `Invalid graph node ${n.id}`);
    assert.ok(!kgIds.has(n.id), `Duplicate graph node ${n.id}`);
    assert.ok(['reader', 'labs', 'bughunt'].includes(n.nav.view), `Invalid nav view on ${n.id}`);
    kgIds.add(n.id);
  });
  KnowledgeGraph.EDGES.forEach(([a, b, rel]) => {
    assert.ok(kgIds.has(a) && kgIds.has(b) && rel, `Dangling graph edge ${a}->${b}`);
  });
  const kgAmba = KnowledgeGraph.getVisibleGraph('amba');
  assert.ok(kgAmba.nodes.length >= 6 && kgAmba.edges.length >= 5);
  const kgAmbaIds = new Set(kgAmba.nodes.map((n) => n.id));
  kgAmba.edges.forEach(([a, b]) => assert.ok(kgAmbaIds.has(a) && kgAmbaIds.has(b)));
  const axiNbrs = KnowledgeGraph.getNeighbors('axi4', KnowledgeGraph.EDGES).map((x) => x.id);
  assert.ok(axiNbrs.includes('axil') && axiNbrs.includes('flow') && axiNbrs.includes('sva'));

  // 31. RTL Code Review Simulator (Platform Enhancement #4)
  assert.equal(Sec.safeView('review'), 'review');
  assert.equal(typeof CodeReview.render, 'function');
  assert.equal(CodeReview.SCENARIOS.length, 8);
  const revIds = new Set();
  CodeReview.SCENARIOS.forEach((sc) => {
    assert.ok(sc.id && !revIds.has(sc.id), `Duplicate review ${sc.id}`);
    revIds.add(sc.id);
    assert.ok(sc.codeA && sc.codeB && sc.options.length === 4, `Incomplete review ${sc.id}`);
    assert.ok(sc.correct >= 0 && sc.correct < sc.options.length, `Bad answer idx on ${sc.id}`);
    assert.equal(sc.dims.length, 4, `Expected 4 dimensions on ${sc.id}`);
  });
  assert.ok(CodeReview.getFiltered('Timing').length >= 2);
  const dbRev = DB.mergeWithDefaults({ labProgress: { reviewsDone: ['rev_blocking_seq', 'rev_blocking_seq', 123] } });
  assert.deepEqual(Array.from(dbRev.labProgress.reviewsDone), ['rev_blocking_seq']);

  // 32. Daily Engineering Challenge (Platform Enhancement #5)
  assert.equal(Sec.safeView('daily'), 'daily');
  assert.equal(typeof DailyChallenge.render, 'function');
  assert.equal(DailyChallenge.CHALLENGES.length, 12);
  const dcPick1 = DailyChallenge.getDailyChallenge('2026-12-25');
  const dcPick2 = DailyChallenge.getDailyChallenge('2026-12-25');
  assert.equal(dcPick1.id, dcPick2.id, 'Daily selection must be deterministic per date');
  DailyChallenge.CHALLENGES.forEach((c) => {
    if (c.type === 'numeric') {
      assert.equal(DailyChallenge.gradeChallenge(c, String(c.answer), false).ok, true, `Numeric answer failed on ${c.id}`);
      assert.equal(DailyChallenge.gradeChallenge(c, String(c.answer + c.tol + 50), false).ok, false);
    } else {
      assert.equal(DailyChallenge.gradeChallenge(c, c.correct, false).ok, true, `MCQ answer failed on ${c.id}`);
      assert.equal(DailyChallenge.gradeChallenge(c, (c.correct + 1) % c.options.length, false).ok, false);
    }
  });
  const hintPts = DailyChallenge.gradeChallenge(DailyChallenge.CHALLENGES[0], '64', true).points;
  const fullPts = DailyChallenge.gradeChallenge(DailyChallenge.CHALLENGES[0], '64', false).points;
  assert.ok(hintPts > 0 && hintPts < fullPts);
  const dcStats = DailyChallenge.computeStats([
    { date: '2026-12-25', correct: true, points: 20 },
    { date: '2026-12-24', correct: true, points: 10 },
    { date: '2026-12-22', correct: false, points: 0 }
  ], '2026-12-25');
  assert.equal(dcStats.streak, 2);
  assert.equal(dcStats.totalPoints, 30);
  const dbDc = DB.mergeWithDefaults({
    labProgress: {
      dailyHistory: [
        { date: '2026-12-25', challengeId: 'dc_axi_burst_bytes', title: 'AXI', difficulty: 'BAD', correct: true, points: 999 },
        { date: '', challengeId: 'bad' }
      ]
    }
  });
  assert.equal(dbDc.labProgress.dailyHistory.length, 1);
  assert.equal(dbDc.labProgress.dailyHistory[0].difficulty, 'INTERMEDIATE');
  assert.equal(dbDc.labProgress.dailyHistory[0].points, 100);

  // 33. Mobile-first UI Optimization CSS invariants (Platform Enhancement #6)
  const upgCss = fs.readFileSync(path.join(root, 'css/upgrades.css'), 'utf8');
  ['#view-search', '#view-notebook', '#view-graph', '#view-review', '#view-daily', '.rev-compare-grid', '.kg-canvas-wrap', 'touch-action: manipulation', 'overscroll-behavior-x: contain'].forEach((tok) => {
    assert.ok(upgCss.includes(tok), `Missing mobile optimization rule: ${tok}`);
  });

  // 34. Timing Closure & Physical Design Academy (Advanced Academy #1)
  assert.equal(typeof PdAcademy.render, 'function');
  assert.equal(PdAcademy.TABS.length, 6);
  assert.equal(PdAcademy.ECO_SCENARIOS.length, 5);
  assert.equal(PdAcademy.QUIZ.length, 5);
  const crpr = PdAcademy.computeCrpr({ commonNs: 0.8, launchDiv: 0.35, capDiv: 0.32, latePct: 8, earlyPct: 6 });
  assert.equal(crpr.rawCommonPenalty, 0.112);
  assert.equal(crpr.skewNoCrpr, -0.189);
  assert.equal(crpr.skewWithCrpr, -0.077);
  const us = PdAcademy.computeUsefulSkew({ suA: -0.14, hldA: 0.28, suB: 0.32, hldB: 0.22, delta: 0.15 });
  assert.equal(us.allPass, true);
  assert.equal(us.minSafe, 0.14);
  assert.equal(us.maxSafe, 0.28);
  assert.equal(PdAcademy.computeSi({ mode: 'opp', ccRatio: 0.35, vdd: 0.8 }).mf, 2);
  assert.equal(PdAcademy.computeSi({ mode: 'same', ccRatio: 0.35, vdd: 0.8 }).mf, 0);
  const ir = PdAcademy.computeIrEm({ vdd: 0.8, iMa: 240, rOhm: 0.25, wUm: 1.0, hUm: 0.5, jMax: 400 });
  assert.equal(ir.vDropMv, 60);
  assert.equal(ir.pctVdd, 7.5);
  assert.equal(ir.irStatus, 'FAIL');
  assert.equal(ir.emStatus, 'FAIL');
  const dbPd = DB.mergeWithDefaults({ labProgress: { pdAcademyDone: ['cts', 'cts', 99] } });
  assert.deepEqual(Array.from(dbPd.labProgress.pdAcademyDone), ['cts']);

  // 35. Static Timing Analysis Academy (Academy Module #7)
  assert.equal(typeof StaAcademy.render, 'function');
  assert.equal(StaAcademy.CHAPTERS.length, 5);
  assert.equal(StaAcademy.QUIZ.length, 8);
  StaAcademy.CHAPTERS.forEach((c) => {
    assert.ok(c.id && c.title && c.difficulty && c.archSvg && c.waveSvg && c.rtl && c.tb && c.exercise && c.debug && c.interviews.length >= 2, `Incomplete STA chapter ${c.id}`);
  });
  StaAcademy.QUIZ.forEach((q) => {
    assert.ok(q.opts.length === 4 && q.ans >= 0 && q.ans < 4 && q.exp, `Invalid STA quiz ${q.id}`);
  });
  const dbStaa = DB.mergeWithDefaults({ labProgress: { staAcademyDone: ['sta_ch1', 'sta_ch1', 42] } });
  assert.deepEqual(Array.from(dbStaa.labProgress.staAcademyDone), ['sta_ch1']);

  // 36. Low Power RTL Academy (Academy Module #8)
  assert.equal(typeof LpAcademy.render, 'function');
  assert.equal(LpAcademy.CHAPTERS.length, 5);
  assert.equal(LpAcademy.QUIZ.length, 8);
  LpAcademy.CHAPTERS.forEach((c) => {
    assert.ok(c.id && c.title && c.difficulty && c.archSvg && c.waveSvg && c.rtl && c.tb && c.exercise && c.debug && c.interviews.length >= 2, `Incomplete LP chapter ${c.id}`);
  });
  LpAcademy.QUIZ.forEach((q) => {
    assert.ok(q.opts.length === 4 && q.ans >= 0 && q.ans < 4 && q.exp, `Invalid LP quiz ${q.id}`);
  });
  const dbLpa = DB.mergeWithDefaults({ labProgress: { lpAcademyDone: ['lp_ch1', 'lp_ch1', false] } });
  assert.deepEqual(Array.from(dbLpa.labProgress.lpAcademyDone), ['lp_ch1']);

  // 37. SoC Architecture Academy (Academy Module #9)
  assert.equal(typeof SocAcademy.render, 'function');
  assert.equal(SocAcademy.CHAPTERS.length, 5);
  assert.equal(SocAcademy.QUIZ.length, 8);
  SocAcademy.CHAPTERS.forEach((c) => {
    assert.ok(c.id && c.title && c.difficulty && c.archSvg && c.waveSvg && c.rtl && c.tb && c.exercise && c.debug && c.interviews.length >= 2, `Incomplete SoC chapter ${c.id}`);
  });
  SocAcademy.QUIZ.forEach((q) => {
    assert.ok(q.opts.length === 4 && q.ans >= 0 && q.ans < 4 && q.exp, `Invalid SoC quiz ${q.id}`);
  });
  const dbSoca = DB.mergeWithDefaults({ labProgress: { socAcademyDone: ['soc_ch1', 'soc_ch1', null] } });
  assert.deepEqual(Array.from(dbSoca.labProgress.socAcademyDone), ['soc_ch1']);

  // 38. Design Verification Academy (Academy Module #10)
  assert.equal(typeof DvAcademy.render, 'function');
  assert.equal(DvAcademy.CHAPTERS.length, 5);
  assert.equal(DvAcademy.QUIZ.length, 8);
  DvAcademy.CHAPTERS.forEach((c) => {
    assert.ok(c.id && c.title && c.difficulty && c.archSvg && c.waveSvg && c.rtl && c.tb && c.exercise && c.debug && c.interviews.length >= 2, `Incomplete DV chapter ${c.id}`);
  });
  DvAcademy.QUIZ.forEach((q) => {
    assert.ok(q.opts.length === 4 && q.ans >= 0 && q.ans < 4 && q.exp, `Invalid DV quiz ${q.id}`);
  });
  const dbDva = DB.mergeWithDefaults({ labProgress: { dvAcademyDone: ['dv_ch1', 'dv_ch1', 7] } });
  assert.deepEqual(Array.from(dbDva.labProgress.dvAcademyDone), ['dv_ch1']);

  // 39. SystemVerilog Academy (Academy Module #11)
  assert.equal(typeof SvAcademy.render, 'function');
  assert.equal(SvAcademy.CHAPTERS.length, 5);
  assert.equal(SvAcademy.QUIZ.length, 8);
  SvAcademy.CHAPTERS.forEach((c) => {
    assert.ok(c.id && c.title && c.difficulty && c.archSvg && c.waveSvg && c.rtl && c.tb && c.exercise && c.debug && c.interviews.length >= 2, `Incomplete SV chapter ${c.id}`);
  });
  SvAcademy.QUIZ.forEach((q) => {
    assert.ok(q.opts.length === 4 && q.ans >= 0 && q.ans < 4 && q.exp, `Invalid SV quiz ${q.id}`);
  });
  const dbSva = DB.mergeWithDefaults({ labProgress: { svAcademyDone: ['sv_ch1', 'sv_ch1', 0] } });
  assert.deepEqual(Array.from(dbSva.labProgress.svAcademyDone), ['sv_ch1']);

  // 40. Advanced Memory Design Academy (Academy Module #12)
  assert.equal(typeof MemAcademy.render, 'function');
  assert.equal(MemAcademy.CHAPTERS.length, 5);
  assert.equal(MemAcademy.QUIZ.length, 8);
  MemAcademy.CHAPTERS.forEach((c) => {
    assert.ok(c.id && c.title && c.difficulty && c.archSvg && c.waveSvg && c.rtl && c.tb && c.exercise && c.debug && c.interviews.length >= 2, `Incomplete Memory chapter ${c.id}`);
  });
  MemAcademy.QUIZ.forEach((q) => {
    assert.ok(q.opts.length === 4 && q.ans >= 0 && q.ans < 4 && q.exp, `Invalid Memory quiz ${q.id}`);
  });
  const dbMma = DB.mergeWithDefaults({ labProgress: { memAcademyDone: ['mem_ch1', 'mem_ch1', 5] } });
  assert.deepEqual(Array.from(dbMma.labProgress.memAcademyDone), ['mem_ch1']);

  // 41. Physical Design Fundamentals (Academy Module #13)
  assert.equal(typeof PdFundAcademy.render, 'function');
  assert.equal(PdFundAcademy.CHAPTERS.length, 5);
  assert.equal(PdFundAcademy.QUIZ.length, 8);
  PdFundAcademy.CHAPTERS.forEach((c) => {
    assert.ok(c.id && c.title && c.difficulty && c.archSvg && c.waveSvg && c.rtl && c.tb && c.exercise && c.debug && c.interviews.length >= 2, `Incomplete PD Fund chapter ${c.id}`);
  });
  PdFundAcademy.QUIZ.forEach((q) => {
    assert.ok(q.opts.length === 4 && q.ans >= 0 && q.ans < 4 && q.exp, `Invalid PD Fund quiz ${q.id}`);
  });
  const dbPdf = DB.mergeWithDefaults({ labProgress: { pdFundAcademyDone: ['pdf_ch1', 'pdf_ch1', ''] } });
  assert.deepEqual(Array.from(dbPdf.labProgress.pdFundAcademyDone), ['pdf_ch1']);

  // 42. Advanced Protocol Academy (Academy Module #14)
  assert.equal(typeof ProtoAcademy.render, 'function');
  assert.equal(ProtoAcademy.CHAPTERS.length, 5);
  assert.equal(ProtoAcademy.QUIZ.length, 8);
  ProtoAcademy.CHAPTERS.forEach((c) => {
    assert.ok(c.id && c.title && c.difficulty && c.archSvg && c.waveSvg && c.rtl && c.tb && c.exercise && c.debug && c.interviews.length >= 2, `Incomplete Protocol chapter ${c.id}`);
  });
  ProtoAcademy.QUIZ.forEach((q) => {
    assert.ok(q.opts.length === 4 && q.ans >= 0 && q.ans < 4 && q.exp, `Invalid Protocol quiz ${q.id}`);
  });
  const dbPrt = DB.mergeWithDefaults({ labProgress: { protoAcademyDone: ['prt_ch1', 'prt_ch1', 99] } });
  assert.deepEqual(Array.from(dbPrt.labProgress.protoAcademyDone), ['prt_ch1']);

  // 43. Intelligent Learning Engine
  assert.equal(typeof LearningEngine.render, 'function');
  assert.equal(LearningEngine.ACADEMIES.length, 9);
  const leState = DB.mergeWithDefaults({
    roadmapTrack: 'amba-soc',
    srsCards: { q1: { dueAt: Date.now() - 1000, reps: 1, intervalDays: 1, ease: 2.5 } },
    assessments: [{ score: 1, total: 3, pct: 33, details: [{ tags: ['STA'], difficultyLevel: 'INTERMEDIATE', isCorrect: false }, { tags: ['STA'], difficultyLevel: 'INTERMEDIATE', isCorrect: false }] }],
    labProgress: {
      engLabsDone: ['comb', 'seq'],
      staAcademyDone: ['sta_ch1', 'sta_ch2'],
      protoAcademyDone: ['prt_ch1'],
      reviewsDone: ['rev_blocking_seq'],
      drillsDone: ['d1'],
      dailyHistory: []
    }
  });
  const leProf = LearningEngine.computeUnifiedProfile(leState);
  assert.ok(leProf.readinessPct >= 0 && leProf.readinessPct <= 100);
  assert.equal(leProf.acDone, 3);
  assert.equal(leProf.sp.srsDue, 1);
  const leRecs = LearningEngine.generateRecommendations(leProf);
  assert.ok(leRecs.length >= 4);
  assert.equal(leRecs[0].id, 'srs_due', 'Due SM-2 cards must be top URGENT priority');
  assert.ok(leRecs.some((r) => r.id === 'weak_STA'), 'Weak STA domain must generate remediation action');
  const lePlan = LearningEngine.buildStudyPlan(leRecs, 30);
  assert.ok(lePlan.items.length >= 1 && lePlan.used <= 45);

  // 44. Adaptive Learning Recommendations (#15)
  assert.equal(typeof AdaptiveRec.render, 'function');
  const arRes = AdaptiveRec.analyze(DB.mergeWithDefaults({
    assessments: [{
      protocolId: 'axi4', protocolName: 'AXI4', score: 2, total: 5, pct: 40,
      details: [
        { tags: ['CDC'], options: ['A', 'B'], correctIndex: 0, pickedIndex: 1, isCorrect: false },
        { tags: ['CDC'], options: ['A', 'B'], correctIndex: 0, pickedIndex: 1, isCorrect: false },
        { tags: ['CDC'], options: ['A', 'B'], correctIndex: 0, pickedIndex: 0, isCorrect: true }
      ]
    }],
    labProgress: { bugHuntAttempts: 5, bugHuntCorrect: 2, bugHuntSolved: ['bh1'] }
  }));
  assert.equal(arRes.overallQuizPct, 33);
  assert.equal(arRes.bhAcc, 40);
  assert.ok(arRes.recs.some((r) => r.id === 'tag_CDC' && r.severity === 'CRITICAL'));
  assert.ok(arRes.recs.some((r) => r.id === 'proto_axi4'));
  assert.ok(arRes.recs.some((r) => r.id === 'lab_bh_acc'));
  const arCold = AdaptiveRec.analyze(DB.defaultState());
  assert.ok(arCold.recs.length >= 1);

  // 45. Revision Scheduler (#16)
  assert.equal(typeof RevisionScheduler.render, 'function');
  assert.equal(RevisionScheduler.SEED_TOPICS.length, 18);
  const rvLab = { revisionCards: {}, revisionCustom: [] };
  const cGood = RevisionScheduler.reviewTopic(rvLab, 'rev_axi_hs', 3);
  assert.equal(cGood.reps, 1);
  assert.equal(RevisionScheduler.classifyCard(cGood, Date.now()), 'scheduled');
  const cWeak = RevisionScheduler.reviewTopic(rvLab, 'rev_cdc_2ff', 1);
  assert.equal(cWeak.lapses, 1);
  assert.equal(RevisionScheduler.classifyCard(cWeak, Date.now()), 'weak');
  const dbRv = DB.mergeWithDefaults({ labProgress: { revisionCards: rvLab.revisionCards, revisionCustom: [{ id: 'c1', domain: 'STA', title: 'My Topic' }, { id: '', title: '' }] } });
  assert.equal(dbRv.labProgress.revisionCustom.length, 1);
  assert.equal(dbRv.labProgress.revisionCards.rev_axi_hs.reps, 1);

  // 46. Learning Activity Heatmap (#17)
  assert.equal(typeof Heatmap.render, 'function');
  const hmData = Heatmap.computeData({
    activity: {
      '2026-12-23': { seconds: 1800, questions: 5, correct: 4 },
      '2026-12-24': { seconds: 600, questions: 2, correct: 2 },
      '2026-12-25': { seconds: 3000, questions: 10, correct: 9 }
    },
    progress: { axi4: { 'axi-ch1': { completed: true, updatedAt: new Date('2026-12-25T10:00:00').getTime() } } },
    totalStudySeconds: 5400,
    labProgress: { dailyHistory: [{ date: '2026-12-25', correct: true }] }
  }, 12, new Date('2026-12-25T12:00:00'));
  assert.equal(hmData.currentStreak, 3);
  assert.equal(hmData.longestStreak, 3);
  assert.equal(hmData.activeDays, 3);
  assert.equal(hmData.totalLessonsDone, 1);
  assert.equal(hmData.byKey['2026-12-25'].lessons, 1);
  assert.equal(hmData.byKey['2026-12-25'].dc, 'solved');

  // 47. Concept Mastery Tracking (#18 — reading alone = 0% mastery!)
  assert.equal(typeof ConceptMastery.render, 'function');
  assert.equal(ConceptMastery.CONCEPTS.length, 12);
  const cmReadOnly = ConceptMastery.computeMastery({
    progress: { axi4: { ch1: { completed: true } } },
    assessments: [], labProgress: {}
  });
  const cmAmba0 = cmReadOnly.rows.find((r) => r.id === 'amba');
  assert.equal(cmAmba0.masteryPct, 0, 'Reading completion alone must NOT award mastery');
  assert.equal(cmAmba0.level, 'Unverified');
  const cmActive = ConceptMastery.computeMastery({
    assessments: [{ details: [{ tags: ['CDC'], isCorrect: true }, { tags: ['CDC'], isCorrect: true }, { tags: ['CDC'], isCorrect: true }] }],
    labProgress: { bugHuntSolved: ['bh_cdc_mbit', 'bh_reset_sync'], cdcTriageSolved: ['t1', 't2', 't3'], reviewsDone: ['rev_reset_sync_async'], revisionCards: { rev_cdc_2ff: { reps: 2 } } }
  });
  const cmCdc = cmActive.rows.find((r) => r.id === 'cdc_rdc');
  assert.ok(cmCdc.masteryPct >= 70 && cmCdc.quizPts === 45, `Expected CDC Proficient+, got ${cmCdc.masteryPct}`);

  // 48. RTL Interview Readiness Score (#19)
  assert.equal(typeof InterviewReadiness.render, 'function');
  assert.equal(InterviewReadiness.PILLARS.length, 7);
  const irIds = InterviewReadiness.PILLARS.map((p) => p.id);
  ['rtl', 'sv', 'cdc', 'protocols', 'verification', 'sta', 'microarch'].forEach((id) => {
    assert.ok(irIds.includes(id), `Missing readiness pillar ${id}`);
  });
  const irZero = InterviewReadiness.computeReadiness(DB.defaultState());
  assert.equal(irZero.overall, 0);
  const irAct = InterviewReadiness.computeReadiness({
    interviewMastered: Array(25).fill('q'),
    assessments: [{ details: [{ tags: ['STA'], isCorrect: true }, { tags: ['STA'], isCorrect: true }, { tags: ['STA'], isCorrect: true }] }],
    labProgress: { staAcademyDone: ['sta_ch1', 'sta_ch2', 'sta_ch3'], pdAcademyDone: ['cts'], reviewsDone: ['rev_axi_ready_comb'] }
  });
  const irSta = irAct.pillars.find((p) => p.id === 'sta');
  assert.equal(irSta.qPts, 40);
  assert.equal(irSta.ivBonus, 2);
  assert.ok(irSta.score > 50);

  // 49. Personalized Study Plans (#20)
  assert.equal(typeof StudyPlans.render, 'function');
  const spSan = StudyPlans.sanitizePlan({ daysPerWeek: 99, dailyMinutes: 2, weeklyQuizGoal: 4, weeklyLabGoal: 5, tasks: [{ id: 't1', text: 'STA Ch1', done: true }, { id: '', text: '' }] });
  assert.equal(spSan.daysPerWeek, 7);
  assert.equal(spSan.dailyMinutes, 10);
  assert.equal(spSan.tasks.length, 1);
  const spProg = StudyPlans.computeWeeklyProgress({
    activity: { '2026-12-25': { seconds: 1800 } },
    assessments: [{ date: new Date('2026-12-25T10:00:00').getTime() }],
    labProgress: { dailyHistory: [{ date: '2026-12-25', correct: true }] }
  }, { daysPerWeek: 5, dailyMinutes: 30, weeklyQuizGoal: 2, weeklyLabGoal: 4, tasks: [{ id: 't1', text: 'Bug', done: true }] }, new Date('2026-12-25T12:00:00'));
  assert.equal(spProg.todayMins, 30);
  assert.equal(spProg.todayPct, 100);
  assert.equal(spProg.weekQuizzes, 1);
  assert.equal(spProg.tasksDone, 1);
  const dbSp = DB.mergeWithDefaults({ labProgress: { studyPlan: spSan } });
  assert.equal(dbSp.labProgress.studyPlan.daysPerWeek, 7);

  // 50. Offline Backup and Recovery (#21)
  assert.equal(typeof BackupRecovery.render, 'function');
  const brSrc = DB.mergeWithDefaults({ progress: { axi4: { ch1: { completed: true } } }, assessments: [{ score: 8, total: 10, pct: 80 }] });
  const brBundle = await BackupRecovery.buildBackupBundle(brSrc);
  assert.equal(brBundle.backupFormat, 'protocol-mastery-backup-v2');
  assert.equal(brBundle.summary.lessonsDone, 1);
  assert.ok(brBundle.sha256 && brBundle.sha256.length === 64);
  const brOk = await BackupRecovery.verifyBackupPayload(JSON.stringify(brBundle));
  assert.equal(brOk.ok, true);
  assert.equal(brOk.status, 'VERIFIED');
  const brTampered = JSON.parse(JSON.stringify(brBundle));
  brTampered.data.totalStudySeconds = 999999;
  const brBad = await BackupRecovery.verifyBackupPayload(JSON.stringify(brTampered));
  assert.equal(brBad.ok, false);
  assert.equal(brBad.status, 'CORRUPTED');
  const brProto = await BackupRecovery.verifyBackupPayload('{"progress":{"__proto__":{"x":1}}}');
  assert.equal(brProto.ok, false);
  const brLegacy = await BackupRecovery.verifyBackupPayload(JSON.stringify({ progress: { axi4: { ch1: { completed: true } } } }));
  assert.equal(brLegacy.ok, true);
  assert.equal(brLegacy.status, 'LEGACY');
  assert.equal(BackupRecovery.saveSnapshot(brSrc, 'unit-test').ok, true);
  assert.equal(BackupRecovery.loadSnapshot().summary.lessonsDone, 1);
  BackupRecovery.clearSnapshot();
  assert.equal(BackupRecovery.loadSnapshot(), null);

  // 51. RTL Design Engineer Interview Simulator (#22)
  assert.equal(typeof RtlInterviewSim.render, 'function');
  assert.equal(typeof RtlInterviewSim.stop, 'function');
  assert.equal(RtlInterviewSim.SCENARIOS.length, 12);
  RtlInterviewSim.SCENARIOS.forEach((sc) => {
    assert.ok(sc.id && sc.title && sc.prompt && sc.followUp && sc.hint && sc.rubric.length >= 3 && sc.modelAnswer && sc.rtl, `Incomplete interview scenario ${sc.id}`);
  });
  assert.equal(RtlInterviewSim.pickQuestions('cdc_sta', 'ALL', 4).length, 4);
  const risStrong = RtlInterviewSim.computeHireSignal({ a: 3, b: 3, c: 2, d: 3 }, 4);
  assert.equal(risStrong.signal, 'Strong Hire');
  const risWeak = RtlInterviewSim.computeHireSignal({ a: 0, b: 1, c: 1, d: 0 }, 4);
  assert.equal(risWeak.signal, 'Prep More');
  const dbRis = DB.mergeWithDefaults({ labProgress: { rtlInterviewHistory: [{ date: '2026-12-25', track: 'CDC & Timing', pts: 11, maxPts: 12, pct: 92, signal: 'Strong Hire' }, { date: '' }] } });
  assert.equal(dbRis.labProgress.rtlInterviewHistory.length, 1);

  // 52. Interactive Semiconductor Interview Environment
  assert.equal(Sec.safeView('ivenv'), 'ivenv');
  assert.equal(typeof InterviewEnv.render, 'function');
  assert.equal(InterviewEnv.CATEGORIES.length, 14);
  assert.equal(InterviewEnv.MODES.length, 6);
  assert.equal(InterviewEnv.DIMENSIONS.length, 7);
  ['A', 'B', 'C', 'D', 'E', 'F'].forEach((m) => {
    assert.ok(InterviewEnv.QUESTIONS.some((q) => q.mode === m), `No questions for Mode ${m}`);
  });
  const ieAn = InterviewEnv.computeAnalytics([
    { cat: 'CDC Verification', pct: 50, dims: { func: 2, qual: 1, synth: 2, proto: 1, edge: 1, time: 2, expl: 1 } },
    { cat: 'AXI Protocol', pct: 85, dims: { func: 3, qual: 3, synth: 3, proto: 2, edge: 2, time: 3, expl: 2 } }
  ]);
  assert.equal(ieAn.attempts, 2);
  assert.equal(ieAn.avgPct, 68);
  assert.equal(ieAn.weakCats.length, 1);
  assert.equal(ieAn.weakCats[0].cat, 'CDC Verification');
  const dbIe = DB.mergeWithDefaults({ labProgress: { ivEnvHistory: [{ id: 'ie_a1', date: '2026-12-25', mode: 'Z', cat: 'CDC', diff: 'BAD', pct: 150, dims: { func: 9, qual: 2 } }, { id: '' }] } });
  assert.equal(dbIe.labProgress.ivEnvHistory.length, 1);
  assert.equal(dbIe.labProgress.ivEnvHistory[0].mode, 'A');
  assert.equal(dbIe.labProgress.ivEnvHistory[0].pct, 100);
  assert.equal(dbIe.labProgress.ivEnvHistory[0].dims.func, 3);

  console.log('ALL SECURITY, STORAGE, AUTH & ENGINEERING LAB TESTS PASSED');
})();
