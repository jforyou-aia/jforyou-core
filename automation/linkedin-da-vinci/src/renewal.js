'use strict';

/**
 * @fileoverview Cookie renewal flow for the DaVinci LinkedIn session.
 *
 * When the session probe detects that the cookies are no longer valid,
 * the runner must stop, log a renewal request, and stand down. The
 * human operator then opens LinkedIn in a real browser, copies the new
 * `li_at` and `JSESSIONID` from DevTools, and either:
 *   - pastes them as env vars for the next run, or
 *   - calls `vault.set({ li_at, jsessionid, user_agent })` to rotate
 *     the vault file in place.
 *
 * This module implements the second path: a tiny CLI that takes the
 * new values from stdin (or argv), validates them through the same
 * `CredentialVault.#validate`, and rewrites the vault file atomically.
 *
 * It also exposes a `requestRenewal` helper for the runner to emit
 * a clean structured log line on the dedicated `renewal` component.
 */

const { Logger } = require('./logger.js');
const { CredentialVault, looksLikeLiAt, looksLikeJSessionId, looksLikeUserAgent } = require('./vault.js');

/**
 * Emit a renewal request log. Returns the structured payload so
 * callers can also push it to Slack / PagerDuty / Paperclip.
 *
 * @param {object} args
 * @param {Logger} args.logger  optional override
 * @param {string} args.reason  e.g. 'login_redirect', 'no_cookie', 'voyager_401', 'no_logged_in_marker'
 * @param {string} [args.lastUrl]
 * @param {object} [args.creds]  redacted creds snapshot from `vault.redacted()`
 * @param {string} [args.requestedBy]  operator identity
 * @returns {object} payload that was logged (for downstream routing)
 */
function requestRenewal({ logger, reason, lastUrl, creds, requestedBy } = {}) {
  if (!reason) throw new Error('requestRenewal requires a reason');
  const log = logger ?? new Logger({ component: 'renewal' });
  const fingerprint = creds ? {
    li_at: creds.li_at,
    jsessionid: creds.jsessionid,
  } : undefined;
  log.requestRenewal({ reason, lastUrl, fingerprint, requestedBy });
  return {
    event: 'session.renewal_requested',
    reason,
    last_url: lastUrl,
    li_at_fp: fingerprint ? log.redactForLog?.(fingerprint.li_at) ?? mask(fingerprint.li_at) : undefined,
    jsessionid_fp: fingerprint ? log.redactForLog?.(fingerprint.jsessionid) ?? mask(fingerprint.jsessionid) : undefined,
    requested_by: requestedBy ?? null,
  };
}

function mask(value) {
  if (!value) return null;
  if (value.length <= 4) return '****';
  return `${value.slice(0, 2)}${'*'.repeat(Math.max(4, value.length - 4))}${value.slice(-2)}`;
}

/**
 * Interactive / scripted renewal entry point. Reads new credentials
 * from CLI args, env, or stdin (one value per line) and writes them
 * to the vault.
 *
 * Usage:
 *   node bin/renew-vault.js --li-at <value> --jsessionid <value> --user-agent <value>
 *   # or:
 *   DA_VINCI_NEW_LI_AT=... DA_VINCI_NEW_JSESSIONID=... DA_VINCI_NEW_USER_AGENT=... node bin/renew-vault.js
 *
 * Exit codes:
 *   0 — success
 *   1 — invalid input
 *   2 — vault write failed
 */
function runRenewCli(argv = process.argv.slice(2), env = process.env) {
  const log = new Logger({ component: 'renewal' });
  const args = parseArgs(argv);
  const liAt = args['li-at'] ?? env.DA_VINCI_NEW_LI_AT;
  const jsession = args.jsessionid ?? env.DA_VINCI_NEW_JSESSIONID;
  const ua = args['user-agent'] ?? env.DA_VINCI_NEW_USER_AGENT;

  if (!liAt || !jsession || !ua) {
    log.error('renewal.invalid_input', {
      hint: 'Pass --li-at, --jsessionid, --user-agent (or set DA_VINCI_NEW_* env vars).',
    });
    return 1;
  }

  if (!looksLikeLiAt(liAt) || !looksLikeJSessionId(jsession) || !looksLikeUserAgent(ua)) {
    log.error('renewal.validation_failed', {
      li_at_ok: looksLikeLiAt(liAt),
      jsessionid_ok: looksLikeJSessionId(jsession),
      user_agent_ok: looksLikeUserAgent(ua),
    });
    return 1;
  }

  try {
    const vault = new CredentialVault({ logger: log.child('vault') });
    vault.set({ li_at: liAt, jsessionid: jsession, user_agent: ua });
    log.info('renewal.completed', { redacted_li_at: mask(liAt), redacted_jsessionid: mask(jsession) });
    return 0;
  } catch (err) {
    log.error('renewal.vault_write_failed', { error: err.message });
    return 2;
  }
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      out[key] = true;
    } else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

module.exports = {
  requestRenewal,
  runRenewCli,
  mask,
};
