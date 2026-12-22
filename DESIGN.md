# Little Screen design system

Read this before you build or restyle any screen. The tokens come from the `:root` block in `public/index.html`, and the static pages and `src/film-theme.js` repeat them. If you change a token, change it in all four places: `index.html`, `cinema.html`, `top10.html` and `src/film-theme.js`.

## Product character

**Calm, warm, trustworthy.** The page should feel like a bedtime film night: quiet navy, soft amber light, nothing flashing. A worried parent should be able to answer "is this OK for my child?" in one glance.

## Colour

| Token | Value | Use |
|---|---|---|
| `--navy` | `#0d1b2a` | Page background |
| `--navy-mid` / `--card-bg` | `#162336` | Cards, panels, modals |
| `--navy-light` | `#1e3150` | Inputs, inset surfaces, skeletons |
| `--card-border` | `#1e3a5f` | Borders and dividers only. Too dark for icons or text (1.4:1) |
| `--cream` | `#f5efe6` | Headings and primary text |
| `--text-light` | `#c8d8e8` | Body text (11:1) |
| `--text-muted` | `#7a9ab5` | Labels and hints (5.4:1 on cards, so the minimum for text) |
| `--amber` | `#e8a838` | **The one accent:** primary buttons, links, focus ring, "Good" verdict, middle scores |
| `--mint` | `#81b29a` | Calm or good: low stimulation, high safety, "Great" verdict, success |
| `--coral` | `#e07a5f` | Caution: high stimulation, low safety, warnings, errors |
| Meter track | `#2a4466` | Empty meter segments |
| Empty icon | `#4a6585` | Empty stars and inactive icons (about 3:1) |

Score colours always mean the same thing: **mint is good for a toddler, amber is in between, coral is a concern.** That holds for both scores, so a low Stimulation score and a high Safety score are both mint.

## Typography

- **Fraunces** (serif, 300/600/700, italic 400): the logo, page titles and film titles. The italic amber `<em>` is a signature, so use it once per page at most.
- **DM Sans** (300–600): everything else.
- Scale: hero `clamp(1.8rem, 4.5vw, 3.2rem)` · page title 1.6–2rem · card title 1.2rem · body 0.85–0.95rem · label 0.65–0.72rem in uppercase with 0.1em tracking.
- Line height: 1.15 for headings, 1.5–1.6 for body text.
- Fallbacks: `serif` and `sans-serif`. The fonts load with `display=swap`.

## Spacing, radius and elevation

- Spacing comes in 0.25rem steps. Use 0.25, 0.5, 0.75, 1, 1.25, 1.5 and 2rem only.
- Radius: 6px for posters and skeleton lines, 8px for notes and inputs, 12px for cards, 16px for panels and modals, 40px+ for pills and buttons.
- Elevation: flat. Cards rely on borders, not shadows. The only shadow is on the autocomplete dropdown.

## Motion

- Use 0.15–0.2s ease for hover and state changes, and 0.4s for the card fade-up.
- The skeleton shimmer runs at 1.4s. The hero stars twinkle, and that is decoration only.
- `prefers-reduced-motion: reduce` turns off every animation and transition. This is a low-stimulation brand, so keep it that way.

## Components

- **Score meter** (`scoreMeter()` in `index.html`, `filmScoreMeters()` in `src/film-theme.js`): name, `n/5`, a five-segment bar, a plain-English word and a direction hint. The words are fixed:
  - Stimulation: 1–2 Calm & gentle · 3 Moderate pace · 4 High energy · 5 Very intense
  - Safety: 5–4 Very safe · 3 Generally safe · 2 Some concerns · 1 Not recommended
  - Stimulation always comes first. **Never use stars for scores.** Stars mean "more is better", and that is wrong for Stimulation.
- **Verdict badge:** Great for toddlers (mint) · Good for toddlers (amber) · Parental caution (coral).
- **Buttons:** `.btn-primary` (amber, pill, 44px tall) is for one primary action per card or state. `.btn-secondary` (outline) is for the alternative, such as Clear filters. Icon buttons are 44×44 and need an `aria-label`.
- **Chips:** `.dtag` and `.age-btn` toggle buttons carry `aria-pressed`. Tags in results are static `<span>`s with no emoji.
- **Cards:** header (poster, title link, meta, verdict) → scores → heads up → parent note → summary → what's great → where to watch → actions.
- **State card** (`.state-card`): a title, one line of human explanation, then one primary recovery action.
- **Navigation:** the header nav shows on desktop. At 600px and below, the bottom tab bar (Search, Top 10, Cinema, Guide, My list) appears and respects `safe-area-inset-bottom`.
- **Modal:** a centred dialog on desktop and a bottom sheet on phones. Escape closes it, and focus returns to the opener.

