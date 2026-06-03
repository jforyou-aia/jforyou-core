'use strict';

/**
 * @fileoverview Minimal `.env` loader.
 *
 * Reads a `.env` file from disk and applies any key/value pair to
 * `process.env` unless it's already set. This intentionally avoids
 * the `dotenv` dependency to keep the automation module dependency-
 * free at the core.
 *
 * Rules:
 *   - Lines starting with `#` are comments.
 *   - Empty lines are ignored.
 *   - Values may be wrapped in single or double quotes. Quotes are
 *     stripped before assignment.
 *   - Already-set env vars are never overridden.
 *   - The file is loaded synchronously at startup time only.
 *
 * Multi-line values are not supported. That is intentional: secret
 * values (cookies, keys) are single-line by nature.
 */

const fs = require('node:fs');
const path = require('node:path');

function parseLine(rawLine) {
  const line = rawLine.trim();
  if (!line || line.startsWith('#')) return null;
  const eq = line.indexOf('=');
  if (eq < 0) return null;
  const key = line.slice(0, eq).trim();
  let value = line.slice(eq + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  // Strip optional inline comments after unquoted values.
  if (!line.includes('"') && !line.includes("'")) {
    const hashIdx = value.indexOf(' #');
    if (hashIdx >= 0) value = value.slice(0, hashIdx).trim();
  }
  return { key, value };
}

function loadEnv(filePath = path.join(process.cwd(), '.env')) {
  if (!fs.existsSync(filePath)) return 0;
  const text = fs.readFileSync(filePath, 'utf8');
  let count = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    const parsed = parseLine(rawLine);
    if (!parsed) continue;
    if (process.env[parsed.key] === undefined) {
      process.env[parsed.key] = parsed.value;
    }
    count += 1;
  }
  return count;
}

module.exports = { loadEnv, parseLine };
