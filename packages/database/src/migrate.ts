/**
 * Runs pending SQL migrations from ./migrations against DATABASE_URL.
 * Usage: pnpm --filter @flowcheck/database db:migrate
 */
import { fileURLToPath } from "node:url";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(here, "../migrations");

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL ?? "postgres://flowcheck:flowcheck@localhost:5432/flowcheck";
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const db = drizzle(pool);
    await migrate(db, { migrationsFolder });
    console.log("[database] migrations applied");
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error("[database] migration failed", error);
  process.exit(1);
});
