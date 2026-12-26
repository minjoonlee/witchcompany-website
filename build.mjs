// pledge.co.kr 빌드 — 정적 파일 + 뉴스룸·회사·인사이트 페이지를 dist/ 로 만든다.
// 실행: npm run build   (Vercel 도 같은 명령을 쓴다)
import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const DIST = path.join(ROOT, "dist");
const SITE = "https://pledge.co.kr";

// 문의 주소 (결정 C: 새 주소를 만들지 않고 둘 다 cs@ 로 둔다)
const CONTACT_BIZ = "cs@pledge.co.kr";
const CONTACT_PRESS = "cs@pledge.co.kr";

// SNS 주소는 여기서만 고친다. 홈·하위 페이지 푸터와 Organization JSON-LD sameAs 에 함께 들어간다.
const SOCIAL = [
  { label: "PLEDGE X", url: "https://x.com/Pledge2026" },
  { label: "PLEDGE Instagram", url: "https://www.instagram.com/pledge.fans/" },
  { label: "WAVIST X", url: "https://x.com/wavist_io" },
];
const socialLinks = SOCIAL.map((s) => `<a href="${s.url}" target="_blank" rel="noopener">${s.label}</a>`).join("\n        ");

// GA4: 환경변수 GA4_ID(측정 ID, G-로 시작)가 있을 때만 태그를 넣는다. 없으면 아무것도 출력하지 않는다.
const GA4_ID = (process.env.GA4_ID || "").trim();
if (GA4_ID && !/^G-[A-Z0-9]+$/.test(GA4_ID)) throw new Error(`GA4_ID 형식 오류: ${GA4_ID}`);
const analytics = GA4_ID
  ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${GA4_ID}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","${GA4_ID}");</script>
