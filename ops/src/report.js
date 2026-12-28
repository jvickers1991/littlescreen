// ─────────────────────────────────────────────────────────────────────────────
// Weekly report (Mondays 07:30 UTC): one email with what needs James, then
// how the site is doing.
//
//   Needs you    drafts waiting for approval (each with a review link) and
//                any quality problems
//   Traffic      visits, visitors and Google search numbers against the week
//                before (src/google.js, if GOOGLE_SA_KEY is set), and the
//                site's own count of searches
//   Free limits  Gemini calls per day (counted by the main Worker), and, if a
//                read-only Cloudflare API token is set (CF_API_TOKEN), Worker
//                requests and KV operations per day against the free plan
//   Tips         Buy Me a Coffee supporters this week, if BMC_TOKEN is set
// ─────────────────────────────────────────────────────────────────────────────

import { pendingDrafts } from "./content.js";
import { googleTraffic } from "./google.js";
import { DAY_MS, esc, getJson, putJson, isoDate, randomKey, sendEmail } from "./util.js";

// Cloudflare Workers Free plan, per day (developers.cloudflare.com/workers/platform/limits,
// /kv/platform/limits). Checked 2026-12-21.
export const FREE_LIMITS = { requests: 100000, kvRead: 100000, kvWrite: 1000, kvDelete: 1000, kvList: 1000 };
export const LINK_TTL_S = 14 * 24 * 60 * 60;

export async function newLinkKey(env) {
  const k = randomKey();
  await env.OPS.put(`link:${k}`, "1", { expirationTtl: LINK_TTL_S });
  return k;
}

