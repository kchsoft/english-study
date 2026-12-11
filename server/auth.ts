import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
const key = () => process.env.OWNER_KEY ?? "";
export const configured = () => Boolean(key()?.length >= 32);
const sign = (value: string) =>
  createHmac("sha256", key()).update(value).digest("hex");
function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function validKey(value: unknown) {
  return (
    configured() && typeof value === "string" && equal(sign(value), sign(key()))
  );
}
export async function startSession() {
  const expiry = String(Date.now() + 7 * 86400000);
  (await cookies()).set(
    "phrasebook",
    expiry + "." + sign("session/" + expiry),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 604800,
    },
  );
}
export async function authorized() {
  const token = (await cookies()).get("phrasebook")?.value;
  if (!configured() || !token) return false;
  const [expiry, mac] = token.split(".");
  return (
    Number(expiry) > Date.now() && equal(mac || "", sign("session/" + expiry))
  );
}
