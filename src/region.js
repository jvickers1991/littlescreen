// ─────────────────────────────────────────────────────────────────────────────
// UK or US: which country's ratings, streaming services, cinema listings and
// spelling a visitor sees.
//
// The site is UK unless the visitor picks US in the header, which sets the
// cookie ls_region=us. We never switch by location, because Google crawls from
// the US: it would then index the US wording and drop "in the UK" from pages
// that UK parents find through search. Visitors in the US get a one-tap offer
// instead (usOfferBar). Every page keeps one address, with UK text for crawlers.
//
// The UK path does no extra work. For a US visitor:
//  - US rating and streaming come from TMDB, kept only in the free Cache API
//    (never in KV, which has a daily cap).
//  - usPage() swaps wording in the finished HTML, text only: never tags,
//    links, scripts or structured data.
// Scores, verdicts and suggested ages are the same in both countries.
// ─────────────────────────────────────────────────────────────────────────────

import { cachedJson } from "./edge-cache.js";
import { platformUrl } from "./film-rules.js";

const TMDB_BASE = "https://api.themoviedb.org/3";

function regionCookie(request) {
  return (request?.headers.get("Cookie") || "").match(/(?:^|;\s*)ls_region=(uk|us)(?:;|$)/)?.[1] || null;
}
export function regionOf(request) {
  return regionCookie(request) === "us" ? "us" : "uk";
}
// In the US and hasn't chosen yet.
export function shouldOfferUs(request) {
  return request?.cf?.country === "US" && !regionCookie(request);
}

// ── Header control and offer ───────────────────────────────────────────────

export function regionPicker(region) {
  const opt = (v, label) => `<option value="${v}"${region === v ? " selected" : ""}>${label}</option>`;
  return `<label class="ls-region"><span class="ls-region-label">Country for ratings and streaming</span><select id="lsRegion" autocomplete="off">${opt("uk", "UK")}${opt("us", "US")}</select></label>`;
}

export function usOfferBar() {
  return `<div class="ls-us-offer" id="lsUsOffer"><p>In the US? See US ratings and where to watch.</p><div><button type="button" class="yes" data-region-pick="us">Switch to US</button><button type="button" data-region-pick="uk">Stay on UK</button></div></div>`;
}

export const REGION_SCRIPT = `<script>
(function(){
  function set(r){document.cookie='ls_region='+r+';path=/;max-age=31536000;SameSite=Lax'+(location.protocol==='https:'?';Secure':'');}
  var s=document.getElementById('lsRegion'),o=document.getElementById('lsUsOffer');
  if(s){s.value=document.documentElement.getAttribute('data-region')||'uk';s.addEventListener('change',function(){set(s.value);location.reload();});}
  if(o)o.addEventListener('click',function(e){var b=e.target.closest('[data-region-pick]');if(!b)return;var r=b.getAttribute('data-region-pick');set(r);if(r==='us')location.reload();else o.remove();});
})();
</script>`;

// ── US facts from TMDB ─────────────────────────────────────────────────────

const US_PROVIDERS = {
  "Netflix": "Netflix", "Disney Plus": "Disney+", "Hulu": "Hulu", "Amazon Prime Video": "Amazon Prime Video",
  "Apple TV Plus": "Apple TV+", "Apple TV+": "Apple TV+", "Apple TV": "Apple TV+", "HBO Max": "HBO Max", "Max": "HBO Max",
  "Peacock": "Peacock", "Peacock Premium": "Peacock", "Peacock Premium Plus": "Peacock",
  "Paramount Plus": "Paramount+", "Paramount+": "Paramount+", "Paramount Plus Essential": "Paramount+",
  "Paramount Plus Premium": "Paramount+", "Paramount+ with Showtime": "Paramount+",
  "PBS Kids": "PBS Kids", "PBS KIDS": "PBS Kids", "PBS": "PBS", "BritBox": "BritBox",
  "Kanopy": "Kanopy", "Hoopla": "Hoopla", "MUBI": "MUBI", "YouTube": "YouTube",
};
const FILM_RATINGS = ["G", "PG", "PG-13", "R", "NC-17"];
const TV_RATINGS = ["TV-Y", "TV-Y7", "TV-G", "TV-PG", "TV-14", "TV-MA"];

