// ─────────────────────────────────────────────────────────────────────────────
// Film rules: one place that decides what a film result is allowed to say.
//
// The model only supplies raw material (two scores, tags, short text). Everything
// a parent reads as a judgement — the verdict, its label and any age warning —
// is worked out here from the Safety score with fixed thresholds, so the model
// can never say "Suitable" next to a 3 or "Not recommended" next to a 4.
// Tags are checked against fixed lists; anything else is dropped.
// ─────────────────────────────────────────────────────────────────────────────

// Thresholds (Safety score → verdict). Match /how-we-score.
//   4–5  great    "Suitable"
//   3    good     "Watch together"
//   1–2  caution  "Caution"  + age warning
export const VERDICTS = {
  great:   { label: "Suitable",       age_warning: null },
  good:    { label: "Watch together", age_warning: null },
  caution: { label: "Caution",        age_warning: "Not recommended for under 5s" },
};

export function verdictFor(safeScore) {
  const n = clampScore(safeScore);
  if (n === null) return null;
  return n >= 4 ? "great" : n === 3 ? "good" : "caution";
}

// Suggested youngest age, kept inside the band the verdict allows so the page
// title ("Age 4+"), the badge and the age warning can never disagree:
//   Suitable (4–5) → 2 or 3   Watch together (3) → 3 or 4   Caution (1–2) → 5
// A checked min_age or high stimulation can move it within the band only.
const AGE_BANDS = { great: [2, 3], good: [3, 4], caution: [5, 5] };
export function suggestedAge(film) {
  const s = clampScore(film?.toddler_safe_score);
  if (s === null) return null;
  const [lo, hi] = AGE_BANDS[verdictFor(s)];
  let age = typeof film.min_age === "number" ? film.min_age
    : s >= 5 ? 2 : s === 4 ? 3 : s === 3 ? 4 : 5;
  const t = clampScore(film.stimulation_score) || 0;
  if (t >= 4) age = Math.max(age, 3);
  if (t >= 5) age = Math.max(age, 4);
  const banded = Math.min(hi, Math.max(lo, age));
  // A hand-set (checked) minimum age is a floor: the band can raise it, never lower it.
  return typeof film.min_age === "number" ? Math.max(banded, film.min_age) : banded;
}

export const POSITIVE_TAGS = {
  happy_ending: "Happy ending", friendship: "Friendship", educational: "Educational",
  funny: "Funny", moral_lesson: "Moral lesson", gentle_pace: "Gentle pace",
  music_songs: "Music and songs", animals: "Animals", adventure: "Adventure",
  nature: "Nature", magic: "Magic and fantasy", short: "Under 60 mins",
};
export const WARNING_TAGS = {
  death_of_parent: "Parent death", death_of_pet: "Pet death", scary_villain: "Scary villain",
  loud_intense: "Loud or intense scenes", sad_ending: "Sad ending",
  separation_anxiety: "Separation themes", nightmares: "Nightmare potential",
  animal_peril: "Animal in peril", conflict: "Lots of conflict", loud_music: "Jarring music",
};

// Free-text tags older cached results (and the old cinema prompt) produced.
// Mapped onto the fixed lists where the meaning is clear; the rest are dropped.
const TAG_SYNONYMS = {
  music: "music_songs", songs: "music_songs", musical: "music_songs",
  family: "friendship", kindness: "moral_lesson", perseverance: "moral_lesson",
  humor: "funny", humour: "funny", comedy: "funny", silly_humour: "funny", silly_humor: "funny", slapstick_comedy: "funny",
  animal_characters: "animals", fantasy: "magic", gentle: "gentle_pace", calm: "gentle_pace",
  scary_monsters: "scary_villain", villain: "scary_villain", scary_villains: "scary_villain",
  loud_noises: "loud_intense", frequent_loud_noises: "loud_intense", intense_action: "loud_intense",
  intense_scares: "nightmares", scary_scenes: "nightmares",
  peril: "animal_peril", sadness: "sad_ending", separation: "separation_anxiety",
  loud_music: "loud_music", jarring_music: "loud_music", violence: "conflict", slapstick_violence: "conflict",
};

function tagKey(t) {
  return String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function cleanTags(tags, allowed) {
  if (!Array.isArray(tags)) return [];
  const out = [];
  for (const t of tags) {
    let k = tagKey(t);
    if (!allowed[k]) k = TAG_SYNONYMS[k];
    if (k && allowed[k] && !out.includes(k)) out.push(k);
  }
  return out;
}

export function clampScore(v) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : null;
}

