// ─────────────────────────────────────────────────────────────────────────────
// "Made in" filter: All / UK-made / US-made, on every list of films or shows
// and in Discover.
//
// Taken from the country on each title's Wikipedia page (checked 2026-12-23),
// or from the maker where there's no page (Magic Light, Channel 4). A title
// made by both countries is in both. Where a country only shared the cost of
// somebody else's film or show (Garfield and Clifford list the UK; Klaus lists
// both; PJ Masks and Pocoyo list the UK), it isn't counted, because a parent
// asking for UK shows doesn't mean those. Bluey (Australia), PAW Patrol
// (Canada), Totoro (Japan) and the like are in neither, so they show under All.
//
// The page always holds the full list and a small script hides rows, so search
// engines, caching and storage are unaffected.
// ─────────────────────────────────────────────────────────────────────────────

const UK_FILMS = [
  "the-gruffalo", "the-gruffalo-s-child", "room-on-the-broom", "stick-man", "zog", "zog-and-the-flying-doctors",
  "the-highway-rat", "the-snail-and-the-whale", "superworm", "the-smeds-and-the-smoos", "tabby-mctat",
  "tiddler", "the-scarecrows-wedding",
  "the-tiger-who-came-to-tea", "the-snowman", "the-snowman-and-the-snowdog", "we-re-going-on-a-bear-hunt",
  "paddington", "paddington-2", "paddington-in-peru", "shaun-the-sheep-movie",
  "a-shaun-the-sheep-movie-farmageddon", "wallace-gromit-vengeance-most-fowl",
  "chicken-run-dawn-of-the-nugget", "peppa-pig-my-first-cinema-experience", "octonauts-and-the-caves-of-sac-actun",
];
const UK_US_FILMS = [
  "chicken-run", "wallace-and-gromit-the-curse-of-the-were-rabbit", "arthur-christmas", "wonka",
  "peter-rabbit", "peter-rabbit-2-the-runaway",
];
const US_FILMS = [
  "winnie-the-pooh", "wall-e", "finding-nemo", "the-jungle-book", "mary-poppins", "the-little-mermaid",
  "beauty-and-the-beast", "frozen", "frozen-ii", "toy-story", "toy-story-2", "toy-story-3", "toy-story-4",
  "finding-dory", "monsters-inc", "lilo-stitch", "up", "luca", "inside-out", "coco", "zootropolis",
  "the-lion-king", "tangled", "the-wild-robot", "moana", "moana-2", "encanto", "cars", "inside-out-2", "sing",
  "sing-2", "despicable-me", "minions", "the-secret-life-of-pets", "kung-fu-panda", "trolls",
  "trolls-world-tour", "the-super-mario-bros-movie", "my-little-pony-a-new-generation", "the-peanuts-movie",
  "the-many-adventures-of-winnie-the-pooh", "the-tigger-movie", "the-aristocats", "lady-and-the-tramp",
  "one-hundred-and-one-dalmatians", "snow-white-and-the-seven-dwarfs", "peter-pan", "the-fox-and-the-hound",
  "bambi", "dumbo", "the-muppet-christmas-carol", "mary-poppins-returns", "christopher-robin",
  "the-polar-express", "a-bug-s-life", "monsters-university", "cars-2", "cars-3", "the-incredibles",
  "incredibles-2", "onward", "the-good-dinosaur", "brave", "turning-red", "lightyear", "elio", "elemental",
  "soul", "hoppers", "toy-story-5",
  "ratatouille", "wish", "aladdin", "hercules", "mulan", "the-princess-and-the-frog", "bolt", "big-hero-6",
  "wreck-it-ralph", "ralph-breaks-the-internet", "raya-and-the-last-dragon", "zootropolis-2", "shrek", "shrek-2",
  "madagascar", "how-to-train-your-dragon", "kung-fu-panda-3", "kung-fu-panda-4", "puss-in-boots-the-last-wish",
  "the-croods", "the-boss-baby", "trolls-band-together", "the-bad-guys", "despicable-me-2", "despicable-me-3",
  "despicable-me-4", "minions-the-rise-of-gru", "the-secret-life-of-pets-2", "migration", "the-grinch",
  "the-lorax", "hop", "the-garfield-movie", "clifford-the-big-red-dog", "sonic-the-hedgehog",
  "spies-in-disguise", "bee-movie", "meet-the-robinsons", "hotel-transylvania", "the-lego-movie",
  "the-lego-movie-2-the-second-part", "ice-age", "prep-landing",
];
// Checked and in neither list, so a missing title is a slip, not a decision.
export const ELSEWHERE_FILMS = [
  "my-neighbour-totoro", "ponyo", "spirited-away", "kiki-s-delivery-service", "ernest-celestine", "klaus",
  "paw-patrol-the-movie", "paw-patrol-the-mighty-movie",
];

