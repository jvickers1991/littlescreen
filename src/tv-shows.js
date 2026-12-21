// ─────────────────────────────────────────────────────────────────────────────
// Checked TV shows: hand-set Safety and Stimulation scores for 40 preschool
// series, scored at show level (not per episode).
//
// The BBFC doesn't rate most TV, so each Safety score starts from Common Sense
// Media's published review of the series (its age, and its "Violence &
// Scariness" rating and notes), checked 2026-12-21. Stimulation is our own
// editorial judgement of pace, noise and visual intensity on the same rubric as
// films, anchored where possible to published shot-length descriptions (the
// Yippee guide below). It is not a measurement. No score here came from an AI.
//
// `episodes` names individual episodes parents should know about, and only
// where a published source names them. Empty means no source named one.
// Keyed by the /tv/ slug. `year` is the first air date of the series we mean;
// it guards the TMDB lookup so a remake or film with the same name isn't used.
// ─────────────────────────────────────────────────────────────────────────────

import { verdictFor } from "./film-rules.js";

export const TV_REVIEWED = "2026-12-21";

const CSM = (path) => ({ name: "Common Sense Media", url: `https://www.commonsensemedia.org/tv-reviews/${path}` });
const YIPPEE = { name: "Yippee: which kids' shows are overstimulating", url: "https://www.yippee.tv/blog/a-parents-guide-to-which-kids-shows-are-overstimulating" };

function show(e) {
  return { verdict: verdictFor(e.toddler_safe_score), reviewed: TV_REVIEWED, kind: "tv", ...e };
}

