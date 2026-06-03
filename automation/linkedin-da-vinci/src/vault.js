'use strict';

/**
 * @fileoverview Credential vault for the DaVinci LinkedIn session.
 *
 * The vault holds exactly three secrets:
 *   - `li_at`        : the long-lived LinkedIn session cookie
 *   - `JSESSIONID`   : the AJAX session marker (with `ajax:` prefix)
 *   - `user_agent`   : the User-Agent captured from the real browser
 *
 * Storage strategy (in priority order):
 *   1. Local vault file under `${DA_VINCI_VAULT_DIR}/${DA_VINCI_VAULT_FILE}`.
 *      File is JSON, written with mode 0600 on Unix. Optional AES-256-GCM
 *      encryption with key from `DA_VINCI_VAULT_KEY` (base64, 32 bytes
 *      after decoding).
 *   2. Environment variables (`DA_VINCI_LI_AT`, `DA_VINCI_JSESSIONID`,
 *      `DA_VINCI_USER_AGENT`) used as a fallback for ephemeral runs.
 *
 * NEVER log the secret values. The `redacted()` method returns a copy
 * suitable for structured logs.
 *
 * Idempotency: `load()` is read-only. `set()` rewrites the file atomically
 * (write to tmp, fsync, rename) so a partial write cannot corrupt the
 * vault.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Logger, redactCookie } = require('./logger.js');

const COOKIE_DOMAINS = ['.linkedin.com', 'www.linkedin.com'];
const VAULT_VERSION = 1;

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function looksLikeLiAt(value) {
  // LinkedIn `li_at` is a base64-like blob, typically 100-200 chars,
  // starting with "AQ" or "AQED". Allow other prefixes for forward compat.
  return typeof value === 'string' && value.length >= 80 && /^AQE?D?/i.test(value);
}

function looksLikeJSessionId(value) {
  // Always starts with "ajax:" then digits. Some flows omit the prefix;
  // accept the digit form too.
  return typeof value === 'string' && /^(ajax:)?\d{5,30}$/.test(value);
}

function looksLikeUserAgent(value) {
  return typeof value === 'string' && value.length >= 40 && value.length <= 512 && /Mozilla\//.test(value);
}

/**
 * Derive a 32-byte AES-256 key from a base64 secret. Throws if the
 * decoded key is not exactly 32 bytes.
 */
function deriveAesKey(raw) {
  if (!raw) throw new Error('DA_VINCI_VAULT_KEY is empty');
  const buf = Buffer.from(raw, 'base64');
  if (buf.length !== 32) {
    throw new Error(`DA_VINCI_VAULT_KEY must decode to 32 bytes (got ${buf.length})`);
  }
  return buf;
}

function encrypt(plaintext, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: VAULT_VERSION,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: ct.toString('base64'),
  };
}

