// ─────────────────────────────────────────────────────────────────────────────
// /low-stimulation-movies-and-shows: every checked film and TV show, grouped by
// Stimulation Score.
//
// How it differs from /calm-films-for-toddlers and /calm-tv-shows-for-toddlers:
// those are pick lists of one kind each. This one covers films and TV together,
// says why each very calm title scored 1, and also answers "is Cars low
// stimulation?" for the titles that are NOT calm. Keep it that way, so the
// pages don't compete for the same searches. It says "movies" on purpose: that
// is the word US parents search with.
//
// Checked titles only. Every group, count and the "Quick answer" come from the
// scores, so a newly checked title joins by itself. No KV reads.
// ─────────────────────────────────────────────────────────────────────────────

import { FIXED_SCORES } from "./fixed-scores.js";
import { allTvShows, TV_REVIEWED } from "./tv-shows.js";
import { suggestedAge } from "./film-rules.js";
import { runtimeOf } from "./list-topics.js";
import { madeAttr, madeFilterBar } from "./made-in.js";
import { shell, esc, breadcrumbs, html, LOW_STIM_PATH, LOW_STIM_H1 } from "./seo.js";

const SITE = "https://littlescreen.app";

const byTitle = (a, b) => a.title.replace(/^the /i, "").localeCompare(b.title.replace(/^the /i, ""));
const byScore = (a, b) => a.stimulation_score - b.stimulation_score || byTitle(a, b);

export function lowStimGroups() {
  const all = [
    ...allTvShows().map((s) => ({ ...s, kind: "tv" })),
    ...Object.entries(FIXED_SCORES).map(([slug, f]) => ({ ...f, slug, kind: "film" })),
  ];
  const pick = (test) => all.filter(test).sort(byScore);
  const calm = (kind, score) => pick((t) => t.kind === kind && t.stimulation_score === score && t.toddler_safe_score >= 4);
  return {
    all,
    calmShows: calm("tv", 1),
    calmMovies: calm("film", 1),
    gentleShows: calm("tv", 2),
    gentleMovies: calm("film", 2),
    calmButScary: pick((t) => t.stimulation_score <= 2 && t.toddler_safe_score < 4),
    middle: pick((t) => t.stimulation_score === 3),
    high: pick((t) => t.stimulation_score >= 4),
  };
}

const href = (t) => `/${t.kind === "tv" ? "tv" : "film"}/${t.slug}`;
const ageOf = (t) => suggestedAge(t) ?? 5;

// A title with the reason for its score.
function row(t) {
  const mins = t.kind === "film" ? runtimeOf(t) : null;
  return `<li${madeAttr(t.kind, t.slug, t)}><a href="${href(t)}">${esc(t.title)}</a> <span class="meta">Age ${ageOf(t)}+${mins ? ` · ${mins} mins` : ""}</span><p>${esc(t.stim_reason)}</p></li>`;
}

// A title with its score only, for the longer lists.
function item(t) {
  return `<li${madeAttr(t.kind, t.slug, t)}><a href="${href(t)}">${esc(t.title)}</a> <span class="meta">${t.kind === "tv" ? "TV · " : ""}${t.stimulation_score}/5 · age ${ageOf(t)}+</span></li>`;
}

const section = (id, h2, intro, titles, render) => (titles.length ? `<section><h2 id="${id}">${h2}</h2>
<p class="lede">${intro}</p>
<ul class="${render === row ? "rows" : "az"}">${titles.map(render).join("")}</ul></section>` : "");

const names = (list, n) => {
  const t = list.slice(0, n).map((x) => x.title);
  return t.length < 2 ? t.join("") : `${t.slice(0, -1).join(", ")} and ${t[t.length - 1]}`;
};