// The theatrical rating first, then any later release's.
export function usFilmRating(releaseDates) {
  const dates = (releaseDates?.results || []).find((r) => r.iso_3166_1 === "US")?.release_dates || [];
  const order = [3, 2, 1, 4, 5, 6];
  return dates.map((d) => ({ c: String(d.certification || "").trim(), t: order.indexOf(d.type) }))
    .filter((d) => FILM_RATINGS.includes(d.c) || TV_RATINGS.includes(d.c))
    .sort((a, b) => (a.t < 0 ? 9 : a.t) - (b.t < 0 ? 9 : b.t))[0]?.c || null;
}

function usServices(providers) {
  const names = (providers?.results?.US?.flatrate || []).map((p) => US_PROVIDERS[p.provider_name]).filter(Boolean);
  return [...new Set(names)];
}

// { rating, streaming } or null when TMDB can't be reached (not cached).
export async function usFacts(env, kind, tmdbId) {
  const id = Number(tmdbId);
  if (!env.TMDB_API_KEY || !Number.isInteger(id) || id < 1) return null;
  const ratings = kind === "tv" ? "content_ratings" : "release_dates";
  return cachedJson(`us-facts-v1/${kind}/${id}`, 24 * 3600, async () => {
    try {
      const r = await fetch(`${TMDB_BASE}/${kind === "tv" ? "tv" : "movie"}/${id}?${new URLSearchParams({ api_key: env.TMDB_API_KEY, language: "en-US", append_to_response: `${ratings},watch/providers` })}`);
      if (!r.ok) return null;
      const d = await r.json();
      const tv = (d.content_ratings?.results || []).find((x) => x.iso_3166_1 === "US")?.rating;
      return {
        rating: kind === "tv" ? (TV_RATINGS.includes(tv) ? tv : null) : usFilmRating(d.release_dates),
        streaming: usServices(d["watch/providers"]),
      };
    } catch { return null; }
  });
}

// ── Wording ────────────────────────────────────────────────────────────────

const WORDS = {
  colour: "color", colours: "colors", colourful: "colorful", coloured: "colored", watercolour: "watercolor",
  watercolours: "watercolors", favourite: "favorite", favourites: "favorites", centre: "center", theatre: "theater",
  theatres: "theaters", behaviour: "behavior", humour: "humor", neighbour: "neighbor", neighbours: "neighbors",
  neighbourhood: "neighborhood", grey: "gray", mum: "mom", mums: "moms", realise: "realize",
  realises: "realizes", realised: "realized", apologise: "apologize", organise: "organize", travelling: "traveling",
  cosy: "cozy", pyjamas: "pajamas", judgement: "judgment", judgements: "judgments", recognise: "recognize", anonymised: "anonymized",
  programme: "program", programmes: "programs", cinemas: "theaters", zootropolis: "Zootopia",
};
const WORD_RE = new RegExp("\\b(" + Object.keys(WORDS).join("|") + ")\\b", "gi");
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const PHRASES = [
  [/\bafter 8am UK time tomorrow\b/g, "tomorrow"],
  [/ \(UK\)/g, ""],
  [/\bU\/PG\b/g, "G/PG"], [/\bU and PG\b/g, "G and PG"],
  [/\bin the UK\b/g, "in the US"], [/\bfor the UK\b/g, "for the US"],
  [/\bUK (streaming|cinemas|screenings)\b/g, "US $1"],
  [/\bat the cinema\b/g, "at the movies"], [/\bat the Cinema\b/g, "in Theaters"], [/\bfirst cinema trip\b/g, "first movie theater trip"], [/\blocal cinema\b/g, "local theater"], [/\bCinema listings\b/g, "Theater listings"],
  [/\b(\d+) series\b/g, "$1 seasons"], [/\b1 seasons\b/g, "1 season"],
  [new RegExp(`\\b(\\d{1,2}) (${MONTHS}) (\\d{4})\\b`, "g"), "$2 $1, $3"],
];

