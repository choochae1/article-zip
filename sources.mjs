// 수집 대상 21곳. type: rss | nextdata | json | html | link(바로가기)
// designOnly: 이미 디자인 카테고리만 가져오는 소스

// 리스트형 HTML에서 <li>/<a> 블록 단위로 글을 뽑는 헬퍼
function blocks(html, splitRe, hrefRe, h, base) {
  return html
    .split(splitRe)
    .slice(1)
    .map((chunk) => {
      const href = (chunk.match(hrefRe) || [])[1];
      const title =
        h.strip((chunk.match(/<h\d[^>]*>([\s\S]*?)<\/h\d>/) || chunk.match(/class="[^"]*title[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '');
      const date =
        (chunk.match(/<time[^>]*>([\s\S]*?)<\/time>/) || chunk.match(/class="date[^"]*"[^>]*>([\s\S]*?)</) || [])[1] || '';
      const summary = h.strip((chunk.match(/<p[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '');
      const img = (chunk.match(/<img[^>]+src="([^"]+)"/) || [])[1];
      return { title, url: h.abs(href, base), summary: h.clip(summary), date: h.toISO(h.strip(date)), image: h.abs(img, base), tags: [] };
    })
    .filter((i) => i.title && i.url);
}

export const SOURCES = [
  {
    id: 'banksalad', name: '뱅크샐러드', color: '#00C475', home: 'https://corp.banksalad.com/blog/design/',
    type: 'nextdata', page: 'https://corp.banksalad.com/blog/design/', designOnly: true,
    filter: (i) => !i.tags.length || i.tags.includes('design') || /\/blog\/design\//.test(i.url),
  },
  {
    id: 'rapport', name: '라포랩스', color: '#FF6B4A', home: 'https://blog.rapportlabs.kr/category/product',
    type: 'rss', feed: 'https://blog.rapportlabs.kr/rss', designOnly: true,
    filter: (i) => i.tags.some((t) => /product/i.test(t)),
  },
  {
    id: 'gmarket', name: '지마켓', color: '#4BB54A', home: 'https://inside.nhn.com/news?labeling=%EC%BB%A4%EB%A8%B8%EC%8A%A4',
    type: 'link', reason: '스크립트로 렌더링되는 페이지라 바로가기로 제공',
  },
  { id: 'oliveyoung', name: '올리브영', color: '#9ACD32', home: 'https://oliveyoung.tech/', type: 'rss', feed: 'https://oliveyoung.tech/rss.xml' },
  { id: 'gccompany', name: '여기어때', color: '#FF0055', home: 'https://techblog.gccompany.co.kr/all?topic=ux', type: 'rss', feed: 'https://techblog.gccompany.co.kr/feed' },
  { id: 'musinsa', name: '무신사', color: '#E8E8E8', home: 'https://techblog.musinsa.com/', type: 'rss', feed: 'https://techblog.musinsa.com/feed' },
  {
    id: 'coupang', name: '쿠팡', color: '#E52528', home: 'https://www.coupang.jobs/kr/life-at-coupang/tag/coupang_design/#posts',
    type: 'link', reason: '자동 수집 차단(403)',
  },
  { id: 'woowahan', name: '배달의민족', color: '#2AC1BC', home: 'https://techblog.woowahan.com/', type: 'rss', feed: 'https://techblog.woowahan.com/feed/', relay: true },
  { id: 'kurly', name: '컬리', color: '#5F0080', home: 'https://helloworld.kurly.com/', type: 'rss', feed: 'https://helloworld.kurly.com/rss.xml', relay: true },
  { id: 'thinknote', name: '씽크노트', color: '#1F3A5F', home: 'https://think-note.com/', type: 'rss', feed: 'https://think-note.com/feed/' },
  { id: 'toss', name: '토스', color: '#3182F6', home: 'https://toss.tech/category/design', type: 'rss', feed: 'https://toss.tech/rss.xml' },
  { id: 'naver', name: '네이버', color: '#03C75A', home: 'https://fficial.naver.com/curation', type: 'link', reason: '스크립트로 렌더링되는 페이지라 바로가기로 제공' },
  { id: 'line', name: '라인', color: '#06C755', home: 'https://design.lycorp.co.jp/ko/articles', type: 'link', reason: '자동 수집 차단(403)' },
  {
    id: 'samsung', name: '삼성전자', color: '#4A7BFF', home: 'https://design.samsung.com/kr/main/',
    type: 'html', page: 'https://design.samsung.com/kr/main/', designOnly: true,
    parse: (html, base, h) => blocks(html, /<li[\s>]/, /<h3[^>]*>\s*<a href="([^"]+)"/, h, base),
  },
  { id: 'myrealtrip', name: '마이리얼트립', color: '#2B96ED', home: 'https://about.myrealtrip.com/stories', type: 'json', feed: 'https://about.myrealtrip.com/stories.json', page: 'https://about.myrealtrip.com/', walk: { link: ['externalUrl', 'url'] } },
  {
    id: 'gangnamunni', name: '강남언니', color: '#FF5C8A', home: 'https://blog.gangnamunni.com/blog/design',
    type: 'html', page: 'https://blog.gangnamunni.com/blog/design', designOnly: true,
    parse: (html, base, h) => blocks(html, /<a(?=[^>]+href="\/post\/)/, /^[^>]*href="([^"]+)"/, h, base),
  },
  { id: 'hwahae', name: '화해', color: '#7B61FF', home: 'https://blog.hwahae.co.kr/', type: 'nextdata', page: 'https://blog.hwahae.co.kr/' },
  { id: 'daangn', name: '당근', color: '#FF6F0F', home: 'https://medium.com/daangn', type: 'rss', feed: 'https://medium.com/feed/daangn' },
  { id: 'yogiyo', name: '요기요', color: '#FA0050', home: 'https://techblog.yogiyo.co.kr/', type: 'rss', feed: 'https://techblog.yogiyo.co.kr/feed' },
  {
    id: 'bucketplace', name: '오늘의집', color: '#35C5F0', home: 'https://www.bucketplace.com/culture/Design/',
    type: 'json', feed: 'https://www.bucketplace.com/page-data/culture/Design/page-data.json', page: 'https://www.bucketplace.com/culture/', designOnly: true,
    walk: { link: ['slug'] },
  },
  {
    id: 'laftel', name: '라프텔', color: '#816BFF', home: 'https://blog.laftel.net/',
    type: 'html', page: 'https://blog.laftel.net/',
    // Notion DB 기반: __NEXT_DATA__.props.pageProps.posts[].properties
    parse: (html, base, h) => {
      const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
      const posts = JSON.parse(m[1]).props.pageProps.posts || [];
      const text = (rt = []) => rt.map((r) => r.plain_text).join('');
      return posts
        .filter((p) => p.properties.publish?.checkbox !== false)
        .map(({ properties: pr }) => ({
          title: text(pr.title?.title),
          url: h.abs(`/post/${pr.code?.unique_id?.number}`, base),
          summary: h.clip(text(pr.description?.rich_text)),
          date: h.toISO(pr.published_date?.date?.start),
          image: pr.thumbnail?.files?.[0]?.file?.url || pr.thumbnail?.files?.[0]?.external?.url || '',
          tags: (pr.tags?.multi_select || []).map((t) => t.name),
        }));
    },
  },
  {
    id: 'channel', name: '채널톡', color: '#5E56F0', home: 'https://tech.channel.io/kr/topics/291580a3',
    type: 'nextdata', page: 'https://tech.channel.io/kr/topics/291580a3', designOnly: true,
    walk: { title: ['title'], link: ['website.url'], date: ['publishedAt', 'createdAt'] },
  },
];