async function cloudflareUsage(env, now) {
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) return null;
  const to = isoDate(new Date(now).getTime() - DAY_MS), from = isoDate(new Date(now).getTime() - 7 * DAY_MS);
  const query = `query($a:String!,$from:Date!,$to:Date!){viewer{accounts(filter:{accountTag:$a}){
    workersInvocationsAdaptive(limit:2000,filter:{date_geq:$from,date_leq:$to}){sum{requests errors}dimensions{date scriptName}}
    kvOperationsAdaptiveGroups(limit:2000,filter:{date_geq:$from,date_leq:$to}){sum{requests}dimensions{date actionType}}
  }}}`;
  try {
    const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.CF_API_TOKEN}` },
      body: JSON.stringify({ query, variables: { a: env.CF_ACCOUNT_ID, from, to } }),
    });
    const body = await res.json();
    if (body.errors?.length) return { error: body.errors[0].message };
    const acct = body.data?.viewer?.accounts?.[0] || {};
    const days = {};
    const day = (d) => (days[d] ||= { date: d, requests: 0, errors: 0, kvRead: 0, kvWrite: 0, kvDelete: 0, kvList: 0, byScript: {} });
    for (const r of acct.workersInvocationsAdaptive || []) {
      const d = day(r.dimensions.date);
      d.requests += r.sum.requests; d.errors += r.sum.errors;
      d.byScript[r.dimensions.scriptName] = (d.byScript[r.dimensions.scriptName] || 0) + r.sum.requests;
    }
    const kvKey = { read: "kvRead", write: "kvWrite", delete: "kvDelete", list: "kvList" };
    for (const r of acct.kvOperationsAdaptiveGroups || []) {
      const k = kvKey[r.dimensions.actionType];
      if (k) day(r.dimensions.date)[k] += r.sum.requests;
    }
    return { days: Object.values(days).sort((a, b) => a.date.localeCompare(b.date)) };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
}

async function coffeeTips(env, now) {
  if (!env.BMC_TOKEN) return null;
  try {
    const res = await fetch("https://developers.buymeacoffee.com/api/v1/supporters", { headers: { Authorization: `Bearer ${env.BMC_TOKEN}` } });
    if (!res.ok) return { error: `Buy Me a Coffee API returned ${res.status}` };
    const body = await res.json();
    const since = new Date(now).getTime() - 7 * DAY_MS;
    const week = (body.data || []).filter((s) => new Date((s.support_created_on || "").replace(" ", "T") + "Z").getTime() >= since);
    const amount = week.reduce((n, s) => n + (Number(s.support_coffees) || 0) * (Number(s.support_coffee_price) || 0), 0);
    return { supporters: week.length, amount, currency: week[0]?.support_currency || "GBP", allTime: body.total ?? null };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
}

export async function gatherReport(env, now = new Date()) {
  const [drafts, quality, searches, content, geminiDays, cf, tips, health, google] = await Promise.all([
    pendingDrafts(env),
    getJson(env.OPS, "quality:last"),
    getJson(env.OPS, "searches:week"),
    getJson(env.OPS, "content:last"),
    env.BRIDGE.geminiUsage(7).catch(() => null),
    cloudflareUsage(env, now),
    coffeeTips(env, now),
    getJson(env.VISITS, "health:last"),
    googleTraffic(env, now),
  ]);
  const stale = (r) => !r || new Date(now).getTime() - new Date(r.at).getTime() > 2 * DAY_MS;
  return {
    now: new Date(now).toISOString(), drafts, health,
    quality: stale(quality) ? null : quality,
    searches: stale(searches) ? null : searches,
    content: stale(content) ? null : content,
    gemini: geminiDays, cf, tips, google,
  };
}

const pct = (n, of) => `${Math.round((n / of) * 1000) / 10}%`;

export function buildReport(r, { site, linkKey, geminiLimit }) {
  const review = (d) => `${site}/ops/review/${encodeURIComponent(d.id)}?k=${linkKey}`;
  const problems = r.quality?.problems || [];
  const oddTimes = (r.quality?.times?.flagged || []).filter((f) => f.odd.some((o) => o.isNew));
  const geminiPeak = r.gemini ? Math.max(0, ...r.gemini.map((d) => d.calls)) : null;
  const geminiWeek = r.gemini ? r.gemini.reduce((n, d) => n + d.calls, 0) : null;
  const cfDays = r.cf?.days || [];
  const peak = (k) => cfDays.length ? Math.max(...cfDays.map((d) => d[k])) : null;

  const bits = [];
  if (r.drafts.length) bits.push(`${r.drafts.length} film${r.drafts.length === 1 ? "" : "s"} to approve`);
  bits.push(r.quality ? (problems.length ? `${problems.length} problem${problems.length === 1 ? "" : "s"}` : "no problems") : "quality check didn't run");
  const ga = r.google?.analytics;
  if (ga?.week) bits.push(`${ga.week.visits} visits`);
  const subject = `Little Screen weekly: ${bits.join(" · ")}`;

  const T = [], H = [];
  const h2 = (t) => { T.push("", t.toUpperCase(), ""); H.push(`<h2 style="font-size:16px;margin:24px 0 8px">${esc(t)}</h2>`); };
  const p = (t, html) => { T.push(t); H.push(`<p style="margin:4px 0">${html ?? esc(t)}</p>`); };
  const ul = (items) => { for (const [t] of items) T.push(`- ${t}`); H.push(`<ul style="margin:4px 0;padding-left:20px">${items.map(([t, html]) => `<li style="margin:3px 0">${html ?? esc(t)}</li>`).join("")}</ul>`); };

  h2("Needs you");
  if (!r.drafts.length && !problems.length && !oddTimes.length) p("Nothing this week.");
  if (r.drafts.length) {
    p(`Films drafted for checking. Nothing goes live until you approve it, and you can change the scores first. Links work for 14 days.`);
    ul(r.drafts.map((d) => {
      const t = `${d.facts.title} (${d.facts.year || "?"}, ${d.facts.bbfc || "no UK rating"}): draft safety ${d.draft.toddler_safe_score}, stimulation ${d.draft.stimulation_score}, ${d.draft.confidence} confidence. ${d.reason}.`;
      return [`${t} Review: ${review(d)}`, `<a href="${esc(review(d))}"><b>${esc(d.facts.title)}</b></a> (${esc(d.facts.year || "?")}, ${esc(d.facts.bbfc || "no UK rating")}): draft safety ${d.draft.toddler_safe_score}, stimulation ${d.draft.stimulation_score}, ${esc(d.draft.confidence)} confidence. <span style="color:#666">${esc(d.reason)}.</span>`];
    }));
  }
  if (problems.length) {
    p("Quality problems (what parents see disagrees with the data):");
    ul(problems.map((x) => [`${x.slug ? x.slug + ": " : ""}${x.msg}`, `${x.slug ? `<a href="${esc(site)}/film/${esc(x.slug)}">${esc(x.slug)}</a>: ` : ""}${esc(x.msg)}`]));
  }
  if (oddTimes.length) {
    p("Scene times from parents that look wrong (they only show once two parents agree, so these are not live unless matched):");
    ul(oddTimes.flatMap((f) => f.odd.filter((o) => o.isNew).map((o) => {
      const link = `${site}/ops/times/${encodeURIComponent(f.tmdb_id)}?k=${linkKey}`;
      const t = `${f.title}: ${o.m}${o.t != null ? ` at ${Math.floor(o.t / 60)}:${String(o.t % 60).padStart(2, "0")}` : ""}, ${o.why}.`;
      return [`${t} Review or remove: ${link}`, `${esc(t)} <a href="${esc(link)}">Review or remove</a>`];
    })));
  }

  h2("Quality");
  if (!r.quality) p("The quality check didn't run this week. Check the littlescreen-ops Worker's logs in Cloudflare.");
  else {
    const c = r.quality.counts;
    p(`${c.checked} checked films (${c.approved} approved from the queue), ${c.aiRecords} AI-scored records, ${c.pagesChecked} pages checked. ${problems.length ? `${problems.length} problem${problems.length === 1 ? "" : "s"} listed above.` : "Everything agrees."}`);
    for (const n of r.quality.notes.slice(0, 6)) p(`Note: ${n.slug ? n.slug + ": " : ""}${n.msg}`);
    const tm = r.quality.times;
    if (tm && !tm.error) p(`Scene times: ${tm.recent} sent by parents this week, ${tm.total} in all across ${tm.films} film${tm.films === 1 ? "" : "s"}.${tm.busySenders?.length ? ` ${tm.busySenders.length} sender${tm.busySenders.length === 1 ? "" : "s"} sent more than 8 this week, which may be spam.` : ""}`);
  }
  if (r.health) p(`Daily health check: ${r.health.ok ? "passing" : "FAILING"} (last run ${String(r.health.at || "").slice(0, 16).replace("T", " ")} UTC).`);

  h2("Traffic");
  const than = (now, before, digits = 0) => `${now.toFixed(digits)} (week before: ${before.toFixed(digits)})`;
  const names = (list) => list.map((x) => `${x.name} ${x.n}`).join(", ");
  if (!r.google) p("Visitor numbers are in Google Analytics. They will show here once GOOGLE_SA_KEY is set.");
  else {
    if (ga.error) p(`Google Analytics unavailable: ${ga.error}`);
    else {
      p(`${ga.from} to ${ga.to}, from Google Analytics:`);
      ul([
        [`Visits: ${than(ga.week.visits, ga.before.visits)}`],
        [`Visitors: ${than(ga.week.visitors, ga.before.visitors)}`],
        [`Page views: ${than(ga.week.views, ga.before.views)}`],
        [`Film searches: ${than(ga.week.searches, ga.before.searches)}`],
      ]);
      if (ga.sources.length) p(`Visits came from: ${names(ga.sources)}.`);
      if (ga.pages.length) p(`Most viewed pages: ${names(ga.pages)}.`);
      if (ga.countries.length) p(`Visitors by country: ${names(ga.countries)}.`);
    }
    const gs = r.google.search;
    if (gs.error) p(`Search Console unavailable: ${gs.error}`);
    else if (gs.empty) p("Search Console has no data for the last three weeks.");
    else p(`Google search, ${gs.from} to ${gs.to} (it runs a few days behind): shown ${than(gs.week.impressions, gs.before.impressions)}, clicks ${than(gs.week.clicks, gs.before.clicks)}${gs.week.position ? `, average position ${gs.week.position.toFixed(1)}${gs.before.position ? ` (week before: ${gs.before.position.toFixed(1)})` : ""}` : ""}.`);
  }
  if (r.searches?.top?.length) {
    const top = r.searches.top.filter((s) => s.week == null || s.week > 0).slice(0, 10);
    if (r.searches.total_week != null) p(`${r.searches.total_week} searches this week.`);
    if (top.length) {
      p(r.searches.since ? "Most searched this week:" : "Most searched since launch (weekly numbers start next Monday):");
      ul(top.map((s) => [`${s.title}: ${s.week ?? s.total}`]));
    }
  }

  h2("Free limits");
  if (r.gemini) {
    p(`Gemini: ${geminiWeek} calls this week, busiest day ${geminiPeak}${geminiLimit ? ` of ${geminiLimit} allowed (${pct(geminiPeak, geminiLimit)})` : ""}.${geminiLimit ? "" : " Your daily free limit is shown in Google AI Studio under Usage."}`);
  } else p("Gemini usage unavailable.");
  if (r.cf?.error) p(`Cloudflare usage unavailable: ${r.cf.error}`);
  else if (cfDays.length) {
    p(`Cloudflare (busiest day this week vs the free plan): Worker requests ${peak("requests")} of ${FREE_LIMITS.requests} (${pct(peak("requests"), FREE_LIMITS.requests)}), KV reads ${peak("kvRead")} (${pct(peak("kvRead"), FREE_LIMITS.kvRead)}), KV writes ${peak("kvWrite")} of ${FREE_LIMITS.kvWrite} (${pct(peak("kvWrite"), FREE_LIMITS.kvWrite)}), KV lists ${peak("kvList")} of ${FREE_LIMITS.kvList}.`);
    const warn = ["requests", "kvRead", "kvWrite", "kvDelete", "kvList"].filter((k) => peak(k) > FREE_LIMITS[k] * 0.7);
    if (warn.length) p(`Warning: over 70% of the free limit on ${warn.join(", ")}.`);
  } else if (!r.cf) p("Cloudflare usage: not set up (needs a read-only API token).");

  if (r.tips) {
    h2("Tips");
    p(r.tips.error ? `Buy Me a Coffee: ${r.tips.error}` : `Buy Me a Coffee: ${r.tips.supporters} supporter${r.tips.supporters === 1 ? "" : "s"} this week, ${r.tips.currency} ${r.tips.amount.toFixed(2)}.`);
  }

  const text = T.join("\n").trim() + "\n";
  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.45;color:#222;max-width:640px;margin:0 auto;padding:16px">
<h1 style="font-size:20px;margin:0 0 4px">Little Screen weekly</h1><p style="color:#666;margin:0">${esc(isoDate(r.now))}</p>${H.join("\n")}
<p style="color:#888;font-size:12px;margin-top:28px">Sent by the littlescreen-ops Worker every Monday.</p></body></html>`;
  return { subject, text, html };
}

export async function runReport(env, now = new Date(), { send = true } = {}) {
  const r = await gatherReport(env, now);
  const linkKey = await newLinkKey(env);
  const out = buildReport(r, { site: env.SITE || "https://littlescreen.app", linkKey, geminiLimit: Number(env.GEMINI_DAILY_LIMIT) || null });
  if (!send) return out;
  const sent = await sendEmail(env, out);
  await putJson(env.OPS, "report:last", { at: new Date(now).toISOString(), subject: out.subject, sent });
  return { sent, subject: out.subject };
}
