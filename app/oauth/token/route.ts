import { exchange } from "../../../server/mcp-auth";
export async function POST(req: Request) {
  const data = await exchange(new URLSearchParams(await req.text()));
  return Response.json(data ?? { error: "invalid_grant" }, {
    status: data ? 200 : 400,
    headers: { "Cache-Control": "no-store", Pragma: "no-cache" },
  });
}
