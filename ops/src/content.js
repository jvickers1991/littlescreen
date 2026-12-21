// ─────────────────────────────────────────────────────────────────────────────
// Content job (Mondays 06:30 UTC): finds films worth checking and drafts
// scores for them into the approval queue. Nothing here reaches the site:
// a draft only goes live when James approves it on its review page.
//
// Where candidates come from:
//   1. New UK releases rated U or PG (cinema, digital or physical), family or
//      animation, released in the last four weeks or the next three.
//   2. The titles parents searched for most this week that have no checked
//      score yet.
// Each draft starts from the film's BBFC rating and content descriptors as
// TMDB lists them, and Gemini writes a first pass against the same rubric as
// /how-we-score. James can change any score before approving.
// ─────────────────────────────────────────────────────────────────────────────

import { SAFETY_RUBRIC, WRITING_RULES, POSITIVE_TAGS, WARNING_TAGS, clampScore, cleanTags, cleanText } from "../../src/film-rules.js";
import { DAY_MS, isoDate, slugify, getJson, putJson, listKeys } from "./util.js";

export const MAX_DRAFTS_PER_WEEK = 4;
const RELEASE_CERTS = ["U", "PG"];
const SEARCH_CERTS = ["U", "PG", "12A", "12"]; // a 12A search still deserves an answer ("too scary")
const DRAFT_TTL_S = 120 * 24 * 60 * 60;       // rejected/approved drafts are remembered for 4 months

export const STIM_RUBRIC = `STIMULATION SCORE RUBRIC (stimulation_score): how busy the film is for a young child's senses, not how scary.
1 = Very calm: long quiet scenes, soft music, few cuts.
2 = Gentle: mostly calm with a few lively scenes.
3 = Moderate: typical modern family film pacing with some loud or fast set pieces.
4 = High energy: fast cutting, loud music and action for much of the film.
5 = Very intense: relentless pace, flashing colour, constant noise.`;

// Words that make a film a known title for us: checked slugs, their titles and aliases.
export function knownSlugs(checked) {
  const s = new Set();
  for (const [slug, e] of Object.entries(checked || {})) {
    s.add(slug);
    if (e?.title) s.add(slugify(e.title));
    for (const a of e?.aliases || []) s.add(a);
  }
  return s;
}

// Week-on-week search counts. SEARCHES holds running totals (title:<x> →
// {title, count}); the snapshot from last week turns them into this week's.
export async function weeklySearches(env, now, maxKeys = 300) {
  const keys = await listKeys(env.SEARCHES, "title:", maxKeys);
  const rows = (await Promise.all(keys.map(async (k) => [k, await getJson(env.SEARCHES, k)])))
    .filter(([, v]) => v && v.title);
  const snap = await getJson(env.OPS, "searches:snapshot", null);
  const prev = snap?.counts || {};
  const counts = {};
  const top = rows.map(([k, v]) => {
    counts[k] = v.count || 0;
    return { title: v.title, total: v.count || 0, week: snap ? Math.max(0, (v.count || 0) - (prev[k] || 0)) : null };
  }).sort((a, b) => (b.week ?? 0) - (a.week ?? 0) || b.total - a.total);
  const result = {
    at: new Date(now).toISOString(),
    since: snap?.at || null,
    total_week: snap ? top.reduce((n, r) => n + (r.week || 0), 0) : null,
    titles: rows.length,
    top: top.slice(0, 15),
  };
  await putJson(env.OPS, "searches:snapshot", { at: result.at, counts });
  await putJson(env.OPS, "searches:week", result);
  return result;
}

function ukCertificate(releaseDates) {
  const gb = (releaseDates?.results || []).find((r) => r.iso_3166_1 === "GB");
  const rows = (gb?.release_dates || []).filter((r) => r.certification);
  const cert = rows[0]?.certification || null;
  const descriptors = [...new Set(rows.flatMap((r) => r.descriptors || []).map(String))];
  return { cert, descriptors };
}

