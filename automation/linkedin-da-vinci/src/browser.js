'use strict';

/**
 * @fileoverview Browser session bootstrap for the DaVinci LinkedIn
 * automation. Detects whether the project ships with `playwright` or
 * `puppeteer` and uses whichever is installed. Inherits the session
 * cookies from the vault and applies the captured User-Agent so the
 * browser fingerprint matches what LinkedIn saw the last time the
 * human logged in.
 *
 * Design choices:
 *   - Cookies are set BEFORE the first navigation. This avoids the
 *     "first request without auth" tell that LinkedIn's automation
 *     heuristics key on.
 *   - User-Agent is applied at `launch()` time, not later. Both
 *     Playwright and Puppeteer support this; we set it on the
 *     browser context's extraHTTPHeaders / launch options.
 *   - `humanDelay` adds a configurable random pause so the
 *     automation's cadence matches a human operator.
 *   - The returned object exposes `probe`, `renew`, and `close`
 *     methods so the runner can compose without reaching into
 *     internals.
 *
 * No automation in this module actually clicks anything. The script
 * is responsible for the "born logged in" state only.
 */

const { Logger } = require('./logger.js');
const { CredentialVault, COOKIE_DOMAINS } = require('./vault.js');
const { SessionProbe, PROBE_PATH } = require('./session-probe.js');
const { requestRenewal } = require('./renewal.js');

const SECURE_COOKIE = true;
const HTTP_ONLY_COOKIE = true;
const SAME_SITE_LAX = 'Lax';

function pickDriver() {
  try {
    require.resolve('playwright');
    return 'playwright';
  } catch {
    /* try next */
  }
  try {
    require.resolve('puppeteer');
    return 'puppeteer';
  } catch {
    /* try next */
  }
  throw new Error('Neither playwright nor puppeteer is installed. `npm i playwright` or `npm i puppeteer` to enable the browser bootstrap.');
}

function randomDelay(min, max) {
  const lo = Math.max(0, Number.isFinite(min) ? min : 0);
  const hi = Math.max(lo, Number.isFinite(max) ? max : lo);
  return new Promise((resolve) => setTimeout(resolve, lo + Math.random() * (hi - lo)));
}

/**
 * Build the cookie descriptors. LinkedIn cookies are set on both
 * `www.linkedin.com` and the apex `.linkedin.com`; we mirror the
 * original request's behavior by setting them on both scopes.
 */
function buildCookieDescriptors(creds) {
  const expires = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30; // 30 days
  const domains = COOKIE_DOMAINS;
  const out = [];
  for (const domain of domains) {
    out.push({
      name: 'li_at',
      value: creds.li_at,
      domain,
      path: '/',
      expires,
      httpOnly: HTTP_ONLY_COOKIE,
      secure: SECURE_COOKIE,
      sameSite: SAME_SITE_LAX,
    });
    out.push({
      name: 'JSESSIONID',
      value: creds.jsessionid,
      domain,
      path: '/',
      expires,
      httpOnly: HTTP_ONLY_COOKIE,
      secure: SECURE_COOKIE,
      sameSite: SAME_SITE_LAX,
    });
  }
  return out;
}

/**
 * Apply the cookies to a browser context. Works for both Playwright
 * (`BrowserContext.addCookies`) and Puppeteer (`Browser.setCookie`).
 */
async function applyCookies(context, cookies, driver) {
  if (driver === 'playwright') {
    await context.addCookies(cookies);
    return;
  }
  // Puppeteer: setCookie takes a single cookie or array.
  await Promise.all(
    cookies.map((cookie) => context.setCookie({
      name: cookie.name,
      value: cookie.value,
      domain: cookie.domain,
      path: cookie.path,
      expires: cookie.expires,
      httpOnly: cookie.httpOnly,
      secure: cookie.secure,
      sameSite: cookie.sameSite,
    })),
  );
}

async function launchPlaywright({ headless, userAgent, browserPath, locale, logger }) {
  const { chromium } = require('playwright');
  logger.info('browser.launch', { driver: 'playwright', headless, ua_family: uaFamily(userAgent) });
  const launchOpts = {
    headless: Boolean(headless),
    args: [
      '--disable-blink-features=AutomationControlled',
      '--no-sandbox',
      '--disable-dev-shm-usage',
    ],
  };
  if (browserPath) launchOpts.executablePath = browserPath;
  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    userAgent,
    locale: locale || 'en-US',
    viewport: { width: 1366, height: 768 },
    timezoneId: 'America/Sao_Paulo',
  });
  return { browser, context, kind: 'playwright' };
}

async function launchPuppeteer({ headless, userAgent, browserPath, locale, logger }) {
  const puppeteer = require('puppeteer');
  logger.info('browser.launch', { driver: 'puppeteer', headless, ua_family: uaFamily(userAgent) });
  const launchOpts = {
    headless: headless ? 'new' : false,
    args: [
      '--disable-blink-features=AutomationControlled',
      '--no-sandbox',
      '--disable-dev-shm-usage',
    ],
  };
  if (browserPath) launchOpts.executablePath = browserPath;
  const browser = await puppeteer.launch(launchOpts);
  const context = browser.defaultBrowserContext();
  await context.overridePermissions('https://www.linkedin.com', []);
  // Puppeteer takes userAgent at the page level (next newPage call),
  // not at context level. We pass it to the page factory below.
  return { browser, context, kind: 'puppeteer', userAgent, locale };
}

