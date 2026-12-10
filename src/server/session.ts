import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";
import { getDb } from "./db";

export type Role = "owner" | "manager" | "staff";
export type Ctx = { userId: string; name: string; email: string; storeId: string; role: Role };

/** The signed-in user, or null. Reads the session cookie and checks it against the auth schema. */
export async function currentUser(): Promise<{ id: string; name: string; email: string } | null> {
  const s = await getAuth().api.getSession({ headers: await headers() });
  return s ? { id: s.user.id, name: s.user.name, email: s.user.email } : null;
}

/**
 * The signed-in user and the store they act for. Membership is read with the user's own identity,
 * so row level security decides which stores exist for them. Redirects to sign-in when there is no
 * session or no membership. Every server action starts here: the UI is never the check.
 */
export async function requireStore(): Promise<Ctx> {
  const user = await currentUser();
  if (!user) redirect("/store/sign-in");
  const db = getDb();
  if (!db) throw new Error("The store database is not configured.");
  const [rows] = await db.asUser(user.id, [
    {
      text: "select store_id, role from public.store_members where user_id = $1 order by role = 'owner' desc, store_id limit 1",
      params: [user.id],
    },
  ]);
  const m = rows?.[0];
  if (!m) redirect("/store/sign-in?reason=no-store");
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    storeId: String(m.store_id),
    role: m.role as Role,
  };
}
