import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { searchBoxHtml, titleIndex, hasSearchBox } from "../src/search-box.js";

const env = { FILM_CACHE: { get: async () => null, list: async () => ({ keys: [], list_complete: true }), put: async () => {} } };

// public/search-box.js is a plain browser script; without a document it only
// defines its matching functions.
const ctx = vm.createContext({});
vm.runInContext(readFileSync(new URL("../public/search-box.js", import.meta.url), "utf8"), ctx);
const { match, exact } = ctx.lsSearch;
const titles = (list) => [...list].map((x) => x.t);

const LIST = [
  { t: "Frozen", y: 2013, p: "/film/frozen" },
  { t: "Frozen II", y: 2019, p: "/film/frozen-ii" },
  { t: "The Lion King", y: 1994, p: "/film/the-lion-king" },
  { t: "Kiki's Delivery Service", y: 1989, p: "/film/kiki-s-delivery-service" },
  { t: "Zootropolis", u: "Zootopia", y: 2016, p: "/film/zootropolis" },
  { t: "WALL-E", y: 2008, p: "/film/wall-e" },
  { t: "Peppa Pig", y: 2004, p: "/tv/peppa-pig", tv: 1 },
  { t: "Peppa Pig", y: 2015, p: "/film/peppa-pig" },
];

test("film, TV and list pages have the search box; the homepage and others don't", () => {
  for (const p of ["/film/frozen", "/films", "/films/", "/calm-films-for-toddlers", "/films-for-3-year-olds", "/low-stimulation-movies-and-shows", "/tv", "/tv/bluey"]) {
    assert.equal(hasSearchBox(p), true, p);
  }
  for (const p of ["/", "/index.html", "/about", "/privacy", "/admin", "/how-we-score", "/api/titles"]) assert.equal(hasSearchBox(p), false, p);
});

test("every list page in the site has the search box", async () => {
  const { LIST_PAGES } = await import("../src/seo.js");
  const { TV_LIST_PAGES } = await import("../src/tv.js");
  for (const p of [...Object.keys(LIST_PAGES), ...Object.keys(TV_LIST_PAGES)]) assert.equal(hasSearchBox(p), true, p);
});

test("the box works without JavaScript and says which page it was used on", () => {
  const html = searchBoxHtml('/film/a"b', "uk");
  assert.match(html, /<form[^>]*action="\/"[^>]*method="get"/);
  assert.match(html, /name="q"/);
  assert.match(html, /<input type="hidden" name="from" value="\/film\/a&quot;b">/);
  assert.match(html, /placeholder="Search a film or TV show"/);
});

test("US visitors are asked for a movie", () => {
  assert.match(searchBoxHtml("/film/frozen", "us"), /placeholder="Search a movie or TV show"/);
});

test("the title list holds films and TV shows with their page addresses", async () => {
  const list = await titleIndex(env);
  const find = (p) => list.find((x) => x.p === p);
  assert.equal(find("/film/frozen").t, "Frozen");
  assert.equal(find("/tv/bluey").tv, 1);
  assert.equal(find("/film/zootropolis").u, "Zootopia");
  assert.equal(find("/film/frozen").u, undefined);
  assert.equal(new Set(list.map((x) => x.p)).size, list.length);
});

test("titles that start with what was typed come first", () => {
  assert.deepEqual(titles(match(LIST, "fro")), ["Frozen", "Frozen II"]);
  assert.deepEqual(titles(match(LIST, "king")), ["The Lion King"]);
});

test("matching ignores case, punctuation and accents", () => {
  assert.deepEqual(titles(match(LIST, "kikis")), ["Kiki's Delivery Service"]);
  assert.deepEqual(titles(match(LIST, "wall e")), ["WALL-E"]);
  assert.deepEqual(titles(match(LIST, "WALLE")), ["WALL-E"]);
  assert.deepEqual(titles(match(LIST, "frözen ii")), ["Frozen II"]);
});

test("the US name finds a film too", () => {
  assert.deepEqual(titles(match(LIST, "zootopia")), ["Zootropolis"]);
});

test("one letter or no match gives no suggestions", () => {
  assert.equal(match(LIST, "f").length, 0);
  assert.equal(match(LIST, "gladiator").length, 0);
});

test("a full title goes straight to its page, a part title doesn't", () => {
  assert.equal(exact(LIST, " frozen ").p, "/film/frozen");
  assert.equal(exact(LIST, "lion king").p, "/film/the-lion-king");
  assert.equal(exact(LIST, "froz"), null);
});

test("a title shared by a film and a show is left for the parent to pick", () => {
  assert.equal(exact(LIST, "peppa pig"), null);
});