const UK_SHOWS = [
  "in-the-night-garden", "teletubbies", "twirlywoos", "postman-pat", "sarah-and-duck", "clangers", "puffin-rock",
  "jojo-and-gran-gran", "hey-duggee", "numberblocks", "alphablocks", "bing", "timmy-time", "bob-the-builder",
  "love-monster", "the-adventures-of-paddington", "octonauts", "thomas-and-friends", "ben-and-hollys-little-kingdom",
  "peppa-pig", "fireman-sam", "go-jetters", "shaun-the-sheep", "supertato",
];
const UK_US_SHOWS = ["moon-and-me", "peter-rabbit"];
const US_SHOWS = [
  "daniel-tigers-neighbourhood", "ms-rachel", "mickey-mouse-clubhouse", "sesame-street", "dora-the-explorer",
  "blippi", "spidey-and-his-amazing-friends", "cocomelon",
];
export const ELSEWHERE_SHOWS = ["pocoyo", "bluey", "paw-patrol", "gigantosaurus", "masha-and-the-bear", "pj-masks"];

const index = (uk, both, us) => Object.fromEntries([
  ...uk.map((s) => [s, ["uk"]]), ...both.map((s) => [s, ["uk", "us"]]), ...us.map((s) => [s, ["us"]]),
]);
const MADE = { film: index(UK_FILMS, UK_US_FILMS, US_FILMS), tv: index(UK_SHOWS, UK_US_SHOWS, US_SHOWS) };

// TMDB country codes → what we store on a newly scored film's record.
export function madeFromCountries(codes) {
  const list = Array.isArray(codes) ? codes : [];
  return [list.includes("GB") && "uk", list.includes("US") && "us"].filter(Boolean);
}

// ["uk"], ["us"], both, or [] (made elsewhere, or not known).
export function madeIn(kind, slug, record) {
  return MADE[kind]?.[slug] || (Array.isArray(record?.made_in) ? record.made_in : []);
}

export function madeAttr(kind, slug, record) {
  return ` data-made="${madeIn(kind, slug, record).filter((m) => m === "uk" || m === "us").join(" ")}"`;
}

// The filter bar. It stays hidden unless the page has both UK and US titles,
// so a Pixar or Julia Donaldson list never shows a pointless filter. The choice
// is remembered on the device only (localStorage, "ls_made").
export function madeFilterBar(kind) {
  const noun = { tv: "shows", both: "movies and shows" }[kind] || "films";
  const other = kind !== "film" ? "Bluey (Australia)" : "My Neighbour Totoro (Japan)";
  return `<div class="made-filter" id="madeFilter" hidden>
  <div class="made-options" role="group" aria-label="Where the ${noun} were made">
    <button type="button" data-made-pick="all" aria-pressed="true">All ${noun}</button><button type="button" data-made-pick="uk" aria-pressed="false">UK-made</button><button type="button" data-made-pick="us" aria-pressed="false">US-made</button>
  </div>
  <p class="made-status" role="status"></p>
</div>
<script>
document.addEventListener('DOMContentLoaded',function(){
  var bar=document.getElementById('madeFilter'),items=[].slice.call(document.querySelectorAll('main li[data-made]'));
  var has=function(li,c){return li.getAttribute('data-made').split(' ').indexOf(c)>=0;};
  var count=function(c){var seen={};items.forEach(function(li){if(has(li,c)){var a=li.querySelector('a');seen[a?a.getAttribute('href'):li.textContent]=1;}});return Object.keys(seen).length;};
  var n={uk:count('uk'),us:count('us')};
  if(!n.uk||!n.us)return;
  var lists=[].slice.call(document.querySelectorAll('main ul')).filter(function(u){return u.querySelector('li[data-made]');});
  function apply(c){
    items.forEach(function(li){li.hidden=c!=='all'&&!has(li,c);});
    lists.forEach(function(u){
      var empty=!u.querySelector('li:not([hidden])'),box=u.closest('main section')||u;
      box.hidden=empty;
      if(box===u&&u.previousElementSibling&&u.previousElementSibling.tagName==='H2')u.previousElementSibling.hidden=empty;
    });
    [].forEach.call(document.querySelectorAll('main .answer'),function(e){e.hidden=c!=='all';});
    [].forEach.call(bar.querySelectorAll('button'),function(b){b.setAttribute('aria-pressed',String(b.getAttribute('data-made-pick')===c));});
    bar.querySelector('.made-status').textContent=c==='all'?'':'Showing '+n[c]+' made in the '+c.toUpperCase()+'. ${noun[0].toUpperCase() + noun.slice(1)} from other countries, like ${other}, are under All ${noun}.';
  }
  bar.hidden=false;
  bar.addEventListener('click',function(e){
    var b=e.target.closest('[data-made-pick]');if(!b)return;
    var c=b.getAttribute('data-made-pick');
    try{localStorage.setItem('ls_made',c);}catch(x){}
    apply(c);
    if(window.gtag)gtag('event','made_in_filter',{made_in:c});
  });
  var saved='all';try{saved=localStorage.getItem('ls_made')||'all';}catch(x){}
  if(saved==='uk'||saved==='us')apply(saved);
});
</script>`;
}