`
  : "";

const TOPICS = ["회사", "RWA", "스토어·팬 플랫폼"];
const CATEGORIES = ["사례", "사업 이야기", "회사"];
const TOPIC_EN = { "회사": "Company", "RWA": "RWA", "스토어·팬 플랫폼": "Store · Fan platform" };
const CAT_EN = { "사례": "Case", "사업 이야기": "Business", "회사": "Company" };

// ---------- helpers ----------
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const write = (p, s) => { const f = path.join(DIST, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const dot = (d) => d.replace(/-/g, ".");
const today = new Date().toISOString().slice(0, 10);

// KO/EN: 기존 홈과 같은 방식(data-i18n 키 ↔ 사전). 새 페이지 사전은 여기서 모아 pledge-pages-i18n.js 로 낸다.
const DICT = { ko: {}, en: {} };
function t(key, ko, en) { DICT.ko[key] = ko; DICT.en[key] = en ?? ko; return `data-i18n="${key}"`; }
function tx(tag, key, ko, en, attrs = "") { return `<${tag} ${t(key, ko, en)}${attrs ? " " + attrs : ""}>${esc(ko).replace(/\n/g, "<br>")}</${tag}>`; }

// ---------- data ----------
const newsAll = JSON.parse(read("data/newsroom.json"));
const news = newsAll.filter((n) => n.status === "publish").sort((a, b) => b.date.localeCompare(a.date));
const newsHold = newsAll.filter((n) => n.status !== "publish");
const publishedUrls = new Set(news.map((n) => n.url));
for (const n of news) if (!TOPICS.includes(n.topic)) throw new Error(`뉴스룸 분류 오류: ${n.title} (${n.topic})`);

const historyAll = JSON.parse(read("data/history.json"));
const history = historyAll.filter((h) => h.status !== "hold");
const historyHold = historyAll.filter((h) => h.status === "hold");

// ---------- insights (markdown) ----------
function parseFrontmatter(src, file) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`frontmatter 없음: ${file}`);
  const data = {}; let parent = null;
  for (const line of m[1].split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const mm = line.match(/^(\s*)([A-Za-z_]+):\s*(.*)$/);
    if (!mm) throw new Error(`frontmatter 해석 실패: ${file}: ${line}`);
    let v = mm[3].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (mm[1].length > 0 && parent) data[parent][mm[2]] = v;
    else if (v === "") { data[mm[2]] = {}; parent = mm[2]; }
    else { data[mm[2]] = v === "true" ? true : v === "false" ? false : v; parent = null; }
  }
  for (const k of Object.keys(data)) if (typeof data[k] === "object" && !Object.keys(data[k]).length) data[k] = "";
  return { data, body: m[2] };
}
const postsDir = path.join(ROOT, "content/insights");
const allPosts = fs.readdirSync(postsDir).filter((f) => f.endsWith(".md")).map((f) => {
  const fm = f.match(/^(\d{4}-\d{2}-\d{2})-(.+)\.md$/);
  if (!fm) throw new Error(`파일 이름 형식 오류(YYYY-MM-DD-slug.md): ${f}`);
  const { data, body } = parseFrontmatter(fs.readFileSync(path.join(postsDir, f), "utf8"), f);
  return { file: f, slug: fm[2], date: String(data.date || fm[1]), ...data, draft: data.draft === true, body };
});
const drafts = allPosts.filter((p) => p.draft);
const posts = allPosts.filter((p) => !p.draft).sort((a, b) => b.date.localeCompare(a.date));
for (const p of posts) {
  for (const k of ["title", "description", "category"]) if (!p[k]) throw new Error(`${p.file}: ${k} 가 비어 있습니다`);
  if (!CATEGORIES.includes(p.category)) throw new Error(`${p.file}: category 는 ${CATEGORIES.join(" / ")} 중 하나`);
  if (!p.author || !p.author.name || !p.author.title) throw new Error(`${p.file}: author.name(실명)·author.title(직함) 이 필요합니다`);
  p.lang = p.lang || "ko";
  p.url = `/insights/${p.slug}`;
  p.minutes = Math.max(1, Math.round(p.body.replace(/\s+/g, "").length / 500));
  p.html = marked.parse(p.body);
}

// ---------- shared layout ----------
// 공개된 글이 0개면 인사이트를 내비게이션·푸터·사이트맵·RSS 에서 숨기고 /insights 는 noindex 로 둔다. 글이 생기면 자동으로 다시 나온다.
const hasInsights = posts.length > 0;
function fill(src, file, marks) {
  let s = src;
  const put = (mark, value) => {
    if (!s.includes(mark)) throw new Error(`${file} 에 ${mark} 자리가 없습니다`);
    s = s.replaceAll(mark, () => value);
  };
  for (const [mark, value] of marks) put(mark, value);
  return s;
}
const homeSrc = fill(read("index.html"), "index.html", [
  ["<!-- build:social -->", socialLinks],
  ['"build:social"', SOCIAL.map((s) => JSON.stringify(s.url)).join(",\n    ")],
  ["<!-- build:analytics -->\n", analytics],
]).replace(/[ \t]*<!-- build:insights -->([\s\S]*?)<!-- \/build:insights -->\n/g, (m, inner) => (hasInsights ? m.replace(/<!-- \/?build:insights -->/g, "") : ""));
const orgJsonLd = (homeSrc.match(/<script type="application\/ld\+json">\s*(\{[\s\S]*?"@type": "Organization"[\s\S]*?\})\s*<\/script>/) || [])[1];
if (!orgJsonLd) throw new Error("index.html 에서 Organization JSON-LD 를 찾지 못했습니다");
const ORG_ID = JSON.parse(orgJsonLd)["@id"];

const NAV = [
  ["/company", "pnav_co", "회사", "Company"],
  ["/#business", "pnav_biz", "서비스", "Services"],
  ["/#work", "pnav_work", "사례", "Work"],
  ["/newsroom", "pnav_news", "뉴스룸", "Newsroom"],
  ...(hasInsights ? [["/insights", "pnav_ins", "인사이트", "Insights"]] : []),
  ["/#contact", "pnav_ct", "문의", "Contact"],
];
function header(current) {
  return `<header class="ph">
  <div class="pw ph-in">
    <a class="ph-logo" href="/" aria-label="Pledge Inc."><img src="/assets/logo-wordmark-black.png" alt="PLEDGE" width="86" height="17"><span>INC.</span></a>
    <nav class="ph-nav" aria-label="주 메뉴">
      ${NAV.map(([href, key, ko, en]) => `<a href="${href}" ${t(key, ko, en)}${href === current ? ' aria-current="page"' : ""}>${ko}</a>`).join("\n      ")}
    </nav>
    <div class="lang-toggle" role="group" aria-label="Language">
      <button type="button" data-lang="ko" aria-pressed="true">KO</button>
      <button type="button" data-lang="en" aria-pressed="false">EN</button>
    </div>
  </div>
