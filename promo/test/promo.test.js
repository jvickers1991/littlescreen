import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXED_SCORES } from "../../src/fixed-scores.js";
import { buildDigest, isoWeek, rotate } from "../src/digest.js";
import { slimScores } from "../src/slim.js";
import { SCORES } from "../src/scores.generated.js";
import { parseSitemap, changedUrls, runIndexNow } from "../src/indexnow.js";

const SITE = "https://littlescreen.app";
const KEY = "f73da792b8e068653630cf8109ff7600";

function kv() {
  const m = new Map();
  return { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), m };
}

test("isoWeek matches known dates", () => {
  assert.deepEqual(isoWeek(new Date("2026-12-21T07:00:00Z")), { year: 2026, week: 52 });
  assert.deepEqual(isoWeek(new Date("2027-01-04T07:00:00Z")), { year: 2027, week: 1 });
});

test("rotate covers the pool before repeating", () => {
  const pool = ["a", "b", "c", "d", "e", "f", "g"];
  const seen = new Set();
  for (let w = 0; w < 3; w++) rotate(pool, w, 3).forEach((x) => seen.add(x));
  assert.equal(seen.size, 7);
});

test("digest picks follow the theme, links carry utm tags, nothing unescaped", () => {
  for (const day of ["2026-12-21", "2026-12-28"]) {
    const d = buildDigest({ fixedScores: FIXED_SCORES, cinema: [{ title: "<b>X</b>", certification: "U", toddler_safe_score: 4, stimulation_score: 3 }, { title: "Y", certification: "12A" }], now: new Date(`${day}T07:00:00Z`), site: SITE });
    assert.equal(d.meta.picks.length, 3);
    for (const s of d.meta.picks) {
      const f = FIXED_SCORES[s];
      assert.ok(f.toddler_safe_score >= 4);
      if (d.meta.theme === "calm") assert.ok(f.stimulation_score <= 2);
    }
    assert.equal(d.meta.cinema, 1, "12A film is dropped");
    assert.match(d.text, /utm_campaign=digest-20\d\d-w\d\d/);
    assert.match(d.text, /Full disclosure/);
    assert.ok(!d.html.includes("<b>X</b>"));
  }
});

test("consecutive weeks give different picks", () => {
  const a = buildDigest({ fixedScores: FIXED_SCORES, now: new Date("2026-12-21T07:00:00Z"), site: SITE }).meta.picks;
  const b = buildDigest({ fixedScores: FIXED_SCORES, now: new Date("2027-01-04T07:00:00Z"), site: SITE }).meta.picks;
  assert.notDeepEqual(a, b);
});

const SITEMAP = `<?xml version="1.0"?><urlset>
<url><loc>${SITE}/</loc><priority>1.0</priority></url>
<url><loc>${SITE}/film/the-gruffalo</loc><lastmod>2026-12-20</lastmod><priority>0.7</priority></url>
</urlset>`;

test("parseSitemap and changedUrls", () => {
  const cur = parseSitemap(SITEMAP);
  assert.deepEqual(cur, { [`${SITE}/`]: "", [`${SITE}/film/the-gruffalo`]: "2026-12-20" });
  assert.deepEqual(changedUrls(cur, { [`${SITE}/`]: "" , [`${SITE}/film/the-gruffalo`]: "2026-12-01" }), [`${SITE}/film/the-gruffalo`]);
});

function site(keyLive = true, sitemap = SITEMAP) {
  return async (url) => url.endsWith(`${KEY}.txt`)
    ? new Response(keyLive ? KEY : "nope", { status: keyLive ? 200 : 404 })
    : new Response(sitemap);
}

test("IndexNow: submits all first, then only changes", async () => {
  const env = { SITE, INDEXNOW_KEY: KEY, PROMO: kv() };
  const calls = [];
  const fake = async (url, init) => { calls.push(JSON.parse(init.body)); return new Response("", { status: 200 }); };
  let r = await runIndexNow(env, site(), fake);
  assert.equal(r.submitted, 2);
  assert.equal(calls[0].host, "littlescreen.app");
  assert.equal(calls[0].keyLocation, `${SITE}/${KEY}.txt`);
  r = await runIndexNow(env, site(), fake);
  assert.equal(r.submitted, 0);
  assert.equal(calls.length, 1);
  r = await runIndexNow(env, site(true, SITEMAP.replace("2026-12-20", "2027-01-10")), fake);
  assert.equal(r.submitted, 1);
});

test("IndexNow: a failed submit is retried next run", async () => {
  const env = { SITE, INDEXNOW_KEY: KEY, PROMO: kv() };
  let n = 0;
  const fake = async () => { n++; return new Response("bad", { status: n === 1 ? 429 : 202 }); };
  let r = await runIndexNow(env, site(), fake);
  assert.match(r.error, /429/);
  r = await runIndexNow(env, site(), fake);
  assert.equal(r.submitted, 2);
});

test("Worker serves the IndexNow key file and hides everything else", async () => {
  const { default: worker } = await import("../src/index.js");
  const env = { SITE, INDEXNOW_KEY: KEY, PROMO: kv() };
  const ok = await worker.fetch(new Request(`${SITE}/${KEY}.txt`), env);
  assert.equal(ok.status, 200);
  assert.equal(await ok.text(), KEY);
  assert.equal((await worker.fetch(new Request(`${SITE}/preview`), env)).status, 404);
});

test("scores.generated.js is up to date with src/fixed-scores.js (run npm run build:scores)", () => {
  assert.deepEqual(SCORES, slimScores(FIXED_SCORES));
  const a = buildDigest({ fixedScores: FIXED_SCORES, now: new Date("2026-12-21T07:00:00Z"), site: SITE });
  const b = buildDigest({ fixedScores: SCORES, now: new Date("2026-12-21T07:00:00Z"), site: SITE });
  assert.equal(a.text, b.text);
});
