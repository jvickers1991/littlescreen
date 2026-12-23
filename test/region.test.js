import test from "node:test";
import assert from "node:assert/strict";
import { regionOf, shouldOfferUs, usFilmRating, usFacts, usFilm, usHtml, usWords, usPage } from "../src/region.js";
import { madeIn, madeAttr, madeFromCountries, ELSEWHERE_FILMS, ELSEWHERE_SHOWS } from "../src/made-in.js";
import { FIXED_SCORES } from "../src/fixed-scores.js";
import { allTvShows } from "../src/tv-shows.js";
import { platformUrl } from "../src/film-rules.js";

const req = (cookie, country) => Object.assign(new Request("https://littlescreen.app/", { headers: cookie ? { Cookie: cookie } : {} }), { cf: { country } });

test("the site is UK until a visitor picks US, wherever they are", () => {
  assert.equal(regionOf(req(null, "US")), "uk");
  assert.equal(regionOf(req("a=1; ls_region=us")), "us");
  assert.equal(regionOf(req("ls_region=fr")), "uk");
  assert.equal(regionOf(req("xls_region=us")), "uk");
});

test("the US offer shows only to US visitors who haven't chosen", () => {
  assert.equal(shouldOfferUs(req(null, "US")), true);
  assert.equal(shouldOfferUs(req("ls_region=uk", "US")), false);
  assert.equal(shouldOfferUs(req(null, "GB")), false);
});

test("every checked title has a made-in decision, and only one", () => {
  for (const slug of Object.keys(FIXED_SCORES)) assert.notEqual(madeIn("film", slug).length > 0, ELSEWHERE_FILMS.includes(slug), slug);
  for (const { slug } of allTvShows()) assert.notEqual(madeIn("tv", slug).length > 0, ELSEWHERE_SHOWS.includes(slug), slug);
});

test("made-in for new films comes from TMDB's countries", () => {
  assert.deepEqual(madeFromCountries(["GB", "FR"]), ["uk"]);
  assert.deepEqual(madeFromCountries(["JP"]), []);
  assert.deepEqual(madeIn("film", "a-new-film", { made_in: ["us"] }), ["us"]);
  assert.equal(madeAttr("film", "x", { made_in: ['"><b>'] }), ' data-made=""');
});

test("US film rating prefers the cinema release and ignores NR", () => {
  const r = (dates) => ({ results: [{ iso_3166_1: "GB", release_dates: [{ certification: "U", type: 3 }] }, { iso_3166_1: "US", release_dates: dates }] });
  assert.equal(usFilmRating(r([{ certification: "TV-G", type: 6 }, { certification: "PG", type: 3 }])), "PG");
  assert.equal(usFilmRating(r([{ certification: "NR", type: 3 }, { certification: "", type: 1 }])), null);
  assert.equal(usFilmRating({ results: [] }), null);
});

test("US wording changes text only, never links, scripts or structured data", () => {
  const html = usHtml(`<html><head><title>Calm films (UK)</title><script type="application/ld+json">{"name":"My Neighbour Totoro","contentRating":"BBFC U"}</script></head><body><a href="/film/my-neighbour-totoro" aria-label="Where to watch in the UK">My Neighbour Totoro</a><p>3 series, reviewed 20 December 2026, great colours</p><p>starting from the BBFC's advice. The BBFC says</p></body></html>`);
  assert.match(html, /"name":"My Neighbour Totoro","contentRating":"BBFC U"/);
  assert.match(html, /href="\/film\/my-neighbour-totoro" aria-label="Where to watch in the US">My Neighbor Totoro</);
  assert.match(html, /<title>Calm films<\/title>/);
  assert.match(html, /3 seasons, reviewed December 20, 2026, great colors/);
  assert.match(html, /starting from advice from the BBFC, the UK's film ratings board/);
  assert.match(html, /The BBFC says/);
});

test("US wording keeps capitals and leaves the BBFC as a UK body", () => {
  assert.equal(usWords("Zootropolis 2, Mums and COLOUR"), "Zootopia 2, Moms and Color");
  assert.equal(usWords("the UK's film ratings board"), "the UK's film ratings board");
});

test("the privacy policy keeps its UK wording", async () => {
  const page = () => new Response("<body>in the UK</body>", { headers: { "Content-Type": "text/html", ETag: "x" } });
  assert.match(await (await usPage(page(), "/privacy")).text(), /in the UK/);
  const res = await usPage(page(), "/films");
  assert.equal(res.headers.get("ETag"), null);
  assert.match(await res.text(), /in the US/);
});

test("US facts: services named once, live-TV bundles and add-on channels left out, no KV used", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    release_dates: { results: [{ iso_3166_1: "US", release_dates: [{ certification: "G", type: 3 }] }] },
    "watch/providers": { results: { GB: { flatrate: [{ provider_name: "BBC iPlayer" }] }, US: { flatrate: ["Peacock Premium", "Peacock Premium Plus", "fuboTV", "HBO Max Amazon Channel", "Hulu"].map((provider_name) => ({ provider_name })) } } },
  }));
  const env = { TMDB_API_KEY: "k" }; // any KV access would throw
  assert.deepEqual(await usFacts(env, "film", 1), { rating: "G", streaming: ["Peacock", "Hulu"] });
  const f = await usFilm(env, { tmdb_id: 1, title: "My Neighbour Totoro", bbfc: "U", toddler_safe_score: 4, streaming_platforms: ["BBC iPlayer"] });
  assert.equal(f.title, "My Neighbor Totoro");
  assert.equal(f.us_rating, "G");
  assert.equal(f.toddler_safe_score, 4);
  assert.deepEqual(Object.keys(f.watch_links), ["Peacock", "Hulu"]);
});

test("a US visitor never sees UK services when TMDB is down", async (t) => {
  t.mock.method(globalThis, "fetch", async () => { throw new Error("down"); });
  const f = await usFilm({ TMDB_API_KEY: "k" }, { tmdb_id: 2, title: "Up", streaming_platforms: ["BBC iPlayer"] });
  assert.deepEqual(f.streaming_platforms, []);
});

test("streaming links go to the right country", () => {
  assert.match(platformUrl("Amazon Prime Video", "Up", 1), /amazon\.co\.uk/);
  assert.match(platformUrl("Amazon Prime Video", "Up", 1, null, "us"), /amazon\.com/);
  assert.equal(platformUrl("PBS Kids", "Daniel Tiger", 9, null, "us", "tv"), "https://www.themoviedb.org/tv/9/watch?locale=US");
});
