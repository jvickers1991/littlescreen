// ─────────────────────────────────────────────────────────────────────────────
// Checked scores: fixed Safe and Stimulation scores for the most-searched films.
//
// These override the AI. Each one was set by hand against the rubric on
// /how-we-score, starting from the film's official BBFC classification and
// content advice (bbfc.co.uk, checked 2026-12-20). Stimulation is our own
// editorial judgement of pace, noise and visual intensity, not a measurement.
//
// Keyed by the /film/ slug: title lower-cased, every run of non-alphanumerics
// replaced by "-". `aliases` catches other spellings (US titles, "Frozen 2").
// `year` guards against remakes: a checked score only applies to a film whose
// year is within one year of this one (so The Lion King 2019 is not matched).
// ─────────────────────────────────────────────────────────────────────────────

import { verdictFor } from "./film-rules.js";
import { MORE_FIXED_SCORES, MORE_REVIEWED, LIST_GAPS_REVIEWED } from "./fixed-scores-more.js";

// First batch (50 films) reviewed 2026-12-20; second batch (src/fixed-scores-more.js)
// 2026-12-21, plus five added 2026-12-26. FIXED_SCORES_REVIEWED is the latest review, shown on /how-we-score.
const FIRST_REVIEWED = "2026-12-20";
export const FIXED_SCORES_REVIEWED = LIST_GAPS_REVIEWED;

// Shared defaults: every entry gets reviewed date and a derived verdict.
// The verdict comes from the Safety score alone, with the fixed thresholds in
// src/film-rules.js, so a checked film can't show a label its score contradicts.
function entry(e) {
  const verdict = verdictFor(e.toddler_safe_score);
  return { verdict, reviewed: FIRST_REVIEWED, ...e };
}

