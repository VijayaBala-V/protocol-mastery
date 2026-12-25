#!/usr/bin/env node
'use strict';
/**
 * Non-destructive automated unit tests for PM.Auth persistent session lifecycle.
 * Uses an in-memory localStorage mock — NEVER touches real browser/IndexedDB data.
 * Run: node scripts/test_auth_session.js
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const store = new Map();

const sandbox = {
  console,
  Date,
  Math,
  JSON,
  Set,
  Map,
  Array,
  Object,
  Number,
  String,
  Boolean,
  RegExp,
  Error,
  Uint8Array,
  TextEncoder,
  TextDecoder,
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  URL,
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
['js/namespace.js', 'js/security.js', 'js/auth.js'].forEach((rel) => {
  vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), ctx, { filename: rel });
});

const Auth = sandbox.PM.Auth;
const KEY = Auth.SESSION_KEY;

const profile = {
  name: 'Test Engineer',
  studentId: 'PM-STU-2026-ABCDEF',
  passwordHash: 'pbkdf2_210000_00112233445566778899aabbccddeeff',
  salt: 'aabbccddeeff0011'
};

// 1. First visit -> no session
assert.equal(Auth.loadSession(profile).valid, false);
assert.equal(Auth.loadSession(profile).reason, 'none');

// 2. Default 30-day session creation
const s = Auth.createSession(profile, 'password', 30);
assert.ok(s && s.expiresAt > s.issuedAt);
assert.equal(Math.round((s.expiresAt - s.issuedAt) / 86400000), 30);
assert.equal(Auth.loadSession(profile).valid, true);
assert.ok(!store.get(KEY).includes(profile.passwordHash), 'passwordHash must never be stored in session');

// 3. Simulated refresh/reopen -> session restores
assert.equal(Auth.touchSession(profile), true);
assert.equal(Auth.loadSession(profile).valid, true);

// 4. Logout clears only session key
Auth.clearSession();
assert.equal(store.has(KEY), false);
assert.equal(Auth.loadSession(profile).valid, false);

// 5. Expired session auto-clears and fails closed
const expRec = Auth.createSession(profile, 'password', 1);
expRec.issuedAt = Date.now() - 2 * 86400000;
expRec.expiresAt = Date.now() - 1000;
store.set(KEY, JSON.stringify(expRec));
const expRes = Auth.loadSession(profile);
assert.equal(expRes.valid, false);
assert.equal(expRes.reason, 'expired');
assert.equal(store.has(KEY), false);

// 6. Corrupted JSON auto-clears
store.set(KEY, '{bad-json');
const badRes = Auth.loadSession(profile);
assert.equal(badRes.valid, false);
assert.equal(badRes.reason, 'corrupted_json');
assert.equal(store.has(KEY), false);

// 7. Password change / credential mismatch invalidates session
Auth.createSession(profile, 'password', 30);
const changedProfile = Object.assign({}, profile, { passwordHash: 'pbkdf2_210000_ffeeddccbbaa' });
const credRes = Auth.loadSession(changedProfile);
assert.equal(credRes.valid, false);
assert.equal(credRes.reason, 'credential_changed');
assert.equal(store.has(KEY), false);

// 8. Invalid schema / future issuedAt auto-clears
store.set(KEY, JSON.stringify({ version: 1, sessionId: '0123456789abcdef', studentId: profile.studentId, credSig: 'x', method: 'password', issuedAt: Date.now() + 99999999, expiresAt: Date.now() + 199999999 }));
assert.equal(Auth.loadSession(profile).valid, false);

// 9. Explicit "ask every launch" (days=0) clears session
Auth.createSession(profile, 'password', 30);
assert.equal(Auth.createSession(profile, 'password', 0), null);
assert.equal(store.has(KEY), false);

console.log('ALL 9 PERSISTENT AUTH SESSION TESTS PASSED');
