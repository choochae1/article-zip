// Vercel 서버리스 함수: GET /api/articles
// CDN이 30분간 캐시하고, 만료 후에도 하루 동안은 이전 결과를 즉시 주면서 뒤에서 갱신
import { collect } from '../collect.mjs';

export default async function handler(req, res) {
  try {
    const data = await collect();
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'public, s-maxage=1800, stale-while-revalidate=86400');
    res.status(200).send(JSON.stringify(data));
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
