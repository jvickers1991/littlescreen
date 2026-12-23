import test from "node:test";
import assert from "node:assert/strict";
import { FIXED_SCORES, getFixedScore, applyFixedScore } from "../src/fixed-scores.js";
import * as T from "../src/list-topics.js";
import { handleListPage, handleFilmsIndex, handleSitemap, filmSeoSections, LIST_PAGES } from "../src/seo.js";

const films = Object.entries(FIXED_SCORES).map(([slug, f]) => ({ ...f, slug }));
const env = { FILM_CACHE: { get: async () => null, list: async () => ({ keys: [], list_complete: true }), put: async () => {} } };
const page = async (path) => (await handleListPage(new Request("https://littlescreen.app" + path), env, null, path)).text();

test("every slug typed into a topic list is a checked film", () => {
  const lists = [T.DISNEY, T.PIXAR, T.DONALDSON, T.CHRISTMAS, ...[T.NO_VILLAIN, T.PARENT_DIES, T.PARENT_ALREADY_DEAD, T.OTHER_LOSS, T.NOBODY_LOST].map(Object.keys)];
  for (const list of lists) for (const slug of list) assert.ok(FIXED_SCORES[slug], slug);
});

test("a film is never in both the no-death list and a death list", () => {
  for (const slug of Object.keys(T.NOBODY_LOST))
    for (const m of [T.PARENT_DIES, T.PARENT_ALREADY_DEAD, T.OTHER_LOSS]) assert.ok(!(slug in m), slug);
});

test("films tagged with a parent's death are never listed as having none", () => {
  for (const slug of Object.keys(T.NOBODY_LOST)) assert.ok(!FIXED_SCORES[slug].warning_tags.includes("death_of_parent"), slug);
  for (const slug of Object.keys(T.NO_VILLAIN)) assert.ok(!FIXED_SCORES[slug].warning_tags.includes("scary_villain"), slug);
});

test("no film drops out of a page or appears twice on it", () => {
  for (const path of Object.keys(T.TOPIC_PAGES)) {
    const { pool, groups } = T.buildTopic(path, films);
    const listed = groups.flatMap((g) => g.films.map((f) => f.slug));
    assert.equal(new Set(listed).size, listed.length, `${path} repeats a film`);
    assert.equal(listed.length, pool.length, `${path} loses a film`);
    assert.ok(listed.length >= 8, `${path} is thin (${listed.length})`);
  }
});

test("each page renders with one h1, its films, and is indexable", async () => {
  for (const path of Object.keys(T.TOPIC_PAGES)) {
    const html = await page(path);
    assert.equal(html.match(/<h1>/g).length, 1);
    assert.match(html, /Quick answer/);
    assert.doesNotMatch(html, /undefined|\[object|noindex|NaN/, path);
    assert.ok(html.includes(`<link rel="canonical" href="https://littlescreen.app${path}">`));
    assert.ok(LIST_PAGES[path]);
  }
});

test("internal links between lists point at real pages", async () => {
  for (const path of Object.keys(T.TOPIC_PAGES)) {
    for (const [, href] of (await page(path)).matchAll(/href="(\/[a-z0-9-]+)"/g)) {
      assert.ok(LIST_PAGES[href] || ["/films", "/tv", "/stimulation", "/about", "/privacy", "/how-we-score"].includes(href), `${path} -> ${href}`);
    }
  }
});

test("topic pages are in the sitemap and on /films; the spoiler page isn't linked from films", async () => {
  const xml = await (await handleSitemap(new Request("https://littlescreen.app/sitemap.xml"), env)).text();
  const idx = await (await handleFilmsIndex(new Request("https://littlescreen.app/films"), env, null)).text();
  for (const path of Object.keys(T.TOPIC_PAGES)) { assert.ok(xml.includes(path + "<")); assert.ok(idx.includes(`"${path}"`)); }
  const frozen = await filmSeoSections(env, { ...FIXED_SCORES.frozen, slug: "frozen" });
  assert.ok(frozen.includes("/least-scary-disney-films"));
  assert.ok(!frozen.includes("parent-dies"));
});

test("The Tiger Who Came to Tea gets its checked score although TMDB dates it 2022", () => {
  assert.equal(applyFixedScore({ title: "The Tiger Who Came to Tea", year: 2022, toddler_safe_score: 4 }).toddler_safe_score, 5);
  assert.equal(getFixedScore("the-tiger-who-came-to-tea", 2010), null);
  assert.equal(getFixedScore("the-snowman", 2017), null);
});
