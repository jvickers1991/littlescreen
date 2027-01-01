// ─────────────────────────────────────────────────────────────────────────────
// Little Screen – Cloudflare Worker
// Static pages live in public/; this Worker runs first and falls back to them.
// This Worker handles /api/*, /film/:slug, /admin, /privacy, /how-we-score, /og-image.png and /favicon.ico.
// Hand-checked scores live in src/fixed-scores.js and override the AI.
// ─────────────────────────────────────────────────────────────────────────────

import { applyFixedScore, getFixedScore, yearMatches, FIXED_SCORES } from "./fixed-scores.js";
import { applySiteChrome, FOLLOW_LINE } from "./site-chrome.js";
import { hasSearchBox, searchBoxHtml, handleTitles } from "./search-box.js";
import { handleSubscribe } from "./newsletter.js";
import { slugify, presentFilm, readFilmById, readFilmBySlug, linkSlug, writeFilm, listFilmSlugs, kvTrouble } from "./film-store.js";
import { cachedJson } from "./edge-cache.js";
import { normaliseFilm, platformUrl, filmJsonSchema, SAFETY_RUBRIC, WRITING_RULES, POSITIVE_TAGS, WARNING_TAGS } from "./film-rules.js";
import { handleHowWeScore } from "./how-we-score.js";
import { regionOf, shouldOfferUs, usFacts, usJson, usPage, usWords, varyByRegion } from "./region.js";
import { madeIn, madeFromCountries } from "./made-in.js";
import { loadApprovedScores } from "./approved-scores.js";
import { geminiFetch } from "./gemini-fetch.js";
import { WorkerEntrypoint } from "cloudflare:workers";
import { sceneMarkersFor, readSceneTimes, addSceneTime, clearSceneTimes, agreedTimes, sceneSectionHtml, SCENE_CSS, SCENE_TYPES, parseTime } from "./scene-times.js";
import { handleParentTaps, readTaps, tapsHeadline, tapsSectionHtml, TAPS_CSS, TAPS_LINK } from "./parent-taps.js";
import { getTvShow, TV_SHOWS } from "./tv-shows.js";
import { FILM_THEME_HEAD, filmScoreMeters, MOBILE_TABBAR } from "./film-theme.js";
import { loadSeoFilms, displayTitle, popularSearches } from "./seo.js";
import { handleTvPage, handleTvIndex, handleTvListPage, handleTvSearch, tvSitemapRows, TV_LIST_PAGES } from "./tv.js";
import { handleLowStimPage, lowStimSitemapRows } from "./low-stim.js";
import { LOW_STIM_PATH, LIST_PAGES, handleListPage, handleFilmsIndex, handleSitemap, filmSeoMeta, filmSeoSections, filmListSection, FILM_GA_SNIPPET } from "./seo.js";

var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// ── Constants ──────────────────────────────────────────────────────────────

var TMDB_BASE        = "https://api.themoviedb.org/3";
var TMDB_IMG_W342    = "https://image.tmdb.org/t/p/w342";
var TMDB_IMG_W500    = "https://image.tmdb.org/t/p/w500";
var TMDB_IMG_W92     = "https://image.tmdb.org/t/p/w92";
var TMDB_IMAGE_ROOT  = "https://image.tmdb.org/t/p";
var ALLOWED_TMDB_SIZES = new Set(["w92","w154","w185","w300","w342","w500","w780","original"]);

var CACHE_TTL_MS     = 7 * 24 * 60 * 60 * 1_000;
var CINEMA_CACHE_TTL = 60 * 60;
var CINEMA_CACHE_KEY_US = "cinema:us:now_playing:v1";
var CINEMA_CACHE_KEY = "cinema:gb:now_playing:v4"; // v2: family genres only, synopsis-based scores

var PROVIDER_NAME_MAP = {
  "Disney Plus":          "Disney+",
  "Apple TV Plus":        "Apple TV+",
  "Now TV":               "NOW TV",
  "Paramount Plus":       "Paramount+",
  "Amazon Video":         "Amazon Prime Video",
  "Amazon Prime Video":   "Amazon Prime Video",
  "Netflix":              "Netflix",
  "BBC iPlayer":          "BBC iPlayer",
  "ITVX":                 "ITVX",
  "BritBox":              "BritBox",
  "Channel 4":            "Channel 4",
  "MUBI":                 "MUBI",
};

// ── SEO constants ──────────────────────────────────────────────────────────

var SEO_TITLE       = "Little Screen \u2013 screen guide for parents of toddlers & pre-schoolers: films and TV";
var SEO_DESCRIPTION = "A screen guide for parents of under-6s. Toddler safety scores, stimulation ratings and honest parent notes for kids\u2019 films and TV shows. Free \u00b7 UK streaming info included.";
var SEO_SITE_URL    = "https://littlescreen.app";
var SEO_OG_IMAGE    = "https://littlescreen.app/og-image.png";
var ADSENSE_META    = '<meta name="google-adsense-account" content="ca-pub-9242512126873187">';

// ── CORS ───────────────────────────────────────────────────────────────────

var ALLOWED_ORIGINS = [
  "https://littlescreen.app",
  "https://www.littlescreen.app",
];

function getAllowedOrigin(request) {
  const origin = request.headers.get("Origin") || "";
  if (
    ALLOWED_ORIGINS.includes(origin) ||
    origin.startsWith("http://localhost")
  ) return origin;
  return ALLOWED_ORIGINS[0];
}
__name(getAllowedOrigin, "getAllowedOrigin");

function corsHeaders(request) {
  return {
    "Access-Control-Allow-Origin":  getAllowedOrigin(request),
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age":       "86400",
    "Vary":                         "Origin, Cookie",
  };
}
__name(corsHeaders, "corsHeaders");

function jsonResponse(body, request, init = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(request ? corsHeaders(request) : { "Access-Control-Allow-Origin": ALLOWED_ORIGINS[0] }),
      ...(init.headers || {}),
    },
  });
}
__name(jsonResponse, "jsonResponse");

// ── Rate limiting ──────────────────────────────────────────────────────────

var RATE_LIMIT_CONFIG = {
  votes:   { max: 15,  windowSecs: 60  },
  reviews: { max: 3,   windowSecs: 300 },
  visits:  { max: 120, windowSecs: 60  },
  chat:    { max: 20,  windowSecs: 60  },
  searches:{ max: 10,  windowSecs: 60  },
  scenes:  { max: 10,  windowSecs: 600 },
  taps:    { max: 10,  windowSecs: 600 },
  subscribe: { max: 5, windowSecs: 3600 },
};

function getClientIP(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    (request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() ||
    "unknown"
  );
}
__name(getClientIP, "getClientIP");

async function checkRateLimit(env, request, endpoint) {
  const cfg = RATE_LIMIT_CONFIG[endpoint];
  if (!cfg) return true;
  const ip  = getClientIP(request);
  const key = `rl:${endpoint}:${ip.slice(0, 45)}`;
  try {
    const raw   = await env.VISITS.get(key);
    const count = raw ? parseInt(raw, 10) : 0;
    if (count >= cfg.max) return false;
    await env.VISITS.put(key, String(count + 1), { expirationTtl: cfg.windowSecs + 5 });
    return true;
  } catch {
    return true;
  }
}
__name(checkRateLimit, "checkRateLimit");

// ── Title matching helpers ─────────────────────────────────────────────────

function normalizeTitle(value) {
  return (value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/['']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}
__name(normalizeTitle, "normalizeTitle");

function stripLeadingArticle(value) {
  return value.replace(/^(the|a|an)\s+/, "");
}
__name(stripLeadingArticle, "stripLeadingArticle");

function tokenCount(value) {
  return value ? value.split(" ").length : 0;
}
__name(tokenCount, "tokenCount");

function getReleaseYear(candidate) {
  const yearText = String(candidate?.release_date || "").slice(0, 4);
  const year     = Number(yearText);
  return Number.isFinite(year) && year > 1800 ? year : null;
}
__name(getReleaseYear, "getReleaseYear");

function getTitleMatchStrength(searchTitle, candidate, year) {
  const normalizedSearch = normalizeTitle(searchTitle);
  if (!normalizedSearch) return 0;
  const candidateTitles = [candidate?.title, candidate?.original_title]
    .filter(Boolean)
    .map((v) => normalizeTitle(v));
  if (!candidateTitles.length) return 0;
  if (year && !candidate?.release_date?.startsWith(String(year))) return 0;
  const searchNoArticle = stripLeadingArticle(normalizedSearch);
  const searchTokens    = tokenCount(searchNoArticle);
  let best = 0;
  for (const ct of candidateTitles) {
    const ctNoArticle = stripLeadingArticle(ct);
    if (ct          === normalizedSearch) best = Math.max(best, 4);
    if (ctNoArticle === searchNoArticle)  best = Math.max(best, 3);
    if (searchTokens > 1) {
      const startsWith =
        ctNoArticle.startsWith(searchNoArticle + " ") ||
        ctNoArticle.startsWith(searchNoArticle + ":") ||
        ctNoArticle.startsWith(searchNoArticle + " part ");
      if (startsWith && Math.abs(tokenCount(ctNoArticle) - searchTokens) <= 3)
        best = Math.max(best, 1);
    }
  }
  return best;
}
__name(getTitleMatchStrength, "getTitleMatchStrength");

function isStrongTitleMatch(searchTitle, candidate, year) {
  return getTitleMatchStrength(searchTitle, candidate, year) > 0;
}
__name(isStrongTitleMatch, "isStrongTitleMatch");

function getCandidateScore(searchTitle, candidate, year) {
  const matchStrength = getTitleMatchStrength(searchTitle, candidate, year);
  if (!matchStrength) return Number.NEGATIVE_INFINITY;
  const releaseYear    = getReleaseYear(candidate);
  const exactYearBonus = year && releaseYear === Number(year) ? 5_000 : 0;
  const adultPenalty   = candidate?.adult ? -1_000 : 150;
  const posterBonus    = candidate?.poster_path ? 75 : 0;
  const popularity     = Math.min(Number(candidate?.popularity) || 0, 1_000);
  const voteScore      = Math.log10((Number(candidate?.vote_count) || 0) + 1) * 60;
  const languageBonus  = candidate?.original_language === "en" ? 25 : 0;
  return matchStrength * 10_000 + exactYearBonus + adultPenalty + posterBonus + popularity + voteScore + languageBonus;
}
__name(getCandidateScore, "getCandidateScore");

function pickBestMovieMatch(searchTitle, candidates, year) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  const ranked = candidates
    .filter((c) => isStrongTitleMatch(searchTitle, c, year))
    .sort((a, b) => getCandidateScore(searchTitle, b, year) - getCandidateScore(searchTitle, a, year));
  return ranked[0] || null;
}
__name(pickBestMovieMatch, "pickBestMovieMatch");

// ── TMDB helpers ───────────────────────────────────────────────────────────

// With no year given, a title we hold a checked score for means the checked
// film, not a same-titled one TMDB ranks higher (The Cat in the Hat, 2026 not
// 2003). Falls back to TMDB's own ranking if that year finds nothing.
async function searchTMDBMovie(env, title, year) {
  const TMDB_KEY = env.TMDB_API_KEY;
  if (!TMDB_KEY || !title) return null;
  const checked = year ? null : getFixedScore(title) || getFixedScore(`the ${title}`);
  if (checked?.year) {
    const match = await searchTMDBMovie(env, title, checked.year);
    if (match && yearMatches(checked, getReleaseYear(match))) return match;
  }
  try {
    const url = `${TMDB_BASE}/search/movie?api_key=${TMDB_KEY}&query=${encodeURIComponent(title)}&language=en-GB&include_adult=false${year ? `&year=${year}` : ""}`;
    const res  = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    return pickBestMovieMatch(title, data.results || [], year);
  } catch {
    return null;
  }
}
__name(searchTMDBMovie, "searchTMDBMovie");

// ── Film cache ─────────────────────────────────────────────────────────────

async function getCached(env, key) {
  try {
    const raw = await env.FILM_CACHE.get(key);
    if (!raw) return null;
    const { data, expires } = JSON.parse(raw);
    if (Date.now() > expires) { await env.FILM_CACHE.delete(key); return null; }
    return data;
  } catch {
    return null;
  }
}
__name(getCached, "getCached");

async function setCache(env, key, data) {
  try {
    await env.FILM_CACHE.put(key, JSON.stringify({ data, expires: Date.now() + CACHE_TTL_MS }));
  } catch {}
}
__name(setCache, "setCache");

// ── Gemini ─────────────────────────────────────────────────────────────────

// Daily Gemini call count for the weekly ops report (usage vs the free tier).
// One KV read and write per call; kept 40 days.
async function countGeminiCall(env) {
  try {
    const key = `usage:gemini:${new Date().toISOString().slice(0, 10)}`;
    const n = parseInt((await env.VISITS.get(key)) || "0", 10) || 0;
    await env.VISITS.put(key, String(n + 1), { expirationTtl: 40 * 24 * 60 * 60 });
  } catch {}
}
__name(countGeminiCall, "countGeminiCall");

async function generateGemini(env, prompt, opts = {}) {
  const GEMINI_KEY   = env.GEMINI_API_KEY;
  const GEMINI_MODEL = env.GEMINI_MODEL || "gemini-2.0-flash-lite";
  if (!GEMINI_KEY) { console.error("[gemini] GEMINI_API_KEY is missing"); return ""; }
  try {
    await countGeminiCall(env);
    const res = await geminiFetch(env, GEMINI_MODEL, {
      contents: [{ parts: [{ text: prompt }] }], ...(opts.json || opts.schema ? { generationConfig: { responseMimeType: "application/json", ...(opts.schema ? { responseJsonSchema: opts.schema } : {}) } } : {}),
    });
    if (!res.ok && res.status === 400 && opts.schema) {
      // Model or API version doesn't accept the schema: fall back to plain JSON
      // mode. normaliseFilm() still enforces the same rules on our side.
      console.warn("[gemini] schema rejected, retrying without it");
      return generateGemini(env, prompt, { json: true });
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("[gemini] HTTP", res.status, body.slice(0, 600));
      return { error: `Gemini API error ${res.status}: ${body.slice(0, 200)}` };
    }
    const data         = await res.json();
    const finishReason = data?.candidates?.[0]?.finishReason;
    const parts        = data?.candidates?.[0]?.content?.parts || [];
    const text         = parts.map((p) => p?.text || "").join("");
    if (!text) {
      console.error("[gemini] empty text. finishReason=", finishReason);
      return { error: `Model returned no text. Finish reason: ${finishReason || "unknown"}` };
    }
    return text;
  } catch (err) {
    console.error("[gemini] exception", err?.message || err);
    return "";
  }
}
__name(generateGemini, "generateGemini");

// ── Groq fallback ──────────────────────────────────────────────────────────




// ── TMDB enrichment ────────────────────────────────────────────────────────

async function enrichWithTMDB(env, film, validatedMatch) {
  const TMDB_KEY = env.TMDB_API_KEY;
  if (!TMDB_KEY || !film || typeof film !== "object") return film;
  try {
    const match = validatedMatch || await searchTMDBMovie(env, film.title, film.year);
    if (!match) return film;
    const movieId = match.id;
    const [detailRes, providerRes] = await Promise.all([
      fetch(`${TMDB_BASE}/movie/${movieId}?api_key=${TMDB_KEY}&language=en-GB`),
      fetch(`${TMDB_BASE}/movie/${movieId}/watch/providers?api_key=${TMDB_KEY}`),
    ]);
    const detail       = detailRes.ok  ? await detailRes.json()   : {};
    const providerData = providerRes.ok ? await providerRes.json() : {};
    const gbFlatrate   = providerData.results?.GB?.flatrate || [];
    const streamingPlatforms = gbFlatrate
      .map((p) => PROVIDER_NAME_MAP[p.provider_name] || p.provider_name)
      .filter((n) => !/\bchannel\b|with ads/i.test(n))
      .filter((name, idx, arr) => arr.indexOf(name) === idx);
    return {
      ...film,
      title:               match.title || film.title,
      year:                match.release_date ? Number(match.release_date.slice(0, 4)) || film.year : film.year,
      runtime_mins:        detail.runtime || film.runtime_mins,
      poster_url:          match.poster_path ? `${TMDB_IMG_W342}${match.poster_path}` : film.poster_url || null,
      streaming_platforms: streamingPlatforms.length ? streamingPlatforms : film.streaming_platforms,
      tmdb_id:             movieId,
    };
  } catch {
    return film;
  }
}
__name(enrichWithTMDB, "enrichWithTMDB");

// ── /api/chat ──────────────────────────────────────────────────────────────
// The browser sends a request type plus a film title or filters. Prompts are
// built here on the server, so this endpoint can't be used as a general
// AI proxy on our Gemini key.

var CHAT_POSITIVE_TAGS = Object.keys(POSITIVE_TAGS);
var CHAT_WARNING_TAGS  = Object.keys(WARNING_TAGS);
var CHAT_AGE_PROMPTS = {
  "0-2": "Target age: 0-2 years (babies/very young toddlers). Choose extremely simple, slow-paced films with minimal plot, repetitive elements, very gentle stimulation. Prioritise stimulation_score of 1-2.",
  "2-4": "Target age: 2-4 years (toddlers). Simple relatable stories, short runtime preferred, gentle pace. Avoid complex plots.",
  "4-6": "Target age: 4-6 years (pre-schoolers). Can handle slightly more complex plots and longer films. Still avoid heavy themes.",
  "any": "",
};
var CHAT_TAG_LISTS =
  "Valid positive_tags: " + CHAT_POSITIVE_TAGS.join(", ") + "\n" +
  "Valid warning_tags: " + CHAT_WARNING_TAGS.join(", ");
