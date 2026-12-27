// ─────────────────────────────────────────────────────────────────────────────
// TV shows: /tv (Browse), /tv/<slug> show guides, two TV list pages,
// GET /api/tv-search, and sitemap rows.
//
// Scores, verdict, age and tags all come from the checked entries in
// src/tv-shows.js. TV never asks the AI for a score: a show we haven't checked
// gets no score, and the request is counted (SEARCHES KV, "tvreq:<slug>") so
// the most-wanted shows can be checked next.
//
// TMDB supplies facts only (poster, first air date, seasons, episode length,
// UK streaming). They're cached in FILM_CACHE as tv:v1:facts:<slug> for 7 days;
// the page still renders without them.
// ─────────────────────────────────────────────────────────────────────────────

import { cachedJson } from "./edge-cache.js";
import { TV_SHOWS, TV_REVIEWED, getTvShow, allTvShows, tvSlug } from "./tv-shows.js";
import { suggestedAge, VERDICTS, POSITIVE_TAGS, WARNING_TAGS, platformUrl } from "./film-rules.js";
import { FILM_THEME_HEAD, filmScoreMeters } from "./film-theme.js";
import { readTaps, tapsHeadline, tapsSectionHtml, TAPS_CSS, TAPS_LINK } from "./parent-taps.js";
import { madeAttr, madeFilterBar } from "./made-in.js";
import { regionOf, usFacts } from "./region.js";
import { shell, esc, jsonLd, breadcrumbs, html, kindSwitch, LOW_STIM_PATH, LOW_STIM_H1 } from "./seo.js";

const SITE = "https://littlescreen.app";
const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG = "https://image.tmdb.org/t/p/w342";
const FACTS_TTL = 7 * 24 * 3600;

// Same short names the film pages use.
const PROVIDER_NAMES = {
  "Netflix basic with Ads": "Netflix", "Amazon Prime Video": "Prime Video", "Amazon Prime Video with Ads": "Prime Video",
  "Disney Plus": "Disney+", "BBC iPlayer": "BBC iPlayer", "ITVX": "ITVX", "Channel 4": "Channel 4", "My5": "My5",
  "Sky Go": "Sky Go", "Now TV": "NOW", "NOW": "NOW", "Apple TV Plus": "Apple TV+", "Paramount Plus": "Paramount+",
};

// ── Shared helpers ─────────────────────────────────────────────────────────

export function showAge(s) { return suggestedAge(s) ?? 5; }

function stimWord(t) {
  return t <= 1 ? "very calm" : t === 2 ? "gentle" : t === 3 ? "moderately paced" : t === 4 ? "high energy" : "very intense";
}

function warnList(s) {
  return (s.warning_tags || []).map((t) => WARNING_TAGS[t]).filter(Boolean);
}

function ageAnswer(s, age) {
  const min = showAge(s);
  const stim = s.stimulation_score;
  const stimTxt = stim >= 4 ? ` It is ${stimWord(stim)} (stimulation ${stim}/5), so it suits a daytime watch better than winding down before bed.` : "";
  const ep = s.episodes?.length ? ` Episodes to know about: ${s.episodes.map((e) => e.title).join(", ")}.` : "";
  if (age >= min) {
    return { label: "Usually fine", text: `Most ${age} year olds are fine with ${s.title}: it scores ${s.toddler_safe_score}/5 for toddler safety and ${stim}/5 for stimulation.${stimTxt}${age === min ? ep : ""}` };
  }
  if (age === min - 1) {
    return { label: "Watch together", text: `Some ${age} year olds will be fine and some will find it a lot. We suggest ${min}+ for ${s.title}. ${s.safe_reason}${stimTxt}` };
  }
  return { label: "Probably wait", text: `We'd suggest waiting: ${s.title} suits children from about age ${min}. ${s.safe_reason}` };
}

function csmLine(s) {
  return `Common Sense Media: age ${s.csm_age}+, violence and scariness "${s.csm_scary}"`;
}

// ── TMDB facts (cached) ────────────────────────────────────────────────────

