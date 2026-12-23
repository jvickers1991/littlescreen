// ─────────────────────────────────────────────────────────────────────────────
// /how-we-score: how the Safe and Stimulation scores work, and the full list of
// checked films from src/fixed-scores.js (so the page never goes out of date).
// ─────────────────────────────────────────────────────────────────────────────

import { TAPS_MIN } from "./parent-taps.js";
import { FIXED_SCORES, FIXED_SCORES_REVIEWED } from "./fixed-scores.js";
import { FILM_GA_SNIPPET } from "./seo.js";
import { MOBILE_TABBAR } from "./film-theme.js";

const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function dots(n, colour) {
  let out = "";
  for (let i = 1; i <= 5; i++) out += `<span class="dot" style="background:${i <= n ? colour : "#E9DFCC"}"></span>`;
  return `<span class="dots" aria-label="${n} out of 5">${out}</span>`;
}

// Stimulation is shown as a calm-to-intense bar: segments run green to amber,
// so a higher number reads as "busier", not "better".
const STIM_SCALE = ["#6E9B7E", "#9DB07A", "#C9B66B", "#E6A85C", "#EE9A55"];
function stimBar(n) {
  let out = "";
  for (let i = 1; i <= 5; i++) out += `<span class="seg" style="background:${i <= n ? STIM_SCALE[i - 1] : "#E9DFCC"}"></span>`;
  return `<span class="stimbar" aria-label="Stimulation ${n} out of 5, ${["", "very calm", "gentle", "moderate", "high energy", "very intense"][n]}">${out}</span>`;
}

