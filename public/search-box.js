// Suggestions for the search box on film, TV and list pages (src/search-box.js).
(function () {
  // "Kiki's", "KIKIS" and "kikis" all match; so do "WALL-E", "wall e" and "walle".
  function words(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/['’.]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function squash(s) { return words(s).replace(/ /g, ""); }
  function noThe(s) { return s.replace(/^the /, ""); }
  function names(f) { return f.u ? [f.t, f.u] : [f.t]; }

  // 0 starts with it, 1 a later word starts with it, 2 contains it, 9 no match.
  function rank(name, q) {
    var n = words(name);
    if (n.indexOf(q) === 0 || noThe(n).indexOf(q) === 0) return 0;
    if ((" " + n).indexOf(" " + q) > 0) return 1;
    return squash(name).indexOf(q.replace(/ /g, "")) >= 0 ? 2 : 9;
  }
  function match(list, typed) {
    var q = words(typed);
    if (q.length < 2) return [];
    return list.map(function (f) { return { f: f, r: Math.min.apply(null, names(f).map(function (n) { return rank(n, q); })) }; })
      .filter(function (x) { return x.r < 9; })
      .sort(function (a, b) { return a.r - b.r || a.f.t.length - b.f.t.length || a.f.t.localeCompare(b.f.t); })
      .slice(0, 6).map(function (x) { return x.f; });
  }
  // The one page with exactly this title, or null.
  function exact(list, typed) {
    var q = noThe(words(typed));
    var hits = q ? list.filter(function (f) { return names(f).some(function (n) { return noThe(words(n)) === q; }); }) : [];
    return hits.length === 1 ? hits[0] : null;
  }
  globalThis.lsSearch = { match: match, exact: exact };

  if (typeof document === "undefined") return;
  var form = document.getElementById("lsSearch"), input = document.getElementById("lsSearchInput"), box = document.getElementById("lsSearchList");
  if (!form || !input || !box) return;
  var us = document.documentElement.getAttribute("data-region") === "us";
  var titles = [], loading = false, shown = [], active = -1;

  function load() {
    if (loading) return;
    loading = true;
    fetch("/api/titles").then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .then(function (l) { titles = Array.isArray(l) ? l : []; if (document.activeElement === input) show(); })
      .catch(function () { loading = false; });
  }
  function close() { box.hidden = true; box.textContent = ""; shown = []; mark(-1); input.setAttribute("aria-expanded", "false"); }
  function mark(i) {
    active = i;
    Array.prototype.forEach.call(box.children, function (li, n) { li.setAttribute("aria-selected", String(n === i)); });
    if (i >= 0) input.setAttribute("aria-activedescendant", "lsSearchOpt" + i); else input.removeAttribute("aria-activedescendant");
  }
  function show() {
    var found = match(titles, input.value);
    if (!found.length) return close();
    box.textContent = "";
    shown = found;
    shown.forEach(function (f, i) {
      var li = document.createElement("li"), name = document.createElement("span"), note = document.createElement("span");
      li.id = "lsSearchOpt" + i; li.setAttribute("role", "option");
      name.textContent = us && f.u ? f.u : f.t;
      note.className = "ls-search-kind"; note.textContent = f.tv ? "TV show" : f.y || "";
      li.append(name, " ", note);
      li.addEventListener("click", function () { open(f); });
      box.append(li);
    });
    box.hidden = false;
    input.setAttribute("aria-expanded", "true");
    mark(-1);
  }
  // Same event name as the homepage search. page_location says where the box
  // was used, so Analytics can split it by page with no extra set-up.
  function count(title, how) {
    if (typeof gtag === "function") gtag("event", "search_film", { film_title: title, search_from: location.pathname, search_how: how, page_location: location.origin + location.pathname });
  }
  function open(f) { count(f.t, "guide"); close(); location.href = f.p; }

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", "lsSearchList");
  input.setAttribute("aria-expanded", "false");
  input.addEventListener("focus", function () { load(); show(); });
  input.addEventListener("input", function () { load(); show(); });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { close(); return; }
    if (!shown.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); mark((active + 1) % shown.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); mark((active <= 0 ? shown.length : active) - 1); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); open(shown[active]); }
  });
  // Keep the keyboard focus in the box while a suggestion is being tapped.
  box.addEventListener("mousedown", function (e) { e.preventDefault(); });
  input.addEventListener("blur", close);
  form.addEventListener("submit", function (e) {
    var typed = input.value.trim(), f = exact(titles, typed);
    if (!typed) { e.preventDefault(); return; }
    if (f) { e.preventDefault(); open(f); } else count(typed, "search");
  });
})();
