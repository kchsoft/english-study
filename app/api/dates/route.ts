import { endpoint } from "../../../server/http";
export const GET = endpoint((book) => book.dates());
