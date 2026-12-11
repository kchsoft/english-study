import { endpoint } from "../../../../server/http";
export const PUT = endpoint(async (book, req, id) =>
  book.save(id, await req.json()),
);
export const DELETE = endpoint((book, req, id) => book.remove(id));
