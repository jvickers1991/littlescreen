// Pauses before each retry when Gemini is overloaded (HTTP 503 "high demand").
// Kept short because a parent is waiting. Quota errors (429) are never retried.
const RETRY_WAITS_MS = [600, 1500];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Sends one generateContent request to Gemini, retrying if it is overloaded.
export async function geminiFetch(env, model, body, wait = sleep) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const init = {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify(body),
  };
  let res = await send(env, url, init);
  for (const ms of RETRY_WAITS_MS) {
    if (res.status !== 503) break;
    console.warn("[gemini] overloaded (503), retrying");
    await res.body?.cancel();
    await wait(ms);
    res = await send(env, url, init);
  }
  return res;
}

// Goes through the littlescreen-gemini Worker (gemini-relay/), which always
// calls from London: Gemini refuses calls from data centres in unsupported
// countries. If the relay is missing or down, the call goes direct, which works
// from most places.
async function send(env, url, init) {
  if (env.GEMINI_RELAY) {
    try {
      return await env.GEMINI_RELAY.fetch(url, init);
    } catch (err) {
      console.warn("[gemini] relay failed, calling direct:", err?.message || err);
    }
  }
  return fetch(url, init);
}
