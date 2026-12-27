// ─────────────────────────────────────────────────────────────────────────────
// SEO pages: pre-rendered list pages, extra film-page markup and the sitemap.
//
// Every film is read from its one stored record (src/film-store.js), with
// checked scores (src/fixed-scores.js) laid over it. A curated film with no
// record yet is left off the list pages until its page is generated.
// ─────────────────────────────────────────────────────────────────────────────

import { FIXED_SCORES } from "./fixed-scores.js";
import { WARNING_TAGS, suggestedAge } from "./film-rules.js";
import { presentFilm, loadFilmSnapshot, registerSnapshotSlugs } from "./film-store.js";
import { cachedJson } from "./edge-cache.js";
import { madeAttr, madeFilterBar } from "./made-in.js";
import { TOPIC_PAGES, buildTopic, topicPagesFor, runtimeOf } from "./list-topics.js";

var SITE = "https://littlescreen.app";
var GA_ID = "G-S0R63B9NYP";

// Popular films UK parents of under-6s search for. Slugs match /film/<slug>
// (title lowercased, non-alphanumerics to "-"). Checked films in
// FIXED_SCORES are added automatically, so this only needs the extras.
var SEO_FILM_SLUGS = [
  "paddington", "paddington-2", "paddington-in-peru", "the-gruffalo",
  "room-on-the-broom", "the-tiger-who-came-to-tea", "zog", "stick-man",
  "the-snowman", "finding-nemo", "finding-dory", "toy-story", "toy-story-2",
  "toy-story-3", "toy-story-4", "moana", "moana-2", "encanto", "frozen",
  "frozen-ii", "the-lion-king", "my-neighbour-totoro", "ponyo",
  "kiki-s-delivery-service", "shaun-the-sheep-movie", "peter-rabbit",
  "winnie-the-pooh", "inside-out", "inside-out-2", "coco", "luca",
  "wallace-and-gromit-the-curse-of-the-were-rabbit", "cars", "monsters-inc",
  "up", "zootropolis", "despicable-me", "minions", "the-secret-life-of-pets",
  "sing", "trolls", "paw-patrol-the-movie", "the-jungle-book", "dumbo",
  "bambi", "the-little-mermaid", "tangled", "wish", "elemental", "wall-e",
  "ratatouille", "the-lego-movie", "kung-fu-panda", "how-to-train-your-dragon",
  "shrek", "the-wild-robot", "migration", "the-polar-express", "the-grinch",
  "mary-poppins", "spirited-away",
];

