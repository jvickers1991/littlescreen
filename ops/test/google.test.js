import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, createVerify } from "node:crypto";
import { googleTraffic } from "../src/google.js";
import { buildReport } from "../src/report.js";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const env = (extra = {}) => ({ GOOGLE_SA_KEY: JSON.stringify({ client_email: "report@x.iam.gserviceaccount.com", private_key: privateKey }), GA4_PROPERTY_ID: "532", GSC_SITE: "sc-domain:littlescreen.app", SITE: "https://littlescreen.app", ...extra });
const NOW = new Date("2027-01-18T07:30:00Z"); // a Monday
const row = (dims, ...m) => ({ dimensionValues: dims.map((value) => ({ value })), metricValues: m.map((v) => ({ value: String(v) })) });
const report = (google) => buildReport({ now: NOW.toISOString(), drafts: [], quality: null, google }, { site: "https://littlescreen.app", linkKey: "k" });

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
function mockGoogle(over = {}) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const kind = url.includes("oauth2") ? "token" : url.includes("analyticsdata") ? "ga" : "gsc";
    if (over[kind]) return over[kind]();
    if (kind === "token") return Response.json({ access_token: "tok" });
    if (kind === "ga") return Response.json({ reports: [
      { rows: [row(["before"], 141, 129, 308), row(["week"], 300, 250, 700)] },
      { rows: [row(["week"], 40)] }, // no searches the week before: Google sends no row
      { rows: [row(["google"], 220), row(["(direct)"], 60)] },
      { rows: [row(["/"], 90), row(["/films"], 50)] },
      { rows: [row(["United States"], 100)] },
    ] });
    const rows = [];
    for (let d = 2; d <= 15; d++) rows.push({ keys: [`2027-01-${String(d).padStart(2, "0")}`], impressions: d <= 8 ? 100 : 300, clicks: d <= 8 ? 1 : 2, position: d <= 8 ? 9 : 7 });
    return Response.json({ rows });
  };
  return calls;
}

test("signs in with a valid signed request and reads both sources", async () => {
  const calls = mockGoogle();
  const r = await googleTraffic(env(), NOW);
  const jwt = new URLSearchParams(calls[0].init.body).get("assertion").split(".");
  assert.ok(createVerify("RSA-SHA256").update(`${jwt[0]}.${jwt[1]}`).verify(publicKey, jwt[2], "base64url"));
  assert.match(JSON.parse(Buffer.from(jwt[1], "base64url")).scope, /analytics\.readonly .*webmasters\.readonly/);

  const ga = JSON.parse(calls.find((c) => c.url.includes("analyticsdata")).init.body).requests;
  assert.ok(ga.length <= 5); // batchRunReports limit
  assert.deepEqual(ga[0].dateRanges, [{ startDate: "2027-01-11", endDate: "2027-01-17", name: "week" }, { startDate: "2027-01-04", endDate: "2027-01-10", name: "before" }]);
  assert.deepEqual(r.analytics.week, { visits: 300, visitors: 250, views: 700, searches: 40 });
  assert.deepEqual(r.analytics.before, { visits: 141, visitors: 129, views: 308, searches: 0 });
  assert.ok(calls.some((c) => c.url.includes("/sites/sc-domain%3Alittlescreen.app/")));
  assert.equal(r.search.from, "2027-01-09");
  assert.equal(r.search.to, "2027-01-15");
  assert.deepEqual(r.search.week, { impressions: 2100, clicks: 14, position: 7 });
  assert.deepEqual(r.search.before, { impressions: 700, clicks: 7, position: 9 });

  const out = report(r);
  assert.match(out.subject, /300 visits/);
  assert.match(out.text, /Visits: 300 \(week before: 141\)/);
  assert.match(out.text, /Visits came from: google 220, \(direct\) 60\./);
  assert.match(out.text, /shown 2100 \(week before: 700\), clicks 14 \(week before: 7\), average position 7\.0 \(week before: 9\.0\)/);
});

test("no key: nothing is called and the email says so", async () => {
  const calls = mockGoogle();
  const r = await googleTraffic(env({ GOOGLE_SA_KEY: undefined }), NOW);
  assert.equal(r, null);
  assert.equal(calls.length, 0);
  assert.match(report(r).text, /once GOOGLE_SA_KEY is set/);
});

test("one source failing leaves the other, and a bad key never leaks", async () => {
  mockGoogle({ gsc: () => Response.json({ error: { message: "User does not have sufficient permission" } }, { status: 403 }) });
  const out = report(await googleTraffic(env(), NOW));
  assert.match(out.text, /Visits: 300/);
  assert.match(out.text, /Search Console unavailable: User does not have sufficient permission/);

  const bad = report(await googleTraffic(env({ GOOGLE_SA_KEY: "SECRETTEXT" }), NOW));
  assert.match(bad.text, /Google Analytics unavailable: GOOGLE_SA_KEY is not valid JSON/);
  assert.doesNotMatch(bad.text, /SECRETTEXT/);
  assert.doesNotMatch(bad.subject, /visits/);
});