export const TV_SHOWS = {
  // ── Very calm (stimulation 1) ──────────────────────────────────────────────
  "in-the-night-garden": show({
    title: "In the Night Garden", year: 2007, aliases: ["in-the-night-garden-"],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "Igglepiggle, Upsy Daisy, Makka Pakka and friends play in a magical garden, narrated in gentle rhyme, before everyone goes to sleep.",
    safe_reason: "Common Sense Media found no violence or scary content. A few children find the surreal characters odd rather than frightening.",
    stim_reason: "Slow, soothing and repetitive, built to wind children down before bed. Common Sense Media says its tone brings preschoolers down from their frantic pace.",
    positive_tags: ["gentle_pace", "music_songs", "magic"], warning_tags: [],
    parent_note: "One of the calmest shows on TV, and a good bedtime choice.",
    episodes: [],
    sources: [CSM("in-the-night-garden")],
  }),
  "teletubbies": show({
    title: "Teletubbies", year: 1997, aliases: [],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "Four colourful Teletubbies play, dance and watch short films of real children in a bright, grassy land.",
    safe_reason: "No violence or scary content. Some parents and children find the look a little creepy.",
    stim_reason: "Slow and gentle, with a lot of repetition. Common Sense Media describes the pace as slow and gentle.",
    positive_tags: ["gentle_pace", "music_songs"], warning_tags: [],
    parent_note: "Made for the very youngest; the 2015 remake keeps the same slow style, though our source reviewed the original.",
    episodes: [],
    sources: [CSM("teletubbies")],
  }),
  "twirlywoos": show({
    title: "Twirlywoos", year: 2015, aliases: [],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "Four small, curious creatures sail around on their Big Red Boat and discover everyday things, from going through tunnels to stacking boxes.",
    safe_reason: "Common Sense Media lists no violence or scary content and says the action is easy to follow.",
    stim_reason: "Gentle stop-motion and simple, repeated scenes with very little dialogue.",
    positive_tags: ["gentle_pace", "educational", "funny"], warning_tags: [],
    parent_note: "Gentle and simple, with words like through, on and off built in.",
    episodes: [],
    sources: [CSM("twirlywoos")],
  }),
  "postman-pat": show({
    title: "Postman Pat", year: 1981, aliases: [],
    csm_age: 3, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "Pat and his black and white cat Jess deliver the post around the village of Greendale and help neighbours with small problems.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Slow village stories in stop-motion with a gentle theme tune.",
    positive_tags: ["gentle_pace", "animals"], warning_tags: [],
    parent_note: "Quiet, small-stakes stories that suit very young viewers.",
    episodes: [],
    sources: [CSM("postman-pat")],
  }),
  "sarah-and-duck": show({
    title: "Sarah & Duck", year: 2013, aliases: ["sarah-duck"],
    csm_age: 3, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "A little girl called Sarah and her friend Duck have small, whimsical adventures with their neighbours, told by a gentle narrator.",
    safe_reason: "No violence or scary content in Common Sense Media's review.",
    stim_reason: "Soft colours, quiet narration and very slow storytelling. Parents in Common Sense Media's reviews call it slow-paced.",
    positive_tags: ["gentle_pace", "friendship", "funny"], warning_tags: [],
    parent_note: "Short, calm and quietly funny; a good wind-down show.",
    episodes: [],
    sources: [CSM("sarah-duck")],
  }),
  "clangers": show({
    title: "Clangers", year: 2015, aliases: [],
    csm_age: 3, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "A family of knitted, whistling creatures live on a small blue planet and look after the strange visitors that arrive there.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Slow stop-motion with whistles instead of speech and a soft narrator. Common Sense Media calls it easy on the senses.",
    positive_tags: ["gentle_pace", "friendship", "magic"], warning_tags: [],
    parent_note: "A gentle remake of the 1970s classic, calm from start to finish.",
    episodes: [],
    sources: [CSM("clangers")],
  }),
  "puffin-rock": show({
    title: "Puffin Rock", year: 2015, aliases: [],
    csm_age: 3, csm_scary: "none",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "Oona the puffin and her little brother Baba explore their island home off the coast of Ireland and learn about the animals around them.",
    safe_reason: "No violence. The nearest thing to a scare is the puffins hiding as seagulls fly over.",
    stim_reason: "Common Sense Media praises its gentle pace; parents describe it as calming and soothing.",
    positive_tags: ["gentle_pace", "nature", "animals", "educational"], warning_tags: [],
    parent_note: "Calm, kind nature stories that work well before bed.",
    episodes: [],
    sources: [CSM("puffin-rock")],
  }),
  "daniel-tigers-neighbourhood": show({
    title: "Daniel Tiger's Neighbourhood", year: 2012, aliases: ["daniel-tigers-neighborhood", "daniel-tiger"],
    csm_age: 3, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "Daniel Tiger, a young tiger in a cardigan, learns to handle everyday feelings and situations, each with a short song to remember.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Yippee lists it as low stimulation, with 8 to 15 second scenes, gentle songs and warm 2D art.",
    positive_tags: ["gentle_pace", "moral_lesson", "music_songs", "educational"], warning_tags: [],
    parent_note: "Built around feelings and routines; the songs are handy at home.",
    episodes: [],
    sources: [CSM("daniel-tigers-neighborhood"), YIPPEE],
  }),
  "pocoyo": show({
    title: "Pocoyo", year: 2005, aliases: [],
    csm_age: 3, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "A curious little boy in a blue suit plays with his friends Pato, Elly and Loula, guided by a friendly narrator.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Plain white backgrounds, a calm narrator and short segments of under 10 minutes.",
    positive_tags: ["gentle_pace", "funny", "friendship"], warning_tags: [],
    parent_note: "Simple and uncluttered, which suits toddlers well.",
    episodes: [],
    sources: [CSM("pocoyo")],
  }),
  "jojo-and-gran-gran": show({
    title: "JoJo & Gran Gran", year: 2020, aliases: ["jojo-gran-gran"],
    csm_age: 3, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "Four-year-old JoJo spends time with her grandmother in London, doing everyday things like posting a letter or checking the weather.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Gentle, everyday stories at a slow, homely pace.",
    positive_tags: ["gentle_pace", "educational"], warning_tags: [],
    parent_note: "Warm, real-life stories about a child and her grandmother.",
    episodes: [],
    sources: [CSM("jojo-gran-gran")],
  }),
  "moon-and-me": show({
    title: "Moon and Me", year: 2019, aliases: [],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "Pepi Nana, a toy who lives in a girl's toy house, is visited at night by Moon Baby and their toy friends.",
    safe_reason: "No violence or scary content, though Common Sense Media notes some parents find Moon Baby's wide eyes a little creepy.",
    stim_reason: "Common Sense Media calls it ultra-mellow, with an unhurried pace and songs.",
    positive_tags: ["gentle_pace", "music_songs", "friendship"], warning_tags: [],
    parent_note: "Very slow and sleepy, from the makers of In the Night Garden.",
    episodes: [],
    sources: [CSM("moon-and-me")],
  }),

  // ── Gentle (stimulation 2) ─────────────────────────────────────────────────
  "bluey": show({
    title: "Bluey", year: 2018, aliases: [],
    csm_age: 4, csm_scary: "very little",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Bluey, a six-year-old Blue Heeler puppy, plays imaginative games with her sister Bingo and her mum and dad in Brisbane.",
    safe_reason: "Nothing frightening. Common Sense Media's concerns are about behaviour: the kids argue, leave others out and sometimes talk back.",
    stim_reason: "Yippee lists it as low stimulation, with slow 7 to 12 second shots, soft colours and an acoustic soundtrack.",
    positive_tags: ["gentle_pace", "funny", "friendship", "moral_lesson"], warning_tags: [],
    parent_note: "Common Sense Media says 4+ for the humour and behaviour, not for scares; toddlers usually enjoy it fine.",
    episodes: [
      { title: "Dad Baby", note: "Bandit pretends to give birth to Bingo. Disney+ didn't show it; it is on BBC iPlayer and YouTube." },
      { title: "The Sign", note: "A 28-minute special about the family selling their house. Reviewers noted its emotional impact; the ending can upset children who are moving or worried about change." },
    ],
    sources: [CSM("bluey"), YIPPEE, { name: "TechRadar on Dad Baby", url: "https://www.techradar.com/streaming/a-banned-bluey-episode-is-now-free-to-watch-in-the-us-and-uk-but-not-on-disney-plus" }, { name: "Wikipedia: The Sign", url: "https://en.wikipedia.org/wiki/The_Sign_(Bluey)" }],
  }),
  "hey-duggee": show({
    title: "Hey Duggee", year: 2014, aliases: [],
    csm_age: 3, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Duggee, a big friendly dog, runs a club where the Squirrels earn badges by trying new things.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Yippee lists it as low stimulation: simple animation, a slow story and no intense flashing. Bright colours and lively music keep it from a 1.",
    positive_tags: ["funny", "friendship", "educational", "music_songs"], warning_tags: [],
    parent_note: "Short, funny episodes that suit toddlers and older siblings alike.",
    episodes: [],
    sources: [CSM("hey-duggee"), YIPPEE],
  }),
  "ms-rachel": show({
    title: "Ms Rachel", year: 2024, aliases: ["ms-rachel-songs-for-littles", "songs-for-littles", "ms-rachel-"],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Ms Rachel sings, signs and speaks slowly to the camera to encourage babies and toddlers to talk, with puppets and simple songs.",
    safe_reason: "Common Sense Media says there's no iffy content or violence.",
    stim_reason: "Slow speech aimed at toddlers, pauses for children to respond, and plain sets. Lots of songs and repetition.",
    positive_tags: ["educational", "music_songs", "gentle_pace"], warning_tags: [],
    parent_note: "Made for language development in under-3s; the Netflix series is cut from her YouTube videos.",
    episodes: [],
    sources: [CSM("ms-rachel")],
  }),
  "numberblocks": show({
    title: "Numberblocks", year: 2017, aliases: [],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Blocks that are numbers come to life, joining and splitting to show counting, adding and early maths.",
    safe_reason: "Common Sense Media found nothing iffy.",
    stim_reason: "Short five-minute episodes with bright colours and songs, but simple, steady visuals.",
    positive_tags: ["educational", "music_songs", "funny"], warning_tags: [],
    parent_note: "Excellent early maths in short, bright episodes.",
    episodes: [],
    sources: [CSM("numberblocks")],
  }),
  "alphablocks": show({
    title: "Alphablocks", year: 2010, aliases: [],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Letters come to life and hold hands to make words, teaching phonics in short, playful episodes.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Episodes under five minutes, bright and bouncy but simple on screen.",
    positive_tags: ["educational", "funny"], warning_tags: [],
    parent_note: "Short phonics episodes that sit well alongside early reading.",
    episodes: [],
    sources: [CSM("alphablocks")],
  }),
  "bing": show({
    title: "Bing", year: 2014, aliases: ["bing-bunny"],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Bing, a three-year-old bunny, explores everyday things like playing, sharing and getting upset, with his carer Flop.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Short, quiet stories about everyday moments at a toddler's pace.",
    positive_tags: ["gentle_pace", "moral_lesson", "friendship"], warning_tags: [],
    parent_note: "Close to real toddler life, including the meltdowns.",
    episodes: [],
    sources: [CSM("bing")],
  }),
  "timmy-time": show({
    title: "Timmy Time", year: 2009, aliases: [],
    csm_age: 2, csm_scary: "very little",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Timmy, a little lamb from the Shaun the Sheep world, goes to nursery with other baby animals and learns to get along.",
    safe_reason: "Only very mild slapstick tumbles with no injuries, per Common Sense Media.",
    stim_reason: "Dialogue-free stop-motion with simple, gentle stories of about 10 minutes.",
    positive_tags: ["gentle_pace", "animals", "friendship", "funny"], warning_tags: [],
    parent_note: "A gentle nursery-age cousin of Shaun the Sheep.",
    episodes: [],
    sources: [CSM("timmy-time")],
  }),
  "mickey-mouse-clubhouse": show({
    title: "Mickey Mouse Clubhouse", year: 2006, aliases: [],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Mickey and his friends solve simple problems in the Clubhouse, asking viewers to help choose the right tool.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Yippee lists it as low stimulation: calm pacing, repeated patterns and little background detail.",
    positive_tags: ["educational", "friendship", "music_songs"], warning_tags: [],
    parent_note: "Predictable and interactive, which suits younger toddlers.",
    episodes: [],
    sources: [CSM("mickey-mouse-clubhouse"), YIPPEE],
  }),
  "sesame-street": show({
    title: "Sesame Street", year: 1969, aliases: [],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Muppets and people on a city street teach letters, numbers and getting along through sketches and songs.",
    safe_reason: "Common Sense Media lists no violence or scary content; a few parents mention minor scary moments.",
    stim_reason: "Yippee lists it as low stimulation, with a segment format and moderate pace.",
    positive_tags: ["educational", "music_songs", "funny", "friendship"], warning_tags: [],
    parent_note: "Long-running and well researched; newer episodes are split into two 11-minute stories.",
    episodes: [],
    sources: [CSM("sesame-street"), YIPPEE],
  }),
  "dora-the-explorer": show({
    title: "Dora the Explorer", year: 2000, aliases: ["dora"],
    csm_age: 3, csm_scary: "very little",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Dora and her monkey Boots go on journeys, asking viewers to help find the way and learn Spanish words.",
    safe_reason: "Mild, cartoonish peril only (a wobbly bridge, a playful bear chase) with no consequences, per Common Sense Media.",
    stim_reason: "Yippee lists it as low stimulation: 2D animation, a moderate pace and deliberate pauses.",
    positive_tags: ["educational", "adventure"], warning_tags: [],
    parent_note: "Repetitive by design, which young children like.",
    episodes: [],
    sources: [CSM("dora-the-explorer"), YIPPEE],
  }),
  "bob-the-builder": show({
    title: "Bob the Builder", year: 1998, aliases: [],
    csm_age: 3, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Bob and his talking machines, Scoop, Muck, Dizzy and friends, fix and build things around town.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Steady stop-motion stories with a catchy theme song. Our score is for the original series.",
    positive_tags: ["friendship", "moral_lesson"], warning_tags: [],
    parent_note: "Simple teamwork stories for little ones who love diggers.",
    episodes: [],
    sources: [CSM("bob-the-builder")],
  }),
  "love-monster": show({
    title: "Love Monster", year: 2020, aliases: [],
    csm_age: 3, csm_scary: "very little",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 2,
    summary: "Love Monster, a friendly monster in Fluffytown, learns to handle feelings like worry and frustration.",
    safe_reason: "The only scare Common Sense Media notes is mild fear about going down a big slide. The monster is very friendly.",
    stim_reason: "Soft colours and calm stories about feelings.",
    positive_tags: ["moral_lesson", "friendship", "gentle_pace"], warning_tags: [],
    parent_note: "Good for talking about feelings with young children.",
    episodes: [],
    sources: [CSM("love-monster")],
  }),
  "the-adventures-of-paddington": show({
    title: "The Adventures of Paddington", year: 2019, aliases: ["paddington-tv"],
    csm_age: 5, csm_scary: "none",
    toddler_safe_score: 5, stimulation_score: 2, min_age: 3,
    summary: "A young Paddington lives with the Browns in London and writes to Aunt Lucy about what he learns each day.",
    safe_reason: "No one gets hurt; the mishaps are played for laughs, per Common Sense Media.",
    stim_reason: "Gentle 3D animation with some slapstick, slower than most action cartoons.",
    positive_tags: ["funny", "moral_lesson", "friendship"], warning_tags: [],
    parent_note: "Common Sense Media suggests 5+; we suggest 3+, as nothing in it is scary.",
    episodes: [],
    sources: [CSM("the-adventures-of-paddington")],
  }),
  "octonauts": show({
    title: "Octonauts", year: 2010, aliases: [],
    csm_age: 4, csm_scary: "none",
    toddler_safe_score: 4, stimulation_score: 2, min_age: 3,
    summary: "Captain Barnacles and his crew of animal explorers go on underwater rescue missions and learn about real sea creatures.",
    safe_reason: "No violence, but rescues involve storms and big sea creatures; children in Common Sense Media's reviews mention occasional scary moments.",
    stim_reason: "Steady adventure stories with a short action peak at the rescue.",
    positive_tags: ["educational", "adventure", "animals", "nature"], warning_tags: ["animal_peril"],
    parent_note: "Great for animal facts; the giant creatures can be a lot for some two year olds.",
    episodes: [],
    sources: [CSM("octonauts")],
  }),
  "thomas-and-friends": show({
    title: "Thomas & Friends", year: 1984, aliases: ["thomas-the-tank-engine", "thomas-friends", "thomas-the-tank-engine-and-friends"],
    csm_age: 3, csm_scary: "not present",
    toddler_safe_score: 4, stimulation_score: 2, min_age: 3,
    summary: "Thomas and the other engines on the Island of Sodor learn to be really useful, often after accidents and mistakes.",
    safe_reason: "Common Sense Media lists no violence, but says the engines' faces can be a tiny bit creepy; children mention spooky episodes.",
    stim_reason: "Steady, narrated stories. Our score is for the classic series; the 2021 reboot All Engines Go is faster.",
    positive_tags: ["friendship", "moral_lesson"], warning_tags: ["nightmares"],
    parent_note: "Classic and calm; a few ghost-story episodes and crashes can unsettle younger fans.",
    episodes: [],
    sources: [CSM("thomas-friends")],
  }),
  "ben-and-hollys-little-kingdom": show({
    title: "Ben and Holly's Little Kingdom", year: 2009, aliases: ["ben-hollys-little-kingdom", "ben-and-holly"],
    csm_age: 3, csm_scary: "very little",
    toddler_safe_score: 4, stimulation_score: 2, min_age: 3,
    summary: "Holly, a fairy princess, and Ben, an elf, have adventures in the Little Kingdom, usually after Holly's magic goes wrong.",
    safe_reason: "Mild magic scares, like characters being turned into animals, always put right by the end.",
    stim_reason: "Simple 2D animation and calm, comic stories from the makers of Peppa Pig.",
    positive_tags: ["magic", "friendship", "funny"], warning_tags: [],
    parent_note: "Gentle and funny, a step up from Peppa Pig.",
    episodes: [],
    sources: [CSM("ben-hollys-little-kingdom")],
  }),

  // ── Moderately paced (stimulation 3) ───────────────────────────────────────
  "peppa-pig": show({
    title: "Peppa Pig", year: 2004, aliases: ["peppa"],
    csm_age: 3, csm_scary: "very little",
    toddler_safe_score: 5, stimulation_score: 3, min_age: 2,
    summary: "Peppa, a cheeky little pig, plays with her brother George, her parents and her friends, jumping in muddy puddles.",
    safe_reason: "Nothing frightening. Common Sense Media flags teasing and sticking tongues out shown as funny, and Peppa being scared of thunder.",
    stim_reason: "Yippee lists it as medium stimulation: medium pacing, very saturated colours and lots of background movement. Episodes are only 5 minutes.",
    positive_tags: ["funny", "friendship"], warning_tags: [],
    parent_note: "Short and safe, though Peppa can be rude, and children copy it.",
    episodes: [
      { title: "Mister Skinnylegs", note: "Peppa gets over her fear of a spider. Australia's ABC pulled it in 2012 because some spiders there are dangerous." },
    ],
    sources: [CSM("peppa-pig"), YIPPEE, { name: "Wikipedia: Mister Skinnylegs", url: "https://en.wikipedia.org/wiki/Mister_Skinnylegs" }],
  }),
  "paw-patrol": show({
    title: "PAW Patrol", year: 2013, aliases: ["paw-patrol-"],
    csm_age: 3, csm_scary: "very little",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 3,
    summary: "Ryder and his team of rescue pups help the people of Adventure Bay, each pup with their own vehicle and job.",
    safe_reason: "Every episode starts with someone in danger, though they're always rescued. Some parents in Common Sense Media's reviews call it sometimes frightening.",
    stim_reason: "Yippee lists it as medium stimulation: bright, action-led animation, much slower than CoComelon. Parents often call it fast-paced.",
    positive_tags: ["adventure", "friendship", "animals"], warning_tags: ["animal_peril"],
    parent_note: "Popular and kind-hearted, but busy; it suits daytime better than bedtime.",
    episodes: [],
    sources: [CSM("paw-patrol"), YIPPEE],
  }),
  "fireman-sam": show({
    title: "Fireman Sam", year: 1987, aliases: [],
    csm_age: 3, csm_scary: "very little",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 3,
    summary: "Fireman Sam and the crew in the Welsh village of Pontypandy rescue people, often after Norman Price causes trouble.",
    safe_reason: "Fires and emergencies may frighten the youngest viewers, though everyone is safe in the end, per Common Sense Media.",
    stim_reason: "Rescue action in every episode. Reviewers say the newer CGI episodes are more action-packed than the original.",
    positive_tags: ["adventure", "moral_lesson"], warning_tags: ["loud_intense"],
    parent_note: "Good for fire-safety talks; flames and sirens can scare some toddlers.",
    episodes: [],
    sources: [CSM("fireman-sam")],
  }),
  "peter-rabbit": show({
    title: "Peter Rabbit", year: 2012, aliases: ["peter-rabbit-tv"],
    csm_age: 4, csm_scary: "very little",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 3,
    summary: "Peter Rabbit and his friends Lily and Benjamin have adventures in the countryside, trying to avoid Mr McGregor and the fox.",
    safe_reason: "The rabbits are chased by Mr McGregor and his cat, and are sometimes caught and nearly put in a stew pot before escaping.",
    stim_reason: "Lots of chases and close escapes, but at a storybook pace.",
    positive_tags: ["adventure", "nature", "animals"], warning_tags: ["animal_peril"],
    parent_note: "Common Sense Media says some episodes have anxious moments; better from about three.",
    episodes: [],
    sources: [CSM("peter-rabbit")],
  }),
  "go-jetters": show({
    title: "Go Jetters", year: 2015, aliases: [],
    csm_age: 4, csm_scary: "none",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 3,
    summary: "Four young heroes and their unicorn mentor Ubercorn travel to famous places around the world and stop Grandmaster Glitch's plans.",
    safe_reason: "No violence, but brief peril as characters fall from buildings or meet natural disasters. The villain is goofy, not threatening.",
    stim_reason: "Fast travel scenes, bright colours and an upbeat soundtrack in every episode.",
    positive_tags: ["educational", "adventure"], warning_tags: [],
    parent_note: "Lively geography adventures for older toddlers.",
    episodes: [],
    sources: [CSM("go-jetters")],
  }),
  "gigantosaurus": show({
    title: "Gigantosaurus", year: 2019, aliases: [],
    csm_age: 4, csm_scary: "none",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 3,
    summary: "Four young dinosaurs explore their prehistoric world while trying to stay out of the way of the huge Giganto.",
    safe_reason: "No violence, but Giganto stomping into scenes can startle, and his near misses with the small dinosaurs may worry very young children.",
    stim_reason: "Adventure stories with chases and loud stomps.",
    positive_tags: ["adventure", "friendship", "educational"], warning_tags: ["scary_villain"],
    parent_note: "Fun for dinosaur fans; Giganto can scare some two year olds.",
    episodes: [],
    sources: [CSM("gigantosaurus")],
  }),
  "shaun-the-sheep": show({
    title: "Shaun the Sheep", year: 2007, aliases: [],
    csm_age: 5, csm_scary: "very little",
    toddler_safe_score: 5, stimulation_score: 3, min_age: 3,
    summary: "Shaun and the flock get into trouble on Mossy Bottom Farm while trying to keep it from the Farmer and Bitzer the dog.",
    safe_reason: "Very mild, injury-free slapstick, per Common Sense Media.",
    stim_reason: "Dialogue-free stop-motion with quick visual gags in five-minute episodes.",
    positive_tags: ["funny", "animals"], warning_tags: [],
    parent_note: "Safe, but the humour lands better from about three.",
    episodes: [],
    sources: [CSM("shaun-the-sheep")],
  }),
  "supertato": show({
    title: "Supertato", year: 2022, aliases: [],
    csm_age: 3, csm_scary: "a little",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 3,
    summary: "Supertato, a superhero potato, protects the supermarket vegetables from the mischievous Evil Pea.",
    safe_reason: "Mild peril, like characters falling from a height and screaming, but Common Sense Media says real harm never seems likely.",
    stim_reason: "Short, busy superhero episodes with chases and silly action.",
    positive_tags: ["funny", "adventure"], warning_tags: [],
    parent_note: "Silly and short; based on the Sue Hendra picture books.",
    episodes: [],
    sources: [CSM("supertato")],
  }),

  // ── High energy (stimulation 4) ────────────────────────────────────────────
  "blippi": show({
    title: "Blippi", year: 2014, aliases: ["blippi-s-treehouse", "blippi-wonders"],
    csm_age: 4, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 4, min_age: 3,
    summary: "Blippi, an excitable presenter in an orange bow tie, visits places like farms, museums and playgrounds to learn simple facts.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Loud, very energetic presenting and quick edits. Parents in Common Sense Media's reviews call it overstimulating.",
    positive_tags: ["educational"], warning_tags: ["loud_intense"],
    parent_note: "Nothing scary, but very hyper; keep it away from bedtime.",
    episodes: [],
    sources: [CSM("blippi")],
  }),
  "masha-and-the-bear": show({
    title: "Masha and the Bear", year: 2009, aliases: [],
    csm_age: 4, csm_scary: "none",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 3,
    summary: "Masha, a mischievous little girl, causes chaos for the patient retired circus Bear who lives in the forest.",
    safe_reason: "Mishaps like falling out of trees and being chased by bees, with no visible injuries. Some children's reviews mention frightening scenes.",
    stim_reason: "Yippee lists it as medium stimulation: hyper-energetic comedy, bright colours and slapstick sounds.",
    positive_tags: ["funny", "animals"], warning_tags: ["loud_intense"],
    parent_note: "Funny but frantic, and Masha's behaviour isn't one to copy.",
    episodes: [],
    sources: [CSM("masha-and-the-bear"), YIPPEE],
  }),
  "pj-masks": show({
    title: "PJ Masks", year: 2015, aliases: [],
    csm_age: 4, csm_scary: "none",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 3,
    summary: "Three children become superheroes at night, Catboy, Owlette and Gekko, and stop villains like Romeo and Night Ninja.",
    safe_reason: "Falls and crashes with no injuries; Common Sense Media says none of the villains is really scary.",
    stim_reason: "Yippee lists it as high stimulation: flashing effects, quick pans and booming action music.",
    positive_tags: ["adventure", "friendship"], warning_tags: ["loud_intense"],
    parent_note: "Kind messages, but loud and flashy; one of the busier preschool shows.",
    episodes: [],
    sources: [CSM("pj-masks"), YIPPEE],
  }),
  "spidey-and-his-amazing-friends": show({
    title: "Spidey and His Amazing Friends", year: 2021, aliases: ["marvel-s-spidey-and-his-amazing-friends", "spidey"],
    csm_age: 4, csm_scary: "a little",
    toddler_safe_score: 3, stimulation_score: 4, min_age: 4,
    summary: "Young Spider-Man, Ghost-Spider and Spin team up to stop villains like Green Goblin and Doc Ock.",
    safe_reason: "Characters are put in peril and there's lots of action; villains throw things but no one is hurt. Common Sense Media rates it a little scary.",
    stim_reason: "Parents in Common Sense Media's reviews criticise its rapid pacing, with lots of action scenes.",
    positive_tags: ["adventure", "friendship"], warning_tags: ["scary_villain", "loud_intense"],
    parent_note: "Aimed at preschoolers but closer to a superhero cartoon; better from about four.",
    episodes: [],
    sources: [CSM("marvels-spidey-and-his-amazing-friends"), YIPPEE],
  }),

  // ── Very intense (stimulation 5) ───────────────────────────────────────────
  "cocomelon": show({
    title: "CoComelon", year: 2019, aliases: ["coco-melon", "cocomelon-lane"],
    csm_age: 2, csm_scary: "not present",
    toddler_safe_score: 5, stimulation_score: 5, min_age: 3,
    summary: "JJ and his family sing nursery rhymes and songs about everyday routines in bright 3D animation.",
    safe_reason: "Common Sense Media lists no violence or scary content.",
    stim_reason: "Yippee lists it as high stimulation, with cuts every 1 to 3 seconds, neon colours and nonstop songs. Common Sense Media notes there's no natural stopping point.",
    positive_tags: ["music_songs", "educational"], warning_tags: ["loud_music"],
    parent_note: "Nothing scary, but it is one of the fastest-paced preschool shows, and many parents find it hard to switch off.",
    episodes: [],
    sources: [CSM("cocomelon"), YIPPEE],
  }),
};

// ── Lookup ───────────────────────────────────────────────────────────────────

export function tvSlug(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/['\u2019]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const TV_ALIAS_INDEX = (() => {
  const idx = {};
  for (const [slug, e] of Object.entries(TV_SHOWS)) {
    idx[slug] = slug;
    idx[tvSlug(e.title)] = slug;
    idx[tvSlug(e.title).replace(/^the-/, "")] ||= slug;
    for (const a of e.aliases || []) idx[tvSlug(a)] = slug;
  }
  return idx;
})();

// Returns { slug, ...entry } or null.
export function getTvShow(slugOrTitle) {
  const s = tvSlug(slugOrTitle);
  const key = TV_ALIAS_INDEX[s] || TV_ALIAS_INDEX[s.replace(/^the-/, "")];
  return key ? { slug: key, ...TV_SHOWS[key] } : null;
}

export function allTvShows() {
  return Object.entries(TV_SHOWS).map(([slug, e]) => ({ slug, ...e }));
}
