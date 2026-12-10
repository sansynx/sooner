import { publishedKeys } from "@/server/signing";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    { keys: await publishedKeys() },
    {
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
}
