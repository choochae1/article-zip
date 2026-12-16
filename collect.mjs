// 수집기: 로컬 서버(server.mjs)와 Vercel 함수(api/articles.mjs)가 함께 사용
import { SOURCES } from './sources.mjs';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

// ---------- helpers ----------
const decode = (s = '') =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
const strip = (s = '') => decode(decode(s).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const clip = (s, n = 140) => (s && s.length > n ? s.slice(0, n).trim() + '…' : s || '');
const abs = (u, base) => {
  if (!u) return '';
  try {
    return new URL(decode(u), base).href;
  } catch {
    return '';
  }
};
const toISO = (d) => {
  if (d == null || d === '') return null;
  if (typeof d === 'number') return new Date(d < 1e12 ? d * 1000 : d).toISOString();
  const k = String(d).match(/^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/); // "2026. 11. 09"
  if (k) return new Date(Date.UTC(+k[1], +k[2] - 1, +k[3])).toISOString();
  const t = Date.parse(d);
  return isNaN(t) ? null : new Date(t).toISOString();
};

async function get(url, type = 'text') {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, {
      headers: { 'user-agent': UA, 'accept-language': 'ko-KR,ko;q=0.9' },
      signal: ctrl.signal,
      redirect: 'follow',
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return type === 'json' ? await r.json() : await r.text();
  } finally {
    clearTimeout(timer);
  }
}

// 서버(데이터센터) 접속을 막는 블로그용: 공개 RSS 중계 서비스(rss2json)로 대신 받아오기
async function viaRelay(s) {
  const d = await get(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(s.feed)}`, 'json');
  if (d.status !== 'ok' || !Array.isArray(d.items)) throw new Error('relay 실패');
  return d.items.map((it) => {
    const html = it.content || it.description || '';
    return {
      title: strip(it.title),
      url: abs(it.link, s.feed),
      summary: clip(strip(html)),
      // rss2json은 "YYYY-MM-DD HH:MM:SS"(UTC)로 줌
      date: toISO(/^\d{4}-\d\d-\d\d \d/.test(it.pubDate) ? it.pubDate.replace(' ', 'T') + 'Z' : it.pubDate),
      image: abs(it.thumbnail || (decode(html).match(/<img[^>]+src=["']([^"']+)["']/) || [])[1], s.feed),
      tags: Array.isArray(it.categories) ? it.categories.map(strip) : [],
    };
  });
}

// ---------- parsers ----------
function parseRSS(xml, base) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/g) || [];
  const tag = (b, ...names) => {
    for (const n of names) {
      const m = b.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`));
      if (m) return m[1];
    }
    return '';
  };
  return blocks.map((b) => {
    const html = tag(b, 'content:encoded', 'description', 'summary', 'content');
    const img =
      (b.match(/<media:thumbnail[^>]+url="([^"]+)"/) ||
        b.match(/<media:content[^>]+url="([^"]+)"/) ||
        b.match(/<enclosure[^>]+url="([^"]+)"[^>]*type="image/) ||
        decode(html).match(/<img[^>]+src=["']([^"']+)["']/) ||
        [])[1];
    const link =
      strip(tag(b, 'link')) || (b.match(/<link[^>]+href="([^"]+)"/) || [])[1] || strip(tag(b, 'guid'));
    return {
      title: strip(tag(b, 'title')),
      url: abs(link, base),
      summary: clip(strip(html)),
      date: toISO(strip(tag(b, 'pubDate', 'published', 'updated', 'dc:date'))),
      image: abs(img, base),
      tags: [...b.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g)].map((m) => strip(m[1])),
    };
  });
}

