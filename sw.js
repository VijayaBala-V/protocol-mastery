'use strict';
/**
 * Protocol Mastery — Same-Origin Cache-First Service Worker
 * Security: caches ONLY same-origin GET requests over HTTPS/localhost.
 * Never intercepts cross-origin requests or POST/mutation traffic.
 */
const CACHE_NAME = 'protocol-mastery-v4.50.0';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './css/upgrades.css',
  './js/namespace.js',
  './js/security.js',
  './js/db.js',
  './js/qr.js',
  './js/auth.js',
  './js/diagrams.js',
  './js/wavesim.js',
  './js/waveform_engine.js',
  './js/cdclab.js',
  './js/vloglab.js',
  './data/content.js',
  './data/questions.js',
  './js/quiz.js',
  './js/playground.js',
  './js/sv_academy.js',
  './js/axi_lab.js',
  './js/proto_academy.js',
  './js/fifo_ram_lab.js',
  './js/mem_academy.js',
  './js/bughunt.js',
  './js/fsm_lab.js',
  './js/lint_lab.js',
  './js/sta_lab.js',
  './js/sta_academy.js',
  './js/pd_academy.js',
  './js/pd_fund_academy.js',
  './js/sva_lab.js',
  './js/microarch_lab.js',
  './js/soc_lab.js',
  './js/soc_academy.js',
  './js/uvm_lab.js',
  './js/dv_academy.js',
  './js/lowpower_lab.js',
  './js/lowpower_academy.js',
  './js/dft_lab.js',
  './js/drills_lab.js',
  './js/cheatsheet_lab.js',
  './js/eng_labs.js',
  './js/analytics.js',
  './js/interview_plus.js',
  './js/global_search.js',
  './js/notebook.js',
  './js/knowledge_graph.js',
  './js/code_review.js',
  './js/daily_challenge.js',
  './js/learning_engine.js',
  './js/adaptive_rec.js',
  './js/revision_scheduler.js',
  './js/heatmap.js',
  './js/concept_mastery.js',
  './js/interview_readiness.js',
  './js/study_plans.js',
  './js/backup_recovery.js',
  './js/rtl_interview_sim.js',
  './js/interview_env.js',
  './js/ui.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  // Network-first for same-origin app assets so CSS/JS bug fixes load immediately;
  // falls back seamlessly to Cache Storage when offline.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