</header>`;
}
function footer() {
  return `<footer class="pf">
  <div class="pw">
    <div class="pf-top">
      <nav aria-label="사이트">
        <a href="/company" ${t("pnav_co", "회사", "Company")}>회사</a>
        <a href="/newsroom" ${t("pnav_news", "뉴스룸", "Newsroom")}>뉴스룸</a>${hasInsights ? `
        <a href="/insights" ${t("pnav_ins", "인사이트", "Insights")}>인사이트</a>` : ""}
      </nav>
      <nav aria-label="서비스">
        <a href="https://pledge.im" target="_blank" rel="noopener">PLEDGE</a>
        <a href="https://store.pledge.im" target="_blank" rel="noopener">STORE</a>
        <a href="https://plaiva.ai" target="_blank" rel="noopener">PLAIVA</a>
        <a href="https://wavist.io" target="_blank" rel="noopener">WAVIST</a>
        ${socialLinks}
        <a href="https://dayonedream.com" target="_blank" rel="noopener">DayOneDream</a>
      </nav>
    </div>
    <dl class="pf-info">
      <div>${tx("dt", "pf_k1", "법인", "Company")}${tx("dd", "pf_v1", "주식회사 플렛지 (구 위치컴퍼니) · 데이원드림 계열사", "Pledge Inc. (formerly WITCH Company) · A DayOneDream company")}</div>
      <div>${tx("dt", "pf_k2", "주소", "Address")}${tx("dd", "pf_v2", "서울특별시 강남구 봉은사로67길 40, 2F", "2F, 40 Bongeunsa-ro 67-gil, Gangnam-gu, Seoul")}</div>
      <div>${tx("dt", "pf_k4", "대표", "CEO")}${tx("dd", "pf_v4", "이민준", "Minjoon Lee")}</div>
      <div>${tx("dt", "pf_k5", "사업자등록번호", "Business reg. no.")}<dd>671-88-01925</dd></div>
      <div>${tx("dt", "pf_k3", "문의", "Contact")}<dd><a href="mailto:${CONTACT_BIZ}">${CONTACT_BIZ}</a></dd></div>
      <div>${tx("dt", "pf_k6", "정책", "Policy")}<dd><a href="https://my.pledge.im/privacy" target="_blank" rel="noopener" ${t("pf_privacy", "개인정보 처리방침", "Privacy Policy")}>개인정보 처리방침</a></dd></div>
    </dl>
    <p class="pf-copy">© 2026 Pledge Inc. All Rights Reserved.</p>
  </div>
</footer>`;
}
function page({ url, nav, title, desc, og = "/assets/og.png", ogType = "website", lang = "ko", jsonld = [], head = "", robots = "index, follow, max-image-preview:large", body }) {
  const full = SITE + url;
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${robots}">
<meta name="theme-color" content="#ffffff">
<link rel="canonical" href="${full}">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="Pledge Inc.">
<meta property="og:url" content="${full}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${og.startsWith("http") ? og : SITE + og}">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${og.startsWith("http") ? og : SITE + og}">
<link rel="icon" href="/assets/logo-monogram-white.png">
<link rel="apple-touch-icon" href="/assets/logo-monogram-white.png">
${hasInsights ? '<link rel="alternate" type="application/rss+xml" title="플렛지 인사이트" href="/rss.xml">\n' : ""}<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/pledge-pages.css">
${jsonld.map((j) => `<script type="application/ld+json">\n${typeof j === "string" ? j : JSON.stringify(j, null, 2)}\n</script>`).join("\n")}${head}
${analytics}</head>
<body>
${header(nav)}
<main>
${body}
</main>
${footer()}
<script src="/pledge-pages-i18n.js"></script>
<script src="/pledge-pages.js"></script>
<script defer src="/_vercel/insights/script.js"></script>
</body>
</html>
`;
}
const crumbs = (items) => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: items.map(([name, url], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + url })),
});

