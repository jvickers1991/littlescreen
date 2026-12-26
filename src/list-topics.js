// ─────────────────────────────────────────────────────────────────────────────
// Topic list pages: lists built around what UK parents search for, such as
// "least scary Disney films" or "Julia Donaldson films in order".
//
// Topics were picked from Google's UK autocomplete (2026-12-23). The older
// lists in src/seo.js answer "how old / how calm / how scary"; these answer a
// different question, so the two sets don't compete for the same searches.
//
// Rules:
//  - Only checked films (src/fixed-scores.js) appear. Scores, ages, order and
//    the "Quick answer" are worked out from those scores, never typed in here.
//  - What IS typed in here is story fact: which studio, who dies, whether there
//    is a villain. Those were checked against each film's Wikipedia plot and our
//    BBFC-based notes on 2026-12-23. Tags are not enough: Monsters, Inc. has no
//    scary_villain tag but it does have a villain.
//
// A page is { h1, title, description, intro, answer(films), groups[] }.
// A group is { h2, intro, slugs | filter, sort, line(f), compact }.
// src/seo.js renders them and adds them to LIST_PAGES, /films and the sitemap.
// ─────────────────────────────────────────────────────────────────────────────

import { suggestedAge } from "./film-rules.js";

const age = (f) => suggestedAge(f) ?? 5;
const byGentlest = (a, b) => age(a) - age(b) || b.toddler_safe_score - a.toddler_safe_score
  || a.stimulation_score - b.stimulation_score || a.title.localeCompare(b.title);

const watchFor = (f) => (f.scary_moments?.length ? { label: "Watch out for", text: f.scary_moments.join(". ") + "." } : null);

// "Up, Coco and Luca"
function names(films, max = 4) {
  const t = films.slice(0, max).map((f) => f.title);
  return t.length < 2 ? t.join("") : `${t.slice(0, -1).join(", ")} and ${t[t.length - 1]}`;
}

// ── Studios ────────────────────────────────────────────────────────────────

// Disney films that aren't Pixar.
export const DISNEY = [
  "winnie-the-pooh", "the-many-adventures-of-winnie-the-pooh", "the-tigger-movie", "christopher-robin",
  "mary-poppins", "mary-poppins-returns", "the-jungle-book", "the-aristocats", "peter-pan", "lilo-stitch",
  "encanto", "frozen", "frozen-ii", "moana", "moana-2", "wish", "the-little-mermaid", "beauty-and-the-beast",
  "aladdin", "hercules", "mulan", "tangled", "the-princess-and-the-frog", "the-lion-king", "bambi", "dumbo",
  "lady-and-the-tramp", "one-hundred-and-one-dalmatians", "snow-white-and-the-seven-dwarfs",
  "the-fox-and-the-hound", "zootropolis", "zootropolis-2", "bolt", "big-hero-6", "wreck-it-ralph",
  "ralph-breaks-the-internet", "raya-and-the-last-dragon", "meet-the-robinsons",
];

export const PIXAR = [
  "toy-story", "toy-story-2", "toy-story-3", "toy-story-4", "a-bug-s-life", "monsters-inc",
  "monsters-university", "finding-nemo", "finding-dory", "the-incredibles", "incredibles-2", "cars", "cars-2",
  "cars-3", "ratatouille", "wall-e", "up", "brave", "inside-out", "inside-out-2", "the-good-dinosaur", "coco",
  "onward", "luca", "turning-red", "lightyear", "elemental", "elio", "soul", "hoppers", "toy-story-5",
];

// "For a 2 year old, start with…" worked out from the scores.
function studioAnswer(films, studio) {
  const sorted = [...films].sort(byGentlest);
  const two = sorted.filter((f) => age(f) <= 2), three = sorted.filter((f) => age(f) === 3);
  const later = sorted.filter((f) => f.toddler_safe_score <= 2);
  return [
    two.length ? `For a 2 year old, start with ${names(two)}.` : `We don't suggest any ${studio} film for a 2 year old.`,
    three.length ? `From 3, the gentlest are ${names(three)}.` : "",
    later.length ? `Leave ${names(later)} until at least 5.` : "",
  ].filter(Boolean).join(" ");
}

// ── Films with no villain ──────────────────────────────────────────────────

