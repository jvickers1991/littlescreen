// Little Screen design tokens applied to the Worker-rendered film pages, so they
// match the homepage (see DESIGN.md). Imported by worker.js.

export const FILM_THEME_HEAD = `
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,400..700,100,0&family=Nunito:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root{--navy:#FBF5EA;--navy-mid:#FFFFFF;--navy-light:#F4ECDD;--cream:#2E2A3F;--amber:#9A4F16;--amber-light:#EE9A55;--coral:#B5452F;--mint:#3F6B4F;--mint-light:#3F6B4F;--text-light:#4A4660;--text-muted:#5C5870;--card-bg:#FFFFFF;--card-border:#E9DFCC;}
  body{background:var(--navy);color:var(--cream);font-family:'Nunito',sans-serif;}
  a{color:var(--amber);}
  header{background:var(--navy);border-bottom:1px solid var(--card-border);position:sticky;top:0;z-index:100;}
  .logo{font-family:'Fraunces',serif;font-weight:700;color:var(--amber);}
  .back{color:var(--text-muted);}.back:hover{color:var(--amber);}
  .film-title{font-family:'Fraunces',serif;font-weight:600;color:var(--cream);}
  .film-meta,.score-sub,.no-reviews,footer{color:var(--text-muted);}
  .stream-pill{background:var(--navy-light);border-color:var(--card-border);color:var(--text-light);}
  .section{background:var(--card-bg);border-color:var(--card-border);}
  .section-title,.form-label{color:var(--text-muted);}
  .summary,.review-text,.parent-note{color:var(--text-light);}
  .parent-note{font-style:normal;border-left-color:var(--amber);}
  .tag{border-radius:14px;}
  .tag-pos{background:rgba(129,178,154,0.12);color:var(--mint-light);border-color:rgba(129,178,154,0.3);}
  .tag-warn{background:rgba(224,122,95,0.1);color:#B5452F;border-color:rgba(224,122,95,0.3);}
  .vote-btn,.review-card{background:var(--navy-light);border-color:var(--card-border);color:var(--cream);}
  .vote-btn{min-height:44px;}.vote-btn:hover{border-color:var(--amber);color:var(--amber);}
  .form-input{background:var(--navy);border-color:var(--card-border);color:var(--cream);}.form-input:focus{border-color:var(--amber);}
  .star-btn{color:#CFC4AE;min-width:44px;min-height:44px;}.star-btn.active{color:var(--amber);}
  .submit-btn{background:var(--amber);color:var(--navy);border-radius:40px;min-height:44px;}
  .cta-link{background:var(--amber);color:var(--navy);border:none;border-radius:40px;font-weight:600;min-height:44px;}
  .cta-link:hover{border-color:transparent;opacity:.9;}
  .review-stars{color:var(--amber);}
  a[href="/how-we-score"]{color:var(--amber)!important;}
  :focus-visible{outline:2px solid var(--amber);outline-offset:2px;}
  /* score meters (same component as the homepage card) */
  .meters{display:grid;grid-template-columns:1fr 1fr;gap:20px;}
  @media(max-width:360px){.meters{grid-template-columns:1fr;}}
  .meter-top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;}
  .meter-name{font-size:12px;text-transform:uppercase;letter-spacing:.1em;color:var(--text-light);font-weight:500;}
  .meter-num{font-size:14px;font-weight:600;color:var(--cream);}
  .meter-bar{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;}
  .meter-bar span{height:10px;border-radius:5px;background:#E9DFCC;}
  .meter-bar.calm span.on{background:var(--mint);}.meter-bar.mid span.on{background:var(--amber);}.meter-bar.busy span.on{background:var(--coral);}
  .meter-word{font-size:16px;font-weight:600;margin-top:8px;}
  .meter-word.calm{color:var(--mint-light);}.meter-word.mid{color:var(--amber-light);}.meter-word.busy{color:#B5452F;}
  .meter-hint{font-size:12px;color:var(--text-muted);margin-top:2px;}
  @media(max-width:600px){.page{padding:24px 16px 48px;}.film-title{font-size:30px;}.section{padding:18px;}}
  @media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;}}
</style>`;