export function draftSchema() {
  return {
    type: "object",
    properties: {
      toddler_safe_score: { type: "integer", minimum: 1, maximum: 5 },
      stimulation_score:  { type: "integer", minimum: 1, maximum: 5 },
      min_age:            { type: "integer", minimum: 2, maximum: 6 },
      summary:            { type: "string" },
      safe_reason:        { type: "string" },
      stim_reason:        { type: "string" },
      scary_moments:      { type: "array", items: { type: "string" } },
      parent_note:        { type: "string" },
      positive_tags:      { type: "array", items: { type: "string", enum: Object.keys(POSITIVE_TAGS) } },
      warning_tags:       { type: "array", items: { type: "string", enum: Object.keys(WARNING_TAGS) } },
      confidence:         { type: "string", enum: ["low", "medium", "high"] },
      unsure_about:       { type: "string" },
    },
    required: ["toddler_safe_score", "stimulation_score", "min_age", "summary", "safe_reason", "stim_reason",
      "scary_moments", "parent_note", "positive_tags", "warning_tags", "confidence", "unsure_about"],
  };
}

// A few checked films across the score range, as calibration for the model.
function anchors(checked) {
  const list = Object.values(checked || {}).filter((e) => e && !e.approved_via);
  const pick = [];
  for (const s of [5, 4, 3, 2]) { const e = list.find((x) => x.toddler_safe_score === s && !pick.includes(x)); if (e) pick.push(e); }
  for (const t of [1, 3, 5]) { const e = list.find((x) => x.stimulation_score === t && !pick.includes(x)); if (e) pick.push(e); }
  return pick.map((e) => `- ${e.title} (${e.year}, BBFC ${e.bbfc || "?"}): safety ${e.toddler_safe_score}, stimulation ${e.stimulation_score}, from age ${e.min_age}`).join("\n");
}

export function draftPrompt(facts, checked) {
  return `You are drafting scores for Little Screen, a UK guide that helps parents of children aged 0 to 6 choose films.
A person will check your draft before anything is published, so be honest about what you do not know.

FILM
Title: ${facts.title} (${facts.year || "year unknown"})
UK (BBFC) rating: ${facts.bbfc || "not listed"}
BBFC content advice: ${facts.bbfc_advice || "not listed"}
Genres: ${(facts.genres || []).join(", ") || "unknown"}
Synopsis: ${facts.overview || "none"}

${SAFETY_RUBRIC}

${STIM_RUBRIC}

CALIBRATION (films already checked by hand):
${anchors(checked)}

min_age: the youngest age (2 to 6) you would suggest. A BBFC PG film is rarely below 3.
safe_reason and stim_reason: one or two sentences each, saying what in the film led to the score.
scary_moments: up to four short descriptions of moments a young child may find frightening or upsetting. Only list moments you are confident happen in this film; an empty list is better than a guess.
confidence: high only if you know this specific film well; low if you are relying on the synopsis and rating.
unsure_about: one sentence on what a checker should verify, or "nothing".
${WRITING_RULES}
Return JSON only.`;
}

export function cleanDraft(raw) {
  let d = raw;
  if (typeof raw === "string") { try { d = JSON.parse(raw); } catch { return null; } }
  if (!d || typeof d !== "object" || d.error) return null;
  const safe = clampScore(d.toddler_safe_score), stim = clampScore(d.stimulation_score);
  if (!safe || !stim) return null;
  const age = Math.round(Number(d.min_age));
  return {
    toddler_safe_score: safe,
    stimulation_score: stim,
    min_age: age >= 2 && age <= 6 ? age : null,
    summary: cleanText(d.summary, 2),
    safe_reason: cleanText(d.safe_reason, 2),
    stim_reason: cleanText(d.stim_reason, 2),
    scary_moments: (Array.isArray(d.scary_moments) ? d.scary_moments : []).map((s) => cleanText(String(s), 1)).filter(Boolean).slice(0, 4),
    parent_note: cleanText(d.parent_note, 1),
    positive_tags: cleanTags(d.positive_tags, POSITIVE_TAGS),
    warning_tags: cleanTags(d.warning_tags, WARNING_TAGS),
    confidence: ["low", "medium", "high"].includes(d.confidence) ? d.confidence : "low",
    unsure_about: cleanText(String(d.unsure_about || ""), 1),
  };
}

async function existingDraftIds(env) {
  const keys = await listKeys(env.OPS, "draft:", 1000);
  return new Set(keys.map((k) => k.slice(6)));
}