// Nobody in the film is out to hurt or trap anyone. The text says where the
// tension comes from instead.
export const NO_VILLAIN = {
  "the-tiger-who-came-to-tea": "A tiger eats everything in the house, and stays polite throughout.",
  "the-snowman": "No baddie, but the snowman has melted at the end.",
  "the-snowman-and-the-snowdog": "No baddie, but the boy's old dog dies near the start.",
  "we-re-going-on-a-bear-hunt": "The bear chases the family home, and turns out to be lonely.",
  "the-snail-and-the-whale": "The whale is stranded on a beach until the village helps.",
  "the-smeds-and-the-smoos": "Two families who don't get on, and learn to.",
  "winnie-the-pooh": "The friends are scared of the Backson, a creature they have imagined.",
  "the-many-adventures-of-winnie-the-pooh": "A storm, a flood and a strange dream about Heffalumps.",
  "the-tigger-movie": "Tigger feels alone while he looks for his family, and there is an avalanche.",
  "my-neighbour-totoro": "The girls' mother is ill in hospital, and Mei goes missing for a while.",
  "peppa-pig-my-first-cinema-experience": "Everyday Peppa stories with songs.",
  "the-peanuts-movie": "Charlie Brown is shy. Snoopy chases the Red Baron's plane in daydreams.",
  "ponyo": "A huge storm. Ponyo's father wants her back home, but he isn't a baddie.",
  "kiki-s-delivery-service": "Kiki loses confidence in her magic, and a friend needs rescuing at the end.",
  "mary-poppins": "A grumpy bank and a strict father who softens.",
  "finding-dory": "Dory is lost and looking for her parents. A giant squid gives chase once.",
  "inside-out": "Riley is unhappy after moving house, and an imaginary friend fades away.",
  "encanto": "The family's magic is failing. The upset comes from an argument, not a baddie.",
  "inside-out-2": "Anxiety takes over for a while. She means well.",
};

// ── Disney and Pixar films where a parent dies ─────────────────────────────

export const PARENT_DIES = {
  "bambi": "Bambi's mother is shot by a hunter. You hear it rather than see it.",
  "the-lion-king": "Simba's father, Mufasa, is thrown into a stampede. Simba finds his body.",
  "finding-nemo": "Nemo's mother and the other eggs are taken by a barracuda in the first few minutes.",
  "frozen": "Anna and Elsa's parents are lost at sea early on.",
  "the-fox-and-the-hound": "Tod's mother is chased and shot by hunters at the very start.",
  "the-good-dinosaur": "Arlo's father is swept away in a flash flood in front of him.",
  "christopher-robin": "Christopher's father dies while he is away at school, shown briefly near the start.",
  "the-princess-and-the-frog": "Tiana's father is in the opening scenes and has died by the time she is grown up.",
};
export const PARENT_ALREADY_DEAD = {
  "lilo-stitch": "Lilo and Nani's parents died in a car crash. Lilo talks about it.",
  "mary-poppins-returns": "The children's mother has died in the past year, and their father is grieving.",
  "onward": "The brothers' father died when they were small. The story is about one more day with him.",
  "elio": "Elio's parents have died and he lives with his aunt.",
  "wish": "Asha's father died when she was younger.",
  "ratatouille": "Linguini's mother has died, and so has his father, the chef Gusteau.",
  "big-hero-6": "Hiro's parents died when he was little. His big brother dies in a fire during the film.",
};
export const OTHER_LOSS = {
  "up": "Carl's wife, Ellie, dies in the opening ten minutes.",
  "moana": "Moana's grandmother dies, and returns as a spirit.",
  "coco": "Set in the Land of the Dead. Miguel's great-grandmother has died by the end.",
  "encanto": "Abuela's husband is killed in a flashback.",
  "inside-out": "Bing Bong, an imaginary friend, fades away for good.",
  "frozen-ii": "Goes back to how Anna and Elsa's parents died. Olaf also fades away, and comes back.",
  "hoppers": "Mabel's grandmother has died by the time Mabel is grown up. The Insect Queen is also squashed by accident.",
  "soul": "Joe falls down a manhole and nearly dies. Much of the film is set where souls go, and he gets a second chance.",
  "raya-and-the-last-dragon": "Raya's father is turned to stone, and comes back at the end.",
};
export const NOBODY_LOST = {
  "winnie-the-pooh": "", "the-many-adventures-of-winnie-the-pooh": "",
  "the-tigger-movie": "Tigger looks for his family and is sad not to find them.",
  "the-aristocats": "The kittens and their mother are taken from home, together.",
  "one-hundred-and-one-dalmatians": "The puppies are stolen from their parents, and get back to them.",
  "peter-pan": "", "monsters-inc": "", "monsters-university": "", "cars": "", "luca": "", "wall-e": "",
  "toy-story": "", "toy-story-2": "", "toy-story-4": "", "elemental": "", "inside-out-2": "",
  "finding-dory": "Dory is told her parents have probably died. They haven't, and she finds them.",
  "dumbo": "Dumbo's mother is locked away from him. They are together again at the end.",
};