var CHAT_STIM_GUIDE = `STIMULATION SCORE GUIDE (pace, noise and visual intensity, not content). Be accurate and honest; do not default to 3. Anchors are films we have checked by hand:
1 = Very calm: slow, few cuts, soft sound (e.g. My Neighbour Totoro, The Gruffalo, Winnie the Pooh (2011), In the Night Garden)
2 = Gentle: steady pace, short busy moments (e.g. Paddington 2, Finding Nemo, Shaun the Sheep Movie, WALL-E)
3 = Moderate: some loud set pieces balanced by quiet scenes (e.g. Frozen, Toy Story, Monsters, Inc., Coco)
4 = High energy: frequent action, fast cuts, loud music (e.g. PAW Patrol: The Movie, Encanto, Sing, Minions, Cars, Moana)
5 = Very intense: near-constant action or music, very fast cuts, saturated colour (e.g. Trolls, Trolls World Tour, The Super Mario Bros. Movie)`;
// No "verdict" here on purpose: the verdict, its label and any age warning are
// derived from toddler_safe_score in normaliseFilm() (src/film-rules.js).
var CHAT_FILM_SHAPE = '{"title":"<film title>","year":<year>,"runtime_mins":<minutes>,"emoji":"<one emoji>","summary":"<at most 2 plain sentences on what happens>","streaming_platforms":["<UK platform>"],"toddler_safe_score":<1-5>,"stimulation_score":<1-5>,"positive_tags":[],"warning_tags":[],"parent_note":"<one honest sentence for parents of toddlers>"}';
var CHAT_RULES = SAFETY_RUBRIC + "\n" + WRITING_RULES + "\nOnly use tags from the valid lists; leave a list empty rather than invent a tag.";

