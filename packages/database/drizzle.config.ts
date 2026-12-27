import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://flowcheck:flowcheck@localhost:5432/flowcheck",
  },
  verbose: true,
  strict: true,
});
