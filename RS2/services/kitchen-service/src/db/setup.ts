import fs from "fs";
import path from "path";
import { pool } from "./pool";

export async function setupDatabase(): Promise<void> {
  const { rows } = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'tickets' AND column_name = 'jelo_id'
     ) AS exists`,
  );
  if (rows[0]?.exists) {
    await pool.query("DROP TABLE IF EXISTS tickets");
  }

  const schemaPath = path.join(__dirname, "../../db/schema.sql");
  const schema = fs.readFileSync(schemaPath, "utf8");
  await pool.query(schema);
}