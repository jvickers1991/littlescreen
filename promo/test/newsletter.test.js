import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXED_SCORES } from "../../src/fixed-scores.js";
import { SCORES } from "../src/scores.generated.js";
import { buildNewsletter, prepareNewsletter, newsletterLine } from "../src/newsletter.js";
import { buildDigest } from "../src/digest.js";
import { handleSubscribe, isEmail, referrerFor, SIGNUP_HTML } from "../../src/newsletter.js";

const SITE = "https://littlescreen.app";
const MON = new Date("2026-12-21T07:00:00Z");

function kv() {
  const m = new Map();
  return { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), m };
}

// A fake fetch that records calls and answers from a table of path -> response.
function fakeFetch(answers) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    const path = new URL(url).pathname;
    const a = answers[`${init.method || "GET"} ${path}`] || { status: 500, json: {} };
    return new Response(JSON.stringify(a.json ?? {}), { status: a.status });
  };
  fn.calls = calls;
  return fn;
}

// ── Weekly email draft (promo Worker) ──────────────────────────────────────

test("newsletter picks only calm, safe checked films and tags links", () => {
  for (const day of ["2026-12-21", "2026-12-28", "2027-01-04", "2027-02-08"]) {
    const nl = buildNewsletter({ fixedScores: SCORES, now: new Date(`${day}T07:00:00Z`), site: SITE });
    for (const s of [nl.meta.film, ...nl.meta.more]) {
      const f = FIXED_SCORES[s];
      assert.ok(f, `${s} is a checked film`);
      assert.ok(f.stimulation_score <= 2 && f.toddler_safe_score >= 4, `${s} is calm and safe`);
    }
    assert.equal(nl.meta.more.length, 2);
    assert.ok(!nl.meta.more.includes(nl.meta.film));
    assert.match(nl.subject, /^Calm film for the weekend: /);
    assert.match(nl.body, /utm_source=newsletter&utm_medium=email&utm_campaign=newsletter-20\d\d-w\d\d/);
    assert.doesNotMatch(nl.body, /by hand|expert|reviewed by/i, "never claims human or expert review");
    assert.doesNotMatch(nl.body, /^---/, "Buttondown rejects bodies that start like frontmatter");
  }
  const a = buildNewsletter({ fixedScores: SCORES, now: MON, site: SITE }).meta.film;
  const b = buildNewsletter({ fixedScores: SCORES, now: new Date("2026-12-28T07:00:00Z"), site: SITE }).meta.film;
  assert.notEqual(a, b, "a different film each week");
});

test("prepareNewsletter is off without a key", async () => {
  const f = fakeFetch({});
  assert.deepEqual(await prepareNewsletter({ PROMO: kv() }, { fixedScores: SCORES, now: MON, site: SITE }, f), { status: "off" });
  assert.equal(f.calls.length, 0);
  assert.equal(newsletterLine({ status: "off" }), "");
});

