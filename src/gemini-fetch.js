// Sends one generateContent request to Gemini. It goes through the
// littlescreen-gemini Worker (gemini-relay/), which always calls from London:
// Gemini refuses calls from data centres in unsupported countries. If the relay
// is missing or down, the call goes direct, which works from most places.
export async function geminiFetch(env, model, body) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const init = {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify(body),
  };
  if (env.GEMINI_RELAY) {
    try {
      return await env.GEMINI_RELAY.fetch(url, init);
    } catch (err) {
      console.warn("[gemini] relay failed, calling direct:", err?.message || err);
    }
  }
  return fetch(url, init);
}
