// ─────────────────────────────────────────────────────────────────────────────
// Quality job (Mondays 05:30 UTC): checks that what parents see agrees with
// itself, and flags parent-sent scene times that look wrong. It changes
// nothing; problems go into Monday's report.
//
//  Scores   every checked film shows its checked scores (no drift, no AI
//           scores slipping through a year or alias mismatch)
//  Rules    verdict matches the Safety score; age is never below a checked
//           minimum; every stored AI record has valid 1–5 scores
//  Pages    a rotating sample of film pages shows the same numbers as the
//           data; the sitemap lists every checked film; /films loads
//  Times    parent scene times after the film ends, far from where the plot
//           puts the moment, parents who disagree, or one sender sending lots
// ─────────────────────────────────────────────────────────────────────────────

import { verdictFor } from "../../src/film-rules.js";
import { SCENE_MARKERS } from "../../src/scene-markers.js";
import { DAY_MS, getJson, putJson, listKeys, rotate, weekIndex } from "./util.js";

const PAGE_SAMPLE = 8;
const TIMES_PREFIX = "film:v3:times:";

export function checkFilms(checked, films) {
  const problems = [], notes = [];
  const bySlug = Object.fromEntries(films.map((f) => [f.slug, f]));
  const noRecord = [];
  for (const [slug, c] of Object.entries(checked)) {
    const f = bySlug[slug];
    if (!f || f.missing) { noRecord.push(slug); continue; }
    if (f.score_source !== "checked") {
      problems.push({ slug, msg: `Shows AI scores (${f.safe}/${f.stim}) instead of the checked ${c.toddler_safe_score}/${c.stimulation_score}. Stored record is "${f.title}" (${f.year}), checked film is ${c.year}.` });
      continue;
    }
    if (f.safe !== c.toddler_safe_score || f.stim !== c.stimulation_score) {
      problems.push({ slug, msg: `Scores drifted: page shows safety ${f.safe}, stimulation ${f.stim}; checked is ${c.toddler_safe_score}, ${c.stimulation_score}.` });
    }
    if (typeof c.min_age === "number" && f.suggested_age < c.min_age) {
      problems.push({ slug, msg: `Suggested age ${f.suggested_age}+ is below the checked minimum ${c.min_age}+.` });
    }
    if (f.verdict !== verdictFor(f.safe)) problems.push({ slug, msg: `Verdict "${f.verdict}" doesn't match safety ${f.safe}.` });
  }
  const checkedSet = new Set(Object.keys(checked));
  let ai = 0;
  for (const f of films) {
    if (f.missing || checkedSet.has(f.slug) || f.score_source === "checked") continue;
    ai++;
    if (!Number.isInteger(f.safe) || !Number.isInteger(f.stim) || f.safe < 1 || f.safe > 5 || f.stim < 1 || f.stim > 5) {
      problems.push({ slug: f.slug, msg: `Stored AI record has no valid scores (${f.safe}/${f.stim}).` });
      continue;
    }
    if (f.verdict !== verdictFor(f.safe)) problems.push({ slug: f.slug, msg: `Verdict "${f.verdict}" doesn't match safety ${f.safe}.` });
    if (f.suggested_age == null) problems.push({ slug: f.slug, msg: "No suggested age." });
    if (!f.runtime_mins || !f.poster) notes.push({ slug: f.slug, msg: `Missing ${[!f.runtime_mins && "runtime", !f.poster && "poster"].filter(Boolean).join(" and ")}.` });
  }
  if (noRecord.length) notes.push({ slug: null, msg: `${noRecord.length} checked film${noRecord.length === 1 ? " has" : "s have"} no page built yet (built on first visit): ${noRecord.slice(0, 8).join(", ")}${noRecord.length > 8 ? "…" : ""}` });
  return { problems, notes, aiRecords: ai, noRecord: noRecord.length };
}

