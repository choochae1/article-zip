# 아티클.zip

국내 테크 기업 디자인 블로그의 새 글을 한곳에서 모아보는 웹앱이에요.

🔗 **https://article-zip.vercel.app**

## 주요 기능

- **피드**: 여러 블로그의 새 글을 이번 주, 이번 달, 최근 3개월, 이전으로 나눠 보여줘요. 새로 올라온 글에는 NEW 표시가 붙어요.
- **필터와 검색**: 블로그별, 디자인 글만, 안 읽은 글만 골라 볼 수 있고 제목·요약·회사·태그로 검색할 수 있어요.
- **저장함**: 하트를 눌러 나중에 읽을 글을 담아둬요.
- **링크 추가**: 브런치, 미디엄 등에서 직접 찾은 글의 링크를 넣으면 제목, 요약, 이미지를 자동으로 불러와요.
- **소스**: 블로그별 수집 상태를 확인해요. 수집 결과는 30분 동안 캐시돼요.

읽은 글, 저장한 글, 추가한 링크는 로그인 없이 브라우저(localStorage)에만 저장돼요. 다른 기기와는 동기화되지 않아요.

## 모아보는 블로그

**자동 수집 (18곳)**

[강남언니](https://blog.gangnamunni.com/blog/design) · [당근](https://medium.com/daangn) · [라포랩스](https://blog.rapportlabs.kr/category/product) · [라프텔](https://blog.laftel.net/) · [마이리얼트립](https://about.myrealtrip.com/stories) · [무신사](https://techblog.musinsa.com/) · [배달의민족](https://techblog.woowahan.com/) · [뱅크샐러드](https://corp.banksalad.com/blog/design/) · [삼성전자](https://design.samsung.com/kr/main/) · [씽크노트](https://think-note.com/) · [여기어때](https://techblog.gccompany.co.kr/all?topic=ux) · [오늘의집](https://www.bucketplace.com/culture/Design/) · [올리브영](https://oliveyoung.tech/) · [요기요](https://techblog.yogiyo.co.kr/) · [채널톡](https://tech.channel.io/kr/topics/291580a3) · [컬리](https://helloworld.kurly.com/) · [토스](https://toss.tech/category/design) · [화해](https://blog.hwahae.co.kr/)

**바로가기 (4곳)**: 자동 수집이 어려워 링크로 제공해요.

[네이버](https://fficial.naver.com/curation) · [라인](https://design.lycorp.co.jp/ko/articles) · [지마켓](https://inside.nhn.com/news?labeling=%EC%BB%A4%EB%A8%B8%EC%8A%A4) · [쿠팡](https://www.coupang.jobs/kr/life-at-coupang/tag/coupang_design/#posts)

## 로컬에서 실행하기

Node.js 20 이상이 필요해요. 외부 패키지를 쓰지 않아서 `npm install`은 하지 않아도 돼요.

```bash
npm run dev
```

http://localhost:4321 에서 열려요. 포트를 바꾸려면 이렇게 실행하세요.

```bash
PORT=4322 npm run dev
```

## 폴더 구조

```
api/
  articles.mjs   글 목록 API (Vercel 함수)
  meta.mjs       링크 정보 API (Vercel 함수)
public/          화면 (HTML, CSS, JavaScript, 아이콘)
collect.mjs      블로그 글 수집과 디자인 글 분류
meta.mjs         링크의 제목, 요약, 대표 이미지 읽기
sources.mjs      수집할 블로그 목록
server.mjs       로컬 개발 서버
vercel.json      Vercel 배포 설정
PRD.md           기획 문서
```

## 블로그 추가하기

`sources.mjs`의 `SOURCES` 배열에 항목을 추가하면 돼요. RSS를 제공하는 블로그는 이 정도면 충분해요.

```js
{ id: 'example', name: '예시', color: '#3182F6', home: 'https://example.com/', type: 'rss', feed: 'https://example.com/rss.xml' },
```

RSS가 없으면 `nextdata`, `json`, `html` 방식으로 수집하고, 수집이 어려우면 `link`로 바로가기만 제공해요. 한 블로그의 수집이 실패해도 나머지는 그대로 보여요.

## 기술 구성

- **화면**: 프레임워크 없는 HTML, CSS, JavaScript
- **서버**: Node.js (외부 패키지 없음)
- **배포**: Vercel
