// ─────────────────────────────────────────────────────────────────────────────
// IndexNow: tell Bing, Yandex, Seznam, Naver and the other IndexNow engines
// when pages are added or change. Google does not use IndexNow; it reads the
// sitemap submitted in Search Console instead.
//
// Daily: read /sitemap.xml, compare with what was last sent (KV), and submit
// only new URLs or ones whose <lastmod> changed. The key file must be live at
// https://littlescreen.app/<key>.txt (public/<key>.txt in the main site).
// ─────────────────────────────────────────────────────────────────────────────

const ENDPOINT = "https://api.indexnow.org/indexnow";
const SEEN_KEY = "indexnow:seen";
export const LAST_KEY = "indexnow:last";
const MAX_URLS = 10000; // protocol limit per request

export function parseSitemap(xml) {
  const out = {};
  for (const m of String(xml).matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = m[1].match(/<loc>\s*([^<\s]+)\s*<\/loc>/)?.[1];
    const lastmod = m[1].match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/)?.[1] || "";
    if (loc) out[loc] = lastmod;
  }
  return out;
}

export function changedUrls(current, seen) {
  return Object.keys(current).filter((u) => !(u in seen) || seen[u] !== current[u]);
}

export async function runIndexNow(env, siteFetch, fetchImpl = fetch) {
  const site = env.SITE;
  const host = new URL(site).host;
  const key = env.INDEXNOW_KEY;
  const keyLocation = `${site}/${key}.txt`;
  const at = new Date().toISOString();
  const save = async (summary) => { await env.PROMO.put(LAST_KEY, JSON.stringify(summary)); return summary; };

  // 1. The key file must be live, or every submission is rejected with 403.
  const keyRes = await siteFetch(keyLocation);
  const keyBody = keyRes.ok ? (await keyRes.text()).trim() : "";
  if (keyBody !== key) {
    return save({ at, submitted: 0, total: 0, error: `key file not live at ${keyLocation} (HTTP ${keyRes.status}); deploy the main site first` });
  }

  // 2. What's in the sitemap now vs. what was sent before.
  const smRes = await siteFetch(`${site}/sitemap.xml`);
  if (!smRes.ok) return save({ at, submitted: 0, total: 0, error: `sitemap HTTP ${smRes.status}` });
  const current = parseSitemap(await smRes.text());
  const total = Object.keys(current).length;
  if (total === 0) return save({ at, submitted: 0, total, error: "sitemap had no URLs" });

  let seen = {};
  try { seen = JSON.parse((await env.PROMO.get(SEEN_KEY)) || "{}"); } catch {}
  const urlList = changedUrls(current, seen).filter((u) => new URL(u).host === host).slice(0, MAX_URLS);
  if (urlList.length === 0) return save({ at, submitted: 0, total });

  // 3. Submit. 200 = accepted, 202 = accepted, key check pending.
  const res = await fetchImpl(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key, keyLocation, urlList }),
  });
  if (res.status !== 200 && res.status !== 202) {
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    return save({ at, submitted: 0, total, error: `IndexNow HTTP ${res.status} ${detail}`.trim() });
  }

  for (const u of urlList) seen[u] = current[u];
  await env.PROMO.put(SEEN_KEY, JSON.stringify(seen));
  return save({ at, submitted: urlList.length, total, status: res.status, sample: urlList.slice(0, 5) });
}
