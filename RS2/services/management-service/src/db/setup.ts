import fs from "fs";
import path from "path";
import { pool } from "./pool";
import { pocetniJelovnik } from "./seed";

export async function setupDatabase(): Promise<void> {
  const schemaPath = path.join(__dirname, "../../db/schema.sql");
  const schema = fs.readFileSync(schemaPath, "utf8");
  await pool.query(schema);

  const { rows } = await pool.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM jelovnik",
  );
  await pool.query(
    `INSERT INTO postavke (kljuc, vrijednost) VALUES ('komunikacija', 'sync')
     ON CONFLICT (kljuc) DO NOTHING`,
  );

  if (Number(rows[0].count) === 0) {
    for (const jelo of pocetniJelovnik) {
      await pool.query(
        "INSERT INTO jelovnik (naziv, kategorija, cijena) VALUES ($1, $2, $3)",
        [jelo.naziv, jelo.kategorija, jelo.cijena],
      );
    }
  }
}