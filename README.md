# pledge.co.kr

주식회사 플렛지(구 위치컴퍼니) 회사 사이트. 정적 파일 + Node 빌드 스크립트 하나(`build.mjs`)로 만든다.

## 구조

| 경로 | 내용 |
|---|---|
| `index.html`, `pledge-corp.*` | 홈. `<!-- build:latest -->` 자리에 빌드가 "최근 소식"을 넣는다 |
| `build.mjs` | `/company`, `/newsroom`, `/insights`, `rss.xml`(글이 있을 때), `sitemap.xml` 생성 → `dist/` |
| `pledge-pages.css`, `pledge-pages.js` | 새 페이지 공통 스타일·언어 전환·필터 |
| `data/newsroom.json` | 언론 보도. `status: "publish"`만 화면에 나온다 (`hold`는 데이터에만 남는다) |
| `data/history.json` | 연혁. `status: "hold"`는 화면에서 빠진다 |
| `content/insights/` | 인사이트 글(마크다운) |

## 실행

```
npm install
npm run build        # dist/ 생성. hold·draft 가 결과물에 있으면 실패한다
npm run preview      # http://localhost:4173
npm run check:links  # 뉴스룸 외부 링크 확인
npm run check:copy   # 표기 원칙 금지어 검색 (build 후 실행)
```

배포: main 에 push 하면 Vercel 이 `npm run build` 후 `dist/` 를 운영에 올린다.

## SNS 링크 · 방문 분석

- SNS 주소는 `build.mjs` 위쪽 `SOCIAL` 한 곳에서만 고친다. 모든 페이지 푸터와 Organization JSON-LD `sameAs` 에 같이 들어간다.
- 방문 분석은 Vercel Web Analytics 를 쓴다. GA4 는 Vercel 환경변수 `GA4_ID`(측정 ID, `G-…`)를 넣고 다시 배포하면 켜진다. 값이 없으면 태그를 넣지 않는다.

## 공유 이미지(OG)

`assets/og.png` 의 원본은 `tools/og.html` + `tools/og-base.png`(배포되지 않음). 슬로건을 고치고 1200x630 으로 캡처해 덮어쓴다.

## 인사이트 글 추가

공개된 글이 0개면 내비게이션·푸터·사이트맵·RSS 에서 인사이트가 빠지고 `/insights` 는 noindex 가 된다. 첫 글을 공개하면 자동으로 다시 나온다.

1. `content/insights/YYYY-MM-DD-slug.md` 파일을 만든다(slug 가 주소가 된다: `/insights/slug`).
2. frontmatter 에 `title`, `description`, `date`, `author`(`name` 실명 · `title` 직함), `category`(사례 / 사업 이야기 / 회사), `lang` 을 적는다. `cover` 는 선택.
3. 아래에 본문을 마크다운으로 쓴다.
4. 공개할 때 `draft: false` 로 바꾼다. `draft: true` 인 글은 빌드에서 빠진다.
5. `npm run build` 로 확인하고 PR 을 올린다.
