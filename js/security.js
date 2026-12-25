'use strict';
/**
 * PM.Sec — Central Security, Encoding, Validation & Prototype-Safety Utilities
 * Mitigates audit findings: H-01..H-04, M-02, M-03, L-01, L-02.
 */
window.PM = window.PM || {};

PM.Sec = (function () {
  const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const VALID_DIFFICULTIES = new Set(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT']);
  const VALID_ACCENTS = new Set(['primary', 'emerald', 'amber', 'rose', 'violet', 'neutral']);
  const VALID_VIEWS = new Set([
    'dashboard', 'search', 'notebook', 'graph', 'review', 'daily', 'ivenv', 'library', 'reader', 'assessment', 'interview',
    'labs', 'bughunt', 'roadmap', 'progress', 'bookmarks', 'settings'
  ]);
  const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB safety cap

  /** Escape untrusted text for HTML body and double/single-quoted attribute contexts. */
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** Escape untrusted text for inline SVG / XML text and attribute contexts. */
  function escXml(value) {
    return esc(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  }

  /** Truncate and coerce to a plain string without NUL bytes. */
  function safeStr(value, maxLen = 500, fallback = '') {
    if (value == null) return fallback;
    const s = String(value).replace(/\u0000/g, '');
    return s.length > maxLen ? s.slice(0, maxLen) : s;
  }

  /** Return a finite number clamped to [min, max], or fallback if invalid/NaN/Infinity. */
  function clampNum(value, min, max, fallback = 0) {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  /** Return a finite integer clamped to [min, max]. */
  function clampInt(value, min, max, fallback = 0) {
    return Math.round(clampNum(value, min, max, fallback));
  }

  /** Clamp percentage to integer 0..100. */
  function clampPct(value, fallback = 0) {
    return clampInt(value, 0, 100, fallback);
  }

  /** Check plain non-null, non-array object. */
  function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  /** Create a prototype-less dictionary when storing untrusted dynamic keys. */
  function safeDict() {
    return Object.create(null);
  }

  /** Return own enumerable keys excluding prototype-pollution vectors. */
  function safeKeys(obj) {
    if (!isPlainObject(obj)) return [];
    return Object.keys(obj).filter((k) => !DANGEROUS_KEYS.has(k));
  }

  /** Shallow copy only allowlisted own keys from src into a fresh plain object. */
  function pickAllowed(src, allowedKeys) {
    const out = {};
    if (!isPlainObject(src)) return out;
    for (let i = 0; i < allowedKeys.length; i++) {
      const k = allowedKeys[i];
      if (!DANGEROUS_KEYS.has(k) && Object.prototype.hasOwnProperty.call(src, k)) {
        out[k] = src[k];
      }
    }
    return out;
  }

  /** Allowlist CSS difficulty badge token. */
  function safeDifficulty(value, fallback = 'INTERMEDIATE') {
    const up = String(value || '').toUpperCase();
    return VALID_DIFFICULTIES.has(up) ? up : fallback;
  }

  /** Allowlist CSS accent token. */
  function safeAccent(value, fallback = 'primary') {
    const low = String(value || '').toLowerCase();
    return VALID_ACCENTS.has(low) ? low : fallback;
  }

  /** Allowlist view name. */
  function safeView(value, fallback = 'dashboard') {
    const v = String(value || '').trim();
    return VALID_VIEWS.has(v) ? v : fallback;
  }

  /** Escape identifier for CSS attribute selector usage. */
  function cssEsc(value) {
    const s = String(value == null ? '' : value);
    if (window.CSS && typeof window.CSS.escape === 'function') {
      return window.CSS.escape(s);
    }
    return s.replace(/["\\\]\[]/g, '\\$&');
  }

  /**
   * Validate a URL before using it in navigation or href/src.
   * Rejects javascript:, vbscript:, data:, file: (for links), and malformed URLs.
   */
  function safeUrl(raw, allowCustomLocal = false) {
    const s = safeStr(raw, 2048, '').trim();
    if (!s) return '';
    if (allowCustomLocal && /^protocol-mastery:\/\/[a-zA-Z0-9._\-\/]+$/.test(s)) {
      return s;
    }
    try {
      const u = new URL(s, window.location.origin === 'null' ? 'https://invalid.local' : window.location.origin);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
      return '';
    } catch (e) {
      return '';
    }
  }

  /** Neutralize any closing </style tag when embedding CSS into standalone HTML exports. */
  function sanitizeStyleText(cssText) {
    return String(cssText || '').replace(/<\s*\/\s*style/gi, '<\\/style');
  }

  /** Return CSPRNG hex string; throws if Web Crypto is unavailable (fail closed for crypto). */
  function cryptoHex(byteLen = 16, allowFallback = false) {
    const len = clampInt(byteLen, 4, 64, 16);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const buf = new Uint8Array(len);
      window.crypto.getRandomValues(buf);
      return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    if (!allowFallback) {
      throw new Error('Secure random generator (crypto.getRandomValues) is unavailable.');
    }
    return Date.now().toString(16) + Math.floor(Math.random() * 0xFFFFFFFF).toString(16).padStart(8, '0');
  }

  /** Constant-time string comparison for equal-length digests/tokens. */
  function constantTimeEqual(a, b) {
    const sa = String(a == null ? '' : a);
    const sb = String(b == null ? '' : b);
    const maxLen = Math.max(sa.length, sb.length);
    let diff = sa.length ^ sb.length;
    for (let i = 0; i < maxLen; i++) {
      diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
    }
    return diff === 0;
  }

  /** Safe deferred Blob download helper (mobile-friendly revocation delay). */
  function downloadBlob(content, mimeType, filename) {
    const safeName = safeStr(filename, 120, 'download.txt').replace(/[^a-zA-Z0-9._-]/g, '-');
    const blob = new Blob([content], { type: mimeType || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      try { URL.revokeObjectURL(url); } catch (e) {}
    }, 1500);
  }

  /** Validate JSON import file size before reading into memory. */
  function validateImportFile(file) {
    if (!file) return { ok: false, reason: 'No file selected.' };
    if (file.size > MAX_IMPORT_BYTES) {
      return { ok: false, reason: 'Backup file exceeds the 5 MB safety limit.' };
    }
    if (file.size === 0) {
      return { ok: false, reason: 'Selected file is empty.' };
    }
    const name = String(file.name || '').toLowerCase();
    const type = String(file.type || '').toLowerCase();
    const looksJson = name.endsWith('.json') || type === 'application/json' || type === 'text/json' || type === '';
    if (!looksJson) {
      return { ok: false, reason: 'Please select a valid .json backup file.' };
    }
    return { ok: true };
  }

  /** Build a sanitized DOM element with safe textContent (prefer over innerHTML). */
  function el(tag, attrs, text) {
    const node = document.createElement(tag);
    if (attrs && isPlainObject(attrs)) {
      safeKeys(attrs).forEach((k) => {
        if (k === 'className') node.className = String(attrs[k]);
        else if (k.startsWith('on')) return; // Never attach inline event attributes
        else node.setAttribute(k, String(attrs[k]));
      });
    }
    if (text != null) node.textContent = String(text);
    return node;
  }

  /** Friendly user-facing error message without leaking raw stack traces. */
  function safeErrorMsg(err, fallback = 'An unexpected error occurred.') {
    if (!err) return fallback;
    const raw = typeof err === 'string' ? err : (err.message || '');
    const cleaned = safeStr(raw, 180, '').replace(/\s+/g, ' ').trim();
    if (!cleaned || /file:\/\/|\/data\/|at\s+\w+\s*\(/i.test(cleaned)) return fallback;
    return cleaned;
  }

  return {
    MAX_IMPORT_BYTES,
    DANGEROUS_KEYS,
    VALID_DIFFICULTIES,
    VALID_ACCENTS,
    VALID_VIEWS,
    esc,
    escXml,
    safeStr,
    clampNum,
    clampInt,
    clampPct,
    isPlainObject,
    safeDict,
    safeKeys,
    pickAllowed,
    safeDifficulty,
    safeAccent,
    safeView,
    cssEsc,
    safeUrl,
    sanitizeStyleText,
    cryptoHex,
    constantTimeEqual,
    downloadBlob,
    validateImportFile,
    el,
    safeErrorMsg
  };
})();