// Display titles for curated slugs that have no record yet (a title can't be
// rebuilt from a slug: "kiki-s-delivery-service" is not "Kiki S Delivery Service").
var CURATED_TITLES = {
  "paddington": "Paddington", "paddington-2": "Paddington 2", "zog": "Zog", "stick-man": "Stick Man",
  "the-snowman": "The Snowman", "finding-dory": "Finding Dory", "toy-story-3": "Toy Story 3",
  "toy-story-4": "Toy Story 4", "kiki-s-delivery-service": "Kiki's Delivery Service",
  "wallace-and-gromit-the-curse-of-the-were-rabbit": "Wallace & Gromit: The Curse of the Were-Rabbit",
  "monsters-inc": "Monsters, Inc.", "up": "Up", "the-secret-life-of-pets": "The Secret Life of Pets",
  "paw-patrol-the-movie": "PAW Patrol: The Movie", "wall-e": "WALL-E", "ratatouille": "Ratatouille",
  "the-lego-movie": "The Lego Movie", "how-to-train-your-dragon": "How to Train Your Dragon",
  "shrek": "Shrek", "migration": "Migration", "the-polar-express": "The Polar Express",
  "the-grinch": "The Grinch", "spirited-away": "Spirited Away", "mary-poppins": "Mary Poppins",
};
export function displayTitle(slug) {
  return FIXED_SCORES?.[slug]?.title || CURATED_TITLES[slug] || slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function allSlugs() {
  const set = new Set(SEO_FILM_SLUGS);
  for (const k of Object.keys(FIXED_SCORES || {})) set.add(k);
  return [...set];
}

// The film snapshot (src/film-store.js) must always hold these.
registerSnapshotSlugs(allSlugs);

// ── Helpers ────────────────────────────────────────────────────────────────

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function jsonLd(obj) {
  // Keep "</script>" out of inline JSON.
  return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;
}

function hasScores(f) {
  return f && typeof f.toddler_safe_score === "number" && f.toddler_safe_score >= 1
    && typeof f.stimulation_score === "number" && f.stimulation_score >= 1;
}

// Warning tags are keys from a fixed list (src/film-rules.js); show their labels.
function warnLabels(v) {
  return asList(v).map((t) => WARNING_TAGS[t]).filter(Boolean);
}

function asList(v) {
  if (Array.isArray(v)) return v.filter(Boolean).map(String);
  if (typeof v === "string" && v.trim()) return [v.trim()];
  return [];
}

// Youngest age we'd suggest: one rule, shared with the verdict (src/film-rules.js).
export function suggestedMinAge(f) {
  return suggestedAge(f) ?? 5;
}

function stimWord(t) {
  return t <= 1 ? "very calm" : t === 2 ? "gentle" : t === 3 ? "moderately paced" : t === 4 ? "high energy" : "very intense";
}

function ageAnswer(f, age) {
  const min = suggestedMinAge(f);
  const warn = asList(f.scary_moments).concat(warnLabels(f.warning_tags)).slice(0, 3);
  const warnTxt = warn.length ? ` Watch out for: ${warn.join("; ")}.` : "";
  const stim = Math.round(f.stimulation_score);
  if (age >= min) {
    const extra = stim >= 4 ? ` It is ${stimWord(stim)} (stimulation ${stim}/5), so it may suit a daytime watch better than a wind-down before bed.` : "";
    return { label: "Usually fine", text: `Most ${age} year olds should be fine with ${f.title}: it scores ${f.toddler_safe_score}/5 for toddler safety and ${stim}/5 for stimulation.${extra}${age === min ? warnTxt : ""}` };
  }
  if (age === min - 1) {
    return { label: "Watch together", text: `Some ${age} year olds will be fine and some will find parts too much. We suggest ${min}+ for ${f.title}.${warnTxt} Watching it with them, or skipping the tense scenes, helps.` };
  }
  return { label: "Probably wait", text: `We'd suggest waiting: ${f.title} is better from about age ${min}.${warnTxt}` };
}

// `line` ({ label, text }) replaces the general parent note with the one thing
// this list is about; `mins` adds a running-time chip.
function filmCard(f, { line = null, mins = null } = {}) {
  const min = suggestedMinAge(f);
  const checked = f.score_source === "checked" || FIXED_SCORES?.[f.slug];
  const poster = f.poster_url
    ? `<img src="${esc(f.poster_url)}" alt="${esc(f.title)} poster" loading="lazy" width="92" height="138">`
    : `<span></span>`;
  return `<li class="card"${madeAttr("film", f.slug, f)}><a href="/film/${esc(f.slug)}">
  <div class="thumb">${poster}</div>
  <div class="info">
    <h3>${esc(f.title)}${f.year ? ` <span class="yr">(${esc(f.year)})</span>` : ""}</h3>
    <div class="chips"><span class="chip safe">Safety ${esc(f.toddler_safe_score)}/5</span><span class="chip stim">Stimulation ${esc(f.stimulation_score)}/5</span><span class="chip age">Age ${min}+</span>${mins ? `<span class="chip">${mins} mins</span>` : ""}${checked ? `<span class="chip ok">✓ Checked</span>` : ""}</div>
    ${line ? `<p><strong>${esc(line.label)}:</strong> ${esc(line.text)}</p>` : f.parent_note || f.summary ? `<p>${esc(f.parent_note || f.summary)}</p>` : ""}
  </div></a></li>`;
}

var GA_SNIPPET = `<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}');</script>`;

var BASE_CSS = `*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Nunito',system-ui,sans-serif;background:#FBF5EA;color:#2E2A3F;line-height:1.6}
a{color:#4A6A90;text-decoration:none}a:hover{text-decoration:underline}
header{background:#FFFFFF;border-bottom:1px solid #E9DFCC;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.logo{font-family:'Fraunces',serif;font-size:22px;color:#2E2A3F}
header nav{display:flex;gap:16px;font-size:14px;flex-wrap:wrap}header nav a{color:#5C5870}
.page{max-width:860px;margin:0 auto;padding:32px 24px 64px}
.crumbs{font-size:13px;color:#6B6780;margin-bottom:16px}.crumbs a{color:#6B6780}
h1{font-family:'Fraunces',serif;font-size:34px;line-height:1.15;margin-bottom:12px}
h2{font-family:'Fraunces',serif;font-size:24px;margin:32px 0 12px}
.lede{color:#5C5870;font-size:16px;margin-bottom:12px}
.note{color:#5C5870;font-size:14px;background:#FFFFFF;border:1px solid #E9DFCC;border-radius:12px;padding:14px 18px;margin:16px 0 24px}
ul.cards{list-style:none;display:flex;flex-direction:column;gap:12px}
.card a{display:flex;gap:16px;background:#FFFFFF;border:1px solid #E9DFCC;border-radius:14px;padding:14px;color:#2E2A3F}
.card a:hover{border-color:#4A6A90;text-decoration:none}
.thumb{flex:0 0 72px;height:108px;border-radius:8px;overflow:hidden;background:#F4ECDD;display:flex;align-items:center;justify-content:center;font-size:32px}
.thumb img{width:100%;height:100%;object-fit:cover}
.info h3{font-size:17px;font-weight:600;margin-bottom:6px}.yr{color:#6B6780;font-weight:400}
.info p{font-size:14px;color:#5C5870;margin-top:6px}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{font-size:12px;padding:2px 9px;border-radius:100px;border:1px solid #E9DFCC;color:#5C5870}
.chip.safe{color:#3F6B4F;border-color:#E1ECE4}.chip.stim{color:#9A4F16;border-color:#FBE3CC}.chip.ok{color:#4A6A90;border-color:#E9DFCC}
.rows{list-style:none;background:#FFFFFF;border:1px solid #E9DFCC;border-radius:14px}
.rows li{padding:12px 16px;border-top:1px solid #E9DFCC;font-size:15px}.rows li:first-child{border-top:0}
.rows a{font-weight:700}.rows .meta{color:#6B6780;font-size:13px;white-space:nowrap}.rows p{font-size:14px;color:#5C5870}
.answer{background:#FFFFFF;border-left:4px solid #4A6A90;border-radius:0 12px 12px 0;padding:14px 18px;margin:16px 0;font-size:16px}
.more{display:flex;flex-wrap:wrap;gap:8px;list-style:none}
.more a{display:inline-block;background:#FFFFFF;border:1px solid #E9DFCC;border-radius:100px;padding:6px 14px;font-size:14px;color:#2E2A3F}
.more a:hover{border-color:#4A6A90;text-decoration:none}
.az{columns:2;column-gap:24px;list-style:none}@media(max-width:560px){.az{columns:1}}.az li{padding:4px 0}
.kind-switch{display:inline-flex;background:#F4ECDD;border:1px solid #E9DFCC;border-radius:14px;padding:4px;margin:0 0 20px;gap:2px}
.kind-switch a{display:inline-flex;align-items:center;min-height:40px;padding:0 18px;border-radius:10px;font-weight:700;font-size:15px;color:#5C5870}
.kind-switch a[aria-current="page"]{background:#FFFFFF;color:#2E2A3F;box-shadow:0 1px 3px rgba(46,42,63,.16)}
.kind-switch a:hover{text-decoration:none;color:#2E2A3F}
footer{text-align:center;padding:32px 24px;font-size:13px;color:#6B6780;border-top:1px solid #FFFFFF}footer a{color:#6B6780}
.ls-tabbar{display:none}
@media(max-width:600px){.ls-tabbar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:150;padding:.25rem .25rem calc(.25rem + env(safe-area-inset-bottom));backdrop-filter:blur(8px)}.ls-tabbar a{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.15rem;text-decoration:none;position:relative}.ls-tabbar .ls-count{position:absolute;top:4px;left:calc(50% + 6px);min-width:16px;height:16px;padding:0 4px;border-radius:8px;font-size:.6rem;font-weight:700;display:none;align-items:center;justify-content:center}.ls-tabbar .ls-count.has{display:flex}body{padding-bottom:calc(64px + env(safe-area-inset-bottom))}}`;

function shell({ title, description, path, ld = [], body, noindex = false, head = "" }) {
  const url = SITE + path;
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : ""}
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Little Screen">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
${ld.map(jsonLd).join("\n")}
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,400..700,100,0&family=Nunito:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${BASE_CSS}</style>
${head}
${GA_SNIPPET}
</head>
<body>
<header>
  <a class="logo" href="/">🎬 Little Screen</a>
  <nav><a href="/films">Film guides</a><a href="/tv">TV guides</a><a href="/stimulation">Stimulation</a><a href="/">Search</a></nav>
</header>
<main class="page">
${body}
</main>
<footer>Little Screen &copy; 2026 · <a href="/about">About</a> · <a href="/how-we-score">How we score</a> · <a href="/privacy">Privacy</a></footer>
</body>
</html>`;
}

function breadcrumbs(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })),
  };
}

// Films / TV shows switch at the top of Browse (/films and /tv).
export function kindSwitch(current) {
  return `<nav class="kind-switch" aria-label="Browse films or TV shows"><a href="/films"${current === "film" ? ' aria-current="page"' : ""}>Films</a><a href="/tv"${current === "tv" ? ' aria-current="page"' : ""}>TV shows</a></nav>`;
}

// ── Data ───────────────────────────────────────────────────────────────────

// Returns every SEO film that has scores, plus the slugs that have none yet.
// Curated and checked films plus every film parents have searched that now
// has a stored record, so the catalogue grows with real demand. All of it
// comes from the one film snapshot, so this normally costs no KV reads. If
// KV is unavailable and no snapshot is cached, checked films still show.
export async function loadSeoFilms(env) {
  const snap = await loadFilmSnapshot(env);
  const slugs = [...new Set([...allSlugs(), ...Object.keys(snap?.recs || {})])];
  const recs = slugs.map((slug) => snap?.recs?.[slug] || null);
  const films = [], missing = [], seen = new Set();
  slugs.forEach((slug, i) => {
    const rec = recs[i];
    if (rec && seen.has(rec.tmdb_id)) return; // two slugs for one film: list it once
    if (rec) seen.add(rec.tmdb_id);
    const fixed = FIXED_SCORES?.[slug];
    const f = presentFilm(rec || (fixed ? { ...fixed } : { title: displayTitle(slug) }), slug);
    f.slug = rec?.slug || slug;
    if (!f.title) f.title = displayTitle(slug);
    if (hasScores(f) && rec) films.push(f);
    else if (hasScores(f)) { films.push(f); missing.push(slug); }
    else missing.push(slug);
  });
  return { films, missing };
}

// ── List pages ─────────────────────────────────────────────────────────────

var byGentlest = (a, b) => b.toddler_safe_score - a.toddler_safe_score || a.stimulation_score - b.stimulation_score || a.title.localeCompare(b.title);

var AGE_INTRO = {
  2: "Two year olds do best with short, gentle films: slow pace, soft music, no villains and nothing that lingers on peril. These are the films in our guide that fit.",
  3: "At three, most children can handle a bit of mild tension as long as it resolves quickly and nothing too loud or fast keeps going for long. These are the films we'd suggest from age three.",
  4: "Four year olds can usually cope with a clear baddie and a short scary scene, especially with a grown-up nearby. These films are suitable from about four.",
  5: "By five, many children enjoy bigger adventures with some peril, sad moments and louder action. These are the films in our guide we'd suggest for five year olds.",
};

// Films and TV together (src/low-stim.js). Named here so every page can link to it.
export var LOW_STIM_PATH = "/low-stimulation-movies-and-shows";
export var LOW_STIM_H1 = "Low stimulation movies and shows for toddlers";
var LOW_STIM_LINK = `<li><a href="${LOW_STIM_PATH}">${LOW_STIM_H1}</a></li>`;

export var LIST_PAGES = {
  "/calm-films-for-toddlers": {
    h1: "Calm films for toddlers",
    title: "Calm films for toddlers: low-stimulation picks (UK) | Little Screen",
    description: "Gentle, slow-paced films for toddlers and pre-schoolers, rated for stimulation (pace, noise and visual intensity) and safety. With UK streaming info.",
    intro: "These films score 1 or 2 out of 5 on our Stimulation Score: slower scenes, quieter soundtracks and fewer rapid cuts. They also score 4 or 5 for toddler safety, so they make good wind-down or first-film choices.",
    filter: (f) => f.stimulation_score <= 2 && f.toddler_safe_score >= 4,
  },
  "/not-scary-films-for-toddlers": {
    h1: "Films that aren't too scary for toddlers",
    title: "Films that aren't scary for toddlers: a parent's list | Little Screen",
    description: "Films with no frightening villains or sustained peril, rated by parents' guide Little Screen for toddler safety and stimulation.",
    intro: "Every film here scores 4 or 5 out of 5 for toddler safety: no frightening villains, no long scenes of peril and nothing likely to upset a sensitive two or three year old. Check the stimulation score too if your child gets overexcited easily.",
    filter: (f) => f.toddler_safe_score >= 4,
  },
  "/too-scary-for-toddlers": {
    h1: "Popular kids' films that can be too scary for toddlers",
    title: "Kids' films that can be too scary for toddlers | Little Screen",
    description: "Well-known children's films with scary scenes, villains or sad moments that can upset under-5s, and the age we'd suggest for each.",
    intro: "These are much-loved family films we'd hold back until age 4 or later, usually because of a frightening villain, a parent's death or long scenes of peril. Most are fine a bit later; tap a film to see which scenes to watch out for and the age we'd suggest.",
    filter: (f) => suggestedMinAge(f) >= 4,
    sort: (a, b) => suggestedMinAge(b) - suggestedMinAge(a) || a.toddler_safe_score - b.toddler_safe_score || a.title.localeCompare(b.title),
  },
};
for (const age of [2, 3, 4, 5]) {
  LIST_PAGES[`/films-for-${age}-year-olds`] = {
    h1: `Films for ${age} year olds`,
    title: `Best films for ${age} year olds (not too scary) | Little Screen`,
    description: `Films suitable for ${age} year olds, picked by toddler safety and stimulation score, with the scenes to watch out for and where to stream them in the UK.`,
    intro: AGE_INTRO[age],
    filter: (f) => suggestedMinAge(f) <= age && (age > 2 || f.stimulation_score <= 3),
    sort: age <= 3 ? byGentlest : undefined,
  };
}

for (const [p, cfg] of Object.entries(TOPIC_PAGES)) LIST_PAGES[p] = cfg;

function otherLists(currentPath) {
  const links = Object.entries(LIST_PAGES)
    .filter(([p]) => p !== currentPath)
    .map(([p, cfg]) => `<li><a href="${p}">${esc(cfg.h1)}</a></li>`);
  links.push(LOW_STIM_LINK, `<li><a href="/films">All film guides A–Z</a></li>`);
  return `<h2>More film lists</h2><ul class="more">${links.join("")}</ul>`;
}

var SCORE_NOTE = `<div class="note"><strong>How to read the scores.</strong> Safety (1–5): 5 means no concerns for a 2–4 year old, 1 means significant concerns. Stimulation (1–5) is about pace, noise and visual intensity rather than content: 1 is very calm, 5 is very intense. Films marked ✓ Checked have fixed scores set against our rubric and the BBFC’s advice; the rest are AI estimates on the same scale. <a href="/how-we-score">How we score</a> · <a href="/stimulation">Why stimulation matters</a></div>`;

export async function handleListPage(request, env, ctx, path, warm) {
  const cfg = LIST_PAGES[path];
  const { films, missing } = await loadSeoFilms(env);
  if (missing.length && warm && ctx) ctx.waitUntil(warm(missing.slice(0, 2)));
  if (TOPIC_PAGES[path]) return topicPage(path, films);
  const list = films.filter(cfg.filter).sort(cfg.sort || ((a, b) => a.title.localeCompare(b.title)));

  const ld = [
    breadcrumbs([["Little Screen", "/"], ["Film guides", "/films"], [cfg.h1, path]]),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: cfg.h1,
      numberOfItems: list.length,
      itemListElement: list.map((f, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/film/${f.slug}`, name: f.title })),
    },
  ];
  const body = `<nav class="crumbs"><a href="/">Home</a> › <a href="/films">Film guides</a> › ${esc(cfg.h1)}</nav>
<h1>${esc(cfg.h1)}</h1>
<p class="lede">${esc(cfg.intro)}</p>
${SCORE_NOTE}
${madeFilterBar("film")}
${list.length ? `<ul class="cards">${list.map((f) => filmCard(f)).join("")}</ul>` : `<p class="lede">We're still scoring the films for this list. Try <a href="/">searching for a film</a> in the meantime.</p>`}
${otherLists(path)}`;
  return html(shell({ title: cfg.title, description: cfg.description, path, ld, body, noindex: list.length < 3 }));
}

// A topic page (src/list-topics.js): a quick answer worked out from the scores,
// then grouped films. Checked films only, shown with the checked film's year.
function topicPage(path, films) {
  const checked = films
    .filter((f) => FIXED_SCORES?.[f.slug])
    .map((f) => ({ ...f, year: FIXED_SCORES[f.slug].year || f.year }));
  const { cfg, groups, answer } = buildTopic(path, checked);
  const listed = groups.flatMap((g) => g.films);
  const row = (f, line) => `<li${madeAttr("film", f.slug, f)}><a href="/film/${esc(f.slug)}">${esc(f.title)}</a> <span class="meta">Age ${suggestedMinAge(f)}+ · Safety ${f.toddler_safe_score}/5</span>${line ? `<p>${esc(line.text)}</p>` : ""}</li>`;
  const sections = groups.map((g) => {
    let list;
    if (g.rows) list = `<ul class="rows">${g.rows.map((r) => `<li data-made="uk">${r.slug ? `<a href="/film/${esc(r.slug)}">${esc(r.title)}</a>` : `<strong>${esc(r.title)}</strong>`} <span class="meta">(${esc(r.year)})</span><p>${esc(r.text)}</p></li>`).join("")}</ul>`;
    else if (g.compact) list = `<ul class="rows">${g.films.map((f) => row(f, g.line?.(f))).join("")}</ul>`;
    else list = `<ul class="cards">${g.films.map((f) => filmCard(f, { line: g.line?.(f), mins: g.runtime ? runtimeOf(f) : null })).join("")}</ul>`;
    return `<section><h2${g.id ? ` id="${g.id}"` : ""}>${esc(g.h2)}</h2>
