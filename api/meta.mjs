// Vercel 서버리스 함수: GET /api/meta?url=...  → 링크의 제목·요약·대표 이미지
import { fetchMeta } from '../meta.mjs';

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://x').searchParams.get('url');
    const data = await fetchMeta(url);
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'public, s-maxage=86400');
    res.status(200).send(JSON.stringify(data));
  } catch (e) {
    res.status(e.status || 500).json({ error: String(e.message || e) });
  }
}
