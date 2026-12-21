// ─────────────────────────────────────────────────────────────────────────────
// Weekly promotion digest: picks films from the checked scores, adds what's
// on at UK cinemas, and writes ready-to-paste drafts for James to post BY HAND.
//
// Nothing here posts anywhere. Community sites (Mumsnet, Reddit, Facebook
// groups) ban automated or repeated self-promotion, so the drafts are written
// as helpful answers that disclose the site is his, and the email reminds him
// to check each group's rules.
// ─────────────────────────────────────────────────────────────────────────────

const PICKS_PER_WEEK = 3;

// ISO 8601 week number and its year, in UTC.
export function isoWeek(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return { year: d.getUTCFullYear(), week: Math.ceil(((d - yearStart) / 86400000 + 1) / 7) };
}

// A rotating window over a stable list, so each week shows different films
// and the whole pool is covered before any film repeats.
export function rotate(list, weekIndex, n) {
  if (list.length === 0) return [];
  const start = (weekIndex * n) % list.length;
  const out = [];
  for (let i = 0; i < Math.min(n, list.length); i++) out.push(list[(start + i) % list.length]);
  return out;
}

export function filmsFromScores(fixedScores) {
  return Object.entries(fixedScores)
    .map(([slug, f]) => ({ slug, ...f }))
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

const THEMES = [
  {
    id: "calm",
    label: "Calm films for winding down",
    listPath: "/calm-films-for-toddlers",
    filter: (f) => f.stimulation_score <= 2 && f.toddler_safe_score >= 4,
    question: "a calm film that won't wind a toddler up before bed",
  },
  {
    id: "not-scary",
    label: "Films that aren't too scary",
    listPath: "/not-scary-films-for-toddlers",
    filter: (f) => f.toddler_safe_score >= 4,
    question: "a first film that isn't too scary for a toddler",
  },
];

function link(site, path, source, campaign, medium = "community") {
  const u = new URL(path, site);
  u.searchParams.set("utm_source", source);
  u.searchParams.set("utm_medium", medium);
  u.searchParams.set("utm_campaign", campaign);
  return u.toString();
}

function googleRecent(query) {
  // Results from the past week, so James answers live threads, not old ones.
  return `https://www.google.com/search?q=${encodeURIComponent(query)}&tbs=qdr:w`;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function scoreLine(f) {
  return `Safe ${f.toddler_safe_score}/5, Stimulation ${f.stimulation_score}/5, from age ${f.min_age}`;
}

// Short, plain-English reason for a pick, from the checked notes.
// Calm weeks explain the pace; not-scary weeks explain the safety.
function shortNote(f, themeId = "calm") {
  const s = (themeId === "calm" ? f.stim_reason : f.safe_reason) || f.parent_note || f.summary || "";
  const first = s.split(/(?<=[.;])\s/)[0].replace(/[.;]$/, "");
  return first.length > 140 ? first.slice(0, 137).replace(/\s+\S*$/, "") + "..." : first;
}

/**
 * Build the digest.
 * @param {object} p
 * @param {object} p.fixedScores   FIXED_SCORES from src/fixed-scores.js
 * @param {Array}  p.cinema        /api/cinema results (may be empty)
 * @param {Date}   p.now
 * @param {string} p.site          https://littlescreen.app
 * @param {object} [p.indexnow]    last IndexNow summary, from KV
 * @param {string} [p.newsletter]  one line about the weekly email draft (see newsletter.js)
 */
export function buildDigest({ fixedScores, cinema = [], now, site, indexnow = null, newsletter = "" }) {
  const { year, week } = isoWeek(now);
  const weekIndex = year * 53 + week;
  const campaign = `digest-${year}-w${String(week).padStart(2, "0")}`;
  const theme = THEMES[week % THEMES.length];

  const all = filmsFromScores(fixedScores);
  const pool = all.filter(theme.filter);
  const picks = rotate(pool, weekIndex, PICKS_PER_WEEK);

  const cinemaPicks = (cinema || [])
    .filter((c) => c && c.title && (c.certification === "U" || c.certification === "PG"))
    .slice(0, 4);

  const L = (path, source) => link(site, path, source, campaign);
  const pickLines = (source) => picks.map((f) => `- ${f.title} (${f.year}), Safe ${f.toddler_safe_score}/5, Stimulation ${f.stimulation_score}/5: ${shortNote(f, theme.id)}. ${L(`/film/${f.slug}`, source)}`).join("\n");
  const pickNames = picks.map((f) => f.title);
  const namesList = pickNames.length > 1 ? `${pickNames.slice(0, -1).join(", ")} and ${pickNames.at(-1)}` : pickNames[0] || "";

  const weekOf = new Date(now);
  const weekOfLabel = weekOf.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });

  // ── Drafts ──────────────────────────────────────────────────────────────
  const drafts = [
    {
      title: "1. Reply to a parent asking for film ideas (Mumsnet, Reddit)",
      where: "Only reply where someone has asked. Don't start a new thread just to post the link.",
      find: [
        ["Mumsnet threads from the past week", googleRecent("site:mumsnet.com toddler film OR movie scary OR calm")],
        ["Reddit threads from the past week", googleRecent("site:reddit.com UKParenting OR toddlers film OR movie toddler")],
      ],
      text:
`A few that are properly gentle for little ones, if it's ${theme.question}:

${picks.map((f) => `- ${f.title}: ${shortNote(f, theme.id)}`).join("\n")}

Full disclosure, I made a free site that scores films for under-6s on how scary they are and how overstimulating they are (pace, noise, flashing), which is where these come from: ${L(theme.listPath, "community-reply")}`,
    },
    {
      title: "2. Post in a local parents' Facebook group",
      where: "Ask the admin first, or post only in a group that allows recommendations. Once per group, not weekly.",
      find: [],
      text:
`Weekend film ideas for under-5s 🎬

${theme.label}, scored for safety (5 = safest) and stimulation (1 = calmest):

${pickLines("facebook-group")}

I put together a free guide that rates films for toddlers like this, because a U rating doesn't tell you much. No ads or sign-up. Happy to hear what's worked for your little ones too.`,
    },
    {
      title: "3. Short post for your own accounts (WhatsApp status, Instagram story, LinkedIn)",
      where: "Your own audience, so no rules to worry about. Fine to post every week.",
      find: [],
      text:
`This week's calm-ish picks for little ones: ${namesList}. Scored for scariness and stimulation on Little Screen, my free film guide for parents of under-6s: ${L(theme.listPath, "own-social")}`,
    },
  ];

  // ── Plain text ─────────────────────────────────────────────────────────
  const text = [
    `Little Screen: this week's posts, w/c ${weekOfLabel}`,
    "",
    `Theme: ${theme.label}`,
    "",
    newsletter ? `${newsletter}\n` : "",
    "THIS WEEK'S PICKS (checked scores)",
    ...picks.map((f) => `- ${f.title} (${f.year}): ${scoreLine(f)}. ${shortNote(f, theme.id)}.`),
    "",
    cinemaPicks.length ? "AT UK CINEMAS NOW (U/PG; scores are AI estimates, not checked)" : "",
    ...cinemaPicks.map((c) => `- ${c.title} (${c.certification})${c.toddler_safe_score ? `: Safe ${c.toddler_safe_score}/5, Stimulation ${c.stimulation_score}/5` : ""}`),
    cinemaPicks.length ? `  ${L("/cinema", "own-social")}` : "",
    "",
    "DRAFTS TO POST BY HAND",
    ...drafts.flatMap((d) => [
      "",
      d.title,
      `Where: ${d.where}`,
      ...d.find.map(([label, url]) => `Find threads: ${label}: ${url}`),
      "---",
      d.text,
      "---",
    ]),
    "",
    "RULES OF THUMB",
    "- Say it's your site every time.",
    "- Answer the question that was asked; the link is a footnote.",
    "- Don't paste the same text in lots of places on the same day.",
    "- Links carry utm tags, so GA4 > Acquisition > Traffic acquisition shows which posts brought visitors.",
    "",
    indexnow ? `Search engines: ${indexnowLine(indexnow)}` : "",
  ].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");

  // ── HTML ───────────────────────────────────────────────────────────────
  const e = escapeHtml;
  const linkify = (s) => e(s).replace(/https:\/\/[^\s<]+/g, (u) => `<a href="${u}">${u}</a>`);
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#222;max-width:640px;margin:0 auto;padding:16px;line-height:1.5">
<h1 style="font-size:20px;margin:0 0 4px">Little Screen: this week's posts</h1>
<p style="color:#666;margin:0 0 16px">Week of ${e(weekOfLabel)}. Theme: <strong>${e(theme.label)}</strong></p>
${newsletter ? `<p style="background:#FBE3CC;border-radius:8px;padding:10px 12px;margin:0 0 16px"><strong>${e(newsletter)}</strong></p>` : ""}

<h2 style="font-size:16px">This week's picks <span style="font-weight:normal;color:#666">(checked scores)</span></h2>
<ul>${picks.map((f) => `<li><a href="${e(L(`/film/${f.slug}`, "digest"))}"><strong>${e(f.title)}</strong></a> (${f.year})<br><span style="color:#555">${e(scoreLine(f))}. ${e(shortNote(f, theme.id))}.</span></li>`).join("")}</ul>

${cinemaPicks.length ? `<h2 style="font-size:16px">At UK cinemas now <span style="font-weight:normal;color:#666">(U/PG; AI estimates, not checked)</span></h2>
<ul>${cinemaPicks.map((c) => `<li>${e(c.title)} (${e(c.certification)})${c.toddler_safe_score ? `: Safe ${e(c.toddler_safe_score)}/5, Stimulation ${e(c.stimulation_score)}/5` : ""}</li>`).join("")}</ul>` : ""}

<h2 style="font-size:16px">Drafts to post by hand</h2>
${drafts.map((d) => `<h3 style="font-size:15px;margin:16px 0 4px">${e(d.title)}</h3>
<p style="margin:0 0 6px;color:#555"><em>${e(d.where)}</em></p>
${d.find.length ? `<p style="margin:0 0 6px">Find threads: ${d.find.map(([label, url]) => `<a href="${e(url)}">${e(label)}</a>`).join(" · ")}</p>` : ""}
<pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-family:inherit;background:#f6f4ef;border-left:3px solid #c9b98f;padding:10px 12px;margin:0">${linkify(d.text)}</pre>`).join("\n")}

<h2 style="font-size:16px">Rules of thumb</h2>
<ul>
<li>Say it's your site every time.</li>
<li>Answer the question that was asked; the link is a footnote.</li>
<li>Don't paste the same text in lots of places on the same day.</li>
<li>Links carry utm tags, so GA4 &gt; Acquisition &gt; Traffic acquisition shows which posts brought visitors.</li>
</ul>
${indexnow ? `<p style="color:#666;font-size:13px">Search engines: ${e(indexnowLine(indexnow))}</p>` : ""}
</body></html>`;

  return {
    subject: `Little Screen: this week's posts (w/c ${weekOfLabel})`,
    text,
    html,
    meta: { campaign, theme: theme.id, picks: picks.map((f) => f.slug), cinema: cinemaPicks.length },
  };
}

function indexnowLine(s) {
  if (s.error) return `IndexNow last failed on ${s.at.slice(0, 10)}: ${s.error}`;
  return `IndexNow last ran ${s.at.slice(0, 10)}; ${s.submitted} new or changed page(s) sent, ${s.total} in the sitemap.`;
}
