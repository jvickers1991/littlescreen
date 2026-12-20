// ─────────────────────────────────────────────────────────────────────────────
// Scene warnings: where in a film the moments parents may want to skip are.
//
// Two layers, and the AI writes neither:
//   1. Rough positions ("early on", "near the end") for checked films, set by
//      hand from published sources (src/scene-markers.js). Each moment names
//      its source; a film with no reliable source has no entry.
//   2. Exact times (mm:ss) sent in by parents. A time only shows once two or
//      more parents agree within SCENE_AGREE_SECS. Until then the rough
//      position shows.
//
// Parent times are stored in FILM_CACHE beside the film record, under
// film:v3:times:<tmdb_id>, with no expiry. They are not inside the record
// itself because the record expires after 60 days and is rewritten when the
// film is re-analysed, which would throw the submissions away.
// ─────────────────────────────────────────────────────────────────────────────

import { FILM_RECORD_PREFIX } from "./film-store.js";
import { SCENE_MARKERS } from "./scene-markers.js";
import { getFixedScore } from "./fixed-scores.js";

export const SCENE_AGREE_SECS = 60;   // two times within a minute count as agreeing
export const SCENE_MIN_AGREE  = 2;    // parents needed before a time shows
const MAX_SUBMISSIONS = 400;          // per film; oldest dropped first

// Fixed lists: parents pick from these, so nothing free-text is ever shown.
export const SCENE_TYPES = {
  scary:      "Scary",
  peril:      "Danger",
  death:      "A death",
  sad:        "Upsetting",
  separation: "Child lost or separated",
  fighting:   "Fighting",
  loud:       "Loud or sudden",
};

export const POSITIONS = {
  opening: { label: "In the opening minutes", order: 0 },
  early:   { label: "Early on",               order: 1 },
  middle:  { label: "Around the middle",      order: 2 },
  late:    { label: "Later on",               order: 3 },
  ending:  { label: "Near the end",           order: 4 },
};

const timesKey = (tmdbId) => `${FILM_RECORD_PREFIX}times:${tmdbId}`;

// The checked film's sourced moments, or null. Matches on title and year the
// same way checked scores do, so aliases (zootopia) find the same entry.
export function sceneMarkersFor(film, slugHint) {
  const fx = getFixedScore(film?.title || "", film?.year) || (slugHint ? getFixedScore(slugHint, film?.year) : null);
  const e = fx ? SCENE_MARKERS[fx.slug] : null;
  return e && e.moments?.length ? e : null;
}

// "12:40", "1:02:05", "760" → seconds; anything else → null.
export function parseTime(v) {
  if (typeof v === "number" && Number.isFinite(v)) return Math.round(v);
  const s = String(v ?? "").trim();
  if (/^\d{1,4}$/.test(s)) return Number(s) * 60; // a bare number is minutes
  const m = s.match(/^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/);
  if (!m) return null;
  return (Number(m[1] || 0) * 3600) + Number(m[2]) * 60 + Number(m[3]);
}

