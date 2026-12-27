import test from "node:test";
import assert from "node:assert/strict";
import { FIXED_SCORES } from "../src/fixed-scores.js";
import { allTvShows } from "../src/tv-shows.js";
import { handleLowStimPage, lowStimGroups } from "../src/low-stim.js";
import { LIST_PAGES, LOW_STIM_PATH, handleFilmsIndex } from "../src/seo.js";
import { TV_LIST_PAGES, handleTvIndex } from "../src/tv.js";
import { usHtml } from "../src/region.js";

const page = () => handleLowStimPage().text();

test("every checked film and show is on the page exactly once", async () => {
  const html = await page();
  const hrefs = [...html.matchAll(/<li data-made="[^"]*"><a href="([^"]+)"/g)].map((m) => m[1]).sort();
  const want = [...Object.keys(FIXED_SCORES).map((s) => `/film/${s}`), ...allTvShows().map((s) => `/tv/${s.slug}`)].sort();
  assert.deepEqual(hrefs, want);
});

test("nothing scoring above 2, or unsafe, is presented as low stimulation", () => {
  const g = lowStimGroups();
  for (const t of [...g.calmShows, ...g.calmMovies, ...g.gentleShows, ...g.gentleMovies]) {
    assert.ok(t.stimulation_score <= 2 && t.toddler_safe_score >= 4, t.slug);
  }
  assert.ok(g.high.some((t) => t.slug === "cars"));
});

test("the page is indexable, short-titled and free of blanks, in UK and US wording", async () => {
  const html = await page();
  assert.equal(html.match(/<h1>/g).length, 1);
  assert.ok(html.includes(`<link rel="canonical" href="https://littlescreen.app${LOW_STIM_PATH}">`));
  assert.ok(html.match(/<title>(.*?)<\/title>/)[1].length <= 66);
  assert.ok(html.match(/name="description" content="(.*?)"/)[1].replace(/&#39;/g, "'").length <= 160);
  for (const h of [html, usHtml(html)]) assert.doesNotMatch(h, /undefined|\[object|noindex|NaN|null mins/);
});

test("its links point at real pages, and the hubs link to it", async () => {
  const known = [LOW_STIM_PATH, "/", "/films", "/tv", "/stimulation", "/about", "/privacy", "/how-we-score"];
  for (const [, href] of (await page()).matchAll(/href="(\/[a-z0-9-]*)"/g)) {
    assert.ok(LIST_PAGES[href] || TV_LIST_PAGES[href] || known.includes(href), href);
  }
  const env = { FILM_CACHE: { get: async () => null, list: async () => ({ keys: [], list_complete: true }), put: async () => {} } };
  const films = await (await handleFilmsIndex(new Request("https://littlescreen.app/films"), env, null)).text();
  for (const h of [films, await handleTvIndex().text()]) assert.ok(h.includes(`href="${LOW_STIM_PATH}"`));
});
