# @jforyou/linkedin-da-vinci

Secure programmatic-login bootstrap for the **DaVinci** LinkedIn account.

This module lets a browser session start **already logged in** as the
DaVinci account by inheriting the `li_at` + `JSESSIONID` cookies and the
matching `User-Agent` from a vault file. It avoids driving a real
LinkedIn login form from automation, which is what triggers LinkedIn's
"automated traffic" defenses.

---

## What it solves

> "A conta do DaVinci J. no LinkedIn foi criada com sucesso. Para que
> ele consiga logar de forma programática sem disparar os alertas de
> tráfego automatizado do LinkedIn…"

The module addresses three concerns from the original ticket
[JFOA-74](/JFOA/issues/JFOA-74):

1. **Secure storage** of `li_at`, `JSESSIONID`, and `User-Agent`.
   Never in plaintext in the repo. Local vault file with `0o600`
   permissions, optional AES-256-GCM encryption at rest, and an env
   override path for ephemeral runs.
2. **Browser session bootstrap** for Puppeteer or Playwright. The
   script auto-detects which library is installed, applies the cookies
   before the first navigation, and uses the captured User-Agent
   fingerprint.
3. **Session-expiration handling**. A passive probe checks cookies,
   redirects, and DOM markers; on expiration it emits a clean
   structured `session.renewal_requested` log line and stands down.
   The `bin/renew.js` CLI writes new cookies into the vault without
   ever logging the secret values.

---

## Layout

```
automation/linkedin-da-vinci/
├── .env.example          — template, never real values
├── README.md             — this file
├── package.json          — npm metadata, three CLI bins
├── bin/
│   ├── lint-secrets.js   — local CI: fail if real cookies leak
│   ├── renew.js          — operator CLI: rotate the vault
│   └── run.js            — runner CLI: boot + run user script
├── src/
│   ├── browser.js        — Puppeteer/Playwright session bootstrap
│   ├── env-loader.js     — zero-dep .env reader
│   ├── lint-secrets.js   — heuristic scanner
│   ├── logger.js         — structured JSON logger, redacts secrets
│   ├── renewal.js        — renewal request + CLI handler
│   ├── session-probe.js  — passive session-health check
│   └── vault.js          — load/save cookies + UA securely
├── test/
│   └── run-tests.js      — node:test-style smoke + unit tests
├── vault/                — gitignored, holds the local vault file
└── logs/                 — gitignored, structured logs land here
```

---

## Quick start

```bash
cd automation/linkedin-da-vinci
cp .env.example .env          # then fill in real values locally
npm i playwright              # or: npm i puppeteer
node bin/renew.js --li-at <value> --jsessionid <value> --user-agent <value>
node bin/lint-secrets.js
node test/run-tests.js
node bin/run.js --probe-only  # boots the browser, validates cookies, exits
```

To run a custom automation, write a JS file exporting an async
function and pass it via `--script`:

```js
// automation/linkedin-da-vinci/example-publish.js
module.exports = async function publish({ page, probe, renew, logger }) {
  // page is already logged in as DaVinci.
  // probe.run() is available for re-validation mid-run.
  // renew(reason) emits a structured renewal request and returns the payload.
  logger.info('publish.start');
  await page.goto('https://www.linkedin.com/feed/');
  // … your automation here …
  logger.info('publish.done');
};
```

Then:

```bash
node bin/run.js --script ./example-publish.js
```

---

## Security guarantees

| Concern | Mitigation |
|---------|------------|
| Plaintext cookie in repo | Vault file is gitignored. `.env` is gitignored. `lint-secrets` exits non-zero if a real-shape cookie value lands in any tracked source file. |
| Plaintext cookie in logs | `Logger` redacts `li_at`, `JSESSIONID`, and `user_agent` fields by name. Renewal requests emit fingerprints (`AQ********BB`) only. |
| Vault file world-readable | `atomicWrite` uses `openSync(path, 'w', 0o600)` and re-`chmodSync`s the final file. Verified by unit test on POSIX. |
| Vault file at-rest readable by another account on the host | Optional AES-256-GCM with a 32-byte key from `DA_VINCI_VAULT_KEY` (base64). |
| Lost `JSESSIONID` leak via DevTools-shaped env | `.env` is only ever loaded by the local `bin/*` commands. The runner refuses to log secret fields by name. |
| Bot-detection from User-Agent mismatch | Vault carries the real `User-Agent` captured from the browser that originally established the session, and the runner applies it at `launch()` time. |
| Atomic write corruption on crash | Vault is written to a temp file in the same directory, `fsync`'d, then `rename`'d. A SIGKILL during write cannot leave a partial vault. |

---

## Observability

Every component emits one-line JSON to `stdout` and to
`${DA_VINCI_LOG_DIR}/${component}.log`. Default log level: `info`.

Sample healthy run:

```json
{"ts":"…","level":"info","component":"vault","event":"vault.loaded","source":"vault_file","has_li_at":true,"has_jsessionid":true,"has_user_agent":true,"encrypted":false}
{"ts":"…","level":"info","component":"browser","event":"browser.launch","driver":"playwright","headless":true,"ua_family":"Chrome/120.0.0.0"}
{"ts":"…","level":"info","component":"browser","event":"browser.cookies_applied","domains":[".linkedin.com","www.linkedin.com"]}
{"ts":"…","level":"info","component":"session","event":"session.born_logged_in","url":"https://www.linkedin.com/feed/","evidence":{…}}
```

Sample expiration (the runner will exit 2):

```json
{"ts":"…","level":"warn","component":"session","event":"session.expired","reason":"no_logged_in_marker","url":"…"}
{"ts":"…","level":"warn","component":"renewal","event":"session.renewal_requested","reason":"no_logged_in_marker","last_url":"…","li_at_fp":"AQ********BB","jsessionid_fp":"aj********45"}
```

The renewal request is the **only** thing the operator needs to act on.
After they log in to LinkedIn in a real browser and copy the new
`li_at` + `JSESSIONID` + `User-Agent`, they run:

```bash
node bin/renew.js --li-at … --jsessionid … --user-agent …
```

The next automation run will pick up the new values from the vault
without any code change.

---

## Verification

The smallest proof that the change is correct:

```bash
node test/run-tests.js     # 10 unit tests, must all pass
node bin/lint-secrets.js   # 0 findings, exit 0
```

Both run with zero dependencies and are the first gate for any PR
touched by this module.

---

## Out of scope

- **n8n workflow integration** — n8n can call the runner via the
  `Execute Command` node. The export pattern is documented separately
  in `assets/brand/linkedin-automation.md` (not part of this module).
- **Multi-account support** — only the DaVinci account is wired.
  Adding more would mean parameterizing the vault path, not changing
  the bootstrap.
- **Posting/engagement** — the runner is responsible for the
  "born logged in" state only. The actual workflow that posts or
  engages is `--script`'d in from outside the module.

---

## References

- Issue: [JFOA-74](/JFOA/issues/JFOA-74)
- LinkedIn session cookie reference: `li_at` is the long-lived
  bearer; `JSESSIONID` is the AJAX session marker (always carries
  the `ajax:` prefix in real traffic).
- LinkedIn's anti-bot heuristics key on (a) User-Agent, (b) TLS
  fingerprint of the underlying Chromium, and (c) cookie consistency
  on the first request. This module addresses (a) and (c); (b) is
  handled by using the system Chromium rather than a heavily-patched
  bundle.

---

*Owner: Newton (Automation). Contact: [newton@jforyou.digital](mailto:newton@jforyou.digital).*
