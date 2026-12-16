import { postRiskExplainPayload } from '../../server/apiHandler.ts';

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      timeframe?: unknown;
      demo?: unknown;
      category?: unknown;
      focusAsset?: unknown;
      focusTrader?: unknown;
      findingId?: unknown;
    };
    const result = await postRiskExplainPayload(body);
    return Response.json(result.body, {
      status: result.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI explanation';
    const status = message.includes('not configured') ? 503 : 500;
    return Response.json({ error: message }, { status });
  }
}
