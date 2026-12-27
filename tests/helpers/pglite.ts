import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDb, type DbHandle } from "@flowcheck/database";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(here, "../../packages/database/migrations");

export interface TestDatabase extends DbHandle {
  url: string;
  close: () => Promise<void>;
}

/** Real PostgreSQL (WASM) exposed through the PostgreSQL wire protocol. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const pglite = await PGlite.create();
  const server = new PGLiteSocketServer({ db: pglite, host: "127.0.0.1", port: 0, maxConnections: 20 });
  const listening = new Promise<{ port: number }>((resolve, reject) => {
    server.addEventListener("listening", (event) => resolve((event as CustomEvent<{ port: number }>).detail));
    server.addEventListener("error", (event) => reject((event as CustomEvent<Error>).detail));
  });
  await server.start();
  const { port } = await listening;
  const url = `postgres://flowcheck:flowcheck@127.0.0.1:${port}/flowcheck`;
  const handle = createDb(url, 4);
  await migrate(handle.db, { migrationsFolder });
  return {
    ...handle,
    url,
    close: async () => {
      await handle.close();
      await server.stop();
      await pglite.close();
    },
  };
}
