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

export async function readFilmById(env, tmdbId) {
  if (!tmdbId) return null;
  try {
    const raw = await env.FILM_CACHE.get(recKey(tmdbId));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export async function readFilmBySlug(env, slug) {
  if (!slug) return null;
  try {
    const id = await env.FILM_CACHE.get(aliasKey(slug));
    const rec = id ? await readFilmById(env, id) : null;
    // A slug that belongs to a checked film must point at that film, not a
    // same-titled one from another year (the-snowman once pointed at the 2017
    // thriller). Treat a mismatch as missing so the page re-resolves via TMDB
    // with the checked year and re-links the slug.
    const fx = rec ? getFixedScore(slug) : null;
    if (fx?.year && Number(rec.year) && Math.abs(Number(rec.year) - fx.year) > 1) return null;
    return rec;
  } catch { return null; }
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
  } catch {}
  await linkSlug(env, rec.slug, rec.tmdb_id);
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
  } catch {}
  return out.slice(0, limit);
}
