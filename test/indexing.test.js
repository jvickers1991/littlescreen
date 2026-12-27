import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleSitemap } from "../src/seo.js";

const env = { FILM_CACHE: { get: async () => null, list: async () => ({ keys: [], list_complete: true }), put: async () => {} } };
const read = (name) => readFileSync(new URL(`../public/${name}.html`, import.meta.url), "utf8");

test("the sitemap leaves out /top10, which redirects to /films", async () => {
  const xml = await (await handleSitemap(new Request("https://littlescreen.app/sitemap.xml"), env)).text();
  assert.ok(!xml.includes("/top10<"));
  assert.ok(xml.includes("https://littlescreen.app/films<"));
});

test("each static page in the sitemap names itself as canonical", () => {
  for (const [name, path] of [["index", "/"], ["cinema", "/cinema"], ["about", "/about"], ["stimulation", "/stimulation"]]) {
    const links = read(name).match(/<link rel="canonical"[^>]*>/g) || [];
    assert.deepEqual(links, [`<link rel="canonical" href="https://littlescreen.app${path}">`], name);
  }
});

test("the homepage footer links straight to /films, not through the /top10 redirect", () => {
  assert.doesNotMatch(read("index"), /<a href="\/top10" style/);
});
