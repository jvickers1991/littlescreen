import { SIGNUP_HTML } from "./newsletter.js";
import { regionPicker, usOfferBar, REGION_SCRIPT } from "./region.js";

// ─────────────────────────────────────────────────────────────────────────────
// One header, one mobile tab bar and one set of head tags for every page.
//
// The Worker runs every HTML response (static pages in public/ and the pages
// it renders itself) through applySiteChrome(), which swaps each page's own
// <header> and tab bar for these and adds the theme, fonts and favicons.
// Four destinations only: Search, Browse (films and TV), In cinemas, How we score.
// ─────────────────────────────────────────────────────────────────────────────

const NAV = [
  ["/", "Search"],
  ["/films", "Browse"],
  ["/cinema", "In cinemas"],
  ["/how-we-score", "How we score"],
];

function currentNav(pathname) {
  const p = pathname.replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  if (p === "/" || p === "/index") return "/";
  if (p === "/films" || p === "/top10" || p === "/tv" || p.startsWith("/film/") || p.startsWith("/tv/") || /^\/(calm|not-scary|too-scary|films-for|overstimulating)/.test(p)) return "/films";
  if (p === "/cinema") return "/cinema";
  if (p === "/how-we-score" || p === "/stimulation" || p === "/about") return "/how-we-score";
  return "";
}

