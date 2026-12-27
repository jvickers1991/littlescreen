// ─────────────────────────────────────────────────────────────────────────────
// Search box on every film, TV and list page (most visitors land on one of
// these from Google and never see the homepage).
//
// Picking a title we already have a guide for goes straight to that page, so
// it costs no AI call. Anything else goes to the homepage search as
// /?q=<text>&from=<page>. The box is a plain form, so it works without
// JavaScript; public/search-box.js adds the suggestions and counts the search.
// ─────────────────────────────────────────────────────────────────────────────

import { LIST_PAGES, LOW_STIM_PATH, loadSeoFilms, esc } from "./seo.js";
import { TV_LIST_PAGES } from "./tv.js";
import { allTvShows } from "./tv-shows.js";
import { cachedJson } from "./edge-cache.js";
import { usWords } from "./region.js";

export function hasSearchBox(pathname) {
  const p = pathname.replace(/\/+$/, "");
  return p === "/films" || p === "/tv" || p === LOW_STIM_PATH || /^\/(film|tv)\/./.test(p) || Boolean(LIST_PAGES[p] || TV_LIST_PAGES[p]);
}

export function searchBoxHtml(pathname, region = "uk") {
  const label = `Search a ${region === "us" ? "movie" : "film"} or TV show`;
  return `<form class="ls-search" id="lsSearch" role="search" action="/" method="get">
  <div class="ls-search-row">
    <input type="search" name="q" id="lsSearchInput" aria-label="${label}" placeholder="${label}" maxlength="100" required autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
    <button type="submit">Check it</button>
    <ul class="ls-search-list" id="lsSearchList" role="listbox" aria-label="Suggestions" hidden></ul>
  </div>
  <input type="hidden" name="from" value="${esc(pathname)}">
</form>
<script src="/search-box.js" defer></script>`;
}

// Every title that already has a page: { t: title, u: US title if different,
// y: year, p: page address, tv: 1 for a TV show }.
export async function titleIndex(env) {
  const row = (title, year, path, tv) => {
    const us = usWords(title);
    return { t: title, ...(us !== title ? { u: us } : {}), ...(year ? { y: year } : {}), p: path, ...(tv ? { tv: 1 } : {}) };
  };
  const { films } = await loadSeoFilms(env);
  return [
    ...films.map((f) => row(f.title, f.year, `/film/${f.slug}`)),
    ...allTvShows().map((s) => row(s.title, s.year, `/tv/${s.slug}`, true)),
  ].sort((a, b) => a.t.localeCompare(b.t));
}

// GET /api/titles, fetched when someone first taps the box.
export async function handleTitles(req, env, { jsonResponse }) {
  const list = await cachedJson("title-index-v1", 3600, () => titleIndex(env));
  return jsonResponse(list, req, { headers: { "Cache-Control": "public, max-age=3600" } });
}