${g.intro ? `<p class="lede">${esc(g.intro)}</p>` : ""}
${list}</section>`;
  }).join("\n");
  const ld = [
    breadcrumbs([["Little Screen", "/"], ["Film guides", "/films"], [cfg.h1, path]]),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: cfg.h1,
      numberOfItems: listed.length,
      itemListElement: listed.map((f, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/film/${f.slug}`, name: f.title })),
    },
  ];
  const body = `<nav class="crumbs"><a href="/">Home</a> › <a href="/films">Film guides</a> › ${esc(cfg.h1)}</nav>
<h1>${esc(cfg.h1)}</h1>
<p class="lede">${esc(cfg.intro)}</p>
${answer ? `<p class="answer"><strong>Quick answer:</strong> ${cfg.answerIsHtml ? answer : esc(answer)}</p>` : ""}
${madeFilterBar("film")}
${sections}
${cfg.after ? `<p class="lede" style="margin-top:24px">${cfg.after}</p>` : ""}
${SCORE_NOTE}
${otherLists(path)}`;
  return html(shell({ title: cfg.title, description: cfg.description, path, ld, body, noindex: listed.length < 3 }));
}

// The ten most searched titles, ranking only (counts are not shown).
// Recomputed at most hourly per location (it reads every search counter).
export async function popularSearches(env) {
  return (await cachedJson("popular-searches-v1", 3600, () => popularSearchesFromKv(env))) || [];
}

