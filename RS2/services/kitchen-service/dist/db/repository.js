"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTicketFromOrder = createTicketFromOrder;
exports.getTickets = getTickets;
exports.getTicketsByNarudzbaId = getTicketsByNarudzbaId;
exports.updateTicketStatus = updateTicketStatus;
exports.pingDatabase = pingDatabase;
const pool_1 = require("./pool");
function parseStavke(raw) {
    if (!Array.isArray(raw)) {
        return [];
    }
    return raw
        .map((red) => {
        const s = red;
        const jeloId = Number(s.jeloId ?? s.jelo_id);
        const kolicina = Number(s.kolicina);
        const naziv = s.naziv ?? "";
        if (!Number.isFinite(jeloId) || !Number.isFinite(kolicina) || kolicina <= 0) {
            return null;
        }
        return { jeloId, naziv, kolicina };
    })
        .filter((s) => s !== null);
}
function mapTicket(row) {
    return {
        id: row.id,
        narudzba_id: row.narudzba_id,
        ime_stola: row.ime_stola,
        stavke: parseStavke(row.stavke),
        status: row.status,
        created_at: row.created_at.toISOString(),
    };
}
async function createTicketFromOrder(payload) {
    if (payload.stavke.length === 0) {
        throw new Error("Narudžba mora imati barem jednu stavku.");
    }
    const stavkeJson = JSON.stringify(payload.stavke.map((s) => ({
        jeloId: s.jeloId,
        naziv: s.naziv,
        kolicina: s.kolicina,
    })));
    const { rows } = await pool_1.pool.query(`INSERT INTO tickets (narudzba_id, ime_stola, stavke, status)
     VALUES ($1, $2, $3::jsonb, 'NOVO')
     ON CONFLICT (narudzba_id) DO UPDATE
       SET ime_stola = EXCLUDED.ime_stola,
           stavke = EXCLUDED.stavke
     RETURNING id, narudzba_id, ime_stola, stavke, status, created_at`, [payload.narudzbaId, payload.imeStola, stavkeJson]);
    return mapTicket(rows[0]);
}
async function getTickets(status) {
    const query = status
        ? `SELECT id, narudzba_id, ime_stola, stavke, status, created_at
       FROM tickets WHERE status = $1 ORDER BY created_at ASC`
        : `SELECT id, narudzba_id, ime_stola, stavke, status, created_at
       FROM tickets ORDER BY created_at ASC`;
    const params = status ? [status] : [];
    const { rows } = await pool_1.pool.query(query, params);
    return rows.map(mapTicket);
}
async function getTicketsByNarudzbaId(narudzbaId) {
    const { rows } = await pool_1.pool.query(`SELECT id, narudzba_id, ime_stola, stavke, status, created_at
     FROM tickets WHERE narudzba_id = $1`, [narudzbaId]);
    return rows.map(mapTicket);
}
async function updateTicketStatus(id, status) {
    const { rows } = await pool_1.pool.query(`UPDATE tickets SET status = $2 WHERE id = $1
     RETURNING id, narudzba_id, ime_stola, stavke, status, created_at`, [id, status]);
    if (!rows[0]) {
        return null;
    }
    return mapTicket(rows[0]);
}
async function pingDatabase() {
    await pool_1.pool.query("SELECT 1");
}
