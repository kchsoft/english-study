import { redeemCard } from "../../../../server/postgres/repository";
import { InvalidInput } from "../../../../server/application/phrasebook";

export async function POST(request: Request) {
  const ticket = /^Bearer ([a-f0-9]{64})$/.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  const denied = () =>
    Response.json({ error: "Invalid or expired ticket" }, { status: 401 });
  if (!ticket) return denied();
  try {
    const saved = await redeemCard(ticket);
    return saved ? Response.json(saved, { status: 201 }) : denied();
  } catch (error) {
    if (error instanceof InvalidInput)
      return Response.json({ error: "Invalid card" }, { status: 400 });
    return Response.json({ error: "Unable to save card" }, { status: 500 });
  }
}
