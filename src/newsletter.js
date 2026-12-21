// ─────────────────────────────────────────────────────────────────────────────
// Weekly email signup ("one calm film for the weekend").
//
// The list lives in Buttondown, not here: Buttondown sends the confirmation
// email (double opt-in), stores consent and handles unsubscribes. This Worker
// only passes the address on and never stores it.
//
//   POST /api/subscribe  { email, page, utm_source?, utm_medium?, utm_campaign?, website }
//
// `website` is a honeypot: a hidden field people never fill in.
// The signup box (SIGNUP_HTML) is added above every page's footer by
// applySiteChrome, only when the BUTTONDOWN_API_KEY secret is set, so the
// feature stays invisible until the Buttondown account exists.
// ─────────────────────────────────────────────────────────────────────────────

const BUTTONDOWN_API = "https://api.buttondown.com/v1/subscribers";
// Pinned so a Buttondown API change can't silently break signups.
const BUTTONDOWN_VERSION = "2026-11-10";
const SITE = "https://littlescreen.app";

const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

export function isEmail(s) {
  return typeof s === "string" && s.length <= 254 && EMAIL_RE.test(s);
}

// Only keep a page path on our own site, for Buttondown's referrer_url.
export function referrerFor(page) {
  if (typeof page !== "string" || !page.startsWith("/") || page.startsWith("//")) return SITE + "/";
  return SITE + page.slice(0, 200).replace(/[^\w\-./]/g, "");
}

const utm = (v) => (typeof v === "string" ? v.slice(0, 60).replace(/[^\w\-.]/g, "") : "");

// Buttondown error codes that mean "this address is already on the list".
// Answer them like a new signup, so the form never reveals who is subscribed.
const ALREADY = new Set(["email_already_exists", "subscriber_already_exists"]);
const BAD_EMAIL = new Set(["email_invalid", "email_empty", "email_blocked", "subscriber_blocked", "subscriber_suppressed", "ip_address_spammy"]);