export function handleLowStimPage() {
  const path = LOW_STIM_PATH;
  const g = lowStimGroups();
  // Full-length films first in the quick answer: most of the rest are half-hour shorts.
  const longest = [...g.calmMovies].sort((a, b) => (runtimeOf(b) ?? 90) - (runtimeOf(a) ?? 90) || byTitle(a, b));
  const listed = [...g.calmShows, ...g.calmMovies, ...g.gentleShows, ...g.gentleMovies];
  const ld = [
    breadcrumbs([["Little Screen", "/"], [LOW_STIM_H1, path]]),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: LOW_STIM_H1,
      numberOfItems: listed.length,
      itemListElement: listed.map((t, i) => ({ "@type": "ListItem", position: i + 1, url: SITE + href(t), name: t.title })),
    },
  ];
  const body = `<nav class="crumbs"><a href="/">Home</a> › ${esc(LOW_STIM_H1)}</nav>
<h1>${esc(LOW_STIM_H1)}</h1>
<p class="lede">Low stimulation means a slow pace, few quick cuts, soft sound and plain, uncluttered pictures. We score every title from 1 (very calm) to 5 (very intense). These are the calmest of the ${g.all.length} movies and shows we've checked, followed by the ones that aren't calm.</p>
<p class="answer"><strong>Quick answer:</strong> the lowest stimulation shows we've checked include ${esc(names(g.calmShows, 4))}. For movies, try ${esc(names(longest, 4))}. All of them score 1 out of 5.</p>
<ul class="more"><li><a href="#shows">Calmest shows</a></li><li><a href="#movies">Calmest movies</a></li><li><a href="#gentle-shows">Gentle shows</a></li><li><a href="#gentle-movies">Gentle movies</a></li><li><a href="#not-low">Not low stimulation</a></li></ul>
${madeFilterBar("both")}
${section("shows", "The lowest stimulation shows", "These score 1 out of 5, with the reason for each.", g.calmShows, row)}
${section("movies", "The lowest stimulation movies", "These also score 1 out of 5. Many are half an hour or less, which suits a first movie.", g.calmMovies, row)}
${section("gentle-shows", "Gentle shows", "These score 2 out of 5: a steady pace with short busy moments.", g.gentleShows, item)}
${section("gentle-movies", "Gentle movies", "These score 2 out of 5 too, and 4 or 5 for toddler safety.", g.gentleMovies, item)}
${section("calm-but-scary", "Calm, but with scary or sad parts", "Low stimulation doesn't mean nothing frightening happens. These are slow and quiet enough, but score 3 or less for toddler safety.", g.calmButScary, item)}
${section("in-between", "In between", "These score 3 out of 5, so they aren't low stimulation: loud or fast scenes, balanced by quiet ones.", g.middle, item)}
${section("not-low", "Not low stimulation", "These score 4 or 5 out of 5: fast cuts, loud music or near-constant action. That isn't bad in itself, but they suit the daytime better than winding down.", g.high, item)}
<div class="note" style="margin-top:32px"><strong>How we decide.</strong> There is no official rating for stimulation. These scores are our own judgements, made with AI help against one published set of rules. <a href="/how-we-score">How we score</a> · <a href="/stimulation">What the research says</a></div>
<h2>More calm lists</h2>
<ul class="more"><li><a href="/calm-films-for-toddlers">Calm films for toddlers</a></li><li><a href="/calm-tv-shows-for-toddlers">Calm TV shows for toddlers</a></li><li><a href="/short-films-for-toddlers">Short films for toddlers</a></li><li><a href="/overstimulating-kids-tv-shows">The most stimulating kids' TV shows</a></li><li><a href="/films">All film guides A–Z</a></li><li><a href="/tv">All TV show guides A–Z</a></li></ul>`;
  return html(shell({
    title: "Low stimulation movies and shows for toddlers, scored 1 to 5",
    description: `${g.all.length} kids' movies and TV shows scored for pace, noise and visual intensity. See the calmest ones for toddlers, and which popular ones aren't low stimulation.`,
    path, ld, body,
    head: "<style>.az .meta{color:#6B6780;font-size:13px}</style>",
  }));
}

export const lowStimSitemapRows = () => [[LOW_STIM_PATH, "0.8", TV_REVIEWED]];
