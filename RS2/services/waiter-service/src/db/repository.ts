import type {
  Jelo,
  Narudzba,
  NovaNarudzba,
  StavkaNarudzbe,
  StatusKuhinje,
} from "../types";
import { pool } from "./pool";

export async function upsertJelovnikCache(jelovnik: Jelo[]): Promise<void> {
  await replaceJelovnikCache(jelovnik);
}

export async function replaceJelovnikCache(jelovnik: Jelo[]): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (jelovnik.length === 0) {
      await client.query("DELETE FROM jelovnik_cache");
    } else {
      const ids = jelovnik.map((j) => j.id);
      await client.query("DELETE FROM jelovnik_cache WHERE NOT (id = ANY($1::int[]))", [
        ids,
      ]);
      for (const jelo of jelovnik) {
        await client.query(
          `INSERT INTO jelovnik_cache (id, naziv, kategorija, cijena, azurirano)
           VALUES ($1, $2, $3, $4, NOW())
           ON CONFLICT (id) DO UPDATE SET
             naziv = EXCLUDED.naziv,
             kategorija = EXCLUDED.kategorija,
             cijena = EXCLUDED.cijena,
             azurirano = NOW()`,
          [jelo.id, jelo.naziv, jelo.kategorija, jelo.cijena],
        );
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getJelovnikCache(): Promise<Jelo[]> {
  const { rows } = await pool.query(
    "SELECT id, naziv, kategorija, cijena FROM jelovnik_cache ORDER BY id",
  );
  return rows.map((row: { id: number; naziv: string; kategorija: string; cijena: string }) => ({
    id: row.id,
    naziv: row.naziv,
    kategorija: row.kategorija,
    cijena: Number(row.cijena),
  }));
}

export async function validateFromCache(
  stavke: { jeloId: number; kolicina: number }[],
): Promise<{
  valid: boolean;
  poruka: string;
  stavke: StavkaNarudzbe[];
  ukupno: number;
}> {
  const jelovnik = await getJelovnikCache();
  const mapa = new Map(jelovnik.map((j) => [j.id, j]));
  const validated: StavkaNarudzbe[] = [];

  for (const s of stavke) {
    if (s.kolicina <= 0) {
      continue;
    }
    const jelo = mapa.get(s.jeloId);
    if (!jelo) {
      return {
        valid: false,
        poruka: `Jelo id=${s.jeloId} nije u cacheu (management nedostupan?).`,
        stavke: [],
        ukupno: 0,
      };
    }
    validated.push({
      jeloId: jelo.id,
      naziv: jelo.naziv,
      kolicina: s.kolicina,
      cijena: jelo.cijena,
      ukupno: jelo.cijena * s.kolicina,
    });
  }

  if (validated.length === 0) {
    return { valid: false, poruka: "Nema valjanih stavki.", stavke: [], ukupno: 0 };
  }

  const ukupno = validated.reduce((sum, s) => sum + s.ukupno, 0);
  return { valid: true, poruka: "OK (cache)", stavke: validated, ukupno };
}

export async function createNarudzba(
  tijelo: NovaNarudzba,
  stavke: StavkaNarudzbe[],
  ukupno: number,
): Promise<Narudzba> {
  const imeStola = tijelo.ime_stola.trim();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const narudzbaResult = await client.query<{ id: number }>(
      "INSERT INTO narudzbe (ime_stola, ukupno, status_kuhinje) VALUES ($1, $2, 'POSLANO') RETURNING id",
      [imeStola, ukupno],
    );
    const narudzbaId = narudzbaResult.rows[0].id;

    for (const stavka of stavke) {
      await client.query(
        `INSERT INTO narudzba_stavke (narudzba_id, jelo_id, naziv, kolicina, cijena, ukupno)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          narudzbaId,
          stavka.jeloId,
          stavka.naziv,
          stavka.kolicina,
          stavka.cijena,
          stavka.ukupno,
        ],
      );
    }
    await client.query("COMMIT");

    return {
      id: narudzbaId,
      ime_stola: imeStola,
      stavke,
      ukupno,
      predano_kuhinji: false,
      status_kuhinje: "POSLANO",
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function oznaciPredanoKuhinji(narudzbaId: number): Promise<void> {
  await pool.query(
    `UPDATE narudzbe
     SET predano_kuhinji = TRUE,
         status_kuhinje = CASE WHEN status_kuhinje = 'POSLANO' THEN 'PREDANO' ELSE status_kuhinje END
     WHERE id = $1`,
    [narudzbaId],
  );
}

export async function postaviStatusKuhinje(
  narudzbaId: number,
  statusKuhinje: StatusKuhinje,
): Promise<void> {
  await pool.query(
    `UPDATE narudzbe SET status_kuhinje = $2, predano_kuhinji = TRUE WHERE id = $1`,
    [narudzbaId, statusKuhinje],
  );
}

export async function getNarudzbe(): Promise<Narudzba[]> {
  const { rows: narudzbeRows } = await pool.query<{
    id: number;
    ime_stola: string;
    ukupno: string;
    predano_kuhinji: boolean;
    status_kuhinje: StatusKuhinje;
  }>("SELECT id, ime_stola, ukupno, predano_kuhinji, status_kuhinje FROM narudzbe ORDER BY id DESC");

  const { rows: stavkeRows } = await pool.query<{
    narudzba_id: number;
    jelo_id: number;
    naziv: string;
    kolicina: number;
    cijena: string;
    ukupno: string;
  }>(
    `SELECT narudzba_id, jelo_id, naziv, kolicina, cijena, ukupno
     FROM narudzba_stavke ORDER BY id`,
  );

  const stavkePoNarudzbi = new Map<number, StavkaNarudzbe[]>();
  for (const row of stavkeRows) {
    const lista = stavkePoNarudzbi.get(row.narudzba_id) ?? [];
    lista.push({
      jeloId: row.jelo_id,
      naziv: row.naziv,
      kolicina: row.kolicina,
      cijena: Number(row.cijena),
      ukupno: Number(row.ukupno),
    });
    stavkePoNarudzbi.set(row.narudzba_id, lista);
  }

  return narudzbeRows.map((n) => ({
    id: n.id,
    ime_stola: n.ime_stola,
    ukupno: Number(n.ukupno),
    predano_kuhinji: n.predano_kuhinji,
    status_kuhinje: n.status_kuhinje ?? "POSLANO",
    stavke: stavkePoNarudzbi.get(n.id) ?? [],
  }));
}

export async function pingDatabase(): Promise<void> {
  await pool.query("SELECT 1");
}