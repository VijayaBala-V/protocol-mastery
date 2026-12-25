# Deployment, Security Headers & Cloudflare WAF Guide

## 1. Pre-Deployment Verification (Local)
Run the automated verification suite and start a local test server:

```bash
cd ~/protocol-mastery
python3 scripts/check.py
python3 -m http.server 8000
```

Test manually in an **incognito/private window** at `http://localhost:8000` (mobile 375×812 + desktop):
- [ ] First visit prompts for local account creation; refreshing stays unlocked for 30 days by default.
- [ ] Clicking **Log Out / Lock Now** clears only `localStorage.protocol_mastery_auth_session_v1` — IndexedDB progress, quizzes, certificates, and profile remain intact.
- [ ] Engineering Labs tabs load with zero console/CSP errors (`Eng Labs Suite (7)`, `AXI4 Builder`, `Wave Engine`, `AXI / AHB / APB Wave`, `CDC Visual Lab`, `FIFO & RAM`, `RTL Playground`, `FSM Designer`, `STA & SDC`, `SVA Lab`, `Pipeline & Cache`, `SoC Arbiter`, `UVM Lab`, `Low-Power`, `DFT Lab`, `Problem Drills`, `Cheat Sheets`, `Mock & SM-2`).
- [ ] Dark & Light `<select>` dropdowns show readable options (no blank white popups), and mobile lab tab strips scroll horizontally smoothly.
- [ ] Bug Hunter & Lint Lab (`Bug Hunter (22)`, `CDC Triage`, `MTBF`, `Lint Academy (18)`, `Freeform Heuristic Inspector`) work and persist solved items.
- [ ] Personalized Roadmap & Skill Analytics Dashboard display live `X/7`, `X/22`, `X/18`, `X/3` readiness progress and `Next Best Action`.
- [ ] Platform Enhancement modules load cleanly offline (`Global Search`, `Eng Notebook`, `Knowledge Graph`, `RTL Code Review`, `Daily Challenge`).
- [ ] Mobile drawer opens/closes smoothly (hamburger, backdrop, `Escape`, resize `>820px`) with zero horizontal overflow at `320px`, `360px`, `390px`, `430px`, `768px`, `1024px`, and desktop.
- [ ] Print-to-PDF certificate and downloaded `.html` certificate render safely with CSP meta tag.
- [ ] Advanced Academies load cleanly offline inside Engineering Labs (`PD Academy`, `STA Academy`, `LP Academy`, `SoC Academy`, `DV Academy`, `SV Academy`, `Mem Academy`, `PD Flow`, `Proto Academy`).
- [ ] Intelligent Learning Engine modules work offline (`My Roadmap` tabs: `Intelligent Learning Engine`, `Adaptive Recs`, `Revision`, `Heatmap`, `Mastery`, `Readiness`, `Study Plan`), `Settings` hosts **Offline Backup & Recovery Center**, `Engineering Labs → RTL Interview` and sidebar **Interview Lab** work cleanly.
- [ ] Service Worker `protocol-mastery-v4.50.0` activates cleanly (network-first online, cache fallback offline).

> **Optional cleanup:** 4 unused files from an earlier flashcard version exist (`data/protocols.js`, `js/app.js`, `js/srs.js`, `js/storage.js`). `index.html` does not load them. You can archive them anytime with:
> `mkdir -p legacy && mv data/protocols.js js/app.js js/srs.js js/storage.js legacy/`

---

## 2. GitHub Pages Deployment Security
1. Push the repository to GitHub (keep `.nojekyll`, `SECURITY.md`, `manifest.json`, `sw.js`, and `.github/workflows/security-check.yml`).
2. **Settings → Pages**:
   - Source: **Deploy from a branch** → `main` / `/ (root)`.
   - Enable **Enforce HTTPS**.
3. **Settings → Code security and analysis**:
   - Enable **Secret scanning**, **Push protection**, and **Private vulnerability reporting**.
4. **Actions** tab: verify `Static Security & Syntax Checks` passes on `main`.

> **Important GitHub Pages limitation:** GitHub Pages does **not** let you configure custom HTTP response headers (`Content-Security-Policy-Report-Only`, `frame-ancestors`, `X-Frame-Options`, `X-Content-Type-Options`, `Permissions-Policy`, or `report-uri`). `<meta http-equiv="Content-Security-Policy">` provides browser-enforced CSP for script/style/connect/object/base/form directives, but **not** HTTP-only headers or clickjacking protection.

---

## 3. Optional Cloudflare Reverse Proxy & WAF (Custom Domain Only)
> Do **not** change DNS records until you have explicitly reviewed and approved them. Cloudflare cannot proxy `*.github.io` directly — a custom domain is required.

1. **DNS:** Add `A`/`AAAA` records pointing to GitHub Pages IPs (or `CNAME` to `<username>.github.io`) with **Proxy status = Proxied (orange cloud)**. Add the matching `CNAME` file in GitHub Pages and enable **Enforce HTTPS**.
2. **SSL/TLS:** Set mode to **Full (Strict)**, enable **Always Use HTTPS**, **Automatic HTTPS Rewrites**, and **Minimum TLS 1.2**. Enable **HSTS** cautiously (start `max-age=300`, raise to `31536000` once verified).
3. **DNS Security:** Enable **DNSSEC** in Cloudflare + registrar; add a `CAA` record limiting issuance to `letsencrypt.org` and `pki.goog`.
4. **WAF & Abuse Protection:**
   - Enable **Cloudflare Managed Ruleset** + **OWASP Core Ruleset**.
   - Add a gentle **Rate Limiting** rule (e.g., 100 requests/min per IP on `/`).
   - Enable **Bot Fight Mode** (free tier). DDoS mitigation is enabled automatically.
5. **Transform Rules → Modify Response Header** (start CSP in Report-Only first, then promote to enforced):
   - `Content-Security-Policy-Report-Only: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; manifest-src 'self'; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none';`
   - `X-Frame-Options: DENY`
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: no-referrer`
   - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`

---

## 4. Honest Limitations & Server-Side Upgrade Path
- Static GitHub Pages hosts public files and has **no backend server** or traditional server firewall.
- Local password hashing (PBKDF2-HMAC-SHA-256) and `localStorage` sessions are **privacy-convenience locks only** — not strong access control against anyone with DevTools, OS user access, or access to static files.
- If true authenticated/private access is required in the future, place the app behind **Cloudflare Access** or integrate a server-side auth provider (Supabase Auth, Auth0, Firebase Auth, or a backend issuing `HttpOnly; Secure; SameSite` cookies).
