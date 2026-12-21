// ─────────────────────────────────────────────────────────────────────────────
// Approved scores: films James approved from the weekly ops queue.
//
// The littlescreen-ops Worker drafts scores for new U/PG releases and popular
// unchecked searches. Nothing is shown to parents until James approves a draft
// on the review page; approval writes the entry into the single KV key below.
// Every request merges that key into FIXED_SCORES (memoised per isolate for
// five minutes), so an approved film is treated exactly like a checked one:
// film page, lists, sitemap, /how-we-score and the homepage grid.
// ─────────────────────────────────────────────────────────────────────────────

import { syncApprovedScores } from "./fixed-scores.js";

import { cachedJson } from "./edge-cache.js";

export const APPROVED_KEY = "checked:v1:approved";
const REFRESH_MS = 5 * 60 * 1000;
let loadedAt = 0;
let loading = null;

export async function loadApprovedScores(env) {
  if (Date.now() - loadedAt < REFRESH_MS) return;
  if (!loading) {
    loading = (async () => {
      try {
        // Via the free Cache API first: this runs on every request, and every
        // KV get() counts towards the free plan's daily reads.
        const approved = await cachedJson("approved-scores-v1", 300, async () => {
          const raw = await env.FILM_CACHE.get(APPROVED_KEY, { cacheTtl: 300 });
          return raw ? JSON.parse(raw) : {};
        });
        syncApprovedScores(approved || {});
      } catch (err) {
        console.warn("[approved] load failed", err?.message || err);
      } finally {
        loadedAt = Date.now();
        loading = null;
      }
    })();
  }
  await loading;
}
