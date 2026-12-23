// ─────────────────────────────────────────────────────────────────────────────
// Quick-tap parent answers on film and TV pages: child's age, whether they got
// scared (and at what), how they were afterwards, and whether to watch again.
//
// Fixed choices only, so there is nothing to moderate. Results show beside our
// scores and never change them, and only once TAPS_MIN parents have answered.
//
// Storage (REVIEWS KV, one key per title, no expiry):
//   taps:film:<tmdb_id> / taps:tv:<slug>
//   { ages: { "<age>": { n, scared:{}, why:{}, after:{}, again:{} } }, seen: [{ h, d }] }
//
// Only running totals are kept, never one parent's set of answers. `seen` is a
// separate list of salted IP hashes (different for every title) that stops the
// same connection answering twice. It holds nothing about the answers and is
// dropped after SEEN_DAYS.
// ─────────────────────────────────────────────────────────────────────────────

import { cachedJson, storeCached } from "./edge-cache.js";

export const TAPS_MIN = 5;      // parents needed before any figure shows
const SEEN_DAYS = 30;
const SEEN_MAX = 1000;
const CACHE_SECS = 3600;        // page views read KV at most hourly per location

// `of` completes "parents of …".
export const AGES = {
  u2:  { label: "Under 2", of: "under-2s" },
  "2": { label: "2",  of: "2-year-olds" },
  "3": { label: "3",  of: "3-year-olds" },
  "4": { label: "4",  of: "4-year-olds" },
  "5": { label: "5",  of: "5-year-olds" },
  "6": { label: "6+", of: "children aged 6 and over" },
};
// Listed out because objects put number-like keys first.
const AGE_ORDER = ["u2", "2", "3", "4", "5", "6"];
export const SCARED = { no: "Not at all", little: "A little", lot: "Yes, a lot" };
export const WHY = {
  villain:  "A baddie",
  loud:     "Loud noises",
  danger:   "Danger",
  sad:      "A sad moment",
  lost:     "Being lost",
  dark:     "The dark",
  other:    "Something else",
};
export const AFTER = { calm: "Calm", same: "Their usual self", wired: "Wired" };
export const AGAIN = { yes: "Yes", no: "No" };

const has = (o, k) => typeof k === "string" && Object.hasOwn(o, k);

// Request body → clean answers, or null if anything isn't on the lists.
// Age and "did they get scared" are required; the rest can be skipped.
export function cleanAnswers(b) {
  if (!b || !has(AGES, b.age) || !has(SCARED, b.scared)) return null;
  if (b.after && !has(AFTER, b.after)) return null;
  if (b.again && !has(AGAIN, b.again)) return null;
  const why = b.why === undefined ? [] : b.why;
  if (!Array.isArray(why) || why.length > Object.keys(WHY).length || !why.every((w) => has(WHY, w))) return null;
  return {
    age: b.age, scared: b.scared,
    why: b.scared === "no" ? [] : [...new Set(why)],
    after: b.after || null, again: b.again || null,
  };
}

const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };

export function addAnswers(ages, a) {
  const next = structuredClone(ages || {});
  const row = (next[a.age] ||= { n: 0, scared: {}, why: {}, after: {}, again: {} });
  row.n += 1;
  bump(row.scared, a.scared);
  a.why.forEach((w) => bump(row.why, w));
  if (a.after) bump(row.after, a.after);
  if (a.again) bump(row.again, a.again);
  return next;
}

// Totals → what the page may show, or null below TAPS_MIN. Each figure needs
// TAPS_MIN answers of its own, so one family's answer is never singled out.
export function tapsView(ages) {
  const rows = AGE_ORDER.filter((k) => ages?.[k]?.n).map((k) => [k, ages[k]]);
  const total = rows.reduce((t, [, r]) => t + r.n, 0);
  if (total < TAPS_MIN) return null;
  const sum = (field) => {
    const out = {};
    for (const [, r] of rows) for (const [k, n] of Object.entries(r[field] || {})) out[k] = (out[k] || 0) + n;
    return out;
  };
  const count = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const after = sum("after"), again = sum("again"), why = sum("why");
  const afterN = count(after), againN = count(again);
  return {
    total,
    scared: sum("scared"),
    byAge: rows.filter(([, r]) => r.n >= TAPS_MIN).map(([age, r]) => ({ age, n: r.n, scared: r.scared })),
    // A cause needs two parents, so a one-off doesn't read as a pattern.
    why: Object.entries(why).filter(([k, n]) => n >= 2 && k !== "other" && has(WHY, k)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => ({ key: k, n })),
    after: afterN >= TAPS_MIN ? { ...after, n: afterN } : null,
    again: againN >= TAPS_MIN ? { ...again, n: againN } : null,
  };
}

