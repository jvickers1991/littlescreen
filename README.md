# Little Screen

Free AI film guide for parents of 0–6 year olds: https://littlescreen.app

Each film gets a Safe Score (1–5) and a Stimulation Score (1–5), plus UK streaming info, mood-based discovery, a Top 10, a U/PG cinema page and a stimulation guide.

## Stack

- One Cloudflare Worker (`src/worker.js`) with Workers Static Assets (`public/`). The Worker runs first (`run_worker_first`), handles `/api/*`, `/film/:slug`, `/admin`, `/privacy`, and falls back to the static pages.
- KV: `REVIEWS`, `FILM_CACHE`, `SEARCHES`, `VOTES`, `VISITS`.
- Gemini (model from the `GEMINI_MODEL` var, JSON mode) for scores; TMDB for posters, runtimes, UK providers and cinema releases.
- GA4 on the static pages.

## Run and deploy

```sh
npm i -g wrangler
printf 'GEMINI_API_KEY=...\nTMDB_API_KEY=...\nADMIN_SECRET_KEY=...\n' > .dev.vars   # never commit
wrangler dev
wrangler deploy
```

Secrets in production are set with `wrangler secret put <NAME>`.

## /api/chat

The browser never sends a prompt. It sends a typed request and the Worker builds the prompt:

| type | fields |
|---|---|
| `search` | `title` |
| `discover` | `want[]`, `avoid[]`, `age`, `lowStim`, `attempt` |
| `similar` | `title`, `year` |
| `calm` | `title` |
| `analyse` | `title` |

Anything else gets a 400. Rate limit: 20 requests a minute per IP.

## Daily health check

A Cron Trigger (08:30 UTC) runs `runHealthChecks` in `src/worker.js`: the home page, an uncached Gemini scoring call, a TMDB lookup, a real `/api/chat` search, `/film/paddington` and `/api/cinema`. A check fails on an error or on empty or 0 scores.

- Failure: an email to `ALERT_EMAIL_TO` (a Worker secret, a verified Email Routing destination) from `alerts@littlescreen.app` via the `ALERT_EMAIL` send_email binding. One "recovered" email follows when it passes again, and the very first run sends a "set up" email.
- `GET /api/health`: the last result, pass/fail only.
- `POST /api/health` with `Authorization: Bearer <ADMIN_SECRET_KEY>`: run now with full details; `?email=1` emails the report even when it passes.

## Other config outside this repo

- Email Routing is enabled on the zone (Cloudflare MX, SPF and DKIM records); needed for the alert emails.

- Zone redirect rule: `www.littlescreen.app` → `https://littlescreen.app` (301, keeps path and query).
- Zone minimum TLS 1.2.

## History

Built April 2026 on Netlify, moved to Cloudflare on 26 April 2026, edited in the dashboard until December 2026, when this repo was created from the live deployment.
