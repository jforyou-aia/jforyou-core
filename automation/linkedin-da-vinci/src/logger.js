'use strict';

/**
 * @fileoverview Structured logger for the DaVinci LinkedIn automation.
 *
 * Design constraints:
 *   - JSON-line output so n8n, Loki, and grep all play nice.
 *   - Never logs cookie values, full `li_at`, full `JSESSIONID`, or raw
 *     `user_agent` strings. The vault module is responsible for redacting
 *     those before they reach this logger.
 *   - One event = one line. Multi-line is forbidden in our log streams.
 *   - Each log line is tagged with the component (`vault`, `session`,
 *     `runner`, `renewal`, etc.) so we can grep without parsing JSON.
 *
 * Log directory: resolved from DA_VINCI_LOG_DIR (default ./logs).
 * The runner creates the directory if missing. The logger itself is
 * pure and never touches the filesystem unless `logToFile` is true.
 */

const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const LEVELS = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
});

const LEVEL_NAMES = Object.keys(LEVELS);

function resolveLogLevel(raw) {
  if (!raw) return LEVELS.info;
  const key = String(raw).trim().toLowerCase();
  return LEVELS[key] ?? LEVELS.info;
}

function redactCookie(cookieName, value) {
  if (!value) return '<empty>';
  if (value.length <= 4) return '****';
  // Keep first 2 and last 2 characters; mask the rest. Same scheme we
  // use in renewal-request tickets so the operator can still recognize
  // the right session in a long list.
  return `${value.slice(0, 2)}${'*'.repeat(Math.max(4, value.length - 4))}${value.slice(-2)}`;
}

class Logger {
  /**
   * @param {object} [opts]
   * @param {string} [opts.component='app'] tag attached to every event
   * @param {string} [opts.logDir] directory for log file output
   * @param {string} [opts.level] 'debug' | 'info' | 'warn' | 'error'
   * @param {boolean} [opts.logToFile=true] write to ${logDir}/${component}.log
   * @param {string} [opts.logToStdout=true] mirror to stdout
   * @param {string} [opts.runId] optional run correlation id
   */
  constructor(opts = {}) {
    this.component = opts.component || 'app';
    this.level = resolveLogLevel(opts.level ?? process.env.DA_VINCI_LOG_LEVEL);
    this.logDir = opts.logDir ?? process.env.DA_VINCI_LOG_DIR ?? './logs';
    this.logToFile = opts.logToFile !== false;
    this.logToStdout = opts.logToStdout !== false;
    this.runId = opts.runId ?? process.env.DA_VINCI_RUN_ID ?? this.#generateRunId();
    this.t0 = performance.now();

    if (this.logToFile) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  #generateRunId() {
    // 8 hex chars is enough for in-day correlation. Avoids leaking PID info.
    return Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
  }

  #shouldLog(level) {
    return LEVELS[level] >= this.level;
  }

  #serialize(level, event, fields = {}) {
    // Strip forbidden keys defensively. The vault layer should never
    // pass `li_at` / `JSESSIONID` / full `user_agent`, but if it does,
    // we still won't ship them to disk.
    const safe = {};
    for (const [k, v] of Object.entries(fields)) {
      if (v === undefined) continue;
      if (k === 'li_at' || k === 'JSESSIONID' || k === 'user_agent' || k === 'password') {
        safe[k] = '[redacted]';
        continue;
      }
      safe[k] = v;
    }

    return JSON.stringify({
      ts: new Date().toISOString(),
      level,
      component: this.component,
      run_id: this.runId,
      event,
      ...safe,
    });
  }

  #emit(level, event, fields) {
    if (!this.#shouldLog(level)) return;
    const line = this.#serialize(level, event, fields);
    if (this.logToStdout) {
      const stream = level === 'error' || level === 'warn' ? process.stderr : process.stdout;
      stream.write(line + '\n');
    }
    if (this.logToFile) {
      const file = path.join(this.logDir, `${this.component}.log`);
      fs.appendFile(file, line + '\n', (err) => {
        if (err) {
          // We can't log this back through the logger; fall through to stderr.
          process.stderr.write(`[logger] failed to append to ${file}: ${err.message}\n`);
        }
      });
    }
  }

  debug(event, fields) { this.#emit('debug', event, fields); }
  info(event, fields) { this.#emit('info', event, fields); }
  warn(event, fields) { this.#emit('warn', event, fields); }
  error(event, fields) { this.#emit('error', event, fields); }

  /**
   * Specialized helper for session-renewal events. Always redacts the
   * cookie values to a short fingerprint so operators can correlate
   * the renewal request to the right session without leaking secrets.
   *
   * @param {object} details
   * @param {string} details.reason e.g. 'cookie_expired', 'redirected_to_login'
   * @param {string} [details.lastUrl] where we were when we noticed
   * @param {object} [details.fingerprint] { li_at: '...', jsessionid: '...' }
   * @param {string} [details.requestedBy] operator identity, optional
   */
  requestRenewal({ reason, lastUrl, fingerprint, requestedBy } = {}) {
    if (!reason) throw new Error('requestRenewal requires a reason');
    this.warn('session.renewal_requested', {
      reason,
      last_url: lastUrl,
      li_at_fp: fingerprint?.li_at ? redactCookie('li_at', fingerprint.li_at) : undefined,
      jsessionid_fp: fingerprint?.jsessionid ? redactCookie('JSESSIONID', fingerprint.jsessionid) : undefined,
      requested_by: requestedBy,
      elapsed_ms: Math.round(performance.now() - this.t0),
    });
  }

  child(component) {
    return new Logger({
      component,
      logDir: this.logDir,
      level: LEVEL_NAMES.find((n) => LEVELS[n] === this.level),
      logToFile: this.logToFile,
      logToStdout: this.logToStdout,
      runId: this.runId,
    });
  }
}

module.exports = {
  Logger,
  redactCookie,
  LEVELS,
};
