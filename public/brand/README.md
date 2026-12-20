# Little Screen brand assets

Concept A, "Moon screen": a small rounded telly on two feet with a crescent moon on the screen.
Every file here is plain paths. No fonts load, and the SVGs have no masks or filters.

## Files

| File | Use |
|---|---|
| `brand/logo.svg` | Full-colour logo (mark + "little screen") for light backgrounds |
| `brand/logo-reversed.svg` | Same, with paper-coloured text for ink/dark backgrounds |
| `brand/logo-mono.svg` | One colour, `fill="currentColor"`. Inline it to take the text colour (as an `<img>` it renders black) |
| `brand/logo-mark.svg` | Icon only, full colour |
| `brand/logo-mark-mono.svg` | Icon only, one colour (`currentColor`), with the moon cut out |
| `brand/logo@3x.png` | PNG logo for email or anywhere that can't take SVG |
| `favicon.svg`, `favicon.ico` (16/32/48), `favicon-16x16.png`, `favicon-32x32.png` | Browser tab |
| `apple-touch-icon.png` (180) | iOS home screen |
| `brand/icon-192.png`, `brand/icon-512.png`, `brand/icon-maskable-512.png` | Web app manifest |
| `brand/social-avatar.png` (800) | Profile picture; platforms crop it to a circle |
| `og-image.png` (1200×630) | Default share image |

## Head tags

```html
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:image" content="https://littlescreen.app/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="theme-color" content="#FBF5EA">
```

Header logo: `<a href="/" class="logo"><img src="/brand/logo.svg" alt="Little Screen" height="40"></a>`
(the lockup is about 3.9× as wide as it is tall).

## Palette and type

Paper `#FBF5EA` · Ink `#2E2A3F` · Apricot `#EE9A55` · Sage `#6E9B7E` · Dusk `#5F7FA6` (mark body) · Moon `#FBE3A6` · Blush `#E7A59A`

Wordmark: Fraunces SemiBold (wght 600, SOFT 100, WONK 0, opsz 72), outlined. Suggested site pairing: Fraunces (SOFT 100) for headings, Nunito for body.

Keep clear space of at least the moon's width around the logo. Don't put the full-colour mark on dusk-blue or apricot backgrounds; use the one-colour version there.
