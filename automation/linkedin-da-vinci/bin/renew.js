#!/usr/bin/env node
'use strict';

/**
 * Renewal CLI. Replaces the DaVinci session cookies + User-Agent in
 * the vault file. Designed to be called by the operator after the
 * human logs in via a real browser and copies the fresh values from
 * DevTools.
 *
 * Usage:
 *   node bin/renew.js --li-at <value> --jsessionid <value> --user-agent <value>
 *   DA_VINCI_NEW_LI_AT=... DA_VINCI_NEW_JSESSIONID=... DA_VINCI_NEW_USER_AGENT=... node bin/renew.js
 */

const { runRenewCli } = require('../src/renewal.js');
const { loadEnv } = require('../src/env-loader.js');

loadEnv();
const code = runRenewCli(process.argv.slice(2), process.env);
process.exit(code);
