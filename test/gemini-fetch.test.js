import test from "node:test";
import assert from "node:assert/strict";
import { geminiFetch } from "../src/gemini-fetch.js";
import relay from "../gemini-relay/src/index.js";

const realFetch = globalThis.fetch;
function stubFetch(t) {
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return new Response("{}"); };
  t.after(() => { globalThis.fetch = realFetch; });
  return calls;
}
const URL_ = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

test("goes through the relay, which forwards the key and body unchanged", async (t) => {
  const calls = stubFetch(t);
  let viaRelay = 0;
  const env = { GEMINI_API_KEY: "k", GEMINI_RELAY: { fetch: (u, i) => { viaRelay++; return relay.fetch(new Request(u, i)); } } };
  await geminiFetch(env, "gemini-3.5-flash-lite", { a: 1 });
  assert.equal(viaRelay, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, URL_);
  assert.equal(calls[0].init.headers["x-goog-api-key"], "k");
  assert.equal(calls[0].init.body, '{"a":1}');
});

test("calls Gemini direct when the relay is missing or throws", async (t) => {
  const calls = stubFetch(t);
  await geminiFetch({ GEMINI_API_KEY: "k" }, "gemini-3.5-flash-lite", {});
  await geminiFetch({ GEMINI_API_KEY: "k", GEMINI_RELAY: { fetch: async () => { throw new Error("down"); } } }, "gemini-3.5-flash-lite", {});
  assert.deepEqual(calls.map((c) => c.url), [URL_, URL_]);
});

test("the relay refuses anything but generateContent", async (t) => {
  const calls = stubFetch(t);
  const get = await relay.fetch(new Request(URL_));
  const other = await relay.fetch(new Request("https://x/v1beta/files", { method: "POST", body: "{}" }));
  assert.deepEqual([get.status, other.status, calls.length], [404, 404, 0]);
});

function relayAnswering(statuses) {
  const env = { GEMINI_API_KEY: "k", calls: 0 };
  env.GEMINI_RELAY = { fetch: async () => new Response("{}", { status: statuses[Math.min(env.calls++, statuses.length - 1)] }) };
  return env;
}
const waits = () => { const list = []; return { list, wait: async (ms) => { list.push(ms); } }; };

test("tries again when Gemini is overloaded, then returns the good answer", async () => {
  const env = relayAnswering([503, 503, 200]), w = waits();
  const res = await geminiFetch(env, "m", {}, w.wait);
  assert.deepEqual([res.status, env.calls, w.list.length], [200, 3, 2]);
});

test("gives up after two retries and hands back Gemini's error", async () => {
  const env = relayAnswering([503]);
  const res = await geminiFetch(env, "m", {}, waits().wait);
  assert.deepEqual([res.status, env.calls], [503, 3]);
});

test("never retries quota or bad-request errors", async () => {
  for (const status of [429, 400, 404]) {
    const env = relayAnswering([status]);
    const res = await geminiFetch(env, "m", {}, waits().wait);
    assert.deepEqual([res.status, env.calls], [status, 1]);
  }
});
