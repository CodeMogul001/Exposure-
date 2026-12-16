import { getHealthPayload } from '../server/apiHandler.ts';

export async function GET(): Promise<Response> {
  return Response.json(getHealthPayload(), {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
