'use strict';

/**
 * Minimal unit tests for the DaVinci automation core modules.
 * Runs with `node test/run-tests.js` — no external test framework.
 *
 * Covers:
 *   - vault: invalid creds are rejected, valid creds are accepted
 *   - logger: redacts forbidden fields, never logs raw cookies
 *   - lint-secrets: detects hardcoded patterns in source files
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');

const { CredentialVault, looksLikeLiAt, looksLikeJSessionId, looksLikeUserAgent } = require('../src/vault.js');
const { Logger } = require('../src/logger.js');
const { lintFile, PATTERNS } = require('../src/lint-secrets.js');

let pass = 0;
let fail = 0;
const failures = [];

function test(name, fn) {
  return Promise.resolve()
    .then(() => fn())
    .then(() => { pass += 1; process.stdout.write(`  ✓ ${name}\n`); })
    .catch((err) => {
      fail += 1;
      failures.push({ name, err });
      process.stdout.write(`  ✗ ${name}\n    ${err.message}\n`);
    });
}

async function runTests() {
  process.stdout.write('da-vinci automation tests\n');

  await test('looksLikeLiAt accepts a real li_at shape', () => {
    assert.equal(looksLikeLiAt('AQEDAWlPSLEDzuE8AAABno7eQfwAAAGesurF_E4Avaxkx5Ht-PEE2wEnE_rwNNHX9ci6yQUmTZ3qk0cBRZ6xula4nhVZadWlr1'), true);
  });
  await test('looksLikeLiAt rejects short / non-prefixed values', () => {
    assert.equal(looksLikeLiAt('short'), false);
    assert.equal(looksLikeLiAt('hello world hello world hello world hello world hello world'), false);
  });
  await test('looksLikeJSessionId accepts ajax:digits', () => {
    assert.equal(looksLikeJSessionId('ajax:2091995249990038505'), true);
    assert.equal(looksLikeJSessionId('2091995249990038505'), true);
    assert.equal(looksLikeJSessionId('not-a-session'), false);
  });
  await test('looksLikeUserAgent accepts a real Chrome UA', () => {
    assert.equal(
      looksLikeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'),
      true,
    );
    assert.equal(looksLikeUserAgent(''), false);
    assert.equal(looksLikeUserAgent('curl/8.0'), false);
  });

  await test('CredentialVault rejects invalid creds', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'davinci-'));
    const vault = new CredentialVault({ vaultDir: tmp, vaultFile: 'x.json', env: {}, logger: new Logger({ component: 'test', logToFile: false }) });
    assert.throws(() => vault.load(), (err) => err.code === 'VAULT_EMPTY');
    assert.throws(() => vault.set({ li_at: 'short', jsessionid: 'ajax:123', user_agent: 'curl/8.0' }), (err) => err.code === 'VAULT_INVALID');
  });

  await test('CredentialVault round-trips through atomic write', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'davinci-'));
    const vault = new CredentialVault({ vaultDir: tmp, vaultFile: 'x.json', env: {}, logger: new Logger({ component: 'test', logToFile: false }) });
    const valid = {
      li_at: 'AQEDAWlPSLEDzuE8AAABno7eQfwAAAGesurF_E4Avaxkx5Ht-PEE2wEnE_rwNNHX9ci6yQUmTZ3qk0cBRZ6xula4nhVZadWlr1',
      jsessionid: 'ajax:2091995249990038505',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    };
    vault.set(valid);
    const loaded = vault.load();
    assert.equal(loaded.li_at, valid.li_at);
    assert.equal(loaded.jsessionid, valid.jsessionid);
    assert.equal(loaded.user_agent, valid.user_agent);
    assert.equal(loaded.source, 'vault_file');
    // Permissions: on Unix, file must be owner-only.
    if (process.platform !== 'win32') {
      const stat = fs.statSync(path.join(tmp, 'x.json'));
      // mode is 0o600 plus the file-type bits.
      assert.equal((stat.mode & 0o777) === 0o600, true, `expected 0o600, got 0o${(stat.mode & 0o777).toString(8)}`);
    }
  });

  await test('CredentialVault encrypted round-trip', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'davinci-'));
    const key = require('node:crypto').randomBytes(32).toString('base64');
    const valid = {
      li_at: 'AQEDAWlPSLEDzuE8AAABno7eQfwAAAGesurF_E4Avaxkx5Ht-PEE2wEnE_rwNNHX9ci6yQUmTZ3qk0cBRZ6xula4nhVZadWlr1',
      jsessionid: 'ajax:2091995249990038505',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    };
    const w = new CredentialVault({ vaultDir: tmp, vaultFile: 'x.json', vaultKey: key, env: {}, logger: new Logger({ component: 'test', logToFile: false }) });
    w.set(valid);
    const r = new CredentialVault({ vaultDir: tmp, vaultFile: 'x.json', vaultKey: key, env: {}, logger: new Logger({ component: 'test', logToFile: false }) });
    const loaded = r.load();
    assert.equal(loaded.li_at, valid.li_at);
    // Verify the on-disk envelope is encrypted, not plain JSON.
    const raw = fs.readFileSync(path.join(tmp, 'x.json'), 'utf8');
    assert.equal(raw.includes(valid.li_at), false, 'plaintext li_at found in encrypted vault');
  });

  await test('Logger redacts forbidden fields', () => {
    const out = [];
    const orig = process.stdout.write.bind(process.stdout);
    process.stdout.write = (chunk) => { out.push(String(chunk)); return true; };
    let log;
    try {
      log = new Logger({ component: 'test', logToFile: false });
      log.info('test.event', { li_at: 'AQEDsecretvalue', JSESSIONID: 'ajax:123', user_agent: 'Mozilla/...', foo: 'bar' });
    } finally {
      process.stdout.write = orig;
    }
    const line = out.find((l) => l.includes('test.event')) || '';
    assert.ok(line.length > 0, 'no log line captured');
    const parsed = JSON.parse(line);
    assert.equal(parsed.li_at, '[redacted]');
    assert.equal(parsed.JSESSIONID, '[redacted]');
    assert.equal(parsed.foo, 'bar');
  });

  await test('lint-secrets detects hardcoded li_at', () => {
    const tmp = path.join(os.tmpdir(), `lint-${Date.now()}.js`);
    fs.writeFileSync(
      tmp,
      `// sample\nconst li_at = "AQEDAWlPSLEDzuE8AAABno7eQfwAAAGesurF_E4Avaxkx5Ht-PEE2wEnE_rwNNHX9ci6yQUmTZ3qk0cBRZ6xula4nhVZadWlr1";\n`,
    );
    const findings = lintFile(tmp);
    assert.ok(findings.length >= 1, 'expected at least one finding');
    assert.ok(findings.some((f) => f.pattern === 'hardcoded_li_at'), 'expected hardcoded_li_at pattern');
    fs.unlinkSync(tmp);
  });

  await test('lint-secrets does not flag the real source files', () => {
    const here = path.resolve(__dirname, '..', 'src', 'vault.js');
    const findings = lintFile(here);
    assert.equal(findings.length, 0, `unexpected findings: ${JSON.stringify(findings)}`);
  });

  process.stdout.write(`\n${pass} passed, ${fail} failed\n`);
  if (fail > 0) {
    for (const f of failures) {
      process.stderr.write(`\n  ${f.name}\n  ${f.err.stack}\n`);
    }
    process.exit(1);
  }
}

runTests();