// House style for generated text that code can enforce safely: no em/en
// dashes and at most `maxSentences` sentences. Superlatives are banned in the
// prompt (WRITING_RULES); deleting words here would mangle sentences.
// Sentences the old prompts bolted onto summaries; dropped from stored text.
const STOCK_SENTENCES = /[^.!?]*(calm, gentle pace ideal for sensitive|positive note that the film|high visual\/audio stimulation|disclaimer)[^.!?]*[.!?]/gi;
// Runtimes come from TMDB only, never from generated prose.
const RUNTIME_PROSE = /[^.!?]*\b\d+[- ]?(minute|min)s?\b[^.!?]*[.!?]/gi;
const US_TO_UK = {
  color: "colour", colors: "colours", colorful: "colourful", colored: "coloured", watercolor: "watercolour",
  watercolors: "watercolours", favorite: "favourite", favorites: "favourites", center: "centre",
  theater: "theatre", theaters: "theatres", behavior: "behaviour", humor: "humour", neighbor: "neighbour",
  neighbors: "neighbours", gray: "grey", mom: "mum", moms: "mums", realize: "realise", realizes: "realises",
  apologize: "apologise", organize: "organise", traveling: "travelling", cozy: "cosy", pajamas: "pyjamas",
};
const US_WORDS = new RegExp("\\b(" + Object.keys(US_TO_UK).join("|") + ")\\b", "gi");
function matchCase(src, dst) {
  return src[0] === src[0].toUpperCase() ? dst[0].toUpperCase() + dst.slice(1) : dst;
}

export function cleanText(s, maxSentences = 2) {
  if (typeof s !== "string") return "";
  let t = s
    .replace(/\s*[\u2014\u2013]\s*/g, ", ")   // em/en dash → comma
    .replace(/\s+--\s+/g, ", ")
    .replace(STOCK_SENTENCES, "")
    .replace(RUNTIME_PROSE, "")
    .replace(US_WORDS, (w) => matchCase(w, US_TO_UK[w.toLowerCase()]))
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/,\s*,/g, ",")
    .trim();
  if (maxSentences) {
    const parts = t.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [t];
    t = parts.slice(0, maxSentences).join("").trim();
  }
  return t;
}

// Takes whatever the model (or the cache) gave us and returns a film the site
// is allowed to show. Scores outside 1–5 are rejected (null), never guessed.
export function normaliseFilm(film) {
  if (!film || typeof film !== "object" || Array.isArray(film) || film.error) return film;
  const out = { ...film };
  out.toddler_safe_score = clampScore(film.toddler_safe_score);
  out.stimulation_score  = clampScore(film.stimulation_score);
  if (out.toddler_safe_score === null) delete out.toddler_safe_score;
  if (out.stimulation_score === null)  delete out.stimulation_score;
  const v = verdictFor(out.toddler_safe_score);
  if (v) {
    out.verdict       = v;
    out.verdict_label = VERDICTS[v].label;
    out.age_warning   = VERDICTS[v].age_warning;
  } else {
    delete out.verdict; delete out.verdict_label; delete out.age_warning;
  }
  out.positive_tags = cleanTags(film.positive_tags, POSITIVE_TAGS);
  out.warning_tags  = cleanTags(film.warning_tags, WARNING_TAGS);
  if (film.summary)         out.summary         = cleanText(film.summary, 2);
  if (film.parent_note)     out.parent_note     = cleanText(film.parent_note, 1);
  if (film.why_recommended) out.why_recommended = cleanText(film.why_recommended, 1);
  return out;
}

// ── Prompt rules shared by every prompt that scores a film ──────────────────

export const SAFETY_RUBRIC = `SAFETY SCORE RUBRIC (toddler_safe_score, for a 2 to 4 year old):
5 = No real concerns. Nothing likely to upset a toddler (e.g. The Gruffalo, Room on the Broom).
4 = Very mild. Brief, quickly resolved peril or a sad moment. MOST gentle films made for young children belong here (e.g. Paddington 2, Toy Story 2).
3 = Some scary or sad moments: a frightening villain, a death, or a tense set piece. Watch together (e.g. Frozen, Finding Nemo).
2 = Sustained peril or an upsetting death on screen. Better for 5+ (e.g. The Lion King, Tangled).
1 = Not suitable for under 5s.
Do not drop a gentle film to 3 for a single mild moment; do not raise a film with a frightening villain above 3.`;

