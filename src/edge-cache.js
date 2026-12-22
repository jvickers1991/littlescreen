// ─────────────────────────────────────────────────────────────────────────────
// Free caching in front of Workers KV.
//
// Workers KV's free plan allows 100,000 reads and 1,000 writes a day, and
// every get() counts, even when KV serves it from its own edge cache. The
// Cache API (caches.default) is free and unmetered, so anything many pages
// read but that changes rarely goes through here first:
//
//   1. a per-isolate memo (no I/O at all),
//   2. the Cache API in the visitor's Cloudflare location,
//   3. only then `build()`, which may read KV.
//
// Nothing is written to KV here. A failed build (null/undefined) is not cached.
// ─────────────────────────────────────────────────────────────────────────────

const ORIGIN = "https://littlescreen.app/__edge/";
const MEMO_MAX_MS = 5 * 60 * 1000;
const memo = new Map();

function edgeCache() {
  try { return globalThis.caches?.default || null; } catch { return null; }
}

export async function cachedJson(name, ttlSecs, build) {
  const now = Date.now();
  const m = memo.get(name);
  if (m && now < m.until) return m.value;

  const url = ORIGIN + encodeURIComponent(name);
  const cache = edgeCache();
  try {
    const hit = cache && await cache.match(url);
    if (hit) {
      const value = await hit.json();
      memo.set(name, { value, until: now + Math.min(ttlSecs * 1000, MEMO_MAX_MS) });
      return value;
    }
  } catch {}

  const value = await build();
  if (value === null || value === undefined) return value;
  await storeCached(name, ttlSecs, value);
  return value;
}

// Put a value we already have (such as one just written to KV) in the memo and
// this location's cache, so the next view doesn't read an older copy from KV.
export async function storeCached(name, ttlSecs, value) {
  memo.set(name, { value, until: Date.now() + Math.min(ttlSecs * 1000, MEMO_MAX_MS) });
  try {
    await edgeCache()?.put(ORIGIN + encodeURIComponent(name), new Response(JSON.stringify(value), {
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${ttlSecs}` },
    }));
  } catch {}
}

// Drop a value from this isolate and this location's cache (other locations
// keep theirs until it expires).
export async function forgetCached(name) {
  memo.delete(name);
  try { await edgeCache()?.delete(ORIGIN + encodeURIComponent(name)); } catch {}
}