async function popularSearchesFromKv(env) {
  try {
    const list = await env.SEARCHES.list({ prefix: "title:" });
    const entries = (await Promise.all(list.keys.map(async (k) => {
      const raw = await env.SEARCHES.get(k.name);
      return raw ? JSON.parse(raw) : null;
    }))).filter(Boolean);
    return entries.sort((a, b) => b.count - a.count).slice(0, 10).map((e) => ({ title: e.title }));
  } catch { return null; }
}

export async function handleFilmsIndex(request, env, ctx, warm) {
  const [{ films, missing }, popular] = await Promise.all([loadSeoFilms(env), popularSearches(env)]);
  if (missing.length && warm && ctx) ctx.waitUntil(warm(missing.slice(0, 2)));
  const all = [...films, ...missing.filter((slug) => !films.some((f) => f.slug === slug)).map((slug) => ({ slug, title: displayTitle(slug) }))]
    .sort((a, b) => a.title.replace(/^the /i, "").localeCompare(b.title.replace(/^the /i, "")));
  const path = "/films";
  const ld = [
    breadcrumbs([["Little Screen", "/"], ["Film guides", path]]),
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Film guides for parents of toddlers",
      url: SITE + path,
      hasPart: all.map((f) => ({ "@type": "WebPage", url: `${SITE}/film/${f.slug}`, name: `${f.title} parent guide` })),
    },
  ];
  const body = `<nav class="crumbs"><a href="/">Home</a> › Film guides</nav>
${kindSwitch("film")}
<h1>Film guides for parents of toddlers</h1>
<p class="lede">Is it too scary? Too loud and fast? What age is it really for? Each guide gives a toddler safety score, a stimulation score, the scenes to watch out for and where to stream it in the UK.</p>
${popular.length ? `<h2 id="popular">Most searched right now</h2>
<ol class="more">${popular.map((p) => `<li><a href="/?q=${encodeURIComponent(p.title)}">${esc(p.title)}</a></li>`).join("")}</ol>` : ""}
<h2>Lists by age and mood</h2>
<ul class="more">${Object.entries(LIST_PAGES).filter(([p]) => !TOPIC_PAGES[p]).map(([p, c]) => `<li><a href="${p}">${esc(c.h1)}</a></li>`).join("")}${LOW_STIM_LINK}</ul>
<h2>Lists by studio and theme</h2>
<ul class="more">${Object.entries(TOPIC_PAGES).map(([p, c]) => `<li><a href="${p}">${esc(c.h1)}</a></li>`).join("")}</ul>
<h2>All film guides A–Z</h2>
${madeFilterBar("film")}
<ul class="az">${all.map((f) => `<li${madeAttr("film", f.slug, f)}><a href="/film/${esc(f.slug)}">${esc(f.title)}</a>${hasScores(f) ? ` <span style="color:#6B6780;font-size:13px">· age ${suggestedMinAge(f)}+</span>` : ""}</li>`).join("")}</ul>
<p class="lede" style="margin-top:24px">Can't see your film? <a href="/">Search any film</a> and we'll rate it.</p>`;
  return html(shell({
    title: "Film guides for parents of toddlers and pre-schoolers | Little Screen",
    description: "Parent guides to popular kids' films: is it too scary for a 2, 3 or 4 year old, how stimulating is it, and where to watch in the UK.",
    path, ld, body,
  }));
}

