#!/usr/bin/env node
'use strict';

/**
 * Run CLI. Boots the DaVinci browser session, runs an arbitrary
 * user-supplied function with the live page in hand, and tears down
 * the browser on exit.
 *
 * Usage:
 *   node bin/run.js --script ./my-automation.js
 *   node bin/run.js --probe-only
 *
 * Exit codes:
 *   0 — success
 *   2 — session expired (renewal log already emitted)
 *   3 — driver not installed
 *   4 — vault empty
 *   5 — user script error
 */

const path = require('node:path');
const fs = require('node:fs');
const { loadEnv } = require('../src/env-loader.js');
const { boot } = require('../src/browser.js');
const { Logger } = require('../src/logger.js');

function parseArgs(argv) {
  const out = { script: null, probeOnly: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--script') { out.script = argv[++i]; continue; }
    if (a === '--probe-only') { out.probeOnly = true; continue; }
    if (a === '--help' || a === '-h') { out.help = true; continue; }
  }
  return out;
}

function printHelp() {
  process.stdout.write(
    'da-vinci-run — DaVinci LinkedIn automation runner\n' +
    '\n' +
    'Options:\n' +
    '  --script <path>   JS file exporting `async (ctx) => {}`\n' +
    '  --probe-only      Boot the session, run the probe, exit.\n' +
    '  -h, --help        Show this help.\n' +
    '\n' +
    'Environment:\n' +
    '  Reads from .env in the current working directory. Never echoes secrets.\n',
  );
}

async function main() {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { printHelp(); return 0; }
  const log = new Logger({ component: 'runner' });

  let handle;
  try {
    handle = await boot({ logger: log });
  } catch (err) {
    if (err.code === 'SESSION_EXPIRED') {
      log.error('runner.session_expired', { reason: err.renewPayload?.reason, last_url: err.renewPayload?.last_url });
      return 2;
    }
    if (err.message && /Neither playwright nor puppeteer is installed/.test(err.message)) {
      log.error('runner.driver_missing', { hint: 'npm i playwright OR npm i puppeteer' });
      return 3;
    }
    if (err.code === 'VAULT_EMPTY') {
      log.error('runner.vault_empty', { hint: 'Set DA_VINCI_LI_AT, DA_VINCI_JSESSIONID, DA_VINCI_USER_AGENT, or run bin/renew.js' });
      return 4;
    }
    if (err.code === 'VAULT_INVALID') {
      log.error('runner.vault_invalid', { fields: err.fields });
      return 4;
    }
    log.error('runner.boot_failed', { error: err.message });
    return 5;
  }

  try {
    if (args.probeOnly) {
      log.info('runner.probe_only_done', { url: handle.page.url() });
      return 0;
    }
    if (!args.script) {
      log.error('runner.no_script', { hint: 'Pass --script <path> or --probe-only' });
      return 5;
    }
    const scriptPath = path.resolve(args.script);
    if (!fs.existsSync(scriptPath)) {
      log.error('runner.script_not_found', { script: args.script });
      return 5;
    }
    const userFn = require(scriptPath);
    if (typeof userFn !== 'function') {
      log.error('runner.script_invalid', { hint: 'Script must export `module.exports = async (ctx) => {}`' });
      return 5;
    }
    await userFn({
      page: handle.page,
      context: handle.context,
      browser: handle.browser,
      probe: handle.probe,
      renew: handle.renew,
      logger: log,
    });
    log.info('runner.done', {});
    return 0;
  } catch (err) {
    log.error('runner.user_script_failed', { error: err.message, stack: err.stack });
    return 5;
  } finally {
    if (handle) await handle.close();
  }
}

main().then((code) => process.exit(code), (err) => {
  process.stderr.write(`runner fatal: ${err.message}\n`);
  process.exit(6);
});
