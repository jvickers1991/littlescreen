// ─────────────────────────────────────────────────────────────────────────────
// One stored record per film.
//
// Search, Discover, the calmer-alternative card, the homepage example card,
// /film/<slug> pages and the SEO lists all read the same KV record, keyed by
// the film's slug. Facts (title, year, runtime, poster, streaming services)
// come from TMDB. The model only supplies scores, tags and short prose, and
// checked scores (src/fixed-scores.js) are laid over the record on every read.
//
// A film is scored once. Records never expire and are never overwritten, so a
// parent sees the same Safe and Stimulation scores on every visit; asking the
// model again would give a different answer (it is not deterministic).
// ─────────────────────────────────────────────────────────────────────────────

import { applyFixedScore, getFixedScore } from "./fixed-scores.js";
import { normaliseFilm, suggestedAge, VERDICTS } from "./film-rules.js";
import { cachedJson, forgetCached } from "./edge-cache.js";

export const FILM_RECORD_PREFIX = "film:v3:";

export function slugify(title) {
  return String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

// Only these fields are stored; everything a parent reads as a judgement
// (verdict, label, age) is derived on read so it can never go stale.
const STORED_FIELDS = [
  "slug", "title", "year", "tmdb_id", "runtime_mins", "poster_url", "streaming_platforms",
  "emoji", "toddler_safe_score", "stimulation_score", "summary", "parent_note",
  "positive_tags", "warning_tags", "created",
];

function hasScores(f) {
  return f && Number.isInteger(f.toddler_safe_score) && Number.isInteger(f.stimulation_score);
}

// What every page and API shows for a film: stored record + checked scores,
// then the derived verdict, label, age warning and suggested age.
export function presentFilm(rec, slugHint) {
  if (!rec) return rec;
  const f = normaliseFilm(applyFixedScore(normaliseFilm(rec), slugHint || rec.slug));
  if (hasScores(f)) {
    f.suggested_age = suggestedAge(f);
    f.badge = `${VERDICTS[f.verdict].label} · from ${f.suggested_age}+`;
  }
  return f;
}

// Records are keyed by TMDB id, so every spelling of a title ("frozen-2",
// "frozen-ii") lands on the same record. A slug alias points at the id.
const recKey   = (id) => `${FILM_RECORD_PREFIX}id:${id}`;
const aliasKey = (slug) => `${FILM_RECORD_PREFIX}slug:${slug}`;

// KV trouble (most likely the free plan's daily cap): remembered for a few
// minutes so callers can avoid making up a new score for a film whose stored
// record they just failed to read.
let kvErrorAt = 0;
function noteKvError(err) {
  kvErrorAt = Date.now();
  console.warn("[kv] FILM_CACHE failed", err?.message || err);
}
export function kvTrouble() {
  return Date.now() - kvErrorAt < 10 * 60 * 1000;
}

async function kvReadById(env, tmdbId) {
  const raw = await env.FILM_CACHE.get(recKey(tmdbId));
  return raw ? JSON.parse(raw) : null;
}

// The slug lookup straight from KV (2 reads), with the year guard: a slug
// that belongs to a checked film must point at that film, not a same-titled
// one from another year (the-snowman once pointed at the 2017 thriller).
// Treat a mismatch as missing so the page re-resolves via TMDB with the
// checked year and re-links the slug.
async function kvReadBySlug(env, slug) {
  const id = await env.FILM_CACHE.get(aliasKey(slug));
  const rec = id ? await kvReadById(env, id) : null;
  return yearGuard(slug, rec);
}

function yearGuard(slug, rec) {
  const fx = rec ? getFixedScore(slug) : null;
  if (fx?.year && Number(rec.year) && Math.abs(Number(rec.year) - fx.year) > 1) return null;
  return rec;
}

export async function readFilmById(env, tmdbId) {
  if (!tmdbId) return null;
  const snap = await loadFilmSnapshot(env);
  const hit = snap?.byId?.[tmdbId];
  if (hit) return hit;
  try { return await kvReadById(env, tmdbId); } catch (err) { noteKvError(err); return null; }
}

export async function readFilmBySlug(env, slug) {
  if (!slug) return null;
  const snap = await loadFilmSnapshot(env);
  const hit = snap?.recs?.[slug];
  if (hit) return yearGuard(slug, hit);
  try { return await kvReadBySlug(env, slug); } catch (err) { noteKvError(err); return null; }
}

export async function linkSlug(env, slug, tmdbId) {
  if (!slug || !tmdbId) return;
  try { await env.FILM_CACHE.put(aliasKey(slug), String(tmdbId)); } catch {}
}

// Writes a record if it has valid scores and a TMDB id. `facts` are the TMDB
// fields (title, year, runtime, poster, services) and always win over the
// model's; a model-supplied runtime is never stored. If a scored record for
// the film already exists (two first visits at once), that one is kept and
// returned, so the first score stands.
export async function writeFilm(env, facts, ai) {
  const clean = normaliseFilm({ ...ai, ...facts });
  if (!facts?.tmdb_id || !hasScores(clean)) return null;
  const existing = await readFilmById(env, facts.tmdb_id);
  if (hasScores(existing)) {
    await linkSlug(env, facts.slug || slugify(facts.title), existing.tmdb_id);
    return existing;
  }
  const rec = {};
  for (const k of STORED_FIELDS) if (clean[k] !== undefined) rec[k] = clean[k];
  rec.slug = facts.slug || slugify(facts.title);
  rec.runtime_mins = Number.isInteger(facts.runtime_mins) && facts.runtime_mins > 0 ? facts.runtime_mins : null;
  rec.created = new Date().toISOString();
  try {
    await env.FILM_CACHE.put(recKey(rec.tmdb_id), JSON.stringify(rec));
  } catch (err) { noteKvError(err); }
  await linkSlug(env, rec.slug, rec.tmdb_id);
  await addToSnapshot(env, rec);
  return rec;
}

// Slugs of every film with a stored record (for /films and the sitemap), so
// the catalogue grows with what parents actually search for.
export async function listFilmSlugs(env, limit = 1000) {
  const out = [];
  let cursor;
  try {
    do {
      const page = await env.FILM_CACHE.list({ prefix: aliasKey(""), cursor });
      for (const k of page.keys) out.push(k.name.slice(aliasKey("").length));
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor && out.length < limit);
  } catch (err) { noteKvError(err); }
  return out.slice(0, limit);
}

// ── Film snapshot ──────────────────────────────────────────────────────────
// Every list page, /films, the sitemap, the homepage grid and each film
// page's "similar films" need every stored film. Reading them one by one cost
// ~2 KV reads per film per page view (300+ per view), which ran into the free
// plan's 100k reads/day. Instead all records live in ONE KV value, the
// snapshot, served from memory / the free Cache API, so a page view normally
// costs no KV reads at all.
//
// - Built from KV (one list + 2 reads per film) only when it's missing, a day
//   old, or code added a checked film it doesn't have.
// - A newly scored film is added to it straight away (1 read + 1 write).
// - Records never change once written, so a snapshot copy is never wrong; a
//   slug it lacks just falls back to KV.

const SNAP_KEY = `${FILM_RECORD_PREFIX}snapshot`;
const SNAP_EDGE_NAME = "film-snapshot-v1";
const SNAP_EDGE_SECS = 60 * 60;
const SNAP_MAX_AGE_MS = 24 * 60 * 60 * 1000;

let baseSlugs = () => [];
// seo.js registers the curated + checked slugs the snapshot must cover.
export function registerSnapshotSlugs(fn) { baseSlugs = fn; }

let _snap = null;
let _snapLoading = null;
let _snapFailedAt = 0;

function withIndex(snap) {
  if (!snap?.recs) return null;
  snap.byId = {};
  for (const rec of Object.values(snap.recs)) if (rec?.tmdb_id) snap.byId[rec.tmdb_id] = rec;
  return snap;
}

function coversBase(snap) {
  return baseSlugs().every((s) => s in snap.recs);
}

export async function loadFilmSnapshot(env) {
  if (_snap && Date.now() - _snap.loadedAt < 5 * 60 * 1000) return _snap;
  // After a failed load, wait a minute before trying KV again.
  if (Date.now() - _snapFailedAt < 60 * 1000) return _snap;
  if (!_snapLoading) {
    _snapLoading = (async () => {
      try {
        const snap = await cachedJson(SNAP_EDGE_NAME, SNAP_EDGE_SECS, () => snapshotFromKv(env));
        if (snap?.recs) _snap = { ...withIndex({ ...snap }), loadedAt: Date.now() };
        else _snapFailedAt = Date.now();
      } catch (err) {
        _snapFailedAt = Date.now();
        console.warn("[snapshot] load failed", err?.message || err);
      }
      // On failure keep serving the previous copy (if any).
      return _snap;
    })().finally(() => { _snapLoading = null; });
  }
  return _snapLoading;
}

async function snapshotFromKv(env) {
  let snap = null;
  try { snap = await env.FILM_CACHE.get(SNAP_KEY, "json"); } catch (err) { noteKvError(err); return null; }
  if (snap?.recs && Date.now() - snap.at < SNAP_MAX_AGE_MS && coversBase(snap)) return snap;
  const fresh = await buildSnapshot(env);
  if (!fresh) return snap?.recs ? snap : null; // KV trouble: an old copy beats none
  try { await env.FILM_CACHE.put(SNAP_KEY, JSON.stringify(fresh)); } catch (err) { noteKvError(err); }
  return fresh;
}

// The expensive path: one list plus ~2 reads per film. Returns null if any
// read failed, so a half-read snapshot is never saved.
async function buildSnapshot(env) {
  const slugs = new Set(baseSlugs());
  try {
    let cursor;
    do {
      const page = await env.FILM_CACHE.list({ prefix: aliasKey(""), cursor });
      for (const k of page.keys) slugs.add(k.name.slice(aliasKey("").length));
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
  } catch (err) { noteKvError(err); return null; }
  const list = [...slugs];
  let failed = false;
  const recs = await Promise.all(list.map((slug) => kvReadBySlug(env, slug).catch((err) => { failed = true; noteKvError(err); return null; })));
  if (failed) return null;
  const out = { at: Date.now(), recs: {} };
  list.forEach((slug, i) => { out.recs[slug] = recs[i]; });
  console.log(`[snapshot] rebuilt from KV: ${list.length} slugs`);
  return out;
}

// A film scored for the first time joins the snapshot now, not tomorrow.
async function addToSnapshot(env, rec) {
  if (!rec?.slug) return;
  if (_snap?.recs) { _snap.recs[rec.slug] = rec; _snap.byId[rec.tmdb_id] = rec; }
  try {
    const snap = await env.FILM_CACHE.get(SNAP_KEY, "json");
    if (!snap?.recs || snap.recs[rec.slug]) return;
    snap.recs[rec.slug] = rec;
    await env.FILM_CACHE.put(SNAP_KEY, JSON.stringify(snap));
    await forgetCached(SNAP_EDGE_NAME);
  } catch (err) { noteKvError(err); }
}
