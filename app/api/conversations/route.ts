import { endpoint } from "../../../server/http";
import { conversation } from "../../../server/application/conversation";
import { conversations } from "../../../server/postgres/repository";

export const GET = endpoint(() => conversations.list());
export const POST = endpoint(async (_, request) =>
  conversations.save(conversation(await request.json())),
);
