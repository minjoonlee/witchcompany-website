// 표기 원칙(작업 지시서 5·6장) 금지어 검색. dist 의 새 페이지와 홈 "최근 소식"에서 우리가 쓴 문구만 본다.
// 외부 기사 제목(.nr-title, 홈 최근 소식의 링크)은 원문 그대로라 검사에서 뺀다.
import fs from "node:fs";
import path from "node:path";
const dist = new URL("../dist/", import.meta.url).pathname;
const RULES = [
  [/소니의 블록체인|소니 블록체인|Sony-backed|소네이움/i, "원칙 1: 소니움(Soneium)으로만"],
  [/교보(?!그룹)|KYOBO/, "원칙 2: 교보그룹"],
  [/\$?3\.22M\s*(발행|issued)/i, "원칙 3: 발행액과 한도 구분"],
  [/수익률|APR|연\s?\d+(\.\d+)?\s?%|청약 방법/, "원칙 4: 수익률·APR·청약 방법"],
  [/NANCY|JINI|낸시|지니/, "원칙 5: 소속이 아닌 아티스트"],
  [/WITCH 토큰|위치 토큰|상장|시세/, "원칙 6: 토큰·상장·시세"],
  [/MOU 예정|증권사/, "원칙 7: 미발표 제휴"],
  [/AI 시안/, "원칙 8: AI 시안"],
  [/혁신|차세대|새로운 경험/, "6장: 수식어"],
];
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== "assets") walk(f); } else if (e.name === "index.html" || e.name === "rss.xml" || e.name === "pledge-pages-i18n.js") files.push(f); } })(dist);
let bad = 0;
for (const f of files) {
  let s = fs.readFileSync(f, "utf8");
  const rel = path.relative(dist, f);
  if (rel === "index.html") { const m = s.match(/<section id="news" class="latest">[\s\S]*?<\/section>/); s = m ? m[0] : ""; }
  s = s.replace(/<a class="nr-title"[\s\S]*?<\/a>/g, "").replace(/<a href="[^"]*" target="_blank" rel="noopener" lang="[^"]*">[\s\S]*?<\/a>/g, "").replace(/<script[\s\S]*?<\/script>/g, (m) => (m.includes("ld+json") ? m : "")).replace(/<[^>]+>/g, " ");
  for (const [re, why] of RULES) { const m = s.match(re); if (m) { bad++; console.log(`위반 ${rel}: "${m[0]}" — ${why}`); } }
}
console.log(bad ? `\n위반 ${bad}건` : `금지어 없음 (${files.length}개 파일 검사)`);
process.exit(bad ? 1 : 0);