test("prepareNewsletter creates one DRAFT per week and reports subscribers", async () => {
  const env = { BUTTONDOWN_API_KEY: "k", PROMO: kv() };
  const f = fakeFetch({
    "POST /v1/emails": { status: 201, json: { id: "em_1" } },
    "GET /v1/subscribers": { status: 200, json: { results: [], count: 7 } },
  });
  const r1 = await prepareNewsletter(env, { fixedScores: SCORES, now: MON, site: SITE }, f);
  assert.equal(r1.status, "created");
  assert.equal(r1.subscribers, 7);
  const post = f.calls.find((c) => c.init.method === "POST");
  assert.equal(post.body.status, "draft", "never sends");
  assert.equal(post.init.headers.Authorization, "Token k");
  assert.ok(post.init.headers["X-API-Version"]);
  assert.match(f.calls.find((c) => !c.init.method).url, /type=regular/);

  const r2 = await prepareNewsletter(env, { fixedScores: SCORES, now: new Date("2026-12-23T10:00:00Z"), site: SITE }, f);
  assert.equal(r2.status, "exists", "same week: no second draft");
  assert.equal(f.calls.filter((c) => c.init.method === "POST").length, 1);

  assert.match(newsletterLine(r1), /waiting in Buttondown.*7 confirmed \(target 25/);
});

test("prepareNewsletter reports a Buttondown error and doesn't mark the week done", async () => {
  const env = { BUTTONDOWN_API_KEY: "k", PROMO: kv() };
  const f = fakeFetch({ "POST /v1/emails": { status: 400, json: { code: "invalid_input" } } });
  const r = await prepareNewsletter(env, { fixedScores: SCORES, now: MON, site: SITE }, f);
  assert.equal(r.status, "error");
  assert.equal(r.subscribers, null);
  assert.equal(env.PROMO.m.size, 0);
  assert.match(newsletterLine(r), /couldn't create/);
});

test("digest shows the newsletter line, escaped, only when given", () => {
  const without = buildDigest({ fixedScores: FIXED_SCORES, now: MON, site: SITE });
  assert.doesNotMatch(without.text, /Weekly email/);
  const line = newsletterLine({ status: "created", subject: "Calm film for the weekend: <Totoro>", subscribers: 3 });
  const d = buildDigest({ fixedScores: FIXED_SCORES, now: MON, site: SITE, newsletter: line });
  assert.match(d.text, /Weekly email: draft/);
  assert.match(d.html, /&lt;Totoro&gt;/);
  assert.doesNotMatch(d.html, /<Totoro>/);
});

// ── Signup endpoint (main Worker, src/newsletter.js) ───────────────────────

const deps = {
  jsonResponse: (body, _req, init = {}) => new Response(JSON.stringify(body), { status: init.status || 200 }),
  checkRateLimit: async () => true,
  getClientIP: () => "203.0.113.9",
};
const req = (body, method = "POST") =>
  new Request("https://littlescreen.app/api/subscribe", { method, body: method === "POST" ? JSON.stringify(body) : undefined });

test("isEmail and referrerFor", () => {
  assert.ok(isEmail("a.parent@example.co.uk"));
  for (const bad of ["", "no-at", "a@b", "a b@c.com", "<x>@y.com", "a@b.c", "x".repeat(250) + "@a.com"]) assert.ok(!isEmail(bad), bad);
  assert.equal(referrerFor("/film/the-gruffalo"), "https://littlescreen.app/film/the-gruffalo");
  assert.equal(referrerFor("https://evil.example/"), "https://littlescreen.app/");
  assert.equal(referrerFor("//evil.example"), "https://littlescreen.app/");
  assert.equal(referrerFor('/a"><script>'), "https://littlescreen.app/ascript");
});

test("subscribe: closed without a key, honeypot does nothing, bad email rejected", async () => {
  const f = fakeFetch({});
  assert.equal((await handleSubscribe(req({ email: "a@b.com" }), {}, deps, f)).status, 503);
  const env = { BUTTONDOWN_API_KEY: "k" };
  const hp = await handleSubscribe(req({ email: "a@b.com", website: "spam" }), env, deps, f);
  assert.equal(hp.status, 200);
  assert.equal((await handleSubscribe(req({ email: "nope" }), env, deps, f)).status, 400);
  assert.equal((await handleSubscribe(req(null, "GET"), env, deps, f)).status, 405);
  assert.equal(f.calls.length, 0, "Buttondown never called");
});

test("subscribe: sends the right payload to Buttondown", async () => {
  const f = fakeFetch({ "POST /v1/subscribers": { status: 201, json: { id: "sub_1" } } });
  const r = await handleSubscribe(
    req({ email: " A.Parent@Example.com ", page: "/film/the-gruffalo", utm_source: "facebook", utm_campaign: "x<y" }),
    { BUTTONDOWN_API_KEY: "k" }, deps, f);
  assert.equal(r.status, 200);
  const c = f.calls[0];
  assert.equal(c.url, "https://api.buttondown.com/v1/subscribers");
  assert.equal(c.init.headers.Authorization, "Token k");
  assert.deepEqual(c.body, {
    email_address: "a.parent@example.com",
    referrer_url: "https://littlescreen.app/film/the-gruffalo",
    ip_address: "203.0.113.9",
    utm_source: "facebook",
    utm_campaign: "xy",
  });
  assert.ok(!("type" in c.body), "keeps Buttondown's double opt-in");
});

test("subscribe: already subscribed looks like success; errors are friendly", async () => {
  const env = { BUTTONDOWN_API_KEY: "k" };
  const ask = async (status, code) =>
    handleSubscribe(req({ email: "a@b.com" }), env, deps, fakeFetch({ "POST /v1/subscribers": { status, json: { code } } }));
  assert.equal((await ask(400, "email_already_exists")).status, 200);
  assert.equal((await ask(409, "subscriber_already_exists")).status, 200);
  assert.equal((await ask(400, "email_invalid")).status, 400);
  assert.equal((await ask(429, "rate_limited")).status, 429);
  assert.equal((await ask(400, "newsletter_not_accepting_subscribers")).status, 502);
  const limited = await handleSubscribe(req({ email: "a@b.com" }), env, { ...deps, checkRateLimit: async () => false }, fakeFetch({}));
  assert.equal(limited.status, 429);
});

test("signup box: no claims of human review, links privacy, has honeypot", () => {
  assert.match(SIGNUP_HTML, /href="\/privacy"/);
  assert.match(SIGNUP_HTML, /name="website"/);
  assert.match(SIGNUP_HTML, /unsubscribe any time/);
  assert.doesNotMatch(SIGNUP_HTML, /by hand|expert/i);
  // The client-side regex survives the template literal with its backslashes.
  assert.match(SIGNUP_HTML, /\/\^\[\^\\s@\]\+@/);
});