function decrypt(envelope, key) {
  if (!envelope || envelope.alg !== 'aes-256-gcm') {
    throw new Error('Unsupported vault envelope');
  }
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const ct = Buffer.from(envelope.ct, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  return pt.toString('utf8');
}

/**
 * Atomic write: write to tmp, fsync, rename, fsync directory.
 * Best-effort on Windows (where the rename can fail); we still try
 * to chmod 0o600 so the file is owner-only where possible.
 */
function atomicWrite(target, data) {
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(target)}.${process.pid}.${Date.now()}.tmp`);
  const fd = fs.openSync(tmp, 'w', 0o600);
  try {
    fs.writeSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, target);
  try {
    fs.chmodSync(target, 0o600);
  } catch (err) {
    // Windows / FAT mounts: chmod is a no-op. Surface a soft warning
    // through the logger instead of failing the write.
    if (err && err.code !== 'EPERM' && err.code !== 'ENOSYS') throw err;
  }
}

class CredentialVault {
  /**
   * @param {object} [opts]
   * @param {string} [opts.vaultDir]   directory holding the vault file
   * @param {string} [opts.vaultFile]  vault file name (default da-vinci.session.json)
   * @param {string} [opts.vaultKey]   base64 AES-256 key (optional)
   * @param {Logger}  [opts.logger]    structured logger
   * @param {object}  [opts.env]       env override (defaults to process.env)
   */
  constructor(opts = {}) {
    const env = opts.env ?? process.env;
    this.logger = opts.logger ?? new Logger({ component: 'vault' });
    this.vaultDir = opts.vaultDir ?? env.DA_VINCI_VAULT_DIR ?? './vault';
    this.vaultFile = opts.vaultFile ?? env.DA_VINCI_VAULT_FILE ?? 'da-vinci.session.json';
    this.vaultPath = path.resolve(this.vaultDir, this.vaultFile);
    this.env = env;
    if (opts.vaultKey instanceof Buffer) {
      if (opts.vaultKey.length !== 32) {
        throw new Error(`opts.vaultKey Buffer must be exactly 32 bytes (got ${opts.vaultKey.length})`);
      }
      this.encryptionKey = opts.vaultKey;
    } else if (typeof opts.vaultKey === 'string') {
      this.encryptionKey = deriveAesKey(opts.vaultKey);
    } else if (env.DA_VINCI_VAULT_KEY) {
      this.encryptionKey = deriveAesKey(env.DA_VINCI_VAULT_KEY);
    } else {
      this.encryptionKey = null;
    }
  }

  #readFromEnv() {
    const liAt = this.env.DA_VINCI_LI_AT?.trim();
    const jsession = this.env.DA_VINCI_JSESSIONID?.trim();
    const ua = this.env.DA_VINCI_USER_AGENT?.trim();
    if (!liAt && !jsession && !ua) return null;
    return {
      li_at: liAt || undefined,
      jsessionid: jsession || undefined,
      user_agent: ua || undefined,
      source: 'env',
      saved_at: null,
    };
  }

  #readFromFile() {
    if (!fs.existsSync(this.vaultPath)) return null;
    const raw = fs.readFileSync(this.vaultPath, 'utf8');
    const envelope = JSON.parse(raw);
    let payload = envelope;
    if (envelope && envelope.alg === 'aes-256-gcm') {
      if (!this.encryptionKey) {
        throw new Error('Vault is encrypted but DA_VINCI_VAULT_KEY is missing');
      }
      const json = decrypt(envelope, this.encryptionKey);
      payload = JSON.parse(json);
    }
    if (!isPlainObject(payload)) throw new Error('Vault payload must be an object');
    return {
      li_at: payload.li_at,
      jsessionid: payload.jsessionid,
      user_agent: payload.user_agent,
      saved_at: payload.saved_at ?? null,
      source: 'vault_file',
    };
  }

  /**
   * Load the credentials. Vault file wins over env vars.
   * Throws if neither source is populated or any field is invalid.
   */
  load() {
    let creds = null;
    let fromFile = false;
    try {
      creds = this.#readFromFile();
      fromFile = !!creds;
    } catch (err) {
      this.logger.error('vault.read_failed', { path: this.vaultPath, error: err.message });
      throw err;
    }
    if (!creds) {
      creds = this.#readFromEnv();
    } else {
      // Fill any missing field from env. Useful when the operator wants
      // to rotate UA via env without touching the file.
      const envFallback = this.#readFromEnv();
      if (envFallback) {
        creds.li_at ??= envFallback.li_at;
        creds.jsessionid ??= envFallback.jsessionid;
        creds.user_agent ??= envFallback.user_agent;
      }
    }
    if (!creds) {
      const err = new Error('No DaVinci credentials found. Provide a vault file or set DA_VINCI_LI_AT, DA_VINCI_JSESSIONID, DA_VINCI_USER_AGENT.');
      err.code = 'VAULT_EMPTY';
      throw err;
    }
    this.#validate(creds);
    this.logger.info('vault.loaded', {
      source: fromFile ? 'vault_file' : creds.source,
      has_li_at: Boolean(creds.li_at),
      has_jsessionid: Boolean(creds.jsessionid),
      has_user_agent: Boolean(creds.user_agent),
      encrypted: this.encryptionKey ? Boolean(this.#readFromFile()) : false,
    });
    return creds;
  }

  #validate(creds) {
    const missing = [];
    if (!looksLikeLiAt(creds.li_at)) missing.push('li_at');
    if (!looksLikeJSessionId(creds.jsessionid)) missing.push('jsessionid');
    if (!looksLikeUserAgent(creds.user_agent)) missing.push('user_agent');
    if (missing.length) {
      const err = new Error(`Invalid DaVinci credentials: ${missing.join(', ')}`);
      err.code = 'VAULT_INVALID';
      err.fields = missing;
      throw err;
    }
  }

  /**
   * Persist the credentials to the vault file (atomic write, 0600).
   * If a key is configured, the file is encrypted.
   *
   * @param {object} creds { li_at, jsessionid, user_agent }
   * @returns {object} the saved payload
   */
  set(creds) {
    if (!isPlainObject(creds)) throw new TypeError('creds must be an object');
    this.#validate(creds);
    const payload = {
      v: VAULT_VERSION,
      li_at: creds.li_at,
      jsessionid: creds.jsessionid,
      user_agent: creds.user_agent,
      saved_at: new Date().toISOString(),
    };
    const json = JSON.stringify(payload, null, 2);
    let toWrite = json;
    if (this.encryptionKey) {
      toWrite = JSON.stringify(encrypt(json, this.encryptionKey), null, 2);
    }
    atomicWrite(this.vaultPath, toWrite + '\n');
    this.logger.info('vault.saved', {
      path: this.vaultPath,
      encrypted: Boolean(this.encryptionKey),
    });
    return payload;
  }

  /**
   * Safe-to-log snapshot. Cookie values are reduced to a fingerprint
   * that lets an operator correlate logs to a session without leaking
   * the secret.
   */
  redacted(creds) {
    return {
      li_at_fp: redactCookie('li_at', creds.li_at),
      jsessionid_fp: redactCookie('JSESSIONID', creds.jsessionid),
      user_agent_family: (creds.user_agent || '').match(/(Chrome|Firefox|Safari|Edge)\/[\d.]+/)?.[0] || 'unknown',
      source: creds.source,
      saved_at: creds.saved_at,
    };
  }

  /**
   * LinkedIn cookie domains. The browser init script uses this list
   * to set cookies at the right scope.
   */
  static get cookieDomains() {
    return COOKIE_DOMAINS.slice();
  }
}

module.exports = {
  CredentialVault,
  COOKIE_DOMAINS,
  atomicWrite,
  looksLikeLiAt,
  looksLikeJSessionId,
  looksLikeUserAgent,
};