// ── Film page additions ────────────────────────────────────────────────────

// Leads with the age question, because that is what most parents search for.
// Google cuts titles at about 600px, roughly 66 of these characters, so a longer
// film name gets a shorter ending and the age always stays in view. The site
// name is left off because Google shows it above the title.
export function filmPageTitle(name, age) {
  const ask = `What age is ${name} suitable for? Age ${age}+`;
  return [`${ask}, scary bits & stimulation`, `${ask} and scary bits`, ask].find((t) => t.length <= 66)
    || `What age is ${name} for? Age ${age}+`;
}

// <title>, description and extra JSON-LD for /film/<slug>.
export function filmSeoMeta(film) {
  const min = suggestedMinAge(film);
  const title = filmPageTitle(film.title, min);
  const warn = asList(film.scary_moments).concat(warnLabels(film.warning_tags)).slice(0, 2);
  const description = (`${film.title}${film.year ? ` (${film.year})` : ""} for 2, 3 and 4 year olds: safety ${film.toddler_safe_score}/5, stimulation ${film.stimulation_score}/5, suggested age ${min}+.`
    + (warn.length ? ` Watch out for ${warn.join(", ").toLowerCase()}.` : "")
    + (film.streaming_platforms?.length ? ` On ${film.streaming_platforms.slice(0, 2).join(", ")}.` : "")).slice(0, 158);
  const faq = [2, 3, 4].map((age) => {
    const a = ageAnswer(film, age);
    return { "@type": "Question", name: `Is ${film.title} suitable for a ${age} year old?`, acceptedAnswer: { "@type": "Answer", text: `${a.label}. ${a.text}` } };
  });
  const ld = [
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq },
    breadcrumbs([["Little Screen", "/"], ["Film guides", "/films"], [film.title, `/film/${film.slug}`]]),
  ];
  return { title, description, ldHtml: ld.map(jsonLd).join("\n") };
}

