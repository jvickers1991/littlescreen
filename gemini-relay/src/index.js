// Forwards the main Worker's Gemini calls from a fixed location.
//
// Gemini refuses requests from places it doesn't support ("User location is
// not supported for the API use"), judged by the data centre making the call.
// Cron jobs run in any Cloudflare data centre, and a visitor's request runs in
// the one nearest them, so some calls were refused. This Worker's placement
// (wrangler.jsonc) keeps the call in London, while pages still run near visitors.
//
// Placement only applies to the default fetch() handler, so don't turn this
// into an RPC method or a named entrypoint.
const GEMINI_ORIGIN = "https://generativelanguage.googleapis.com";
const GEMINI_PATH = /^\/v1beta\/models\/[\w.-]+:generateContent$/;

export default {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (request.method !== "POST" || !GEMINI_PATH.test(pathname)) return new Response("Not found", { status: 404 });
    return fetch(GEMINI_ORIGIN + pathname, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": request.headers.get("x-goog-api-key") || "",
      },
      body: await request.text(),
    });
  },
};