const FIRST_BATCH = {
  // ── Very calm (stimulation 1) ──────────────────────────────────────────────
  "my-neighbour-totoro": entry({
    title: "My Neighbour Totoro", year: 1988, aliases: ["my-neighbor-totoro", "totoro"],
    bbfc: "U", bbfc_advice: "very mild threat, upsetting scenes",
    toddler_safe_score: 4, stimulation_score: 1, min_age: 2,
    summary: "Two sisters move to the countryside and befriend Totoro, a gentle forest spirit, while their mother recovers in hospital.",
    safe_reason: "No villain and no violence. The upset is real but brief: the girls worry about their sick mother and little Mei goes missing near the end.",
    stim_reason: "Long, quiet scenes of rain, fields and play, soft music and very few cuts. About as calm as feature films get.",
    scary_moments: ["Mei goes missing and her sister searches for her as it gets dark", "The girls fear their mother is getting worse"],
    positive_tags: ["gentle_pace", "nature", "magic", "friendship"], warning_tags: ["separation_anxiety"],
    parent_note: "A calm first film; the missing-Mei section is the only tense part and ends happily.",
  }),
  "the-gruffalo": entry({
    title: "The Gruffalo", year: 2009, aliases: ["gruffalo"],
    bbfc: "U", bbfc_advice: "very mild scary scenes",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "A clever mouse walks through the deep dark wood, outwitting a fox, an owl and a snake, and then meets the Gruffalo. An adaptation of the picture book.",
    safe_reason: "The predators and the Gruffalo are mildly scary, but the mouse is always in control and the tone is playful.",
    stim_reason: "Slow, storybook pacing with narration, a quiet woodland soundscape and gentle music. Short enough for a first film.",
    scary_moments: ["The Gruffalo first appears", "Predators invite the mouse home to eat him"],
    positive_tags: ["gentle_pace", "short", "animals", "nature"], warning_tags: ["scary_villain"],
    parent_note: "Ideal for toddlers who already know the book; the Gruffalo looks bigger on screen, so watch their face the first time.",
  }),
  "room-on-the-broom": entry({
    title: "Room on the Broom", year: 2012, aliases: [],
    bbfc: "U", bbfc_advice: "no material likely to offend or harm",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "A kind witch makes room on her broomstick for a cat, a dog, a bird and a frog, and they save her from a hungry dragon. An adaptation of the picture book.",
    safe_reason: "BBFC found nothing likely to upset. The dragon is brief and is scared off by the friends.",
    stim_reason: "Rhyming narration, slow camera moves and soft music. Gentle from start to finish.",
    scary_moments: ["A dragon wants to eat the witch"],
    positive_tags: ["gentle_pace", "short", "friendship", "animals", "magic"], warning_tags: [],
    parent_note: "A safe, calm choice for the very youngest viewers.",
  }),
  "the-tiger-who-came-to-tea": entry({
    title: "The Tiger Who Came to Tea", year: 2019, tmdb_year: 2022, aliases: ["tiger-who-came-to-tea"],
    bbfc: "U", bbfc_advice: "very mild rude humour, brief threat",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "A hungry tiger turns up at Sophie's house and eats and drinks everything in it. An adaptation of Judith Kerr's book.",
    safe_reason: "The tiger is friendly and polite; nothing bad happens to anyone.",
    stim_reason: "Hand-drawn, softly coloured and slow, with gentle songs and narration.",
    scary_moments: [],
    positive_tags: ["gentle_pace", "short", "funny", "music_songs"], warning_tags: [],
    parent_note: "Very gentle, and short enough for a first sit-down film.",
  }),
  "winnie-the-pooh": entry({
    title: "Winnie the Pooh", year: 2011, aliases: [],
    bbfc: "U", bbfc_advice: "no material likely to offend or harm",
    toddler_safe_score: 5, stimulation_score: 1, min_age: 2,
    summary: "Pooh and friends set out to rescue Christopher Robin from the imaginary 'Backson', while Pooh hunts for honey.",
    safe_reason: "BBFC found nothing likely to upset. The 'Backson' is imaginary and played for laughs.",
    stim_reason: "Hand-drawn, slow, soft songs and a narrator. Short for a feature film.",
    scary_moments: ["The friends imagine what the Backson looks like"],
    positive_tags: ["gentle_pace", "friendship", "funny", "music_songs", "short"], warning_tags: [],
    parent_note: "One of the calmest full-length films there is; a good choice for winding down.",
  }),

  // ── Gentle (stimulation 2) ─────────────────────────────────────────────────
  "paddington": entry({
    title: "Paddington", year: 2014, aliases: [],
    bbfc: "PG", bbfc_advice: "dangerous behaviour, mild threat, innuendo, infrequent mild bad language",
    toddler_safe_score: 3, stimulation_score: 2, min_age: 4,
    summary: "A polite bear from Peru arrives in London, is taken in by the Brown family, and is hunted by a museum taxidermist.",
    safe_reason: "An earthquake kills Uncle Pastuzo early on, and Millicent the taxidermist wants to stuff Paddington, which is tense for little ones.",
    stim_reason: "Warm, steady pacing and a gentle score; slapstick set pieces are short and fun rather than loud.",
    scary_moments: ["An earthquake destroys Paddington's home and Uncle Pastuzo dies", "Millicent captures Paddington and tries to stuff him"],
    positive_tags: ["funny", "friendship", "happy_ending", "moral_lesson"], warning_tags: ["death_of_parent", "scary_villain"],
    parent_note: "Lovely and calm overall, but the taxidermy climax can frighten under-4s.",
  }),
  "paddington-2": entry({
    title: "Paddington 2", year: 2017, aliases: [],
    bbfc: "PG", bbfc_advice: "mild threat",
    toddler_safe_score: 4, stimulation_score: 2, min_age: 3,
    summary: "Paddington is wrongly sent to prison for stealing a pop-up book, and the Browns set out to catch the real thief.",
    safe_reason: "The villain is comic rather than scary. The train chase and an underwater scene near the end are the only tense moments.",
    stim_reason: "Unhurried, storybook pacing with soft colours. The train finale is the busiest stretch.",
    scary_moments: ["A runaway train chase", "Paddington is trapped underwater in a sinking carriage"],
    positive_tags: ["funny", "friendship", "happy_ending", "moral_lesson"], warning_tags: ["separation_anxiety"],
    parent_note: "Gentler than the first film; the sinking-carriage scene is short and ends well.",
  }),
  "wall-e": entry({
    title: "WALL-E", year: 2008, aliases: ["wall-e-2008", "walle"],
    bbfc: "U", bbfc_advice: "very mild threat and violence",
    toddler_safe_score: 4, stimulation_score: 2, min_age: 3,
    summary: "A lonely rubbish-collecting robot falls for a sleek probe robot and follows her into space.",
    safe_reason: "Mild robot scuffles and peril on a spaceship, all resolved; no one is badly hurt.",
    stim_reason: "The first half is almost silent, slow and dusty. The space section is brighter and busier, but still measured.",
    scary_moments: ["WALL-E is badly damaged near the end before being repaired"],
    positive_tags: ["gentle_pace", "friendship", "happy_ending", "moral_lesson"], warning_tags: [],
    parent_note: "Little dialogue, so younger toddlers can follow it through pictures and music.",
  }),
  "finding-nemo": entry({
    title: "Finding Nemo", year: 2003, aliases: [],
    bbfc: "U", bbfc_advice: "mild threat",
    toddler_safe_score: 3, stimulation_score: 2, min_age: 4,
    summary: "A worried clownfish crosses the ocean to find his son, who has been taken to a dentist's aquarium in Sydney.",
    safe_reason: "The opening shows a barracuda attack that kills Nemo's mum and siblings, followed by sharks, an anglerfish and jellyfish.",
    stim_reason: "Soft ocean colours and a calm score between set pieces. The chases are short.",
    scary_moments: ["Nemo's mother is killed by a barracuda in the opening", "A shark chases Marlin and Dory", "An anglerfish in the dark"],
    positive_tags: ["adventure", "friendship", "animals", "happy_ending"], warning_tags: ["death_of_parent", "separation_anxiety", "animal_peril"],
    parent_note: "You can skip the first five minutes for under-4s; the rest is gentle.",
  }),
  "ponyo": entry({
    title: "Ponyo", year: 2008, aliases: ["ponyo-on-the-cliff-by-the-sea"],
    bbfc: "U", bbfc_advice: "very mild threat",
    toddler_safe_score: 4, stimulation_score: 2, min_age: 3,
    summary: "A goldfish princess wants to become a human girl after she is rescued by five-year-old Sosuke.",
    safe_reason: "A big storm and flooding, and Sosuke's mum goes missing for a while, but the tone stays warm.",
    stim_reason: "Hand-drawn and gentle. The storm sequence is the loudest part.",
    scary_moments: ["A huge storm floods the town", "Sosuke cannot find his mum"],
    positive_tags: ["magic", "friendship", "nature", "happy_ending"], warning_tags: ["separation_anxiety"],
    parent_note: "A calm Studio Ghibli option for 3+, made with young children in mind.",
  }),
  "shaun-the-sheep-movie": entry({
    title: "Shaun the Sheep Movie", year: 2015, aliases: ["shaun-the-sheep-the-movie"],
    bbfc: "U", bbfc_advice: "mild slapstick, threat, rude humour",
    toddler_safe_score: 4, stimulation_score: 2, min_age: 3,
    summary: "Shaun and the flock head to the big city to rescue the Farmer, who has lost his memory.",
    safe_reason: "The animal-catcher Trumper is a pantomime villain; peril is slapstick.",
    stim_reason: "No dialogue, stop-motion and steady pacing. Easy to follow without being loud.",
    scary_moments: ["Trumper catches the animals and locks them up"],
    positive_tags: ["funny", "animals", "friendship", "gentle_pace"], warning_tags: ["scary_villain"],
    parent_note: "No words needed, which makes it great for younger toddlers.",
  }),
  "the-jungle-book": entry({
    title: "The Jungle Book", year: 1967, aliases: [],
    bbfc: "U", bbfc_advice: "very mild threat, violence, discriminatory stereotypes",
    toddler_safe_score: 4, stimulation_score: 2, min_age: 3,
    summary: "Mowgli, a boy raised by wolves, travels through the jungle with Bagheera and Baloo while the tiger Shere Khan hunts him.",
    safe_reason: "Kaa's hypnotising and the short Shere Khan fight are mild. BBFC flags dated racial stereotyping in the monkey king sequence.",
    stim_reason: "Classic hand-drawn pacing with long song sequences.",
    scary_moments: ["Kaa the snake tries to swallow Mowgli", "Shere Khan attacks Baloo"],
    positive_tags: ["music_songs", "animals", "friendship", "funny"], warning_tags: ["scary_villain"],
    parent_note: "Gentle overall; worth talking about the King Louie scene with older children.",
  }),
  "mary-poppins": entry({
    title: "Mary Poppins", year: 1964, aliases: [],
    bbfc: "PG", bbfc_advice: "discriminatory language",
    toddler_safe_score: 4, stimulation_score: 2, min_age: 3,
    summary: "A magical nanny arrives to look after the Banks children and brings the whole family closer together.",
    safe_reason: "No peril to speak of. The PG (re-rated in 2024) is for a discriminatory term used twice, not for anything frightening.",
    stim_reason: "Long, theatrical scenes and songs. The main challenge is its length (2 hrs 19 mins), not intensity.",
    scary_moments: [],
    positive_tags: ["music_songs", "magic", "funny", "happy_ending"], warning_tags: [],
    parent_note: "Calm but long; consider watching it in two sittings.",
  }),
  "the-little-mermaid": entry({
    title: "The Little Mermaid", year: 1989, aliases: [],
    bbfc: "U", bbfc_advice: "no advice published for this release",
    toddler_safe_score: 3, stimulation_score: 2, min_age: 4,
    summary: "Mermaid Ariel trades her voice to the sea witch Ursula for the chance to be human.",
    safe_reason: "Ursula is one of Disney's scariest villains, and the finale has her grow giant before being impaled by a ship.",
    stim_reason: "Hand-drawn, measured pacing and songs; only the storm and finale are loud.",
    scary_moments: ["Ursula's lair and her eels", "Giant Ursula in the storm at the end", "A shark chase early on"],
    positive_tags: ["music_songs", "magic", "happy_ending"], warning_tags: ["scary_villain"],
    parent_note: "Calm until the last ten minutes, which are intense for under-4s.",
  }),
  "beauty-and-the-beast": entry({
    title: "Beauty and the Beast", year: 1991, aliases: [],
    bbfc: "U", bbfc_advice: "mild violence and threat",
    toddler_safe_score: 3, stimulation_score: 2, min_age: 4,
    summary: "Belle is held in an enchanted castle by a Beast, and learns there is a kind heart under his temper.",
    safe_reason: "A wolf attack, the Beast's roaring and Gaston stabbing the Beast in the finale.",
    stim_reason: "Classic hand-drawn pacing with big songs; the wolves and the castle fight are the intense moments.",
    scary_moments: ["Wolves attack Belle and the Beast", "The Beast roars at Belle", "Gaston stabs the Beast and falls"],
    positive_tags: ["music_songs", "magic", "happy_ending", "moral_lesson"], warning_tags: ["scary_villain", "conflict"],
    parent_note: "The Beast's temper can scare under-4s more than the wolves.",
  }),

  // ── Moderate (stimulation 3) ───────────────────────────────────────────────
  "frozen": entry({
    title: "Frozen", year: 2013, aliases: [],
    bbfc: "PG", bbfc_advice: "mild threat",
    toddler_safe_score: 3, stimulation_score: 3, min_age: 3,
    summary: "Princess Anna sets out to find her sister Elsa, whose icy powers have trapped the kingdom in winter.",
    safe_reason: "The girls' parents are lost at sea, wolves chase the sleigh, and a snow monster and a betrayal follow.",
    stim_reason: "Big songs and some loud set pieces, balanced by quieter scenes. Not relentless.",
    scary_moments: ["The parents' ship sinks", "Wolves chase Anna and Kristoff", "Marshmallow the snow monster", "Hans leaves Anna to freeze"],
    positive_tags: ["music_songs", "magic", "friendship", "happy_ending"], warning_tags: ["death_of_parent", "scary_villain"],
    parent_note: "PG in the UK, mostly for the wolves and snow monster; most 3-year-olds cope with a grown-up nearby.",
  }),
  "frozen-ii": entry({
    title: "Frozen II", year: 2019, aliases: ["frozen-2"],
    bbfc: "U", bbfc_advice: "mild threat, very mild violence, rude humour",
    toddler_safe_score: 3, stimulation_score: 3, min_age: 4,
    summary: "Elsa follows a mysterious voice into an enchanted forest to learn where her powers come from.",
    safe_reason: "Darker than the first: huge rock giants, a dangerous water horse, and Olaf fading away for a while.",
    stim_reason: "Bigger set pieces than Frozen, but they are spaced out with songs and slower scenes.",
    scary_moments: ["Elsa battles the water horse at sea", "The earth giants", "Olaf fades away (he comes back)"],
    positive_tags: ["music_songs", "magic", "adventure", "happy_ending"], warning_tags: ["death_of_parent"],
    parent_note: "Rated U, but more intense than Frozen for under-4s.",
  }),
  "toy-story": entry({
    title: "Toy Story", year: 1995, aliases: [],
    bbfc: "PG", bbfc_advice: "mild violence, scary scenes, dangerous behaviour",
    toddler_safe_score: 3, stimulation_score: 3, min_age: 4,
    summary: "Woody the cowboy feels replaced when space ranger Buzz Lightyear arrives, and the two get lost together.",
    safe_reason: "Sid, the boy next door, tortures toys, and his 'mutant toys' look creepy until they turn out to be kind.",
    stim_reason: "Steady pacing with a few chases; the finale with the rocket and the moving van is the busiest part.",
    scary_moments: ["Sid's room and his mutant toys", "Sid's dog chases the toys", "Buzz is strapped to a rocket"],
    positive_tags: ["friendship", "funny", "adventure", "happy_ending"], warning_tags: ["scary_villain"],
    parent_note: "PG in the UK for Sid's room; the toys there are the scariest part for under-4s.",
  }),
  "toy-story-2": entry({
    title: "Toy Story 2", year: 1999, aliases: [],
    bbfc: "U", bbfc_advice: "very mild violence, threat",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 3,
    summary: "Woody is stolen by a toy collector, and Buzz leads a rescue mission across town.",
    safe_reason: "Peril is short and quickly resolved. Jessie's song about being abandoned is sad.",
    stim_reason: "Balanced: a few chases and an airport finale, with plenty of calmer scenes.",
    scary_moments: ["Woody's nightmare about being thrown away", "The airport baggage-system chase"],
    positive_tags: ["friendship", "funny", "adventure", "happy_ending"], warning_tags: ["separation_anxiety"],
    parent_note: "Gentler than the first film; the sad Jessie song may need a cuddle.",
  }),
  "toy-story-3": entry({
    title: "Toy Story 3", year: 2010, aliases: [],
    bbfc: "U", bbfc_advice: "mild violence and scary scenes",
    toddler_safe_score: 2, stimulation_score: 3, min_age: 5,
    summary: "The toys end up at a daycare run by a bitter teddy bear, as Andy leaves for university.",
    safe_reason: "Rated U, but Lotso is a genuinely menacing villain, the cymbal monkey is creepy, and the toys hold hands facing a furnace.",
    stim_reason: "Moderate pace overall; the landfill and incinerator sequence is long and loud.",
    scary_moments: ["The cymbal monkey watching on the CCTV", "Big Baby", "The toys sliding towards the incinerator"],
    positive_tags: ["friendship", "funny", "moral_lesson"], warning_tags: ["scary_villain", "separation_anxiety", "nightmares"],
    parent_note: "The incinerator scene frightens many under-5s even though everyone survives.",
  }),
  "toy-story-4": entry({
    title: "Toy Story 4", year: 2019, aliases: [],
    bbfc: "U", bbfc_advice: "very mild violence, scary scenes",
    toddler_safe_score: 3, stimulation_score: 3, min_age: 4,
    summary: "Woody looks after Forky, a toy made from a spork, and finds Bo Peep again in an antique shop.",
    safe_reason: "Gabby Gabby's ventriloquist dummies are creepy and chase the toys; otherwise it is gentle.",
    stim_reason: "Mostly moderate, with a busy carnival climax.",
    scary_moments: ["The ventriloquist dummies stalking the antique shop", "A cat nearly eats a toy"],
    positive_tags: ["friendship", "funny", "adventure"], warning_tags: ["scary_villain", "nightmares"],
    parent_note: "The dummies are the thing to watch for with sensitive children.",
  }),
  "finding-dory": entry({
    title: "Finding Dory", year: 2016, aliases: [],
    bbfc: "U", bbfc_advice: "infrequent mild threat",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 3,
    summary: "Forgetful Dory searches for the parents she lost as a baby, with help from Marlin and Nemo.",
    safe_reason: "A giant squid chase and baby Dory getting lost are the only tense moments.",
    stim_reason: "Busier than Finding Nemo, with a chaotic lorry chase at the end.",
    scary_moments: ["A giant squid chase", "Baby Dory is lost and alone"],
    positive_tags: ["friendship", "funny", "animals", "happy_ending"], warning_tags: ["separation_anxiety"],
    parent_note: "Less frightening than Finding Nemo, but children who worry about getting lost may need reassurance.",
  }),
  "monsters-inc": entry({
    title: "Monsters, Inc.", year: 2001, aliases: ["monsters-inc-2001"],
    bbfc: "U", bbfc_advice: "mild comic violence",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 3,
    summary: "Two monsters who scare children for a living find a little girl has followed them into the monster world.",
    safe_reason: "The monsters are friendly; Randall and a scare-extracting machine are mild threats, played for comedy.",
    stim_reason: "Moderate pace; the door-vault chase at the end is the busiest part.",
    scary_moments: ["Randall tries to kidnap Boo", "The scream-extractor machine"],
    positive_tags: ["friendship", "funny", "happy_ending"], warning_tags: [],
    parent_note: "Good for children who are anxious about monsters, as it makes them friendly.",
  }),
  "lilo-stitch": entry({
    title: "Lilo & Stitch", year: 2002, aliases: ["lilo-and-stitch"],
    bbfc: "U", bbfc_advice: "no advice published for this release",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 3,
    summary: "A lonely Hawaiian girl adopts a 'dog' who is really an escaped alien experiment.",
    safe_reason: "Alien chases and the threat of Lilo being taken from her sister, all resolved warmly.",
    stim_reason: "Stitch's chaos is energetic, but there are many quiet family moments in between.",
    scary_moments: ["Lilo is captured by Captain Gantu", "A social worker plans to take Lilo away"],
    positive_tags: ["friendship", "funny", "happy_ending", "moral_lesson"], warning_tags: ["separation_anxiety"],
    parent_note: "This score is for the 2002 animated film, not the 2025 remake.",
  }),
  "up": entry({
    title: "Up", year: 2009, aliases: [],
    bbfc: "U", bbfc_advice: "mild threat",
    toddler_safe_score: 3, stimulation_score: 3, min_age: 4,
    summary: "An old man ties balloons to his house to fly to South America, with a young scout stowed away on the porch.",
    safe_reason: "An early montage shows Carl's wife dying, and the villain's dogs and fight on the airship are tense.",
    stim_reason: "Quiet first half; the airship finale is loud and action-heavy.",
    scary_moments: ["Ellie's death in the opening montage", "The pack of dogs hunting Kevin", "The fight on the airship"],
    positive_tags: ["adventure", "friendship", "funny", "happy_ending"], warning_tags: ["sad_ending", "conflict"],
    parent_note: "The opening is more upsetting for parents than toddlers; the dogs are the scary bit for little ones.",
  }),
  "luca": entry({
    title: "Luca", year: 2021, aliases: [],
    bbfc: "U", bbfc_advice: "very mild violence, threat, language",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 4,
    summary: "A young sea monster explores an Italian seaside town in human form with his new best friend.",
    safe_reason: "A bully and townsfolk who hunt sea monsters create mild threat; nothing graphic.",
    stim_reason: "Sunny and relaxed, with a few bike-race and chase sequences.",
    scary_moments: ["Fishermen hunt the sea monsters", "Ercole the bully"],
    positive_tags: ["friendship", "adventure", "funny", "happy_ending"], warning_tags: ["conflict"],
    parent_note: "Easygoing summer film, better for 4+ who can follow the story.",
  }),
  "inside-out": entry({
    title: "Inside Out", year: 2015, aliases: [],
    bbfc: "U", bbfc_advice: "very mild threat",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 4,
    summary: "Inside an 11-year-old girl's mind, her emotions Joy and Sadness get lost and must find their way back.",
    safe_reason: "Little threat, but the imaginary friend Bing Bong fading away is very sad.",
    stim_reason: "Colourful and busy in places, with quieter emotional scenes.",
    scary_moments: ["Bing Bong fades away", "A giant clown in the subconscious"],
    positive_tags: ["educational", "funny", "moral_lesson", "happy_ending"], warning_tags: ["sad_ending"],
    parent_note: "The ideas land better with 5+, but it is gentle enough for 4s.",
  }),
  "coco": entry({
    title: "Coco", year: 2017, aliases: [],
    bbfc: "PG", bbfc_advice: "mild threat, violence",
    toddler_safe_score: 3, stimulation_score: 3, min_age: 5,
    summary: "A boy who loves music is accidentally transported to the Land of the Dead on the Day of the Dead.",
    safe_reason: "Skeletons are friendly, but a murder is revealed, and a character is thrown into a pit.",
    stim_reason: "Bright, busy visuals and music, with slower family scenes.",
    scary_moments: ["Miguel is turned into a skeleton", "The truth about Héctor's poisoning", "Miguel is thrown into a sinkhole"],
    positive_tags: ["music_songs", "adventure", "moral_lesson", "happy_ending"], warning_tags: ["scary_villain", "death_of_parent"],
    parent_note: "Deals with death head-on; better for 5+ who can talk about it afterwards.",
  }),
  "zootropolis": entry({
    title: "Zootropolis", year: 2016, aliases: ["zootopia"],
    bbfc: "PG", bbfc_advice: "mild threat",
    toddler_safe_score: 3, stimulation_score: 3, min_age: 5,
    summary: "A rabbit police officer and a con-artist fox uncover a plot in a city of animals.",
    safe_reason: "Animals turning 'savage' and attacking are jumpy; the plot is a detective story.",
    stim_reason: "Moderate pace with a few chases; a lot of dialogue.",
    scary_moments: ["A jaguar goes savage and chases Judy and Nick", "Nick appears to attack Judy"],
    positive_tags: ["friendship", "funny", "moral_lesson"], warning_tags: ["scary_villain", "conflict"],
    parent_note: "More for 5+, as much of the plot is dialogue.",
  }),
  "the-lion-king": entry({
    title: "The Lion King", year: 1994, aliases: [],
    bbfc: "U", bbfc_advice: "mild emotional intensity (Special Edition)",
    toddler_safe_score: 2, stimulation_score: 3, min_age: 5,
    summary: "Lion cub Simba flees after his father's death and must return to face his uncle Scar.",
    safe_reason: "Mufasa's death is shown on screen and Simba is told it was his fault. Scar and the hyenas are frightening.",
    stim_reason: "The stampede and final fight are intense, but there are long gentle scenes and songs.",
    scary_moments: ["The wildebeest stampede and Mufasa's death", "Hyenas chase the cubs", "Simba fights Scar in the fire"],
    positive_tags: ["music_songs", "animals", "moral_lesson"], warning_tags: ["death_of_parent", "scary_villain"],
    parent_note: "This score is for the 1994 animated film. Mufasa's death upsets many under-5s.",
  }),
  "tangled": entry({
    title: "Tangled", year: 2010, aliases: [],
    bbfc: "PG", bbfc_advice: "mild violence, threat and brief sight of blood",
    toddler_safe_score: 2, stimulation_score: 3, min_age: 5,
    summary: "Rapunzel leaves her tower for the first time with a charming thief, not knowing she was stolen as a baby.",
    safe_reason: "Mother Gothel's emotional manipulation, a stabbing with brief blood, and her fall from the tower.",
    stim_reason: "Moderate pace with action set pieces like the dam burst, and plenty of songs.",
    scary_moments: ["Gothel stabs Flynn", "The dam bursts and floods the cave", "Gothel falls from the tower"],
    positive_tags: ["music_songs", "adventure", "funny", "happy_ending"], warning_tags: ["scary_villain"],
    parent_note: "PG in the UK; the ending is darker than most Disney princess films.",
  }),
  "the-wild-robot": entry({
    title: "The Wild Robot", year: 2024, aliases: [],
    bbfc: "U", bbfc_advice: "very mild threat, violence, language, rude humour",
    toddler_safe_score: 3, stimulation_score: 3, min_age: 5,
    summary: "A robot stranded on a wild island raises an orphaned gosling and learns to live with the animals.",
    safe_reason: "Rated U, but animals die (some implied, some played for jokes), there is a forest fire and a robot attack.",
    stim_reason: "Beautiful, painterly and often quiet, with some loud action scenes.",
    scary_moments: ["The gosling's family is killed by accident", "A winter storm", "Robots attack the island"],
    positive_tags: ["nature", "animals", "moral_lesson", "friendship"], warning_tags: ["death_of_parent", "animal_peril"],
    parent_note: "Gentle-looking but emotionally heavy; better for 5+.",
  }),
  "moana": entry({
    title: "Moana", year: 2016, aliases: [],
    bbfc: "PG", bbfc_advice: "mild threat",
    toddler_safe_score: 3, stimulation_score: 4, min_age: 4,
    summary: "A chief's daughter sails across the ocean with the demigod Maui to restore the heart of Te Fiti.",
    safe_reason: "The lava monster Te Kā and the death of Moana's grandmother are the hardest parts.",
    stim_reason: "Loud action set pieces (coconut pirates, a giant crab, the lava monster) and fast songs.",
    scary_moments: ["Gramma Tala dies", "The Kakamora attack", "Te Kā the lava monster"],
    positive_tags: ["music_songs", "adventure", "moral_lesson", "happy_ending"], warning_tags: ["scary_villain"],
    parent_note: "PG in the UK; Te Kā is very scary for some under-4s.",
  }),

  // ── High energy (stimulation 4) ────────────────────────────────────────────
  "moana-2": entry({
    title: "Moana 2", year: 2024, aliases: [],
    bbfc: "PG", bbfc_advice: "mild threat",
    toddler_safe_score: 3, stimulation_score: 4, min_age: 4,
    summary: "Moana answers a call from her ancestors and sails to find a lost island with a new crew.",
    safe_reason: "Storms, sea monsters and a giant clam, softened with comedy. BBFC notes flashing lights.",
    stim_reason: "Frequent loud action sequences, fast cuts and flashing lights.",
    scary_moments: ["A giant clam swallows the crew", "The storm god's lightning"],
    positive_tags: ["music_songs", "adventure", "friendship", "happy_ending"], warning_tags: ["loud_intense"],
    parent_note: "Busier than the first Moana; contains flashing images.",
  }),
  "encanto": entry({
    title: "Encanto", year: 2021, aliases: [],
    bbfc: "U", bbfc_advice: "very mild threat, injury detail",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 3,
    summary: "Mirabel, the only member of her magical family without a gift, tries to save their enchanted house.",
    safe_reason: "Little real danger; the grandfather's death is told in a flashback and the house collapses at the end.",
    stim_reason: "Dense, very colourful and fast songs that fill much of the film; BBFC notes flashing lights.",
    scary_moments: ["The house cracks and collapses", "Abuela's flashback of losing her husband"],
    positive_tags: ["music_songs", "magic", "moral_lesson", "happy_ending"], warning_tags: ["loud_music"],
    parent_note: "Safe content-wise, but the pace and colour can overexcite sensitive toddlers.",
  }),
  "cars": entry({
    title: "Cars", year: 2006, aliases: [],
    bbfc: "PG", bbfc_advice: "mild bad language",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 3,
    summary: "A cocky race car gets stuck in a sleepy desert town and learns about friendship.",
    safe_reason: "Almost no threat; the PG is for mild language. One big crash in the final race.",
    stim_reason: "Loud engines, crowds and rock music in the races; the town scenes in the middle are slower.",
    scary_moments: ["The King's crash in the final race"],
    positive_tags: ["friendship", "moral_lesson", "funny"], warning_tags: ["loud_intense"],
    parent_note: "Gentle in content but the races are loud; the middle hour is much calmer.",
  }),
  "inside-out-2": entry({
    title: "Inside Out 2", year: 2024, aliases: [],
    bbfc: "U", bbfc_advice: "very mild threat, language, upsetting scenes, violence, rude humour",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 5,
    summary: "Riley turns 13 and new emotions led by Anxiety take over her mind.",
    safe_reason: "Nothing frightening; the 'anxiety attack' scene may be hard to watch for anxious children.",
    stim_reason: "Fast, frantic sequences driven by Anxiety, and busier visuals than the first film.",
    scary_moments: ["Anxiety spins out of control near the end"],
    positive_tags: ["educational", "funny", "moral_lesson"], warning_tags: [],
    parent_note: "Aimed at older children; little ones may find it busy rather than scary.",
  }),
  "paddington-in-peru": entry({
    title: "Paddington in Peru", year: 2024, aliases: [],
    bbfc: "PG", bbfc_advice: "mild threat",
    toddler_safe_score: 4, stimulation_score: 3, min_age: 4,
    summary: "Paddington and the Browns travel to Peru to find Aunt Lucy, who has gone missing.",
    safe_reason: "Rapids, a collapsing temple and a treasure-hunting villain; all comic in tone.",
    stim_reason: "More action set pieces than the earlier films, but still warm and steady.",
    scary_moments: ["The boat goes over rapids", "The temple collapses"],
    positive_tags: ["adventure", "funny", "friendship", "happy_ending"], warning_tags: ["separation_anxiety"],
    parent_note: "A bit busier than Paddington 2 but still a calm-ish choice.",
  }),
  "peter-rabbit": entry({
    title: "Peter Rabbit", year: 2018, aliases: [],
    bbfc: "PG", bbfc_advice: "mild threat, comic violence",
    toddler_safe_score: 3, stimulation_score: 4, min_age: 5,
    summary: "Peter Rabbit wages war on the new owner of Mr McGregor's garden.",
    safe_reason: "Comic violence includes electrocution and explosions, old Mr McGregor dies, and a deliberate allergy attack.",
    stim_reason: "Frenetic slapstick and a loud pop soundtrack. Very different from the books.",
    scary_moments: ["Mr McGregor dies at the start", "Explosives blow up the burrow"],
    positive_tags: ["funny", "animals"], warning_tags: ["loud_music", "conflict"],
    parent_note: "Not like the gentle books; for a calm Beatrix Potter, try the TV series instead.",
  }),
  "sing": entry({
    title: "Sing", year: 2016, aliases: [],
    bbfc: "U", bbfc_advice: "very mild bad language, threat, rude humour",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 3,
    summary: "A koala theatre owner holds a singing competition to save his theatre.",
    safe_reason: "The theatre collapses and a mouse is chased by bears; nobody is hurt.",
    stim_reason: "Back-to-back pop songs, loud performances and quick cuts.",
    scary_moments: ["The theatre floods and collapses"],
    positive_tags: ["music_songs", "funny", "happy_ending"], warning_tags: ["loud_music"],
    parent_note: "Fine content-wise; the volume and pace make it a daytime film, not a bedtime one.",
  }),
  "sing-2": entry({
    title: "Sing 2", year: 2021, aliases: [],
    bbfc: "U", bbfc_advice: "very mild bad language, threat, violence, rude humour",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 3,
    summary: "Buster Moon's company try to put on a show in a glitzy city for a ruthless wolf mogul.",
    safe_reason: "The wolf villain dangles Buster off a roof; otherwise light.",
    stim_reason: "Big, loud musical numbers and fast pacing throughout.",
    scary_moments: ["Jimmy Crystal hangs Buster off a building"],
    positive_tags: ["music_songs", "funny", "happy_ending"], warning_tags: ["loud_music"],
    parent_note: "Like Sing, but louder; best earlier in the day.",
  }),
  "despicable-me": entry({
    title: "Despicable Me", year: 2010, aliases: [],
    bbfc: "U", bbfc_advice: "very mild scary scenes, slapstick violence and language",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 3,
    summary: "A supervillain adopts three girls as part of a plan to steal the moon, and grows to love them.",
    safe_reason: "Slapstick and cartoon gadget violence; the girls are kidnapped briefly at the end.",
    stim_reason: "Fast gags, Minion chaos and quick cuts.",
    scary_moments: ["Vector kidnaps the girls"],
    positive_tags: ["funny", "happy_ending", "moral_lesson"], warning_tags: [],
    parent_note: "Fun but fast; the Minions are a big hit with toddlers.",
  }),
  "minions": entry({
    title: "Minions", year: 2015, aliases: [],
    bbfc: "U", bbfc_advice: "mild comic violence",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 4,
    summary: "Three Minions search for a new evil boss and end up working for Scarlet Overkill in 1960s London.",
    safe_reason: "Cartoon violence and a dungeon scene played for laughs.",
    stim_reason: "Constant slapstick, loud 60s pop and frantic chases.",
    scary_moments: ["Scarlet Overkill's dungeon"],
    positive_tags: ["funny"], warning_tags: ["loud_intense"],
    parent_note: "No real scares, but very busy and loud.",
  }),
  "the-secret-life-of-pets": entry({
    title: "The Secret Life of Pets", year: 2016, aliases: [],
    bbfc: "U", bbfc_advice: "mild action, rude humour",
    toddler_safe_score: 3, stimulation_score: 4, min_age: 4,
    summary: "Two rival dogs get lost in New York and are chased by a gang of abandoned pets.",
    safe_reason: "A snake in the sewers, animal-control vans and a bus crash are tense for little ones.",
    stim_reason: "Fast chases, constant noise and quick cuts.",
    scary_moments: ["A viper in the sewers", "A bus crashes off a bridge"],
    positive_tags: ["funny", "animals", "friendship"], warning_tags: ["animal_peril", "loud_intense"],
    parent_note: "Lively and fun for 4+; under-4s may find the chases too much.",
  }),
  "paw-patrol-the-movie": entry({
    title: "PAW Patrol: The Movie", year: 2021, aliases: ["paw-patrol"],
    bbfc: "U", bbfc_advice: "very mild threat, rude humour, upsetting scenes",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 3,
    summary: "The pups go to Adventure City to stop Mayor Humdinger from causing chaos.",
    safe_reason: "Rescues and a storm machine, all resolved. Chase's flashback about being abandoned is a little sad.",
    stim_reason: "Loud, fast rescues and bright colours, louder and longer than the TV show.",
    scary_moments: ["A tornado-making machine", "Chase remembers being lost as a puppy"],
    positive_tags: ["friendship", "adventure", "happy_ending"], warning_tags: ["loud_intense"],
    parent_note: "Safe for PAW Patrol fans but very lively; not one for before bed.",
  }),
  "paw-patrol-the-mighty-movie": entry({
    title: "PAW Patrol: The Mighty Movie", year: 2023, aliases: [],
    bbfc: "U", bbfc_advice: "very mild threat, violence, rude humour, upsetting scenes",
    toddler_safe_score: 4, stimulation_score: 4, min_age: 3,
    summary: "A magic meteor gives the pups superpowers, and they face a mad scientist who wants them.",
    safe_reason: "Superhero action and a villain who steals the pups' powers; nobody is hurt.",
    stim_reason: "Even more action than the first film: meteors, superpowers and rapid cuts.",
    scary_moments: ["Victoria Vance steals the pups' powers"],
    positive_tags: ["friendship", "adventure", "happy_ending"], warning_tags: ["loud_intense"],
    parent_note: "Like the first movie, a lot of noise and action for little ones.",
  }),
  "kung-fu-panda": entry({
    title: "Kung Fu Panda", year: 2008, aliases: [],
    bbfc: "PG", bbfc_advice: "mild martial arts action",
    toddler_safe_score: 3, stimulation_score: 4, min_age: 5,
    summary: "A clumsy panda is chosen as the Dragon Warrior and must stop the snow leopard Tai Lung.",
    safe_reason: "Martial arts fights are frequent, and Tai Lung's prison escape is intense.",
    stim_reason: "Fast fights, loud music and quick cuts, though the training scenes are lighter.",
    scary_moments: ["Tai Lung escapes from prison", "Tai Lung beats the Furious Five"],
    positive_tags: ["funny", "moral_lesson", "adventure"], warning_tags: ["scary_villain", "conflict"],
    parent_note: "PG for fight scenes; better for 5+.",
  }),

  // ── Very intense (stimulation 5) ───────────────────────────────────────────
  "trolls": entry({
    title: "Trolls", year: 2016, aliases: [],
    bbfc: "U", bbfc_advice: "mild comic threat",
    toddler_safe_score: 4, stimulation_score: 5, min_age: 3,
    summary: "Poppy and the grumpy Branch set out to rescue their friends from the Bergens, who eat trolls to feel happy.",
    safe_reason: "The Bergens want to eat the trolls, but it is played for comedy and nobody is hurt.",
    stim_reason: "Saturated colour, glitter, near-constant pop songs and very fast editing.",
    scary_moments: ["Chef captures the trolls in a pot"],
    positive_tags: ["music_songs", "friendship", "funny", "happy_ending"], warning_tags: ["loud_music", "loud_intense"],
    parent_note: "Gentle story, very high stimulation; watch for overexcitement in sensitive toddlers.",
  }),
  "trolls-world-tour": entry({
    title: "Trolls World Tour", year: 2020, aliases: [],
    bbfc: "U", bbfc_advice: "very mild threat, rude humour, language",
    toddler_safe_score: 4, stimulation_score: 5, min_age: 3,
    summary: "Queen Barb of the Rock Trolls wants to destroy every other kind of music, and Poppy sets out to stop her.",
    safe_reason: "Mild threat only; the trolls are briefly turned grey and lifeless by rock music.",
    stim_reason: "Even louder than Trolls: rock, techno and pop battles, flashing colour and rapid cuts.",
    scary_moments: ["Barb's mind-controlling rock power chord"],
    positive_tags: ["music_songs", "friendship", "moral_lesson"], warning_tags: ["loud_music", "loud_intense"],
    parent_note: "One of the most stimulating films on our list; daytime only for sensitive children.",
  }),
  "the-super-mario-bros-movie": entry({
    title: "The Super Mario Bros. Movie", year: 2023, aliases: ["super-mario-bros-movie", "the-super-mario-bros-movie-2023"],
    bbfc: "PG", bbfc_advice: "mild violence, threat",
    toddler_safe_score: 3, stimulation_score: 5, min_age: 5,
    summary: "Plumber Mario is pulled into the Mushroom Kingdom and teams up with Princess Peach to rescue his brother from Bowser.",
    safe_reason: "Bowser is a fire-breathing villain, and there is a lot of fighting, though nobody is badly hurt.",
    stim_reason: "Almost non-stop action, video-game pacing, loud music and very quick cuts.",
    scary_moments: ["Luigi lost in the Dark Lands", "Bowser attacks Brooklyn"],
    positive_tags: ["adventure", "funny", "friendship"], warning_tags: ["scary_villain", "loud_intense"],
    parent_note: "PG in the UK; very fast and loud, better for 5+.",
  }),
};

