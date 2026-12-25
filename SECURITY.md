# Security Policy — Protocol Mastery

## Scope & Architecture
Protocol Mastery is a static, offline-first, client-side learning platform hosted on GitHub Pages with **zero backend servers**, **zero external scripts/CDNs**, and **zero telemetry**.

### Local Authentication Threat Model
- Profile passwords (PBKDF2-HMAC-SHA-256 via Web Crypto) and optional WebAuthn biometric unlock are **local convenience locks only** for shared-device privacy.
- Browser storage (`IndexedDB` / `localStorage`) **cannot** protect local data against an attacker with OS-level access or browser DevTools.
- Certificates issued by Protocol Mastery are self-paced local training records — not accredited university or vendor certifications.

## Supported Security Controls
- Strict `Content-Security-Policy` meta tag (`script-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`) on the modular build.
- `<meta name="referrer" content="no-referrer">`
- Deep JSON backup schema sanitization, 5 MB file limit, prototype-pollution key filtering (`__proto__`, `constructor`, `prototype`), and output encoding via `PM.Sec`.
- Same-origin-only Service Worker caching (`sw.js`).

## Reporting a Vulnerability
Please report security issues privately via **GitHub Private Vulnerability Reporting** in the repository's **Security** tab (do not post exploit payloads publicly). Include the affected file, reproduction steps, and expected impact.
