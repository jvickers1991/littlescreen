// ─────────────────────────────────────────────────────────────────────────────
// Weekly email ("one calm film for the weekend"), drafted in Buttondown.
//
// Every Monday this creates the week's email as a DRAFT in Buttondown. It is
// never sent from here: James reads it in Buttondown and presses send (or
// schedules it for Friday). The Monday digest says whether the draft is ready
// and how many confirmed subscribers there are against the target.
//
// The film comes from the checked scores only (never AI estimates), from the
// calm pool: Stimulation 1-2 and Safety 4-5.
// ─────────────────────────────────────────────────────────────────────────────

import { isoWeek, rotate, filmsFromScores } from "./digest.js";

const API = "https://api.buttondown.com/v1";
const VERSION = "2026-11-10";
export const SUBSCRIBER_TARGET = { count: 25, by: "15 Feb 2027" };

const calm = (f) => f.stimulation_score <= 2 && f.toddler_safe_score >= 4;

const stimWord = (n) => (n <= 2 ? "calm and gentle" : n === 3 ? "moderate pace" : n === 4 ? "high energy" : "very intense");
const safeWord = (n) => (n >= 4 ? "very safe" : n === 3 ? "generally safe" : n === 2 ? "some concerns" : "not recommended");
const sentence = (s) => { const t = String(s || "").trim().replace(/[.;]$/, ""); return t ? `${t}.` : ""; };
// Markdown link text must not break out of [ ].
const mdText = (s) => String(s).replace(/[[\]]/g, "");

export function buildNewsletter({ fixedScores, now, site }) {
  const { year, week } = isoWeek(now);
  const campaign = `newsletter-${year}-w${String(week).padStart(2, "0")}`;
  const pool = filmsFromScores(fixedScores).filter(calm);
  const [main, ...more] = rotate(pool, year * 53 + week, 3);
  if (!main) return null;

  const link = (path) => {
    const u = new URL(path, site);
    u.searchParams.set("utm_source", "newsletter");
    u.searchParams.set("utm_medium", "email");
    u.searchParams.set("utm_campaign", campaign);
    return u.toString();
  };

  const body = [
    `This weekend's calm pick is **${mdText(main.title)}** (${main.year}).`,
    "",
    `- **Stimulation ${main.stimulation_score}/5**, ${stimWord(main.stimulation_score)}. ${sentence(main.stim_reason)}`,
    `- **Safety ${main.toddler_safe_score}/5**, ${safeWord(main.toddler_safe_score)}. ${sentence(main.safe_reason)}`,
    `- **Youngest age we'd suggest:** ${main.min_age}`,
    "",
    `[See the full scores, what to watch out for and where to stream it](${link(`/film/${main.slug}`)})`,
    "",
    ...(more.length
      ? [
          "**Two more, if that one's already on repeat**",
          "",
          ...more.map((f) => `- [${mdText(f.title)}](${link(`/film/${f.slug}`)}) (${f.year}), Stimulation ${f.stimulation_score}/5, Safety ${f.toddler_safe_score}/5. ${sentence(f.stim_reason)}`),
          "",
        ]
      : []),
    `Every film here has a checked score: we score it against a written rubric, starting from the BBFC's advice. [How we score](${link("/how-we-score")})`,
    "",
    `Know a parent who'd like this? Forward it on. They can sign up at [littlescreen.app](${link("/")}).`,
  ].join("\n");

  return {
    subject: `Calm film for the weekend: ${main.title}`,
    body,
    meta: { campaign, film: main.slug, more: more.map((f) => f.slug) },
  };
}

function headers(env) {
  return { Authorization: `Token ${env.BUTTONDOWN_API_KEY}`, "X-API-Version": VERSION, "Content-Type": "application/json" };
}

// Creates this week's draft once. Returns a short status for the digest.
export async function prepareNewsletter(env, { fixedScores, now, site }, fetchImpl = fetch) {
  if (!env.BUTTONDOWN_API_KEY) return { status: "off" };
  const nl = buildNewsletter({ fixedScores, now, site });
  if (!nl) return { status: "error", error: "no calm films in the checked scores" };

  const subscribers = await subscriberCount(env, fetchImpl);
  const doneKey = `newsletter:draft:${nl.meta.campaign}`;
  const done = await env.PROMO.get(doneKey);
  if (done) return { status: "exists", subject: nl.subject, subscribers };

  try {
    const res = await fetchImpl(`${API}/emails`, {
      method: "POST",
      headers: headers(env),
      // status "draft": never sent from here.
      body: JSON.stringify({ subject: nl.subject, body: nl.body, status: "draft" }),
    });
    if (!res.ok) {
      const text = (await res.text().catch(() => "")).slice(0, 200);
      return { status: "error", error: `Buttondown ${res.status} ${text}`, subscribers };
    }
    const data = await res.json().catch(() => ({}));
    await env.PROMO.put(doneKey, JSON.stringify({ id: data.id || null, at: now.toISOString() }), { expirationTtl: 60 * 60 * 24 * 60 });
    return { status: "created", subject: nl.subject, subscribers };
  } catch (err) {
    return { status: "error", error: String(err?.message || err), subscribers };
  }
}

// Confirmed subscribers only (type "regular"); null if it can't be read.
export async function subscriberCount(env, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`${API}/subscribers?type=regular`, { headers: headers(env) });
    if (!res.ok) return null;
    const data = await res.json();
    return Number.isInteger(data?.count) ? data.count : null;
  } catch {
    return null;
  }
}

// One line for the digest.
export function newsletterLine(n) {
  if (!n || n.status === "off") return "";
  const subs = Number.isInteger(n.subscribers)
    ? ` Subscribers: ${n.subscribers} confirmed (target ${SUBSCRIBER_TARGET.count} by ${SUBSCRIBER_TARGET.by}).`
    : "";
  if (n.status === "created") return `Weekly email: draft "${n.subject}" is waiting in Buttondown (Emails, Drafts). Read it and send it, or schedule it for Friday.${subs}`;
  if (n.status === "exists") return `Weekly email: this week's draft "${n.subject}" was already created. Check it's been sent.${subs}`;
  if (n.status === "preview") return `Weekly email: preview only, no draft created.${subs}`;
  return `Weekly email: couldn't create this week's draft (${n.error}). Write it by hand this week.${subs}`;
}