// ── Julia Donaldson ────────────────────────────────────────────────────────

// First UK broadcast order. TMDB's years are a year out for some of these.
export const DONALDSON = [
  "the-gruffalo", "the-gruffalo-s-child", "room-on-the-broom", "stick-man", "the-highway-rat", "zog",
  "the-snail-and-the-whale", "zog-and-the-flying-doctors", "superworm", "the-smeds-and-the-smoos", "tabby-mctat",
  "tiddler", "the-scarecrows-wedding",
];
// Out, or about to be, but with no checked score. Move to the list above once
// each has one. Checked scores start from the BBFC's advice, and The Baddies had
// no BBFC rating when it was first shown (looked up 2026-12-26).
export const DONALDSON_UNSCORED = [
  { title: "The Baddies", slug: "the-baddies", year: 2026, text: "First shown on Christmas Day 2026. The BBFC hasn't rated it yet, so we haven't checked its scores. A troll, a ghost and a witch try to scare a girl. Rob Brydon, who voices the ghost, has said some young children may find it quite scary." },
];

// ── Short films ────────────────────────────────────────────────────────────

// Used when a film's stored TMDB record (which has the running time) can't be read.
const RUNTIMES = {
  "the-gruffalo": 27, "the-gruffalo-s-child": 26, "room-on-the-broom": 25, "stick-man": 27, "the-highway-rat": 25,
  "zog": 27, "zog-and-the-flying-doctors": 25, "the-snail-and-the-whale": 26, "superworm": 25,
  "the-smeds-and-the-smoos": 25, "tabby-mctat": 25, "tiddler": 23, "the-scarecrows-wedding": 25, "the-snowman": 25, "the-snowman-and-the-snowdog": 24,
  "we-re-going-on-a-bear-hunt": 30, "the-tiger-who-came-to-tea": 24, "winnie-the-pooh": 63,
  "peppa-pig-my-first-cinema-experience": 72, "octonauts-and-the-caves-of-sac-actun": 72,
  "the-many-adventures-of-winnie-the-pooh": 74,
};
export const runtimeOf = (f) => f.runtime_mins || RUNTIMES[f.slug] || null;

// ── Christmas ──────────────────────────────────────────────────────────────

export const CHRISTMAS = [
  "the-snowman", "the-snowman-and-the-snowdog", "stick-man", "the-grinch", "klaus", "arthur-christmas",
  "the-muppet-christmas-carol", "the-polar-express",
];

const factLine = (map, label) => (f) => (map[f.slug] ? { label, text: map[f.slug] } : null);
const inSet = (list) => (f) => list.includes(f.slug);