export function siteHeader(pathname, region = "uk") {
  const cur = currentNav(pathname);
  return `<header class="ls-header">
  <a class="ls-logo" href="/" aria-label="Little Screen home"><img src="/brand/logo.svg" alt="Little Screen" width="133" height="34"></a>
  <nav class="ls-nav" aria-label="Main">${NAV.map(([href, label]) => `<a href="${href}"${href === cur ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
  ${regionPicker(region)}
  <a class="ls-list" href="/?list=1" id="lsHeaderList">My list <span class="ls-list-count" id="watchlistCount"></span></a>
</header>`;
}

// Simple line icons (no emoji).
const ICON = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  films:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/></svg>',
  cinema: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 18v2M16 18v2"/></svg>',
  how:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  list:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
};

export function siteTabbar(pathname) {
  const cur = currentNav(pathname);
  const item = (href, icon, label) => `<a href="${href}" data-tab="${href}"${href === cur ? ' aria-current="page"' : ""}>${ICON[icon]}${label}</a>`;
  return `<nav class="ls-tabbar" aria-label="Main">
  ${item("/", "search", "Search")}${item("/films", "films", "Browse")}${item("/cinema", "cinema", "Cinemas")}${item("/how-we-score", "how", "Scores")}
  <a href="/?list=1" data-tab="list" id="lsTabList">${ICON.list}My list<span class="ls-count" id="lsTabCount"></span></a>
</nav>`;
}

const FONTS = "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,400..700,100,0&family=Nunito:wght@400;500;600;700&display=swap";

export const HEAD_TAGS = `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="apple-mobile-web-app-title" content="Little Screen">
<meta name="theme-color" content="#FBF5EA">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">`;

// Runs after the page's own <style> blocks so the theme wins.
const THEME_LINK = '<link rel="stylesheet" href="/theme.css">';

// Keeps the list count in the header and tab bar in step, and opens the list
// in place on the homepage.
const CHROME_SCRIPT = `<script>
(function(){
  try{ var n=JSON.parse(localStorage.getItem('ls_watchlist')||'[]').length;
    ['watchlistCount','lsTabCount'].forEach(function(id){var c=document.getElementById(id);if(c&&n){c.textContent=n;c.classList.add('has');}}); }catch(e){}
  if((location.pathname==='/'||location.pathname==='/index.html')&&typeof openWatchlist==='function'){
    ['lsHeaderList','lsTabList'].forEach(function(id){var l=document.getElementById(id);if(l)l.addEventListener('click',function(e){e.preventDefault();openWatchlist();});});
  }
})();
</script>`;

// Service worker, home screen button and refresh-on-return (public/app.js).
const APP_SCRIPT = '<script src="/app.js" defer></script>';

// Quiet support link added to every page's footer (or a small footer where a
// page has none).
const SUPPORT_LINK = `<a class="ls-support" href="https://buymeacoffee.com/littlescreen" target="_blank" rel="noopener" style="color:inherit">Support Little Screen ☕</a>`;

// The site's own social accounts, shown as icons in every page's footer.
const SOCIALS = [
  ["Instagram", "https://www.instagram.com/littlescreenai/", "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"],
  ["Facebook", "https://www.facebook.com/share/18G9vfnpK5/", "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"],
  ["TikTok", "https://www.tiktok.com/@little.screen.clip", "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"],
  ["LinkedIn", "https://www.linkedin.com/company/little-screen/", "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"],
];
export const SOCIAL_LINKS = `<div class="ls-social" style="display:flex;justify-content:center;gap:4px;margin-top:8px">${SOCIALS.map(([name, href, icon]) => `<a href="${href}" target="_blank" rel="noopener" aria-label="Little Screen on ${name}" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;color:#6B6780"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${icon}"/></svg></a>`).join("")}</div>`;

// One quiet line under the scores on film pages. Just the two accounts parents use most.
export const FOLLOW_LINE = `<p class="ls-follow" style="text-align:center;font-size:14px;color:#6B6780;margin:0 0 20px">Follow for calm film ideas: ${["Instagram", "Facebook"].map((name) => `<a href="${SOCIALS.find((s) => s[0] === name)[1]}" target="_blank" rel="noopener" style="display:inline-block;padding:10px 4px;text-decoration:underline">${name}</a>`).join(" · ")}</p>`;

// "Add to your home screen", in every page's footer. Hidden until public/app.js
// knows this browser can do it; never shown inside the installed app.
export const INSTALL_HTML = `<div id="lsInstall" hidden style="margin-top:8px"><button type="button" id="lsInstallBtn" style="min-height:44px;padding:0 18px;border:1.5px solid #E9DFCC;border-radius:12px;background:#FFFFFF;color:#2E2A3F;font:600 15px Nunito,system-ui,sans-serif;cursor:pointer">Add to your home screen</button><div id="lsInstallSteps" role="status" style="max-width:340px;margin:0 auto;font-size:14px;line-height:1.5;color:#4A4660"></div></div>`;

// opts.signup: add the weekly email signup box above the footer (only once the
// Buttondown key is set; see src/newsletter.js). Never on error pages.
// opts.search: search box HTML to go under the header (src/search-box.js).
// opts.region: "uk" or "us"; opts.offerUs: show the one-tap US offer (src/region.js).
export function applySiteChrome(response, pathname, opts = {}) {
  if (!(response.headers.get("Content-Type") || "").includes("text/html")) return response;
  if (pathname.startsWith("/admin")) return response;
  const region = opts.region || "uk";
  const signup = Boolean(opts.signup) && response.status < 400 ? SIGNUP_HTML : "";
  let headerDone = false, tabDone = false, footerDone = false;
  return new HTMLRewriter()
    // Drop the old per-page font links and favicons; ours go in below.
    .on('link[href*="fonts.googleapis.com/css"]', { element(el) { el.remove(); } })
    .on('link[rel="icon"], link[rel="apple-touch-icon"], meta[name="theme-color"]', { element(el) { el.remove(); } })
    .on("html", { element(el) { el.setAttribute("data-region", region); } })
    .on("head", { element(el) { el.prepend(HEAD_TAGS, { html: true }); el.append(THEME_LINK, { html: true }); } })
    .on("body > header, header.ls-header", { element(el) {
      if (headerDone) { el.remove(); return; }
      headerDone = true; el.replace(siteHeader(pathname, region) + (opts.offerUs ? usOfferBar() : "") + (opts.search || ""), { html: true });
    } })
    .on("nav.ls-tabbar", { element(el) {
      if (tabDone) { el.remove(); return; }
      tabDone = true; el.replace(siteTabbar(pathname), { html: true });
    } })
    .on("footer", { element(el) {
      if (footerDone) return;
      footerDone = true;
      if (signup) el.before(signup, { html: true });
      el.onEndTag((end) => { end.before(`${INSTALL_HTML}${SOCIAL_LINKS}<p style="margin-top:8px;font-size:13px;color:#6B6780">${SUPPORT_LINK}</p>`, { html: true }); });
    } })
    .on("body", { element(el) {
      el.onEndTag((end) => {
        if (!footerDone) end.before(`${signup}<footer style="text-align:center;padding:24px 16px 96px;font-size:13px;color:#6B6780">${INSTALL_HTML}${SOCIAL_LINKS}${SUPPORT_LINK}</footer>`, { html: true });
        if (!tabDone) end.before(siteTabbar(pathname), { html: true });
        end.before(CHROME_SCRIPT + REGION_SCRIPT + APP_SCRIPT, { html: true });
      });
    } })
    .transform(response);
}