export const WRITING_RULES = `WRITING RULES for summary, parent_note and why_recommended: plain British English with British spelling (colour, favourite, mum); never mention the running time or a number of minutes; no em dashes or en dashes; no superlatives or hype words (no "masterpiece", "magical", "must-see", "perfect"); summary is at most two sentences; parent_note is one sentence; say what happens, not how good it is.`;

// JSON Schema for Gemini structured output (generationConfig.responseJsonSchema).
// The integer ranges and tag enums mean an out-of-rubric answer is rejected
// by the API itself; normaliseFilm() checks again on our side.
export function filmJsonSchema({ withMeta = true, withWhy = false } = {}) {
  const props = {
    toddler_safe_score: { type: "integer", minimum: 1, maximum: 5 },
    stimulation_score:  { type: "integer", minimum: 1, maximum: 5 },
    summary:            { type: "string" },
    parent_note:        { type: "string" },
    positive_tags:      { type: "array", items: { type: "string", enum: Object.keys(POSITIVE_TAGS) } },
    warning_tags:       { type: "array", items: { type: "string", enum: Object.keys(WARNING_TAGS) } },
  };
  const required = ["toddler_safe_score", "stimulation_score", "summary", "parent_note", "positive_tags", "warning_tags"];
  if (withMeta) {
    Object.assign(props, {
      title:               { type: "string" },
      year:                { type: "integer" },
      runtime_mins:        { type: "integer" },
      emoji:               { type: "string" },
      streaming_platforms: { type: "array", items: { type: "string" } },
    });
    required.unshift("title", "year");
  }
  if (withWhy) { props.why_recommended = { type: "string" }; required.push("why_recommended"); }
  return { type: "object", properties: props, required };
}

// ── Streaming links ──────────────────────────────────────────────────────────
// TMDB tells us which UK services carry a film but not the film's address on
// each service, so each link opens that service's own search for the exact
// title (never Google, never a generic storefront). Services we don't have a
// search address for use the film's TMDB "where to watch" page instead.
// Amazon links carry the Associates tag when AMAZON_ASSOCIATE_TAG is set.
export const PLATFORM_SEARCH = {
  "Netflix":            (q) => `https://www.netflix.com/search?q=${q}`,
  "Disney+":            (q) => `https://www.disneyplus.com/en-gb/search?q=${q}`,
  "Amazon Prime Video": (q, tag) => `https://www.amazon.co.uk/s?k=${q}&i=instant-video${tag ? `&tag=${encodeURIComponent(tag)}` : ""}`,
  "Apple TV+":          (q) => `https://tv.apple.com/gb/search?term=${q}`,
  "BBC iPlayer":        (q) => `https://www.bbc.co.uk/iplayer/search?q=${q}`,
  "Channel 4":          (q) => `https://www.channel4.com/search?q=${q}`,
  "ITVX":               (q) => `https://www.itv.com/watch/search?q=${q}`,
  "MUBI":               (q) => `https://mubi.com/en/gb/search/films?query=${q}`,
};
// US addresses, for visitors who chose US (src/region.js). Services without a
// known search address (HBO Max, Peacock, PBS Kids...) use TMDB's US page.
export const US_PLATFORM_SEARCH = {
  "Netflix":            PLATFORM_SEARCH["Netflix"],
  "Disney+":            (q) => `https://www.disneyplus.com/search?q=${q}`,
  "Hulu":               (q) => `https://www.hulu.com/search?q=${q}`,
  "Amazon Prime Video": (q) => `https://www.amazon.com/s?k=${q}&i=instant-video`,
  "Apple TV+":          (q) => `https://tv.apple.com/us/search?term=${q}`,
  "MUBI":               (q) => `https://mubi.com/en/us/search/films?query=${q}`,
};
export function platformUrl(name, title, tmdbId, amazonTag, region = "uk", kind = "film") {
  if (region === "us") {
    const us = US_PLATFORM_SEARCH[name];
    if (us && title) return us(encodeURIComponent(title));
    return tmdbId ? `https://www.themoviedb.org/${kind === "tv" ? "tv" : "movie"}/${tmdbId}/watch?locale=US` : null;
  }
  const make = PLATFORM_SEARCH[name];
  if (make && title) return make(encodeURIComponent(title), amazonTag);
  return tmdbId ? `https://www.themoviedb.org/movie/${tmdbId}/watch?locale=GB` : null;
}