export async function handleSubscribe(req, env, { jsonResponse, checkRateLimit, getClientIP }, fetchImpl = fetch) {
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, req, { status: 405 });
  if (!env.BUTTONDOWN_API_KEY) return jsonResponse({ error: "Signups aren't open yet." }, req, { status: 503 });

  let body;
  try { body = await req.json(); } catch { body = null; }
  if (!body || typeof body !== "object") return jsonResponse({ error: "Bad request" }, req, { status: 400 });

  // Bots fill every field. Pretend it worked and do nothing.
  if (body.website) return jsonResponse({ ok: true }, req);

  const email = String(body.email || "").trim().toLowerCase();
  if (!isEmail(email)) return jsonResponse({ error: "That doesn't look like an email address." }, req, { status: 400 });

  if (!(await checkRateLimit(env, req, "subscribe")))
    return jsonResponse({ error: "Too many tries. Please wait a little and try again." }, req, { status: 429 });

  const payload = { email_address: email, referrer_url: referrerFor(body.page) };
  const ip = getClientIP(req);
  if (ip && ip !== "unknown") payload.ip_address = ip;
  for (const k of ["utm_source", "utm_medium", "utm_campaign"]) { const v = utm(body[k]); if (v) payload[k] = v; }

  let res, data = null;
  try {
    res = await fetchImpl(BUTTONDOWN_API, {
      method: "POST",
      headers: {
        Authorization: `Token ${env.BUTTONDOWN_API_KEY}`,
        "X-API-Version": BUTTONDOWN_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    try { data = await res.json(); } catch {}
  } catch (err) {
    console.error("[subscribe] Buttondown unreachable", err?.message || err);
    return jsonResponse({ error: "Something went wrong. Please try again later." }, req, { status: 502 });
  }

  if (res.ok) return jsonResponse({ ok: true }, req);
  const code = data?.code || data?.error_code || "";
  if (ALREADY.has(code)) return jsonResponse({ ok: true }, req);
  if (BAD_EMAIL.has(code)) return jsonResponse({ error: "We can't sign up that address. Please check it and try again." }, req, { status: 400 });
  if (res.status === 429 || code === "rate_limited") return jsonResponse({ error: "Too many tries. Please wait a little and try again." }, req, { status: 429 });
  console.error("[subscribe] Buttondown error", res.status, code || JSON.stringify(data)?.slice(0, 300));
  return jsonResponse({ error: "Something went wrong. Please try again later." }, req, { status: 502 });
}

// ── Signup box ─────────────────────────────────────────────────────────────
// Self-contained: its own styles (theme tokens from /theme.css) and script.
export const SIGNUP_HTML = `<section class="ls-signup" aria-labelledby="lsSignupTitle">
<style>
.ls-signup{max-width:560px;margin:2rem auto 1rem;padding:1.25rem 1.25rem 1rem;background:var(--card,#fff);border:1px solid var(--line,#E9DFCC);border-radius:16px;text-align:left}
.ls-signup h2{font-family:var(--font-head,Georgia,serif);font-size:1.25rem;line-height:1.15;margin:0 0 .5rem;color:var(--ink,#2E2A3F)}
.ls-signup p{margin:0 0 .75rem;font-size:.95rem;line-height:1.5;color:var(--ink-soft,#5C5870)}
.ls-signup form{display:flex;gap:.5rem;flex-wrap:wrap}
.ls-signup input[type=email]{flex:1 1 14rem;min-height:44px;padding:0 .75rem;border:1px solid var(--line,#E9DFCC);border-radius:8px;background:var(--paper-deep,#F4ECDD);color:var(--ink,#2E2A3F);font:inherit}
.ls-signup button{min-height:44px;padding:0 1.25rem;border:0;border-radius:40px;background:var(--apricot,#EE9A55);color:var(--ink,#2E2A3F);font:inherit;font-weight:700;cursor:pointer}
.ls-signup button[disabled]{opacity:.6;cursor:default}
.ls-signup .ls-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.ls-signup .ls-small{font-size:.8rem;margin:.75rem 0 0}
.ls-signup .ls-msg{font-size:.9rem;margin:.5rem 0 0;min-height:1.2em}
.ls-signup .ls-msg.ok{color:var(--sage-ink,#3F6B4F)}.ls-signup .ls-msg.err{color:var(--coral,#B5452F)}
.ls-signup a{color:var(--dusk-ink,#4A6A90)}
@media (max-width:600px){.ls-signup{margin:1.5rem 1rem 1rem}}
</style>
<h2 id="lsSignupTitle">One calm film for the weekend</h2>
<p>Once a week, one film we've checked that's gentle enough for under-6s, with its scores and why we picked it. Free, and you can unsubscribe any time.</p>
<form id="lsSignupForm" novalidate>
<label class="ls-hp" aria-hidden="true">Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label>
<input type="email" name="email" required autocomplete="email" placeholder="Your email address" aria-label="Your email address">
<button type="submit">Sign up</button>
</form>
<div class="ls-msg" id="lsSignupMsg" role="status" aria-live="polite"></div>
<p class="ls-small">We'll email you once to confirm. Your address is kept by our email service, Buttondown, and used only for this email. <a href="/privacy">Privacy</a></p>
<script>
(function(){
  var f=document.getElementById('lsSignupForm'),m=document.getElementById('lsSignupMsg');if(!f)return;
  f.addEventListener('submit',function(e){
    e.preventDefault();
    var b=f.querySelector('button'),em=f.email.value.trim();
    if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(em)){m.className='ls-msg err';m.textContent="That doesn't look like an email address.";f.email.focus();return;}
    var q=new URLSearchParams(location.search),d={email:em,page:location.pathname,website:f.website.value};
    ['utm_source','utm_medium','utm_campaign'].forEach(function(k){if(q.get(k))d[k]=q.get(k);});
    b.disabled=true;m.className='ls-msg';m.textContent='Signing you up…';
    fetch('/api/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})
      .then(function(r){return r.json().catch(function(){return{};}).then(function(j){return{ok:r.ok,j:j};});})
      .then(function(x){
        if(x.ok){m.className='ls-msg ok';m.textContent='Nearly done: check your inbox and tap the link to confirm.';f.reset();
          try{if(window.gtag)gtag('event','sign_up',{method:'newsletter'});}catch(_){}}
        else{m.className='ls-msg err';m.textContent=(x.j&&x.j.error)||'Something went wrong. Please try again.';}
      })
      .catch(function(){m.className='ls-msg err';m.textContent='Something went wrong. Please try again.';})
      .finally(function(){b.disabled=false;});
  });
})();
</script>
</section>`;