export const FIXED_SCORES = { ...FIRST_BATCH };
for (const [slug, e] of Object.entries(MORE_FIXED_SCORES)) {
  if (!FIXED_SCORES[slug]) FIXED_SCORES[slug] = entry({ reviewed: MORE_REVIEWED, ...e });
}

// ── Lookup ───────────────────────────────────────────────────────────────────

export function slugifyTitle(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const ALIAS_INDEX = (() => {
  const idx = {};
  for (const [slug, e] of Object.entries(FIXED_SCORES)) {
    idx[slug] = slug;
    idx[slugifyTitle(e.title)] = slug;
    for (const a of e.aliases || []) idx[a] = slug;
  }
  return idx;
})();

// Films James approved from the weekly ops queue (littlescreen-ops Worker).
// They live in one KV key, not in this file, and are merged in at runtime by
// loadApprovedScores() in src/approved-scores.js. Pass the whole current set:
// approved films no longer in it (withdrawn) are taken out again. An entry
// written in this file always wins and is never replaced or removed.
export function syncApprovedScores(entries) {
  const next = entries && typeof entries === "object" ? entries : {};
  for (const [slug, e] of Object.entries(FIXED_SCORES)) {
    if (e.approved_via && !next[slug]) {
      delete FIXED_SCORES[slug];
      for (const [k, v] of Object.entries(ALIAS_INDEX)) if (v === slug) delete ALIAS_INDEX[k];
    }
  }
  let added = 0;
  for (const [slug, raw] of Object.entries(next)) {
    if (!slug || !raw || (FIXED_SCORES[slug] && !FIXED_SCORES[slug].approved_via)) continue;
    const e = entry({ ...raw, reviewed: raw.reviewed || FIXED_SCORES_REVIEWED, approved_via: raw.approved_via || "ops-queue" });
    FIXED_SCORES[slug] = e;
    ALIAS_INDEX[slug] = slug;
    ALIAS_INDEX[slugifyTitle(e.title)] ||= slug;
    for (const a of e.aliases || []) ALIAS_INDEX[a] ||= slug;
    added++;
  }
  return added;
}

// Returns { slug, ...entry } or null. `year`, when known, must be within one
// year of the checked film, so remakes with the same title don't match.
// `tmdb_year` is for films TMDB dates wrongly: that year is accepted too.
export function yearMatches(e, year) {
  const y = Number(year);
  return !y || !e?.year || Math.abs(y - e.year) <= 1 || y === e.tmdb_year;
}

export function getFixedScore(slugOrTitle, year) {
  const key = ALIAS_INDEX[slugifyTitle(slugOrTitle)];
  if (!key) return null;
  const e = FIXED_SCORES[key];
  if (!yearMatches(e, year)) return null;
  return { slug: key, ...e };
}

// The fields a checked score overrides. Title, year, poster and streaming stay
// as TMDB gives them; summary is kept from the AI only when we have none.
const OVERRIDE_FIELDS = [
  "title", "toddler_safe_score", "stimulation_score", "verdict", "positive_tags",
  "warning_tags", "parent_note", "summary", "bbfc", "bbfc_advice",
  "safe_reason", "stim_reason", "scary_moments", "min_age", "reviewed",
];

// Returns the film with checked fields laid over the AI's, plus
// score_source: "checked"; or the film unchanged with score_source: "ai".
export function applyFixedScore(film, slugHint) {
  if (!film || typeof film !== "object" || Array.isArray(film)) return film;
  const fixed = getFixedScore(film.title, film.year) || (slugHint ? getFixedScore(slugHint, film.year) : null);
  if (!fixed) return { ...film, score_source: film.score_source || "ai" };
  const out = { ...film };
  for (const k of OVERRIDE_FIELDS) if (fixed[k] !== undefined) out[k] = fixed[k];
  out.score_source = "checked";
  return out;
}