export async function findCandidates(env, now, checked, searches) {
  const known = knownSlugs(checked);
  const drafted = await existingDraftIds(env);
  const seen = new Set();
  const fresh = (id, title) => id && !drafted.has(String(id)) && !seen.has(id) && !known.has(slugify(title));
  const releases = [], searched = [];

  const disc = await env.BRIDGE.tmdb("/discover/movie", {
    region: "GB", language: "en-GB", include_adult: "false",
    "release_date.gte": isoDate(new Date(now).getTime() - 28 * DAY_MS),
    "release_date.lte": isoDate(new Date(now).getTime() + 21 * DAY_MS),
    with_release_type: "2|3|4|5", certification_country: "GB", certification: RELEASE_CERTS.join("|"),
    with_genres: "16|10751", sort_by: "popularity.desc",
  });
  for (const r of disc?.results || []) {
    if (!fresh(r.id, r.title)) continue;
    seen.add(r.id);
    releases.push({ tmdb_id: r.id, title: r.title, reason: "New UK U/PG release", certs: RELEASE_CERTS });
    if (releases.length >= MAX_DRAFTS_PER_WEEK) break;
  }

  let lookups = 0;
  for (const s of searches?.top || []) {
    if (searched.length >= MAX_DRAFTS_PER_WEEK || lookups >= 6) break;
    if (known.has(slugify(s.title))) continue;
    lookups++;
    const res = await env.BRIDGE.tmdb("/search/movie", { query: s.title, region: "GB", language: "en-GB", include_adult: "false" });
    const hit = (res?.results || []).find((r) => (r.vote_count || 0) >= 20) || null;
    if (!hit || !fresh(hit.id, hit.title)) continue;
    seen.add(hit.id);
    const why = s.week != null ? `Searched ${s.week} time${s.week === 1 ? "" : "s"} this week (${s.total} in all)` : `Searched ${s.total} times in all`;
    searched.push({ tmdb_id: hit.id, title: hit.title, reason: why, certs: SEARCH_CERTS });
  }

  // Half from each source, then fill from whichever has more.
  const half = Math.ceil(MAX_DRAFTS_PER_WEEK / 2);
  const out = [...releases.slice(0, half), ...searched.slice(0, half)];
  for (const c of [...releases.slice(half), ...searched.slice(half)]) if (out.length < MAX_DRAFTS_PER_WEEK) out.push(c);
  return out;
}

export async function draftFilm(env, cand, checked, now) {
  const [detail, rd] = await Promise.all([
    env.BRIDGE.tmdb(`/movie/${cand.tmdb_id}`, { language: "en-GB" }),
    env.BRIDGE.tmdb(`/movie/${cand.tmdb_id}/release_dates`, {}),
  ]);
  if (!detail) return { skipped: "TMDB had no details" };
  const { cert, descriptors } = ukCertificate(rd);
  if (cert && !cand.certs.includes(cert)) return { skipped: `rated ${cert}` };
  const facts = {
    tmdb_id: detail.id,
    title: detail.title,
    original_title: detail.original_title,
    year: Number((detail.release_date || "").slice(0, 4)) || null,
    release_date: detail.release_date || null,
    runtime_mins: detail.runtime || null,
    overview: detail.overview || "",
    genres: (detail.genres || []).map((g) => g.name),
    poster_url: detail.poster_path ? `https://image.tmdb.org/t/p/w342${detail.poster_path}` : null,
    bbfc: cert,
    bbfc_advice: descriptors.join(", ") || null,
  };
  const raw = await env.BRIDGE.gemini(draftPrompt(facts, checked), draftSchema());
  const draft = cleanDraft(raw);
  if (!draft) return { skipped: "the model gave no usable draft", raw: typeof raw === "string" ? raw.slice(0, 200) : raw };
  const rec = {
    id: String(facts.tmdb_id), status: "pending", reason: cand.reason,
    created: new Date(now).toISOString(), slug: slugify(facts.title), facts, draft,
  };
  await putJson(env.OPS, `draft:${rec.id}`, rec, { expirationTtl: DRAFT_TTL_S });
  return { drafted: rec.id, title: facts.title };
}

export async function runContent(env, now = new Date()) {
  const checked = await env.BRIDGE.checkedScores();
  const searches = await weeklySearches(env, now);
  const cands = await findCandidates(env, now, checked, searches);
  const results = [];
  for (const c of cands) {
    try { results.push({ title: c.title, ...(await draftFilm(env, c, checked, now)) }); }
    catch (err) { results.push({ title: c.title, error: String(err?.message || err).slice(0, 200) }); }
  }
  const summary = { at: new Date(now).toISOString(), candidates: cands.length, results };
  await putJson(env.OPS, "content:last", summary);
  return summary;
}

export async function pendingDrafts(env) {
  const keys = await listKeys(env.OPS, "draft:", 200);
  const all = await Promise.all(keys.map((k) => getJson(env.OPS, k)));
  return all.filter((d) => d && d.status === "pending").sort((a, b) => a.created.localeCompare(b.created));
}
