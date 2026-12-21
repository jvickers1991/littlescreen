import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { jobForHour } from "../src/index.js";
import { checkFilms, oddTimes, scoresOnPage, runQuality } from "../src/quality.js";
import { cleanDraft, knownSlugs, runContent, draftPrompt } from "../src/content.js";
import { buildReport, gatherReport, runReport } from "../src/report.js";
import { APPROVED_KEY } from "../src/review.js";
import { FIXED_SCORES, syncApprovedScores, getFixedScore } from "../../src/fixed-scores.js";
import { verdictFor, suggestedAge } from "../../src/film-rules.js";

function kv(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    get: async (k) => m.get(k) ?? null,
    put: async (k, v) => void m.set(k, String(v)),
    delete: async (k) => void m.delete(k),
    list: async ({ prefix = "" } = {}) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true }),
  };
}

const CHECKED = {
  "the-gruffalo": { title: "The Gruffalo", year: 2009, toddler_safe_score: 5, stimulation_score: 1, min_age: 2, aliases: ["gruffalo"] },
  "frozen": { title: "Frozen", year: 2013, toddler_safe_score: 3, stimulation_score: 4, min_age: 4, aliases: [] },
};
const present = (slug, safe, stim, extra = {}) => ({ slug, record_slug: slug, tmdb_id: extra.tmdb_id || 1, title: slug, year: 2013, runtime_mins: 90, poster: true,
  safe, stim, verdict: verdictFor(safe), suggested_age: suggestedAge({ toddler_safe_score: safe, stimulation_score: stim, min_age: extra.min_age }), min_age: extra.min_age ?? null, score_source: extra.src || "ai" });

function pageHtml(safe, stim) {
  return `<div class="meter" role="img" aria-label="Stimulation ${stim} out of 5: x"></div><div class="meter" role="img" aria-label="Safety ${safe} out of 5: y"></div>`;
}

function makeEnv({ films, checked = CHECKED, pages = {}, sitemap, tmdb = {}, gemini } = {}) {
  const sent = [];
  return {
    sent,
    SITE: "https://littlescreen.app",
    OPS: kv(), FILM_CACHE: kv(), SEARCHES: kv(), VISITS: kv({ count: "1200" }),
    OPS_TO: "james@example.com",
    OPS_EMAIL: { send: async (m) => void sent.push(m) },
    BRIDGE: {
      checkedScores: async () => checked,
      storedSlugs: async () => films.map((f) => f.slug),
      presentFilms: async (slugs) => slugs.map((s) => films.find((f) => f.slug === s) || { slug: s, missing: true }),
      geminiUsage: async () => [{ date: "2026-12-20", calls: 40 }, { date: "2026-12-19", calls: 12 }],
      tmdb: async (path, params) => (typeof tmdb[path] === "function" ? tmdb[path](params) : tmdb[path] ?? null),
      gemini: gemini || (async () => JSON.stringify({ toddler_safe_score: 4, stimulation_score: 2, min_age: 3, summary: "A bear goes to London.", safe_reason: "Mild peril.", stim_reason: "Gentle — calm.", scary_moments: ["A storm"], parent_note: "Fine for most.", positive_tags: ["animals", "bogus"], warning_tags: [], confidence: "medium", unsure_about: "nothing" })),
    },
    SITE_WORKER: {
      fetch: async (req) => {
        const p = new URL(req.url).pathname;
        if (p === "/sitemap.xml") return new Response(sitemap ?? Object.keys(checked).map((s) => `<loc>https://littlescreen.app/film/${s}</loc>`).join(""));
        if (p === "/films") return new Response("ok");
        const slug = p.slice(6);
        const f = films.find((x) => x.slug === slug);
        const [safe, stim] = pages[slug] || [f?.safe, f?.stim];
        return f ? new Response(pageHtml(safe, stim)) : new Response("nope", { status: 404 });
      },
    },
  };
}

test("cron hours map to jobs", () => {
  assert.equal(jobForHour(5), "quality");
  assert.equal(jobForHour(6), "content");
  assert.equal(jobForHour(7), "report");
  assert.equal(jobForHour(8), null);
});

test("quality: clean data passes, drift and AI-for-checked are problems", async () => {
  const good = [present("the-gruffalo", 5, 1, { src: "checked", min_age: 2 }), present("frozen", 3, 4, { src: "checked", min_age: 4 }), present("moana", 4, 3, { tmdb_id: 7 })];
  let env = makeEnv({ films: good });
  let r = await runQuality(env, new Date("2026-12-28T05:30:00Z"));
  assert.equal(r.ok, true, JSON.stringify(r.problems));
  assert.equal(r.counts.checked, 2);

  const bad = [present("the-gruffalo", 4, 1, { src: "checked", min_age: 2 }), present("frozen", 4, 4, { src: "ai" }), present("moana", 4, 3)];
  const out = checkFilms(CHECKED, bad);
  assert.equal(out.problems.length, 2);
  assert.match(out.problems[0].msg, /drifted/);
  assert.match(out.problems[1].msg, /AI scores/);

  env = makeEnv({ films: good, pages: { "the-gruffalo": [3, 1] }, sitemap: "<loc>https://littlescreen.app/film/frozen</loc>" });
  r = await runQuality(env, new Date("2026-12-28T05:30:00Z"));
  assert.ok(r.problems.some((p) => /Page shows 3\/1/.test(p.msg)), JSON.stringify(r.problems));
  assert.ok(r.problems.some((p) => /Sitemap is missing 1/.test(p.msg)));
});

