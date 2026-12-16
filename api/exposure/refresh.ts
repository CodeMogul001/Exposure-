import { postRefreshPayload } from '../../server/apiHandler.ts';

export async function POST(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const body = (await request.json().catch(() => ({}))) as {
      timeframe?: unknown;
      demo?: unknown;
    };
    const snapshot = await postRefreshPayload({
      timeframe: body?.timeframe ?? url.searchParams.get('timeframe'),
      demo: body?.demo ?? url.searchParams.get('demo'),
    });
    return Response.json(snapshot, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Refresh failed';
    return Response.json({ error: message }, { status: 500 });
  }
}
