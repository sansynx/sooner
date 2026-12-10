"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getAuth } from "./auth";
import { getDb } from "./db";
import { requireStore } from "./session";

export type Member = {
  userId: string;
  name: string;
  email: string;
  role: "owner" | "manager" | "staff";
};
type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };

const FAIL = "That did not go through.";

async function asUser(userId: string, text: string, params: unknown[]) {
  const db = getDb();
  if (!db) throw new Error("not configured");
  return db.asUser(userId, [{ text, params }]);
}

const id = z.string().min(1).max(64);
const person = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(120),
  role: z.enum(["manager", "staff"]),
});

/** Managers and owners see who works in the store. */
export async function listTeamAction(): Promise<Result<{ members: Member[] }>> {
  const ctx = await requireStore();
  if (ctx.role === "staff")
    return { ok: false, message: "Only managers and owners can see the team." };
  try {
    const [rows] = await asUser(ctx.userId, "select * from public.team_list($1)", [ctx.storeId]);
    return {
      ok: true,
      members: (rows ?? []).map((r) => ({
        userId: String(r.user_id),
        name: String(r.name),
        email: String(r.email),
        role: r.role as Member["role"],
      })),
    };
  } catch {
    return { ok: false, message: FAIL };
  }
}

/**
 * An owner adds a person: creates their sign-in with a one-time password (shown once, never stored in
 * plain text, hashed by Better Auth) and gives them a role in this store. Nobody can sign themselves up.
 */
export async function addMemberAction(input: unknown): Promise<Result<{ password: string }>> {
  const ctx = await requireStore();
  if (ctx.role !== "owner") return { ok: false, message: "Only an owner can add people." };
  const p = person.safeParse(input);
  if (!p.success) return { ok: false, message: "Enter a name, a valid email and a role." };
  const auth = await getAuth().$context;
  if (await auth.internalAdapter.findUserByEmail(p.data.email))
    return { ok: false, message: "That email cannot be added. Use a different one." };
  const password = randomBytes(15).toString("base64url");
  const user = await auth.internalAdapter.createUser(
    { name: p.data.name, email: p.data.email, emailVerified: true },
    { method: "admin" },
  );
  await auth.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await auth.password.hash(password),
  });
  try {
    await asUser(ctx.userId, "select public.team_add($1, $2, $3)", [
      ctx.storeId,
      user.id,
      p.data.role,
    ]);
  } catch {
    await auth.internalAdapter.deleteUser(user.id);
    return { ok: false, message: FAIL };
  }
  return { ok: true, password };
}

export async function setMemberRoleAction(userId: unknown, role: unknown): Promise<Result> {
  const ctx = await requireStore();
  const u = id.safeParse(userId);
  const r = z.enum(["manager", "staff"]).safeParse(role);
  if (!u.success || !r.success) return { ok: false, message: FAIL };
  try {
    await asUser(ctx.userId, "select public.team_set_role($1, $2, $3)", [
      ctx.storeId,
      u.data,
      r.data,
    ]);
    return { ok: true };
  } catch {
    return { ok: false, message: FAIL };
  }
}

/** Removes the person from this store and ends their sessions, so access stops now. */
export async function removeMemberAction(userId: unknown): Promise<Result> {
  const ctx = await requireStore();
  const u = id.safeParse(userId);
  if (!u.success || u.data === ctx.userId) return { ok: false, message: FAIL };
  try {
    await asUser(ctx.userId, "select public.team_remove($1, $2)", [ctx.storeId, u.data]);
  } catch {
    return { ok: false, message: FAIL };
  }
  const auth = await getAuth().$context;
  await auth.internalAdapter.deleteUserSessions(u.data).catch(() => undefined);
  return { ok: true };
}
