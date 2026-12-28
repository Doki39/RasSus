import type { Ticket, TicketStavka, TicketStatus } from "../types";
import { pool } from "./pool";

function parseStavke(raw: unknown): TicketStavka[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map((red) => {
      const s = red as {
        jeloId?: number;
        jelo_id?: number;
        naziv?: string;
        kolicina?: number;
      };
      const jeloId = Number(s.jeloId ?? s.jelo_id);
      const kolicina = Number(s.kolicina);
      const naziv = s.naziv ?? "";
      if (!Number.isFinite(jeloId) || !Number.isFinite(kolicina) || kolicina <= 0) {
        return null;
      }
      return { jeloId, naziv, kolicina };
    })
    .filter((s): s is TicketStavka => s !== null);
}

function mapTicket(row: {
  id: number;
  narudzba_id: number;
  ime_stola: string;
  stavke: unknown;
  status: TicketStatus;
  created_at: Date;
}): Ticket {
  return {
    id: row.id,
    narudzba_id: row.narudzba_id,
    ime_stola: row.ime_stola,
    stavke: parseStavke(row.stavke),
    status: row.status,
    created_at: row.created_at.toISOString(),
  };
}

export async function createTicketFromOrder(payload: {
  narudzbaId: number;
  imeStola: string;
  stavke: { jeloId: number; naziv: string; kolicina: number }[];
}): Promise<Ticket> {
  if (payload.stavke.length === 0) {
    throw new Error("Narudžba mora imati barem jednu stavku.");
  }

  const stavkeJson = JSON.stringify(
    payload.stavke.map((s) => ({
      jeloId: s.jeloId,
      naziv: s.naziv,
      kolicina: s.kolicina,
    })),
  );

  const { rows } = await pool.query(
    `INSERT INTO tickets (narudzba_id, ime_stola, stavke, status)
     VALUES ($1, $2, $3::jsonb, 'NOVO')
     ON CONFLICT (narudzba_id) DO UPDATE
       SET ime_stola = EXCLUDED.ime_stola,
           stavke = EXCLUDED.stavke
     RETURNING id, narudzba_id, ime_stola, stavke, status, created_at`,
    [payload.narudzbaId, payload.imeStola, stavkeJson],
  );

  return mapTicket(rows[0]);
}

export async function getTickets(status?: TicketStatus): Promise<Ticket[]> {
  const query = status
    ? `SELECT id, narudzba_id, ime_stola, stavke, status, created_at
       FROM tickets WHERE status = $1 ORDER BY created_at ASC`
    : `SELECT id, narudzba_id, ime_stola, stavke, status, created_at
       FROM tickets ORDER BY created_at ASC`;
  const params = status ? [status] : [];
  const { rows } = await pool.query(query, params);
  return rows.map(mapTicket);
}

export async function getTicketsByNarudzbaId(narudzbaId: number): Promise<Ticket[]> {
  const { rows } = await pool.query(
    `SELECT id, narudzba_id, ime_stola, stavke, status, created_at
     FROM tickets WHERE narudzba_id = $1`,
    [narudzbaId],
  );
  return rows.map(mapTicket);
}

export async function updateTicketStatus(
  id: number,
  status: TicketStatus,
): Promise<Ticket | null> {
  const { rows } = await pool.query(
    `UPDATE tickets SET status = $2 WHERE id = $1
     RETURNING id, narudzba_id, ime_stola, stavke, status, created_at`,
    [id, status],
  );
  if (!rows[0]) {
    return null;
  }
  return mapTicket(rows[0]);
}

export async function pingDatabase(): Promise<void> {
  await pool.query("SELECT 1");
}