function uaFamily(ua) {
  if (!ua) return 'unknown';
  return ua.match(/(Chrome|Firefox|Safari|Edge)\/[\d.]+/)?.[0] || 'unknown';
}

/**
 * Build a "born logged in" page.
 *
 * @param {object} [opts]
 * @param {string} [opts.driver]  force 'playwright' or 'puppeteer'
 * @param {boolean} [opts.headless]  default true
 * @param {string} [opts.userAgent]  override UA (otherwise from vault)
 * @param {string} [opts.browserPath]  explicit chromium path
 * @param {string} [opts.locale]  default 'en-US'
 * @param {number} [opts.humanDelayMs]  random delay between actions
 * @param {object} [opts.vault]  CredentialVault override (for tests)
 * @param {Logger} [opts.logger]
 * @returns {Promise<{
 *   driver: string,
 *   browser: any,
 *   context: any,
 *   page: any,
 *   probe: SessionProbe,
 *   renew: Function,
 *   close: Function,
 * }>}
 */
async function boot({ driver, headless, userAgent, browserPath, locale, humanDelayMs, vault, logger } = {}) {
  const log = logger ?? new Logger({ component: 'runner' });
  const detected = driver ?? pickDriver();
  const isHeadless = headless ?? (process.env.DA_VINCI_HEADLESS !== '0');
  const ua = userAgent ?? process.env.DA_VINCI_USER_AGENT;
  const path0 = browserPath ?? process.env.DA_VINCI_BROWSER_PATH;
  const loc = locale ?? process.env.DA_VINCI_LOCALE ?? 'en-US';
  const delay = Number.isFinite(humanDelayMs) ? humanDelayMs : Number(process.env.DA_VINCI_HUMAN_DELAY_MS) || 0;

  const credsVault = vault ?? new CredentialVault({ logger: log.child('vault') });
  const creds = credsVault.load();
  const userAgentFinal = ua || creds.user_agent;
  if (!userAgentFinal) {
    throw new Error('No User-Agent available. Set DA_VINCI_USER_AGENT or store one in the vault.');
  }

  const cookies = buildCookieDescriptors(creds);
  let browser, context, page, kind;

  if (detected === 'playwright') {
    const launch = await launchPlaywright({ headless: isHeadless, userAgent: userAgentFinal, browserPath: path0, locale: loc, logger: log });
    browser = launch.browser;
    context = launch.context;
    kind = 'playwright';
    await applyCookies(context, cookies, 'playwright');
    page = await context.newPage();
  } else if (detected === 'puppeteer') {
    const launch = await launchPuppeteer({ headless: isHeadless, userAgent: userAgentFinal, browserPath: path0, locale: loc, logger: log });
    browser = launch.browser;
    context = launch.context;
    kind = 'puppeteer';
    await applyCookies(context, cookies, 'puppeteer');
    page = await browser.newPage();
    await page.setUserAgent(userAgentFinal);
    await page.setExtraHTTPHeaders({ 'Accept-Language': loc.replace('-', '_').replace('_', '-') });
  } else {
    throw new Error(`Unknown driver: ${detected}`);
  }

  log.info('browser.cookies_applied', {
    domains: [...new Set(cookies.map((c) => c.domain))],
    ua_family: uaFamily(userAgentFinal),
  });

  // Warm-up: navigate to the feed so cookies are actually attached
  // to a real request. If the session is stale, this is where we'll
  // find out.
  await page.goto(`https://www.linkedin.com${PROBE_PATH}`, { waitUntil: 'domcontentloaded', timeout: 30000 });

  if (delay > 0) await randomDelay(delay * 0.6, delay * 1.4);

  const probe = new SessionProbe({ page, logger: log.child('session') });
  const initial = await probe.run();
  if (initial.status === 'expired') {
    const renewPayload = requestRenewal({
      logger: log.child('renewal'),
      reason: initial.reason,
      lastUrl: page.url(),
      creds,
    });
    await close({ browser, kind });
    const err = new Error(`DaVinci LinkedIn session is expired (${initial.reason}). See structured log for renewal request.`);
    err.code = 'SESSION_EXPIRED';
    err.renewPayload = renewPayload;
    throw err;
  }

  log.info('session.born_logged_in', { url: page.url(), evidence: initial.evidence });

  return {
    driver: kind,
    browser,
    context,
    page,
    probe,
    async renew(reason) {
      return requestRenewal({
        logger: log.child('renewal'),
        reason,
        lastUrl: page.url(),
        creds,
      });
    },
    async close() {
      await close({ browser, kind });
    },
  };
}

async function close({ browser, kind }) {
  if (!browser) return;
  try {
    if (kind === 'playwright') {
      await browser.close();
    } else {
      await browser.close();
    }
  } catch {
    // Browser may already be closed by a caller. Ignore.
  }
}

module.exports = {
  boot,
  buildCookieDescriptors,
  randomDelay,
  pickDriver,
  COOKIE_DOMAINS,
};
