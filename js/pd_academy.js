'use strict';
/**
 * PM.PdAcademy — Timing Closure & Physical Design Academy
 * (Advanced Semiconductor Engineering Academy #1)
 *
 * Interactive browser-side engineering lab covering:
 *   1. CTS & CRPR (Clock Tree Synthesis, skew, OCV & reconvergence credit)
 *   2. Useful Skew (3-FF slack borrowing with live safe-window math)
 *   3. ECO Timing Fixing (pre-mask & metal-only strategy selector)
 *   4. Signal Integrity & Crosstalk (Miller factor & glitch coupling model)
 *   5. IR Drop & Electromigration (static V_drop & current density check)
 *   6. Mastery Quiz (5 verified MCQs + additive IndexedDB progress)
 *
 * Honesty note: Educational analytical calculators & inline SVG diagrams only.
 * Not a replacement for commercial PnR, STA, SI, or EM/IR sign-off tools.
 */
window.PM = window.PM || {};

PM.PdAcademy = (function () {
  const S = PM.Sec;

  const TABS = [
    { id: 'cts', label: 'CTS & CRPR' },
    { id: 'uskew', label: 'Useful Skew' },
    { id: 'eco', label: 'ECO Fixing' },
    { id: 'si', label: 'SI & Crosstalk' },
    { id: 'ir', label: 'IR Drop & EM' },
    { id: 'quiz', label: 'Mastery Quiz' }
  ];

  const ECO_SCENARIOS = [
    {
      id: 'su_big',
      title: 'Setup −0.18 ns on Critical Datapath',
      constraints: 'Pre-mask ECO allowed; moderate power margin',
      best: 'Vt Swap (HVT → LVT/ULVT) + Gate Upsizing on High-Delay Stages',
      alternatives: 'Clone high-fanout driver; promote long net to upper thick metal layer; apply bounded useful skew if capture stage has slack.',
      metalOnly: 'Partial (Vt swap uses spare/base mask; metal-only limits to layer hopping & buffer tweaking)',
      power: 'Higher leakage (LVT/ULVT) + slight dynamic increase',
      holdRisk: 'Low-to-Moderate (faster path can tighten adjacent hold margins — re-run hold STA!)',
      why: 'A −0.18 ns deficit rarely closes from a single small tweak. Combining cell upsizing (reduces RC transition delay) with selective Vt swapping on the top 2–3 logic stages delivers the largest delay recovery per area spent.'
    },
    {
      id: 'hld_short',
      title: 'Hold −0.09 ns on Short Shift-Register Path',
      constraints: 'Post-route / Metal-only preferred',
      best: 'Insert Minimum-Delay / High-Vt Hold Buffers Near Capture FF',
      alternatives: 'Swap launch cell to higher Vt (HVT); add controlled detour routing on lower thin metal if buffers are blocked.',
      metalOnly: 'Yes (using spare delay/inverter cells already placed in filler regions)',
      power: 'Minimal (localized short-net dynamic + tiny HVT leakage)',
      holdRisk: 'Fixes hold directly — watch setup slack on the same endpoint!',
      why: 'Short flop-to-flop paths have almost no combinational delay. Adding HVT delay buffers or small spare-cell pairs raises `T_comb_min` safely without touching high-fanout clock trees or hurting unrelated paths.'
    },
    {
      id: 'su_tiny',
      title: 'Setup −0.04 ns Late Before Tape-Out',
      constraints: 'Freeze routing; avoid congestion & perturbation',
      best: 'Same-Footprint Vt Swap (SVT → LVT) on 1–2 Bottleneck Cells',
      alternatives: 'Minor useful skew (≤40 ps) if capture-to-next stage has wide margin.',
      metalOnly: 'No (requires base-layer implant change unless pre-placed LVT spare exists)',
      power: 'Very small leakage bump (limited to 1–2 cells)',
      holdRisk: 'Low (small delay change; still verify min-corner hold!)',
      why: 'Same-footprint Vt swaps preserve cell placement and routing completely — zero rip-up/reroute churn, zero new congestion, and fastest sign-off turnaround for sub-50 ps violations.'
    },
    {
      id: 'slew_net',
      title: 'Max Transition / Slow Slew on Long Inter-Block Net',
      constraints: 'Routed design; crosstalk aggressor risk high',
      best: 'Repeater Buffer Insertion (Split RC² Delay) + Upper Metal NDR',
      alternatives: 'Upsize driver (only effective for moderate wire length); add GND shielding if victim is timing-critical.',
      metalOnly: 'Yes if spare buffers exist along the trunk; otherwise requires cell ECO',
      power: 'Moderate dynamic increase, lower short-circuit crowbar power at receivers',
      holdRisk: 'Low (typically improves slew more than it shrinks short paths)',
      why: 'Unbuffered wire delay grows quadratically with length (`R·C ∝ L²`). Splitting a long net with intermediate repeaters makes delay scale linearly (`∝ L`), sharpens edge rates, and shrinks crosstalk susceptibility.'
    },
    {
      id: 'pwr_leak',
      title: 'Leakage Power Budget Exceeded on Non-Critical Paths',
      constraints: 'All setup/hold checks already passing with >150 ps slack',
      best: 'Reclaim Slack via Downsizing & LVT → SVT/HVT Vt Swap',
      alternatives: 'Insert ICG clock gating on idle register banks (RTL/pre-CTS); tighten unused power-domain isolation.',
      metalOnly: 'No (implant swap for Vt; downsizing changes pin geometry if not footprint-matched)',
      power: 'Major leakage reduction (HVT can cut leakage 5–20× vs LVT/ULVT)',
      holdRisk: 'Helps hold slightly; verify setup slack stays positive across all PVT corners!',
      why: 'Once timing closes, positive setup slack represents wasted speed/power. Converting non-critical LVT/SVT cells back to HVT and downsizing oversized gates dramatically lowers standby leakage without degrading chip Fmax.'
    }
  ];

  const QUIZ = [
    {
      id: 'pdq_crpr',
      topic: 'CTS & CRPR',
      q: 'What does Clock Reconvergence Pessimism Removal (CRPR) correct in OCV timing analysis?',
      opts: [
        'It removes the artificial delay difference applied simultaneously (late vs early) to the shared common clock path of launch and capture flops.',
        'It forces global clock insertion delay to exactly zero.',
        'It ignores combinational data-path OCV derating.',
        'It eliminates setup violations caused by high-fanout nets.'
      ],
      ans: 0,
      exp: 'A single physical cell/wire on the shared launch/capture clock trunk cannot simultaneously run at both its slowest (late) and fastest (early) corner at the same instant. CRPR credits back that artificial pessimism.'
    },
    {
      id: 'pdq_uskew',
      topic: 'Useful Skew',
      q: 'When you delay capture clock `FF2` by +0.15 ns to fix Stage A (`FF1→FF2`) setup, which two margins shrink by 0.15 ns?',
      opts: [
        'Stage A setup and Stage B hold',
        'Stage A hold and Stage B setup',
        'Stage A setup and Stage B setup',
        'Only Stage A hold (Stage B is unaffected)'
      ],
      ans: 1,
      exp: 'Delaying `FF2` gives Stage A +0.15 ns more setup time, but cuts Stage A hold margin by 0.15 ns (same-edge race) AND launches Stage B 0.15 ns later, cutting Stage B setup margin by 0.15 ns.'
    },
    {
      id: 'pdq_eco',
      topic: 'ECO Fixing',
      q: 'Which ECO is best suited for a −0.03 ns setup miss when you want ZERO routing rip-up and identical cell placement?',
      opts: [
        'Full floorplan re-synthesis',
        'Same-footprint Vt swap (e.g., SVT → LVT) on a critical-path cell',
        'Removing all decoupling capacitors',
        'Inserting extra HVT delay buffers into the failing data path'
      ],
      ans: 1,
      exp: 'Same-footprint Vt swaps keep pins and cell width identical, avoiding placement/routing churn and delivering fast, predictable delay recovery on small violations.'
    },
    {
      id: 'pdq_si',
      topic: 'SI & Crosstalk',
      q: 'A victim net and aggressor net coupled by capacitance `C_c` switch in OPPOSITE directions simultaneously. What is the effective Miller coupling factor on `C_c`, and which timing check suffers?',
      opts: [
        '0× — speeds up victim (setup improves)',
        '1× — no timing change',
        '2× — slows down victim (setup slack degrades)',
        '0.5× — hold slack fails'
      ],
      ans: 2,
      exp: 'Because the voltage swing across `C_c` is `2·VDD` when victim and aggressor transition in opposite directions, the victim sees roughly `2·C_c` extra capacitance, slowing the transition and hurting setup timing.'
    },
    {
      id: 'pdq_ir',
      topic: 'IR Drop & EM',
      q: 'A power rail has effective resistance `R_eff = 0.25 Ω` carrying peak dynamic current `I = 240 mA` at `VDD = 0.80 V`. What is the IR drop and `% of VDD`?',
      opts: [
        '6.0 mV (0.75%)',
        '60 mV (7.5% — FAIL >5% guideline)',
        '24 mV (3.0%)',
        '120 mV (15.0%)'
      ],
      ans: 1,
      exp: '`V_drop = I × R = 0.24 A × 0.25 Ω = 0.060 V = 60 mV`. As a fraction of `0.80 V`, `60 / 800 = 7.5%`, exceeding a typical 5% budget and risking timing slowdowns!'
    }
  ];

  // Persistent interactive module state
  let activeTab = 'cts';
  let ctsCfg = { commonNs: 0.8, launchDiv: 0.35, capDiv: 0.32, latePct: 8, earlyPct: 6 };
  let uskewCfg = { suA: -0.14, hldA: 0.28, suB: 0.32, hldB: 0.22, delta: 0.15 };
  let ecoId = 'su_big';
  let siCfg = { mode: 'opp', ccRatio: 0.35, vdd: 0.8 };
  let irCfg = { vdd: 0.8, iMa: 140, rOhm: 0.18, wUm: 1.2, hUm: 0.4, jMax: 350 };
  let quizSel = {};
  let quizGraded = false;

  function r3(v) { return Math.round(v * 1000) / 1000; }
  function r2(v) { return Math.round(v * 100) / 100; }

  function computeCrpr(raw) {
    const common = S.clampNum(raw.commonNs, 0, 10, 0.8);
    const lDiv = S.clampNum(raw.launchDiv, 0, 10, 0.35);
    const cDiv = S.clampNum(raw.capDiv, 0, 10, 0.32);
    const latePct = S.clampNum(raw.latePct, 0, 40, 8);
    const earlyPct = S.clampNum(raw.earlyPct, 0, 40, 6);
    const rawCommonPenalty = common * ((latePct + earlyPct) / 100);
    const launchLateTotal = (common + lDiv) * (1 + latePct / 100);
    const capEarlyTotal = (common + cDiv) * (1 - earlyPct / 100);
    const skewNoCrpr = capEarlyTotal - launchLateTotal;
    const skewWithCrpr = skewNoCrpr + rawCommonPenalty;
    return {
      common: r3(common),
      lDiv: r3(lDiv),
      cDiv: r3(cDiv),
      rawCommonPenalty: r3(rawCommonPenalty),
      skewNoCrpr: r3(skewNoCrpr),
      skewWithCrpr: r3(skewWithCrpr),
      nominalSkew: r3(cDiv - lDiv)
    };
  }

  function computeUsefulSkew(raw) {
    const suA = S.clampNum(raw.suA, -2, 2, -0.14);
    const hldA = S.clampNum(raw.hldA, -2, 2, 0.28);
    const suB = S.clampNum(raw.suB, -2, 2, 0.32);
    const hldB = S.clampNum(raw.hldB, -2, 2, 0.22);
    const delta = S.clampNum(raw.delta, -0.6, 0.6, 0);
    const suA2 = suA + delta;
    const hldA2 = hldA - delta;
    const suB2 = suB - delta;
    const hldB2 = hldB + delta;
    const minSafe = Math.max(-suA, -hldB);
    const maxSafe = Math.min(hldA, suB);
    return {
      suA: r3(suA2),
      hldA: r3(hldA2),
      suB: r3(suB2),
      hldB: r3(hldB2),
      minSafe: r3(minSafe),
      maxSafe: r3(maxSafe),
      feasible: minSafe <= maxSafe + 1e-9,
      allPass: suA2 >= 0 && hldA2 >= 0 && suB2 >= 0 && hldB2 >= 0
    };
  }

  function computeSi(raw) {
    const mode = ['opp', 'same', 'glitch'].includes(raw.mode) ? raw.mode : 'opp';
    const ccRatio = S.clampNum(raw.ccRatio, 0.05, 0.85, 0.35);
    const vdd = S.clampNum(raw.vdd, 0.4, 3.3, 0.8);
    const mf = mode === 'opp' ? 2 : (mode === 'same' ? 0 : 1);
    const cgRatio = 1 - ccRatio;
    const effRatio = (cgRatio + mf * ccRatio) / Math.max(0.05, 1);
    const glitchV = vdd * ccRatio;
    const risk = mode === 'opp'
      ? (ccRatio >= 0.4 ? 'HIGH (Setup Slowdown)' : (ccRatio >= 0.25 ? 'MODERATE' : 'LOW'))
      : (mode === 'same'
        ? (ccRatio >= 0.4 ? 'HIGH (Hold Speedup)' : (ccRatio >= 0.25 ? 'MODERATE' : 'LOW'))
        : (ccRatio >= 0.35 ? 'HIGH (Logic Glitch)' : (ccRatio >= 0.2 ? 'MODERATE' : 'LOW')));
    return { mode, mf, ccRatio: r2(ccRatio), effRatio: r2(effRatio), glitchMv: Math.round(glitchV * 1000), risk };
  }

  function computeIrEm(raw) {
    const vdd = S.clampNum(raw.vdd, 0.4, 3.3, 0.8);
    const iMa = S.clampNum(raw.iMa, 1, 5000, 140);
    const rOhm = S.clampNum(raw.rOhm, 0.001, 10, 0.18);
    const wUm = S.clampNum(raw.wUm, 0.05, 50, 1.2);
    const hUm = S.clampNum(raw.hUm, 0.05, 10, 0.4);
    const jMax = S.clampNum(raw.jMax, 10, 5000, 350);
    const vDropMv = iMa * rOhm;
    const pctVdd = (vDropMv / (vdd * 1000)) * 100;
    const vEff = Math.max(0, vdd - vDropMv / 1000);
    const j = iMa / (wUm * hUm);
    const irStatus = pctVdd <= 3 ? 'PASS' : (pctVdd <= 5 ? 'WARN' : 'FAIL');
    const emStatus = j <= jMax * 0.8 ? 'PASS' : (j <= jMax ? 'WARN' : 'FAIL');
    return {
      vDropMv: r2(vDropMv),
      pctVdd: r2(pctVdd),
      vEff: r3(vEff),
      j: r2(j),
      jPct: r2((j / jMax) * 100),
      irStatus,
      emStatus
    };
  }

  function badgeClassForStatus(st) {
    if (st === 'PASS') return 'badge-emerald';
    if (st === 'WARN') return 'badge-amber';
    return 'badge-rose';
  }

  function svgCts(res) {
    return `
      <svg viewBox="0 0 640 190" role="img" aria-label="CTS common path and divergent branches">
        <rect x="20" y="75" width="76" height="36" rx="7" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
        <text x="58" y="97" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="700">CLK Root</text>
        <line x1="96" y1="93" x2="250" y2="93" stroke="var(--violet)" stroke-width="5"/>
        <text x="173" y="81" text-anchor="middle" fill="var(--violet)" font-size="10" font-weight="700">Common: ${res.common} ns</text>
        <circle cx="250" cy="93" r="6" fill="var(--violet)"/>
        <text x="250" y="116" text-anchor="middle" fill="var(--text-2)" font-size="9">Branch Point</text>
        <polyline points="250,93 295,46 470,46" fill="none" stroke="var(--amber)" stroke-width="2.6"/>
        <polyline points="250,93 295,142 470,142" fill="none" stroke="var(--emerald)" stroke-width="2.6"/>
        <text x="380" y="36" text-anchor="middle" fill="var(--amber)" font-size="10" font-weight="700">Launch Div: ${res.lDiv} ns</text>
        <text x="380" y="160" text-anchor="middle" fill="var(--emerald)" font-size="10" font-weight="700">Capture Div: ${res.cDiv} ns</text>
        <rect x="470" y="26" width="120" height="40" rx="7" fill="var(--surface)" stroke="var(--amber)" stroke-width="2"/>
        <text x="530" y="50" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="700">Launch FF</text>
        <rect x="470" y="122" width="120" height="40" rx="7" fill="var(--surface)" stroke="var(--emerald)" stroke-width="2"/>
        <text x="530" y="146" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="700">Capture FF</text>
        <line x1="530" y1="66" x2="530" y2="122" stroke="var(--text-2)" stroke-width="1.6" stroke-dasharray="4 3"/>
        <text x="580" y="96" text-anchor="middle" fill="var(--text-2)" font-size="9">Data Path</text>
      </svg>
    `;
  }

  function svgUsefulSkew(res, delta) {
    const colA = res.suA >= 0 && res.hldA >= 0 ? 'var(--emerald)' : 'var(--rose)';
    const colB = res.suB >= 0 && res.hldB >= 0 ? 'var(--emerald)' : 'var(--rose)';
    return `
      <svg viewBox="0 0 640 165" role="img" aria-label="Three flip-flop useful skew chain">
        <rect x="28" y="45" width="90" height="46" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
        <text x="73" y="72" text-anchor="middle" fill="var(--text)" font-size="12" font-weight="700">FF1</text>
        <rect x="275" y="45" width="90" height="46" rx="8" fill="var(--surface)" stroke="var(--amber)" stroke-width="2.6"/>
        <text x="320" y="67" text-anchor="middle" fill="var(--text)" font-size="12" font-weight="700">FF2</text>
        <text x="320" y="83" text-anchor="middle" fill="var(--amber)" font-size="9.5" font-weight="700">Δclk = ${delta >= 0 ? '+' : ''}${r3(delta)} ns</text>
        <rect x="522" y="45" width="90" height="46" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/>
        <text x="567" y="72" text-anchor="middle" fill="var(--text)" font-size="12" font-weight="700">FF3</text>
        <line x1="118" y1="68" x2="275" y2="68" stroke="${colA}" stroke-width="3"/>
        <rect x="148" y="51" width="96" height="32" rx="6" fill="var(--surface-2)" stroke="${colA}" stroke-width="1.5"/>
        <text x="196" y="71" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Stage A</text>
        <line x1="365" y1="68" x2="522" y2="68" stroke="${colB}" stroke-width="3"/>
        <rect x="395" y="51" width="96" height="32" rx="6" fill="var(--surface-2)" stroke="${colB}" stroke-width="1.5"/>
        <text x="443" y="71" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Stage B</text>
        <text x="196" y="122" text-anchor="middle" fill="${colA}" font-size="10.5" font-weight="700">SU: ${res.suA} ns | HLD: ${res.hldA} ns</text>
        <text x="443" y="122" text-anchor="middle" fill="${colB}" font-size="10.5" font-weight="700">SU: ${res.suB} ns | HLD: ${res.hldB} ns</text>
        <text x="320" y="148" text-anchor="middle" fill="var(--text-2)" font-size="10">Safe Window: ${res.feasible ? `[${res.minSafe} ns .. ${res.maxSafe} ns]` : 'No single Δ closes both stages'}</text>
      </svg>
    `;
  }

  function svgSi(res) {
    const aggPath = 'M 140 50 L 200 50 L 218 22 L 320 22';
    const vicPath = res.mode === 'opp'
      ? 'M 140 124 L 200 124 L 228 152 L 320 152'
      : (res.mode === 'same'
        ? 'M 140 152 L 192 152 L 212 124 L 320 124'
        : 'M 140 144 L 198 144 Q 214 114 232 144 L 320 144');
    return `
      <svg viewBox="0 0 600 175" role="img" aria-label="Crosstalk aggressor and victim coupling diagram">
        <line x1="20" y1="62" x2="580" y2="62" stroke="var(--rose)" stroke-width="5" stroke-linecap="round"/>
        <text x="26" y="48" fill="var(--rose)" font-size="11" font-weight="700">Aggressor Net (switching ↑)</text>
        <line x1="20" y1="112" x2="580" y2="112" stroke="var(--primary)" stroke-width="5" stroke-linecap="round"/>
        <text x="26" y="130" fill="var(--primary)" font-size="11" font-weight="700">Victim Net (MF = ${res.mf}×)</text>
        <line x1="395" y1="62" x2="395" y2="82" stroke="var(--amber)" stroke-width="2"/>
        <line x1="378" y1="82" x2="412" y2="82" stroke="var(--amber)" stroke-width="3"/>
        <line x1="378" y1="92" x2="412" y2="92" stroke="var(--amber)" stroke-width="3"/>
        <line x1="395" y1="92" x2="395" y2="112" stroke="var(--amber)" stroke-width="2"/>
        <text x="458" y="91" fill="var(--amber)" font-size="11" font-weight="700">C_c = ${Math.round(res.ccRatio * 100)}%</text>
        <g transform="translate(215, 0) scale(0.75, 1)">
          <path d="${aggPath}" fill="none" stroke="var(--rose)" stroke-width="2.5"/>
          <path d="${vicPath}" fill="none" stroke="var(--primary)" stroke-width="2.5"/>
        </g>
      </svg>
    `;
  }

  function svgIr(res) {
    const col = res.irStatus === 'PASS' ? 'var(--emerald)' : (res.irStatus === 'WARN' ? 'var(--amber)' : 'var(--rose)');
    return `
      <svg viewBox="0 0 600 155" role="img" aria-label="Power grid IR drop and EM diagram">
        <rect x="30" y="18" width="540" height="22" rx="4" fill="var(--amber)" opacity="0.88"/>
        <text x="300" y="33" text-anchor="middle" fill="#0f172a" font-size="11" font-weight="800">VDD Strap / Grid (R_eff + vias)</text>
        <line x1="120" y1="40" x2="120" y2="95" stroke="${col}" stroke-width="5"/>
        <line x1="300" y1="40" x2="300" y2="95" stroke="${col}" stroke-width="5"/>
        <line x1="480" y1="40" x2="480" y2="95" stroke="${col}" stroke-width="5"/>
        <rect x="70" y="95" width="460" height="36" rx="7" fill="var(--surface)" stroke="${col}" stroke-width="2.5"/>
        <text x="300" y="117" text-anchor="middle" fill="var(--text)" font-size="11.5" font-weight="700">Cell Cluster — ΔV_IR: ${res.vDropMv} mV (${res.pctVdd}%) | V_eff: ${res.vEff} V | J: ${res.j} mA/µm²</text>
      </svg>
    `;
  }

  function render(mount, opts) {
    if (!mount) return;
    const labState = (opts && opts.labState) || {};
    const onSave = (opts && typeof opts.onSave === 'function') ? opts.onSave : () => {};
    if (!Array.isArray(labState.pdAcademyDone)) labState.pdAcademyDone = [];

    const doneSet = new Set(labState.pdAcademyDone);
    const markDone = (topicId) => {
      if (!doneSet.has(topicId)) {
        labState.pdAcademyDone.push(topicId);
        doneSet.add(topicId);
        onSave();
      }
    };

    let bodyHtml = '';

    if (activeTab === 'cts') {
      const res = computeCrpr(ctsCfg);
      bodyHtml = `
        <div class="eng-svg-box">${svgCts(res)}</div>
        <div class="lab-controls-grid">
          <div class="field"><label for="pdCtsCom">Common Path (ns)</label><input class="input mono" id="pdCtsCom" type="number" step="0.05" value="${ctsCfg.commonNs}" /></div>
          <div class="field"><label for="pdCtsL">Launch Div (ns)</label><input class="input mono" id="pdCtsL" type="number" step="0.05" value="${ctsCfg.launchDiv}" /></div>
          <div class="field"><label for="pdCtsC">Capture Div (ns)</label><input class="input mono" id="pdCtsC" type="number" step="0.05" value="${ctsCfg.capDiv}" /></div>
          <div class="field"><label for="pdCtsLate">OCV Late (+%)</label><input class="input mono" id="pdCtsLate" type="number" step="1" value="${ctsCfg.latePct}" /></div>
          <div class="field"><label for="pdCtsEarly">OCV Early (−%)</label><input class="input mono" id="pdCtsEarly" type="number" step="1" value="${ctsCfg.earlyPct}" /></div>
        </div>
        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Nominal Skew</div><div class="iv-kpi-val" style="color:var(--primary)">${res.nominalSkew} ns</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Skew w/o CRPR</div><div class="iv-kpi-val" style="color:var(--rose)">${res.skewNoCrpr} ns</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">CRPR Credit</div><div class="iv-kpi-val" style="color:var(--violet)">+${res.rawCommonPenalty} ns</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Net Skew (w/ CRPR)</div><div class="iv-kpi-val" style="color:var(--emerald)">${res.skewWithCrpr} ns</div></div>
        </div>
        <div class="lab-honesty-note"><strong>Engineering takeaway:</strong> Minimize divergent clock path depth and share trunks as long as possible so CRPR removes common-path OCV pessimism. H-trees balance latency across wide dies; clock meshes cut skew at higher dynamic power cost.</div>
      `;
    } else if (activeTab === 'uskew') {
      const res = computeUsefulSkew(uskewCfg);
      bodyHtml = `
        <div class="eng-svg-box">${svgUsefulSkew(res, uskewCfg.delta)}</div>
        <div class="lab-controls-grid">
          <div class="field"><label for="pdUsSuA">Stage A Setup @0 (ns)</label><input class="input mono" id="pdUsSuA" type="number" step="0.02" value="${uskewCfg.suA}" /></div>
          <div class="field"><label for="pdUsHldA">Stage A Hold @0 (ns)</label><input class="input mono" id="pdUsHldA" type="number" step="0.02" value="${uskewCfg.hldA}" /></div>
          <div class="field"><label for="pdUsSuB">Stage B Setup @0 (ns)</label><input class="input mono" id="pdUsSuB" type="number" step="0.02" value="${uskewCfg.suB}" /></div>
          <div class="field"><label for="pdUsHldB">Stage B Hold @0 (ns)</label><input class="input mono" id="pdUsHldB" type="number" step="0.02" value="${uskewCfg.hldB}" /></div>
        </div>
        <div class="field">
          <label for="pdUsDelta">Shift FF2 Clock Delay Δclk: <strong class="mono">${uskewCfg.delta >= 0 ? '+' : ''}${r3(uskewCfg.delta)} ns</strong></label>
          <input id="pdUsDelta" type="range" min="-0.5" max="0.5" step="0.01" value="${uskewCfg.delta}" style="width:100%" />
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="badge ${res.allPass ? 'badge-emerald' : 'badge-rose'}">${res.allPass ? 'ALL 4 CHECKS PASS' : 'TIMING VIOLATION'}</span>
          <span class="badge badge-neutral mono">Safe Window: ${res.feasible ? `[${res.minSafe}, ${res.maxSafe}] ns` : 'Infeasible'}</span>
        </div>
      `;
    } else if (activeTab === 'eco') {
      const sc = ECO_SCENARIOS.find((x) => x.id === ecoId) || ECO_SCENARIOS[0];
      bodyHtml = `
        <div class="rev-list">
          ${ECO_SCENARIOS.map((item) => `<button type="button" class="eng-lab-pill ${item.id === sc.id ? 'active' : ''}" data-pd-eco="${S.esc(item.id)}">${S.esc(item.title)}</button>`).join('')}
        </div>
        <div class="panel" style="padding:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge badge-primary">Constraints</span><span style="font-size:0.84rem;color:var(--text-2)">${S.esc(sc.constraints)}</span></div>
          <div><strong style="color:var(--emerald)">Recommended ECO:</strong> ${S.esc(sc.best)}</div>
          <div style="font-size:0.85rem;color:var(--text-2)"><strong>Alternatives:</strong> ${S.esc(sc.alternatives)}</div>
          <div class="data-table-wrap">
            <table class="data-table">
              <tbody>
                <tr><td><strong>Metal-Only?</strong></td><td>${S.esc(sc.metalOnly)}</td></tr>
                <tr><td><strong>Power Impact</strong></td><td>${S.esc(sc.power)}</td></tr>
                <tr><td><strong>Hold / Side-Effect Risk</strong></td><td>${S.esc(sc.holdRisk)}</td></tr>
              </tbody>
            </table>
          </div>
          <div class="lab-honesty-note"><strong>Why it works:</strong> ${S.esc(sc.why)}</div>
        </div>
      `;
    } else if (activeTab === 'si') {
      const res = computeSi(siCfg);
      bodyHtml = `
        <div class="eng-svg-box">${svgSi(res)}</div>
        <div class="lab-controls-grid">
          <div class="field"><label for="pdSiMode">Switching Relationship</label>
            <select class="select" id="pdSiMode">
              <option value="opp" ${siCfg.mode === 'opp' ? 'selected' : ''}>Opposite Switching (2× Miller)</option>
              <option value="same" ${siCfg.mode === 'same' ? 'selected' : ''}>Same-Direction (0× Miller)</option>
              <option value="glitch" ${siCfg.mode === 'glitch' ? 'selected' : ''}>Quiet Victim Glitch (1× Div)</option>
            </select>
          </div>
          <div class="field"><label for="pdSiCc">Coupling Ratio C_c/C_tot</label><input class="input mono" id="pdSiCc" type="number" step="0.05" min="0.05" max="0.85" value="${siCfg.ccRatio}" /></div>
          <div class="field"><label for="pdSiVdd">Supply VDD (V)</label><input class="input mono" id="pdSiVdd" type="number" step="0.05" min="0.4" max="3.3" value="${siCfg.vdd}" /></div>
        </div>
        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Miller Factor</div><div class="iv-kpi-val" style="color:var(--amber)">${res.mf}×</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Effective C_ratio</div><div class="iv-kpi-val" style="color:var(--primary)">${res.effRatio}×</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Est. Glitch Bump</div><div class="iv-kpi-val" style="color:var(--rose)">${res.glitchMv} mV</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">SI Risk</div><div class="iv-kpi-val" style="font-size:0.9rem;color:var(--text)">${S.esc(res.risk)}</div></div>
        </div>
        <div class="lab-honesty-note"><strong>Mitigations:</strong> Apply NDR double spacing, insert GND shielding around clocks/resets, upsize victim drivers, shorten parallel run lengths via layer hopping, or insert repeaters. <em>(Simplified first-order capacitive divider model.)</em></div>
      `;
    } else if (activeTab === 'ir') {
      const res = computeIrEm(irCfg);
      bodyHtml = `
        <div class="eng-svg-box">${svgIr(res)}</div>
        <div class="lab-controls-grid">
          <div class="field"><label for="pdIrVdd">VDD (V)</label><input class="input mono" id="pdIrVdd" type="number" step="0.05" value="${irCfg.vdd}" /></div>
          <div class="field"><label for="pdIrI">Peak Current I (mA)</label><input class="input mono" id="pdIrI" type="number" step="10" value="${irCfg.iMa}" /></div>
          <div class="field"><label for="pdIrR">Grid R_eff (Ω)</label><input class="input mono" id="pdIrR" type="number" step="0.02" value="${irCfg.rOhm}" /></div>
          <div class="field"><label for="pdIrW">Metal Width W (µm)</label><input class="input mono" id="pdIrW" type="number" step="0.1" value="${irCfg.wUm}" /></div>
          <div class="field"><label for="pdIrH">Metal Thick H (µm)</label><input class="input mono" id="pdIrH" type="number" step="0.05" value="${irCfg.hUm}" /></div>
          <div class="field"><label for="pdIrJ">EM Limit J_max (mA/µm²)</label><input class="input mono" id="pdIrJ" type="number" step="25" value="${irCfg.jMax}" /></div>
        </div>
        <div class="iv-kpi-grid">
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">IR Drop</div><div class="iv-kpi-val" style="color:var(--amber)">${res.vDropMv} mV</div><div class="kpi-foot">${res.pctVdd}% of VDD</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">IR Status</div><div class="iv-kpi-val"><span class="badge ${badgeClassForStatus(res.irStatus)}">${res.irStatus}</span></div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">Current Density J</div><div class="iv-kpi-val" style="color:var(--primary)">${res.j}</div><div class="kpi-foot">${res.jPct}% of J_max</div></div>
          <div class="iv-kpi-card"><div class="iv-kpi-lbl">EM Status</div><div class="iv-kpi-val"><span class="badge ${badgeClassForStatus(res.emStatus)}">${res.emStatus}</span></div></div>
        </div>
        <div class="lab-honesty-note"><strong>Fix playbook:</strong> Widen power straps, add redundant stacked vias, distribute decoupling capacitors (decap) near simultaneous switching cells, and stagger peak clock activity to limit dynamic IR droop.</div>
      `;
    } else if (activeTab === 'quiz') {
      const score = QUIZ.filter((q) => quizSel[q.id] === q.ans).length;
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px">
          ${QUIZ.map((q, qi) => `
            <div class="eng-mcq-card">
              <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge badge-primary">${S.esc(q.topic)}</span><span class="badge badge-neutral mono">Q${qi + 1}/${QUIZ.length}</span></div>
              <div style="font-weight:700;font-size:0.88rem">${S.esc(q.q)}</div>
              ${q.opts.map((opt, oi) => {
                let cls = 'eng-mcq-opt';
                if (quizGraded) {
                  if (oi === q.ans) cls += ' correct';
                  else if (quizSel[q.id] === oi) cls += ' wrong';
                } else if (quizSel[q.id] === oi) {
                  cls += ' rev-opt-picked';
                }
                return `<button type="button" class="${cls}" data-pd-q="${S.esc(q.id)}" data-pd-o="${oi}"><strong>${String.fromCharCode(65 + oi)}.</strong> ${S.esc(opt)}</button>`;
              }).join('')}
              ${quizGraded ? `<div style="font-size:0.82rem;color:var(--text-2);padding-top:4px"><strong>Explanation:</strong> ${S.esc(q.exp)}</div>` : ''}
            </div>
          `).join('')}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="pdQuizCheck">Grade Academy Quiz</button>
            <button type="button" class="btn btn-sm" id="pdQuizReset">Reset</button>
            ${quizGraded ? `<span class="badge ${score >= 4 ? 'badge-emerald' : 'badge-amber'} mono">Score: ${score}/${QUIZ.length}</span>` : ''}
          </div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="lab-card">
        <div class="lab-head">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge badge-violet">Advanced Academy</span>
              <span class="badge badge-emerald mono">${doneSet.size}/${TABS.length} sections visited</span>
            </div>
            <h2 style="margin:2px 0 4px;font-size:1.22rem">Timing Closure &amp; Physical Design Academy</h2>
            <p style="margin:0;color:var(--text-2);font-size:0.84rem">Hands-on sign-off topics beyond basic STA: CTS/CRPR, useful skew, ECO playbooks, SI/crosstalk, IR drop &amp; EM.</p>
          </div>
          <button type="button" class="btn btn-sm" id="pdMarkBtn">${doneSet.has(activeTab) ? '✓ Completed' : 'Mark Section Done'}</button>
        </div>

        <div class="cdclab-tabs" role="tablist" aria-label="Physical Design Academy modules">
          ${TABS.map((t) => `<button type="button" class="cdclab-tab ${activeTab === t.id ? 'active' : ''}" data-pd-tab="${S.esc(t.id)}">${doneSet.has(t.id) ? '✓ ' : ''}${S.esc(t.label)}</button>`).join('')}
        </div>

        ${bodyHtml}
      </div>
    `;

    mount.querySelectorAll('[data-pd-tab]').forEach((b) => {
      b.addEventListener('click', () => { activeTab = b.dataset.pdTab; render(mount, opts); });
    });
    mount.querySelector('#pdMarkBtn').addEventListener('click', () => {
      markDone(activeTab);
      render(mount, opts);
    });

    if (activeTab === 'cts') {
      const bind = (id, key) => {
        const el = mount.querySelector(id);
        if (el) el.addEventListener('change', () => { ctsCfg[key] = parseFloat(el.value); render(mount, opts); });
      };
      bind('#pdCtsCom', 'commonNs');
      bind('#pdCtsL', 'launchDiv');
      bind('#pdCtsC', 'capDiv');
      bind('#pdCtsLate', 'latePct');
      bind('#pdCtsEarly', 'earlyPct');
    } else if (activeTab === 'uskew') {
      const bind = (id, key) => {
        const el = mount.querySelector(id);
        if (el) el.addEventListener('change', () => { uskewCfg[key] = parseFloat(el.value); render(mount, opts); });
      };
      bind('#pdUsSuA', 'suA');
      bind('#pdUsHldA', 'hldA');
      bind('#pdUsSuB', 'suB');
      bind('#pdUsHldB', 'hldB');
      const sl = mount.querySelector('#pdUsDelta');
      if (sl) sl.addEventListener('change', () => { uskewCfg.delta = parseFloat(sl.value); render(mount, opts); });
    } else if (activeTab === 'eco') {
      mount.querySelectorAll('[data-pd-eco]').forEach((b) => {
        b.addEventListener('click', () => { ecoId = b.dataset.pdEco; render(mount, opts); });
      });
    } else if (activeTab === 'si') {
      mount.querySelector('#pdSiMode').addEventListener('change', (e) => { siCfg.mode = e.target.value; render(mount, opts); });
      mount.querySelector('#pdSiCc').addEventListener('change', (e) => { siCfg.ccRatio = parseFloat(e.target.value); render(mount, opts); });
      mount.querySelector('#pdSiVdd').addEventListener('change', (e) => { siCfg.vdd = parseFloat(e.target.value); render(mount, opts); });
    } else if (activeTab === 'ir') {
      const bind = (id, key) => {
        const el = mount.querySelector(id);
        if (el) el.addEventListener('change', () => { irCfg[key] = parseFloat(el.value); render(mount, opts); });
      };
      bind('#pdIrVdd', 'vdd');
      bind('#pdIrI', 'iMa');
      bind('#pdIrR', 'rOhm');
      bind('#pdIrW', 'wUm');
      bind('#pdIrH', 'hUm');
      bind('#pdIrJ', 'jMax');
    } else if (activeTab === 'quiz') {
      mount.querySelectorAll('[data-pd-q]').forEach((b) => {
        b.addEventListener('click', () => {
          if (quizGraded) return;
          quizSel[b.dataset.pdQ] = Number(b.dataset.pdO);
          render(mount, opts);
        });
      });
      mount.querySelector('#pdQuizCheck').addEventListener('click', () => {
        quizGraded = true;
        if (QUIZ.filter((q) => quizSel[q.id] === q.ans).length >= 4) markDone('quiz');
        render(mount, opts);
      });
      mount.querySelector('#pdQuizReset').addEventListener('click', () => {
        quizSel = {};
        quizGraded = false;
        render(mount, opts);
      });
    }
  }

  return { TABS, ECO_SCENARIOS, QUIZ, computeCrpr, computeUsefulSkew, computeSi, computeIrEm, render };
})();