export function scoresOnPage(html) {
  const safe = html.match(/aria-label="Safety (\d) out of 5/);
  const stim = html.match(/aria-label="Stimulation (\d) out of 5/);
  return { safe: safe ? Number(safe[1]) : null, stim: stim ? Number(stim[1]) : null };
}

async function checkPages(env, checked, films, now) {
  const problems = [];
  const site = env.SITE || "https://littlescreen.app";
  const get = (path) => env.SITE_WORKER.fetch(new Request(`${site}${path}`, { headers: { "User-Agent": "littlescreen-ops" } }));
  const bySlug = Object.fromEntries(films.filter((f) => !f.missing).map((f) => [f.slug, f]));
  const checkedBuilt = Object.keys(checked).filter((s) => bySlug[s]);
  const aiBuilt = Object.keys(bySlug).filter((s) => !checked[s]);
  const sample = [...rotate(checkedBuilt, weekIndex(now), PAGE_SAMPLE - 2), ...rotate(aiBuilt, weekIndex(now), 2)];
  for (const slug of sample) {
    try {
      const res = await get(`/film/${slug}`);
      if (res.status !== 200) { problems.push({ slug, msg: `/film/${slug} returned ${res.status}.` }); continue; }
      const shown = scoresOnPage(await res.text());
      const f = bySlug[slug];
      if (shown.safe !== f.safe || shown.stim !== f.stim) {
        problems.push({ slug, msg: `Page shows ${shown.safe}/${shown.stim} but the data says ${f.safe}/${f.stim}.` });
      }
    } catch (err) { problems.push({ slug, msg: `Couldn't load page: ${err?.message || err}` }); }
  }
  try {
    const res = await get("/sitemap.xml");
    const xml = res.ok ? await res.text() : "";
    const missing = Object.keys(checked).filter((s) => !xml.includes(`/film/${s}<`));
    if (!res.ok) problems.push({ slug: null, msg: `/sitemap.xml returned ${res.status}.` });
    else if (missing.length) problems.push({ slug: null, msg: `Sitemap is missing ${missing.length} checked film${missing.length === 1 ? "" : "s"}: ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? "…" : ""}` });
  } catch (err) { problems.push({ slug: null, msg: `Couldn't load sitemap: ${err?.message || err}` }); }
  try {
    const res = await get("/films");
    if (res.status !== 200) problems.push({ slug: null, msg: `/films returned ${res.status}.` });
  } catch (err) { problems.push({ slug: null, msg: `Couldn't load /films: ${err?.message || err}` }); }
  return { problems, pagesChecked: sample.length + 2 };
}

// Odd parent-sent scene times for one film. `subs` as stored in
// film:v3:times:<id>; `runtimeMins` from the film record; `markers` the
// film's sourced moments (src/scene-markers.js) or null.
export function oddTimes(subs, runtimeMins, markers, since) {
  const out = [];
  const runtime = runtimeMins ? runtimeMins * 60 : null;
  const moments = Object.fromEntries((markers?.moments || []).map((m) => [m.id, m]));
  for (const s of subs) {
    const isNew = !since || (s.at && s.at >= since);
    if (runtime && s.t > runtime + 60) out.push({ ...s, isNew, why: "after the film ends" });
    else if (runtime && moments[s.m]?.p != null) {
      const at = (s.t / runtime) * 100;
      if (Math.abs(at - moments[s.m].p) > 30) out.push({ ...s, isNew, why: `${Math.round(at)}% through, but the plot puts it about ${moments[s.m].p}% through` });
    }
  }
  // Parents who disagree: two or more times for one moment, none within 5 min of another.
  const groups = {};
  for (const s of subs) (groups[s.m === "other" ? `other:${s.type}` : s.m] ||= []).push(s);
  for (const [key, list] of Object.entries(groups)) {
    if (list.length < 2 || key.startsWith("other:")) continue;
    const ts = list.map((s) => s.t).sort((a, b) => a - b);
    const close = ts.some((t, i) => i && t - ts[i - 1] <= 300);
    if (!close) out.push({ m: key, t: null, isNew: list.some((s) => !since || (s.at && s.at >= since)), why: `${list.length} parents gave times for this moment that are all more than 5 minutes apart` });
  }
  return out;
}

async function checkTimes(env, films, now) {
  const since = new Date(new Date(now).getTime() - 8 * DAY_MS).toISOString().slice(0, 10);
  const keys = await listKeys(env.FILM_CACHE, TIMES_PREFIX, 200);
  const byId = Object.fromEntries(films.filter((f) => !f.missing).map((f) => [String(f.tmdb_id), f]));
  const flagged = [];
  const senders = {};
  let total = 0, recent = 0;
  for (const key of keys) {
    const id = key.slice(TIMES_PREFIX.length);
    const subs = (await getJson(env.FILM_CACHE, key))?.subs || [];
    total += subs.length;
    for (const s of subs) if (s.at >= since) { recent++; senders[s.h] = (senders[s.h] || 0) + 1; }
    const f = byId[id];
    const markerSlug = f ? Object.keys(SCENE_MARKERS).find((k) => k === f.slug || k === f.record_slug) : null;
    const odd = oddTimes(subs, f?.runtime_mins, markerSlug ? SCENE_MARKERS[markerSlug] : null, since);
    if (odd.length) flagged.push({ tmdb_id: id, slug: f?.slug || null, title: f?.title || `TMDB ${id}`, odd });
  }
  const busy = Object.entries(senders).filter(([, n]) => n > 8).map(([h, n]) => ({ h, n }));
  return { films: keys.length, total, recent, flagged, busySenders: busy };
}

export async function runQuality(env, now = new Date()) {
  const checked = await env.BRIDGE.checkedScores();
  const stored = await env.BRIDGE.storedSlugs();
  const slugs = [...new Set([...Object.keys(checked), ...stored])].slice(0, 400);
  const films = await env.BRIDGE.presentFilms(slugs);
  const data = checkFilms(checked, films);
  const pages = await checkPages(env, checked, films, now);
  let times;
  try { times = await checkTimes(env, films, now); }
  catch (err) { times = { error: String(err?.message || err) }; }
  const problems = [...data.problems, ...pages.problems];
  const result = {
    at: new Date(now).toISOString(), ok: problems.length === 0,
    counts: { checked: Object.keys(checked).length, approved: Object.values(checked).filter((e) => e.approved_via).length, aiRecords: data.aiRecords, noRecord: data.noRecord, pagesChecked: pages.pagesChecked },
    problems, notes: data.notes, times,
  };
  await putJson(env.OPS, "quality:last", result);
  return result;
}
