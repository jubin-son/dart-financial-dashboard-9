import { fetchReportSections } from '../../../lib/dartDocument';
import { extractCostBreakdown } from '../../../lib/costBreakdown';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request) {
  try {
    const apiKey = process.env.DART_API_KEY;
    if (!apiKey) return Response.json({ error: 'DART_API_KEY가 설정되지 않았습니다.' }, { status: 500 });

    const params = new URL(request.url).searchParams;
    const rceptNo = params.get('rceptNo') || '';
    const fsDiv = params.get('fsDiv') === 'OFS' ? 'OFS' : 'CFS';
    if (!/^\d{14}$/.test(rceptNo)) return Response.json({ error: '보고서 접수번호가 필요합니다.' }, { status: 400 });

    const breakdowns = extractCostBreakdown(await fetchReportSections(apiKey, rceptNo), fsDiv);
    return Response.json(
      { breakdowns },
      { headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } },
    );
  } catch (error) {
    return Response.json({ error: error.message || '비용 내역을 불러오지 못했습니다.' }, { status: 500 });
  }
}