// ---------- /newsroom ----------
function newsRow(n) {
  return `<li class="row" data-topic="${esc(n.topic)}">
          <time datetime="${n.date}">${dot(n.date)}</time>
          <span class="outlet">${esc(n.outlet)}</span>
          <a class="nr-title" href="${esc(n.url)}" target="_blank" rel="noopener" lang="${n.lang}">${esc(n.title)}<i aria-hidden="true"> ↗</i></a>
          <span class="lg" title="${n.lang === "ko" ? "한국어 기사" : "English article"}">${n.lang.toUpperCase()}</span>
        </li>`;
}
function newsroomPage() {
  const groups = [];
  for (const n of news) {
    const key = n.era === "witch" ? "witch" : n.date.slice(0, 4);
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, items: [] }));
    g.items.push(n);
  }
  const groupHtml = groups.map((g) => {
    const head = g.key === "witch"
      ? tx("h2", "nr_witch", "위치컴퍼니 시절(2022)", "As WITCH Company (2022)")
      : `<h2>${g.key}</h2>`;
    return `<section class="nr-group" data-group>
        ${head}
        <ul class="rows">
        ${g.items.map(newsRow).join("\n        ")}
        </ul>
      </section>`;
  }).join("\n      ");
  const body = `<div class="pw">
    <header class="pg-head">
      ${tx("h1", "nr_h", "뉴스룸", "Newsroom")}
      ${tx("p", "nr_lead", "플렛지와 데이원드림 그룹 사업을 다룬 언론 보도입니다. 제목을 누르면 해당 매체의 원문이 새 탭에서 열립니다.", "Press coverage of Pledge and DayOneDream group businesses. Each title opens the original article in a new tab.", 'class="lead"')}
    </header>

    <aside class="press-box" aria-label="언론 문의">
      ${tx("b", "nr_press_k", "언론 문의", "Press inquiries")}
      ${tx("span", "nr_press_p", "취재 · 자료 요청은 아래 주소로 보내 주세요.", "For interviews and materials, please write to the address below.")}
      <a href="mailto:${CONTACT_PRESS}">${CONTACT_PRESS}</a>
    </aside>

    <div class="grid">
      <div class="side">
        <div class="filter" role="group" aria-label="분류">
          <button type="button" data-filter="" aria-pressed="true" ${t("nr_f_all", "전체", "All")}>전체</button>
          ${TOPICS.map((tp, i) => `<button type="button" data-filter="${esc(tp)}" aria-pressed="false" ${t("nr_f_" + i, tp, TOPIC_EN[tp])}>${esc(tp)}</button>`).join("\n          ")}
        </div>
      </div>
      <div class="main" id="newsList">
      ${groupHtml}
        <p class="empty" id="newsEmpty" hidden ${t("nr_empty", "이 분류의 보도가 아직 없습니다.", "No coverage in this category yet.")}>이 분류의 보도가 아직 없습니다.</p>
        <p class="foot-link"><span ${t("nr_wavist", "WAVIST 관련 보도 전체는", "All WAVIST coverage:")}>WAVIST 관련 보도 전체는</span> <a href="https://wavist.io/press" target="_blank" rel="noopener">wavist.io/press ↗</a></p>
      </div>
    </div>
  </div>`;
  return page({
    url: "/newsroom", nav: "/newsroom",
    title: "뉴스룸 — 플렛지 (Pledge Inc.)",
    desc: "주식회사 플렛지(구 위치컴퍼니)와 데이원드림 그룹 사업을 다룬 언론 보도 목록입니다. 날짜, 매체, 제목과 원문 링크를 제공합니다.",
    og: "/assets/og-newsroom.png",
    jsonld: [crumbs([["플렛지", "/"], ["뉴스룸", "/newsroom"]]), {
      "@context": "https://schema.org", "@type": "ItemList",
      "@id": SITE + "/newsroom#list", name: "플렛지 뉴스룸", numberOfItems: news.length,
      itemListElement: news.map((n, i) => ({
        "@type": "ListItem", position: i + 1,
        item: {
          "@type": "NewsArticle", headline: n.title, url: n.url, datePublished: n.date, inLanguage: n.lang,
          publisher: { "@type": "Organization", name: n.outlet },
        },
      })),
    }],
    body,
  });
}

