export const dynamic = "force-dynamic";

/** Liveness probe. Reports nothing about configuration. */
export function GET() {
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
