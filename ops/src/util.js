// Small helpers shared by the ops jobs.

export const DAY_MS = 24 * 60 * 60 * 1000;

export function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Same as slugifyTitle in src/fixed-scores.js: the /film/<slug> form.
export function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const isoDate = (d) => new Date(d).toISOString().slice(0, 10);

export function randomKey(bytes = 18) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function sameString(a, b) {
  a = String(a ?? ""); b = String(b ?? "");
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function getJson(kv, key, fallback = null) {
  try {
    const raw = await kv.get(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}

export const putJson = (kv, key, value, opts) => kv.put(key, JSON.stringify(value), opts);

// Every key under a prefix (KV list pages hold up to 1000).
export async function listKeys(kv, prefix, max = 1000) {
  const out = [];
  let cursor;
  do {
    const page = await kv.list({ prefix, cursor });
    out.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor && out.length < max);
  return out.slice(0, max);
}

// Picks `n` items from `pool`, moving on by `n` each week so every item gets a turn.
export function rotate(pool, weekIndex, n) {
  if (!pool.length) return [];
  const start = (weekIndex * n) % pool.length;
  const out = [];
  for (let i = 0; i < Math.min(n, pool.length); i++) out.push(pool[(start + i) % pool.length]);
  return out;
}

export const weekIndex = (now) => Math.floor(new Date(now).getTime() / (7 * DAY_MS));

export async function sendEmail(env, { subject, text, html }) {
  if (!env.OPS_EMAIL || !env.OPS_TO) {
    console.warn("[ops] no OPS_EMAIL binding or OPS_TO secret; not sending:", subject);
    return false;
  }
  await env.OPS_EMAIL.send({
    from: { email: env.OPS_FROM || "ops@littlescreen.app", name: "Little Screen ops" },
    to: env.OPS_TO,
    subject, text, html,
  });
  return true;
}