// ---------- /company ----------
function companyPage() {
  const years = [];
  for (const h of history) {
    const y = h.when.slice(0, 4);
    let g = years.find((x) => x.y === y);
    if (!g) years.push((g = { y, items: [] }));
    g.items.push(h);
  }
  let hi = 0;
  const historyHtml = years.map((g) => `<div class="hy">
          <h3>${g.y}</h3>
          <ol>
            ${g.items.map((h) => {
              const src = (h.sources || []).filter((s) => publishedUrls.has(s.url));
              return `<li><time>${h.when}</time><div>${tx("p", "hs_" + hi++, h.text, h.en)}${src.length ? `<p class="src">${src.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.outlet)} ${dot(s.date)} ↗</a>`).join("")}</p>` : ""}</div></li>`;
            }).join("\n            ")}
          </ol>
        </div>`).join("\n        ");

  const services = [
    ["PLEDGE", "https://pledge.im", "pledge.im", "아티스트 · 크리에이터 팬 플랫폼", "Fan platform for artists and creators"],
    ["PLEDGE STORE", "https://store.pledge.im", "store.pledge.im", "공식 MD 스토어와 웹 3D 팝업 쇼룸", "Official merchandise store and web 3D pop-up showroom"],
    ["PLAIVA", "https://plaiva.ai", "plaiva.ai", "AI 숏폼 드라마 앱", "AI short-form drama app"],
    ["WAVIST", "https://wavist.io", "wavist.io", "K-컬처 IP 기반 RWA 플랫폼. 상품 안내는 wavist.io에서 확인할 수 있습니다.", "RWA platform for K-culture IP. Product information is available at wavist.io."],
  ];
  const practices = [
    ["AX", "AI 전환", "AI Transformation", "AI 에이전트를 사내 업무에 연결하고, 대본부터 영상까지 생성 모델을 하나의 제작 흐름으로 묶습니다.", "We connect AI agents to internal work and chain generative models into one production flow, from script to video."],
    ["DX", "디지털 전환", "Digital Transformation", "매장과 상품, 팬 공간을 웹 3D · 커머스 · 멤버십으로 옮깁니다.", "We move stores, products and fan spaces into web 3D, commerce and membership."],
    ["BX", "블록체인 경험", "Blockchain Experience", "IP의 현금흐름을 토큰으로 발행하고 지갑, 정산, 상환까지 온체인으로 처리합니다.", "We issue the cash flows of IP as tokens and handle wallets, settlement and redemption onchain."],
  ];
  const sec = (id, key, ko, en, inner) => `<section class="grid sec" id="${id}">
      <div class="side">${tx("h2", key, ko, en)}</div>
      <div class="main">
        ${inner}
      </div>
    </section>`;

  const body = `<div class="pw">
    <header class="pg-head">
      ${tx("h1", "co_h", "회사 소개", "Company")}
    </header>

    ${sec("vision", "co_vision_k", "비전", "Vision", `${tx("p", "co_vision", "IP가 팬을 만나고, 상품이 되고,\n자본과 연결되는 과정을 만듭니다.", "We build the path by which IP meets fans,\nbecomes products, and connects to capital.", 'class="statement"')}`)}

    <figure class="photo">
      <img src="/assets/v8/popup-real-daejeon.webp" alt="신세계 대전에서 운영한 김동현 팝업스토어 현장" width="1378" height="1032" loading="lazy">
      ${tx("figcaption", "co_photo", "김동현 팝업스토어 현장 · 신세계 대전, 2026년", "Kim Dong-hyun pop-up store · Shinsegae Daejeon, 2026")}
    </figure>

    ${sec("work", "co_work_k", "하는 일", "What we do", `${tx("p", "co_work_p", "플렛지는 AI 드라마 앱, 팬 플랫폼과 공식 MD 스토어, K-컬처 RWA 플랫폼을 직접 만들어 운영합니다. 같은 방법으로 기업의 AX · DX · BX를 진단부터 구축, 운영까지 맡습니다.", "Pledge builds and operates its own AI drama app, fan platform and official merchandise store, and K-culture RWA platform. We apply the same methods to AX, DX and BX work for companies, from diagnosis to build and operation.", 'class="body-l"')}
        <table class="tbl">
          <tbody>
            ${practices.map(([k, ko, en, dko, den], i) => `<tr><th scope="row"><b>${k}</b>${tx("span", "co_pr_n" + i, ko, en)}</th>${tx("td", "co_pr_d" + i, dko, den)}</tr>`).join("\n            ")}
          </tbody>
        </table>
        <p class="more-line"><a href="/#business" ${t("co_work_more", "서비스 자세히 보기 →", "See services →")}>서비스 자세히 보기 →</a></p>
        ${tx("h3", "co_svc_k", "직접 운영하는 서비스", "Services we operate", 'class="sub-h"')}
        <table class="tbl svc">
          <tbody>
            ${services.map(([n, href, label, dko, den], i) => `<tr><th scope="row">${n}</th>${tx("td", "co_svc_d" + i, dko, den)}<td class="lnk"><a href="${href}" target="_blank" rel="noopener">${label} ↗</a></td></tr>`).join("\n            ")}
          </tbody>
        </table>
        ${tx("p", "co_regs", "WAVIST 투자 상품은 Regulation S에 따라 미국 외 적격 투자자에게만 제공되며, 한국 거주자는 청약할 수 없습니다.", "WAVIST investment products are offered only to eligible non-U.S. investors under Regulation S and are not available to residents of Korea.", 'class="note"')}`)}

    ${sec("history", "co_hist_k", "연혁", "History", `${tx("p", "co_hist_p", "각 항목의 근거가 된 기사를 함께 적었습니다. 2022년은 위치컴퍼니 이름으로 진행한 일입니다.", "Each entry lists the article it is based on. Entries from 2022 were carried out under the name WITCH Company.", 'class="body-s"')}
        ${historyHtml}`)}

    ${sec("group", "co_group_k", "그룹", "Group", `${tx("p", "co_group_p", "플렛지는 데이원드림 계열사입니다. 2026년 5월 데이원드림 그룹에 편입되면서 사명을 플렛지로 바꿨습니다(구 사명 위치컴퍼니). 그룹의 앨범 · MD 제작 시설과 소속 아티스트 IP를 바탕으로 팬 플랫폼, 커머스, IP 토큰화 사업을 함께 진행합니다.", "Pledge is a DayOneDream company. It joined the DayOneDream group in May 2026 and changed its name to Pledge (formerly WITCH Company). Together with the group's album and merchandise production facilities and its artists' IP, Pledge runs fan platform, commerce and IP tokenization businesses.", 'class="body-l"')}
        <p class="more-line"><a href="https://dayonedream.com" target="_blank" rel="noopener">dayonedream.com ↗</a></p>`)}

    ${sec("corporate", "co_corp_k", "법인 정보", "Corporate information", `<dl class="info">
          <div>${tx("dt", "co_i1", "법인명", "Legal name")}${tx("dd", "co_i1v", "주식회사 플렛지 (Pledge Inc.)", "Pledge Inc. (주식회사 플렛지)")}</div>
          <div>${tx("dt", "co_i2", "구 사명", "Former name")}${tx("dd", "co_i2v", "위치컴퍼니 (WITCH Company) · 2026년 5월 변경", "WITCH Company (위치컴퍼니) · changed in May 2026")}</div>
          <div>${tx("dt", "co_i3", "설립", "Founded")}${tx("dd", "co_i3v", "2020년 7월 15일", "July 15, 2020")}</div>
          <div>${tx("dt", "co_i4", "대표", "CEO")}${tx("dd", "co_i4v", "이민준", "Minjoon Lee")}</div>
          <div>${tx("dt", "co_i5", "사업자등록번호", "Business reg. no.")}<dd>671-88-01925</dd></div>
          <div>${tx("dt", "co_i6", "주소", "Address")}${tx("dd", "co_i6v", "서울특별시 강남구 봉은사로67길 40, 2F", "2F, 40 Bongeunsa-ro 67-gil, Gangnam-gu, Seoul")}</div>
          <div>${tx("dt", "co_i7", "제휴 문의", "Business inquiries")}<dd><a href="mailto:${CONTACT_BIZ}">${CONTACT_BIZ}</a></dd></div>
          <div>${tx("dt", "co_i8", "언론 문의", "Press inquiries")}<dd><a href="mailto:${CONTACT_PRESS}">${CONTACT_PRESS}</a></dd></div>
        </dl>`)}
  </div>`;
  return page({
    url: "/company", nav: "/company",
    title: "회사 소개 — 플렛지 (Pledge Inc., 구 위치컴퍼니)",
    desc: "주식회사 플렛지(구 위치컴퍼니)의 비전, 하는 일, 2020년 설립부터의 연혁, 데이원드림 그룹 관계와 법인 정보입니다.",
    og: "/assets/og-company.png",
    jsonld: [orgJsonLd, crumbs([["플렛지", "/"], ["회사 소개", "/company"]])],
    body,
  });
}

// ---------- /insights ----------
function postMeta(p) {
  return `<p class="meta"><time datetime="${p.date}">${dot(p.date)}</time><span>${esc(p.author.name)} · ${esc(p.author.title)}</span><span>${p.minutes}<span ${t("in_min", "분 읽기", " min read")}>분 읽기</span></span></p>`;
}
function insightsPage() {
  const list = posts.length
    ? `<ul class="posts">
        ${posts.map((p, i) => `<li class="post" data-topic="${esc(p.category)}">
          <p class="cat" ${t("in_cat_" + CATEGORIES.indexOf(p.category), p.category, CAT_EN[p.category])}>${esc(p.category)}</p>
          <h2><a href="${p.url}" ${t("in_t_" + i, p.title, p.title_en)}>${esc(p.title)}</a></h2>
          ${tx("p", "in_d_" + i, p.description, p.description_en, 'class="desc"')}
          ${postMeta(p)}
        </li>`).join("\n        ")}
      </ul>
      <p class="empty" id="newsEmpty" hidden ${t("in_none", "이 분류의 글이 아직 없습니다.", "No posts in this category yet.")}>이 분류의 글이 아직 없습니다.</p>`
    : tx("p", "in_empty", "첫 글을 준비하고 있습니다.", "The first posts are being prepared.", 'class="empty"');
  const filter = posts.length
    ? `<div class="filter" role="group" aria-label="분류">
          <button type="button" data-filter="" aria-pressed="true" ${t("nr_f_all", "전체", "All")}>전체</button>
          ${CATEGORIES.map((c, i) => `<button type="button" data-filter="${esc(c)}" aria-pressed="false" ${t("in_cat_" + i, c, CAT_EN[c])}>${esc(c)}</button>`).join("\n          ")}
        </div>`
    : "";
  const body = `<div class="pw">
    <header class="pg-head">
      ${tx("h1", "in_h", "인사이트", "Insights")}
      ${tx("p", "in_lead", "플렛지가 진행한 프로젝트와 일하는 방식을 담당자가 실명으로 씁니다.", "Written under their own names by the people at Pledge who did the work: our projects and how we run them.", 'class="lead"')}
    </header>
    <div class="grid">
      <div class="side">
        ${filter}
        ${hasInsights ? '<p class="rss"><a href="/rss.xml">RSS</a></p>' : ""}
      </div>
      <div class="main" id="newsList">
      ${list}
      </div>
    </div>
  </div>`;
  return page({
    url: "/insights", nav: "/insights",
    title: "인사이트 — 플렛지 (Pledge Inc.)",
    desc: "플렛지가 진행한 프로젝트 사례와 사업 방식, 회사 이야기를 담당자가 직접 쓰는 블로그입니다.",
    og: "/assets/og-insights.png",
    ...(hasInsights ? {} : { robots: "noindex, follow" }),
    jsonld: [crumbs([["플렛지", "/"], ["인사이트", "/insights"]])],
    body,
  });
}
function postPage(p) {
  const og = p.cover || "/assets/og-insights.png";
  const body = `<article class="pw article" lang="${p.lang}">
    <header class="art-head">
      <p class="cat"><a href="/insights" ${t("in_h", "인사이트", "Insights")}>인사이트</a> / ${esc(p.category)}</p>
      <h1>${esc(p.title)}</h1>
      <p class="lead">${esc(p.description)}</p>
      ${postMeta(p)}
    </header>
    ${p.cover ? `<figure class="photo"><img src="${esc(p.cover)}" alt=""></figure>` : ""}
    <div class="prose">
