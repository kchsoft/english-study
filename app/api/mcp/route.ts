import { canSave, challenge, issuer } from "../../../server/mcp-auth";
import { handleMcp } from "../../../server/mcp";
import { conversations } from "../../../server/postgres/repository";
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== issuer && origin !== "https://chatgpt.com")
    return new Response(null, { status: 403 });
  if (!(await canSave(request.headers.get("authorization"))))
    return new Response(null, {
      status: 401,
      headers: { "WWW-Authenticate": challenge, "Cache-Control": "no-store" },
    });
  return handleMcp(request, conversations.save);
}
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
