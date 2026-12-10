import { neon } from "@neondatabase/serverless";
import { env } from "./env";

export type Row = Record<string, unknown>;
export type Statement = { text: string; params?: unknown[] };

/**
 * The only door to the database. Everything else in the app talks to this interface, so the provider
 * can change (Neon today, Amplify's serverless PostgreSQL later) without touching callers.
 * Row level security needs to know who is asking: `asUser` sets `app.uid` for one transaction,
 * which is what `auth.uid()` reads in the schema.
 */
export interface Db {
  /** Runs statements as an anonymous caller (no policies match, only public functions work). */
  query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]>;
  /** Runs statements in one transaction as the given user. Returns one result per statement. */
  asUser(userId: string, statements: Statement[]): Promise<Row[][]>;
}

function neonDb(url: string): Db {
  const sql = neon(url);
  return {
    query: async <T extends Row = Row>(text: string, params: unknown[] = []) =>
      (await sql.query(text, params)) as T[],
    asUser: async (userId, statements) => {
      const results = await sql.transaction([
        sql.query("select set_config('app.uid', $1, true)", [userId]),
        ...statements.map((s) => sql.query(s.text, s.params ?? [])),
      ]);
      return (results as Row[][]).slice(1);
    },
  };
}

/** Null when no database is configured (the shopper app and the on-device console need none). */
export function getDb(url = env().DATABASE_URL): Db | null {
  if (!url) return null;
  switch (env().DB_PROVIDER) {
    case "neon":
      return neonDb(url);
  }
}