export function usWords(s) {
  if (typeof s !== "string") return s;
  let t = s;
  for (const [re, to] of PHRASES) t = t.replace(re, to);
  return t.replace(WORD_RE, (w) => {
    const to = WORDS[w.toLowerCase()];
    return w[0] === w[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;
  });
}

// The BBFC means nothing to most US parents, and our checked scores really do
// start from its advice, so say who they are the first time it comes up.
function explainBbfc(text) {
  const who = "the UK's film ratings board";
  for (const [re, to] of [
    [/the BBFC['’]s published classification and advice/, `the published ratings and advice of the BBFC, ${who}`],
    [/the BBFC['’]s advice/, `advice from the BBFC, ${who}`],
    [/([Tt]he) BBFC\b(?!['’,])/, `$1 BBFC (${who})`],
  ]) if (re.test(text)) return text.replace(re, to);
  return null;
}

// Swaps wording in a finished page. Splits out scripts, styles and tags first
// so only text a parent reads is changed.
export function usHtml(html) {
  let explained = false, inBody = false;
  return html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>)/i).map((part) => {
    if (part[0] === "<") {
      if (/^<body/i.test(part)) inBody = true;
      if (/^<(script|style|!)/i.test(part)) return part;
      return part.replace(/aria-label="([^"]*)"/g, (_, v) => `aria-label="${usWords(v)}"`);
    }
    if (inBody && !explained && part.includes("BBFC")) {
      const t = explainBbfc(part);
      if (t !== null) { explained = true; part = t; }
    }
    return usWords(part);
  }).join("");
}

// Cookie-dependent pages must not be reused from the browser's cache after the
// visitor switches country.
export function varyByRegion(response) {
  const type = response.headers.get("Content-Type") || "";
  if (!type.includes("text/html")) return response;
  const out = new Response(response.body, response);
  out.headers.append("Vary", "Cookie");
  // The static file's ETag doesn't change when a score does, so a browser that
  // sent it back would get a 304 and keep showing the old scores.
  out.headers.delete("ETag"); out.headers.delete("Last-Modified");
  return out;
}

export async function usPage(response, pathname) {
  if (!(response.headers.get("Content-Type") || "").includes("text/html") || response.status === 304) return response;
  const headers = new Headers(response.headers);
  headers.delete("ETag"); headers.delete("Last-Modified"); headers.delete("Content-Length");
  headers.set("Cache-Control", "private, no-cache");
  // The privacy policy is a UK legal text: leave its wording alone.
  if (/^\/(privacy|admin)/.test(pathname)) return new Response(response.body, { status: response.status, headers });
  return new Response(usHtml(await response.text()), { status: response.status, headers });
}

// ── Film data for US visitors (search, Discover, example card) ─────────────

const TEXT_FIELDS = ["title", "summary", "parent_note", "why_recommended", "safe_reason", "stim_reason", "message"];

export async function usFilm(env, film) {
  if (!film || typeof film !== "object" || Array.isArray(film)) return typeof film === "string" ? usWords(film) : film;
  const out = { ...film };
  for (const k of TEXT_FIELDS) if (out[k]) out[k] = usWords(out[k]);
  if (!film.tmdb_id) return out;
  const facts = await usFacts(env, "film", film.tmdb_id);
  // If TMDB is down, show no services rather than the UK's.
  out.us_rating = facts?.rating || null;
  out.streaming_platforms = facts?.streaming || [];
  out.watch_links = Object.fromEntries(out.streaming_platforms.map((p) => [p, platformUrl(p, out.title, film.tmdb_id, null, "us")]));
  return out;
}

// Rewrites a JSON answer from /api/chat or /api/film.
export async function usJson(env, response) {
  const data = await response.json();
  let out;
  if (typeof data?.text === "string") {
    let inner;
    try { inner = JSON.parse(data.text); } catch {}
    out = inner === undefined ? data
      : { ...data, text: JSON.stringify(Array.isArray(inner) ? await Promise.all(inner.map((f) => usFilm(env, f))) : await usFilm(env, inner)) };
  } else if (data?.error) out = { ...data, error: usWords(data.error) };
  else out = await usFilm(env, data);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-cache");
  return new Response(JSON.stringify(out), { status: response.status, headers });
}
