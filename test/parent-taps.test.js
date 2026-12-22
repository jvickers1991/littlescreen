import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanAnswers, addAnswers, tapsView, tapsHeadline, tapsSectionHtml, saveTaps, readTaps, handleParentTaps, tapsKey } from "../src/parent-taps.js";

const kv = () => { const m = new Map(); let writes = 0, reads = 0; return { m, get: async (k) => (reads++, m.get(k) ?? null), put: async (k, v) => { writes++; m.set(k, v); }, delete: async (k) => void m.delete(k), get writes() { return writes; }, get reads() { return reads; } }; };
const ans = (o = {}) => cleanAnswers({ age: "3", scared: "no", ...o });
const many = (list) => list.reduce((t, a) => addAnswers(t, a), {});

test("only listed choices are accepted", () => {
  assert.equal(cleanAnswers(null), null);
  assert.equal(cleanAnswers({ age: "3" }), null);
  for (const bad of [{ age: "9" }, { age: "constructor" }, { age: 3 }, { scared: "<b>" }, { after: "x" }, { again: "x" }, { why: "loud" }, { why: ["x"] }, { why: null }]) assert.equal(ans(bad), null, JSON.stringify(bad));
  assert.deepEqual(ans({ scared: "lot", why: ["loud", "loud"] }).why, ["loud"]);
  assert.deepEqual(ans({ scared: "no", why: ["loud"] }).why, [], "no cause if not scared");
});

test("nothing shows below five parents, and each figure needs five of its own", () => {
  assert.equal(tapsView(many(Array(4).fill(ans()))), null);
  assert.equal(tapsHeadline(null), "");
  const v = tapsView(many([ans(), ans(), ans({ age: "4" }), ans({ age: "4", after: "calm" }), ans({ age: "2", again: "no" })]));
  assert.equal(v.total, 5);
  assert.deepEqual(v.byAge, []);
  assert.equal(v.after, null);
  assert.equal(v.again, null);
});

test("headline counts only 'not at all' as not scared", () => {
  const t = many([...Array(7).fill(ans()), ans({ scared: "little", why: ["loud"] }), ans({ scared: "lot", why: ["loud", "villain"] })]);
  assert.match(tapsHeadline(t), /7 of 9 parents of 3-year-olds said it didn't scare their child/);
  assert.deepEqual(tapsView(t).why, [{ key: "loud", n: 2 }], "one-off causes stay hidden");
});

test("one answer per connection per title, stored apart from the answers", async () => {
  const env = { REVIEWS: kv(), TURNSTILE_SECRET_KEY: "s" };
  assert.equal(await saveTaps(env, "film", 1, ans(), "1.2.3.4", 0), true);
  assert.equal(await saveTaps(env, "film", 1, ans({ scared: "lot" }), "1.2.3.4", 0), false);
  assert.equal(await saveTaps(env, "film", 2, ans(), "1.2.3.4", 0), true);
  assert.equal(await saveTaps(env, "film", 1, ans(), "2a00:1:2:3:aaaa::1", 0), true);
  assert.equal(await saveTaps(env, "film", 1, ans(), "2a00:1:2:3:bbbb::9", 0), false, "same /64");
  const a = JSON.parse(env.REVIEWS.m.get(tapsKey("film", 1))), b = JSON.parse(env.REVIEWS.m.get(tapsKey("film", 2)));
  assert.equal(a.ages["3"].n, 2);
  assert.notEqual(a.seen[0].h, b.seen[0].h, "hashes can't be linked across titles");
  assert.ok(!env.REVIEWS.m.get(tapsKey("film", 1)).includes("1.2.3.4"));
  assert.deepEqual(Object.keys(a.seen[0]).sort(), ["d", "h"]);
  assert.equal(await saveTaps(env, "film", 1, ans(), "1.2.3.4", 31 * 86400000), true);
  assert.equal(JSON.parse(env.REVIEWS.m.get(tapsKey("film", 1))).seen.length, 1, "old codes dropped");
});

test("a failed KV read never overwrites totals", async () => {
  const store = kv(); store.get = async () => { throw new Error("cap"); };
  await assert.rejects(saveTaps({ REVIEWS: store }, "film", 3, ans(), "1.1.1.1"));
  assert.equal(store.writes, 0);
  assert.equal(await readTaps({ REVIEWS: store }, "film", 3), null);
});

test("page views are cached, and a new answer shows at once", async () => {
  const env = { REVIEWS: kv() };
  await readTaps(env, "film", 50); await readTaps(env, "film", 50);
  assert.equal(env.REVIEWS.reads, 1);
  await saveTaps(env, "film", 50, ans(), "1.1.1.1");
  assert.equal((await readTaps(env, "film", 50))["3"].n, 1);
});

const deps = (o = {}) => ({
  jsonResponse: (b, _r, i = {}) => new Response(JSON.stringify(b), i),
  checkRateLimit: async () => true, getClientIP: () => "9.9.9.9", verifyTurnstile: async () => true,
  isAdmin: () => false, findId: async (k, s) => (s === "up" ? 14160 : null), ...o,
});
const post = (b) => new Request("https://x/api/parent-taps", { method: "POST", body: typeof b === "string" ? b : JSON.stringify(b) });
const good = { kind: "film", slug: "up", age: "3", scared: "no" };

test("API status codes", async () => {
  const env = { REVIEWS: kv() };
  const run = async (r, d) => (await handleParentTaps(r, env, deps(d))).status;
  assert.equal(await run(post("nope")), 400);
  assert.equal(await run(post({ ...good, kind: "x" })), 400);
  assert.equal(await run(post({ ...good, slug: "zzz" })), 404);
  assert.equal(await run(post(good), { checkRateLimit: async () => false }), 429);
  let limited = 0;
  assert.equal(await run(post(good), { verifyTurnstile: async () => false, checkRateLimit: async () => { limited++; return true; } }), 403);
  assert.equal(limited, 0, "a bot failing Turnstile costs no KV writes");
  assert.equal(await run(post(good)), 200);
  assert.equal(await run(post(good)), 409);
  const del = () => new Request("https://x/api/parent-taps?kind=film&slug=up", { method: "DELETE" });
  assert.equal(await run(del()), 401);
  assert.equal(await run(del(), { isAdmin: () => true }), 200);
  assert.equal(env.REVIEWS.m.size, 0);
  assert.equal(await run(new Request("https://x/api/parent-taps")), 405);
});

test("page section escapes titles and hides counts below five", () => {
  const h = tapsSectionHtml({ kind: "film", slug: "x</script>", title: "<b>&", ages: many([ans(), ans()]), siteKey: "k" });
  assert.ok(!h.includes("<b>&") && !h.includes("x</script>"));
  assert.match(h, /once 5 parents have answered/);
  assert.ok(!h.includes("taps-results"));
  assert.deepEqual([...h.matchAll(/name="age" value="(\w+)"/g)].map((m) => m[1]), ["u2", "2", "3", "4", "5", "6"]);
});
