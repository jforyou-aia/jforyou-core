'use strict';

/**
 * @fileoverview Session health probe.
 *
 * Detects whether the DaVinci LinkedIn session is still valid by
 * running a small sequence of checks. The probe is intentionally
 * non-destructive: it never types into the page, never sends DMs,
 * never navigates beyond the welcome / feed view. It only reads the
 * current page state and any error responses.
 *
 * Triggers a renewal request when ANY of the following is true:
 *   1. The browser was redirected to a login / checkpoint URL.
 *   2. The current URL is on `linkedin.com` but no `li_at` cookie
 *      is present.
 *   3. A navigation ended with a known 401 / 403 response from the
 *      voyager or feed API endpoints.
 *   4. The welcome page DOM no longer contains a logged-in selector
 *      (the nav bar, the `feed` module attribute, or a user avatar).
 *
 * All checks are passive. None of them simulate clicks or scroll.
 */

const { Logger } = require('./logger.js');

const LOGIN_URL_PATTERNS = [
  /^https?:\/\/(www\.)?linkedin\.com\/login\b/i,
  /^https?:\/\/(www\.)?linkedin\.com\/checkpoint\//i,
  /^https?:\/\/(www\.)?linkedin\.com\/authwall/i,
  /^https?:\/\/(www\.)?linkedin\.com\/uas\/authenticate\b/i,
];

const FEED_SELECTORS = [
  'nav.global-nav',
  '[data-test-global-nav]',
  'div.feed-container-theme',
  'div.application-outlet',
];

const PROBE_PATH = '/feed/';

class SessionProbe {
  /**
   * @param {object} opts
   * @param {import('playwright').Page | import('puppeteer').Page} opts.page
   * @param {Logger} [opts.logger]
   * @param {object} [opts.cookieJar] exposed cookie reader (optional)
   */
  constructor({ page, logger, cookieJar }) {
    if (!page) throw new Error('SessionProbe requires a Playwright/Puppeteer page');
    this.page = page;
    this.logger = logger ?? new Logger({ component: 'session' });
    this.cookieJar = cookieJar;
  }

  /**
   * Run the full probe. Returns one of:
   *   { status: 'healthy',  evidence: {...} }
   *   { status: 'expired',  reason: 'login_redirect' | 'no_cookie' | 'voyager_401' | 'no_logged_in_marker', evidence: {...} }
   */
  async run() {
    const evidence = {};
    let url = '';
    try {
      url = this.page.url();
      evidence.url = url;
    } catch (err) {
      this.logger.error('session.url_read_failed', { error: err.message });
      return { status: 'expired', reason: 'no_page', evidence };
    }

    // 1. Login URL?
    for (const pattern of LOGIN_URL_PATTERNS) {
      if (pattern.test(url)) {
        return this.#expired('login_redirect', { ...evidence, matched_pattern: pattern.toString() });
      }
    }

    // 2. li_at cookie present?
    try {
      const cookies = this.cookieJar ? await this.cookieJar() : await this.page.context().cookies();
      const liAt = cookies.find((c) => c.name === 'li_at' && /\.linkedin\.com$/.test(c.domain || ''));
      evidence.cookie_count = cookies.length;
      evidence.li_at_present = Boolean(liAt);
      if (!liAt) {
        return this.#expired('no_cookie', evidence);
      }
    } catch (err) {
      this.logger.warn('session.cookie_read_failed', { error: err.message });
      // Fall through to DOM check before declaring expired.
    }

    // 3. DOM marker for logged-in shell. This catches the case where
    // LinkedIn serves a "session expired" interstitial that still
    // has the cookie but no logged-in DOM.
    if (/\/feed\/?$/.test(new URL(url).pathname) || await this.#feedLoadedRecently()) {
      const domHealthy = await this.#feedDomHealthy();
      evidence.dom_healthy = domHealthy;
      if (!domHealthy) {
        return this.#expired('no_logged_in_marker', evidence);
      }
    }

    this.logger.debug('session.probe_ok', evidence);
    return { status: 'healthy', evidence };
  }

  async #feedLoadedRecently() {
    // Best-effort: if we just navigated, give the SPA a moment to render.
    return false;
  }

  async #feedDomHealthy() {
    for (const sel of FEED_SELECTORS) {
      try {
        const el = await this.page.$(sel);
        if (el) return true;
      } catch {
        // Ignore selector errors; we'll keep trying.
      }
    }
    return false;
  }

  /**
   * Watches network responses for the duration of `action()`. If any
   * voyager / feed endpoint returns 401 or 403, the action is treated
   * as having run against an expired session. Use this to wrap risky
   * navigation calls so the runner can react.
   *
   * @template T
   * @param {() => Promise<T>} action
   * @returns {Promise<{ result?: T, expiredResponse?: { url: string, status: number }, error?: Error }>}
   */
  async watch(action) {
    const page = this.page;
    let expiredResponse = null;

    const onResponse = (response) => {
      try {
        const status = response.status();
        if (status !== 401 && status !== 403) return;
        const url = response.url();
        if (!/linkedin\.com\/(voyager|li\/track|api)/.test(url)) return;
        expiredResponse = { url, status };
      } catch {
        // Swallow: defensive only.
      }
    };

    let onAttached = null;
    if (typeof page.on === 'function') {
      page.on('response', onResponse);
      onAttached = () => page.off('response', onResponse);
    }

    try {
      const result = await action();
      if (expiredResponse) {
        return { expiredResponse };
      }
      return { result };
    } catch (err) {
      return { error: err, expiredResponse };
    } finally {
      if (onAttached) onAttached();
    }
  }

  #expired(reason, evidence) {
    this.logger.warn('session.expired', { reason, ...evidence });
    return { status: 'expired', reason, evidence };
  }
}

module.exports = {
  SessionProbe,
  FEED_SELECTORS,
  PROBE_PATH,
  LOGIN_URL_PATTERNS,
};
