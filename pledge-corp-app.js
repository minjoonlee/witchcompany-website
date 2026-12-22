// PLEDGE Inc. corporate v10 — language toggle, hero slideshow, structure map, fail-open reveal
(function () {
  var I18N = window.PLEDGE_I18N;
  var lang = "ko";
  try { lang = localStorage.getItem("pledgeCorpLang") || "ko"; } catch (e) {}

  function renderRich(el, text) {
    el.textContent = "";
    text.split("\n").forEach(function (line, i) {
      if (i > 0) el.appendChild(document.createElement("br"));
      line.split("*").forEach(function (seg, j) {
        if (!seg) return;
        if (j % 2 === 1) { var em = document.createElement("em"); em.textContent = seg; el.appendChild(em); }
        else el.appendChild(document.createTextNode(seg));
      });
    });
  }
  function apply() {
    var d = I18N[lang] || I18N.ko;
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var v = d[el.getAttribute("data-i18n")];
      if (v != null) renderRich(el, v);
    });
    document.querySelectorAll(".lang-toggle button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
    });
  }
  document.querySelectorAll(".lang-toggle button").forEach(function (b) {
    b.addEventListener("click", function () {
      lang = b.dataset.lang;
      try { localStorage.setItem("pledgeCorpLang", lang); } catch (e) {}
      apply();
    });
  });
  if (lang !== "ko") apply();

  // hero: 문장의 세 구절 ↔ 실제 장면. 밑줄이 차오르는 시간이 곧 다음 장면까지 남은 시간.
  (function () {
    var view = document.getElementById("heroView"), h1 = document.querySelector(".hero h1");
    if (!view || !h1) return;
    var figs = view.querySelectorAll("figure"), cur = 0, timer = null, held = false;
    var still = window.matchMedia && matchMedia("(prefers-reduced-motion:reduce)").matches;
    var DUR = 5000;
    function show(i) {
      cur = (i + figs.length) % figs.length;
      figs.forEach(function (f, j) { f.classList.toggle("on", j === cur); });
      figs.forEach(function (f, j) {
        var v = f.querySelector("video"); if (!v || still) return;
        if (j === cur) {
          if (!v.src) { v.src = v.getAttribute("data-src"); v.addEventListener("playing", function () { v.classList.add("ready"); }, { once: true }); }
          try { v.currentTime = 0; } catch (e) {}
          var p = v.play(); if (p && p.catch) p.catch(function () {});
        } else v.pause();
      });
      var ems = h1.querySelectorAll("em");
      ems.forEach(function (e, j) { e.classList.remove("on"); e.setAttribute("role", "button"); e.tabIndex = 0; });
      void h1.offsetWidth; // 밑줄을 0에서 다시 시작
      if (ems[cur]) { ems[cur].style.setProperty("--hv-t", dur(cur) + "ms"); ems[cur].classList.add("on"); }
    }
    // 장면마다 길이가 다르다(data-dur). 긴 영상은 끝까지 보여 준 뒤 넘어간다.
    function dur(i) { return +figs[i].getAttribute("data-dur") || DUR; }
    function play() {
      clearTimeout(timer);
      if (still || held) return;
      timer = setTimeout(function () { show(cur + 1); play(); }, dur(cur));
    }
    function pick(e) {
      var em = e.target.closest && e.target.closest("em");
      if (!em || !h1.contains(em)) return -1;
      return Array.prototype.indexOf.call(h1.querySelectorAll("em"), em);
    }
    h1.addEventListener("mouseover", function (e) { var i = pick(e); if (i < 0) return; held = true; clearTimeout(timer); if (i !== cur) show(i); });
    h1.addEventListener("mouseleave", function () { if (!held) return; held = false; show(cur); play(); });
    h1.addEventListener("click", function (e) { var i = pick(e); if (i >= 0) { show(i); play(); } });
    h1.addEventListener("keydown", function (e) { if (e.key !== "Enter" && e.key !== " ") return; var i = pick(e); if (i >= 0) { e.preventDefault(); show(i); play(); } });
    view.addEventListener("click", function () { show(cur + 1); play(); });
    document.addEventListener("visibilitychange", function () { if (document.hidden) clearTimeout(timer); else { show(cur); play(); } });
    document.querySelectorAll(".lang-toggle button").forEach(function (b) { b.addEventListener("click", function () { show(cur); }); });
    show(0); play();
  })();

  // 헤더: 첫 화면 영상 위에서는 투명, 지나면 흰 배경
  (function () {
    var hd = document.querySelector(".hd"), hero = document.querySelector(".hero");
    if (!hd || !hero) return;
    function f() { hd.classList.toggle("over", window.scrollY < hero.offsetHeight - 80); }
    window.addEventListener("scroll", f, { passive: true }); window.addEventListener("resize", f); f();
  })();

  // structure map: client → practice (AX/DX/BX) → outcome (horizontal on desktop, vertical layers on mobile)
  (function () {
    var map = document.getElementById("map");
    if (!map) return;
    var svg = map.querySelector(".map-lines");
    var EDGES = [["ip","ax"],["ip","dx"],["ip","bx"],["ax","u10"],["ax","u20"],["dx","u20"],["dx","u30"],["bx","u30"],["bx","u40"]];
    var NS = "http://www.w3.org/2000/svg";
    function node(id) { return map.querySelector('[data-id="' + id + '"]'); }
    function draw() {
      svg.textContent = "";
      if (getComputedStyle(svg).display === "none") return;
      var m = map.getBoundingClientRect();
      var vertical = Math.abs(node("ax").getBoundingClientRect().top - node("dx").getBoundingClientRect().top) < 4;
      EDGES.forEach(function (e) {
        var a = node(e[0]).getBoundingClientRect(), b = node(e[1]).getBoundingClientRect(), d;
        if (vertical) {
          var vx1 = a.left + a.width / 2 - m.left, vy1 = a.bottom - m.top, vx2 = b.left + b.width / 2 - m.left, vy2 = b.top - m.top;
          if (e[0] === "ip") { vx1 = vx2; d = "M" + vx1 + " " + vy1 + " V" + vy2; }
          else {
            // rounded elbow: down → across → down
            var ym = vy1 + (vy2 - vy1) / 2, r = Math.min(10, Math.abs(vx2 - vx1) / 2, (vy2 - vy1) / 4), s = vx2 > vx1 ? 1 : -1;
            d = Math.abs(vx2 - vx1) < 1 ? "M" + vx1 + " " + vy1 + " V" + vy2
              : "M" + vx1 + " " + vy1 + " V" + (ym - r) + " Q" + vx1 + " " + ym + " " + (vx1 + s * r) + " " + ym +
                " H" + (vx2 - s * r) + " Q" + vx2 + " " + ym + " " + vx2 + " " + (ym + r) + " V" + vy2;
          }
        } else {
          var x1 = a.right - m.left, y1 = a.top + a.height / 2 - m.top;
          var x2 = b.left - m.left, y2 = b.top + b.height / 2 - m.top, dx = (x2 - x1) * 0.5;
          d = "M" + x1 + " " + y1 + " C" + (x1 + dx) + " " + y1 + " " + (x2 - dx) + " " + y2 + " " + x2 + " " + y2;
        }
        var p = document.createElementNS(NS, "path");
        p.setAttribute("d", d);
        p.dataset.a = e[0]; p.dataset.b = e[1];
        if (vertical && e[0] !== "ip") p.classList.add("v-aud");
        if (e[2]) p.setAttribute("class", "dash");
        svg.appendChild(p);
      });
      if (current) activate(current);
    }
    var current = null;
    function activate(id) {
      current = id;
      map.classList.toggle("has-active", !!id);
      map.querySelectorAll(".node").forEach(function (n) { n.classList.remove("on"); });
      svg.querySelectorAll("path").forEach(function (p) { p.classList.remove("on"); });
      if (!id) { caption(null); return; }
      var on = {}; on[id] = 1; on.ip = 1;
      EDGES.forEach(function (e) {
        if (e[0] === id || e[1] === id) { on[e[0]] = on[e[1]] = 1; }
      });
      svg.querySelectorAll("path").forEach(function (p) {
        var a = p.dataset.a, b = p.dataset.b;
        if (a === id || b === id || (a === "ip" && on[b] && b.charAt(0) !== "u")) p.classList.add("on");
      });
      Object.keys(on).forEach(function (k) { var n = node(k); if (n) n.classList.add("on"); });
      caption(id);
    }
    var cap = document.getElementById("mapCap");
    function name(id) { var n = node(id); var b = n && n.querySelector("b"); return b ? b.textContent : ""; }
    function caption(id) {
      if (!cap) return;
      if (!id) { cap.textContent = ""; return; }
      var n = node(id), small = n.querySelector("small"), isTech = n.classList.contains("tech"), peers = [];
      EDGES.forEach(function (e) { if (e[0] === "ip") return; if (e[0] === id) peers.push(name(e[1])); if (e[1] === id) peers.push(name(e[0])); });
      cap.textContent = "";
      var b = document.createElement("b"); b.textContent = name(id); cap.appendChild(b);
      cap.appendChild(document.createTextNode((isTech ? " → " : " ← ") + peers.join(" · ")));
      if (small) { cap.appendChild(document.createElement("br")); cap.appendChild(document.createTextNode(small.textContent)); }
    }
    var order = ["ax", "dx", "bx"], idx = 0, timer = null, touched = false;
    function cycle() { activate(order[idx++ % order.length]); }
    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!still && "IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (touched) return;
          if (e.isIntersecting && !timer) { cycle(); timer = setInterval(cycle, 2600); }
          else if (!e.isIntersecting && timer) { clearInterval(timer); timer = null; }
        });
      }, { threshold: 0.3 }).observe(map);
    }
    function stop() { touched = true; if (timer) { clearInterval(timer); timer = null; } }
    map.querySelectorAll(".node.tech, .node.user").forEach(function (n) {
      n.addEventListener("mouseenter", function () { stop(); activate(n.dataset.id); });
      n.addEventListener("click", function () { stop(); activate(n.dataset.id); });
      n.addEventListener("focus", function () { stop(); activate(n.dataset.id); });
    });
    map.addEventListener("mouseleave", function () { if (touched) activate(null); });
    if ("ResizeObserver" in window) new ResizeObserver(draw).observe(map); else window.addEventListener("resize", draw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    window.addEventListener("load", draw);
    draw();
    if (!current) activate("ax");
  })();

})();
