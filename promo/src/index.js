// ─────────────────────────────────────────────────────────────────────────────
// littlescreen-promo: scheduled promotion helpers for littlescreen.app.
//
//   Mondays 07:00 UTC  weekly digest email of picks + drafts for James to post
//                      by hand (this Worker never posts anything publicly),
//                      and, if BUTTONDOWN_API_KEY is set, this week's newsletter
//                      as a Buttondown DRAFT (never sent from here)
//   Daily 09:00 UTC    IndexNow ping for new or changed sitemap URLs
//   Route              littlescreen.app/<INDEXNOW_KEY>.txt serves the IndexNow key
//
// Optional admin endpoints (only if workers_dev or a route is enabled, and the
// ADMIN_KEY secret is set), with "Authorization: Bearer <ADMIN_KEY>":
//   GET  /preview          the digest as HTML, without sending
//   POST /run?job=digest   send the digest now
//   POST /run?job=indexnow run the IndexNow check now
//   POST /run?job=newsletter create this week's Buttondown draft now (once a week)
// ─────────────────────────────────────────────────────────────────────────────

// Slim copy of ../../src/fixed-scores.js (npm run build:scores).
import { SCORES } from "./scores.generated.js";
import { buildDigest } from "./digest.js";
import { runIndexNow, LAST_KEY } from "./indexnow.js";
import { prepareNewsletter, newsletterLine } from "./newsletter.js";

// Fetch from the main site through the service binding when there is one
// (no public round trip), else over the internet.
function siteFetcher(env) {
  return (url) => (env.SITE_WORKER ? env.SITE_WORKER.fetch(new Request(url)) : fetch(url));
}

async function getCinema(env) {
  try {
    const res = await siteFetcher(env)(`${env.SITE}/api/cinema`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : (data.films || data.results || []);
  } catch (err) {
    console.warn("[digest] cinema fetch failed", err?.message || err);
    return [];
  }
}

export async function makeDigest(env, now = new Date(), newsletter = null) {
  let indexnow = null;
  try { indexnow = JSON.parse((await env.PROMO.get(LAST_KEY)) || "null"); } catch {}
  const cinema = await getCinema(env);
  return buildDigest({ fixedScores: SCORES, cinema, now, site: env.SITE, indexnow, newsletter: newsletterLine(newsletter) });
}

export function makeNewsletter(env, now = new Date()) {
  return prepareNewsletter(env, { fixedScores: SCORES, now, site: env.SITE });
}

export async function sendDigest(env, now = new Date(), newsletter = null) {
  const digest = await makeDigest(env, now, newsletter);
  if (!env.DIGEST_EMAIL || !env.DIGEST_TO) {
    console.warn("[digest] no DIGEST_EMAIL binding or DIGEST_TO secret; not sending", digest.subject);
    return { sent: false, ...digest.meta };
  }
  await env.DIGEST_EMAIL.send({
    from: { email: env.DIGEST_FROM || "promo@littlescreen.app", name: "Little Screen promo" },
    to: env.DIGEST_TO,
    subject: digest.subject,
    text: digest.text,
    html: digest.html,
  });
  await env.PROMO.put("digest:last", JSON.stringify({ at: now.toISOString(), ...digest.meta }));
  return { sent: true, ...digest.meta };
}

function authorised(request, env) {
  return Boolean(env.ADMIN_KEY) && request.headers.get("Authorization") === `Bearer ${env.ADMIN_KEY}`;
}

export default {
  async scheduled(controller, env, ctx) {
    if (controller.cron === "0 7 * * MON") {
      // Draft first, so the digest can say whether it's ready.
      const nl = await makeNewsletter(env);
      console.log("[newsletter]", JSON.stringify(nl));
      const r = await sendDigest(env, new Date(), nl);
      console.log("[digest]", JSON.stringify(r));
    } else {
      const r = await runIndexNow(env, siteFetcher(env));
      console.log("[indexnow]", JSON.stringify(r));
    }
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    // IndexNow key file, served on the route littlescreen.app/<key>.txt.
    if (env.INDEXNOW_KEY && url.pathname === `/${env.INDEXNOW_KEY}.txt`) {
      return new Response(env.INDEXNOW_KEY, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
    }
    if (!authorised(request, env)) return new Response("Not found", { status: 404 });
    if (request.method === "GET" && url.pathname === "/preview") {
      const d = await makeDigest(env);
      return new Response(url.searchParams.get("format") === "text" ? d.text : d.html, {
        headers: { "Content-Type": url.searchParams.get("format") === "text" ? "text/plain; charset=utf-8" : "text/html; charset=utf-8" },
      });
    }
    if (request.method === "POST" && url.pathname === "/run") {
      const job = url.searchParams.get("job");
      const r = job === "digest" ? await sendDigest(env)
              : job === "indexnow" ? await runIndexNow(env, siteFetcher(env))
              : job === "newsletter" ? await makeNewsletter(env)
              : null;
      if (!r) return Response.json({ error: "job must be digest, indexnow or newsletter" }, { status: 400 });
      return Response.json(r);
    }
    return new Response("Not found", { status: 404 });
  },
};
