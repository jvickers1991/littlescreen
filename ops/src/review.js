// ─────────────────────────────────────────────────────────────────────────────
// Review pages, served at littlescreen.app/ops/* for links in the weekly email.
//
// Every link carries a random key (?k=) that the report creates and that
// expires after 14 days; without a live key every page is a 404. Opening a
// link only shows the page (mail scanners that pre-fetch links change
// nothing); approving, rejecting and removing need a button press (POST).
//
//   /ops/queue?k=           drafts waiting for approval
//   /ops/review/<id>?k=     one draft: change scores, approve or reject;
//                           an approved film can be withdrawn here too
//   /ops/times/<id>?k=      parent-sent scene times for a film, with remove
// ─────────────────────────────────────────────────────────────────────────────

import { pendingDrafts } from "./content.js";
import { esc, getJson, putJson, isoDate, slugify } from "./util.js";

export const APPROVED_KEY = "checked:v1:approved"; // read by the main Worker (src/approved-scores.js)
const TIMES_PREFIX = "film:v3:times:";

export async function linkKeyValid(env, k) {
  if (!k || !/^[0-9a-f]{20,64}$/.test(k)) return false;
  return (await env.OPS.get(`link:${k}`)) === "1";
}

function page(title, body, status = 200) {
  return new Response(`<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(title)} · Little Screen ops</title>
<style>body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:680px;margin:0 auto;padding:16px;line-height:1.45;color:#222}
h1{font-size:22px}h2{font-size:16px;margin-top:22px}label{display:block;margin:10px 0 4px;font-weight:600}
select,input[type=text],textarea{font:inherit;padding:6px;width:100%;box-sizing:border-box}select{width:auto}
.btns{display:flex;gap:10px;margin-top:18px;flex-wrap:wrap}button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #888;background:#fff;cursor:pointer}
button.go{background:#1f6f43;color:#fff;border-color:#1f6f43}button.no{color:#a12}.muted{color:#666}.box{background:#f6f4ef;border-radius:8px;padding:10px 12px;margin:10px 0}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left;font-size:14px}</style></head>
<body>${body}</body></html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src https://image.tmdb.org; form-action 'self'; frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
    },
  });
}

const notFound = () => new Response("Not found", { status: 404 });
const scoreSelect = (name, val, lo = 1, hi = 5) =>
  `<select name="${name}">${Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((n) => `<option${n === val ? " selected" : ""}>${n}</option>`).join("")}</select>`;

function draftView(d, k, msg) {
  const f = d.facts, x = d.final || d.draft;
  const bbfcSearch = `https://www.bbfc.co.uk/search?q=${encodeURIComponent(f.title)}`;
  const status = d.status === "pending" ? "" : `<div class="box"><b>${d.status === "approved" ? "Approved" : "Rejected"}</b> on ${esc(String(d.decided || "").slice(0, 10))}.${d.status === "approved" ? ` Live at <a href="https://littlescreen.app/film/${esc(d.slug)}">/film/${esc(d.slug)}</a> within about 10 minutes.` : ""}</div>`;
  const form = d.status === "approved"
    ? `<form method="post"><input type="hidden" name="k" value="${esc(k)}"><div class="btns"><button class="no" name="action" value="withdraw">Withdraw approval</button></div>
       <p class="muted">Withdrawing takes the checked score off the site again; the film falls back to its AI score.</p></form>`
    : d.status === "rejected" ? `<form method="post"><input type="hidden" name="k" value="${esc(k)}"><div class="btns"><button name="action" value="reopen">Put back in the queue</button></div></form>`
    : `<form method="post"><input type="hidden" name="k" value="${esc(k)}">
      <label>Safety (5 = very safe)</label>${scoreSelect("safe", x.toddler_safe_score)}
      <label>Stimulation (1 = calm)</label>${scoreSelect("stim", x.stimulation_score)}
      <label>From age</label>${scoreSelect("age", x.min_age || 3, 2, 6)}
      <label>Note for parents (one sentence)</label><input type="text" name="note" maxlength="240" value="${esc(x.parent_note)}">
      <div class="btns"><button class="go" name="action" value="approve">Approve and publish</button><button class="no" name="action" value="reject">Reject</button></div></form>`;
  return page(f.title, `<p class="muted"><a href="/ops/queue?k=${esc(k)}">Queue</a></p>
<h1>${esc(f.title)} <span class="muted">(${esc(f.year || "?")})</span></h1>
${msg ? `<div class="box">${msg}</div>` : ""}${status}
<p><b>UK rating:</b> ${esc(f.bbfc || "not listed on TMDB")}${f.bbfc_advice ? ` · ${esc(f.bbfc_advice)}` : ""}<br>
<b>Why it's here:</b> ${esc(d.reason)}<br><b>Runtime:</b> ${f.runtime_mins ? `${f.runtime_mins} min` : "unknown"} · ${esc((f.genres || []).join(", "))}</p>
<p>Check first: <a href="${esc(bbfcSearch)}">BBFC rating and advice</a> · <a href="https://www.themoviedb.org/movie/${esc(f.tmdb_id)}">TMDB</a></p>
<div class="box"><b>AI draft</b> (${esc(d.draft.confidence)} confidence${d.draft.unsure_about && d.draft.unsure_about.toLowerCase() !== "nothing" ? `; check: ${esc(d.draft.unsure_about)}` : ""})<br>
Safety ${d.draft.toddler_safe_score}: ${esc(x.safe_reason)}<br>Stimulation ${d.draft.stimulation_score}: ${esc(x.stim_reason)}<br>
${x.scary_moments?.length ? `Scary moments: ${x.scary_moments.map(esc).join("; ")}<br>` : ""}Summary: ${esc(x.summary)}</div>
${form}`);
}

export async function approveDraft(env, d, form, now = new Date()) {
  const safe = Number(form.get("safe")), stim = Number(form.get("stim")), age = Number(form.get("age"));
  if (![safe, stim].every((n) => Number.isInteger(n) && n >= 1 && n <= 5) || !(Number.isInteger(age) && age >= 2 && age <= 6)) return "Scores must be 1 to 5 and age 2 to 6.";
  const note = String(form.get("note") || "").trim().slice(0, 240) || d.draft.parent_note;
  const f = d.facts;
  const aliases = [...new Set([slugify(f.original_title)].filter((a) => a && a !== d.slug))];
  const entry = {
    title: f.title, year: f.year, aliases, tmdb_id: Number(f.tmdb_id),
    bbfc: f.bbfc || undefined, bbfc_advice: f.bbfc_advice || undefined,
    toddler_safe_score: safe, stimulation_score: stim, min_age: age,
    summary: d.draft.summary, safe_reason: d.draft.safe_reason, stim_reason: d.draft.stim_reason,
    scary_moments: d.draft.scary_moments, positive_tags: d.draft.positive_tags, warning_tags: d.draft.warning_tags,
    parent_note: note, reviewed: isoDate(now), approved_via: "ops-queue",
  };
  const all = (await getJson(env.FILM_CACHE, APPROVED_KEY, {})) || {};
  all[d.slug] = JSON.parse(JSON.stringify(entry));
  await putJson(env.FILM_CACHE, APPROVED_KEY, all);
  d.status = "approved"; d.decided = new Date(now).toISOString();
  d.final = { ...d.draft, toddler_safe_score: safe, stimulation_score: stim, min_age: age, parent_note: note };
  await putJson(env.OPS, `draft:${d.id}`, d);
  return null;
}

async function withdraw(env, d) {
  const all = (await getJson(env.FILM_CACHE, APPROVED_KEY, {})) || {};
  delete all[d.slug];
  await putJson(env.FILM_CACHE, APPROVED_KEY, all);
  d.status = "pending"; d.decided = null; delete d.final;
  await putJson(env.OPS, `draft:${d.id}`, d);
}

async function reviewRoute(request, env, id) {
  const url = new URL(request.url);
  const form = request.method === "POST" ? await request.formData() : null;
  const k = form ? String(form.get("k") || "") : url.searchParams.get("k");
  if (!(await linkKeyValid(env, k))) return notFound();
  const d = await getJson(env.OPS, `draft:${id}`);
  if (!d) return notFound();
  if (!form) return draftView(d, k);
  const action = form.get("action");
  let msg = "";
  if (action === "approve" && d.status === "pending") {
    const err = await approveDraft(env, d, form);
    msg = err ? esc(err) : "Approved. It will show on the site within about 10 minutes.";
  } else if (action === "reject" && d.status === "pending") {
    d.status = "rejected"; d.decided = new Date().toISOString();
    await putJson(env.OPS, `draft:${d.id}`, d);
    msg = "Rejected. It won't be drafted again.";
  } else if (action === "withdraw" && d.status === "approved") {
    await withdraw(env, d);
    msg = "Approval withdrawn; it's back in the queue.";
  } else if (action === "reopen" && d.status === "rejected") {
    d.status = "pending"; d.decided = null;
    await putJson(env.OPS, `draft:${d.id}`, d);
    msg = "Back in the queue.";
  }
  return draftView(d, k, msg);
}

async function queueRoute(request, env) {
  const k = new URL(request.url).searchParams.get("k");
  if (!(await linkKeyValid(env, k))) return notFound();
  const drafts = await pendingDrafts(env);
  return page("Queue", `<h1>Films waiting for you</h1>${drafts.length ? `<table><tr><th>Film</th><th>Draft</th><th>Why</th></tr>${drafts.map((d) =>
    `<tr><td><a href="/ops/review/${esc(d.id)}?k=${esc(k)}">${esc(d.facts.title)}</a> (${esc(d.facts.year || "?")}, ${esc(d.facts.bbfc || "?")})</td><td>${d.draft.toddler_safe_score} / ${d.draft.stimulation_score}</td><td>${esc(d.reason)}</td></tr>`).join("")}</table>` : "<p>Nothing waiting.</p>"}`);
}

const fmt = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;

async function timesRoute(request, env, id) {
  if (!/^\d+$/.test(id)) return notFound();
  const url = new URL(request.url);
  const form = request.method === "POST" ? await request.formData() : null;
  const k = form ? String(form.get("k") || "") : url.searchParams.get("k");
  if (!(await linkKeyValid(env, k))) return notFound();
  const key = `${TIMES_PREFIX}${id}`;
  const data = (await getJson(env.FILM_CACHE, key)) || { subs: [] };
  let msg = "";
  if (form && form.get("action") === "remove") {
    const sig = String(form.get("sig") || "");
    const before = data.subs.length;
    data.subs = data.subs.filter((s) => `${s.h}|${s.m}|${s.type || ""}|${s.t}` !== sig);
    if (data.subs.length < before) { await putJson(env.FILM_CACHE, key, data); msg = "Removed."; }
  }
  const quality = await getJson(env.OPS, "quality:last");
  const flagged = (quality?.times?.flagged || []).find((f) => f.tmdb_id === id);
  const odd = new Set((flagged?.odd || []).filter((o) => o.t != null).map((o) => `${o.h}|${o.m}|${o.type || ""}|${o.t}`));
  const rows = data.subs.slice().sort((a, b) => String(a.m).localeCompare(String(b.m)) || a.t - b.t).map((s) => {
    const sig = `${s.h}|${s.m}|${s.type || ""}|${s.t}`;
    return `<tr${odd.has(sig) ? ' style="background:#fde8e8"' : ""}><td>${esc(s.m)}${s.type ? ` (${esc(s.type)})` : ""}</td><td>${fmt(s.t)}</td><td>${esc(s.at || "")}</td><td class="muted">${esc(String(s.h).slice(0, 6))}</td>
<td><form method="post"><input type="hidden" name="k" value="${esc(k)}"><input type="hidden" name="sig" value="${esc(sig)}"><button class="no" name="action" value="remove">Remove</button></form></td></tr>`;
  }).join("");
  return page("Scene times", `<h1>Scene times: ${esc(flagged?.title || `TMDB ${id}`)}</h1>${msg ? `<div class="box">${msg}</div>` : ""}
<p class="muted">Rows in red were flagged by the weekly check${flagged ? `: ${esc(flagged.odd.map((o) => o.why).join("; "))}` : ""}. A time only shows on the site once two parents agree within a minute.</p>
${rows ? `<table><tr><th>Moment</th><th>Time</th><th>Sent</th><th>Sender</th><th></th></tr>${rows}</table>` : "<p>No times sent.</p>"}`);
}

export async function handleOps(request, env) {
  const path = new URL(request.url).pathname;
  if (!["GET", "POST"].includes(request.method)) return notFound();
  if (path === "/ops/queue") return queueRoute(request, env);
  let m = path.match(/^\/ops\/review\/(\d{1,10})$/);
  if (m) return reviewRoute(request, env, m[1]);
  m = path.match(/^\/ops\/times\/(\d{1,10})$/);
  if (m) return timesRoute(request, env, m[1]);
  return notFound();
}

