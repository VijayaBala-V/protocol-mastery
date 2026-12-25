# PROTOCOL MASTERY — Semiconductor Engineering Learning & Practice Platform

An offline-first, mobile-friendly, zero-dependency **semiconductor engineering learning and practice platform** built with vanilla HTML, CSS, JavaScript, and inline SVGs. Data persists locally in **IndexedDB v2** (`ProtocolMasteryDB`) with a `localStorage` fallback.

## Features
- **28 Protocol & Engineering Tracks** across 6 categories (RTL/Microarchitecture, AMBA, Storage, High-Speed IO, Digital Design Fundamentals, EDA Tools & Scripting)
- **576 Verified MCQs & Short-Answer Interview Items** with domain tags (`Lint`, `CDC`, `STA`, `Reset`, `DFT`, `Low Power`, `FIFO`, `FSM`, `RAM`, `SVA`, protocols)
- **Intelligent 5-Minute Section-Aware Assessments** & **Course-Scoped 50-MCQ Final Exams**
- **Offline QR Code Print-to-PDF Certificates** (local-only training credentials)
- **Interactive Engineering Labs & Practice Platform (`Protocol Mastery 2.0` / `v4.50.0`):**
  - **Engineering Labs Suite (7)** (`js/eng_labs.js`) — Combinational, Sequential, FIFO, RAM (0/1/2-cycle latency), AMBA AXI4 (5-channel + outstanding tx), APB4 (`IDLE → SETUP → ACCESS` + wait + `PSLVERR`), and CDC Verification (tool-neutral `CDC-*` / `RDC-*` IDs) with separated RTL / Testbench / Expected Output / Pseudocode
  - **Waveform Animation Engine** (`js/waveform_engine.js`) — 9 deterministic scenarios, reusable embedded mini-player, Play/Pause/Prev/Next/Reset, `0.5x–4x` speed, zoom, signal inspector & synchronized Cycle Truth Table
  - **SVA & Protocol Assertion Lab** (`js/sva_lab.js`) — 6 cycle-by-cycle trace evaluators (`|->`, `|=>`, `##[1:3]`, `$stable`, `$onehot0`) with PASS/FAIL/VACUOUS/PENDING diagnostics
  - **Advanced STA & SDC Lab** (`js/sta_lab.js`) — single-cycle setup/hold/Fmax + OCV derating, multicycle paths (`-setup`/`-hold`), generated clocks & I/O budgets, and heuristic SDC checker
  - **Microarchitecture & Pipeline Lab** (`js/microarch_lab.js`) — 5-stage pipeline (`IF/ID/EX/MEM/WB`), forwarding vs stalls, load-use bubble, branch flush, and Direct-Mapped vs 2-Way LRU Cache simulator
  - **SoC Interconnect & Arbitration Lab** (`js/soc_lab.js`) — 4-req Fixed/Round-Robin/Weighted RR arbiter w/ starvation detector, 2×2 Crossbar & QoS contention, and AMBA selection matrix
  - **Verification & UVM Architecture Lab** (`js/uvm_lab.js`) — interactive topology SVG & TLM wiring, 9-phase stepper, and Code vs Functional coverage closure diagnosis
  - **Low-Power Design Lab** (`js/lowpower_lab.js`) — latch-based ICG vs glitchy AND waveform, 9-step `PD_SW → PD_ON` power sequence w/ Isolation/Retention hazard toggles, and conceptual UPF snippets
  - **DFT Basics Lab** (`js/dft_lab.js`) — 4-FF MUX-D scan chain, 16-state IEEE 1149.1 JTAG TAP controller, and 6-element MBIST March C- walkthrough
  - **Guided Engineering Problem Solver** (`js/drills_lab.js`) — 8 quantitative drills (FIFO depth, STA slack, Fmax, AXI bytes, Gray, APB4, cache set) w/ hints, worked steps & IndexedDB practice log (`drillsDone`)
  - **Quick-Reference Cheat Sheets & Whiteboard Mode** (`js/cheatsheet_lab.js`) — 6 offline copyable cheat sheets + 5-stage ASIC interview whiteboard timer
  - **Interactive RTL Playground, AXI4 Builder, WaveSim, CDC Lab, FIFO/RAM Visualizers & FSM Designer** (`playground.js`, `axi_lab.js`, `wavesim.js`, `cdclab.js`, `fifo_ram_lab.js`, `fsm_lab.js`)
  - **RTL Bug Hunter (22 / 20 Categories)** (`js/bughunt.js`) & **RTL Lint Academy (18 Tool-Neutral Rules)** (`js/lint_lab.js`)
  - **Unified Skill Analytics, Roadmap & Mock/SM-2** (`js/analytics.js` + `js/interview_plus.js`) — live readiness bars, per-domain/difficulty mastery, timed mock interviews & SM-2 spaced repetition
  - **Platform Enhancement Modules (`v4.26–v4.31`):**
    - **Global Engineering Search** (`js/global_search.js`) — unified offline index across protocols, lessons, RTL examples, questions, labs, bugs & lint rules with category filters, search history & bookmarks
    - **Engineering Notebook** (`js/notebook.js`) — local structured notes with code snippets, tags, search, lesson links & JSON/Markdown export (separate from chapter `state.notes`)
    - **Protocol Knowledge Graph** (`js/knowledge_graph.js`) — interactive 29-node inline SVG relationship map with zoom, pan, dependency highlighting & direct lesson/lab navigation
    - **RTL Code Review Simulator** (`js/code_review.js`) — 8 side-by-side A-vs-B RTL reviews covering Functional, Synthesis, Timing & Coding Quality with PR comment takeaways
    - **Daily Engineering Challenge** (`js/daily_challenge.js`) — 12 hand-verified curated exercises seeded deterministically by date with hints, scoring, streaks & offline history
  - **Advanced Semiconductor Engineering Academies (`v4.32–v4.40`):**
    - **PD Academy** (`js/pd_academy.js`) — interactive CTS/CRPR, Useful Skew, ECO playbooks, SI/crosstalk & IR/EM calculators + quiz
    - **STA Academy** (`js/sta_academy.js`, #7), **Low Power RTL Academy** (`js/lowpower_academy.js`, #8), **SoC Architecture Academy** (`js/soc_academy.js`, #9), **Design Verification Academy** (`js/dv_academy.js`, #10), **SystemVerilog Academy** (`js/sv_academy.js`, #11), **Advanced Memory Design Academy** (`js/mem_academy.js`, #12), **Physical Design Fundamentals** (`js/pd_fund_academy.js`, #13), and **Advanced Protocol Academy** (`js/proto_academy.js`, #14) — each with 5 difficulty-tagged chapters, inline architecture & timing SVGs, separated RTL/TB examples, exercises, debug scenarios, interview Q&As, 8 MCQs & IndexedDB progress tracking
  - **Intelligent Learning Engine (`v4.41–v4.48`):**
    - **Adaptive Mastery Coach** (`js/learning_engine.js`), **Adaptive Recommendations** (`js/adaptive_rec.js`, #15), **SM-2 Revision Scheduler** (`js/revision_scheduler.js`, #16), **Learning Activity Heatmap** (`js/heatmap.js`, #17), **Concept Mastery Tracking** (`js/concept_mastery.js`, #18 — reading = 0% weight), **7-Pillar RTL Interview Readiness Score** (`js/interview_readiness.js`, #19), **Personalized Weekly Study Plans** (`js/study_plans.js`, #20), **Offline Backup & Recovery Center** (`js/backup_recovery.js`, #21 — SHA-256 verification, pre-restore snapshot & rollback), **RTL Design Engineer Interview Simulator** (`js/rtl_interview_sim.js`, #22), and **Interactive Interview Prep Environment** (`js/interview_env.js` — 14 categories, 6 modes A–F, 7-dimension rubrics)
  - **Mobile-First Low-RAM Shell (`320px–desktop`)** — collapsible drawer, horizontal scrollable tab strips across all labs and new views, `touch-action: manipulation`, touch/pinch-zoom waveforms, `content-visibility: auto`, `prefers-reduced-motion`, dark/light themes & network-first Service Worker (`sw.js`)

> **Simulation Honesty Note:** Interactive labs are deterministic browser-side educational demonstrations, heuristic checks, and template generators using tool-neutral rule IDs — they do **not** compile SystemVerilog or replace Verilator, Icarus Verilog, SpyGlass, VC SpyGlass, VCS, Questa, or Xcelium.

## Local Verification & Release Checks
Run the automated verification suite (CSP, local assets, SW cache & version parity, `manifest.json`, `node --check`, dangerous-sink scan, and both Node unit test suites):

```bash
cd ~/protocol-mastery
python3 scripts/check.py
python3 -m http.server 8000
```

> **Optional cleanup:** 4 unused legacy files from an earlier version remain untouched (`data/protocols.js`, `js/app.js`, `js/srs.js`, `js/storage.js`). They are not loaded by `index.html` and can be archived anytime with `mkdir -p legacy && mv data/protocols.js js/app.js js/srs.js js/storage.js legacy/`.

## Security Model
See [SECURITY.md](SECURITY.md) for the CSP configuration, JSON import hardening, PBKDF2 local-auth threat model, and GitHub Pages deployment instructions.