export function filmScoreMeters(safe, stim) {
  const meter = (kind, raw) => {
    const n = Math.max(1, Math.min(5, Math.round(Number(raw) || 0)));
    const isStim = kind === "stim";
    const tone = isStim ? (n <= 2 ? "calm" : n === 3 ? "mid" : "busy") : (n >= 4 ? "calm" : n === 3 ? "mid" : "busy");
    const word = isStim
      ? (n <= 2 ? "Calm and gentle" : n === 3 ? "Moderate pace" : n === 4 ? "High energy" : "Very intense")
      : (n >= 4 ? "Very safe" : n === 3 ? "Generally safe" : n === 2 ? "Some concerns" : "Not recommended");
    const name = isStim ? "Stimulation" : "Safety";
    const segs = Array.from({ length: 5 }, (_, i) => `<span class="${i < n ? "on" : ""}"></span>`).join("");
    return `<div class="meter" role="img" aria-label="${name} ${n} out of 5: ${word}. ${isStim ? "Lower is calmer." : "Higher is safer."}">
      <div class="meter-top" aria-hidden="true"><span class="meter-name">${name}</span><span class="meter-num">${n}/5</span></div>
      <div class="meter-bar ${tone}${isStim ? " stim" : ""}" aria-hidden="true">${segs}</div>
      <div class="meter-word ${tone}${isStim ? " stim" : ""}" aria-hidden="true">${word}</div>
      <div class="meter-hint" aria-hidden="true">${isStim ? "1 calm · 5 very busy" : "1 not suitable · 5 very safe"}</div>
    </div>`;
  };
  return `<div class="meters">${meter("stim", stim)}${meter("safe", safe)}</div>`;
}

// Same bottom tab bar as the static pages (public/*.html).
export const MOBILE_TABBAR = `
<!-- Mobile tab bar (shared across static pages) -->
<style>
  .ls-tabbar { display:none; }
  @media (max-width:600px) {
    .ls-tabbar { display:flex; position:fixed; left:0; right:0; bottom:0; z-index:150; background:rgba(251,245,234,0.97); border-top:1px solid #E9DFCC; padding:0.25rem 0.25rem calc(0.25rem + env(safe-area-inset-bottom)); backdrop-filter:blur(8px); }
    .ls-tabbar a, .ls-tabbar button { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:0.15rem; min-height:52px; background:none; border:none; color:#4A4660; font-family:'Nunito',sans-serif; font-size:0.68rem; text-decoration:none; cursor:pointer; position:relative; border-radius:8px; }
    .ls-tabbar .ls-ico { font-size:1.15rem; line-height:1; }
    .ls-tabbar [aria-current="page"] { color:#9A4F16; font-weight:600; }
    .ls-tabbar .ls-count { position:absolute; top:4px; left:calc(50% + 6px); min-width:16px; height:16px; padding:0 4px; border-radius:8px; background:#9A4F16; color:#FBF5EA; font-size:0.6rem; font-weight:700; display:none; align-items:center; justify-content:center; }
    .ls-tabbar .ls-count.has { display:flex; }
    body { padding-bottom:calc(64px + env(safe-area-inset-bottom)); }
  }
</style>
<nav class="ls-tabbar" aria-label="Main">
  <a href="/" data-tab="/"><span class="ls-ico" aria-hidden="true">🔍</span>Search</a>
  <a href="/top10" data-tab="/top10"><span class="ls-ico" aria-hidden="true">🏆</span>Top 10</a>
  <a href="/cinema" data-tab="/cinema"><span class="ls-ico" aria-hidden="true">🎟️</span>Cinema</a>
  <a href="/stimulation" data-tab="/stimulation"><span class="ls-ico" aria-hidden="true">🌿</span>Guide</a>
  <a href="/?list=1" data-tab="list" id="lsTabList"><span class="ls-ico" aria-hidden="true">⭐</span>My list<span class="ls-count" id="lsTabCount"></span></a>
</nav>
<script>
(function(){
  var path=location.pathname.replace(/\\.html$/,'').replace(/\\/$/,'')||'/';
  document.querySelectorAll('.ls-tabbar [data-tab]').forEach(function(a){ if(a.getAttribute('data-tab')===path) a.setAttribute('aria-current','page'); });
  try{ var n=JSON.parse(localStorage.getItem('ls_watchlist')||'[]').length; var c=document.getElementById('lsTabCount'); if(n){c.textContent=n;c.classList.add('has');} }catch(e){}
  if(path==='/' && typeof openWatchlist==='function'){
    var l=document.getElementById('lsTabList');
    l.addEventListener('click',function(e){e.preventDefault();openWatchlist();});
  }
})();
</script>
`;
