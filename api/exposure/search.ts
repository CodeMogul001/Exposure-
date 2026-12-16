import { getSearchPayload } from '../../server/apiHandler.ts';

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const results = await getSearchPayload({
      q: url.searchParams.get('q'),
      timeframe: url.searchParams.get('timeframe'),
      demo: url.searchParams.get('demo'),
    });
    return Response.json(results, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Search failed';
    return Response.json({ error: message }, { status: 500 });
  }
}