test("scores are read off a page", () => {
  assert.deepEqual(scoresOnPage(pageHtml(4, 2)), { safe: 4, stim: 2 });
});

test("odd scene times are flagged", () => {
  const markers = { moments: [{ id: "storm", p: 20 }] };
  const subs = [
    { m: "storm", t: 30 * 60, h: "a", at: "2026-12-27" },  // 33% of 90 min: fine
    { m: "storm", t: 80 * 60, h: "b", at: "2026-12-27" },  // 89%: far from 20%
    { m: "other", type: "loud", t: 100 * 60, h: "c", at: "2026-12-01" }, // after the end
  ];
  const odd = oddTimes(subs, 90, markers, "2026-12-20");
  assert.equal(odd.length, 3);
  assert.ok(odd.find((o) => o.h === "b" && /plot puts it/.test(o.why)));
  assert.ok(odd.find((o) => o.h === "c" && !o.isNew && /after the film ends/.test(o.why)));
  assert.ok(odd.find((o) => o.t === null && /5 minutes apart/.test(o.why)));
});

test("content: drafts new releases and searched films, skips known ones, cleans output", async () => {
  const env = makeEnv({
    films: [],
    tmdb: {
      "/discover/movie": { results: [{ id: 101, title: "Frozen" }, { id: 102, title: "Bear Story" }] },
      "/search/movie": ({ query }) => ({ results: query.toLowerCase() === "moana 2" ? [{ id: 103, title: "Moana 2", vote_count: 500 }] : [] }),
      "/movie/102": { id: 102, title: "Bear Story", original_title: "Bear Story", release_date: "2026-12-12", runtime: 81, overview: "A bear.", genres: [{ name: "Family" }] },
      "/movie/102/release_dates": { results: [{ iso_3166_1: "GB", release_dates: [{ certification: "U", descriptors: ["very mild threat"] }] }] },
      "/movie/103": { id: 103, title: "Moana 2", release_date: "2024-11-29", runtime: 100, overview: "Sea.", genres: [] },
      "/movie/103/release_dates": { results: [{ iso_3166_1: "GB", release_dates: [{ certification: "PG", descriptors: [] }] }] },
    },
  });
  await env.SEARCHES.put("title:moana 2", JSON.stringify({ title: "Moana 2", count: 9 }));
  await env.SEARCHES.put("title:gruffalo", JSON.stringify({ title: "Gruffalo", count: 30 }));
  const r = await runContent(env, new Date("2026-12-28T06:30:00Z"));
  assert.deepEqual(r.results.map((x) => x.drafted), ["102", "103"], JSON.stringify(r));
  const d = JSON.parse(env.OPS.m.get("draft:102"));
  assert.equal(d.status, "pending");
  assert.equal(d.facts.bbfc, "U");
  assert.equal(d.facts.bbfc_advice, "very mild threat");
  assert.deepEqual(d.draft.positive_tags, ["animals"]);
  assert.doesNotMatch(d.draft.stim_reason, /—/);
  // second run: already drafted, nothing new
  const r2 = await runContent(env, new Date("2026-12-28T06:40:00Z"));
  assert.equal(r2.results.length, 0);
});

test("content: 15-rated release skipped, unusable model output rejected", async () => {
  assert.equal(cleanDraft("not json"), null);
  assert.equal(cleanDraft({ toddler_safe_score: 9, stimulation_score: 2 }), null);
  assert.ok(knownSlugs(CHECKED).has("gruffalo"));
  assert.match(draftPrompt({ title: "X", year: 2026 }, CHECKED), /SAFETY SCORE RUBRIC/);
});