var PILL = "display:inline-block;background:#F4ECDD;border:1px solid #E9DFCC;border-radius:100px;padding:6px 14px;font-size:14px;color:#2E2A3F;margin:0 8px 8px 0";

// Every list page a film is really on, as [path, h1]. The age lists nest (a
// film for 2s is on all four), so only the one for its own age is given.
// Topic lists take checked films only, and the parent-death list is left out
// because a link to it would give the plot away. A film scoring 4+ for safety
// can be on both the "not scary" and "too scary" lists (it is there for its
// age, like Luca), and only the first is linked so the page doesn't disagree
// with itself.
export function listsFor(film) {
  if (!hasScores(film)) return [];
  const ageList = `/films-for-${Math.min(Math.max(suggestedMinAge(film), 2), 5)}-year-olds`;
  const general = ["/calm-films-for-toddlers", "/not-scary-films-for-toddlers", "/too-scary-for-toddlers"];
  return [
    ...(FIXED_SCORES?.[film.slug] ? topicPagesFor(film) : []),
    ...[ageList, ...general].filter((p) => LIST_PAGES[p].filter(film) && !(p === "/too-scary-for-toddlers" && film.toddler_safe_score >= 4))
      .map((p) => [p, LIST_PAGES[p].h1]),
  ];
}

