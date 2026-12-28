import fs from "fs";
import path from "path";
import { pool } from "./pool";

export async function setupDatabase(): Promise<void> {
  const schemaPath = path.join(__dirname, "../../db/schema.sql");
  const schema = fs.readFileSync(schemaPath, "utf8");
  await pool.query(schema);
}