export const TOPIC_PAGES = {
  "/least-scary-disney-films": {
    h1: "The least scary Disney films for toddlers",
    title: "Least scary Disney films for toddlers, ranked | Little Screen",
    description: "Disney films ranked from gentlest to scariest for 2, 3 and 4 year olds, with the scenes to watch out for in each and the ones to save for later.",
    intro: "Plenty of Disney classics have a frightening villain or a sad death in the middle. This list puts the gentlest first, with the moments to know about before you press play.",
    answer: (films) => studioAnswer(films, "Disney"),
    pool: inSet(DISNEY),
    groups: [
      { h2: "The gentlest", intro: "These score 4 or 5 out of 5 for toddler safety. Any tense moments are brief.", filter: (f) => f.toddler_safe_score >= 4, line: watchFor },
      { h2: "A few scares: watch together", intro: "These score 3. Most have a proper villain or a sad part.", filter: (f) => f.toddler_safe_score === 3, line: watchFor, compact: true },
      { h2: "Save for later", intro: "We'd wait until about 5 for these.", filter: (f) => f.toddler_safe_score <= 2, line: watchFor, compact: true },
    ],
    after: `Looking for Toy Story, Cars or Finding Nemo? See <a href="/pixar-films-by-age">Pixar films by age</a>. If a parent's death is the thing you want to avoid, see <a href="/disney-films-where-a-parent-dies">Disney and Pixar films where a parent dies</a>.`,
  },
  "/pixar-films-by-age": {
    h1: "Pixar films by age: which are OK for toddlers?",
    title: "Pixar films by age: best for 2, 3, 4 and 5 year olds | Little Screen",
    description: "Which Pixar films suit a 2, 3, 4 or 5 year old? Each one scored for toddler safety and stimulation, with the scary scenes to know about.",
    intro: "Pixar films are made for the whole family, so the age they suit varies a lot. This sorts them by the youngest age we'd suggest.",
    answer: (films) => studioAnswer(films, "Pixar"),
    pool: inSet(PIXAR),
    groups: [
      { h2: "From age 3", filter: (f) => age(f) <= 3, line: watchFor },
      { h2: "From age 4", filter: (f) => age(f) === 4, line: watchFor, compact: true },
      { h2: "From age 5", filter: (f) => age(f) >= 5, line: watchFor, compact: true },
    ],
    after: `For the rest of Disney, see <a href="/least-scary-disney-films">the least scary Disney films</a>.`,
  },
  "/kids-films-with-no-villain": {
    h1: "Kids' films with no villain",
    title: "Kids' films with no villain or bad guys | Little Screen",
    description: "Gentle films with no baddie for children who hate scary characters, with a note on where the tension comes from in each one.",
    intro: "For some children the baddie is the whole problem. Nobody in these films is out to hurt or trap anyone. They can still have a sad or tense part, so each one says what that is.",
    answer: (films) => `For the youngest, try ${names([...films].sort(byGentlest))}.`,
    pool: (f) => f.slug in NO_VILLAIN && f.toddler_safe_score >= 4,
    groups: [
      { h2: "Very calm", intro: "Stimulation 1 out of 5.", filter: (f) => f.stimulation_score <= 1, line: factLine(NO_VILLAIN, "Instead of a villain") },
      { h2: "Gentle", intro: "Stimulation 2 out of 5.", filter: (f) => f.stimulation_score === 2, line: factLine(NO_VILLAIN, "Instead of a villain") },
      { h2: "Livelier", intro: "Still no villain, but faster and louder.", filter: (f) => f.stimulation_score >= 3, line: factLine(NO_VILLAIN, "Instead of a villain") },
    ],
  },
  "/disney-films-where-a-parent-dies": {
    h1: "Disney and Pixar films where a parent dies",
    title: "Disney films where a parent dies, and where no one dies | Little Screen",
    description: "Which Disney and Pixar films show a parent's death, which start after one, and which have no family death at all. With what happens in each.",
    intro: "If your child has lost someone, or just worries about it, you may want to know before the film starts. This page gives away what happens.",
    answer: (films) => `A parent dies during ${names(films.filter((f) => f.slug in PARENT_DIES).sort((a, b) => a.title.localeCompare(b.title)), 20)}. For films with no family death, <a href="#no-family-death">skip to the last list</a>.`,
    answerIsHtml: true,
    pool: (f) => [PARENT_DIES, PARENT_ALREADY_DEAD, OTHER_LOSS, NOBODY_LOST].some((m) => f.slug in m),
    groups: [
      { h2: "A parent dies during the film", filter: (f) => f.slug in PARENT_DIES, line: factLine(PARENT_DIES, "What happens"), compact: true },
      { h2: "A parent has died before the story starts", filter: (f) => f.slug in PARENT_ALREADY_DEAD, line: factLine(PARENT_ALREADY_DEAD, "What to know"), compact: true },
      { h2: "Someone else is lost", filter: (f) => f.slug in OTHER_LOSS, line: factLine(OTHER_LOSS, "What happens"), compact: true },
      { h2: "No family death", id: "no-family-death", intro: "No parent, grandparent or friend dies in these. We haven't counted villains, and some still have a sad or tense part.", filter: (f) => f.slug in NOBODY_LOST, line: factLine(NOBODY_LOST, "Worth knowing") },
    ],
    after: "This covers the Disney and Pixar films we've checked, not every one ever made. If a film isn't here, we haven't confirmed it either way.",
    noFilmLinks: true, // a film page linking here would give the plot away
  },
  "/julia-donaldson-films": {
    h1: "Julia Donaldson films in order",
    title: "Julia Donaldson films in order, with ages and scary bits | Little Screen",
    description: "Every BBC Julia Donaldson film in order, from The Gruffalo to The Baddies, with the age each suits and the bits that might worry a toddler.",
    intro: "The half-hour films of Julia Donaldson and Axel Scheffler's picture books, made by Magic Light for the BBC, in the order they were first shown.",
    answer: (films) => {
      const top = films.filter((f) => f.toddler_safe_score === 5), rest = films.filter((f) => f.toddler_safe_score < 5);
      return `All ${films.length} we've checked suit most children from about ${Math.max(...films.map(age))}. The gentlest are ${names(top, 12)}. ${names(rest, 12)} each have a sad or tense part.`;
    },
    pool: inSet(DONALDSON),
    groups: [
      { h2: "In order of release", slugs: DONALDSON, line: watchFor },
      { h2: "Not scored yet", rows: DONALDSON_UNSCORED },
    ],
    after: `More half-hour films, including The Snowman and The Tiger Who Came to Tea, are in <a href="/short-films-for-toddlers">short films for toddlers</a>.`,
  },
  "/short-films-for-toddlers": {
    h1: "Short films for toddlers",
    title: "Short films for toddlers: under 30 minutes and about an hour | Little Screen",
    description: "Short films for 2 to 4 year olds, sorted by length, from half-hour picture-book films to first features of just over an hour. Scored for calm and scariness.",
    intro: "A full-length film is a long sit for a 2 or 3 year old. These are all 75 minutes or less, and all score 4 or 5 for toddler safety.",
    answer: (films) => {
      const half = films.filter((f) => runtimeOf(f) <= 30), calm = half.filter((f) => f.stimulation_score <= 1);
      return `For a first film, try ${names([...calm].sort(byGentlest))}. Each is half an hour or less and very calm, so they work before bed too.`;
    },
    pool: (f) => f.toddler_safe_score >= 4 && runtimeOf(f) && runtimeOf(f) <= 75,
    groups: [
      { h2: "Half an hour or less", filter: (f) => runtimeOf(f) <= 30, line: watchFor, runtime: true },
      { h2: "Just over an hour", intro: "A good next step once half an hour is easy.", filter: (f) => runtimeOf(f) > 30, line: watchFor, runtime: true },
    ],
  },
  "/christmas-films-for-toddlers": {
    h1: "Christmas films for toddlers",
    title: "Christmas films for toddlers, calmest first (UK) | Little Screen",
    description: "Christmas films for 2, 3 and 4 year olds, from The Snowman and Stick Man to The Grinch, scored for how scary and how stimulating they are.",
    intro: "Small children are often wound up enough in December. These are sorted with the calmest first, and the scarier Christmas favourites are at the end.",
    answer: (films) => {
      const s = [...films].sort(byGentlest), later = s.filter((f) => f.toddler_safe_score <= 3);
      return `For a 2 year old, try ${names(s.filter((f) => age(f) <= 2))}.${later.length ? ` ${names(later)} can frighten under-4s.` : ""}`;
    },
    pool: inSet(CHRISTMAS),
    groups: [
      { h2: "Calm", filter: (f) => f.toddler_safe_score >= 4 && f.stimulation_score <= 2, line: watchFor },
      { h2: "Livelier", filter: (f) => f.toddler_safe_score >= 4 && f.stimulation_score > 2, line: watchFor },
      { h2: "A few scares: watch together", filter: (f) => f.toddler_safe_score <= 3, line: watchFor },
    ],
  },
};

// The page's groups filled with films. `films` must be checked films only.
export function buildTopic(path, films) {
  const cfg = TOPIC_PAGES[path];
  const pool = films.filter(cfg.pool);
  const groups = cfg.groups.map((g) => ({
    ...g,
    films: g.rows ? [] : g.slugs
      ? g.slugs.map((s) => pool.find((f) => f.slug === s)).filter(Boolean)
      : pool.filter(g.filter).sort(g.sort || byGentlest),
  })).filter((g) => g.films.length || g.rows?.length);
  return { cfg, pool, groups, answer: pool.length ? cfg.answer(pool) : "" };
}

// Topic pages a film appears on, for links from its own page.
export function topicPagesFor(film) {
  return Object.entries(TOPIC_PAGES).filter(([, c]) => !c.noFilmLinks && c.pool(film)).map(([p, c]) => [p, c.h1]);
}
