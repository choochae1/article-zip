// Vercel 서버리스 함수: GET /api/articles
// CDN이 30분간 캐시하고, 만료 후에도 하루 동안은 이전 결과를 즉시 주면서 뒤에서 갱신
// ?refresh=1(새로고침 버튼)은 새로 수집하고, 연속 클릭에 대비해 1분만 캐시
import { collect } from '../collect.mjs';

export default async function handler(req, res) {
  try {
    const refresh = new URL(req.url, 'http://x').searchParams.has('refresh');
    const data = await collect();
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader(
      'cache-control',
      refresh ? 'public, max-age=0, s-maxage=60' : 'public, s-maxage=1800, stale-while-revalidate=86400',
    );
    res.status(200).send(JSON.stringify(data));
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
