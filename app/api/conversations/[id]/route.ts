import { manualCard } from "../../../../server/application/conversation";
import { endpoint } from "../../../../server/http";
import { conversations } from "../../../../server/postgres/repository";

export const DELETE = endpoint((_, __, id) => conversations.remove(id));

export const PUT = endpoint(async (_, request, id) =>
  conversations.update(id, manualCard(await request.json())),
);