// "Lists that include Zootropolis", shown above the reviews on the film page.
export function filmListSection(film) {
  const lists = listsFor(film);
  if (!lists.length) return "";
  return `<div class="section">
    <h2 class="section-title">Lists that include ${esc(film.title)}</h2>
    <div>${lists.map(([p, t]) => `<a style="${PILL}" href="${p}">${esc(t)}</a>`).join("")}</div>
  </div>`;
}

// HTML sections for the film page: per-age answers and internal links.
export async function filmSeoSections(env, film) {
  const ages = [2, 3, 4, 5].map((age) => {
    const a = ageAnswer(film, age);
    return `<div style="margin-bottom:14px"><h3 style="font-size:15px;font-weight:600;color:#2E2A3F;margin-bottom:4px">Is ${esc(film.title)} OK for a ${age} year old? <span style="font-weight:500;color:${a.label === "Usually fine" ? "#3F6B4F" : a.label === "Watch together" ? "#9A4F16" : "#B5452F"}">${a.label}</span></h3><p style="font-size:14px;color:#5C5870;line-height:1.6">${esc(a.text)}</p></div>`;
  }).join("");

  let similar = [];
  try {
    const { films } = await loadSeoFilms(env);
    similar = films
      .filter((f) => f.slug !== film.slug)
      .map((f) => ({ f, d: Math.abs(f.stimulation_score - film.stimulation_score) + Math.abs(f.toddler_safe_score - film.toddler_safe_score) + (f.toddler_safe_score < film.toddler_safe_score ? 2 : 0) }))
      .sort((a, b) => a.d - b.d || b.f.toddler_safe_score - a.f.toddler_safe_score)
      .slice(0, 6)
      .map(({ f }) => f);
  } catch {}

  // The lists this film is on have their own section higher up (filmListSection).
  const on = new Set(listsFor(film).map(([p]) => p));
  const lists = [
    ["/not-scary-films-for-toddlers", LIST_PAGES["/not-scary-films-for-toddlers"].h1],
    ["/calm-films-for-toddlers", LIST_PAGES["/calm-films-for-toddlers"].h1],
    [LOW_STIM_PATH, LOW_STIM_H1],
    ["/films", "All film guides A–Z"],
  ].filter(([p]) => !on.has(p));
  return `
  <div class="section">
    <h2 class="section-title">What age is ${esc(film.title)} suitable for?</h2>
    ${ages}
    <p style="font-size:13px;color:#6B6780">Every child is different, so use this as a starting point. <a href="/how-we-score">How we score</a> · <a href="/stimulation">What is the stimulation score?</a></p>
  </div>
  ${similar.length ? `<div class="section">
    <h2 class="section-title">Similar films for toddlers</h2>
    <div>${similar.map((f) => `<a style="${PILL}" href="/film/${esc(f.slug)}">${esc(f.title)} <span style="color:#6B6780">· ${f.stimulation_score}/5 stim</span></a>`).join("")}</div>
  </div>` : ""}
  <div class="section">
    <h2 class="section-title">More film lists</h2>
    <div>${lists.map(([p, t]) => `<a style="${PILL}" href="${p}">${esc(t)}</a>`).join("")}</div>
  </div>`;
}

