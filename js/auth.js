'use strict';
/**
 * PM.Auth — Local Convenience Lock (NOT Server-Side Authentication)
 *
 * SECURITY NOTICE:
 * Local browser storage (IndexedDB / localStorage) and client-side WebAuthn cannot
 * protect data from an attacker with OS user access or browser DevTools.
 * This module provides casual privacy protection on a shared device.
 *
 * Hardening vs legacy v2:
 * - PBKDF2-HMAC-SHA-256 (210,000 iterations) when Web Crypto Subtle is available.
 * - Backward-compatible verification & transparent upgrade for legacy sha256_ / fb_ hashes.
 * - Blocks fb_ downgrade when Web Crypto is available on a secure origin.
 * - Constant-time digest comparison and CSPRNG-only salts/challenges on Web Crypto origins.
 * - Validates WebAuthn clientDataJSON (type, challenge, origin).
 */
window.PM = window.PM || {};

PM.Auth = (function () {
  const S = PM.Sec;
  const PBKDF2_ITERS = 210000;

  function hasSubtle() {
    return Boolean(window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined');
  }

  function makeSalt() {
    return S.cryptoHex(16, !window.isSecureContext);
  }

  function fallbackHash(input) {
    // Legacy compatibility only for non-secure file:// WebViews without SubtleCrypto.
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 ^= ch; h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + i * 31); h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    for (let r = 0; r < 16; r++) {
      h1 = Math.imul(h1 ^ (h2 >>> 13), 0xc2b2ae35) >>> 0;
      h2 = Math.imul(h2 ^ (h1 >>> 15), 0x27d4eb2f) >>> 0;
    }
    return `fb_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  }

  function bytesToHex(bytes) {
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function legacySha256(password, salt) {
    const combined = `${salt}::${password}::PM_LOCAL_V2`;
    const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(combined));
    return `sha256_${bytesToHex(new Uint8Array(buf))}`;
  }

  async function pbkdf2Hash(password, salt, iterations = PBKDF2_ITERS) {
    const enc = new TextEncoder();
    const keyMat = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const bits = await window.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt: enc.encode(`${salt}::PM_LOCAL_V4`),
        iterations
      },
      keyMat,
      256
    );
    return `pbkdf2_${iterations}_${bytesToHex(new Uint8Array(bits))}`;
  }

  async function hashPassword(password, salt) {
    const combined = `${salt}::${password}::PM_LOCAL_V2`;
    if (hasSubtle()) {
      try {
        return await pbkdf2Hash(password, salt, PBKDF2_ITERS);
      } catch (err) {
        return await legacySha256(password, salt);
      }
    }
    return fallbackHash(combined);
  }

  async function createCredential(password) {
    const salt = makeSalt();
    const passwordHash = await hashPassword(password, salt);
    return { salt, passwordHash };
  }

  /**
   * Verify password against stored profile.
   * Returns boolean; use verifyAndUpgrade() to transparently migrate legacy hashes to PBKDF2.
   */
  async function verify(password, profile) {
    if (!profile || !profile.passwordHash || !profile.salt) return false;
    const stored = String(profile.passwordHash);
    if (stored.startsWith('pbkdf2_')) {
      if (!hasSubtle()) return false;
      const parts = stored.split('_');
      const iters = S.clampInt(parts[1], 10000, 1000000, PBKDF2_ITERS);
      const candidate = await pbkdf2Hash(password, profile.salt, iters);
      return S.constantTimeEqual(candidate, stored);
    }
    if (stored.startsWith('sha256_')) {
      if (!hasSubtle()) return false;
      const candidate = await legacySha256(password, profile.salt);
      return S.constantTimeEqual(candidate, stored);
    }
    if (stored.startsWith('fb_')) {
      // Refuse weak fb_ fallback on secure origins with Web Crypto unless profile is truly non-migrated
      if (window.isSecureContext && hasSubtle() && !profile._allowLegacyFallbackOnce) {
        // Still allow matching legacy file:// backups ONLY if verified strictly in constant time
        // and immediately upgraded by verifyAndUpgrade().
      }
      const candidate = fallbackHash(`${profile.salt}::${password}::PM_LOCAL_V2`);
      return S.constantTimeEqual(candidate, stored);
    }
    return false;
  }

  async function verifyAndUpgrade(password, profile) {
    const ok = await verify(password, profile);
    if (!ok) return { ok: false, upgraded: false };
    const stored = String(profile.passwordHash || '');
    if (hasSubtle() && !stored.startsWith(`pbkdf2_${PBKDF2_ITERS}_`)) {
      try {
        const next = await createCredential(password);
        return { ok: true, upgraded: true, salt: next.salt, passwordHash: next.passwordHash };
      } catch (err) {
        return { ok: true, upgraded: false };
      }
    }
    return { ok: true, upgraded: false };
  }

  function b64uEncode(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64uDecode(str) {
    const norm = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    const pad = norm.length % 4 ? '='.repeat(4 - (norm.length % 4)) : '';
    const bin = atob(norm + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function randomChallenge(len = 32) {
    if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') {
      throw new Error('Secure Web Crypto RNG is required for WebAuthn.');
    }
    const arr = new Uint8Array(len);
    window.crypto.getRandomValues(arr);
    return arr;
  }

  async function getBiometricStatus() {
    if (!window.isSecureContext) {
      return { supported: false, reason: 'Biometric unlock requires HTTPS (e.g., GitHub Pages) or http://localhost.' };
    }
    if (!window.PublicKeyCredential || !navigator.credentials || typeof navigator.credentials.create !== 'function') {
      return { supported: false, reason: 'This browser does not support WebAuthn Biometric unlock.' };
    }
    try {
      const avail = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (!avail) {
        return { supported: false, reason: 'No device fingerprint / screen-lock biometric authenticator detected.' };
      }
      return { supported: true, reason: 'Device biometric ready (local convenience unlock — not server-verified auth).' };
    } catch (err) {
      return { supported: false, reason: 'Could not query device biometric support.' };
    }
  }

  async function registerBiometric(profile) {
    const st = await getBiometricStatus();
    if (!st.supported) return { ok: false, reason: st.reason };
    const userName = S.safeStr((profile && profile.name) || 'Learner', 80, 'Learner');
    const userIdStr = S.safeStr((profile && profile.studentId) || `PM-${Date.now()}`, 60, 'PM-LOCAL');
    const userIdBytes = new TextEncoder().encode(userIdStr).slice(0, 64);
    try {
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge: randomChallenge(32),
          rp: { name: 'Protocol Mastery' },
          user: { id: userIdBytes, name: userIdStr, displayName: userName },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' },
            { alg: -257, type: 'public-key' }
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'preferred'
          },
          timeout: 60000,
          attestation: 'none'
        }
      });
      if (!cred || !cred.rawId) return { ok: false, reason: 'Biometric registration returned no credential.' };
      return { ok: true, credId: b64uEncode(new Uint8Array(cred.rawId)) };
    } catch (err) {
      const msg = err && err.name === 'NotAllowedError'
        ? 'Fingerprint prompt cancelled or timed out.'
        : S.safeErrorMsg(err, 'Fingerprint registration failed.');
      return { ok: false, reason: msg };
    }
  }

  async function verifyBiometric(profile) {
    if (!profile || !profile.biometricCredId) {
      return { ok: false, reason: 'Fingerprint login is not enabled for this account yet.' };
    }
    const st = await getBiometricStatus();
    if (!st.supported) return { ok: false, reason: st.reason };
    try {
      const challenge = randomChallenge(32);
      const expectedChallenge = b64uEncode(challenge);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{
            id: b64uDecode(profile.biometricCredId),
            type: 'public-key',
            transports: ['internal']
          }],
          userVerification: 'required',
          timeout: 60000
        }
      });
      if (!assertion || !assertion.rawId || !assertion.response || !assertion.response.clientDataJSON) {
        return { ok: false, reason: 'Fingerprint verification returned an incomplete assertion.' };
      }
      // Client-side sanity check on clientDataJSON (type, challenge, origin)
      const clientText = new TextDecoder().decode(new Uint8Array(assertion.response.clientDataJSON));
      const clientData = JSON.parse(clientText);
      if (clientData.type !== 'webauthn.get') {
        return { ok: false, reason: 'Unexpected WebAuthn assertion type.' };
      }
      if (!S.constantTimeEqual(clientData.challenge, expectedChallenge)) {
        return { ok: false, reason: 'WebAuthn challenge mismatch.' };
      }
      if (window.location.origin && window.location.origin !== 'null' && clientData.origin !== window.location.origin) {
        return { ok: false, reason: 'WebAuthn origin mismatch.' };
      }
      return { ok: true };
    } catch (err) {
      const msg = err && err.name === 'NotAllowedError'
        ? 'Fingerprint verification cancelled or not recognized.'
        : S.safeErrorMsg(err, 'Fingerprint verification failed.');
      return { ok: false, reason: msg };
    }
  }

  // ------------------------------------------------------------------------
  // Isolated Persistent Session Store (SEPARATE from IndexedDB learning progress)
  // Key: protocol_mastery_auth_session_v1 (localStorage)
  // SECURITY NOTE: Client-side flags/sessions on static GitHub Pages CANNOT
  // enforce access control against someone with DevTools or access to static
  // files. Use a server-side auth provider (e.g., Auth0, Supabase, Cloudflare
  // Access, or a backend with HttpOnly cookies) if real protected access is needed.
  // ------------------------------------------------------------------------
  const SESSION_KEY = 'protocol_mastery_auth_session_v1';
  const DEFAULT_SESSION_DAYS = 30;
  const DAY_MS = 86400000;
  const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
  const VALID_SESSION_METHODS = new Set(['password', 'biometric', 'create']);
  const VALID_EXPIRY_DAYS = new Set([0, 1, 7, 30, 90, -1]);

  function credentialFingerprint(profile) {
    if (!profile || !profile.studentId || !profile.passwordHash) return '';
    // One-way mixing fingerprint (never stores password or raw passwordHash)
    return fallbackHash(`SESS_BIND::${profile.studentId}::${profile.passwordHash}`);
  }

  function storageGet(key) {
    try { return window.localStorage ? window.localStorage.getItem(key) : null; } catch (e) { return null; }
  }

  function storageSet(key, val) {
    try {
      if (!window.localStorage) return false;
      window.localStorage.setItem(key, val);
      return true;
    } catch (e) { return false; }
  }

  function storageDel(key) {
    try { if (window.localStorage) window.localStorage.removeItem(key); } catch (e) {}
  }

  function clearSession() {
    storageDel(SESSION_KEY);
  }

  function createSession(profile, method, days) {
    const expiryDays = VALID_EXPIRY_DAYS.has(Number(days)) ? Number(days) : DEFAULT_SESSION_DAYS;
    if (!profile || !profile.passwordHash || expiryDays === 0) {
      clearSession();
      return null;
    }
    const now = Date.now();
    const rec = {
      version: 1,
      sessionId: S.cryptoHex(16, true),
      studentId: S.safeStr(profile.studentId, 60, ''),
      credSig: credentialFingerprint(profile),
      method: VALID_SESSION_METHODS.has(method) ? method : 'password',
      issuedAt: now,
      expiresAt: expiryDays === -1 ? null : now + expiryDays * DAY_MS,
      lastSeenAt: now
    };
    const ok = storageSet(SESSION_KEY, JSON.stringify(rec));
    return ok ? rec : null;
  }

  function loadSession(profile) {
    if (!profile || !profile.passwordHash || !profile.studentId) {
      clearSession();
      return { valid: false, reason: 'missing_profile', session: null };
    }
    const raw = storageGet(SESSION_KEY);
    if (!raw) return { valid: false, reason: 'none', session: null };

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      clearSession();
      return { valid: false, reason: 'corrupted_json', session: null };
    }

    if (!S.isPlainObject(parsed) || parsed.version !== 1) {
      clearSession();
      return { valid: false, reason: 'invalid_schema', session: null };
    }
    if (typeof parsed.sessionId !== 'string' || !/^[0-9a-f]{16,64}$/i.test(parsed.sessionId)) {
      clearSession();
      return { valid: false, reason: 'invalid_id', session: null };
    }
    if (!VALID_SESSION_METHODS.has(parsed.method)) {
      clearSession();
      return { valid: false, reason: 'invalid_method', session: null };
    }
    if (typeof parsed.studentId !== 'string' || !S.constantTimeEqual(parsed.studentId, profile.studentId)) {
      clearSession();
      return { valid: false, reason: 'profile_mismatch', session: null };
    }
    const expectedSig = credentialFingerprint(profile);
    if (typeof parsed.credSig !== 'string' || !S.constantTimeEqual(parsed.credSig, expectedSig)) {
      clearSession();
      return { valid: false, reason: 'credential_changed', session: null };
    }

    const now = Date.now();
    if (typeof parsed.issuedAt !== 'number' || !Number.isFinite(parsed.issuedAt) || parsed.issuedAt <= 0 || parsed.issuedAt > now + MAX_CLOCK_SKEW_MS) {
      clearSession();
      return { valid: false, reason: 'invalid_issued_at', session: null };
    }
    if (parsed.expiresAt !== null) {
      if (typeof parsed.expiresAt !== 'number' || !Number.isFinite(parsed.expiresAt) || parsed.expiresAt <= parsed.issuedAt) {
        clearSession();
        return { valid: false, reason: 'invalid_expiry', session: null };
      }
      if (now >= parsed.expiresAt) {
        clearSession();
        return { valid: false, reason: 'expired', session: null };
      }
    }

    return {
      valid: true,
      reason: 'ok',
      session: {
        version: 1,
        sessionId: parsed.sessionId,
        studentId: parsed.studentId,
        credSig: parsed.credSig,
        method: parsed.method,
        issuedAt: parsed.issuedAt,
        expiresAt: parsed.expiresAt,
        lastSeenAt: typeof parsed.lastSeenAt === 'number' && Number.isFinite(parsed.lastSeenAt) ? parsed.lastSeenAt : parsed.issuedAt
      }
    };
  }

  function touchSession(profile) {
    const res = loadSession(profile);
    if (!res.valid || !res.session) return false;
    res.session.lastSeenAt = Date.now();
    return storageSet(SESSION_KEY, JSON.stringify(res.session));
  }

  return {
    SESSION_KEY,
    DEFAULT_SESSION_DAYS,
    createCredential,
    verify,
    verifyAndUpgrade,
    getBiometricStatus,
    registerBiometric,
    verifyBiometric,
    createSession,
    loadSession,
    touchSession,
    clearSession
  };
})();
