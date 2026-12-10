import { neon } from "@neondatabase/serverless";
import {
  type CompiledQuery,
  type DatabaseConnection,
  type Dialect,
  type Driver,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type QueryResult,
} from "kysely";

/**
 * A Kysely dialect over Neon's HTTP driver, so sign-in works where raw Postgres ports are closed and
 * on serverless runtimes. Each statement is its own request; transactions are not available, which
 * Better Auth does not need.
 */
export function neonHttpDialect(url: string): Dialect {
  const sql = neon(url);
  const connection: DatabaseConnection = {
    async executeQuery<R>(q: CompiledQuery): Promise<QueryResult<R>> {
      const res = await sql.query(q.sql, [...q.parameters], { fullResults: true });
      return { rows: res.rows as R[], numAffectedRows: BigInt(res.rowCount ?? 0) };
    },
    // biome-ignore lint/correctness/useYield: streaming is not supported over HTTP
    async *streamQuery() {
      throw new Error("streaming is not supported");
    },
  };
  const driver: Driver = {
    init: async () => {},
    acquireConnection: async () => connection,
    beginTransaction: async () => {},
    commitTransaction: async () => {},
    rollbackTransaction: async () => {},
    releaseConnection: async () => {},
    destroy: async () => {},
  };
  return {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => driver,
    createIntrospector: (db) => new PostgresIntrospector(db),
    createQueryCompiler: () => new PostgresQueryCompiler(),
  };
}
