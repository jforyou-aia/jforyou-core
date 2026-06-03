#!/usr/bin/env node
'use strict';

const { lintFile, walk } = require('../src/lint-secrets.js');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.resolve(__dirname, '..');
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
