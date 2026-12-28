# littlescreen-ops

Weekly jobs that run Little Screen with as little hands-on time as possible.
Free Cloudflare features only: one cron trigger, KV, service bindings, Email Routing.

| When (UTC, Mondays) | Job | What it does |
|---|---|---|
| 05:30 | quality | Checks every checked film shows its checked scores, verdicts match the rule, ages never go below a checked minimum, every AI record has valid scores, a rotating sample of 8 film pages matches the data, the sitemap lists every checked film, /films loads. Flags parent scene times that are after the film ends, far from where the plot puts the moment, or that parents disagree on. Changes nothing. |
| 06:30 | content | Finds up to 4 films a week worth checking: new UK U/PG family/animation releases (last 4 weeks, next 3) and this week's most-searched titles without a checked score. Drafts scores with Gemini from the BBFC rating and advice (via TMDB) into a queue. **Nothing goes live until James approves it.** |
| 07:30 | report | One email: drafts to approve (with review links), quality problems, odd scene times, visits, visitors and Google search numbers against the week before (if `GOOGLE_SA_KEY` is set), searches this week, Gemini calls per day, Cloudflare requests and KV operations vs the free plan (if `CF_API_TOKEN` is set), Buy Me a Coffee tips (if `BMC_TOKEN` is set). |

## The weekly review (about 10 minutes)

1. Open Monday's email.
2. For each draft, open its link, check the BBFC page it links to, change any score, then **Approve and publish** or **Reject**. Approved films become checked films everywhere on the site within about 10 minutes. Rejected films are never drafted again. An approval can be withdrawn from the same page.
3. Fix or ignore anything under "Quality problems". Odd scene times have a page to remove them.

Links carry a random key that expires after 14 days. Opening a link changes nothing; every change needs a button press, so mail scanners that pre-open links are harmless.

## How it connects

- `SITE_WORKER` service binding: fetches pages as a visitor sees them.
- `BRIDGE` service binding to the main Worker's `OpsBridge` RPC entrypoint (src/worker.js): TMDB and Gemini with the main Worker's keys, checked scores as the live site has them, films exactly as pages present them, daily Gemini call counts. It has no URL, so only Workers in this account can call it.
- Approved films are written to `checked:v1:approved` in `FILM_CACHE`; the main Worker merges that key into `FIXED_SCORES` (src/approved-scores.js). Entries in src/fixed-scores.js always win.
- Its own KV namespace `OPS` holds drafts, link keys, last results and the weekly search snapshot.

Scene markers (src/scene-markers.js) are bundled into this Worker: redeploy it after changing them.

## Secrets

- `OPS_TO`: where the report goes (a verified Email Routing destination).
- `OPS_ADMIN_KEY` (optional): enables `POST /ops/run?job=quality|content|report` and `GET /ops/preview[?format=text]` with `Authorization: Bearer <key>`.
- `CF_API_TOKEN` (optional): a read-only token with **Account Analytics: Read**.
- `GOOGLE_SA_KEY` (optional): the whole JSON key file of a Google service account, for the traffic numbers (src/google.js). In its Google Cloud project, enable the Google Analytics Data API and the Google Search Console API. Give the account's email Viewer on the Analytics property and Restricted on the Search Console property. Both APIs are free and the access is read-only.
- `BMC_TOKEN` (optional): Buy Me a Coffee API token.
- Var `GEMINI_DAILY_LIMIT` (optional): your free-tier requests per day from Google AI Studio, to show usage as a percentage.

## Tests

    npm test

Local run of both Workers together (TMDB and Gemini won't be reachable from a sandbox):

    wrangler dev -c ops/wrangler.jsonc -c wrangler.jsonc   # with routes, send_email and crons removed
