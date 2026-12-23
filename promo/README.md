# littlescreen-promo

A separate Cloudflare Worker that helps promote littlescreen.app without posting anything itself. Deploying it never touches the main `littlescreen` Worker.

| When | What |
|---|---|
| Mondays 07:00 UTC | Emails a digest: 3 picks from the checked scores (rotating, two alternating themes), U/PG films at UK cinemas, and 3 drafts to post **by hand** (reply to a parent's question, local Facebook group post, own-accounts post). Links carry utm tags. |
| Mondays 07:00 UTC | If `BUTTONDOWN_API_KEY` is set: creates the week's "calm film for the weekend" email as a **draft** in Buttondown (never sends it), from the calm checked films (Stimulation 1–2, Safety 4–5). The digest says the draft is ready and shows confirmed subscribers against the target (25 by 15 Feb 2027). |
| Daily 09:00 UTC | IndexNow: reads `/sitemap.xml` and sends new or changed URLs to `www.bing.com/indexnow` (Bing, Yandex and others; not Google). The key file is served by this Worker on the route `littlescreen.app/<key>.txt`. |

It reads the sitemap and `/api/cinema` from the main Worker through a service binding, and the picks from `../src/fixed-scores.js`, so there is one source of scores.

## Deploy (from `promo/`)

1. `npx wrangler secret put DIGEST_TO` with a verified Email Routing destination address.
2. `npx wrangler deploy`.

Optional: `npx wrangler secret put BUTTONDOWN_API_KEY` for the weekly email draft (same key as the main Worker).

Optional: set `ADMIN_KEY` and enable `workers_dev` to use `GET /preview` and `POST /run?job=digest|indexnow|newsletter`.

## Local

- `npm test` runs the unit tests (Node 20+).
- `npm run preview` writes next Monday's digest to `digest-preview.html` and `.txt`.
