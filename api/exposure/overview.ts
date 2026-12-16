import { getOverviewPayload } from '../../server/apiHandler.ts';

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const snapshot = await getOverviewPayload({
      timeframe: url.searchParams.get('timeframe'),
      refresh: url.searchParams.get('refresh'),
      demo: url.searchParams.get('demo'),
    });
    return Response.json(snapshot, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to build exposure snapshot';
    return Response.json({ error: message }, { status: 500 });
  }
}
