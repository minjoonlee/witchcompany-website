// pledge.co.kr 새 페이지(회사·뉴스룸·인사이트) — 언어 전환(홈과 같은 저장 키), 목록 필터
(function () {
  var I18N = window.PLEDGE_PAGES_I18N || { ko: {}, en: {} };
  var lang = "ko";
  try { lang = localStorage.getItem("pledgeCorpLang") || "ko"; } catch (e) {}

  function render(el, text) {
    el.textContent = "";
    String(text).split("\n").forEach(function (line, i) {
      if (i > 0) el.appendChild(document.createElement("br"));
      el.appendChild(document.createTextNode(line));
    });
  }
  function apply() {
    var d = I18N[lang] || I18N.ko;
    // 글 본문 페이지는 글의 언어(lang 속성)를 그대로 둔다
    if (!document.querySelector("article[lang]")) document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var v = d[el.getAttribute("data-i18n")];
      if (v != null) render(el, v);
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

  // 분류 필터: 행을 숨기고, 비게 된 연도 묶음도 숨긴다
  var buttons = document.querySelectorAll(".filter button");
  var list = document.getElementById("newsList");
  if (!buttons.length || !list) return;
  function filter(topic) {
    var shown = 0;
    list.querySelectorAll("[data-topic]").forEach(function (row) {
      var on = !topic || row.getAttribute("data-topic") === topic;
      row.hidden = !on;
      if (on) shown++;
    });
    list.querySelectorAll("[data-group]").forEach(function (g) {
      g.hidden = !g.querySelector("[data-topic]:not([hidden])");
    });
    var empty = document.getElementById("newsEmpty");
    if (empty) empty.hidden = shown > 0;
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-filter") === topic)); });
  }
  buttons.forEach(function (b) {
    b.addEventListener("click", function () { filter(b.getAttribute("data-filter")); });
  });
})();