// ── Storage ──────────────────────────────────────────────────────────────────

export const tapsKey = (kind, id) => `taps:${kind}:${id}`;

// Totals for a page view (cached). Null when KV can't be read.
export async function readTaps(env, kind, id) {
  try {
    return await cachedJson(tapsKey(kind, id), CACHE_SECS, async () => {
      const raw = await env.REVIEWS.get(tapsKey(kind, id));
      return raw ? JSON.parse(raw).ages || {} : {};
    });
  } catch { return null; }
}

async function hashConnection(env, ip, key) {
  // One home connection is a whole IPv6 /64, so only its prefix counts.
  const net = ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${key}|${net}|${env.TURNSTILE_SECRET_KEY || "littlescreen"}`));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Returns false if this connection has already answered for this title. A
// failed KV read throws, so existing totals are never overwritten by mistake.
export async function saveTaps(env, kind, id, answers, ip, now = Date.now()) {
  const key = tapsKey(kind, id);
  const raw = await env.REVIEWS.get(key);
  const rec = raw ? JSON.parse(raw) : {};
  const today = Math.floor(now / 86400000);
  const seen = (rec.seen || []).filter((s) => today - s.d < SEEN_DAYS);
  const h = await hashConnection(env, ip, key);
  if (seen.some((s) => s.h === h)) return false;
  seen.push({ h, d: today });
  const ages = addAnswers(rec.ages, answers);
  await env.REVIEWS.put(key, JSON.stringify({ ages, seen: seen.slice(-SEEN_MAX) }));
  await storeCached(key, CACHE_SECS, ages);
  return true;
}

export async function clearTaps(env, kind, id) {
  await env.REVIEWS.delete(tapsKey(kind, id));
  await storeCached(tapsKey(kind, id), CACHE_SECS, {});
}

// ── /api/parent-taps ─────────────────────────────────────────────────────────
// POST { kind: "film"|"tv", slug, age, scared, why[], after, again, turnstileToken }
// DELETE ?kind=&slug= with the admin Bearer key clears a title (for abuse).
// `findId(kind, slug)` returns the storage id, or null for an unknown title.
export async function handleParentTaps(req, env, { jsonResponse, checkRateLimit, getClientIP, verifyTurnstile, isAdmin, findId }) {
  const fail = (status, error) => jsonResponse({ error }, req, { status });
  const cleanKind = (v) => (v === "film" || v === "tv" ? v : null);
  const cleanSlug = (v) => String(v || "").toLowerCase().slice(0, 80);
  try {
    if (req.method === "DELETE") {
      if (!isAdmin(req, env)) return fail(401, "Unauthorised");
      const q = new URL(req.url).searchParams;
      const kind = cleanKind(q.get("kind"));
      const id = kind && await findId(kind, cleanSlug(q.get("slug")));
      if (!id) return fail(404, "Title not found");
      await clearTaps(env, kind, id);
      return jsonResponse({ ok: true }, req);
    }
    if (req.method !== "POST") return fail(405, "Method not allowed");
    const body = await req.json().catch(() => null);
    const answers = cleanAnswers(body);
    const kind = cleanKind(body?.kind);
    if (!answers || !kind) return fail(400, "Please choose an age and say whether they got scared.");
    // Turnstile comes before anything that touches KV: bots can't use up the
    // free plan's daily reads and writes.
    if (!(await verifyTurnstile(env, req, body.turnstileToken))) return fail(403, "Please complete the check and try again.");
    if (!(await checkRateLimit(env, req, "taps"))) return fail(429, "Too many answers sent. Please wait a few minutes.");
    const id = await findId(kind, cleanSlug(body.slug));
    if (!id) return fail(404, "Title not found");
    if (!(await saveTaps(env, kind, id, answers, getClientIP(req)))) return fail(409, "Already answered");
    return jsonResponse({ success: true }, req);
  } catch (err) {
    console.error("[parent-taps]", err?.message || err);
    return fail(500, "Internal server error");
  }
}

// ── Page sections ────────────────────────────────────────────────────────────

const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const notScared = (s, n, who) => `${s.no || 0} of ${n} ${who} said it didn't scare their child`;
const ageLine = (r) => notScared(r.scared, r.n, `parents of ${AGES[r.age].of}`);
const scaredSplit = (s) => [s.little ? `${s.little} said a little` : "", s.lot ? `${s.lot} said a lot` : ""].filter(Boolean).join(", ");

// One line for the scores panel, or "" until enough parents have answered.
export function tapsHeadline(ages) {
  const v = tapsView(ages);
  if (!v) return "";
  const top = v.byAge.slice().sort((a, b) => b.n - a.n)[0];
  const line = top ? ageLine(top) : notScared(v.scared, v.total, "parents");
  return `<p class="taps-headline"><strong>${esc(line)}.</strong> <a href="#parents">Parent reviews</a></p>`;
}

function resultsHtml(v) {
  if (!v) return "";
  const row = (main, sub) => `<li><strong>${esc(main)}</strong>${sub ? `<span>${esc(sub)}</span>` : ""}</li>`;
  const items = v.byAge.map((r) => row(ageLine(r), scaredSplit(r.scared)));
  if (!v.byAge.length) items.push(row(notScared(v.scared, v.total, "parents"), scaredSplit(v.scared)));
  if (v.why.length) items.push(row("What scared them", v.why.map((w) => `${WHY[w.key]} (${w.n})`).join(", ")));
  if (v.after) items.push(row(`${(v.after.calm || 0) + (v.after.same || 0)} of ${v.after.n} were calm or their usual self afterwards`, v.after.wired ? `${v.after.wired} ${v.after.wired === 1 ? "was" : "were"} wired` : ""));
  if (v.again) items.push(row(`${v.again.yes || 0} of ${v.again.n} parents would watch it again`));
  return `<ul class="taps-results">${items.join("")}</ul>
    <p class="taps-note">From ${v.total} parents who answered here. Their answers don't change our scores.</p>`;
}

// Button near the top of every film and show page, down to the questions.
export const TAPS_LINK = '<div><a class="taps-link" href="#parents">Seen it? Rate it for other parents</a></div>';

export const TAPS_CSS = `
  .taps-link{display:inline-flex;align-items:center;min-height:44px;margin-top:12px;padding:8px 18px;border-radius:999px;border:1.5px solid var(--ink);color:var(--ink);font-size:15px;font-weight:700;line-height:1.25;text-decoration:none;}
  .taps-link:hover{background:var(--ink);color:var(--paper);}
  .taps-headline{margin-top:16px;font-size:15px;line-height:1.5;color:var(--ink);}
  #parents{scroll-margin-top:80px;}
  .taps-results{list-style:none;margin:0 0 12px;padding:0;}
  .taps-results li{padding:12px 0;border-bottom:1px solid var(--line);font-size:16px;line-height:1.45;color:var(--ink);}
  .taps-results li:first-child{padding-top:0;}
  .taps-results span{display:block;font-size:14px;color:var(--ink-soft);}
  .taps-note,.taps-intro{font-size:14px;line-height:1.55;color:var(--ink-soft);}
  .taps-note + .taps-form{margin-top:20px;}
  .taps-intro{margin-bottom:16px;}
  .taps-form fieldset{border:0;margin:0 0 20px;padding:0;min-width:0;}
  .taps-form legend{font-size:16px;font-weight:700;color:var(--ink);margin-bottom:8px;padding:0;}
  .taps-form legend small{font-size:14px;font-weight:400;color:var(--ink-soft);}
  .taps-opts{display:flex;flex-wrap:wrap;gap:8px;}
  .taps-opts label{position:relative;display:inline-flex;}
  .taps-opts input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;}
  .taps-opts span{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:48px;padding:0 16px;border-radius:999px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);font-size:15px;font-weight:600;}
  .taps-opts input:hover + span{border-color:var(--ink-soft);}
  .taps-opts input:checked + span{background:var(--ink);border-color:var(--ink);color:var(--paper);}
  .taps-opts input:checked + span::before{content:"✓";margin-right:6px;}
  .taps-opts input:focus-visible + span{outline:3px solid var(--apricot);outline-offset:2px;}
  .taps-form [hidden]{display:none;}
  .taps-form .submit-btn{min-height:48px;padding:0 24px;margin-top:12px;font:inherit;font-size:16px;cursor:pointer;}
  .taps-form .submit-btn:disabled{opacity:.6;cursor:default;}
  .taps-msg{margin-top:12px;font-size:15px;line-height:1.5;color:var(--ink);}
  .taps-msg:empty{display:none;}
`;

export function tapsSectionHtml({ kind, slug, title, ages, siteKey }) {
  const v = tapsView(ages);
  const thing = kind === "tv" ? "show" : "film";
  const q = (name, legend, opts, { hint = "", type = "radio" } = {}) => `
        <fieldset data-q="${name}"><legend>${legend}${hint ? ` <small>${hint}</small>` : ""}</legend>
          <div class="taps-opts">${opts.map(([k, o]) => `<label><input type="${type}" name="${name}" value="${k}"><span>${esc(o.label || o)}</span></label>`).join("")}</div>
        </fieldset>`;
  // JSON goes into an inline script, so keep "<" out of it.
  const cfg = JSON.stringify({ kind, slug, sk: String(siteKey || "").replace(/[^\w-]/g, "") }).replace(/</g, "\\u003c");
  return `
  <div class="section" id="parents">
    <h2 class="section-title">Parent reviews</h2>
    ${resultsHtml(v)}
    <form class="taps-form" id="taps-form" novalidate>
      <p class="taps-intro">Has your child seen ${esc(title)}? Tell other parents how it went. It takes a few taps, with no sign-up.${v ? "" : ` Results show here once ${TAPS_MIN} parents have answered.`}</p>
      ${q("age", "How old were they when they watched it?", AGE_ORDER.map((k) => [k, AGES[k]]))}
      <div id="taps-rest" hidden>
        ${q("scared", "Did they get scared?", Object.entries(SCARED))}
        <div id="taps-why" hidden>${q("why", "What scared them?", Object.entries(WHY), { hint: "Pick any that fit", type: "checkbox" })}</div>
        ${q("after", "How were they afterwards?", Object.entries(AFTER), { hint: "Optional" })}
        ${q("again", `Would you watch the ${thing} with them again?`, Object.entries(AGAIN), { hint: "Optional" })}
        <div id="taps-ts"></div>
        <button type="submit" class="submit-btn">Send answers</button>
        <p class="taps-note" style="margin-top:12px">We add your answers to a running total and don't keep them as a separate record. <a href="/privacy">Privacy</a></p>
      </div>
    </form>
    <p class="taps-msg" id="taps-msg" role="status" tabindex="-1"></p>
  </div>
  <script>
  (function(){
    var CFG = ${cfg}, form = document.getElementById('taps-form'), rest = document.getElementById('taps-rest');
    var why = document.getElementById('taps-why'), msg = document.getElementById('taps-msg'), btn = form.querySelector('.submit-btn');
    var widget = null, started = false, API = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    function val(n){ var e = form.querySelector('input[name="' + n + '"]:checked'); return e ? e.value : ''; }
    function render(){ if (widget === null && window.turnstile) widget = turnstile.render('#taps-ts', { sitekey: CFG.sk, size: 'flexible' }); }
    // Turnstile loads only once someone starts answering.
    function startCheck(){
      if (started || !CFG.sk) return;
      started = true;
      if (window.turnstile) return render();
      var s = document.querySelector('script[src^="' + API + '"]');
      if (!s) { s = document.createElement('script'); s.src = API + '?render=explicit'; s.async = true; document.head.appendChild(s); }
      s.addEventListener('load', render);
      s.addEventListener('error', function(){ started = false; s.remove(); });
    }
    form.addEventListener('change', function(){
      if (val('age')) { rest.hidden = false; startCheck(); }
      why.hidden = !val('scared') || val('scared') === 'no';
      msg.textContent = '';
    });
    form.addEventListener('submit', async function(e){
      e.preventDefault();
      if (!val('age') || !val('scared')) {
        msg.textContent = val('age') ? 'Please say whether they got scared.' : 'Please choose their age.';
        form.querySelector('input[name="' + (val('age') ? 'scared' : 'age') + '"]').focus();
        return;
      }
      var token = widget !== null && window.turnstile ? turnstile.getResponse(widget) : '';
      if (CFG.sk && !token) { startCheck(); msg.textContent = 'Just finishing the spam check. Try again in a moment.'; return; }
      btn.disabled = true; btn.textContent = 'Sending…';
      var status = 0;
      try {
        var r = await fetch('/api/parent-taps', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: CFG.kind, slug: CFG.slug, age: val('age'), scared: val('scared'),
            why: val('scared') === 'no' ? [] : Array.from(form.querySelectorAll('input[name="why"]:checked')).map(function(i){ return i.value; }),
            after: val('after'), again: val('again'), turnstileToken: token || '' }) });
        status = r.status;
      } catch (err) {}
      if (status === 200 || status === 409) {
        form.hidden = true;
        msg.textContent = status === 200
          ? "Thank you. Your answers are in, and they'll help other parents decide."
          : "Someone on your connection has already answered for this one, so we haven't counted it twice. Thank you.";
        msg.focus();
        return;
      }
      btn.disabled = false; btn.textContent = 'Send answers';
      if (widget !== null && window.turnstile) { try { turnstile.reset(widget); } catch (err) {} }
      msg.textContent = status === 403 ? 'Please complete the spam check, then send again.'
        : status === 429 ? "You've sent a lot of answers. Please wait a few minutes."
        : "We couldn't send your answers. They're still here, so please try again.";
    });
  })();
  </script>`;
}
