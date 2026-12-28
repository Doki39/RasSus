import type { Ticket, TicketStatus } from "../types";
import { pool } from "./pool";

function mapTicket(row: {
  id: number;
  narudzba_id: number;
  ime_stola: string;
  jelo_id: number;
  jelo_naziv: string;
  kolicina: number;
  status: TicketStatus;
  created_at: Date;
}): Ticket {
  return {
    id: row.id,
    narudzba_id: row.narudzba_id,
    ime_stola: row.ime_stola,
    jelo_id: row.jelo_id,
    jelo_naziv: row.jelo_naziv,
    kolicina: row.kolicina,
    status: row.status,
    created_at: row.created_at.toISOString(),
  };
}

export async function createTicketsFromOrder(payload: {
  narudzbaId: number;
  imeStola: string;
  stavke: { jeloId: number; naziv: string; kolicina: number }[];
}): Promise<Ticket[]> {
  const client = await pool.connect();
  const created: Ticket[] = [];
  try {
    await client.query("BEGIN");
    for (const stavka of payload.stavke) {
      const { rows } = await client.query(
        `INSERT INTO tickets (narudzba_id, ime_stola, jelo_id, jelo_naziv, kolicina, status)
         VALUES ($1, $2, $3, $4, $5, 'NOVO')
         RETURNING id, narudzba_id, ime_stola, jelo_id, jelo_naziv, kolicina, status, created_at`,
        [
          payload.narudzbaId,
          payload.imeStola,
          stavka.jeloId,
          stavka.naziv,
          stavka.kolicina,
        ],
      );
      created.push(mapTicket(rows[0]));
    }
    await client.query("COMMIT");
    return created;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getTickets(status?: TicketStatus): Promise<Ticket[]> {
  const query = status
    ? `SELECT id, narudzba_id, ime_stola, jelo_id, jelo_naziv, kolicina, status, created_at
       FROM tickets WHERE status = $1 ORDER BY created_at ASC`
  : `SELECT id, narudzba_id, ime_stola, jelo_id, jelo_naziv, kolicina, status, created_at
       FROM tickets ORDER BY created_at ASC`;
  const params = status ? [status] : [];
  const { rows } = await pool.query(query, params);
  return rows.map(mapTicket);
}

export async function updateTicketStatus(
  id: number,
  status: TicketStatus,
): Promise<Ticket | null> {
  const { rows } = await pool.query(
    `UPDATE tickets SET status = $2 WHERE id = $1
     RETURNING id, narudzba_id, ime_stola, jelo_id, jelo_naziv, kolicina, status, created_at`,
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