test("report: subject, review links with key, escaping, free limits", async () => {
  const env = makeEnv({ films: [] });
  await env.OPS.put("draft:102", JSON.stringify({ id: "102", status: "pending", reason: "New UK U/PG release", created: "2026-12-28", slug: "bear-story",
    facts: { tmdb_id: 102, title: "Bear <Story>", year: 2026, bbfc: "U" }, draft: { toddler_safe_score: 4, stimulation_score: 2, confidence: "medium" } }));
  await env.OPS.put("quality:last", JSON.stringify({ at: "2026-12-28T05:30:00Z", ok: true, counts: { checked: 2, approved: 0, aiRecords: 3, noRecord: 0, pagesChecked: 10 }, problems: [], notes: [], times: { films: 1, total: 3, recent: 1, flagged: [], busySenders: [] } }));
  await env.OPS.put("visits:snapshot", JSON.stringify({ at: "2026-12-21T07:30:00Z", count: 1000 }));
  const r = await gatherReport(env, new Date("2026-12-28T07:30:00Z"));
  const out = buildReport(r, { site: "https://littlescreen.app", linkKey: "abc123abc123abc123abc1", geminiLimit: 1000 });
  assert.equal(out.subject, "Little Screen weekly: 1 film to approve · no problems · 200 visits");
  assert.match(out.html, /\/ops\/review\/102\?k=abc123abc123abc123abc1/);
  assert.match(out.html, /Bear &lt;Story&gt;/);
  assert.doesNotMatch(out.html, /<Story>/);
  assert.match(out.text, /busiest day 40 of 1000 allowed \(4%\)/);
  assert.match(out.text, /not set up/);

  const sent = await runReport(env, new Date("2026-12-28T07:30:00Z"));
  assert.equal(sent.sent, true);
  assert.equal(env.sent.length, 1);
  assert.equal(JSON.parse(env.OPS.m.get("visits:snapshot")).count, 1200);
});

test("review pages: key required, approve publishes to the main Worker's key, withdraw removes", async () => {
  const env = makeEnv({ films: [] });
  await env.OPS.put("draft:102", JSON.stringify({ id: "102", status: "pending", reason: "New", created: "2026-12-28", slug: "bear-story",
    facts: { tmdb_id: 102, title: "Bear Story", original_title: "Bär", year: 2026, bbfc: "U", genres: [] },
    draft: { toddler_safe_score: 4, stimulation_score: 2, min_age: 3, summary: "S.", safe_reason: "R.", stim_reason: "T.", scary_moments: [], parent_note: "N.", positive_tags: [], warning_tags: [], confidence: "low", unsure_about: "nothing" } }));
  const k = "0123456789abcdef0123456789abcdef";
  const req = (path, init) => worker.fetch(new Request(`https://littlescreen.app${path}`, init), env);

  assert.equal((await req(`/ops/review/102?k=${k}`)).status, 404);
  await env.OPS.put(`link:${k}`, "1");
  const view = await req(`/ops/review/102?k=${k}`);
  assert.equal(view.status, 200);
  assert.match(await view.text(), /Approve and publish/);
  assert.equal(env.FILM_CACHE.m.get(APPROVED_KEY), undefined, "viewing changes nothing");

  const form = new FormData();
  Object.entries({ k, action: "approve", safe: "5", stim: "1", age: "2", note: "Calm." }).forEach(([a, b]) => form.set(a, b));
  const res = await req("/ops/review/102", { method: "POST", body: form });
  assert.match(await res.text(), /Approved/);
  const approved = JSON.parse(env.FILM_CACHE.m.get(APPROVED_KEY));
  assert.equal(approved["bear-story"].toddler_safe_score, 5);
  assert.deepEqual(approved["bear-story"].aliases, ["bar"]);

  // the main Worker's merge accepts it exactly as a checked film
  syncApprovedScores(approved);
  assert.equal(getFixedScore("bear-story", 2026).verdict, "great");
  assert.equal(getFixedScore("bar", 2026).slug, "bear-story");

  const w = new FormData(); w.set("k", k); w.set("action", "withdraw");
  await req("/ops/review/102", { method: "POST", body: w });
  syncApprovedScores(JSON.parse(env.FILM_CACHE.m.get(APPROVED_KEY)));
  assert.equal(getFixedScore("bear-story", 2026), null);
  assert.equal(JSON.parse(env.OPS.m.get("draft:102")).status, "pending");
  assert.ok(FIXED_SCORES["the-gruffalo"], "code entries untouched");
});

test("times page removes one submission", async () => {
  const env = makeEnv({ films: [] });
  const k = "0123456789abcdef0123456789abcdef";
  await env.OPS.put(`link:${k}`, "1");
  await env.FILM_CACHE.put("film:v3:times:55", JSON.stringify({ subs: [{ m: "storm", t: 600, h: "aa", at: "2026-12-27" }, { m: "storm", t: 620, h: "bb", at: "2026-12-27" }] }));
  const f = new FormData(); f.set("k", k); f.set("action", "remove"); f.set("sig", "aa|storm||600");
  const res = await worker.fetch(new Request("https://littlescreen.app/ops/times/55", { method: "POST", body: f }), env);
  assert.match(await res.text(), /Removed/);
  assert.equal(JSON.parse(env.FILM_CACHE.m.get("film:v3:times:55")).subs.length, 1);
});

test("admin endpoints are hidden without the key", async () => {
  const env = makeEnv({ films: [] });
  const r = await worker.fetch(new Request("https://littlescreen.app/ops/run?job=report", { method: "POST" }), env);
  assert.equal(r.status, 404);
});
