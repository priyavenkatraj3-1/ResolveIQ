import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";
import { config } from "../config.js";

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), "migrations");

/** Creates the target database if it does not exist yet (local dev convenience). */
async function ensureDatabase(): Promise<void> {
  const url = new URL(config.databaseUrl);
  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!dbName) return;
  const adminUrl = new URL(config.databaseUrl);
  adminUrl.pathname = "/postgres";
  const admin = new pg.Client({
    connectionString: adminUrl.toString(),
    ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
  });
  try {
    await admin.connect();
    const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (!rowCount) {
      await admin.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`);
      console.log(`[migrate] created database ${dbName}`);
    }
  } catch (err) {
    // Hosted providers often don't allow connecting to "postgres"; the DB already exists there.
    console.warn(`[migrate] skipped database creation check: ${(err as Error).message}`);
  } finally {
    await admin.end().catch(() => {});
  }
}

export async function runMigrations(): Promise<void> {
  await ensureDatabase();
  const client = new pg.Client({
    connectionString: config.databaseUrl,
    ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
  });
  await client.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    const applied = new Set(
      (await client.query<{ name: string }>("SELECT name FROM schema_migrations")).rows.map((r) => r.name),
    );
    const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = readFileSync(join(migrationsDir, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
        await client.query("COMMIT");
        console.log(`[migrate] applied ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
      }
    }
  } finally {
    await client.end();
  }
}

// Run directly: `npm run db:migrate`
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runMigrations()
    .then(() => console.log("[migrate] up to date"))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