// Walk any JSON tree and collect objects that look like posts.
const pick = (o, keys) => {
  for (const k of keys) {
    const v = k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);
    if (v != null && v !== '') return v;
  }
  return null;
};
function walkPosts(root, base, opts = {}) {
  const out = [];
  const seen = new WeakSet();
  const visit = (o) => {
    if (!o || typeof o !== 'object' || seen.has(o)) return;
    seen.add(o);
    if (Array.isArray(o)) return o.forEach(visit);
    const src = o.frontmatter || o.article || o;
    const title = pick(src, opts.title || ['title', 'name']);
    const link = pick(src, opts.link || ['path', 'uri', 'url', 'slug', 'link']);
    const date = pick(src, opts.date || ['date', 'displayDate', 'publishedAt', 'createdAt', 'created_time', 'published']);
    if (typeof title === 'string' && title.length > 6 && typeof link === 'string' && date) {
      const img = pick(src, opts.image || ['cardSrc', 'thumbnailImage', 'thumbnail', 'coverImage', 'coverImageUrl', 'featuredImage.node.sourceUrl', 'image']);
      out.push({
        title: strip(title),
        url: opts.mkUrl ? opts.mkUrl(link, src) : abs(link, base),
        summary: clip(strip(String(pick(src, ['description', 'summary', 'excerpt', 'preview', 'subtitle']) || ''))),
        date: toISO(date),
        image: typeof img === 'string' ? abs(img, base) : '',
        tags: [].concat(pick(src, ['category', 'tags']) || []).filter((x) => typeof x === 'string'),
      });
    }
    Object.values(o).forEach(visit);
  };
  visit(root);
  return out;
}
const nextData = (html) => {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('NEXT_DATA 없음');
  return JSON.parse(m[1]);
};

const FETCHERS = {
  rss: async (s) => {
    try {
      return parseRSS(await get(s.feed), s.feed);
    } catch (e) {
      if (!s.relay) throw e;
      return viaRelay(s);
    }
  },
  nextdata: async (s) => walkPosts(nextData(await get(s.page)).props, s.page, s.walk),
  json: async (s) => walkPosts(await get(s.feed, 'json'), s.page, s.walk),
  html: async (s) => s.parse(await get(s.page), s.page, { strip, abs, toISO, clip }),
};

// ---------- design relevance ----------
const DESIGN_RE =
  /디자인|디자이너|사용자 경험|사용성|인터랙션|브랜딩|브랜드 경험|프로덕트|피그마|프로토타입|리서치|유저 인터뷰|온보딩|접근성|타이포|아이콘|일러스트|모션|UX 라이팅|라이팅|design|figma|prototype|usability|onboarding/i;
const DESIGN_ACRONYM = /\b(UX|UI|PO|PM|PD)\b/; // case-sensitive, 단어 경계
const isDesign = (t) => DESIGN_RE.test(t) || DESIGN_ACRONYM.test(t);

// ---------- aggregate ----------

export async function collect() {
  const results = await Promise.allSettled(
    SOURCES.map(async (s) => {
      if (s.type === 'link') return { s, items: [] };
      let items = await FETCHERS[s.type](s);
      if (s.filter) items = items.filter(s.filter);
      const seen = new Set();
      items = items
        .filter((i) => i.title && i.url && !seen.has(i.url) && seen.add(i.url))
        .slice(0, s.limit || 20);
      if (!items.length) throw new Error('글을 찾지 못함');
      return { s, items };
    }),
  );
  const articles = [];
  const sources = results.map((r, idx) => {
    const s = SOURCES[idx];
    const base = { id: s.id, name: s.name, color: s.color, home: s.home };
    if (s.type === 'link') return { ...base, status: 'link', reason: s.reason };
    if (r.status === 'rejected') return { ...base, status: 'error', reason: String(r.reason?.message || r.reason) };
    for (const it of r.value.items) {
      articles.push({
        id: `${s.id}:${it.url}`,
        source: s.id,
        ...it,
        design: s.designOnly || isDesign(`${it.title} ${it.summary} ${(it.tags || []).join(' ')}`),
      });
    }
    return { ...base, status: 'ok', count: r.value.items.length };
  });
  articles.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return { updatedAt: new Date().toISOString(), sources, articles };
}

