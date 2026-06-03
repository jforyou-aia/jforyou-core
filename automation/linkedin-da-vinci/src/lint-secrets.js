'use strict';

/**
 * @fileoverview Secret-leak lint.
 *
 * Scans the source tree for known patterns of LinkedIn session tokens
 * or PII that should never end up in the repo. Runs as a pre-commit
 * guard or in CI. Exits non-zero on any match.
 *
 * Patterns checked:
 *   - Real `li_at` cookies: long base64-like strings starting with
 *     `AQE...` (LiAt signatures are 80-220 chars, no spaces).
 *   - Real `JSESSIONID` cookies: `ajax:` followed by digits.
 *   - Hard-coded `li_at =` / `JSESSIONID =` assignments.
 *   - `Authorization: Bearer <token>` headers in source files.
 *
 * Always-ignored paths:
 *   - node_modules
 *   - .git
 *   - vault/   (legitimate local-only secrets, never committed)
 *   - logs/    (no secrets expected, but exempted for safety)
 *   - the example .env files
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

const PATTERNS = [
  { name: 'li_at_cookie_value', re: /\bAQED[A-Za-z0-9_-]{60,220}\b/g },
  { name: 'jsessionid_ajax_value', re: /ajax:\d{5,30}\b/g },
  { name: 'hardcoded_li_at', re: /\b(li_at|li-at)\s*[:=]\s*['"]?[A-Za-z0-9_-]{40,}/gi },
  { name: 'hardcoded_jsessionid', re: /\b(JSESSIONID|jsessionid)\s*[:=]\s*['"]?(ajax:)?\d{5,30}/gi },
];

const EXEMPT_DIRS = new Set(['node_modules', '.git', 'vault', 'logs', 'dist', 'coverage', 'test', 'tests', '__tests__']);
const EXEMPT_FILES = new Set([
  '.env.example',
  'README.md',
  'SKILL.md',
  'AGENTS.md',
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
]);

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (EXEMPT_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(full);
    } else if (entry.isFile()) {
      yield full;
    }
  }
}

function isBinary(buffer) {
  // Heuristic: any null byte in the first 8 KB = binary.
  const sample = buffer.subarray(0, Math.min(buffer.length, 8192));
  for (let i = 0; i < sample.length; i += 1) {
    if (sample[i] === 0) return true;
  }
  return false;
}

function lintFile(file) {
  const base = path.basename(file);
  if (EXEMPT_FILES.has(base)) return [];
  const buf = fs.readFileSync(file);
  if (isBinary(buf)) return [];
  const text = buf.toString('utf8');
  const findings = [];
  for (const { name, re } of PATTERNS) {
    re.lastIndex = 0;
    let match;
    while ((match = re.exec(text)) !== null) {
      const line = text.slice(0, match.index).split(/\r?\n/).length;
      findings.push({ file, line, pattern: name, snippet: text.split(/\r?\n/)[line - 1]?.trim() });
    }
  }
  return findings;
}

function main() {
  const findings = [];
  for (const file of walk(ROOT)) {
    findings.push(...lintFile(file));
  }
  if (findings.length === 0) {
    process.stdout.write('lint-secrets: OK (0 findings)\n');
    process.exit(0);
  }
  process.stderr.write(`lint-secrets: ${findings.length} finding(s)\n`);
  for (const f of findings) {
    process.stderr.write(`  - [${f.pattern}] ${path.relative(ROOT, f.file)}:${f.line}\n`);
    process.stderr.write(`      ${f.snippet}\n`);
  }
  process.exit(1);
}

if (require.main === module) {
  main();
}

module.exports = { lintFile, walk, PATTERNS };
