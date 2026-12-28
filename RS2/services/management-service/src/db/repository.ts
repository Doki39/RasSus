import type { CommunicationMode, Jelo, NovoJelo } from "../types";
import { pool } from "./pool";

function mapJelo(row: {
  id: number;
  naziv: string;
  kategorija: string;
  cijena: string;
}): Jelo {
  return {
    id: row.id,
    naziv: row.naziv,
    kategorija: row.kategorija,
    cijena: Number(row.cijena),
  };
}

export async function getJelovnik(): Promise<Jelo[]> {
  const { rows } = await pool.query(
    "SELECT id, naziv, kategorija, cijena FROM jelovnik ORDER BY id",
  );
  return rows.map(mapJelo);
}

export async function getJeloById(id: number): Promise<Jelo | null> {
  const { rows } = await pool.query(
    "SELECT id, naziv, kategorija, cijena FROM jelovnik WHERE id = $1",
    [id],
  );
  if (!rows[0]) {
    return null;
  }
  return mapJelo(rows[0]);
}

export async function createJelo(tijelo: NovoJelo): Promise<Jelo> {
  const { rows } = await pool.query(
    "INSERT INTO jelovnik (naziv, kategorija, cijena) VALUES ($1, $2, $3) RETURNING id, naziv, kategorija, cijena",
    [tijelo.naziv.trim(), tijelo.kategorija.trim(), tijelo.cijena],
  );
  return mapJelo(rows[0]);
}

export async function validateStavke(
  stavke: { jeloId: number; kolicina: number }[],
): Promise<{
  valid: boolean;
  poruka: string;
  stavke: { jeloId: number; naziv: string; kolicina: number; cijena: number; ukupno: number }[];
  ukupno: number;
}> {
  const jelovnik = await getJelovnik();
  const mapa = new Map(jelovnik.map((j) => [j.id, j]));
  const validated: {
    jeloId: number;
    naziv: string;
    kolicina: number;
    cijena: number;
    ukupno: number;
  }[] = [];

  for (const s of stavke) {
    if (s.kolicina <= 0) {
      continue;
    }
    const jelo = mapa.get(s.jeloId);
    if (!jelo) {
      return {
        valid: false,
        poruka: `Jelo id=${s.jeloId} ne postoji.`,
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
    return {
      valid: false,
      poruka: "Nema valjanih stavki.",
      stavke: [],
      ukupno: 0,
    };
  }

  const ukupno = validated.reduce((sum, s) => sum + s.ukupno, 0);
  return { valid: true, poruka: "OK", stavke: validated, ukupno };
}

export async function zabiljeziNarudzbu(
  narudzbaId: number,
  imeStola: string,
  ukupno: number,
): Promise<void> {
  await pool.query(
    "INSERT INTO narudzba_zapisi (narudzba_id, ime_stola, ukupno) VALUES ($1, $2, $3)",
    [narudzbaId, imeStola, ukupno],
  );
}

export async function getIzvjestaj(): Promise<{
  broj_jela: number;
  broj_narudzbi: number;
  ukupni_promet: number;
}> {
  const jela = await pool.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM jelovnik",
  );
  const narudzbe = await pool.query<{ count: string; sum: string | null }>(
    "SELECT COUNT(*)::text AS count, COALESCE(SUM(ukupno), 0)::text AS sum FROM narudzba_zapisi",
  );
  return {
    broj_jela: Number(jela.rows[0].count),
    broj_narudzbi: Number(narudzbe.rows[0].count),
    ukupni_promet: Number(narudzbe.rows[0].sum ?? 0),
  };
}

export async function pingDatabase(): Promise<void> {
  await pool.query("SELECT 1");
}

export async function getKomunikacijaMode(): Promise<CommunicationMode> {
  const { rows } = await pool.query<{ vrijednost: string }>(
    "SELECT vrijednost FROM postavke WHERE kljuc = 'komunikacija'",
  );
  const value = rows[0]?.vrijednost?.toLowerCase();
  return value === "async" ? "async" : "sync";
}

export async function setKomunikacijaMode(mode: CommunicationMode): Promise<CommunicationMode> {
  await pool.query(
    `INSERT INTO postavke (kljuc, vrijednost) VALUES ('komunikacija', $1)
     ON CONFLICT (kljuc) DO UPDATE SET vrijednost = EXCLUDED.vrijednost`,
    [mode],
  );
  return mode;
}