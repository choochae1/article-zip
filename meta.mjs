// 링크 하나의 제목·요약·대표 이미지를 읽어온다 (사용자가 '추가' 탭에 붙여넣은 링크용)
const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MAX_BYTES = 600_000; // <head>만 있으면 되므로 앞부분만 읽음

const decode = (s = '') =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

// 내부망 주소는 열지 않음 (서버가 아무 주소나 대신 열어주는 통로가 되지 않도록)
function isBlockedHost(host) {
  host = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.)/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (host === '::1' || /^f[cd]|^fe80/.test(host)) return true;
  return false;
}

export function normalizeUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (!/^https?:$/.test(u.protocol) || isBlockedHost(u.hostname)) return null;
    u.hash = '';
    return u.toString();
  } catch {
    return null;
  }
}

async function readHead(res) {
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
    if (new TextDecoder().decode(value).includes('</head>')) break;
  }
  reader.cancel().catch(() => {});
  const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  const charset = (res.headers.get('content-type') || '').match(/charset=([\w-]+)/i)?.[1] || 'utf-8';
  try {
    return new TextDecoder(charset).decode(buf);
  } catch {
    return new TextDecoder().decode(buf);
  }
}

export async function fetchMeta(raw) {
  const url = normalizeUrl(raw);
  if (!url) throw Object.assign(new Error('올바른 링크가 아니에요'), { status: 400 });
  const host = new URL(url).hostname.replace(/^www\./, '');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  let html = '';
  let finalUrl = url;
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': UA, 'accept-language': 'ko-KR,ko;q=0.9', accept: 'text/html,*/*' },
      redirect: 'follow',
      signal: ctrl.signal,
    });
    finalUrl = res.url || url;
    if (isBlockedHost(new URL(finalUrl).hostname)) throw new Error('blocked');
    if (res.ok && /html/i.test(res.headers.get('content-type') || 'html')) html = await readHead(res);
  } catch {
    // 못 읽어도 링크 자체는 저장되게 기본값으로 돌려줌
  } finally {
    clearTimeout(timer);
  }

  const meta = (...keys) => {
    for (const k of keys) {
      const re = new RegExp(
        `<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`,
        'i',
      );
      const m = html.match(re);
      const v = m && decode(m[1] ?? m[2]);
      if (v) return v;
    }
    return '';
  };
  const title = meta('og:title', 'twitter:title') || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  let image = meta('og:image', 'og:image:url', 'twitter:image', 'twitter:image:src');
  try {
    image = image ? new URL(image, finalUrl).toString() : '';
  } catch {
    image = '';
  }
  const date = meta('article:published_time', 'og:article:published_time', 'date', 'pubdate');
  const t = Date.parse(date);
  return {
    url, // 사용자가 넣은 주소 그대로 저장 (로그인 페이지 등으로 넘어가도 원래 링크 유지)
    title: title || host,
    summary: meta('og:description', 'description', 'twitter:description').slice(0, 200),
    image,
    site: meta('og:site_name', 'application-name') || host,
    date: isNaN(t) ? null : new Date(t).toISOString(),
  };
}
