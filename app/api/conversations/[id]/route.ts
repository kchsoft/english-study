import { endpoint } from "../../../../server/http";
import { conversations } from "../../../../server/postgres/repository";

export const DELETE = endpoint((_, __, id) => conversations.remove(id));