function checkedTable() {
  const rows = Object.entries(FIXED_SCORES)
    .sort((a, b) => a[1].stimulation_score - b[1].stimulation_score || b[1].toddler_safe_score - a[1].toddler_safe_score || a[1].title.localeCompare(b[1].title))
    .map(([slug, f]) => `<tr>
        <td><a href="/film/${esc(slug)}">${esc(f.title)}</a> <span class="yr">${esc(f.year)}</span></td>
        <td>${esc(f.bbfc)}</td>
        <td>${dots(f.toddler_safe_score, "#3F6B4F")}</td>
        <td>${stimBar(f.stimulation_score)}</td>
        <td>${esc(f.min_age)}+</td>
      </tr>`).join("");
  return `<div class="table-wrap"><table>
      <thead><tr><th>Film</th><th>BBFC</th><th>Safety</th><th>Stimulation</th><th>Age</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

export function handleHowWeScore() {
  const count = Object.keys(FIXED_SCORES).length;
  const reviewed = new Date(FIXED_SCORES_REVIEWED).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>How we score films for toddlers · Little Screen</title>
<meta name="description" content="How Little Screen's Safety and Stimulation scores work: the BBFC advice we start from, what we look for in pace, noise and colour, and which films have been checked.">
<link rel="canonical" href="https://littlescreen.app/how-we-score">
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,400..700,100,0&family=Nunito:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  *{margin:0;padding:0;box-sizing:border-box;}
  body{font-family:'Nunito',sans-serif;background:#FBF5EA;color:#2E2A3F;line-height:1.7;}
  header{background:#FFFFFF;border-bottom:1px solid #E9DFCC;padding:16px 32px;display:flex;align-items:center;justify-content:space-between;}
  .logo{font-family:'Fraunces',serif;font-size:22px;color:#2E2A3F;text-decoration:none;}
  .back{font-size:14px;color:#6B6780;text-decoration:none;}.back:hover{color:#4A6A90;}
  .content{max-width:760px;margin:0 auto;padding:56px 24px;}
  h1{font-family:'Fraunces',serif;font-size:40px;color:#2E2A3F;margin-bottom:12px;letter-spacing:-0.5px;line-height:1.15;}
  .lede{font-size:17px;color:#4A4660;margin-bottom:40px;}
  h2{font-size:20px;font-weight:600;color:#2E2A3F;margin:44px 0 12px;}
  h3{font-size:16px;font-weight:600;color:#2E2A3F;margin:24px 0 8px;}
  p{font-size:15px;color:#5C5870;margin-bottom:16px;}
  ul{font-size:15px;color:#5C5870;margin:0 0 16px 22px;}ul li{margin-bottom:8px;}
  strong{color:#2E2A3F;font-weight:600;}
  a{color:#4A6A90;}
  .scale{border:1px solid #E9DFCC;border-radius:12px;overflow:hidden;margin:12px 0 20px;}
  .scale div{display:grid;grid-template-columns:96px 1fr;gap:12px;padding:12px 16px;border-top:1px solid #E9DFCC;font-size:14px;color:#5C5870;}
  .scale div:first-child{border-top:0;}
  .scale b{color:#2E2A3F;font-weight:600;}
  .stimbar{display:inline-flex;gap:3px;vertical-align:middle;}.stimbar .seg{display:inline-block;width:14px;height:8px;border-radius:4px;}
  .dots{white-space:nowrap}.dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:3px;}
  .callout{border:1px solid rgba(52,211,153,0.35);background:rgba(52,211,153,0.06);border-radius:12px;padding:16px 18px;margin:20px 0;}
  .callout p{margin:0;color:#4A4660;}
  .table-wrap{overflow-x:auto;margin-top:12px;}
  table{width:100%;border-collapse:collapse;font-size:14px;}
  th{text-align:left;color:#6B6780;font-weight:500;padding:8px 10px;border-bottom:1px solid #E9DFCC;white-space:nowrap;}
  td{padding:8px 10px;border-bottom:1px solid #F4ECDD;color:#4A4660;vertical-align:middle;}
  td a{color:#2E2A3F;text-decoration:none;}td a:hover{color:#4A6A90;}
  .yr{color:#6B6780;font-size:12px;}
  footer{text-align:center;padding:32px;color:#6B6780;font-size:13px;border-top:1px solid #E9DFCC;}
  footer a{color:#6B6780;}
</style>
${FILM_GA_SNIPPET}
</head>
<body>
<header>
  <a class="logo" href="/">Little Screen</a>
  <a class="back" href="/">← Search films</a>
</header>
<main class="content">
  <h1>How we score films</h1>
  <p class="lede">Every film gets two scores out of 5. <strong>Safety</strong> is about what happens in the film. <strong>Stimulation</strong> is about how it feels to watch: pace, noise and colour. They measure different things, so a film can be very safe and still very stimulating.</p>

  <div class="callout"><p><strong>✓ Checked scores.</strong> For ${count} popular films, both scores are fixed and explained on the film's page. Each one is a judgement made with AI help against the rules on this page, starting from the BBFC's published classification and advice. We work from published information, not from watching each film. Once set, the AI that scores other films can't change them. Last reviewed ${esc(reviewed)}.</p></div>
  <p>For every other film, the scores are an <strong>AI estimate</strong> made with the same rules, using the checked films as reference points. Film pages say clearly which kind of score you are looking at.</p>

  <h2>Safety score</h2>
  <p>We start from the <a href="https://www.bbfc.co.uk" rel="noopener">BBFC</a> rating and content advice, then ask how a 2 to 4 year old is likely to experience it. We look at threat and scary villains, violence, the death of a parent or pet, separation, and how quickly danger is resolved. A U rating doesn't guarantee a high score: Toy Story 3 is a U but its incinerator scene frightens many young children.</p>
  <div class="scale">
    <div><span>${dots(5, "#3F6B4F")}</span><span><b>No real concerns.</b> Nothing likely to upset a toddler. <i>The Gruffalo, Room on the Broom</i></span></div>
    <div><span>${dots(4, "#3F6B4F")}</span><span><b>Very mild.</b> Brief, quickly resolved peril or a sad moment. <i>Paddington 2, Toy Story 2</i></span></div>
    <div><span>${dots(3, "#3F6B4F")}</span><span><b>Some scary or sad moments.</b> A frightening villain, a death, or a tense set piece. Watch together. <i>Frozen, Finding Nemo</i></span></div>
    <div><span>${dots(2, "#3F6B4F")}</span><span><b>Some concerns.</b> Sustained peril or an upsetting death on screen. Better for 5+. <i>The Lion King, Tangled</i></span></div>
    <div><span>${dots(1, "#3F6B4F")}</span><span><b>Not recommended</b> for under-5s.</span></div>
  </div>
  <p>The label you see on each film comes straight from this score: <b>4 or 5 is "Suitable"</b>, <b>3 is "Watch together"</b>, and <b>1 or 2 is "Caution"</b> with "Not recommended for under 5s". The AI never writes the label itself.</p>

  <h2>Stimulation score</h2>
  <p>Stimulation is not about content. It is about how hard a film works your child's senses. Many parents notice that fast, loud films can leave toddlers wired or overwhelmed, especially near bedtime. We look at four things:</p>
  <ul>
    <li><strong>Pace:</strong> how often the picture cuts and how fast scenes move.</li>
    <li><strong>Sound:</strong> volume, sudden loud noises, and how much of the film is music.</li>
    <li><strong>Visuals:</strong> saturated colour, flashing images and busy frames.</li>
    <li><strong>Action:</strong> how much of the running time is chases, fights or big set pieces, and whether there are quiet scenes in between.</li>
  </ul>
  <div class="scale">
    <div><span>${stimBar(1)}</span><span><b>Very calm.</b> Slow, few cuts, soft sound. <i>My Neighbour Totoro, Winnie the Pooh</i></span></div>
    <div><span>${stimBar(2)}</span><span><b>Gentle.</b> Steady pace with short busy moments. <i>Paddington 2, Finding Nemo, Shaun the Sheep Movie</i></span></div>
    <div><span>${stimBar(3)}</span><span><b>Moderate.</b> Loud set pieces balanced by quiet scenes. <i>Frozen, Toy Story, Coco</i></span></div>
    <div><span>${stimBar(4)}</span><span><b>High energy.</b> Frequent action, fast cuts, loud music. <i>PAW Patrol: The Movie, Encanto, Sing</i></span></div>
    <div><span>${stimBar(5)}</span><span><b>Very intense.</b> Near-constant action or music, very fast cuts. <i>Trolls, The Super Mario Bros. Movie</i></span></div>
  </div>
  <p>The BBFC doesn't rate stimulation, which is why we do. Trolls is a U and scores 5 for stimulation; Mary Poppins is a PG (for a dated slur) and scores 2.</p>

  <h2>TV shows</h2>
  <p>We score a TV series as a whole, on the same two scales. The BBFC doesn't rate most TV, so each show's Safety score starts from <a href="https://www.commonsensemedia.org/">Common Sense Media</a>'s published review (its suggested age and its violence and scariness rating). Stimulation is our own judgement, using published descriptions of pace and shot length where they exist. Where a source names a particular episode parents should know about, like Bluey's "The Sign", we list it on the show's page. TV scores are set with AI help in the same way as checked films, and we only show them for shows we've checked. We don't show quick AI estimates for TV. <a href="/tv">See all checked TV shows</a>.</p>

  <h2>Parent reviews</h2>
  <p>On every film and TV page, parents who've watched it can tell us how it went in a few taps. We show the results next to our scores once at least ${TAPS_MIN} parents have answered. They never change our scores, so you can see where parents and our guide disagree.</p>

  <h2>What our scores are not</h2>
  <ul>
    <li><strong>Not a lab measurement.</strong> We haven't timed every cut with software. Stimulation is a judgement made against the four points above, and two careful people could differ by one point.</li>
    <li><strong>Not medical advice.</strong> There is research linking fast-paced screen content to short-term effects on young children's attention, but no agreed scale. Ours is a practical guide.</li>
    <li><strong>Not a replacement for you.</strong> You know your child. A 3-year-old who loves dinosaurs may cope with scenes that upset another.</li>
  </ul>
  <p>Think a score is wrong? Use the "Do these scores look right?" buttons on the film page. Votes help us decide which films to re-check.</p>

  <h2>All ${count} checked films</h2>
  <p>Sorted from calmest to most stimulating. Tap a film for the reasons behind its scores.</p>
  ${checkedTable()}
  <p style="margin-top:28px;font-size:14px;color:#6B6780">Little Screen is free, with no ads and no sign-up. If it's helped you, you can <a href="https://buymeacoffee.com/littlescreen" target="_blank" rel="noopener">buy us a coffee ☕</a>.</p>
</main>
<footer>Little Screen &copy; 2026 &nbsp;&middot;&nbsp; <a href="/stimulation">Screen stimulation guide</a> &nbsp;&middot;&nbsp; <a href="/privacy">Privacy Policy</a></footer>
${MOBILE_TABBAR}
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