async function tmdbJson(env, path, params = {}) {
  if (!env.TMDB_API_KEY) return null;
  const q = new URLSearchParams({ api_key: env.TMDB_API_KEY, ...params });
  try {
    const r = await fetch(`${TMDB_BASE}${path}?${q}`);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

function airYear(r) { return Number(String(r?.first_air_date || "").slice(0, 4)) || null; }

// Pick the TMDB series that matches the checked show: same name, first aired
// within two years of the checked year (so remakes and spin-offs are skipped).
function pickSeries(results, s) {
  const want = [s.title, ...(s.aliases || [])].map(tvSlug);
  const ok = (results || []).filter((r) => {
    const y = airYear(r);
    return (!s.year || !y || Math.abs(y - s.year) <= 2);
  });
  return ok.find((r) => want.includes(tvSlug(r.name)) || want.includes(tvSlug(r.original_name)))
    || ok.find((r) => tvSlug(r.name).includes(want[0]) || want[0].includes(tvSlug(r.name)))
    || null;
}

// Memoised and kept in the free Cache API for 6 hours per location, so a TV
// page view normally costs no KV read.
export async function tvFacts(env, slug, s) {
  return cachedJson(`tv-facts-v1/${slug}`, 6 * 3600, () => tvFactsFromKv(env, slug, s));
}

async function tvFactsFromKv(env, slug, s) {
  const key = `tv:v1:facts:${slug}`;
  try {
    const cached = await env.FILM_CACHE.get(key, "json");
    if (cached) return cached;
  } catch {}
  const search = await tmdbJson(env, "/search/tv", { query: s.title, language: "en-GB" });
  const hit = pickSeries(search?.results, s);
  if (!hit) return null;
  const [d, p] = await Promise.all([
    tmdbJson(env, `/tv/${hit.id}`, { language: "en-GB" }),
    tmdbJson(env, `/tv/${hit.id}/watch/providers`),
  ]);
  const runtimes = (d?.episode_run_time || []).filter((n) => Number.isInteger(n) && n > 0);
  const facts = {
    tmdb_id: hit.id,
    first_air_year: airYear(d || hit),
    last_air_year: Number(String(d?.last_air_date || "").slice(0, 4)) || null,
    in_production: !!d?.in_production,
    seasons: d?.number_of_seasons || null,
    episodes: d?.number_of_episodes || null,
    episode_mins: runtimes.length ? Math.min(...runtimes) : null,
    networks: (d?.networks || []).map((n) => n.name).slice(0, 3),
    poster_url: (d?.poster_path || hit.poster_path) ? `${TMDB_IMG}${d?.poster_path || hit.poster_path}` : null,
    streaming_platforms: (p?.results?.GB?.flatrate || [])
      .map((x) => PROVIDER_NAMES[x.provider_name] || x.provider_name)
      .filter((n) => !/\bchannel\b|with ads/i.test(n))
      .filter((v, i, a) => a.indexOf(v) === i),
  };
  try { await env.FILM_CACHE.put(key, JSON.stringify(facts), { expirationTtl: FACTS_TTL }); } catch {}
  return facts;
}

// ── /api/tv-search ─────────────────────────────────────────────────────────
// GET ?q=bluey → { match: { slug, title, ... } } or { match: null }.
// GET ?list=1  → every checked show (for the homepage autocomplete).

export async function handleTvSearch(req, env, { jsonResponse, checkRateLimit }) {
  const url = new URL(req.url);
  if (url.searchParams.get("list")) {
    const list = allTvShows().map((s) => ({ t: s.title, y: s.year, slug: s.slug })).sort((a, b) => a.t.localeCompare(b.t));
    return jsonResponse(list, req, { headers: { "Cache-Control": "public, max-age=3600" } });
  }
  const q = String(url.searchParams.get("q") || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 80);
  if (!q) return jsonResponse({ error: "q is required" }, req, { status: 400 });
  const s = getTvShow(q);
  if (s) {
    return jsonResponse({ match: { slug: s.slug, title: s.title, toddler_safe_score: s.toddler_safe_score, stimulation_score: s.stimulation_score, age: showAge(s), verdict: s.verdict, parent_note: s.parent_note } }, req);
  }
  // Not checked: count the request so the most-wanted shows get checked next.
  try {
    if (await checkRateLimit(env, req, "searches")) {
      const key = "tvreq:" + tvSlug(q).slice(0, 60);
      const raw = await env.SEARCHES.get(key);
      const entry = raw ? JSON.parse(raw) : { title: q, count: 0 };
      entry.count += 1;
      entry.last = new Date().toISOString().slice(0, 10);
      await env.SEARCHES.put(key, JSON.stringify(entry));
    }
  } catch {}
  return jsonResponse({ match: null }, req);
}

// ── Cards and page CSS ─────────────────────────────────────────────────────

const TV_CSS = `<style>
.tv-chip-row{display:flex;flex-wrap:wrap;gap:6px}
.eps{list-style:none;display:flex;flex-direction:column;gap:10px}
.eps li{background:#FBF5EA;border:1px solid #E9DFCC;border-radius:10px;padding:10px 14px;font-size:14px;color:#4A4660;line-height:1.55}
.src{font-size:13px;color:#5C5870;line-height:1.7}.src a{color:#4A6A90}
.tv-hero{display:grid;grid-template-columns:180px 1fr;gap:28px;margin-bottom:28px}
@media(max-width:600px){.tv-hero{grid-template-columns:1fr}.tv-hero .poster{max-width:150px}}
.tv-hero .poster{width:100%;border-radius:12px;overflow:hidden;background:#F4ECDD;aspect-ratio:2/3}
.tv-hero .poster img{width:100%;height:100%;object-fit:cover}
.tv-meta{font-size:14px;color:#6B6780;display:flex;gap:12px;flex-wrap:wrap;margin:6px 0 12px}
.verdict{display:inline-flex;align-items:center;padding:6px 14px;border-radius:100px;font-size:14px;font-weight:700;border:1px solid}
.verdict.great{color:#3F6B4F;background:#E1ECE4;border-color:#C9DCCD}.verdict.good{color:#9A4F16;background:#FBE3CC;border-color:#F3CFAA}.verdict.caution{color:#B5452F;background:#F8DCD5;border-color:#EFC1B5}
.section{background:#FFFFFF;border:1px solid #E9DFCC;border-radius:14px;padding:22px;margin-bottom:18px}
.section-title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:#6B6780;margin-bottom:14px;font-family:'Nunito',sans-serif}
.tags{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.tag{padding:5px 12px;border-radius:14px;font-size:13px;font-weight:600}
.tag-pos{background:#E1ECE4;color:#3F6B4F}.tag-warn{background:#FBE3CC;color:#9A4F16}
.stream{display:flex;flex-wrap:wrap;gap:8px}.stream a,.stream span{background:#F4ECDD;border:1px solid #E9DFCC;border-radius:8px;padding:5px 12px;font-size:13px;color:#4A4660}
.pill{display:inline-block;background:#F4ECDD;border:1px solid #E9DFCC;border-radius:100px;padding:6px 14px;font-size:14px;color:#2E2A3F;margin:0 8px 8px 0}
${TAPS_CSS}</style>`;

function showCard(s) {
  return `<li class="card"${madeAttr("tv", s.slug)}><a href="/tv/${esc(s.slug)}">
  <div class="thumb" aria-hidden="true">📺</div>
  <div class="info">
    <h3>${esc(s.title)} <span class="yr">(TV, ${esc(s.year)})</span></h3>
    <div class="chips"><span class="chip safe">Safety ${s.toddler_safe_score}/5</span><span class="chip stim">Stimulation ${s.stimulation_score}/5</span><span class="chip age">Age ${showAge(s)}+</span><span class="chip ok">✓ Checked</span></div>
    <p>${esc(s.parent_note)}</p>
  </div></a></li>`;
}

const TV_SCORE_NOTE = `<div class="note"><strong>How to read the scores.</strong> Safety (1–5): 5 means nothing likely to frighten a 2–4 year old. Stimulation (1–5) is about pace, noise and visual intensity: 1 is very calm, 5 is very intense. We score the whole series, not single episodes, and name episodes worth knowing about where a published source does. The BBFC doesn't rate most TV, so Safety starts from Common Sense Media's review of each show; Stimulation is our own judgement against the same rubric we use for films. <a href="/how-we-score">How we score</a> · <a href="/stimulation">Why stimulation matters</a></div>`;

// ── List pages ─────────────────────────────────────────────────────────────

const byCalmest = (a, b) => a.stimulation_score - b.stimulation_score || b.toddler_safe_score - a.toddler_safe_score || a.title.localeCompare(b.title);

export const TV_LIST_PAGES = {
  "/calm-tv-shows-for-toddlers": {
    h1: "Calm TV shows for toddlers",
    title: "Calm, low-stimulation TV shows for toddlers (UK) | Little Screen",
    description: "Slow, gentle preschool TV shows rated for stimulation (pace, noise and visual intensity) and toddler safety, with where to watch in the UK.",
    intro: "These shows score 1 or 2 out of 5 on our Stimulation Score: slower scenes, quieter sound and fewer rapid cuts. All of them score 4 or 5 for toddler safety, so they work well for winding down.",
    filter: (s) => s.stimulation_score <= 2 && s.toddler_safe_score >= 4,
    sort: byCalmest,
  },
  "/overstimulating-kids-tv-shows": {
    h1: "Which kids' TV shows are the most stimulating?",
    title: "Overstimulating kids' TV shows: the fast-paced list | Little Screen",
    description: "Preschool TV shows with the fastest pace, loudest sound and busiest visuals, from CoComelon to PJ Masks, with calmer swaps for each.",
    intro: "These shows score 4 or 5 out of 5 on our Stimulation Score: fast cuts, loud music or nonstop action. None of them is necessarily bad, and most are safe in content. They are just better for a daytime watch than for winding down. For calmer options, see our calm TV shows list.",
    filter: (s) => s.stimulation_score >= 4,
    sort: (a, b) => b.stimulation_score - a.stimulation_score || a.title.localeCompare(b.title),
  },
};

function otherTvLists(current) {
  const links = Object.entries(TV_LIST_PAGES).filter(([p]) => p !== current).map(([p, c]) => `<li><a href="${p}">${esc(c.h1)}</a></li>`);
  links.push(`<li><a href="${LOW_STIM_PATH}">${LOW_STIM_H1}</a></li>`, `<li><a href="/tv">All TV show guides A–Z</a></li>`, `<li><a href="/calm-films-for-toddlers">Calm films for toddlers</a></li>`);
  return `<h2>More lists</h2><ul class="more">${links.join("")}</ul>`;
}

export function handleTvListPage(path) {
  const cfg = TV_LIST_PAGES[path];
  const list = allTvShows().filter(cfg.filter).sort(cfg.sort);
  const ld = [
    breadcrumbs([["Little Screen", "/"], ["TV guides", "/tv"], [cfg.h1, path]]),
    { "@context": "https://schema.org", "@type": "ItemList", name: cfg.h1, numberOfItems: list.length,
      itemListElement: list.map((s, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/tv/${s.slug}`, name: s.title })) },
  ];
  const body = `<nav class="crumbs"><a href="/">Home</a> › <a href="/tv">TV guides</a> › ${esc(cfg.h1)}</nav>
<h1>${esc(cfg.h1)}</h1>
<p class="lede">${esc(cfg.intro)}</p>
${TV_SCORE_NOTE}
${madeFilterBar("tv")}
<ul class="cards">${list.map(showCard).join("")}</ul>
${otherTvLists(path)}`;
  return html(shell({ title: cfg.title, description: cfg.description, path, ld, body }));
}

// ── /tv index ──────────────────────────────────────────────────────────────

export function handleTvIndex() {
  const path = "/tv";
  const all = allTvShows().sort((a, b) => a.title.replace(/^the /i, "").localeCompare(b.title.replace(/^the /i, "")));
  const calmest = allTvShows().filter((s) => s.stimulation_score === 1).sort(byCalmest);
  const ld = [
    breadcrumbs([["Little Screen", "/"], ["TV guides", path]]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: "TV show guides for parents of toddlers", url: SITE + path,
      hasPart: all.map((s) => ({ "@type": "WebPage", url: `${SITE}/tv/${s.slug}`, name: `Is ${s.title} OK for toddlers?` })) },
  ];
  const body = `<nav class="crumbs"><a href="/">Home</a> › TV guides</nav>
${kindSwitch("tv")}
<h1>TV show guides for parents of toddlers</h1>
<p class="lede">Is it scary? Is it too fast and loud? What age is it for? We've checked ${all.length} of the most-watched preschool shows, from Bluey and Hey Duggee to CoComelon and PAW Patrol.</p>
${madeFilterBar("tv")}
${TV_SCORE_NOTE}
<h2>Lists</h2>
<ul class="more">${Object.entries(TV_LIST_PAGES).map(([p, c]) => `<li><a href="${p}">${esc(c.h1)}</a></li>`).join("")}<li><a href="${LOW_STIM_PATH}">${LOW_STIM_H1}</a></li></ul>
<h2>The calmest shows</h2>
<ul class="cards">${calmest.slice(0, 6).map(showCard).join("")}</ul>
<h2>All TV show guides A–Z</h2>
<ul class="az">${all.map((s) => `<li${madeAttr("tv", s.slug)}><a href="/tv/${esc(s.slug)}">${esc(s.title)}</a> <span style="color:#6B6780;font-size:13px">· age ${showAge(s)}+ · stimulation ${s.stimulation_score}/5</span></li>`).join("")}</ul>
<p class="lede" style="margin-top:24px">Can't see your show? <a href="/?kind=tv">Search for it</a> and we'll add the most-asked-for shows next.</p>`;
  return html(shell({
    title: "TV show guides for parents of toddlers and pre-schoolers | Little Screen",
    description: "Is Bluey, Peppa Pig or CoComelon OK for toddlers? Safety and stimulation scores for 40 preschool TV shows, with episodes to know about.",
    path, ld, body,
  }));
}

// ── /tv/<slug> ─────────────────────────────────────────────────────────────

function similarShows(s) {
  return allTvShows()
    .filter((o) => o.slug !== s.slug)
    .map((o) => ({ o, d: Math.abs(o.stimulation_score - s.stimulation_score) * 2 + Math.abs(o.toddler_safe_score - s.toddler_safe_score) + (o.stimulation_score > s.stimulation_score ? 1 : 0) }))
    .sort((a, b) => a.d - b.d || a.o.stimulation_score - b.o.stimulation_score || a.o.title.localeCompare(b.o.title))
    .slice(0, 6).map(({ o }) => o);
}

function calmerSwaps(s) {
  if (s.stimulation_score < 3) return [];
  return allTvShows().filter((o) => o.stimulation_score <= 2 && o.toddler_safe_score >= 4 && o.slug !== s.slug)
    .sort((a, b) => a.stimulation_score - b.stimulation_score || a.title.localeCompare(b.title))
    .slice(0, 4);
}

export async function handleTvPage(request, env, slug, ctx) {
  const s = getTvShow(slug);
  if (!s) {
    return html404(slug);
  }
  if (s.slug !== slug) return Response.redirect(`${new URL(request.url).origin}/tv/${s.slug}`, 301);
  let facts = null;
  try { facts = await tvFacts(env, s.slug, s); } catch {}
  let f = facts || {};
  const region = regionOf(request);
  if (region === "us") {
    const us = await usFacts(env, "tv", f.tmdb_id);
    f = { ...f, us_rating: us?.rating || null, streaming_platforms: us?.streaming || [] };
  }
  const taps = await readTaps(env, "tv", s.slug);
  const age = showAge(s);
  const v = VERDICTS[s.verdict] || VERDICTS.good;
  const path = `/tv/${s.slug}`;
  const reviewed = new Date(s.reviewed).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const years = f.first_air_year ? `${f.first_air_year}${f.in_production ? "–" : f.last_air_year && f.last_air_year !== f.first_air_year ? `–${f.last_air_year}` : ""}` : String(s.year);
  const meta = [
    `TV series · ${years}`,
    f.episode_mins ? `${f.episode_mins} min episodes` : "",
    f.seasons ? `${f.seasons} series` : "",
    f.networks?.length ? f.networks.join(", ") : "",
    f.us_rating ? `Rated ${f.us_rating}` : "",
  ].filter(Boolean);

  const title = `Is ${s.title} OK for toddlers? Age ${age}+ guide | Little Screen`;
  const description = `${s.title} for 2, 3 and 4 year olds: safety ${s.toddler_safe_score}/5, stimulation ${s.stimulation_score}/5 (${stimWord(s.stimulation_score)}), suggested age ${age}+.${s.episodes?.length ? ` Episodes to know about: ${s.episodes.map((e) => e.title).join(", ")}.` : ""}`.slice(0, 158);

  const faq = [2, 3, 4].map((a) => {
    const ans = ageAnswer(s, a);
    return { "@type": "Question", name: `Is ${s.title} OK for a ${a} year old?`, acceptedAnswer: { "@type": "Answer", text: `${ans.label}. ${ans.text}` } };
  });
  faq.push({ "@type": "Question", name: `Is ${s.title} overstimulating?`, acceptedAnswer: { "@type": "Answer", text: `${s.title} scores ${s.stimulation_score}/5 for stimulation (${stimWord(s.stimulation_score)}). ${s.stim_reason}` } });
  const ld = [
    { "@context": "https://schema.org", "@type": "TVSeries", name: s.title, startDate: String(f.first_air_year || s.year), ...(f.poster_url ? { image: f.poster_url } : {}), url: SITE + path },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq },
    breadcrumbs([["Little Screen", "/"], ["TV guides", "/tv"], [s.title, path]]),
  ];

  const tags = (s.positive_tags || []).map((t) => POSITIVE_TAGS[t] && t !== "short" ? `<span class="tag tag-pos">${esc(POSITIVE_TAGS[t])}</span>` : "").join("")
    + warnList(s).map((w) => `<span class="tag tag-warn">${esc(w)}</span>`).join("");

  const ages = [2, 3, 4, 5].map((a) => {
    const ans = ageAnswer(s, a);
    const colour = ans.label === "Usually fine" ? "#3F6B4F" : ans.label === "Watch together" ? "#9A4F16" : "#B5452F";
    return `<div style="margin-bottom:14px"><h3 style="font-size:15px;font-weight:700;color:#2E2A3F;margin-bottom:4px;font-family:'Nunito',sans-serif">Is ${esc(s.title)} OK for a ${a} year old? <span style="color:${colour}">${ans.label}</span></h3><p style="font-size:14px;color:#5C5870;line-height:1.6">${esc(ans.text)}</p></div>`;
  }).join("");

  const swaps = calmerSwaps(s);
  const similar = similarShows(s);

  const body = `<nav class="crumbs"><a href="/">Home</a> › <a href="/tv">TV guides</a> › ${esc(s.title)}</nav>
<div class="tv-hero"${f.poster_url ? "" : ' style="grid-template-columns:1fr"'}>
  ${f.poster_url ? `<div class="poster"><img src="${esc(f.poster_url)}" alt="${esc(s.title)} poster" width="180" height="270"></div>` : ""}
  <div>
    <h1 style="margin-bottom:4px">Is ${esc(s.title)} OK for toddlers?</h1>
    <div class="tv-meta">${meta.map((m) => `<span>${esc(m)}</span>`).join("")}</div>
    <div style="margin-bottom:14px"><span class="verdict ${esc(s.verdict)}">${esc(v.label)} · age ${age}+</span>${v.age_warning ? ` <span style="font-size:13px;font-weight:700;color:#B5452F">${esc(v.age_warning)}</span>` : ""}</div>
    <p class="lede" style="margin-bottom:8px">${esc(s.summary)}</p>
    ${f.streaming_platforms?.length ? `<div class="stream" aria-label="Where to watch in the UK">${f.streaming_platforms.map((p) => { const u = region === "us" ? platformUrl(p, s.title, f.tmdb_id, null, "us", "tv") : platformUrl(p, s.title, null, null); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(p)}</a>` : `<span>${esc(p)}</span>`; }).join("")}</div>` : ""}
    ${TAPS_LINK}
  </div>
</div>

<div class="section">
  <h2 class="section-title">Scores</h2>
  ${filmScoreMeters(s.toddler_safe_score, s.stimulation_score)}
  <div class="tags">${tags}</div>
  ${tapsHeadline(taps)}
</div>

<div class="section">
  <h2 class="section-title">For parents</h2>
  <p style="font-size:15px;color:#4A4660;line-height:1.65;border-left:3px solid #9A4F16;padding-left:14px">${esc(s.parent_note)}</p>
</div>

<div class="section" style="border-color:rgba(63,107,79,.35);background:#F7FBF8">
  <h2 class="section-title" style="color:#3F6B4F">✓ Checked score · reviewed ${esc(reviewed)}</h2>
  <p style="margin:0 0 8px;font-size:14px;color:#4A4660"><strong>${esc(csmLine(s))}</strong></p>
  <p style="margin:0 0 8px;font-size:14px;color:#4A4660;line-height:1.6"><strong>Why safety ${s.toddler_safe_score}/5:</strong> ${esc(s.safe_reason)}</p>
  <p style="margin:0 0 8px;font-size:14px;color:#4A4660;line-height:1.6"><strong>Why stimulation ${s.stimulation_score}/5:</strong> ${esc(s.stim_reason)}</p>
  <p style="margin:0;font-size:14px;color:#4A4660"><strong>Our suggested age:</strong> ${age}+ · <a href="/how-we-score">How we score</a></p>
</div>

<div class="section">
  <h2 class="section-title">Episodes to know about</h2>
  ${s.episodes?.length
    ? `<ul class="eps">${s.episodes.map((e) => `<li><strong>${esc(e.title)}</strong>: ${esc(e.note)}</li>`).join("")}</ul>`
    : `<p style="font-size:14px;color:#5C5870;line-height:1.6">None of our sources singles out an episode of ${esc(s.title)}. We score the series as a whole, so if one episode upset your child, tell us at <a href="mailto:littlescreenai@gmail.com">littlescreenai@gmail.com</a>.</p>`}
</div>

${tapsSectionHtml({ kind: "tv", slug: s.slug, title: s.title, ages: taps, siteKey: env.TURNSTILE_SITE_KEY })}

<div class="section">
  <h2 class="section-title">What age is ${esc(s.title)} for?</h2>
  ${ages}
  <p style="font-size:13px;color:#6B6780">Every child is different, so use this as a starting point.</p>
</div>

${swaps.length ? `<div class="section">
  <h2 class="section-title">Calmer shows to try instead</h2>
  <div>${swaps.map((o) => `<a class="pill" href="/tv/${esc(o.slug)}">${esc(o.title)} <span style="color:#6B6780">· ${o.stimulation_score}/5 stim</span></a>`).join("")}</div>
</div>` : ""}

<div class="section">
  <h2 class="section-title">Similar shows</h2>
  <div>${similar.map((o) => `<a class="pill" href="/tv/${esc(o.slug)}">${esc(o.title)} <span style="color:#6B6780">· ${o.stimulation_score}/5 stim</span></a>`).join("")}</div>
  <div style="margin-top:6px">${Object.entries(TV_LIST_PAGES).map(([p, c]) => `<a class="pill" href="${p}">${esc(c.h1)}</a>`).join("")}<a class="pill" href="${LOW_STIM_PATH}">${LOW_STIM_H1}</a><a class="pill" href="/tv">All TV show guides</a></div>
</div>

<div class="section">
  <h2 class="section-title">Sources</h2>
  <p class="src">${s.sources.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>`).join(" · ")}${facts?.tmdb_id ? ` · Show details and UK streaming from <a href="https://www.themoviedb.org/tv/${facts.tmdb_id}" target="_blank" rel="noopener">TMDB</a>` : ""}</p>
</div>`;

  return html(shell({ title, description, path, ld, body, head: TV_CSS + FILM_THEME_HEAD.replace(/<link[^>]*fonts[^>]*>\s*/g, "") }));
}

function html404(slug) {
  const body = `<nav class="crumbs"><a href="/">Home</a> › <a href="/tv">TV guides</a></nav>
<h1>We haven't checked that show yet</h1>
<p class="lede">We only give scores for TV shows we've checked against published guidance, and we don't have one for "${esc(slug.replace(/-/g, " "))}" yet. <a href="/?kind=tv">Search for it</a> so we know it's wanted, or <a href="/tv">browse the shows we've checked</a>.</p>`;
  const r = html(shell({ title: "Show not found | Little Screen", description: "We haven't checked this TV show yet.", path: `/tv/${slug}`, body, noindex: true }));
  return new Response(r.body, { status: 404, headers: r.headers });
}

// ── Sitemap rows ───────────────────────────────────────────────────────────

export function tvSitemapRows() {
  return [
    ["/tv", "0.9", TV_REVIEWED],
    ...Object.keys(TV_LIST_PAGES).map((p) => [p, "0.8", TV_REVIEWED]),
    ...allTvShows().map((s) => [`/tv/${s.slug}`, "0.7", s.reviewed]),
  ];
}

export { TV_SHOWS };