${p.html}
    </div>
    <p class="back"><a href="/insights" ${t("in_back", "← 인사이트 목록", "← All insights")}>← 인사이트 목록</a></p>
  </article>`;
  return page({
    url: p.url, nav: "/insights", lang: p.lang, ogType: "article",
    title: `${p.title} — 플렛지 인사이트`,
    desc: p.description, og,
    head: `\n<meta property="article:published_time" content="${p.date}">`,
    jsonld: [{
      "@context": "https://schema.org", "@type": "Article",
      headline: p.title, description: p.description, datePublished: p.date, dateModified: p.updated || p.date,
      inLanguage: p.lang, articleSection: p.category,
      author: { "@type": "Person", name: p.author.name, jobTitle: p.author.title, worksFor: { "@id": ORG_ID } },
      publisher: { "@id": ORG_ID },
      image: og.startsWith("http") ? og : SITE + og,
      mainEntityOfPage: SITE + p.url,
    }, crumbs([["플렛지", "/"], ["인사이트", "/insights"], [p.title, p.url]])],
    body,
  });
}

// ---------- home: "최근 소식" ----------
function homeLatest() {
  const rows = [
    ...news.slice(0, 3).map((n) => `<li><time datetime="${n.date}">${dot(n.date)}</time><span>${esc(n.outlet)}</span><a href="${esc(n.url)}" target="_blank" rel="noopener" lang="${n.lang}">${esc(n.title)} ↗</a></li>`),
    ...posts.slice(0, 2).map((p) => `<li><time datetime="${p.date}">${dot(p.date)}</time><span data-i18n="nav_ins">인사이트</span><a href="${p.url}">${esc(p.title)}</a></li>`),
  ];
  return `<section id="news" class="latest">
    <div class="wrap grid2">
      <h2 data-i18n="lt_h">최근 소식</h2>
      <div>
        <ul class="lt-list">
          ${rows.join("\n          ")}
        </ul>
        <p class="lt-more"><a class="more" href="/newsroom"><span data-i18n="lt_news">뉴스룸 전체 보기</span> →</a>${posts.length ? `<a class="more" href="/insights"><span data-i18n="lt_ins">인사이트 전체 보기</span> →</a>` : ""}</p>
      </div>
    </div>
  </section>`;
}

// ---------- write ----------
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST);
for (const f of ["pledge-corp.css", "pledge-corp-i18n.js", "pledge-corp-app.js", "pledge-pages.css", "pledge-pages.js", "robots.txt"]) fs.copyFileSync(path.join(ROOT, f), path.join(DIST, f));
fs.cpSync(path.join(ROOT, "assets"), path.join(DIST, "assets"), { recursive: true, filter: (s) => !s.endsWith(".DS_Store") });

write("404.html", fill(read("404.html"), "404.html", [["<!-- build:analytics -->\n", analytics]]));

if (!homeSrc.includes("<!-- build:latest -->")) throw new Error("index.html 에 <!-- build:latest --> 자리가 없습니다");
write("index.html", homeSrc.replace("<!-- build:latest -->", homeLatest()));
write("newsroom/index.html", newsroomPage());
write("company/index.html", companyPage());
write("insights/index.html", insightsPage());
for (const p of posts) write(`insights/${p.slug}/index.html`, postPage(p));
write("pledge-pages-i18n.js", `// build.mjs 가 만든 파일 — 직접 고치지 않는다\nwindow.PLEDGE_PAGES_I18N = ${JSON.stringify(DICT, null, 1)};\n`);

