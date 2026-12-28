// A search with no year must answer with the checked film, not a same-titled
// one TMDB ranks higher. Runs the real Worker with TMDB and KV stubbed.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { FIXED_SCORES, syncApprovedScores } from "../src/fixed-scores.js";

register("data:text/javascript," + encodeURIComponent(`
  export const resolve = (s, c, n) => s === "cloudflare:workers"
    ? { url: "data:text/javascript,export class WorkerEntrypoint{}", shortCircuit: true } : n(s, c);`));
const { default: worker } = await import("../src/worker.js");

const approved = { "the-cat-in-the-hat": {
  title: "The Cat in the Hat", year: 2026, tmdb_id: 1117898, aliases: [], bbfc: "PG",
  toddler_safe_score: 2, stimulation_score: 5, min_age: 5, summary: "The Cat visits.", safe_reason: "x", stim_reason: "y",
  scary_moments: [], positive_tags: [], warning_tags: [], parent_note: "z", reviewed: "2026-12-28", approved_via: "ops-queue" } };

const OLD = { id: 10588, title: "The Cat in the Hat", release_date: "2003-11-21", popularity: 90, vote_count: 3000, poster_path: "/o.jpg" };
const NEW = { id: 1117898, title: "The Cat in the Hat", release_date: "2026-10-31", popularity: 20, vote_count: 50, poster_path: "/n.jpg" };

function kv(init = {}) {
  const m = new Map(Object.entries(init));
  return { get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); },
    list: async () => ({ keys: [...m.keys()].map((name) => ({ name })), list_complete: true }) };
}

async function search(title, { tmdbHasNew = true } = {}) {
  syncApprovedScores(approved);
  const rec = (f, year) => JSON.stringify({ slug: "the-cat-in-the-hat", title: f.title, year, tmdb_id: f.id, toddler_safe_score: 3, stimulation_score: 3, positive_tags: [], warning_tags: [] });
  const env = {
    TMDB_API_KEY: "t", FILM_CACHE: kv({
      "checked:v1:approved": JSON.stringify(approved),
      "film:v3:id:10588": rec(OLD, 2003), "film:v3:id:1117898": rec(NEW, 2026), "film:v3:slug:the-cat-in-the-hat": "10588" }),
    SEARCHES: kv(), VISITS: kv(), VOTES: kv(), REVIEWS: kv(), ASSETS: { fetch: async () => new Response("") } };
  const real = globalThis.fetch;
  globalThis.fetch = async (u) => {
    const url = new URL(String(u.url || u));
    if (!url.pathname.endsWith("/search/movie")) return new Response("{}", { status: 404 });
    const year = url.searchParams.get("year");
    const all = tmdbHasNew ? [OLD, NEW] : [OLD];
    return Response.json({ results: all.filter((f) => !year || f.release_date.startsWith(year)) });
  };
  try {
    const res = await worker.fetch(new Request("https://littlescreen.app/api/chat", { method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://littlescreen.app" }, body: JSON.stringify({ type: "search", title, query: title }) }),
      env, { waitUntil() {}, passThroughOnException() {} });
    const body = await res.json();
    assert.ok(body.text, JSON.stringify(body));
    return JSON.parse(body.text);
  } finally { globalThis.fetch = real; }
}

test("search returns the checked film, with or without 'The'", async () => {
  for (const q of ["The Cat in the Hat", "cat in the hat"]) {
    const f = await search(q);
    assert.deepEqual([f.year, f.tmdb_id, f.score_source], [2026, 1117898, "checked"], q);
  }
});

test("search falls back to TMDB's own pick when the checked year finds nothing", async () => {
  const f = await search("The Cat in the Hat", { tmdbHasNew: false });
  assert.deepEqual([f.year, f.score_source], [2003, "ai"]);
});