## Do not

- Use stars, or any "more is better" icon, for the Stimulation score.
- Add a second accent colour, or blue links. Little Screen links are amber.
- Put emoji on every tag or heading. Emoji are for nav icons and verdicts only.
- Hide the main action behind hover, or make a touch target smaller than 44px on phones.
- Show a blank screen or a bare spinner while waiting. Use a skeleton plus a message.
- Use `alert()`. Show messages inline, next to the thing that failed.
- Make claims the data can't support, such as fake ratings or inflated counts.

## State matrix

| Screen | State | Trigger | What the user sees | Recovery |
|---|---|---|---|---|
| Search | First run | Page load | Hero, search, example pills, example Paddington card | "Check Paddington now" |
| Search | Loading | Search submitted (about 5–10s for the AI) | Rotating message ("Checking for scary bits…") and a skeleton card | Wait. The button is disabled while the request runs |
| Search | Success | Result returned | Result card, scrolled into view on phones | Add to my list, share, vote |
| Search | Not found | AI says `not_found` | "We couldn't find that film" with a spelling tip | Search again (focuses the input) |
| Search | Not suitable | Safety 1–2 | Caution card with reasons | Search another film |
| Search | Error | 5xx, bad JSON | "We couldn't check that film just now". The input is kept | Try again |
| Search | Busy | 429 | "Lots of parents searching right now" | Try again |
| Search | Offline | `navigator.onLine` false or network error | Top banner plus "You're offline". The input is kept | Try again once back online. The banner clears itself |
| Search | Partial | Poster, streaming or similar films missing | Emoji poster, the section is hidden | None needed |
| Discover | Loading | Find me films | Same skeleton as search | — |
| Discover | Empty | Nothing matched the filters | "No films matched" with advice | Clear filters |
| Discover | Error / offline | As search | As search, with filters kept | Try again |
| My list | Empty | No saved films | Explanation | Find a film (closes the sheet and focuses search) |
| My list | Removed | Remove tapped | "Removed X" bar | Undo |
| Review form | Invalid | No stars, or under 10 characters | Inline message, focus moves to the field | Fix the field |
| Review form | Sending | Submit | Button reads "Sending…" and is disabled | — |
| Review form | Error | Network, 5xx or 429 | Inline message. The text is kept | Submit again |
| Review form | Success | 200 | "Thank you, it will appear once approved" | — |
| In Cinemas | Loading | Page load | Message plus three skeleton cards | — |
| In Cinemas | Empty | No U/PG listings | "No U or PG films showing right now" | Search a film |
| In Cinemas | Error / offline | Fetch failed | Specific title and message | Try again (shows the skeleton again) |
| In Cinemas | Rating failed | Analyse failed | Inline "Couldn't rate this film just now" | Try again button |
| Parent answers (film, TV) | Under 5 answers | Page load | Intro, the age question, and "Results show here once 5 parents have answered". Never a count | Answer |
| Parent answers (film, TV) | 5+ answers | Page load | "7 of 9 parents of 3-year-olds said it didn't scare their child" in the scores panel, with the full list in "What parents say" | Answer |
| Parent answers (film, TV) | Invalid / error | Missing tap, failed check, 429, 5xx | Inline message. The answers are kept | Send again |
| Parent answers (film, TV) | Sent / already sent | 200 / 409 | The form is replaced by a thank you, or a note that this connection has already answered | — |
| Film page | Success | Cached or fresh scores | Meters, checked-score panel or AI note, guide sections | Vote, answer the parent questions, search another |
| Film page | Scores unavailable | AI failed (503, noindex) | "We couldn't load the scores" | Try again (reload), Search another film |
| Film page | Not found | No TMDB match | Plain 404 text | **Gap:** should use the styled 404 page |
| Top 10 | Loading / empty / error | Fetch | Text message with a "Search a film" link | **Gap:** no skeleton or retry yet |

## Responsive checks

Test at 320, 375, 390 and 430px, and at 1280px for desktop. Last run on 20 December 2026 at all four phone widths on the homepage, search result, error, Discover, My list sheet, In Cinemas and a film page: no horizontal overflow and no JS errors.