// rss.xml (글이 있을 때만)
const rfc822 = (d) => new Date(d + "T09:00:00+09:00").toUTCString();
if (hasInsights) write("rss.xml", `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>플렛지 인사이트</title>
  <link>${SITE}/insights</link>
  <description>플렛지가 진행한 프로젝트 사례와 사업 방식, 회사 이야기</description>
  <language>ko</language>
  <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml"/>
${posts.map((p) => `  <item>
    <title>${esc(p.title)}</title>
    <link>${SITE}${p.url}</link>
    <guid isPermaLink="true">${SITE}${p.url}</guid>
    <pubDate>${rfc822(p.date)}</pubDate>
    <author>${esc(p.author.name)}</author>
    <category>${esc(p.category)}</category>
    <description>${esc(p.description)}</description>
  </item>`).join("\n")}
</channel>
</rss>
`);

// sitemap.xml
const lastNews = news[0]?.date || today;
const urls = [
  ["/", today, "1.0"], ["/company", today, "0.8"], ["/newsroom", lastNews, "0.8"], ...(hasInsights ? [["/insights", posts[0].date, "0.7"]] : []),
  ...posts.map((p) => [p.url, p.updated || p.date, "0.6"]),
];
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, d, pr]) => `  <url><loc>${SITE}${u}</loc><lastmod>${d}</lastmod><priority>${pr}</priority></url>`).join("\n")}
</urlset>
`);

// ---------- 완료 기준 검사: hold·draft 가 결과물 어디에도 없어야 한다 ----------
const banned = [
  ...newsHold.flatMap((n) => [n.url, n.title]),
  ...historyHold.map((h) => h.text),
  ...drafts.flatMap((p) => [p.title, p.slug]),
].filter(Boolean);
const leaks = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f);
    else if (/\.(html|xml|js|css|json|txt)$/.test(e.name)) {
      const s = fs.readFileSync(f, "utf8"), se = s.replace(/&amp;/g, "&").replace(/&quot;/g, '"');
      for (const b of banned) if (s.includes(b) || se.includes(b)) leaks.push(`${path.relative(DIST, f)}: ${b}`);
    }
  }
})(DIST);
if (leaks.length) { console.error("hold·draft 항목이 결과물에 있습니다:\n" + leaks.join("\n")); process.exit(1); }

console.log(`dist 완료 — 뉴스룸 ${news.length}건(hold ${newsHold.length}건 제외), 연혁 ${history.length}건(hold ${historyHold.length}건 제외), 인사이트 ${posts.length}건(draft ${drafts.length}건 제외)`);
