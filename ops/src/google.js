// ─────────────────────────────────────────────────────────────────────────────
// Visitor and Google search numbers for the weekly report, read straight from
// Google's free APIs with a read-only service account.
//
//   GOOGLE_SA_KEY    secret: the service account's JSON key file, whole
//   GA4_PROPERTY_ID  var: Google Analytics property
//   GSC_SITE         var: Search Console property, e.g. sc-domain:example.com
//
// Each source fails on its own: { error } is shown in the email and the rest
// of the report still goes out. null means the key isn't set up yet.
// ─────────────────────────────────────────────────────────────────────────────

import { DAY_MS, isoDate } from "./util.js";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPES = "https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly";

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlText = (s) => b64url(new TextEncoder().encode(s));
const addDays = (date, n) => isoDate(Date.parse(date) + n * DAY_MS);

async function postJson(url, token, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `Google returned ${res.status}`);
  return data;
}

export async function googleToken(rawKey, now = Date.now()) {
  let key;
  // The parser's own message can quote the key, so it is never passed on.
  try { key = JSON.parse(rawKey); } catch { throw new Error("GOOGLE_SA_KEY is not valid JSON"); }
  if (!key?.client_email || !key?.private_key) throw new Error("GOOGLE_SA_KEY is not a service account key");
  const der = Uint8Array.from(atob(key.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const signer = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const iat = Math.floor(new Date(now).getTime() / 1000);
  const unsigned = `${b64urlText(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64urlText(JSON.stringify({ iss: key.client_email, scope: SCOPES, aud: TOKEN_URL, iat, exp: iat + 3600 }))}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", signer, new TextEncoder().encode(unsigned));
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(sig)}` }).toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`Google sign-in failed: ${data.error_description || data.error || res.status}`);
  return data.access_token;
}

// Last 7 full days against the 7 before. Totals have their own query: source,
// page and country rows overlap, so they must not be added up.
async function analytics(env, token, now) {
  const to = isoDate(new Date(now).getTime() - DAY_MS), from = addDays(to, -6);
  const week = { startDate: from, endDate: to, name: "week" };
  const before = { startDate: addDays(from, -7), endDate: addDays(from, -1), name: "before" };
  const host = { filter: { fieldName: "hostName", stringFilter: { value: new URL(env.SITE || "https://littlescreen.app").hostname } } };
  const top = (dimension, metric, limit) => ({
    dateRanges: [week], dimensions: [{ name: dimension }], metrics: [{ name: metric }], dimensionFilter: host,
    orderBys: [{ metric: { metricName: metric }, desc: true }], limit,
  });
  const data = await postJson(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(env.GA4_PROPERTY_ID)}:batchRunReports`, token, {
    requests: [
      { dateRanges: [week, before], metrics: [{ name: "sessions" }, { name: "activeUsers" }, { name: "screenPageViews" }], dimensionFilter: host },
      { dateRanges: [week, before], metrics: [{ name: "eventCount" }], dimensionFilter: { andGroup: { expressions: [host, { filter: { fieldName: "eventName", stringFilter: { value: "search_film" } } }] } } },
      top("sessionSource", "sessions", 5),
      top("pagePath", "screenPageViews", 5),
      top("country", "activeUsers", 3),
    ],
  });
  const [totals, searches, sources, pages, countries] = data.reports || [];
  // With two date ranges Google adds the range's name as the last dimension;
  // a range with no data has no row.
  const range = (report, name) => {
    const row = (report?.rows || []).find((x) => x.dimensionValues?.at(-1)?.value === name);
    return (i) => Number(row?.metricValues?.[i]?.value) || 0;
  };
  const side = (name) => {
    const t = range(totals, name), s = range(searches, name);
    return { visits: t(0), visitors: t(1), views: t(2), searches: s(0) };
  };
  const list = (report) => (report?.rows || []).map((x) => ({ name: x.dimensionValues[0].value, n: Number(x.metricValues[0].value) || 0 }));
  return { from, to, week: side("week"), before: side("before"), sources: list(sources), pages: list(pages), countries: list(countries) };
}

// Search Console runs a few days behind, so the week ends on its newest day.
async function searchConsole(env, token, now) {
  const today = isoDate(now);
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(env.GSC_SITE)}/searchAnalytics/query`;
  const { rows = [] } = await postJson(url, token, { startDate: addDays(today, -21), endDate: today, dimensions: ["date"] });
  if (!rows.length) return { empty: true };
  const to = rows.map((r) => r.keys[0]).sort().at(-1), from = addDays(to, -6);
  const sum = (a, b) => {
    const days = rows.filter((r) => r.keys[0] >= a && r.keys[0] <= b);
    const impressions = days.reduce((n, r) => n + r.impressions, 0);
    return {
      impressions, clicks: days.reduce((n, r) => n + r.clicks, 0),
      position: impressions ? days.reduce((n, r) => n + r.position * r.impressions, 0) / impressions : null,
    };
  };
  return { from, to, week: sum(from, to), before: sum(addDays(from, -7), addDays(from, -1)) };
}

export async function googleTraffic(env, now = new Date()) {
  if (!env.GOOGLE_SA_KEY) return null;
  const failed = (err) => ({ error: String(err?.message || err) });
  let token;
  try { token = await googleToken(env.GOOGLE_SA_KEY); } catch (err) { return { analytics: failed(err), search: failed(err) }; }
  const [a, s] = await Promise.all([analytics(env, token, now).catch(failed), searchConsole(env, token, now).catch(failed)]);
  return { analytics: a, search: s };
}