export var FILM_GA_SNIPPET = GA_SNIPPET;

// ── Sitemap ────────────────────────────────────────────────────────────────

var STATIC_PATHS = [
  ["/", "1.0"], ["/films", "0.9"], ["/cinema", "0.8"],
  ["/stimulation", "0.8"], ["/how-we-score", "0.7"], ["/about", "0.6"], ["/privacy", "0.2"],
];

// `extra` is [path, priority, lastmod?] rows from other sections (TV shows).
export async function handleSitemap(request, env, extra = []) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    ...STATIC_PATHS.map(([p, pr]) => [p, pr]),
    ...Object.keys(LIST_PAGES).map((p) => [p, "0.8"]),
    ...(await loadSeoFilms(env)).films.map((f) => [`/film/${f.slug}`, f.score_source === "checked" ? "0.7" : "0.6"]),
    ...allSlugs().filter((s) => !FIXED_SCORES?.[s]).map((s) => [`/film/${s}`, "0.6"]),
    ...extra,
  ];
  const seenPaths = new Set();
  urls.splice(0, urls.length, ...urls.filter(([p]) => !seenPaths.has(p) && seenPaths.add(p)));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([p, pr, lastmod]) => {
    const reviewed = lastmod || (p.startsWith("/film/") && FIXED_SCORES?.[p.slice(6)]?.reviewed);
    return `  <url><loc>${SITE}${p}</loc>${reviewed ? `<lastmod>${String(reviewed).slice(0, 10)}</lastmod>` : ""}<priority>${pr}</priority></url>`;
  }).join("\n")}
</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}

function html(body) {
  return new Response(body, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=600" } });
}

export { allSlugs as seoFilmSlugs, shell, esc, jsonLd, breadcrumbs, html, warnLabels };
