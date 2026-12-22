// 뉴스룸 publish 항목과 연혁 근거 링크가 열리는지 확인한다. 실패 목록을 출력하고 실패가 있으면 종료 코드 1.
import fs from "node:fs";
const root = new URL("..", import.meta.url).pathname;
const news = JSON.parse(fs.readFileSync(root + "data/newsroom.json", "utf8")).filter((n) => n.status === "publish");
const extra = ["https://wavist.io/press", "https://dayonedream.com", "https://pledge.im", "https://store.pledge.im", "https://plaiva.ai", "https://wavist.io"];
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const targets = [...news.map((n) => ({ url: n.url, label: `${n.date} ${n.outlet}` })), ...extra.map((url) => ({ url, label: "사이트 링크" }))];
const failed = [];
for (const t of targets) {
  let status = 0, size = 0, err = "";
  try {
    const r = await fetch(t.url, { headers: { "user-agent": UA, "accept-language": "ko,en;q=0.8" }, redirect: "follow", signal: AbortSignal.timeout(25000) });
    status = r.status; size = (await r.text()).length;
  } catch (e) { err = e.cause?.code || e.name; }
  const ok = status >= 200 && status < 300 && size > 2000;
  console.log(`${ok ? "OK  " : "FAIL"} ${status || err} ${String(size).padStart(7)}  ${t.label}  ${t.url}`);
  if (!ok) failed.push(t);
}
console.log(`\n${targets.length}건 중 실패 ${failed.length}건`);
for (const f of failed) console.log(`- ${f.label}  ${f.url}`);
process.exit(failed.length ? 1 : 0);
