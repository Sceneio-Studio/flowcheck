import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDb, type DbHandle } from "@flowcheck/database";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(here, "../../packages/database/migrations");

export interface RealPostgresTestDatabase extends DbHandle {
  url: string;
  databaseName: string;
  close: () => Promise<void>;
}

/**
 * Create a fresh, real PostgreSQL database for one test file. The caller must
 * provide an administrative PostgreSQL URL; PGlite is never used as a fallback.
 */
export async function createRealPostgresTestDatabase(): Promise<RealPostgresTestDatabase> {
  const adminUrl = process.env.FLOWCHECK_TEST_POSTGRES_ADMIN_URL;
  if (!adminUrl) throw new Error("FLOWCHECK_TEST_POSTGRES_ADMIN_URL is required");

  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  const databaseName = `flowcheck_test_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  await admin.query(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(adminUrl);
  url.pathname = `/${databaseName}`;
  const handle = createDb(url.toString(), 4);

  try {
    // A fresh database plus a second migration run verifies both reproducible
    // installation and idempotent migration behavior.
    await migrate(handle.db, { migrationsFolder });
    await migrate(handle.db, { migrationsFolder });
  } catch (error) {
    await handle.close();
    await admin.query(`DROP DATABASE "${databaseName}" WITH (FORCE)`);
    await admin.end();
    throw error;
  }

  return {
    ...handle,
    url: url.toString(),
    databaseName,
    close: async () => {
      try {
        await handle.close();
        await admin.query(`DROP DATABASE "${databaseName}" WITH (FORCE)`);
      } finally {
        await admin.end();
      }
    },
  };
}