function cleanTitle(value) {
  return String(value || "").replace(/[\u0000-\u001f"`\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}
__name(cleanTitle, "cleanTitle");

function cleanYear(value) {
  const y = parseInt(value, 10);
  return y >= 1900 && y <= 2100 ? y : null;
}
__name(cleanYear, "cleanYear");

function chatCacheKey(title) {
  return "v2-" + title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").slice(0, 80);
}
__name(chatCacheKey, "chatCacheKey");

// Returns { prompt, cacheKey?, queryTitle? } or { error }.
function buildChatRequest(body) {
  const type = body?.type;
  if (type === "search") {
    const title = cleanTitle(body.title);
    if (!title) return { error: "title is required" };
    const prompt = `You are an expert children's film guide for parents of toddlers and pre-schoolers (ages 0-5).
Analyse the film: "${title}"

IMPORTANT: If this film does not exist or you are not confident it is a real film, return this exact JSON:
{"error":"not_found","message":"We couldn't find a film called '${title}'. Please check the spelling or try a different film."}

Otherwise, return ONLY valid JSON in this shape (placeholders in angle brackets; score THIS film on its own merits, the placeholders are not defaults):
${CHAT_FILM_SHAPE}
${CHAT_TAG_LISTS}
${CHAT_RULES}
emoji: one relevant emoji. Be honest but not alarmist. streaming_platforms: current UK streaming platforms only, empty array if unsure.
${CHAT_STIM_GUIDE}`;
    return { prompt, queryTitle: title, schema: filmJsonSchema() };
  }

  if (type === "discover") {
    const want  = (Array.isArray(body.want)  ? body.want  : []).filter((t) => CHAT_POSITIVE_TAGS.includes(t));
    const avoid = (Array.isArray(body.avoid) ? body.avoid : []).filter((t) => CHAT_WARNING_TAGS.includes(t));
    const agePrompt     = CHAT_AGE_PROMPTS[body.age] || "";
    const strictRuntime = want.includes("short");
    const maxFilms      = body.attempt === 2 ? 12 : 8;
    const madePrompt = MADE_IN_NAMES[body.made]
      ? `\nSTRICT RULE: The parent only wants films made in ${MADE_IN_NAMES[body.made]}. Do not recommend films made anywhere else.\n`
      : "";
    const wantList  = want.join(", ")  || "any toddler-friendly content";
    const avoidList = avoid.join(", ") || "nothing specific";
    const lowStimPrompt = body.lowStim
      ? '\nSTRICT RULE: The user has selected "Low stimulation only". Every film MUST have a stimulation_score of 1 or 2. Do not recommend any film with a stimulation_score of 3 or higher. This is non-negotiable.\n'
      : "";
    const runtimePrompt = strictRuntime
      ? '\nSTRICT RULE: The user has selected "Under 60 mins". Every single film you recommend MUST have runtime_mins strictly less than 60. Do not recommend any film with runtime_mins of 60 or more, even if it matches other preferences perfectly. This is non-negotiable.\n'
      : "";
    const prompt = `You are an expert children's film guide for parents of toddlers and pre-schoolers (ages 0-5).

A parent wants film recommendations with these preferences:
- WANTS films with: ${wantList}
- WANTS TO AVOID: ${avoidList}
${agePrompt ? `- AGE GUIDANCE: ${agePrompt}` : ""}
${runtimePrompt}${lowStimPrompt}${madePrompt}
Recommend up to 8 well-known films that genuinely suit toddlers and pre-schoolers (ages 0-5) and match the preferences. Only include films that genuinely match. If fewer than 8 fit well, return only those that do. Choose varied films — not all from the same studio.

Return ONLY valid JSON: an array of between 1 and ${maxFilms} objects, each in this shape (placeholders in angle brackets; score each film on its own merits):

[${CHAT_FILM_SHAPE.slice(0, -1)},"why_recommended":"<one sentence why this matches the preferences>"}]

${CHAT_TAG_LISTS}

${CHAT_RULES}
If avoidList contains tags, none of those warning_tags should appear. Be honest. streaming_platforms: current UK streaming platforms only, empty array if unsure.

${CHAT_STIM_GUIDE}`;
    return { prompt, schema: { type: "array", items: filmJsonSchema({ withWhy: true }) } };
  }

  if (type === "similar") {
    const title = cleanTitle(body.title);
    if (!title) return { error: "title is required" };
    const year = cleanYear(body.year);
    const prompt = `You are a children's film expert. Given the film "${title}"${year ? ` (${year})` : ""}, suggest exactly 3 similar films that toddlers and pre-schoolers would also enjoy.
Return ONLY a valid JSON array of 3 strings: just the film titles. Example: ["Film One","Film Two","Film Three"]
Choose films with a similar tone, style or theme. Do not include "${title}" itself.`;
    return { prompt };
  }

  if (type === "calm") {
    const title = cleanTitle(body.title);
    if (!title) return { error: "title is required" };
    const prompt = `You are an expert children's film guide for parents of toddlers and pre-schoolers (ages 0-5).
The parent just searched for "${title}" which has high visual/audio stimulation. Recommend ONE alternative film that covers similar themes but has a much calmer, gentler pace (stimulation_score of 1 or 2). Do not suggest "${title}" itself.
Return ONLY valid JSON in this shape (placeholders in angle brackets):
{"title":"<film title>","year":<year>,"runtime_mins":<minutes>,"emoji":"<one emoji>","summary":"<at most 2 plain sentences on what happens>","streaming_platforms":[],"toddler_safe_score":<1-5>,"stimulation_score":<1 or 2>,"positive_tags":[],"warning_tags":[],"parent_note":"<one honest sentence for parents of toddlers>"}
${CHAT_TAG_LISTS}
${CHAT_RULES}
stimulation_score MUST be 1 or 2. 1=Very calm (e.g. My Neighbour Totoro, The Gruffalo, Winnie the Pooh). 2=Gentle pace (e.g. Paddington 2, Finding Nemo, Shaun the Sheep Movie). streaming_platforms: current UK streaming platforms only.`;
    const schema = filmJsonSchema();
    schema.properties.stimulation_score = { type: "integer", minimum: 1, maximum: 2 };
    return { prompt, schema };
  }

  if (type === "analyse") {
    const title = cleanTitle(body.title);
    if (!title) return { error: "title is required" };
    const prompt = `You are an expert children's film guide for parents of toddlers and pre-schoolers (ages 0-5).
Analyse the film: "${title}"
Return ONLY valid JSON in this shape (placeholders in angle brackets; score THIS film on its own merits, the placeholders are not defaults):
{"title":"${title}","toddler_safe_score":<1-5>,"stimulation_score":<1-5>,"summary":"<at most 2 plain sentences>","positive_tags":[],"warning_tags":[],"parent_note":"<one honest sentence>"}
${CHAT_TAG_LISTS}
${CHAT_RULES}
${CHAT_STIM_GUIDE}`;
    return { prompt, queryTitle: title, schema: filmJsonSchema({ withMeta: false }) };
  }

  return { error: "Unknown request type" };
}
__name(buildChatRequest, "buildChatRequest");

// ── One record per film ────────────────────────────────────────────────────
// Every part of the site gets a film through getFilm() / resolveListedFilm(),
// which read and write the single stored record in src/film-store.js.

async function tmdbFacts(env, match) {
  const TMDB_KEY = env.TMDB_API_KEY;
  const facts = {
    tmdb_id:             match.id,
    title:               match.title,
    year:                match.release_date ? Number(match.release_date.slice(0, 4)) || null : null,
    poster_url:          match.poster_path ? `${TMDB_IMG_W342}${match.poster_path}` : null,
    overview:            match.overview || "",
    runtime_mins:        null,
    streaming_platforms: [],
  };
  if (!TMDB_KEY) return facts;
  try {
    const [dRes, pRes] = await Promise.all([
      fetch(`${TMDB_BASE}/movie/${match.id}?api_key=${TMDB_KEY}&language=en-GB`),
      fetch(`${TMDB_BASE}/movie/${match.id}/watch/providers?api_key=${TMDB_KEY}`),
    ]);
    if (dRes.ok) {
      const d = await dRes.json();
      facts.runtime_mins = Number.isInteger(d.runtime) && d.runtime > 0 ? d.runtime : null;
      if (d.overview) facts.overview = d.overview;
      facts.made_in = madeFromCountries(d.origin_country?.length ? d.origin_country : (d.production_countries || []).map((c) => c.iso_3166_1));
    }
    if (pRes.ok) {
      const pd = await pRes.json();
      facts.streaming_platforms = (pd.results?.GB?.flatrate || [])
        .map((p) => PROVIDER_NAME_MAP[p.provider_name] || p.provider_name)
        .filter((n) => !/\bchannel\b|with ads/i.test(n))
        .filter((v, i, a) => a.indexOf(v) === i);
    }
  } catch {}
  return facts;
}
__name(tmdbFacts, "tmdbFacts");

// The model writes scores, tags and prose only; facts come from TMDB.
async function aiAnalyse(env, facts) {
  const prompt = `You are a children's film guide for parents of toddlers and pre-schoolers (ages 0-5).
Analyse the film: "${cleanTitle(facts.title)}" (${facts.year || ""})
TMDB synopsis, to identify the right film: ${String(facts.overview || "").replace(/[\u0000-\u001f]/g, " ").slice(0, 800)}
Return ONLY JSON: {"toddler_safe_score":<1-5>,"stimulation_score":<1-5>,"summary":"<at most 2 plain sentences>","positive_tags":[],"warning_tags":[],"parent_note":"<one honest sentence>","emoji":"<one emoji>"}
Score THIS film on its own merits; the placeholders are not defaults.
${CHAT_TAG_LISTS}
${CHAT_RULES}
${CHAT_STIM_GUIDE}`;
  const text = await generateGemini(env, prompt, { schema: filmJsonSchema({ withMeta: false }) });
  if (typeof text !== "string") {
    if (text?.error && String(text.error).includes("429")) await setGeminiQuotaExhausted(env);
    return {};
  }
  try { return normaliseFilm(JSON.parse(text.replace(/\u0060\u0060\u0060json[\n]?|\u0060\u0060\u0060/g, "").trim())); } catch { return {}; }
}
__name(aiAnalyse, "aiAnalyse");

function hasValidScores(f) {
  return f && Number.isInteger(f.toddler_safe_score) && Number.isInteger(f.stimulation_score);
}
__name(hasValidScores, "hasValidScores");

// Returns the presented film for a TMDB match (and the slug it was asked for),
// creating and storing the record if this is the first time anyone asked.
// `draft` is an optional model answer we already have (Discover, calm card),
// used instead of a fresh analysis.
async function getFilm(env, { slug, match, draft }) {
  let rec = slug ? await readFilmBySlug(env, slug) : null;
  if (!rec && match) rec = await readFilmById(env, match.id);
  if (rec) {
    if (slug && slug !== rec.slug) await linkSlug(env, slug, rec.tmdb_id);
    return presentFilm(rec, slug);
  }
  if (!match) return null;
  const facts = await tmdbFacts(env, match);
  facts.slug = slug || slugify(facts.title);
  const checked = getFixedScore(facts.title, facts.year) || getFixedScore(facts.slug, facts.year);
  // KV is failing (most likely the free plan's daily cap): the stored score
  // may exist but be unreadable, and a new one couldn't be saved, so don't
  // make one up. Pages show "try again in a minute" instead.
  if (!checked && kvTrouble()) return null;
  let ai;
  const cinemaScore = checked ? null : await readCinemaScore(env, facts.tmdb_id);
  if (checked) ai = applyFixedScore({ ...facts }, facts.slug);
  else if (hasValidScores(cinemaScore)) ai = cinemaScore;
  else if (draft && hasValidScores(normaliseFilm(draft))) ai = draft;
  else ai = await aiAnalyse(env, facts);
  const saved = await writeFilm(env, facts, ai);
  const { overview, ...shown } = facts;
  return presentFilm(saved || { ...shown, ...normaliseFilm(ai), runtime_mins: facts.runtime_mins }, facts.slug);
}
__name(getFilm, "getFilm");

// A film named by the model in a list (Discover, calmer alternative): only
// kept if TMDB knows it, and then shown from its stored record.
async function resolveListedFilm(env, item) {
  if (!item || typeof item !== "object" || !item.title) return null;
  // The model's year can be off by one, so fall back to a title-only match.
  const match = (item.year && await searchTMDBMovie(env, item.title, item.year)) || await searchTMDBMovie(env, item.title);
  if (!match) return null;
  const film = await getFilm(env, { match, draft: item });
  if (!hasValidScores(film)) return null;
  return item.why_recommended ? { ...film, why_recommended: normaliseFilm({ why_recommended: item.why_recommended }).why_recommended } : film;
}
__name(resolveListedFilm, "resolveListedFilm");

// Discover filters are applied here, in code, against the stored record. The
// model suggests films; it never decides whether one passes a filter.
var MADE_IN_NAMES = { uk: "the United Kingdom", us: "the United States" };
var AGE_MAX = { "0-2": 2, "2-4": 4, "4-6": 6 };
function passesDiscoverFilters(film, body) {
  const avoid = (Array.isArray(body?.avoid) ? body.avoid : []).filter((t) => CHAT_WARNING_TAGS.includes(t));
  if (avoid.some((t) => (film.warning_tags || []).includes(t))) return false;
  if (body?.lowStim && !(film.stimulation_score <= 2)) return false;
  if (Array.isArray(body?.want) && body.want.includes("short") && !(film.runtime_mins && film.runtime_mins < 60)) return false;
  if (MADE_IN_NAMES[body?.made] && !madeIn("film", film.slug, film).includes(body.made)) return false;
  if (AGE_MAX[body?.age] && !(film.suggested_age <= AGE_MAX[body.age])) return false;
  return true;
}
__name(passesDiscoverFilters, "passesDiscoverFilters");

// GET /api/film?slug=paddington: the stored record (used by the homepage example card).
async function handleFilmApi(req, env) {
  const slug = slugify(new URL(req.url).searchParams.get("slug") || "");
  if (!slug) return jsonResponse({ error: "slug is required" }, req, { status: 400 });
  let film = await readFilmBySlug(env, slug);
  if (film) return jsonResponse(presentFilm(film, slug), req, { headers: { "Cache-Control": "public, max-age=300" } });
  if (!(await checkRateLimit(env, req, "chat"))) return jsonResponse({ error: "Too many requests" }, req, { status: 429 });
  const match = await searchTMDBMovie(env, slugToTitle(slug));
  if (!match) return jsonResponse({ error: "not_found" }, req, { status: 404 });
  film = await getFilm(env, { slug, match });
  if (!hasValidScores(film)) return jsonResponse({ error: "Scores not ready" }, req, { status: 503 });
  return jsonResponse(film, req);
}
__name(handleFilmApi, "handleFilmApi");

// Lay hand-checked scores (src/fixed-scores.js) over AI results, for one film
// or a list. Applied on the way out, so cached AI results are corrected too.
// normaliseFilm() then derives the verdict, label and age warning from the
// final Safety score and drops any tag that isn't on the fixed lists.
function withCheckedScores(result) {
  const one = (f) => normaliseFilm(applyFixedScore(normaliseFilm(f)));
  return Array.isArray(result) ? result.map(one) : one(result);
}
__name(withCheckedScores, "withCheckedScores");

async function handleChat(req, env) {
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, req, { status: 405 });
  try {
    if (!(await checkRateLimit(env, req, "chat"))) return jsonResponse({ error: "Too many searches in a short time. Please wait a minute and try again." }, req, { status: 429 });
    const body = await req.json().catch(() => null);
    const built = buildChatRequest(body);
    if (built.error) return jsonResponse({ error: built.error }, req, { status: 400 });
    const { prompt, cacheKey, queryTitle, schema } = built;
    if (cacheKey) {
      const cached = await getCached(env, cacheKey);
      if (cached) return jsonResponse({ text: JSON.stringify(withCheckedScores(cached)), cached: true }, req);
    }
    // Search and analyse both answer from the film's one stored record.
    const isFilmLookup = body?.type === "search" || body?.type === "analyse";
    if (isFilmLookup && queryTitle) {
      const known = await readFilmBySlug(env, slugify(queryTitle));
      if (known) return jsonResponse({ text: JSON.stringify(presentFilm(known)), cached: true }, req);
    }
    const validatedMatch = queryTitle ? await searchTMDBMovie(env, queryTitle) : null;
    // A title TMDB recognises is always answered from its stored record.
    if (isFilmLookup && validatedMatch) {
      const film = await getFilm(env, { match: validatedMatch });
      if (hasValidScores(film)) return jsonResponse({ text: JSON.stringify(film) }, req);
      const quota = await isGeminiQuotaExhausted(env);
      return jsonResponse({ error: quota ? "We've hit our daily AI limit. Please try again after 8am UK time tomorrow." : "Our film guide is having trouble right now. Please try again in a minute." }, req, { status: 502 });
    }
    const promptWithValidation = validatedMatch
      ? `${prompt}\n\nTMDB VALIDATION: The film definitely exists. Use these canonical details when answering: title="${validatedMatch.title}", year=${validatedMatch.release_date?.slice(0, 4) || "unknown"}. Do not return not_found for this query.`
      : prompt;
    // A search for an unconfirmed title must be able to answer "not_found", which
    // the film schema can't express, so the schema is used only once TMDB has
    // confirmed the film exists (or for request types with no title lookup).
    const useSchema = schema && (body?.type !== "search" || !!validatedMatch);
    let text = await generateGemini(env, promptWithValidation, useSchema ? { schema } : { json: true });
    if (!text || typeof text === "object") {
      let errMsg = (text && text.error) ? text.error : "No text response from model";
      if (errMsg.includes("429")) errMsg = "We've hit our daily AI limit. Please try again after 8am UK time tomorrow.";
      else errMsg = "Our film guide is having trouble right now. Please try again in a minute.";
      return jsonResponse({ error: errMsg }, req, { status: 502 });
    }
    let enrichedText = text;
    let parsedResult = null;
    try {
      const cleaned = text.replace(/\u0060\u0060\u0060json[\n]?|\u0060\u0060\u0060/g, "").trim();
      let parsed = JSON.parse(cleaned);
      if (validatedMatch && parsed?.error === "not_found") {
        const retryPrompt = `${promptWithValidation}\n\nRetry instruction: the film is confirmed to exist. Return the film analysis JSON now.`;
        text   = await generateGemini(env, retryPrompt, schema ? { schema } : { json: true });
        parsed = JSON.parse(String(text).replace(/\u0060\u0060\u0060json[\n]?|\u0060\u0060\u0060/g, "").trim());
      }
      if (Array.isArray(parsed) && parsed.every((x) => x && typeof x === "object")) {
        const resolved = (await Promise.all(parsed.slice(0, 12).map((item) => resolveListedFilm(env, item)))).filter(Boolean);
        const seen = new Set();
        const films = resolved.filter((f) => !seen.has(f.tmdb_id) && seen.add(f.tmdb_id))
          .filter((f) => body?.type !== "discover" || passesDiscoverFilters(f, body));
        return jsonResponse({ text: JSON.stringify(films) }, req);
      } else if (body?.type === "calm" && parsed && typeof parsed === "object" && !parsed.error) {
        const film = await resolveListedFilm(env, parsed);
        if (!film || film.stimulation_score > 2) return jsonResponse({ text: "null" }, req);
        return jsonResponse({ text: JSON.stringify(film) }, req);
      } else if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && !parsed.error) {
        const canonicalMatch = parsed?.year ? await searchTMDBMovie(env, parsed.title || queryTitle, parsed.year) : validatedMatch;
        const enriched = await enrichWithTMDB(env, parsed, canonicalMatch || undefined);
        parsedResult = enriched;
        enrichedText = JSON.stringify(enriched);
      } else {
        enrichedText = JSON.stringify(parsed);
      }
    } catch {}
    if (cacheKey && parsedResult && typeof parsedResult.toddler_safe_score === "number") await setCache(env, cacheKey, parsedResult);
    if (parsedResult) enrichedText = JSON.stringify(withCheckedScores(parsedResult));
    return jsonResponse({ text: enrichedText }, req);
  } catch (err) {
    return jsonResponse({ error: "Something went wrong. Please try again." }, req, { status: 500 });
  }
}
__name(handleChat, "handleChat");



// ── AI film scorer ─────────────────────────────────────────────────────────

// Track quota failures — KV-backed so it survives cold starts until quota resets
var _geminiQuotaExhausted = false; // in-process fast path

async function isGeminiQuotaExhausted(env) {
  if (_geminiQuotaExhausted) return true;
  try {
    const val = await env.FILM_CACHE.get("quota:gemini_exhausted");
    if (val) { _geminiQuotaExhausted = true; return true; }
  } catch {}
  return false;
}

async function setGeminiQuotaExhausted(env) {
  _geminiQuotaExhausted = true;
  // Calculate seconds until 8am UK time (UTC+1 BST / UTC+0 GMT)
  const now = new Date();
  const nextReset = new Date(now);
  nextReset.setUTCHours(7, 0, 0, 0); // 8am UK ≈ 7am UTC
  if (nextReset <= now) nextReset.setUTCDate(nextReset.getUTCDate() + 1);
  const ttl = Math.max(60, Math.floor((nextReset - now) / 1000));
  try { await env.FILM_CACHE.put("quota:gemini_exhausted", "1", { expirationTtl: ttl }); } catch {}
}

// New releases: the model may not know the film (or may confuse it with
// another), so it only sees what we give it: the TMDB overview and, where
// TMDB has one, the BBFC rating. Too little text → no score at all.
var CINEMA_MIN_OVERVIEW_CHARS = 120;

async function aiScoreFilm(env, title, year, source = {}) {
  if (await isGeminiQuotaExhausted(env)) return {};
  const overview = String(source.overview || "").trim();
  if (overview.length < CINEMA_MIN_OVERVIEW_CHARS) return { not_enough_info: true };
  const prompt = `You are a children's film guide for parents of toddlers and pre-schoolers (ages 0-5).
You are given source material about a new cinema release. Analyse ONLY the source material below. Do not use anything you think you know about this film or any other film with a similar title, and do not invent scenes, characters or details that are not in the source.
Give your best judgement from the overview, title, genres and rating. A synopsis is expected to be short. Only if the overview says almost nothing about the story (for example a single tagline), return {"not_enough_info": true} and nothing else.

SOURCE MATERIAL
Title: ${cleanTitle(title)} (${year || "year unknown"})
${source.board || "BBFC"} rating: ${source.certification || "unknown"}
Genres: ${(source.genres || []).join(", ") || "unknown"}
Overview: ${overview.replace(/[\u0000-\u001f]/g, " ").slice(0, 1200)}
END OF SOURCE MATERIAL

Otherwise return ONLY JSON: {"toddler_safe_score":<1-5>,"stimulation_score":<1-5>,"summary":"<at most 2 plain sentences, using only facts in the overview>","positive_tags":[],"warning_tags":[],"parent_note":"<one honest sentence; say it is based on the published synopsis>","emoji":"<one emoji>"}
${CHAT_TAG_LISTS}
${SAFETY_RUBRIC}
${WRITING_RULES}
${CHAT_STIM_GUIDE}`;
  const result = await generateGemini(env, prompt, { json: true });
  if (!result) return {};
  if (typeof result === "object" && result.error) {
    if (String(result.error).includes("429")) {
      console.warn("[quota] Gemini 429 — disabling AI scoring, storing in KV until 8am");
      await setGeminiQuotaExhausted(env);
    }
    return {};
  }
  try {
    const parsed = JSON.parse(result.replace(/\u0060\u0060\u0060json[\n]?|\u0060\u0060\u0060/g, "").trim());
    if (parsed?.not_enough_info) return { not_enough_info: true };
    const film = normaliseFilm(parsed);
    // Both scores must be valid, or we show "Not enough info yet" instead.
    if (!film.toddler_safe_score || !film.stimulation_score) return { not_enough_info: true };
    return { ...film, score_basis: "synopsis" };
  } catch {
    return {};
  }
}
__name(aiScoreFilm, "aiScoreFilm");

// A cinema film is scored once, like every other film: the In Cinemas list
// is rebuilt hourly, but each film's scores are kept forever and reused. If
// the film already has a stored record (someone searched it), that wins, and
// a later search or film page reuses this synopsis score (see getFilm).
var CINEMA_SCORE_PREFIX = "cinema:score:v1:";

async function readCinemaScore(env, tmdbId) {
  if (!tmdbId) return null;
  try {
    const raw = await env.FILM_CACHE.get(CINEMA_SCORE_PREFIX + tmdbId);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
__name(readCinemaScore, "readCinemaScore");

var CINEMA_SCORE_FIELDS = ["toddler_safe_score", "stimulation_score", "summary", "positive_tags", "warning_tags", "parent_note", "emoji", "score_basis"];

async function cinemaScores(env, tmdbId, title, year, source) {
  const rec = await readFilmById(env, tmdbId);
  if (hasValidScores(rec)) {
    const f = presentFilm(rec);
    const out = {};
    for (const k of [...CINEMA_SCORE_FIELDS, "verdict", "min_age", "reviewed"]) if (f[k] !== undefined) out[k] = f[k];
    return out;
  }
  const stored = await readCinemaScore(env, tmdbId);
  if (hasValidScores(stored)) return withCheckedScores(stored);
  const fresh = await aiScoreFilm(env, title, year, source);
  if (!hasValidScores(fresh)) return fresh;
  const keep = {};
  for (const k of CINEMA_SCORE_FIELDS) if (fresh[k] !== undefined) keep[k] = fresh[k];
  // Two visitors at once could both score it; re-read so the first one stands.
  const raced = await readCinemaScore(env, tmdbId);
  if (hasValidScores(raced)) return withCheckedScores(raced);
  try { await env.FILM_CACHE.put(CINEMA_SCORE_PREFIX + tmdbId, JSON.stringify(keep)); } catch {}
  return fresh;
}
__name(cinemaScores, "cinemaScores");

// ── /api/cinema ────────────────────────────────────────────────────────────

async function handleCinema(req, env) {
  const TMDB_KEY = env.TMDB_API_KEY;
  if (!TMDB_KEY) return jsonResponse({ error: "TMDB key not configured" }, req, { status: 500 });

  // UK listings and BBFC U/PG by default; US listings and MPA G/PG for
  // visitors who chose US. Each country has its own hourly list; a film's
  // scores are shared, so it never scores differently in the two.
  const us        = regionOf(req) === "us";
  const cacheKey  = us ? CINEMA_CACHE_KEY_US : CINEMA_CACHE_KEY;
  const country   = us ? "US" : "GB";
  const language  = us ? "en-US" : "en-GB";
  const gentlest  = us ? "G" : "U";
  const url       = new URL(req.url);
  const bustCache = url.searchParams.get("bust") === "1";
  if (!bustCache) {
    try {
      const raw = await env.FILM_CACHE.get(cacheKey);
      if (raw) {
        const { data, expires } = JSON.parse(raw);
        if (Date.now() < expires) return jsonResponse(data, req);
      }
    } catch {}
  }

  try {
    // Two pages of UK now-playing, kept only if TMDB files them as Family or
    // Animation. A U/PG certificate alone lets in re-released adult classics
    // (It's a Wonderful Life is a U).
    const FAMILY_GENRES = new Set([10751, 16]);
    const pages = await Promise.all([1, 2].map((pg) =>
      fetch(`${TMDB_BASE}/movie/now_playing?api_key=${TMDB_KEY}&language=${language}&region=${country}&page=${pg}`).then((r) => (r.ok ? r.json() : { results: [] }))
    ));
    if (!pages.some((d) => d.results?.length)) throw new Error("TMDB error");
    const seen   = new Set();
    const movies = pages.flatMap((d) => d.results || [])
      .filter((m) => !seen.has(m.id) && seen.add(m.id))
      .filter((m) => (m.genre_ids || []).some((g) => FAMILY_GENRES.has(g)))
      // New releases only: re-released classics (It's a Wonderful Life) are out.
      .filter((m) => parseInt(String(m.release_date || "0").slice(0, 4)) >= new Date().getUTCFullYear() - 1)
      .slice(0, 24);

    const enriched = (
      await Promise.all(
        movies.map(async (m) => {
          const [detailRes, releasesRes] = await Promise.all([
            fetch(`${TMDB_BASE}/movie/${m.id}?api_key=${TMDB_KEY}&language=${language}`),
            fetch(`${TMDB_BASE}/movie/${m.id}/release_dates?api_key=${TMDB_KEY}`),
          ]);
          const detail   = detailRes.ok   ? await detailRes.json()   : {};
          const releases = releasesRes.ok ? await releasesRes.json() : {};
          const ALLOWED_CERTS = [gentlest, "PG"];
          const release       = releases.results?.find((r) => r.iso_3166_1 === country);
          const cert          = (release?.release_dates || [])
            .filter((d) => d?.certification && [3, 2, 1].includes(d.type ?? d.release_type))
            .map((d) => String(d.certification).trim().toUpperCase())
            .find((v) => v) || "";
          if (!ALLOWED_CERTS.includes(cert)) return null;
          // Animation alone isn't a children's film (Ray Gunn is an animated PG noir):
          // it must be filed as Family, or be animated and rated U (G in the US).
          const ids = m.genre_ids || [];
          if (!ids.includes(10751) && !(ids.includes(16) && cert === gentlest)) return null;
          const year     = m.release_date ? parseInt(m.release_date.split("-")[0]) : 0;
          const genres   = (detail.genres || []).map((g) => g.name);
          const overview = detail.overview || m.overview || "";
          const aiScores = await cinemaScores(env, m.id, m.title, year, { overview, certification: cert, genres, board: us ? "MPA" : "BBFC" });
          if (us) for (const k of ["summary", "parent_note"]) if (aiScores[k]) aiScores[k] = usWords(aiScores[k]);
          return {
            tmdb_id:       m.id,
            title:         m.title,
            year,
            runtime_mins:  detail.runtime || null,
            poster_url:    m.poster_path ? `${TMDB_IMG_W500}${m.poster_path}` : null,
            certification: cert,
            overview:      overview.slice(0, 400),
            quota_limited: _geminiQuotaExhausted && Object.keys(aiScores).length === 0,
            ...aiScores,
          };
        })
      )
    ).filter(Boolean).slice(0, 12);

    try {
      await env.FILM_CACHE.put(
        cacheKey,
        JSON.stringify({ data: enriched, expires: Date.now() + CINEMA_CACHE_TTL * 1_000 }),
        { expirationTtl: CINEMA_CACHE_TTL + 60 }
      );
    } catch {}

    return jsonResponse(enriched, req);
  } catch (err) {
    return jsonResponse({ error: err?.message || "Internal error" }, req, { status: 500 });
  }
}
__name(handleCinema, "handleCinema");

// ── /api/poster ────────────────────────────────────────────────────────────

async function handlePoster(req, env) {
  const TMDB_KEY = env.TMDB_API_KEY;
  const hdrs     = { "Cache-Control": "public, max-age=86400" };
  if (!TMDB_KEY) return new Response(JSON.stringify({ poster_url: null }), { headers: { "Content-Type": "application/json", ...hdrs } });
  const url   = new URL(req.url);
  const title = url.searchParams.get("title") || "";
  const year  = url.searchParams.get("year")  || "";
  if (!title) return new Response(JSON.stringify({ poster_url: null }), { headers: { "Content-Type": "application/json", ...hdrs } });
  try {
    const res  = await fetch(`${TMDB_BASE}/search/movie?api_key=${TMDB_KEY}&query=${encodeURIComponent(title)}&language=en-GB&include_adult=false${year ? `&year=${year}` : ""}`);
    if (!res.ok) return new Response(JSON.stringify({ poster_url: null }), { headers: { "Content-Type": "application/json", ...hdrs } });
    const data  = await res.json();
    const match = pickBestMovieMatch(title, data.results || [], year);
    return new Response(JSON.stringify({ poster_url: match?.poster_path ? `${TMDB_IMG_W92}${match.poster_path}` : null }), { headers: { "Content-Type": "application/json", ...hdrs } });
  } catch {
    return new Response(JSON.stringify({ poster_url: null }), { headers: { "Content-Type": "application/json", ...hdrs } });
  }
}
__name(handlePoster, "handlePoster");

// ── /api/tmdb-image ────────────────────────────────────────────────────────

async function handleTmdbImage(req, env) {
  const url      = new URL(req.url);
  const path     = url.searchParams.get("path") || "";
  const size     = url.searchParams.get("size") || "w342";
  const safePath = path.startsWith("/") ? path : `/${path}`;
  if (!safePath || safePath === "/")  return new Response("Missing path", { status: 400 });
  if (!ALLOWED_TMDB_SIZES.has(size)) return new Response("Invalid size",  { status: 400 });
  try {
    const upstream = await fetch(`${TMDB_IMAGE_ROOT}/${size}${safePath}`);
    if (!upstream.ok) return new Response("Poster not found", { status: upstream.status, headers: { "Cache-Control": "no-store" } });
    return new Response(await upstream.arrayBuffer(), {
      headers: {
        "Content-Type":  upstream.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return new Response("Poster fetch failed", { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
__name(handleTmdbImage, "handleTmdbImage");

// ── Reviews storage helpers ────────────────────────────────────────────────

async function migrateReviewsIfNeeded(env) {
  try {
    const indexRaw = await env.REVIEWS.get("reviews:index");
    if (indexRaw !== null) return;
    const oldRaw = await env.REVIEWS.get("all");
    if (!oldRaw) {
      await env.REVIEWS.put("reviews:index", JSON.stringify([]));
      return;
    }
    const oldReviews = JSON.parse(oldRaw);
    await Promise.all(oldReviews.map((r) => env.REVIEWS.put(`review:${r.id}`, JSON.stringify(r))));
    const index = oldReviews.map((r) => ({ id: r.id, approved: !!r.approved }));
    await env.REVIEWS.put("reviews:index", JSON.stringify(index));
    await env.REVIEWS.delete("all");
    console.log(`[reviews] migrated ${oldReviews.length} reviews to paginated format`);
  } catch (err) {
    console.error("[reviews] migration error:", err?.message || err);
  }
}
__name(migrateReviewsIfNeeded, "migrateReviewsIfNeeded");

async function getReviewsIndex(env) {
  const raw = await env.REVIEWS.get("reviews:index");
  return raw ? JSON.parse(raw) : [];
}
__name(getReviewsIndex, "getReviewsIndex");

async function saveReviewsIndex(env, index) {
  await env.REVIEWS.put("reviews:index", JSON.stringify(index));
}
__name(saveReviewsIndex, "saveReviewsIndex");

async function getReview(env, id) {
  const raw = await env.REVIEWS.get(`review:${id}`);
  return raw ? JSON.parse(raw) : null;
}
__name(getReview, "getReview");

async function getApprovedReviews(env) {
  const index    = await getReviewsIndex(env);
  const approved = index.filter((e) => e.approved);
  const reviews  = await Promise.all(approved.map((e) => getReview(env, e.id)));
  return reviews.filter(Boolean);
}
__name(getApprovedReviews, "getApprovedReviews");

async function getAllReviews(env) {
  const index   = await getReviewsIndex(env);
  const reviews = await Promise.all(index.map((e) => getReview(env, e.id)));
  return reviews.filter(Boolean);
}
__name(getAllReviews, "getAllReviews");

// ── /api/reviews ───────────────────────────────────────────────────────────

var REVIEWS_MIN_SHOWN = 5;

// Cloudflare Turnstile on the review forms. The site key is a plain var
// (TURNSTILE_SITE_KEY) and the secret a Worker secret (TURNSTILE_SECRET_KEY).
// Until the secret is set, reviews are accepted without the check (they all
// go to moderation anyway) so a deploy can't break the form.
async function verifyTurnstile(env, req, token) {
  if (!env.TURNSTILE_SECRET_KEY) { console.warn("[turnstile] TURNSTILE_SECRET_KEY not set; skipping check"); return true; }
  if (!token || typeof token !== "string" || token.length > 2048) return false;
  try {
    const form = new FormData();
    form.append("secret", env.TURNSTILE_SECRET_KEY);
    form.append("response", token);
    const ip = req.headers.get("CF-Connecting-IP");
    if (ip) form.append("remoteip", ip);
    const res  = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const data = await res.json();
    return data.success === true;
  } catch (err) {
    console.error("[turnstile] verify failed", err?.message || err);
    return false;
  }
}
__name(verifyTurnstile, "verifyTurnstile");

async function handleReviews(req, env) {
  try {
    await migrateReviewsIfNeeded(env);
    if (req.method === "GET") {
      // Reviews are only shown once there are enough recent ones to be useful:
      // at least REVIEWS_MIN_SHOWN approved reviews from the last 12 months
      // (for one film with ?film=, otherwise for the site as a whole).
      const film   = cleanTitle(new URL(req.url).searchParams.get("film") || "").toLowerCase();
      const cutoff = Date.now() - 365 * 24 * 60 * 60 * 1000;
      const recent = (await getApprovedReviews(env))
        .filter((r) => (Date.parse(r.date) || r.id) >= cutoff)
        .filter((r) => (film ? (r.filmTitle || "").toLowerCase() === film : !r.filmTitle))
        .sort((a, b) => b.id - a.id)
        .map(({ id, name, stars, text, date }) => ({ id, name, stars, text, date }));
      return jsonResponse(recent.length >= REVIEWS_MIN_SHOWN ? recent : [], req);
    }
    if (req.method === "POST") {
      const allowed = await checkRateLimit(env, req, "reviews");
      if (!allowed) return jsonResponse({ error: "Too many review submissions. Please wait a moment." }, req, { status: 429 });
      const { name, stars, text, filmTitle, turnstileToken } = await req.json();
      if (!stars || !text || text.trim().length < 10)
        return jsonResponse({ error: "Stars and review text required (min 10 chars)" }, req, { status: 400 });
      if (!(await verifyTurnstile(env, req, turnstileToken)))
        return jsonResponse({ error: "Please complete the check and try again." }, req, { status: 403 });
      const newReview = {
        id:       Date.now(),
        name:     (name || "Anonymous Parent").slice(0, 40),
        stars:    Math.min(5, Math.max(1, parseInt(stars))),
        text:     text.slice(0, 300),
        ...(cleanTitle(filmTitle) ? { filmTitle: cleanTitle(filmTitle) } : {}),
        date:     new Date().toISOString().split("T")[0],
        approved: false,
      };
      await env.REVIEWS.put(`review:${newReview.id}`, JSON.stringify(newReview));
      const index = await getReviewsIndex(env);
      index.push({ id: newReview.id, approved: false });
      await saveReviewsIndex(env, index);
      return jsonResponse({ success: true }, req);
    }
    return jsonResponse({ error: "Method not allowed" }, req, { status: 405 });
  } catch (err) {
    return jsonResponse({ error: err?.message || "Internal server error" }, req, { status: 500 });
  }
}
__name(handleReviews, "handleReviews");

// ── /api/scene-times ───────────────────────────────────────────────────────
// Parents send the time a scene starts. GET ?slug= returns the agreed times;
// POST { slug, moment, type, time, turnstileToken } adds one; DELETE ?slug=
// with the admin Bearer key clears a film's times (for abuse).
async function handleSceneTimes(req, env) {
  const url = new URL(req.url);
  try {
    if (req.method === "GET" || req.method === "DELETE") {
      const slug = String(url.searchParams.get("slug") || "").toLowerCase().slice(0, 80);
      const rec = await readFilmBySlug(env, slug);
      if (!rec?.tmdb_id) return jsonResponse({ error: "Film not found" }, req, { status: 404 });
      if (req.method === "DELETE") {
        if (!getAdminKey(req, env).valid) return jsonResponse({ error: "Unauthorised" }, req, { status: 401 });
        await clearSceneTimes(env, rec.tmdb_id);
        return jsonResponse({ ok: true }, req);
      }
      return jsonResponse({ agreed: agreedTimes(await readSceneTimes(env, rec.tmdb_id)) }, req, { headers: { "Cache-Control": "no-store" } });
    }
    if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, req, { status: 405 });
    if (!(await checkRateLimit(env, req, "scenes")))
      return jsonResponse({ error: "Too many times sent. Please wait a few minutes." }, req, { status: 429 });
    const body = await req.json().catch(() => ({}));
    const slug = String(body.slug || "").toLowerCase().slice(0, 80);
    const rec = await readFilmBySlug(env, slug);
    if (!rec?.tmdb_id) return jsonResponse({ error: "Film not found" }, req, { status: 404 });
    const markers = sceneMarkersFor(rec, slug);
    const m = String(body.moment || "");
    const isListed = markers?.moments?.some((x) => x.id === m);
    if (m !== "other" && !isListed) return jsonResponse({ error: "Unknown moment" }, req, { status: 400 });
    const type = String(body.type || "");
    if (m === "other" && !SCENE_TYPES[type]) return jsonResponse({ error: "Unknown scene type" }, req, { status: 400 });
    const t = parseTime(body.time);
    const maxSecs = (Number.isInteger(rec.runtime_mins) && rec.runtime_mins > 0 ? rec.runtime_mins + 1 : 300) * 60;
    if (t == null || t < 0 || t > maxSecs) return jsonResponse({ error: "Time is outside the film" }, req, { status: 400 });
    if (!(await verifyTurnstile(env, req, body.turnstileToken)))
      return jsonResponse({ error: "Please complete the check and try again." }, req, { status: 403 });
    await addSceneTime(env, rec.tmdb_id, { m, type, t }, getClientIP(req));
    return jsonResponse({ success: true }, req);
  } catch (err) {
    return jsonResponse({ error: "Internal server error" }, req, { status: 500 });
  }
}
__name(handleSceneTimes, "handleSceneTimes");

// ── /api/admin-reviews ─────────────────────────────────────────────────────

function getAdminKey(req, env) {
  const ADMIN_KEY  = env.ADMIN_SECRET_KEY;
  if (!ADMIN_KEY) return { valid: false, viaHeader: false };
  const authHeader = req.headers.get("Authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    return { valid: token === ADMIN_KEY, viaHeader: true };
  }
  const url      = new URL(req.url);
  const queryKey = url.searchParams.get("key");
  if (queryKey) {
    console.warn("[admin] \u26a0\ufe0f  Auth via query param is deprecated. Use Authorization: Bearer header.");
    return { valid: false, viaHeader: false }; // query-param auth disabled
  }
  return { valid: false, viaHeader: false };
}
__name(getAdminKey, "getAdminKey");

async function handleAdminReviews(req, env) {
  const auth = getAdminKey(req, env);
  if (!auth.valid) return jsonResponse({ error: "Unauthorised" }, req, { status: 401 });
  try {
    await migrateReviewsIfNeeded(env);
    if (req.method === "GET") {
      return jsonResponse(await getAllReviews(env), req);
    }
    if (req.method === "POST") {
      const { id, approved } = await req.json();
      const review = await getReview(env, id);
      if (!review) return jsonResponse({ error: "Review not found" }, req, { status: 404 });
      review.approved = approved;
      await env.REVIEWS.put(`review:${id}`, JSON.stringify(review));
      const index = await getReviewsIndex(env);
      const entry = index.find((e) => e.id === id);
      if (entry) { entry.approved = approved; await saveReviewsIndex(env, index); }
      return jsonResponse({ ok: true, review }, req);
    }
    if (req.method === "DELETE") {
      const { id } = await req.json();
      await env.REVIEWS.delete(`review:${id}`);
      const index    = await getReviewsIndex(env);
      const newIndex = index.filter((e) => e.id !== id);
      await saveReviewsIndex(env, newIndex);
      return jsonResponse({ ok: true }, req);
    }
    return jsonResponse({ error: "Method not allowed" }, req, { status: 405 });
  } catch (err) {
    return jsonResponse({ error: err?.message || "Internal error" }, req, { status: 500 });
  }
}
__name(handleAdminReviews, "handleAdminReviews");

// ── /api/searches ──────────────────────────────────────────────────────────

function normaliseSearchTitle(t) {
  return t.toLowerCase().trim().replace(/[^a-z0-9 ]/g, "").trim();
}
__name(normaliseSearchTitle, "normaliseSearchTitle");

async function handleSearches(req, env) {
  try {
    if (req.method === "POST") {
      const { title } = await req.json();
      if (!title) return jsonResponse({ ok: true }, req);
      if (!(await checkRateLimit(env, req, "searches"))) return jsonResponse({ ok: true }, req);
      const key   = "title:" + normaliseSearchTitle(title).slice(0, 60);
      const raw   = await env.SEARCHES.get(key);
      const entry = raw ? JSON.parse(raw) : { title: title.trim(), count: 0 };
      entry.count += 1;
      await env.SEARCHES.put(key, JSON.stringify(entry));
      return jsonResponse({ ok: true }, req);
    }
    if (req.method === "GET") {
      // Ranking only: raw search counts are not published (they were low enough
      // to read as a signal of low traction). Cached hourly (src/seo.js).
      const top = await popularSearches(env);
      return jsonResponse(top.map((e, i) => ({ rank: i + 1, title: e.title })), req);
    }
    return jsonResponse({ error: "Method not allowed" }, req, { status: 405 });
  } catch (err) {
    return jsonResponse({ error: err?.message || "Internal error" }, req, { status: 500 });
  }
}
__name(handleSearches, "handleSearches");

// ── /api/visits ────────────────────────────────────────────────────────────

async function handleVisits(req, env) {
  try {
    if (req.method === "POST") {
      const allowed = await checkRateLimit(env, req, "visits");
      if (!allowed) {
        const raw = await env.VISITS.get("count");
        return jsonResponse({ count: raw ? parseInt(raw, 10) : 0 }, req);
      }
      const raw     = await env.VISITS.get("count");
      const updated = (raw ? parseInt(raw, 10) : 0) + 1;
      await env.VISITS.put("count", String(updated));
      return jsonResponse({ count: updated }, req);
    }
    const raw = await env.VISITS.get("count");
    return jsonResponse({ count: raw ? parseInt(raw, 10) : 0 }, req);
  } catch (err) {
    return jsonResponse({ error: err?.message || "Internal server error" }, req, { status: 500 });
  }
}
__name(handleVisits, "handleVisits");

// ── /api/votes ─────────────────────────────────────────────────────────────

function normaliseVoteKey(title) {
  return "vote:" + title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").slice(0, 80);
}
__name(normaliseVoteKey, "normaliseVoteKey");

async function handleVotes(req, env) {
  try {
    const { title, direction } = await req.json();
    if (!title) return jsonResponse({ error: "title required" }, req, { status: 400 });
    if (req.method === "POST" && (direction === "up" || direction === "down")) {
      const allowed = await checkRateLimit(env, req, "votes");
      if (!allowed) return jsonResponse({ error: "Too many votes. Please wait a moment." }, req, { status: 429 });
    }
    const key     = normaliseVoteKey(title);
    const raw     = await env.VOTES.get(key);
    const current = raw ? JSON.parse(raw) : { up: 0, down: 0 };
    if (req.method === "POST" && (direction === "up" || direction === "down")) {
      current[direction] = (current[direction] || 0) + 1;
      await env.VOTES.put(key, JSON.stringify(current));
    }
    return jsonResponse(current, req);
  } catch (err) {
    return jsonResponse({ error: err?.message || "Internal server error" }, req, { status: 500 });
  }
}
__name(handleVotes, "handleVotes");

// ── /api/stats ─────────────────────────────────────────────────────────────

async function handleStats(req, env) {
  // Built from the film snapshot (no KV scan) and kept for 6 hours per location.
  const stats = await cachedJson("stats-v2", 6 * 3600, () => buildStats(env));
  if (!stats) {
    return new Response(
      JSON.stringify({ error: "No film data found" }),
      { status: 404, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } }
    );
  }
  return new Response(JSON.stringify(stats), {
    headers: {
      "Content-Type":                "application/json",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control":               "public, max-age=3600",
    },
  });
}
__name(handleStats, "handleStats");

async function buildStats(env) {
  const films = (await loadSeoFilms(env)).films
    .filter((f) => typeof f.year === "number" && f.year > 1900 && typeof f.stimulation_score === "number")
    .map((f) => ({
      title:               f.title || "Unknown",
      year:                f.year,
      stimulation_score:   f.stimulation_score,
      toddler_safe_score:  f.toddler_safe_score || null,
      streaming_platforms: Array.isArray(f.streaming_platforms) ? f.streaming_platforms : [],
      verdict:             f.verdict || null,
    }));
  if (!films.length) return null;

  const seen   = new Set();
  const unique = films.filter((f) => {
    const key = `${f.title.toLowerCase().trim()}:${f.year}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const decadeMap = {};
  for (const film of unique) {
    const decade = Math.floor(film.year / 10) * 10;
    const label  = `${decade}s`;
    if (!decadeMap[label]) {
      decadeMap[label] = { decade: label, year_start: decade, stimScores: [], safeScores: [], films: [] };
    }
    decadeMap[label].stimScores.push(film.stimulation_score);
    if (film.toddler_safe_score) decadeMap[label].safeScores.push(film.toddler_safe_score);
    decadeMap[label].films.push(film.title);
  }

  const avg = (arr) =>
    arr.length ? parseFloat((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : null;

  const byDecade = Object.values(decadeMap)
    .sort((a, b) => a.year_start - b.year_start)
    .map(({ decade, year_start, stimScores, safeScores, films }) => ({
      decade,
      year_start,
      film_count:      films.length,
      avg_stimulation: avg(stimScores),
      avg_safety:      avg(safeScores),
      films_sample:    films.slice(0, 5),
    }));

  const stimDist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const f of unique) {
    const score = Math.round(f.stimulation_score);
    if (score >= 1 && score <= 5) stimDist[score]++;
  }

  const platformMap = {};
  for (const f of unique) {
    for (const p of f.streaming_platforms) {
      platformMap[p] = (platformMap[p] || 0) + 1;
    }
  }
  const platformDist = Object.entries(platformMap)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([platform, count]) => ({
      platform,
      count,
      pct: Math.round((count / unique.length) * 100),
    }));

  const verdictMap = {};
  for (const f of unique) {
    if (f.verdict) verdictMap[f.verdict] = (verdictMap[f.verdict] || 0) + 1;
  }

  const allStim = unique.map((f) => f.stimulation_score);
  const allSafe = unique.filter((f) => f.toddler_safe_score).map((f) => f.toddler_safe_score);

  const stats = {
    generated_at:     new Date().toISOString(),
    total_films:      unique.length,
    avg_stimulation:  avg(allStim),
    avg_safety:       avg(allSafe),
    by_decade:        byDecade,
    stimulation_distribution: Object.entries(stimDist).map(([score, count]) => ({
      score: parseInt(score),
      count,
      pct: Math.round((count / unique.length) * 100),
    })),
    platform_distribution: platformDist,
    verdict_distribution:  Object.entries(verdictMap).map(([verdict, count]) => ({ verdict, count })),
  };

  return stats;
}
__name(buildStats, "buildStats");

// ── /og-image.png ─────────────────────────────────────────────────────────

var OG_IMAGE_B64 = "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AAAAgRAAAAAAAAAQCAEAAAAAAOCI8+MSAAAAAAAAZHc09R70wgghAAAAAABAH4VACAAAAAAAgEAIAAAAAAAACIQAAAAAAACAQAgAAAAAAAAIhAAAAAAAAIBACAAAAAAAAAiEAAAAAAAAgEAIAAAAAAAACIQAAAAAAACAQAgAAAAAAAAIhAAAAAAAAIBACAAAAAAAAAiEAAAAAAAAgEAIAAAAAAAACIQAAAAAAACAQAgAAAAAAAAIhAAAAAAAAIBACAAAAAAAAAiEAAAAAAAAgEAIAAAAAAAACIQAAAAAAACAQAgAAAAAAAAIhAAAAAAAAIBACAAAAAAAgEAIAAAAAAAACIQAAAAAAACAQAgAAAAAAAAIhAAAAAAAAIBACAAAAAAAAAiEAAAAAAAAgEAIAAAAAAAACIQAAAAAAACAQAgAAAAAAAAIhAAAAAAAAIBACAAAAAAAAAiEAAAAAAAAgEAIAAAAAAAACIQAAAAAAACAQAgAAAAAAAAIhAAAAAAAAIBACAAAAAAAAAiEAAAAAAAAgEAIAAAAAAAACIQAAAAAAACAQAgAAAAAAAAIhAAAAAAAAIBACAAAAAAAgECISwAAAAAAAIBACAAAAAAAAAiEAAAAAAAAgEAIAAAAAAAACIQAAAAAAACAQAgAAAAAAAAIhAAAAAAAAIBACAAAAAAAAAiEAAAAAAAAgEAIAAAAAAAACIQAAAAAAACAQAgAAAAAAABH1P8Hex+nQxEARQ0AAAAASUVORK5CYII=";

function handleOgImage() {
  const binary = atob(OG_IMAGE_B64);
  const bytes  = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Response(bytes.buffer, {
    headers: {
      "Content-Type":  "image/png",
      "Cache-Control": "public, max-age=2592000, immutable",
    },
  });
}

// ── /robots.txt ────────────────────────────────────────────────────────────


// ── /sitemap.xml ───────────────────────────────────────────────────────────


// ── Security headers ───────────────────────────────────────────────────────

var SECURITY_HEADERS = {
  "X-Frame-Options":        "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy":        "strict-origin-when-cross-origin",
  "Permissions-Policy":     "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline' https://*.googletagmanager.com https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

function applySecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
__name(applySecurityHeaders, "applySecurityHeaders");

// ── HTML enhancement: SEO meta + AdSense injection ─────────────────────────
// Injects into <head> immediately after the opening tag so our tags come
// first and take precedence. Also replaces any bare <title> with the
// optimised SEO title so Google sees a single, keyword-rich title tag.



// ── Homepage: serve directly so our fixes are guaranteed ──────────────────

// ── /admin ─────────────────────────────────────────────────────────────────

function handleAdminPage() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="google-adsense-account" content="ca-pub-9242512126873187">
<meta name="robots" content="noindex, nofollow">
<title>Little Screen \u00b7 Admin</title>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,400..700,100,0&family=Nunito:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root{--bg:#FBF5EA;--surface:#FFFFFF;--surface2:#F4ECDD;--border:#E9DFCC;--brand:#4A6A90;--brand-dim:#E9DFCC;--green:#3F6B4F;--green-dim:#E1ECE4;--red:#B5452F;--red-dim:#F6DDD6;--amber:#9A4F16;--amber-dim:#FBE3CC;--text:#2E2A3F;--text-muted:#6B6780;--text-dim:#5C5870;--star:#9A4F16;--radius:12px;--shadow:0 4px 24px rgba(0,0,0,0.4);}
  *{margin:0;padding:0;box-sizing:border-box;}
  body{font-family:'Nunito',sans-serif;background:var(--bg);color:var(--text);min-height:100vh;overflow-x:hidden;}
  #login-screen{min-height:100vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 0%,#1a2744 0%,var(--bg) 70%);}
  .login-card{background:var(--surface);border:1px solid var(--border);border-radius:20px;padding:48px 40px;width:100%;max-width:400px;box-shadow:var(--shadow);animation:fadeUp .5s ease both;}
  .login-logo{text-align:center;margin-bottom:32px;}.login-logo .icon{font-size:40px;display:block;margin-bottom:8px;}
  .login-logo h1{font-family:'Fraunces',serif;font-size:26px;color:var(--text);letter-spacing:-.5px;}
  .login-logo p{font-size:13px;color:var(--text-muted);margin-top:4px;letter-spacing:.08em;text-transform:uppercase;}
  .field{margin-bottom:20px;}.field label{display:block;font-size:12px;font-weight:600;color:var(--text-dim);text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;}
  .field input{width:100%;background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:13px 16px;font-family:'Nunito',sans-serif;font-size:15px;color:var(--text);outline:none;transition:border-color .2s;}
  .field input:focus{border-color:var(--brand);}
  .btn-primary{width:100%;background:var(--brand);color:#fff;border:none;border-radius:10px;padding:14px;font-family:'Nunito',sans-serif;font-size:15px;font-weight:600;cursor:pointer;transition:opacity .2s,transform .1s;}
  .btn-primary:hover{opacity:.9;}.btn-primary:active{transform:scale(.98);}
  .login-error{margin-top:16px;padding:12px 16px;background:var(--red-dim);border:1px solid var(--red);border-radius:8px;font-size:13px;color:var(--red);display:none;}
  #app{display:none;}
  header{background:var(--surface);border-bottom:1px solid var(--border);padding:0 32px;height:60px;display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;z-index:100;}
  .header-left{display:flex;align-items:center;gap:12px;}.header-left .logo{font-family:'Fraunces',serif;font-size:20px;color:var(--text);}
  .header-left .pill{background:var(--brand-dim);color:var(--brand);font-size:11px;font-weight:600;padding:3px 10px;border-radius:100px;text-transform:uppercase;letter-spacing:.08em;}
  .btn-logout{background:transparent;border:1px solid var(--border);border-radius:8px;padding:7px 14px;font-family:'Nunito',sans-serif;font-size:13px;color:var(--text-muted);cursor:pointer;transition:all .2s;}
  .btn-logout:hover{border-color:var(--red);color:var(--red);}
  .main{max-width:900px;margin:0 auto;padding:40px 24px;}
  .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:36px;}
  .stat-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:20px 24px;animation:fadeUp .4s ease both;}
  .stat-card:nth-child(2){animation-delay:.05s;}.stat-card:nth-child(3){animation-delay:.1s;}
  .stat-label{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.1em;color:var(--text-muted);margin-bottom:8px;}
  .stat-value{font-family:'Fraunces',serif;font-size:32px;color:var(--text);line-height:1;}
  .tabs{display:flex;gap:4px;background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:4px;margin-bottom:24px;width:fit-content;}
  .tab{padding:8px 20px;border-radius:7px;font-size:14px;font-weight:500;cursor:pointer;color:var(--text-muted);border:none;background:transparent;font-family:'Nunito',sans-serif;transition:all .2s;display:flex;align-items:center;gap:8px;}
  .tab.active{background:var(--surface2);color:var(--text);}
  .tab .badge{background:var(--amber);color:#000;font-size:11px;font-weight:700;padding:1px 7px;border-radius:100px;}
  .reviews-list{display:flex;flex-direction:column;gap:16px;}
  .review-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:24px;animation:fadeUp .35s ease both;transition:border-color .2s;}
  .review-card:hover{border-color:#E9DFCC;}.review-card.pending{border-left:3px solid var(--amber);}.review-card.approved{border-left:3px solid var(--green);}
  .review-top{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:12px;}
  .reviewer-info{display:flex;align-items:center;gap:12px;}
  .avatar{width:40px;height:40px;border-radius:50%;background:var(--brand-dim);color:var(--brand);font-weight:700;font-size:16px;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
  .reviewer-name{font-weight:600;font-size:15px;color:var(--text);}.reviewer-meta{font-size:12px;color:var(--text-muted);margin-top:2px;}
  .stars{color:var(--star);font-size:15px;letter-spacing:1px;}
  .status-badge{font-size:11px;font-weight:600;padding:4px 10px;border-radius:100px;text-transform:uppercase;letter-spacing:.06em;flex-shrink:0;}
  .status-badge.pending{background:var(--amber-dim);color:var(--amber);}.status-badge.approved{background:var(--green-dim);color:var(--green);}
  .review-text{font-size:15px;color:var(--text-dim);line-height:1.6;margin-bottom:20px;}
  .review-actions{display:flex;gap:10px;}
  .btn-approve,.btn-reject,.btn-delete{border:none;border-radius:8px;padding:8px 18px;font-family:'Nunito',sans-serif;font-size:13px;font-weight:600;cursor:pointer;transition:opacity .2s,transform .1s;display:flex;align-items:center;gap:6px;}
  .btn-approve{background:var(--green-dim);color:var(--green);}.btn-reject{background:var(--amber-dim);color:var(--amber);}.btn-delete{background:var(--red-dim);color:var(--red);margin-left:auto;}
  .btn-approve:hover,.btn-reject:hover,.btn-delete:hover{opacity:.8;}.btn-approve:active,.btn-reject:active,.btn-delete:active{transform:scale(.97);}
  .empty{text-align:center;padding:64px 24px;color:var(--text-muted);}.empty .icon{font-size:40px;margin-bottom:16px;}.empty p{font-size:15px;}
  .loading{display:flex;justify-content:center;padding:64px;}
  .spinner{width:32px;height:32px;border:3px solid var(--border);border-top-color:var(--brand);border-radius:50%;animation:spin .7s linear infinite;}
  #toast{position:fixed;bottom:24px;right:24px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:14px 20px;font-size:14px;font-weight:500;color:var(--text);box-shadow:var(--shadow);transform:translateY(80px);opacity:0;transition:all .3s cubic-bezier(.34,1.56,.64,1);z-index:999;}
  #toast.show{transform:translateY(0);opacity:1;}#toast.success{border-color:var(--green);}#toast.error{border-color:var(--red);}
  @keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
  @keyframes spin{to{transform:rotate(360deg)}}
  @keyframes slideOut{to{opacity:0;transform:translateX(20px);max-height:0;margin:0;padding:0;overflow:hidden}}
  .removing{animation:slideOut .3s ease forwards;pointer-events:none;}
</style>
</head>
<body>
<div id="login-screen">
  <div class="login-card">
    <div class="login-logo"><span class="icon">\u{1F3AC}</span><h1>Little Screen</h1><p>Admin Portal</p></div>
    <div class="field"><label>Admin Key</label><input type="password" id="key-input" placeholder="Enter your admin secret key" autocomplete="current-password"></div>
    <button class="btn-primary" onclick="login()">Sign In</button>
    <div class="login-error" id="login-error">Incorrect admin key. Please try again.</div>
  </div>
</div>
<div id="app">
  <header>
    <div class="header-left"><span class="logo">\u{1F3AC} Little Screen</span><span class="pill">Admin</span></div>
    <button class="btn-logout" onclick="logout()">Sign out</button>
  </header>
  <div class="main">
    <div class="stats">
      <div class="stat-card"><div class="stat-label">Total Reviews</div><div class="stat-value" id="stat-total">\u2014</div></div>
      <div class="stat-card"><div class="stat-label">Pending Approval</div><div class="stat-value" id="stat-pending" style="color:var(--amber)">\u2014</div></div>
      <div class="stat-card"><div class="stat-label">Approved &amp; Live</div><div class="stat-value" id="stat-approved" style="color:var(--green)">\u2014</div></div>
    </div>
    <div class="tabs">
      <button class="tab active" onclick="setTab('pending')" id="tab-pending">Pending <span class="badge" id="pending-badge">0</span></button>
      <button class="tab" onclick="setTab('approved')" id="tab-approved">Approved</button>
      <button class="tab" onclick="setTab('all')" id="tab-all">All Reviews</button>
    </div>
    <div id="reviews-container"></div>
  </div>
</div>
<div id="toast"></div>
<script>
  const API='/api/admin-reviews';
  let adminKey='',allReviews=[],currentTab='pending';
  function login(){const k=document.getElementById('key-input').value.trim();if(!k)return;adminKey=k;loadReviews();}
  document.getElementById('key-input').addEventListener('keydown',e=>{if(e.key==='Enter')login();});
  function logout(){adminKey='';allReviews=[];document.getElementById('app').style.display='none';document.getElementById('login-screen').style.display='flex';document.getElementById('key-input').value='';document.getElementById('login-error').style.display='none';}
  async function loadReviews(){showLoading();try{const res=await fetch(API,{headers:{'Authorization':'Bearer '+adminKey}});if(res.status===401){document.getElementById('login-error').style.display='block';adminKey='';hideLoading();return;}allReviews=await res.json();document.getElementById('login-screen').style.display='none';document.getElementById('login-error').style.display='none';document.getElementById('app').style.display='block';updateStats();renderReviews();}catch{toast('Failed to load reviews','error');hideLoading();}}
  function updateStats(){const p=allReviews.filter(r=>!r.approved).length,a=allReviews.filter(r=>r.approved).length;document.getElementById('stat-total').textContent=allReviews.length;document.getElementById('stat-pending').textContent=p;document.getElementById('stat-approved').textContent=a;const b=document.getElementById('pending-badge');b.textContent=p;b.style.display=p>0?'':'none';}
  function setTab(tab){currentTab=tab;document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));document.getElementById('tab-'+tab).classList.add('active');renderReviews();}
  function stars(n){return'\u2605'.repeat(n)+'\u2606'.repeat(5-n);}
  function initial(name){return(name||'A')[0].toUpperCase();}
  function renderReviews(){const container=document.getElementById('reviews-container');let f=allReviews;if(currentTab==='pending')f=allReviews.filter(r=>!r.approved);if(currentTab==='approved')f=allReviews.filter(r=>r.approved);if(f.length===0){container.innerHTML='<div class="empty"><div class="icon">'+(currentTab==='pending'?'\u2705':'\u{1F4AC}')+'</div><p>'+(currentTab==='pending'?'No reviews waiting for approval.':'No reviews here yet.')+'</p></div>';return;}const sorted=[...f].sort((a,b)=>b.id-a.id);container.innerHTML='<div class="reviews-list">'+sorted.map(r=>{const actions=r.approved?'<button class="btn-reject" onclick="setApproval('+r.id+',false)">\u21b9 Unpublish</button>':'<button class="btn-approve" onclick="setApproval('+r.id+',true)">\u2713 Approve</button>';return'<div class="review-card '+(r.approved?'approved':'pending')+'" id="card-'+r.id+'"><div class="review-top"><div class="reviewer-info"><div class="avatar">'+initial(r.name)+'</div><div><div class="reviewer-name">'+esc(r.name)+'</div><div class="reviewer-meta">'+r.date+' &nbsp;&middot;&nbsp; <span class="stars">'+stars(r.stars)+'</span></div></div></div><span class="status-badge '+(r.approved?'approved':'pending')+'">'+(r.approved?'Live':'Pending')+'</span></div><p class="review-text">&ldquo;'+esc(r.text)+'&rdquo;</p><div class="review-actions">'+actions+'<button class="btn-delete" onclick="deleteReview('+r.id+')">\u2715 Delete</button></div></div>';}).join('')+'</div>';}
  async function setApproval(id,approved){try{const res=await fetch(API,{method:'POST',headers:{'Authorization':'Bearer '+adminKey,'Content-Type':'application/json'},body:JSON.stringify({id,approved})});if(!res.ok)throw new Error();const r=allReviews.find(r=>r.id===id);if(r)r.approved=approved;updateStats();animateRemove('card-'+id,renderReviews);toast(approved?'\u2713 Review approved and live':'Review unpublished',approved?'success':'');}catch{toast('Action failed \u2014 please try again','error');}}
  async function deleteReview(id){if(!confirm('Permanently delete this review?'))return;try{const res=await fetch(API,{method:'DELETE',headers:{'Authorization':'Bearer '+adminKey,'Content-Type':'application/json'},body:JSON.stringify({id})});if(!res.ok)throw new Error();allReviews=allReviews.filter(r=>r.id!==id);updateStats();animateRemove('card-'+id,renderReviews);toast('Review deleted','');}catch{toast('Delete failed \u2014 please try again','error');}}
  function animateRemove(id,cb){const el=document.getElementById(id);if(!el){cb();return;}el.classList.add('removing');setTimeout(cb,320);}
  function esc(str){return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function showLoading(){document.getElementById('reviews-container').innerHTML='<div class="loading"><div class="spinner"></div></div>';}
  function hideLoading(){document.getElementById('reviews-container').innerHTML='';}
  let toastTimer;
  function toast(msg,type){const el=document.getElementById('toast');el.textContent=msg;el.className='show'+(type?' '+type:'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3000);}
</script>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
__name(handleAdminPage, "handleAdminPage");

// ── /privacy ───────────────────────────────────────────────────────────────

function handlePrivacyPage() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="google-adsense-account" content="ca-pub-9242512126873187">
<title>Privacy Policy \u00b7 Little Screen</title>
<meta name="description" content="Little Screen privacy policy. Learn how we handle your data in accordance with UK GDPR.">
<link rel="canonical" href="${SEO_SITE_URL}/privacy">
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,400..700,100,0&family=Nunito:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  *{margin:0;padding:0;box-sizing:border-box;}
  body{font-family:'Nunito',sans-serif;background:#FBF5EA;color:#2E2A3F;line-height:1.7;}
  header{background:#FFFFFF;border-bottom:1px solid #E9DFCC;padding:16px 32px;display:flex;align-items:center;justify-content:space-between;}
  .logo{font-family:'Fraunces',serif;font-size:22px;color:#2E2A3F;text-decoration:none;}
  .back{font-size:14px;color:#6B6780;text-decoration:none;}.back:hover{color:#4A6A90;}
  .content{max-width:720px;margin:0 auto;padding:56px 24px;}
  h1{font-family:'Fraunces',serif;font-size:40px;color:#2E2A3F;margin-bottom:8px;letter-spacing:-0.5px;}
  .updated{font-size:13px;color:#6B6780;margin-bottom:48px;}
  h2{font-size:18px;font-weight:600;color:#2E2A3F;margin:36px 0 12px;}
  p{font-size:15px;color:#5C5870;margin-bottom:16px;}
  ul{font-size:15px;color:#5C5870;margin:0 0 16px 24px;}ul li{margin-bottom:8px;}
  a{color:#4A6A90;text-decoration:none;}a:hover{text-decoration:underline;}
  .rule{border:none;border-top:1px solid #E9DFCC;margin:40px 0;}
  footer{text-align:center;padding:32px;font-size:13px;color:#6B6780;}
</style>
</head>
<body>
<header>
  <a class="logo" href="/">\u{1F3AC} Little Screen</a>
  <a class="back" href="/">\u2190 Back to site</a>
</header>
<div class="content">
  <h1>Privacy Policy</h1>
  <p class="updated">Last updated: December 2026</p>
  <p>Little Screen (&ldquo;we&rdquo;, &ldquo;us&rdquo;, &ldquo;our&rdquo;) operates littlescreen.app. This policy explains what data we collect, why we collect it, and how we use it. We are committed to protecting your privacy in accordance with UK GDPR and the Data Protection Act 2018.</p>
  <h2>1. Who we are</h2>
  <p>Little Screen is a screen guide for parents of toddlers and pre-schoolers, based in the United Kingdom. If you have any questions about this policy, contact us at: <a href="mailto:littlescreenai@gmail.com">littlescreenai@gmail.com</a></p>
  <h2>2. What data we collect</h2>
  <p>We collect the following data when you use the site:</p>
  <ul>
    <li><strong>Film searches</strong> &mdash; we record anonymised search terms (film titles only) to improve our recommendations. No personal information is stored.</li>
    <li><strong>Reviews</strong> &mdash; if you submit a review, we store your chosen display name, star rating, review text, and submission date. Reviews are manually moderated before publication.</li>
    <li><strong>Parent answers</strong> &mdash; if you answer the quick questions on a film or TV page (your child&rsquo;s age group, whether they were scared and by what, how they were afterwards, and whether you&rsquo;d watch it again), we add each answer to a running total for that title. We don&rsquo;t ask for a name or keep your answers as a separate record. To stop the same connection answering twice, we also keep a scrambled code made from your IP address, separate from the answers. It stops working after 30 days, and is deleted the next time someone answers for that title.</li>
    <li><strong>Visit counts</strong> &mdash; we maintain an anonymised counter of site visits. No IP addresses are stored against this counter.</li>
    <li><strong>Votes</strong> &mdash; up/down votes on films are stored anonymously without any personal identifier.</li>
    <li><strong>Weekly email</strong> &mdash; if you sign up, your email address, the page you signed up on, and your IP address (used only to block spam signups) are passed to our email service, Buttondown. We don&rsquo;t keep a copy on our own servers. You&rsquo;re only added once you confirm by clicking the link in the email we send.</li>
  </ul>
  <h2>3. Cookies and third-party services</h2>
  <p>If you choose UK or US at the top of the page, we store that choice in a cookie called <code>ls_region</code> for up to a year, so the site remembers it. It holds only &ldquo;uk&rdquo; or &ldquo;us&rdquo;. We use the country your connection comes from, provided by Cloudflare, only to offer visitors in the United States the US version, and we don&rsquo;t store it. If you filter a list by where films and shows were made, that choice stays on your device.</p>
  <p>We use the following third-party services which may set cookies or collect data:</p>
  <ul>
    <li><strong>Google Analytics</strong> &mdash; collects anonymised usage data. You can opt out via <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener">Google&rsquo;s opt-out tool</a>.</li>
    <li><strong>Buttondown</strong> &mdash; sends our weekly email and stores the list of people who signed up. Buttondown is based in the United States. Their privacy policy is at <a href="https://buttondown.com/legal/privacy" target="_blank" rel="noopener">buttondown.com/legal/privacy</a>.</li>
    <li><strong>Cloudflare Turnstile</strong> &mdash; checks that forms are sent by a person, not a bot. It loads when you start filling in a form and sees your IP address and browser details. See <a href="https://www.cloudflare.com/turnstile-privacy-policy/" target="_blank" rel="noopener">Cloudflare&rsquo;s Turnstile privacy notice</a>.</li>
    <li><strong>TMDB (The Movie Database)</strong> &mdash; we fetch film data and poster images from TMDB. Their privacy policy is at <a href="https://www.themoviedb.org/privacy-policy" target="_blank" rel="noopener">themoviedb.org/privacy-policy</a>.</li>
    <li><strong>Google Fonts</strong> &mdash; fonts are loaded from Google&rsquo;s servers, which may log your IP address.</li>
  </ul>
  <h2>4. Legal basis for processing</h2>
  <ul>
    <li><strong>Legitimate interests</strong> &mdash; anonymised search tracking and visit counts help us improve the service.</li>
    <li><strong>Legitimate interests</strong> &mdash; the scrambled code from your IP address keeps parent answers fair and free of spam.</li>
    <li><strong>Consent</strong> &mdash; by submitting a review, you consent to us storing and potentially publishing your display name and review text.</li>
    <li><strong>Consent</strong> &mdash; you choose to sign up for the weekly email and confirm it by email. You can unsubscribe at any time with the link at the bottom of every email.</li>
  </ul>
  <h2>5. How long we keep your data</h2>
  <ul>
    <li>Reviews are kept indefinitely unless you request deletion.</li>
    <li>Totals from parent answers are kept indefinitely. They can&rsquo;t be traced back to you, so we can&rsquo;t pick out or delete one person&rsquo;s answers.</li>
    <li>Your email address is kept until you unsubscribe or ask us to delete it.</li>
    <li>Anonymised search counts and visit data are kept for up to 12 months.</li>
    <li>Vote data is kept indefinitely in anonymised form.</li>
  </ul>
  <h2>6. Your rights</h2>
  <p>Under UK GDPR, you have the right to access, correct, or delete your data, and to lodge a complaint with the ICO at <a href="https://ico.org.uk" target="_blank" rel="noopener">ico.org.uk</a>. Contact us at <a href="mailto:littlescreenai@gmail.com">littlescreenai@gmail.com</a> to exercise these rights.</p>
  <h2>7. Data storage and security</h2>
  <p>Site data is stored on Cloudflare&rsquo;s infrastructure. Weekly email addresses are stored by Buttondown in the United States. We do not sell or share your personal data with third parties for marketing purposes.</p>
  <h2>8. Children&rsquo;s privacy</h2>
  <p>Little Screen is a service for parents and carers, not for children. We do not knowingly collect personal data from anyone under the age of 13. When a parent tells us their child&rsquo;s age group, it only goes into a total, never next to a name or anything else that identifies the child.</p>
  <h2>9. Changes to this policy</h2>
  <p>We may update this policy from time to time. The date at the top of this page will always reflect the most recent version.</p>
  <hr class="rule">
  <p>Questions? Email <a href="mailto:littlescreenai@gmail.com">littlescreenai@gmail.com</a></p>
</div>
<footer>Little Screen &copy; 2026 &nbsp;&middot;&nbsp; <a href="/privacy">Privacy Policy</a></footer>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
__name(handlePrivacyPage, "handlePrivacyPage");


// ── Router ─────────────────────────────────────────────────────────────────








// ── /api/test-groq ─────────────────────────────────────────────────────────




async function handleFavicon(req) {
  // Simple film camera emoji as SVG favicon
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🎬</text></svg>`;
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" }
  });
}
__name(handleFavicon, "handleFavicon");

var ROUTES = {
  "/api/chat":          handleChat,
  "/api/cinema":        handleCinema,
  "/api/poster":        handlePoster,
  "/api/tmdb-image":    handleTmdbImage,
  "/api/reviews":       handleReviews,
  "/api/admin-reviews": handleAdminReviews,
  "/api/searches":      handleSearches,
  "/api/film":          handleFilmApi,
  "/api/visits":        handleVisits,
  "/api/votes":         handleVotes,
  "/api/stats":         handleStats,
  "/api/health":        handleHealth,
  "/api/scene-times":   handleSceneTimes,
  "/api/parent-taps":   (req, env) => handleParentTaps(req, env, {
    jsonResponse, checkRateLimit, getClientIP, verifyTurnstile,
    isAdmin: (r, e) => getAdminKey(r, e).valid,
    findId: async (kind, slug) => (kind === "tv" ? getTvShow(slug)?.slug : (await readFilmBySlug(env, slug))?.tmdb_id) || null,
  }),
  "/api/subscribe":     (req, env) => handleSubscribe(req, env, { jsonResponse, checkRateLimit, getClientIP }),
  "/api/titles":        (req, env) => handleTitles(req, env, { jsonResponse }),
  "/api/tv-search":     (req, env) => handleTvSearch(req, env, { jsonResponse, checkRateLimit }),
  "/admin":             handleAdminPage,
  "/privacy":           handlePrivacyPage,
  "/how-we-score":      handleHowWeScore,
};

// ── /film/:slug ────────────────────────────────────────────────────────────

function slugToTitle(slug) {
  return slug
    .replace(/-/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase());
}
__name(slugToTitle, "slugToTitle");

function titleToSlug(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
__name(titleToSlug, "titleToSlug");

function verdictColor(verdict) {
  // Same colours as the homepage verdict badges (DESIGN.md: mint = calm/good, amber = OK, coral = caution).
  if (!verdict) return "#9A4F16";
  const v = verdict.toLowerCase();
  if (v === "great")   return "#3F6B4F";
  if (v === "good")    return "#9A4F16";
  if (v === "caution" || v === "avoid") return "#B5452F";
  return "#9A4F16";
}
__name(verdictColor, "verdictColor");

function scoreCircles(score, color) {
  const n = Math.round(score || 0);
  let out = "";
  for (let i = 1; i <= 5; i++) {
    out += `<span style="display:inline-block;width:14px;height:14px;border-radius:50%;margin-right:4px;background:${i <= n ? color : "#E9DFCC"};"></span>`;
  }
  return out;
}
__name(scoreCircles, "scoreCircles");

// "Checked score" panel (hand-set scores with reasons) or "AI estimate" note,
// both linking to /how-we-score. Fields come from src/fixed-scores.js.
function scoreSourceBlock(film, region = "uk") {
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const link = `<a href="/how-we-score" style="color:#4A6A90;text-decoration:none;white-space:nowrap">How we score →</a>`;
  if (film.score_source !== "checked") {
    return `<p style="margin-top:14px;font-size:13px;color:#5C5870;line-height:1.5">AI estimate: this film doesn't have a checked score yet. ${link}</p>`;
  }
  const moments = Array.isArray(film.scary_moments) ? film.scary_moments : film.scary_moments ? [film.scary_moments] : [];
  const reviewed = film.reviewed ? new Date(film.reviewed).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
  return `<div style="margin-top:16px;padding:14px 16px;border:1px solid rgba(52,211,153,0.35);border-radius:12px;background:rgba(52,211,153,0.06);font-size:14px;line-height:1.55;color:#4A4660">
      <div style="font-weight:600;color:#3F6B4F;margin-bottom:6px">✓ Checked score${reviewed ? ` <span style="font-weight:400;color:#5C5870">· reviewed ${esc(reviewed)}</span>` : ""}</div>
      ${region === "us" && film.bbfc ? `<p style="margin:0 0 8px">${film.us_rating ? `<strong>Rated ${esc(film.us_rating)}</strong> in the United States. ` : ""}Our safety score starts from the UK's film ratings board (BBFC), which rates it ${esc(film.bbfc)}${film.bbfc_advice ? `: ${esc(film.bbfc_advice)}` : ""}.</p>` : film.bbfc ? `<p style="margin:0 0 8px"><strong>BBFC ${esc(film.bbfc)}</strong>${film.bbfc_advice ? `: ${esc(film.bbfc_advice)}` : ""}</p>` : ""}
      ${film.safe_reason ? `<p style="margin:0 0 6px"><strong>Why safety ${esc(film.toddler_safe_score)}/5:</strong> ${esc(film.safe_reason)}</p>` : ""}
      ${film.stim_reason ? `<p style="margin:0 0 6px"><strong>Why stimulation ${esc(film.stimulation_score)}/5:</strong> ${esc(film.stim_reason)}</p>` : ""}
      ${moments.length ? `<p style="margin:0 0 6px"><strong>Moments to watch for:</strong> ${moments.map(esc).join("; ")}.</p>` : ""}
      ${film.min_age ? `<p style="margin:0 0 6px"><strong>Our suggested age:</strong> ${esc(film.min_age)}+</p>` : ""}
      <p style="margin:6px 0 0">${link}</p>
    </div>`;
}
__name(scoreSourceBlock, "scoreSourceBlock");

async function handleFilmPage(request, env, slug) {
  // One stored record per film (src/film-store.js): the same one search,
  // Discover and the homepage use. Created here on first visit.
  let film = await readFilmBySlug(env, slug);
  if (film) {
    film = presentFilm(film, slug);
  } else {
    let tmdbMatch = null;
    if (env.TMDB_API_KEY) {
      try {
        // Try the checked title (with and without its year), then its aliases,
        // so UK titles like Zootropolis still find TMDB's entry.
        const fx = getFixedScore(slug);
        const names = [...new Set([fx?.title || displayTitle(slug), ...(fx?.aliases || []).map(slugToTitle)])];
        for (const name of names) {
          tmdbMatch = (fx?.year && await searchTMDBMovie(env, name, fx.year)) || await searchTMDBMovie(env, name);
          if (tmdbMatch) break;
        }
      } catch {}
    }
    if (!tmdbMatch) {
      return new Response("Film not found", { status: 404, headers: { "Content-Type": "text/plain" } });
    }
    film = (await getFilm(env, { slug, match: tmdbMatch })) || { title: displayTitle(slug) };
  }
  film.slug = film.slug || slug;

  // 2b. No scores (AI failure or a bad cached entry): never show 0/5 to parents
  if (!(typeof film.toddler_safe_score === "number" && film.toddler_safe_score >= 1)) {
    const t = String(film.title || slugToTitle(slug)).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="robots" content="noindex"><title>${t} | Little Screen</title></head><body style="font-family:system-ui,sans-serif;background:#FBF5EA;color:#2E2A3F;padding:48px 20px;text-align:center;line-height:1.6"><h1 style="font-size:24px;font-family:Georgia,serif">${t}</h1><p style="margin:12px auto 20px;color:#4A4660;max-width:420px">We couldn't load the scores for this film just now. This is usually temporary, so try again in a minute.</p><p><a style="display:inline-block;background:#9A4F16;color:#FBF5EA;font-weight:600;border-radius:40px;padding:12px 24px;text-decoration:none" href="">Try again</a></p><p style="margin-top:16px"><a style="color:#9A4F16" href="/">Search another film</a></p></body></html>`, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "300" } });
  }

  const region = regionOf(request);
  if (region === "us") {
    const us = await usFacts(env, "film", film.tmdb_id);
    film.us_rating = us?.rating || null;
    film.streaming_platforms = us?.streaming || [];
  }

  // 3. Build meta
  const safeScore = film.toddler_safe_score || 0;
  const stimScore = film.stimulation_score  || 0;
  const verdict   = film.verdict  || "good";
  const vColor    = verdictColor(verdict);
  const seo       = filmSeoMeta({ ...film, slug: film.slug || slug });
  const metaTitle = seo.title.replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const metaDesc  = seo.description;
  let seoSections = "";
  try { seoSections = await filmSeoSections(env, { ...film, slug: film.slug || slug }); } catch {}
  let listSection = "";
  try { listSection = filmListSection({ ...film, slug: film.slug || slug }); } catch {}
  const sceneMarkers = sceneMarkersFor(film, slug);
  let sceneSection = "";
  try { sceneSection = sceneSectionHtml(film, sceneMarkers, film.tmdb_id ? await readSceneTimes(env, film.tmdb_id) : [], env.TURNSTILE_SITE_KEY); } catch {}
  const taps = film.tmdb_id ? await readTaps(env, "film", film.tmdb_id) : null;
  const tapsSection = film.tmdb_id ? tapsSectionHtml({ kind: "film", slug: film.slug, title: film.title, ages: taps, siteKey: env.TURNSTILE_SITE_KEY }) : "";
  if (sceneMarkers) film.scary_moments = []; // the scenes section lists them, with positions

  const positiveTags = Array.isArray(film.positive_tags) ? film.positive_tags : [];
  const warningTags  = Array.isArray(film.warning_tags)  ? film.warning_tags  : [];

  // JSON-LD Movie schema
  const jsonLD = JSON.stringify({
    "@context": "https://schema.org",
    "@type":    "Movie",
    "name":     film.title,
    ...(film.year ? { "datePublished": String(film.year) } : {}),
    "description": film.summary || metaDesc,
    ...(film.poster_url ? { "image": film.poster_url } : {}),
    "url": `${SEO_SITE_URL}/film/${film.slug}`,
    "audience": { "@type": "PeopleAudience", "audienceType": "Parents of toddlers and pre-schoolers" },
    ...(film.bbfc ? { "contentRating": `BBFC ${film.bbfc}` } : {}),
  }).replace(/</g, "\\u003c");

  // 4. Render HTML
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="google-adsense-account" content="ca-pub-9242512126873187">
<title>${metaTitle}</title>
<meta name="description" content="${metaDesc.replace(/"/g, "&quot;")}">
<link rel="canonical" href="${SEO_SITE_URL}/film/${film.slug}">
<meta property="og:type"        content="website">
<meta property="og:title"       content="${metaTitle.replace(/"/g, "&quot;")}">
<meta property="og:description" content="${metaDesc.replace(/"/g, "&quot;")}">
<meta property="og:url"         content="${SEO_SITE_URL}/film/${film.slug}">
<meta property="og:image"       content="${film.poster_url ? film.poster_url.replace("/w342/", "/w780/") : SEO_OG_IMAGE}">
<meta name="twitter:image"       content="${film.poster_url ? film.poster_url.replace("/w342/", "/w780/") : SEO_OG_IMAGE}">
<meta name="twitter:card"        content="summary_large_image">
<meta name="twitter:title"       content="${metaTitle.replace(/"/g, "&quot;")}">
<meta name="twitter:description" content="${metaDesc.replace(/"/g, "&quot;")}">
<script type="application/ld+json">${jsonLD}</script>
${seo.ldHtml}
${FILM_GA_SNIPPET}
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,400..700,100,0&family=Nunito:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  *{margin:0;padding:0;box-sizing:border-box;}
  body{font-family:'Nunito',sans-serif;background:#FBF5EA;color:#2E2A3F;min-height:100vh;}
  a{color:#4A6A90;text-decoration:none;}a:hover{text-decoration:underline;}
  header{background:#FFFFFF;border-bottom:1px solid #E9DFCC;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;}
  .logo{font-family:'Fraunces',serif;font-size:22px;color:#2E2A3F;text-decoration:none;}
  .back{font-size:14px;color:#6B6780;text-decoration:none;transition:color .2s;}.back:hover{color:#4A6A90;text-decoration:none;}
  .page{max-width:860px;margin:0 auto;padding:40px 24px 80px;}
  .hero{display:grid;grid-template-columns:200px 1fr;gap:32px;margin-bottom:40px;}
  @media(max-width:600px){.hero{grid-template-columns:1fr;}.poster{max-width:160px;}}
  .poster{width:100%;border-radius:12px;overflow:hidden;background:#FFFFFF;aspect-ratio:2/3;display:flex;align-items:center;justify-content:center;font-size:48px;}
  .poster img{width:100%;height:100%;object-fit:cover;border-radius:12px;}
  .hero-info{display:flex;flex-direction:column;gap:12px;padding-top:4px;}
  .film-title{font-family:'Fraunces',serif;font-size:36px;color:#2E2A3F;line-height:1.1;letter-spacing:-0.5px;}
  .film-meta{font-size:14px;color:#6B6780;display:flex;gap:12px;flex-wrap:wrap;}
  .age-warning{display:inline-block;margin-left:6px;font-size:13px;font-weight:600;color:#B5452F;}
  .verdict-badge{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:100px;font-size:14px;font-weight:600;background:${vColor}22;color:${vColor};border:1px solid ${vColor}44;}
  .streaming{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;}
  a.stream-pill{text-decoration:none;}
  .stream-pill{background:#F4ECDD;border:1px solid #E9DFCC;border-radius:8px;padding:5px 12px;font-size:13px;color:#5C5870;}
  .section{background:#FFFFFF;border:1px solid #E9DFCC;border-radius:14px;padding:24px;margin-bottom:20px;}
  .section-title{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.1em;color:#6B6780;margin-bottom:16px;}
  .scores{display:grid;grid-template-columns:1fr 1fr;gap:20px;}
  @media(max-width:500px){.scores{grid-template-columns:1fr;}}
  .score-label{font-size:14px;font-weight:500;color:#2E2A3F;margin-bottom:8px;}
  .score-sub{font-size:12px;color:#6B6780;margin-top:4px;}
  .summary{font-size:15px;color:#5C5870;line-height:1.7;}
  .tags{display:flex;flex-wrap:wrap;gap:8px;}
  .tag{padding:5px 12px;border-radius:8px;font-size:13px;font-weight:500;}
  .tag-pos{background:#E1ECE4;color:#3F6B4F;border:1px solid #E1ECE4;}
  .tag-warn{background:#FBE3CC;color:#9A4F16;border:1px solid #FBE3CC;}
  .parent-note{font-size:15px;color:#5C5870;line-height:1.6;font-style:italic;border-left:3px solid #4A6A90;padding-left:16px;}
  .votes-row{display:flex;align-items:center;gap:16px;}
  .vote-btn{background:#F4ECDD;border:1px solid #E9DFCC;border-radius:8px;padding:10px 20px;font-size:14px;font-weight:500;color:#2E2A3F;cursor:pointer;transition:all .2s;display:flex;align-items:center;gap:8px;}
  .vote-btn:hover{border-color:#4A6A90;color:#4A6A90;}
  .form-label{font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#6B6780;margin-bottom:4px;display:block;}
  .form-input{width:100%;background:#FBF5EA;border:1px solid #E9DFCC;border-radius:8px;padding:10px 14px;font-family:'Nunito',sans-serif;font-size:14px;color:#2E2A3F;outline:none;transition:border-color .2s;}
  .form-input:focus{border-color:#4A6A90;}
  .submit-btn{background:#4A6A90;color:#fff;border:none;border-radius:8px;padding:11px 24px;font-family:'Nunito',sans-serif;font-size:14px;font-weight:600;cursor:pointer;transition:opacity .2s;align-self:flex-start;}
  .submit-btn:hover{opacity:.85;}
  .cta{text-align:center;padding:40px 24px 0;}
  .cta-link{display:inline-flex;align-items:center;gap:8px;background:#F4ECDD;border:1px solid #E9DFCC;border-radius:10px;padding:12px 24px;font-size:15px;font-weight:500;color:#2E2A3F;text-decoration:none;transition:border-color .2s;}
  .cta-link:hover{border-color:#4A6A90;text-decoration:none;}
  footer{text-align:center;padding:32px 24px;font-size:13px;color:#6B6780;border-top:1px solid #FFFFFF;margin-top:40px;}
  .empty-poster{font-size:56px;opacity:.4;}
${SCENE_CSS}
${TAPS_CSS}
</style>
${FILM_THEME_HEAD}
</head>
<body>
<header>
  <a class="logo" href="/">🎬 Little Screen</a>
  <a class="back" href="/">← Back to search</a>
</header>

<div class="page">
  <nav style="font-size:13px;color:#6B6780;margin-bottom:16px"><a style="color:#6B6780" href="/">Home</a> › <a style="color:#6B6780" href="/films">Film guides</a> › ${String(film.title).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))}</nav>

  <!-- Hero -->
  <div class="hero">
    <div class="poster">
      ${film.poster_url
        ? `<img src="${film.poster_url}" alt="${film.title} poster" loading="lazy">`
        : `<span class="empty-poster"></span>`}
    </div>
    <div class="hero-info">
      <h1 class="film-title">${film.title}</h1>
      <div class="film-meta">
        ${film.year ? `<span>${film.year}</span>` : ""}
        ${film.runtime_mins ? `<span>${film.runtime_mins} mins</span>` : ""}
        ${film.us_rating ? `<span>Rated ${film.us_rating}</span>` : ""}
      </div>
      ${film.badge ? `<div><span class="verdict-badge">${film.badge}</span>${film.age_warning ? ` <span class="age-warning">${film.age_warning}</span>` : ""}</div>` : ""}
      ${film.streaming_platforms?.length ? `
      <div>
        <div class="streaming">
          ${film.streaming_platforms.map(p => { const u = platformUrl(p, film.title, film.tmdb_id, env.AMAZON_ASSOCIATE_TAG, region); return u ? `<a class="stream-pill" href="${u.replace(/"/g, "&quot;")}" target="_blank" rel="noopener sponsored">${p}</a>` : `<span class="stream-pill">${p}</span>`; }).join("")}
        </div>
      </div>` : ""}
      ${tapsSection ? TAPS_LINK : ""}
    </div>
  </div>

  <!-- Scores -->
  <div class="section">
    <div class="section-title">Toddler scores</div>
    ${filmScoreMeters(safeScore, stimScore)}
    ${tapsHeadline(taps)}
    ${scoreSourceBlock(film, region)}
  </div>

  ${FOLLOW_LINE}

  ${sceneSection}

  ${listSection}

  ${tapsSection}

  <!-- Parent note -->
  ${film.parent_note ? `
  <div class="section">
    <div class="section-title">Parent note</div>
    <p class="parent-note">${film.parent_note}</p>
  </div>` : ""}

  <!-- Tags -->
  ${positiveTags.length || warningTags.length ? `
  <div class="section">
    <div class="section-title">Content guide</div>
    <div class="tags">
      ${positiveTags.map(t => `<span class="tag tag-pos">${POSITIVE_TAGS[t]}</span>`).join("")}
      ${warningTags.map(t => `<span class="tag tag-warn">${WARNING_TAGS[t]}</span>`).join("")}
    </div>
  </div>` : ""}

  <!-- Summary -->
  ${film.summary ? `
  <div class="section">
    <div class="section-title">Parent summary</div>
    <p class="summary">${film.summary}</p>
  </div>` : ""}

  ${seoSections}

  <!-- Votes -->
  <div class="section">
    <div class="section-title">Parent votes</div>
    <div class="votes-row">
      <button class="vote-btn" onclick="vote('up')" id="btn-up" aria-label="Yes, the scores look right">Scores look right <span id="count-up">—</span></button>
      <button class="vote-btn" onclick="vote('down')" id="btn-down" aria-label="No, the scores look wrong">Scores look wrong <span id="count-down">—</span></button>
      <span id="vote-msg" style="font-size:13px;color:#6B6780;"></span>
    </div>
  </div>

  <!-- CTA -->
  <div class="cta">
    <a class="cta-link" href="/">Search another film</a>
  </div>

</div>

<footer>Little Screen &copy; 2026 &nbsp;&middot;&nbsp; <a href="/privacy" style="color:#6B6780;">Privacy Policy</a></footer>

<script>
  const FILM_TITLE = ${JSON.stringify(film.title)};
  let voted = false;

  // Load votes
  async function loadVotes() {
    try {
      const r = await fetch('/api/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: FILM_TITLE })
      });
      const d = await r.json();
      document.getElementById('count-up').textContent   = d.up   || 0;
      document.getElementById('count-down').textContent = d.down || 0;
    } catch {}
  }

  // Vote
  async function vote(dir) {
    if (voted) { document.getElementById('vote-msg').textContent = 'Already voted!'; return; }
    voted = true;
    document.getElementById('vote-msg').textContent = 'Thanks for voting!';
    try {
      const r = await fetch('/api/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: FILM_TITLE, direction: dir })
      });
      const d = await r.json();
      document.getElementById('count-up').textContent   = d.up   || 0;
      document.getElementById('count-down').textContent = d.down || 0;
    } catch {}
  }

  loadVotes();
</script>
${MOBILE_TABBAR}
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" }
  });
}
__name(handleFilmPage, "handleFilmPage");

// Adds links to the SEO film guides on the static pages, so they are crawlable
// from the homepage without changing the files in public/.
function addGuideLinks(pathname, response, env = {}) {
  if (!(response.headers.get("Content-Type") || "").includes("text/html")) return response;
  const p = pathname.replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  if (!["/", "/index", "/stimulation", "/about", "/top10", "/cinema"].includes(p)) return response;
  const footerLinks = ' · <a href="/films">Film guides</a> · <a href="/tv">TV show guides</a> · <a href="/low-stimulation-movies-and-shows">Low stimulation movies and shows</a> · <a href="/calm-films-for-toddlers">Calm films for toddlers</a> · <a href="/calm-tv-shows-for-toddlers">Calm TV shows</a>';
  const tsKey  = String(env.TURNSTILE_SITE_KEY || "").replace(/[^\w-]/g, "");
  const amzTag = String(env.AMAZON_ASSOCIATE_TAG || "").replace(/[^\w-]/g, "");
  return new HTMLRewriter()
    .on("head", { element(el) {
      if (tsKey) el.append(`<meta name="turnstile-site-key" content="${tsKey}">`, { html: true });
      if (amzTag) el.append(`<meta name="amazon-associate-tag" content="${amzTag}">`, { html: true });
    } })
    .on("#visitCounter", { element(el) { el.before(`<p style="text-align:center;margin:1rem 0 0;font-size:0.8rem;color:#5C5870">Parent guides${footerLinks}</p>`, { html: true }); } })
    .on("footer", { element(el) { el.append(`<p style="margin-top:8px;font-size:0.8rem">Parent guides${footerLinks}</p>`, { html: true }); } })
    .transform(response);
}
__name(addGuideLinks, "addGuideLinks");

// Homepage "Films with checked scores" grid (item 20), rendered on the
// server from the same records as the film pages. Memoised per isolate.
// A short, hand-picked mix of well-known films from gentle to intense; the
// full list lives on /films.
var HOME_PICKS = [
  "the-gruffalo", "winnie-the-pooh", "my-neighbour-totoro", "paddington-2",
  "finding-nemo", "frozen", "toy-story", "moana-2",
  "encanto", "paw-patrol-the-movie", "the-lion-king", "the-super-mario-bros-movie",
];
// The same mix for US visitors, with films better known there.
var HOME_PICKS_US = [
  "winnie-the-pooh", "my-neighbour-totoro", "the-peanuts-movie", "paddington-2",
  "finding-nemo", "frozen", "toy-story", "moana-2",
  "encanto", "zootropolis", "the-lion-king", "the-super-mario-bros-movie",
];
// Example searches on the homepage for US visitors (the UK ones are in index.html).
var US_EXAMPLES = {
  "#filmExamples": ["quickSearch", ["Toy Story", "Frozen", "Paddington", "Finding Nemo", "Zootopia", "Encanto", "Winnie the Pooh", "Moana"]],
  "#tvExamples":   ["quickShow", ["Bluey", "Daniel Tiger", "Ms Rachel", "CoComelon", "Sesame Street", "PAW Patrol", "Peppa Pig"]],
};
function usHomepage(response) {
  const shows = Object.keys(TV_SHOWS).length;
  let rw = new HTMLRewriter();
  for (const [sel, [fn, titles]] of Object.entries(US_EXAMPLES)) {
    const more = sel === "#tvExamples" ? `<a class="example-pill" href="/tv">All ${shows} shows \u2192</a>` : "";
    rw = rw.on(sel, { element(el) { el.setInnerContent(titles.map((t) => `<button class="example-pill" onclick="${fn}('${t}')">${t}</button>`).join("") + more, { html: true }); } });
  }
  return rw.transform(response);
}
__name(usHomepage, "usHomepage");

var _checkedGrids = {};
async function checkedGridHtml(env, region = "uk") {
  const kept = _checkedGrids[region];
  if (kept && Date.now() - kept.at < 10 * 60 * 1000) return kept.html;
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const { films } = await loadSeoFilms(env);
  const checked = (region === "us" ? HOME_PICKS_US : HOME_PICKS).map((slug) => films.find((f) => f.slug === slug && f.score_source === "checked")).filter(Boolean);
  const html = checked.map((f) => `<li><a href="/film/${esc(f.slug)}">${f.poster_url
    ? `<img loading="lazy" src="${esc(f.poster_url.replace("/w342/", "/w185/"))}" alt="" width="185" height="278">`
    : '<span class="ph"></span>'}<div class="t">${esc(f.title)}</div><div class="b">${esc(f.badge || "")}</div></a></li>`).join("");
  if (html) _checkedGrids[region] = { html, at: Date.now() };
  return html;
}
__name(checkedGridHtml, "checkedGridHtml");

function fillCheckedGrid(response, html) {
  if (!html) return response;
  return new HTMLRewriter()
    .on("#checkedSection", { element(el) { el.removeAttribute("hidden"); } })
    .on("#checkedGrid", { element(el) { el.setInnerContent(html, { html: true }); } })
    .transform(response);
}
__name(fillCheckedGrid, "fillCheckedGrid");

// How many films and shows have checked scores, wherever the homepage says so.
// Counted from the scores themselves, so newly approved films are included.
function fillCheckedCounts(response) {
  const counts = { films: Object.keys(FIXED_SCORES).length, tv: Object.keys(TV_SHOWS).length };
  return new HTMLRewriter()
    .on("[data-count]", { element(el) {
      const n = counts[el.getAttribute("data-count")];
      if (n) el.setInnerContent(String(n));
    } })
    .transform(response);
}
__name(fillCheckedCounts, "fillCheckedCounts");

// /stimulation: the example films and both lists are filled from the checked
// scores (src/fixed-scores.js), the same record each film page uses, so the
// guide can never disagree with a film's own page.
function fillStimulationPage(response) {
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const films = Object.entries(FIXED_SCORES).map(([slug, f]) => ({ slug, ...f }));
  const byStim = (test) => films.filter((f) => test(f.stimulation_score));
  const examples = { "1": byStim((n) => n === 1), "2": byStim((n) => n === 2), "3": byStim((n) => n === 3), "4-5": byStim((n) => n >= 4) };
  const item = (f) => `<li><a href="/film/${esc(f.slug)}"><span class="score-dot ${f.stimulation_score <= 2 ? "low" : f.stimulation_score >= 4 ? "high" : "med"}">${f.stimulation_score}</span><span class="film-name">${esc(f.title)}</span><span class="film-note">${esc(f.stim_reason || "")}</span></a></li>`;
  return new HTMLRewriter()
    .on("[data-examples]", { element(el) {
      const list = examples[el.getAttribute("data-examples")] || [];
      el.setInnerContent(list.slice(0, 4).map((f) => esc(f.title) + (el.getAttribute("data-examples") === "4-5" ? ` (${f.stimulation_score})` : "")).join(", "), { html: true });
    } })
    .on('ul[data-list="low"]',  { element(el) { el.setInnerContent(byStim((n) => n <= 2).slice(0, 12).map(item).join(""), { html: true }); } })
    .on('ul[data-list="high"]', { element(el) { el.setInnerContent(byStim((n) => n >= 4).sort((a, b) => b.stimulation_score - a.stimulation_score).slice(0, 8).map(item).join(""), { html: true }); } })
    .transform(response);
}
__name(fillStimulationPage, "fillStimulationPage");

// Generates (and caches) film pages that the SEO lists need but nobody has visited yet.
function warmFilmPages(request, env) {
  return async (slugs) => {
    for (const slug of slugs) {
      try { await handleFilmPage(request, env, slug); } catch {}
    }
  };
}
__name(warmFilmPages, "warmFilmPages");

// ── Daily health check ─────────────────────────────────────────────────────
// Runs from the Cron Trigger in wrangler.jsonc. It exercises the real paths a
// parent uses (search, a film page, In Cinemas) plus a direct, uncached Gemini
// call, because cached results can hide a dead AI model for days. On failure it
// emails ALERT_EMAIL_TO through the ALERT_EMAIL send_email binding, and it
// sends one "recovered" email when a failing site passes again (and one
// "set up" email on the very first run, to prove delivery works). The last result
// is kept in KV and served (without details) at /api/health.

var HEALTH_KEY        = "health:last";
var HEALTH_FILM       = "Paddington";
var HEALTH_FILM_SLUG  = "paddington";
var HEALTH_ORIGIN     = "https://littlescreen.app";

function validScore(v) {
  return typeof v === "number" && v >= 1 && v <= 5;
}
__name(validScore, "validScore");

async function healthCheck(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    return { name, ok: true, ms: Date.now() - started, detail: String(detail || "ok").slice(0, 300) };
  } catch (err) {
    return { name, ok: false, ms: Date.now() - started, detail: String(err?.message || err).slice(0, 300) };
  }
}
__name(healthCheck, "healthCheck");

async function runHealthChecks(env, ctx) {
  const internal = (path, init = {}) => {
    const headers = new Headers(init.headers || {});
    headers.set("CF-Connecting-IP", "health-check");
    return worker_default.fetch(new Request(HEALTH_ORIGIN + path, { ...init, headers }), env, ctx);
  };

  const checks = await Promise.all([
    healthCheck("Home page", async () => {
      const res = await internal("/");
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      if (!/little screen/i.test(html)) throw new Error("Page loaded but doesn't mention Little Screen");
      return `HTTP 200, ${html.length} bytes`;
    }),
    healthCheck("Gemini scoring (uncached)", async () => {
      const prompt = `Score the children's film "${HEALTH_FILM}" (2014) for parents of toddlers. Return ONLY JSON: {"toddler_safe_score":<1-5>,"stimulation_score":<1-5>}`;
      const out = await generateGemini(env, prompt, { json: true });
      if (!out) throw new Error("No response from Gemini (missing key or network error)");
      if (typeof out === "object") throw new Error(out.error || "Gemini error");
      const parsed = JSON.parse(out.replace(/\u0060\u0060\u0060json[\n]?|\u0060\u0060\u0060/g, "").trim());
      if (!validScore(parsed.toddler_safe_score) || !validScore(parsed.stimulation_score)) {
        throw new Error(`Scores missing or out of range: ${JSON.stringify(parsed).slice(0, 150)}`);
      }
      // The model's numbers here are a throwaway liveness test and are never
      // shown or stored: parents only ever see the stored record (checked by
      // "Stored scores" below), so they aren't reported to avoid confusion.
      return `model ${env.GEMINI_MODEL} answered with valid scores (test call only, not shown on the site)`;
    }),
    healthCheck("TMDB lookup", async () => {
      const match = await searchTMDBMovie(env, HEALTH_FILM);
      if (!match) throw new Error(`TMDB found no match for ${HEALTH_FILM}`);
      return `${match.title} (${match.release_date?.slice(0, 4) || "?"})`;
    }),
    healthCheck("Search", async () => {
      const res = await internal("/api/chat", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ type: "search", title: HEALTH_FILM }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status !== 200) throw new Error(`HTTP ${res.status}: ${body.error || ""}`);
      const film = JSON.parse(body.text || "{}");
      if (!validScore(film.toddler_safe_score) || !validScore(film.stimulation_score)) {
        throw new Error(`Scores empty or 0: safe=${film.toddler_safe_score} stim=${film.stimulation_score}`);
      }
      return `${film.title || HEALTH_FILM}: safe ${film.toddler_safe_score}, stim ${film.stimulation_score}${body.cached ? " (cached)" : ""}`;
    }),
    // Scores must never drift: what search shows for the health film must match
    // its checked score, and the stored record must exist and never expire.
    healthCheck("Stored scores", async () => {
      const fx  = getFixedScore(HEALTH_FILM_SLUG);
      const rec = await readFilmBySlug(env, HEALTH_FILM_SLUG);
      if (!rec) throw new Error(`No stored record for ${HEALTH_FILM_SLUG}`);
      const shown = presentFilm(rec, HEALTH_FILM_SLUG);
      if (fx && (shown.toddler_safe_score !== fx.toddler_safe_score || shown.stimulation_score !== fx.stimulation_score)) {
        throw new Error(`Shown safe ${shown.toddler_safe_score}/stim ${shown.stimulation_score} but checked score is safe ${fx.toddler_safe_score}/stim ${fx.stimulation_score}`);
      }
      return `${shown.title}: safe ${shown.toddler_safe_score}, stim ${shown.stimulation_score}, matches checked score, stored ${String(rec.created || "").slice(0, 10)}`;
    }),
    healthCheck("Film page", async () => {
      const res = await internal(`/film/${HEALTH_FILM_SLUG}`);
      if (res.status !== 200) throw new Error(`HTTP ${res.status} for /film/${HEALTH_FILM_SLUG}`);
      const html = await res.text();
      if (/temporarily unavailable/i.test(html)) throw new Error("Page says scores are temporarily unavailable");
      return `HTTP 200, ${html.length} bytes`;
    }),
    healthCheck("In Cinemas", async () => {
      const res = await internal("/api/cinema");
      const data = await res.json().catch(() => null);
      if (res.status !== 200) throw new Error(`HTTP ${res.status}: ${data?.error || ""}`);
      if (!Array.isArray(data)) throw new Error("Response is not a list of films");
      if (data.length === 0) throw new Error("No U/PG films returned");
      const scored = data.filter((f) => validScore(f.toddler_safe_score) && validScore(f.stimulation_score)).length;
      if (scored === 0) throw new Error(`${data.length} films listed but none have scores`);
      return `${data.length} films, ${scored} scored`;
    }),
  ]);

  return { ok: checks.every((c) => c.ok), at: new Date().toISOString(), checks };
}
__name(runHealthChecks, "runHealthChecks");

function healthReportText(result) {
  const lines = result.checks.map((c) => `${c.ok ? "PASS" : "FAIL"}  ${c.name} (${c.ms} ms): ${c.detail}`);
  return `Little Screen health check, ${result.at}\n\n${lines.join("\n")}\n\nSite: ${HEALTH_ORIGIN}\nWorker logs: Cloudflare dashboard > Workers > littlescreen > Logs\n`;
}
__name(healthReportText, "healthReportText");

async function sendHealthEmail(env, subject, text) {
  if (!env.ALERT_EMAIL || !env.ALERT_EMAIL_TO) {
    console.warn("[health] no ALERT_EMAIL binding or ALERT_EMAIL_TO; not emailing:", subject);
    return false;
  }
  try {
    await env.ALERT_EMAIL.send({
      from:    { email: env.ALERT_EMAIL_FROM || "alerts@littlescreen.app", name: "Little Screen monitor" },
      to:      env.ALERT_EMAIL_TO,
      subject,
      text,
    });
    return true;
  } catch (err) {
    console.error("[health] email failed", err?.code || "", err?.message || err);
    return false;
  }
}
__name(sendHealthEmail, "sendHealthEmail");

async function runHealthAndAlert(env, ctx, { forceEmail = false } = {}) {
  const result = await runHealthChecks(env, ctx);
  let previous = null;
  try { previous = JSON.parse((await env.VISITS.get(HEALTH_KEY)) || "null"); } catch {}
  const failed = result.checks.filter((c) => !c.ok).map((c) => c.name);
  let emailed = false;
  if (!result.ok) {
    emailed = await sendHealthEmail(env, `Little Screen is failing: ${failed.join(", ")}`, healthReportText(result));
  } else if (previous && previous.ok === false) {
    emailed = await sendHealthEmail(env, "Little Screen has recovered", healthReportText(result));
  } else if (!previous) {
    // First run: confirms that alerts can reach the inbox.
    emailed = await sendHealthEmail(env, "Little Screen monitoring is set up: all checks passing", healthReportText(result));
  } else if (forceEmail) {
    emailed = await sendHealthEmail(env, "Little Screen health check: all passing (test email)", healthReportText(result));
  }
  result.emailed = emailed;
  console.log("[health]", result.ok ? "PASS" : `FAIL: ${failed.join(", ")}`, JSON.stringify(result.checks));
  try { await env.VISITS.put(HEALTH_KEY, JSON.stringify(result)); } catch {}
  return result;
}
__name(runHealthAndAlert, "runHealthAndAlert");

// GET /api/health: last stored result, without details (cheap, public).
// POST /api/health with the admin Bearer key: run the checks now and return
// full details; add ?email=1 to send the report even when everything passes.
async function handleHealth(req, env, ctx) {
  if (req.method === "POST") {
    if (!getAdminKey(req, env).valid) return jsonResponse({ error: "Unauthorised" }, req, { status: 401 });
    const forceEmail = new URL(req.url).searchParams.get("email") === "1";
    const result = await runHealthAndAlert(env, ctx, { forceEmail });
    return jsonResponse(result, req, { status: result.ok ? 200 : 503 });
  }
  if (req.method !== "GET") return jsonResponse({ error: "Method not allowed" }, req, { status: 405 });
  let last = null;
  try { last = JSON.parse((await env.VISITS.get(HEALTH_KEY)) || "null"); } catch {}
  if (!last) return jsonResponse({ ok: null, message: "No health check has run yet" }, req);
  return jsonResponse({
    ok: last.ok,
    at: last.at,
    checks: last.checks.map((c) => ({ name: c.name, ok: c.ok })),
  }, req, { status: last.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
__name(handleHealth, "handleHealth");

function withoutConditionals(request) {
  const headers = new Headers(request.headers);
  headers.delete("If-None-Match"); headers.delete("If-Modified-Since");
  return new Request(request, { headers });
}
__name(withoutConditionals, "withoutConditionals");

var worker_default = {
  async fetch(request, env, ctx) {
    // Every request comes through here (run_worker_first) so security headers
    // apply to the static pages in public/ as well.
    const url = new URL(request.url);
    await loadApprovedScores(env);
    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    const region = regionOf(request);
    let response;
    if (/^\/top10(\.html)?\/?$/.test(url.pathname)) {
      // Top 10 now lives on Browse films (four-link nav).
      return applySecurityHeaders(Response.redirect(`${url.origin}/films#popular`, 301));
    }
    if (url.pathname.startsWith("/film/") && url.pathname.length > 6) {
      const slug = url.pathname.slice(6).replace(/\/+$/, "").toLowerCase();
      response = await handleFilmPage(request, env, slug);
    } else if (LIST_PAGES[url.pathname.replace(/\/+$/, "")]) {
      response = await handleListPage(request, env, ctx, url.pathname.replace(/\/+$/, ""), warmFilmPages(request, env));
    } else if (url.pathname === "/films" || url.pathname === "/films/") {
      response = await handleFilmsIndex(request, env, ctx, warmFilmPages(request, env));
    } else if (url.pathname.startsWith("/tv/") && url.pathname.length > 4) {
      const slug = url.pathname.slice(4).replace(/\/+$/, "").toLowerCase();
      response = await handleTvPage(request, env, slug, ctx);
    } else if (url.pathname === "/tv" || url.pathname === "/tv/") {
      response = handleTvIndex();
    } else if (TV_LIST_PAGES[url.pathname.replace(/\/+$/, "")]) {
      response = handleTvListPage(url.pathname.replace(/\/+$/, ""));
    } else if (url.pathname.replace(/\/+$/, "") === LOW_STIM_PATH) {
      response = handleLowStimPage();
    } else if (url.pathname === "/sitemap.xml") {
      response = await handleSitemap(request, env, [...lowStimSitemapRows(), ...tvSitemapRows()]);
    } else {
      const handler = ROUTES[url.pathname];
      // Pages are always sent in full: the browser's saved copy may hold older
      // scores (the Worker adds those to the static file) or the other country's
      // page. Images, scripts and styles can still answer 304.
      response = handler ? await handler(request, env, ctx) : await env.ASSETS.fetch(/\.(?!html$)\w+$/.test(url.pathname) ? request : withoutConditionals(request));
      if (region === "us" && /^\/api\/(chat|film)$/.test(url.pathname)) response = await usJson(env, response);
      if (!handler) response = addGuideLinks(url.pathname, response, env);
      if (!handler && /^\/stimulation(\.html)?\/?$/.test(url.pathname)) response = fillStimulationPage(response);
      if (!handler && /^\/(index(\.html)?)?$/.test(url.pathname)) {
        try { response = fillCheckedGrid(response, await checkedGridHtml(env, region)); } catch {}
        response = fillCheckedCounts(response);
        if (region === "us") response = usHomepage(response);
      }
    }
    response = applySiteChrome(response, url.pathname, { signup: Boolean(env.BUTTONDOWN_API_KEY), region, offerUs: shouldOfferUs(request), search: hasSearchBox(url.pathname) ? searchBoxHtml(url.pathname, region) : "" });
    if (region === "us") response = await usPage(response, url.pathname);
    return applySecurityHeaders(varyByRegion(response));
  },
  async scheduled(controller, env, ctx) {
    await runHealthAndAlert(env, ctx);
  },
};

// ── Ops bridge ─────────────────────────────────────────────────────────────
// Private RPC entrypoint for the littlescreen-ops Worker (weekly content,
// quality and report jobs). Only Workers in this account with a service
// binding to entrypoint "OpsBridge" can call it; it has no URL. It lets the
// ops Worker use TMDB and Gemini without its own copies of the API keys, and
// read films exactly as the live site presents them.
var TMDB_BRIDGE_PATHS = /^\/(discover\/movie|search\/movie|movie\/now_playing|movie\/upcoming|movie\/\d+(\/release_dates)?)$/;

export class OpsBridge extends WorkerEntrypoint {
  async fetch() { return new Response("Not found", { status: 404 }); }

  // GET a TMDB v3 path from a fixed allow-list; returns the JSON or null.
  async tmdb(path, params = {}) {
    if (!TMDB_BRIDGE_PATHS.test(String(path)) || !this.env.TMDB_API_KEY) return null;
    const qs = new URLSearchParams({ ...params, api_key: this.env.TMDB_API_KEY });
    const res = await fetch(`${TMDB_BASE}${path}?${qs}`);
    return res.ok ? res.json() : null;
  }

  // One Gemini call with a JSON schema; returns the text or { error }.
  async gemini(prompt, schema) {
    return generateGemini(this.env, String(prompt).slice(0, 20000), schema ? { schema } : { json: true });
  }

  // Checked scores as the live site has them (code + approved from KV).
  async checkedScores() {
    await loadApprovedScores(this.env);
    return FIXED_SCORES;
  }

  // Slugs of every stored film record.
  async storedSlugs() {
    return listFilmSlugs(this.env, 2000);
  }

  // Films as every page shows them, for the weekly quality check.
  async presentFilms(slugs) {
    await loadApprovedScores(this.env);
    const list = (Array.isArray(slugs) ? slugs : []).slice(0, 400);
    const recs = await Promise.all(list.map((s) => readFilmBySlug(this.env, s)));
    return list.map((slug, i) => {
      const rec = recs[i];
      if (!rec) return { slug, missing: true };
      const f = presentFilm(rec, slug);
      return {
        slug, record_slug: rec.slug, tmdb_id: rec.tmdb_id, title: f.title, year: f.year,
        runtime_mins: rec.runtime_mins ?? null, poster: Boolean(rec.poster_url),
        stored_safe: rec.toddler_safe_score, stored_stim: rec.stimulation_score,
        safe: f.toddler_safe_score, stim: f.stimulation_score, verdict: f.verdict,
        suggested_age: f.suggested_age, min_age: f.min_age ?? null, score_source: f.score_source,
      };
    });
  }

  // Gemini calls per day for the last `days` days (newest first).
  async geminiUsage(days = 7) {
    const out = [];
    for (let i = 0; i < Math.min(days, 31); i++) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      out.push({ date: d, calls: parseInt((await this.env.VISITS.get(`usage:gemini:${d}`)) || "0", 10) || 0 });
    }
    return out;
  }
}

export { worker_default as default };