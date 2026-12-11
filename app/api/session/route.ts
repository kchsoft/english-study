import { configured, validKey, startSession } from "../../../server/auth";
export async function POST(req: Request) {
  if (!configured())
    return Response.json(
      { error: "서버에 32자 이상의 OWNER_KEY를 설정해 주세요." },
      { status: 503 },
    );
  const body = await req.json().catch(() => null);
  if (!validKey(body?.key))
    return Response.json(
      { error: "접속 키를 확인해 주세요." },
      { status: 401 },
    );
  await startSession();
  return Response.json({ ok: true });
}
