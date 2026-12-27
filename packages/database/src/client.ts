import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { schema } from "./schema.js";

export type Database = NodePgDatabase<typeof schema>;

export interface DbHandle {
  db: Database;
  pool: Pool;
  close: () => Promise<void>;
}

/** Create a Drizzle + node-postgres handle. Production path (real PostgreSQL). */
export function createDb(databaseUrl: string, maxConnections = 10): DbHandle {
  const pool = new Pool({ connectionString: databaseUrl, max: maxConnections });
  const db = drizzle(pool, { schema });
  return {
    db,
    pool,
    close: async () => {
      await pool.end();
    },
  };
}
