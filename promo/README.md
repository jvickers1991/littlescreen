# littlescreen-promo

A separate Cloudflare Worker that helps promote littlescreen.app without posting anything itself. Deploying it never touches the main `littlescreen` Worker.

| When | What |
|---|---|
| Mondays 07:00 UTC | Emails a digest: 3 picks from the checked scores (rotating, two alternating themes), U/PG films at UK cinemas, and 3 drafts to post **by hand** (reply to a parent's question, local Facebook group post, own-accounts post). Links carry utm tags. |
| Daily 09:00 UTC | IndexNow: reads `/sitemap.xml` and sends new or changed URLs to `api.indexnow.org` (Bing, Yandex and others; not Google). Waits until the key file is live. |

It reads the sitemap and `/api/cinema` from the main Worker through a service binding, and the picks from `../src/fixed-scores.js`, so there is one source of scores.

## Deploy (from `promo/`)

1. The main site must be deployed with `public/f73da792b8e068653630cf8109ff7600.txt` (the IndexNow key file). Until then the IndexNow job logs "key file not live" and sends nothing.
2. `npx wrangler kv namespace create PROMO` and put the id in `wrangler.jsonc`.
3. `npx wrangler secret put DIGEST_TO` with a verified Email Routing destination address.
4. `npx wrangler deploy`.

Optional: set `ADMIN_KEY` and enable `workers_dev` to use `GET /preview` and `POST /run?job=digest|indexnow`.

## Local

- `npm test` runs the unit tests (Node 20+).
- `npm run preview` writes next Monday's digest to `digest-preview.html` and `.txt`.
