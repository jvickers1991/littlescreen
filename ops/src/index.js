// ─────────────────────────────────────────────────────────────────────────────
// littlescreen-ops: the weekly jobs that keep Little Screen running.
//
// One cron trigger, three runs every Monday (UTC):
//   05:30  quality   scores, ages and pages agree; odd parent scene times
//   06:30  content   drafts scores for new U/PG releases and popular searches
//                    into the approval queue (nothing goes live by itself)
//   07:30  report    one email: what needs James, traffic, free-tier usage
//
// Talks to the main Worker through two service bindings: SITE_WORKER (pages,
// as a visitor sees them) and BRIDGE (its private OpsBridge RPC entrypoint for
// TMDB, Gemini and films as the site presents them), so this Worker holds no
// API keys of its own. Review pages for the email's links are on the route
// littlescreen.app/ops/* (src/review.js).
//
// Admin (Authorization: Bearer <OPS_ADMIN_KEY>, only if that secret is set):
//   POST /ops/run?job=quality|content|report   run a job now (GET also works,
//                                              e.g. from Browser Rendering)
//   GET  /ops/preview                          the report as HTML, not sent
// ─────────────────────────────────────────────────────────────────────────────

import { runQuality } from "./quality.js";
import { runContent } from "./content.js";
import { runReport } from "./report.js";
import { handleOps } from "./review.js";
import { sameString } from "./util.js";

export const JOBS = { quality: runQuality, content: runContent, report: runReport };

export function jobForHour(hour) {
  return hour === 5 ? "quality" : hour === 6 ? "content" : hour === 7 ? "report" : null;
}

function isAdmin(request, env) {
  return Boolean(env.OPS_ADMIN_KEY) && sameString(request.headers.get("Authorization"), `Bearer ${env.OPS_ADMIN_KEY}`);
}

export default {
  async scheduled(controller, env) {
    const job = jobForHour(new Date(controller.scheduledTime).getUTCHours());
    if (!job) return;
    try {
      const r = await JOBS[job](env, new Date(controller.scheduledTime));
      console.log(`[ops:${job}]`, JSON.stringify(r).slice(0, 2000));
    } catch (err) {
      console.error(`[ops:${job}] failed`, err?.stack || err);
      throw err;
    }
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ops/run" && ["GET", "POST"].includes(request.method)) {
      if (!isAdmin(request, env)) return new Response("Not found", { status: 404 });
      const job = url.searchParams.get("job");
      if (!JOBS[job]) return Response.json({ error: "job must be quality, content or report" }, { status: 400 });
      return Response.json(await JOBS[job](env, new Date()));
    }
    if (url.pathname === "/ops/preview" && request.method === "GET") {
      if (!isAdmin(request, env)) return new Response("Not found", { status: 404 });
      const r = await runReport(env, new Date(), { send: false });
      return new Response(url.searchParams.get("format") === "text" ? `Subject: ${r.subject}\n\n${r.text}` : r.html, {
        headers: { "Content-Type": `text/${url.searchParams.get("format") === "text" ? "plain" : "html"}; charset=utf-8`, "Cache-Control": "no-store" },
      });
    }
    if (url.pathname.startsWith("/ops/")) return handleOps(request, env);
    return new Response("Not found", { status: 404 });
  },
};