export function formatTime(secs) {
  const s = Math.max(0, Math.round(secs));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

// Finds groups of agreeing times. Submissions are grouped by what they mark
// (a listed moment, or "other:<type>"); inside a group, the largest set of
// different parents whose times all fall within SCENE_AGREE_SECS wins, and
// its median is the time shown. "other" groups can hold several such sets.
export function agreedTimes(subs) {
  const groups = {};
  for (const s of subs || []) {
    const key = s.m === "other" ? `other:${s.type}` : s.m;
    (groups[key] ||= []).push(s);
  }
  const out = [];
  for (const [key, list] of Object.entries(groups)) {
    let pool = list.slice().sort((a, b) => a.t - b.t);
    const many = key.startsWith("other:");
    while (pool.length >= SCENE_MIN_AGREE) {
      let best = null;
      for (let i = 0; i < pool.length; i++) {
        const win = [], seen = new Set();
        for (let j = i; j < pool.length && pool[j].t - pool[i].t <= SCENE_AGREE_SECS; j++) {
          if (!seen.has(pool[j].h)) { seen.add(pool[j].h); win.push(pool[j]); }
        }
        if (!best || win.length > best.length) best = win;
      }
      if (best.length < SCENE_MIN_AGREE) break;
      const ts = best.map((s) => s.t).sort((a, b) => a - b);
      const mid = ts.length % 2 ? ts[(ts.length - 1) / 2] : Math.round((ts[ts.length / 2 - 1] + ts[ts.length / 2]) / 2);
      out.push({ key, moment: many ? "other" : key, type: many ? key.slice(6) : undefined, t: mid, parents: best.length });
      if (!many) break;
      const used = new Set(best);
      pool = pool.filter((s) => !used.has(s));
    }
  }
  return out;
}

export async function readSceneTimes(env, tmdbId) {
  if (!tmdbId) return [];
  try {
    const raw = await env.FILM_CACHE.get(timesKey(tmdbId));
    const d = raw ? JSON.parse(raw) : null;
    return Array.isArray(d?.subs) ? d.subs : [];
  } catch { return []; }
}

async function hashSubmitter(env, ip) {
  const data = new TextEncoder().encode(`${ip}|${env.TURNSTILE_SECRET_KEY || "littlescreen"}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// One time per parent per moment: a second send replaces the first.
export async function addSceneTime(env, tmdbId, sub, ip) {
  const subs = await readSceneTimes(env, tmdbId);
  const h = await hashSubmitter(env, ip || "unknown");
  const same = (s) => s.h === h && s.m === sub.m && (sub.m !== "other" || s.type === sub.type);
  const next = subs.filter((s) => !same(s));
  next.push({ m: sub.m, ...(sub.m === "other" ? { type: sub.type } : {}), t: sub.t, h, at: new Date().toISOString().slice(0, 10) });
  const kept = next.slice(-MAX_SUBMISSIONS);
  await env.FILM_CACHE.put(timesKey(tmdbId), JSON.stringify({ subs: kept }));
  return kept;
}

export async function clearSceneTimes(env, tmdbId) {
  await env.FILM_CACHE.delete(timesKey(tmdbId));
}

// What the film page shows: each sourced moment with its rough position and,
// once parents agree, an exact time; plus agreed times for moments parents
// added themselves.
export function sceneView(markers, subs) {
  const agreed = agreedTimes(subs);
  const byMoment = Object.fromEntries(agreed.filter((a) => a.moment !== "other").map((a) => [a.moment, a]));
  const moments = (markers?.moments || []).map((m) => ({
    ...m,
    exact: byMoment[m.id] ? { t: byMoment[m.id].t, parents: byMoment[m.id].parents } : null,
  }));
  const extra = agreed.filter((a) => a.moment === "other").map((a) => ({ type: a.type, exact: { t: a.t, parents: a.parents } }));
  const sortKey = (m) => (m.exact ? m.exact.t / 60 : null);
  // Order: by exact time where both have one, otherwise by rough position.
  moments.sort((a, b) => {
    const ea = sortKey(a), eb = sortKey(b);
    if (ea != null && eb != null) return ea - eb;
    return (POSITIONS[a.at]?.order ?? 9) - (POSITIONS[b.at]?.order ?? 9);
  });
  extra.sort((a, b) => a.exact.t - b.exact.t);
  return { moments, extra };
}

// ── Film page section ────────────────────────────────────────────────────────

const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const SCENE_CSS = `
  .scenes{list-style:none;display:flex;flex-direction:column;gap:10px;margin:0;padding:0;}
  .scene{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:baseline;padding:12px 14px;border:1px solid #E9DFCC;border-radius:10px;background:#FBF5EA;}
  .scene-when{font-size:13px;font-weight:700;color:#9A4F16;white-space:nowrap;}
  .scene-when.exact{color:#3F6B4F;font-variant-numeric:tabular-nums;}
  .scene-what{font-size:14px;color:#2E2A3F;line-height:1.5;}
  .scene-type{display:inline-block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#6B6780;margin-right:6px;}
  .scene-meta{grid-column:2;font-size:12px;color:#6B6780;}
  .scene-src{font-size:12px;color:#6B6780;line-height:1.5;margin-top:12px;}
  .scene-src a{color:#4A6A90;}
  .scene-form{display:none;flex-direction:column;gap:12px;margin-top:16px;padding-top:16px;border-top:1px solid #E9DFCC;}
  .scene-form.open{display:flex;}
  .scene-row{display:flex;gap:12px;flex-wrap:wrap;}
  .scene-row > div{flex:1 1 160px;}
  .scene-add{margin-top:14px;background:#F4ECDD;border:1px solid #E9DFCC;border-radius:8px;padding:10px 16px;font-family:inherit;font-size:14px;font-weight:600;color:#2E2A3F;cursor:pointer;}
  .scene-add:hover{border-color:#4A6A90;color:#4A6A90;}
  @media(max-width:500px){.scene{grid-template-columns:1fr;}.scene-meta{grid-column:1;}}
`;

export function sceneSectionHtml(film, markers, subs, siteKey) {
  const { moments, extra } = sceneView(markers, subs);
  const runtime = Number.isInteger(film.runtime_mins) ? film.runtime_mins : null;
  const rows = moments.map((m) => {
    const when = m.exact
      ? `<span class="scene-when exact">${formatTime(m.exact.t)}</span>`
      : `<span class="scene-when">${esc(POSITIONS[m.at]?.label || "Somewhere in the film")}</span>`;
    const meta = m.exact ? `Time agreed by ${m.exact.parents} parents.` : "";
    return `<li class="scene">${when}<span class="scene-what"><span class="scene-type">${esc(SCENE_TYPES[m.type] || "")}</span>${esc(m.what)}</span>${meta ? `<span class="scene-meta">${meta}</span>` : ""}</li>`;
  }).join("");
  const extraRows = extra.map((x) =>
    `<li class="scene"><span class="scene-when exact">${formatTime(x.exact.t)}</span><span class="scene-what"><span class="scene-type">${esc(SCENE_TYPES[x.type] || "")}</span>Flagged by parents</span><span class="scene-meta">Time agreed by ${x.exact.parents} parents.</span></li>`).join("");

  const sources = markers?.sources ? Object.values(markers.sources) : [];
  const srcHtml = sources.length
    ? `Rough positions come from ${sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(", ")}${markers.checked ? `, checked ${esc(new Date(markers.checked).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))}` : ""}. `
    : "";
  const intro = moments.length || extra.length
    ? ""
    : `<p class="summary" style="font-size:14px">We haven't found a reliable published guide to where this film's harder moments fall, so we don't guess. If you've watched it, you can add a time below.</p>`;

  const options = moments.map((m) => `<option value="${esc(m.id)}">${esc(m.what.length > 70 ? m.what.slice(0, 68) + "…" : m.what)}</option>`).join("");
  const typeOptions = Object.entries(SCENE_TYPES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  const sk = String(siteKey || "").replace(/[^\w-]/g, "");

  return `
  <div class="section" id="scenes">
    <div class="section-title">Scenes to skip or warn about</div>
    ${intro}
    ${moments.length || extra.length ? `<ul class="scenes">${rows}${extraRows}</ul>` : ""}
    <p class="scene-src">${srcHtml}Exact times come from parents and only show once two of them agree within a minute. Times are from the start of the film, so allow a minute either way for adverts or a different version.</p>
    <button type="button" class="scene-add" id="scene-add" aria-expanded="false" aria-controls="scene-form">Add a time you noticed</button>
    <div class="scene-form" id="scene-form">
      <div class="scene-row">
        <div>
          <label class="form-label" for="scene-moment">Which moment?</label>
          <select class="form-input" id="scene-moment">${options}<option value="other">Something else</option></select>
        </div>
        <div id="scene-type-wrap"${moments.length ? ' style="display:none"' : ""}>
          <label class="form-label" for="scene-type">What kind of scene?</label>
          <select class="form-input" id="scene-type">${typeOptions}</select>
        </div>
        <div>
          <label class="form-label" for="scene-time">Time it starts (mm:ss)</label>
          <input class="form-input" id="scene-time" inputmode="numeric" placeholder="e.g. 12:40" maxlength="8" autocomplete="off">
        </div>
      </div>
      <div class="scene-ts" id="scene-ts"></div>
      <button type="button" class="submit-btn" id="scene-send">Send time</button>
      <span id="scene-msg" role="status" style="font-size:13px;color:#6B6780;"></span>
    </div>
  </div>
  <script>
  (function(){
    var SLUG = ${JSON.stringify(film.slug)}, RUNTIME = ${runtime || "null"}, SK = ${JSON.stringify(sk)};
    var form = document.getElementById('scene-form'), btn = document.getElementById('scene-add');
    var moment = document.getElementById('scene-moment'), typeWrap = document.getElementById('scene-type-wrap');
    var msg = document.getElementById('scene-msg'), widget = null;
    function sync(){ typeWrap.style.display = moment.value === 'other' ? '' : 'none'; }
    moment.addEventListener('change', sync); sync();
    btn.addEventListener('click', function(){
      var open = form.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open && SK && !widget) {
        // Load Turnstile only once someone opens the form.
        var go = function(){ if (window.turnstile) widget = turnstile.render('#scene-ts', { sitekey: SK, size: 'flexible' }); };
        if (window.turnstile) go(); else { var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = go; document.head.appendChild(s); }
      }
    });
    function parse(v){
      v = String(v || '').trim();
      if (/^\\d{1,3}$/.test(v)) return Number(v) * 60;
      var m = v.match(/^(?:(\\d{1,2}):)?(\\d{1,3}):([0-5]\\d)$/);
      return m ? (Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) : null;
    }
    document.getElementById('scene-send').addEventListener('click', async function(){
      var t = parse(document.getElementById('scene-time').value);
      if (t == null) { msg.textContent = 'Please enter the time as minutes and seconds, like 12:40.'; return; }
      if (RUNTIME && t > RUNTIME * 60 + 60) { msg.textContent = 'That time is after the film ends (' + RUNTIME + ' mins).'; return; }
      var token = widget != null && window.turnstile ? turnstile.getResponse(widget) : '';
      msg.textContent = 'Sending…';
      try {
        var r = await fetch('/api/scene-times', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: SLUG, moment: moment.value, type: document.getElementById('scene-type').value, time: t, turnstileToken: token || '' }) });
        if (widget != null && window.turnstile) { try { turnstile.reset(widget); } catch (e) {} }
        if (r.ok) { msg.textContent = 'Thank you. It will show here once another parent gives a time within a minute of yours.'; document.getElementById('scene-time').value = ''; }
        else if (r.status === 403) msg.textContent = 'Please tick the check box, then send again.';
        else if (r.status === 429) msg.textContent = 'Too many times sent. Please wait a few minutes.';
        else msg.textContent = 'Something went wrong. Please try again.';
      } catch (e) { msg.textContent = 'Something went wrong. Please try again.'; }
    });
  })();
  </script>`;
}
