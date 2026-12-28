"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getJelovnik = getJelovnik;
exports.getJeloById = getJeloById;
exports.createJelo = createJelo;
exports.validateStavke = validateStavke;
exports.zabiljeziNarudzbu = zabiljeziNarudzbu;
exports.getIzvjestaj = getIzvjestaj;
exports.pingDatabase = pingDatabase;
exports.getKomunikacijaMode = getKomunikacijaMode;
exports.setKomunikacijaMode = setKomunikacijaMode;
const pool_1 = require("./pool");
function mapJelo(row) {
    return {
        id: row.id,
        naziv: row.naziv,
        kategorija: row.kategorija,
        cijena: Number(row.cijena),
    };
}
async function getJelovnik() {
    const { rows } = await pool_1.pool.query("SELECT id, naziv, kategorija, cijena FROM jelovnik ORDER BY id");
    return rows.map(mapJelo);
}
async function getJeloById(id) {
    const { rows } = await pool_1.pool.query("SELECT id, naziv, kategorija, cijena FROM jelovnik WHERE id = $1", [id]);
    if (!rows[0]) {
        return null;
    }
    return mapJelo(rows[0]);
}
async function createJelo(tijelo) {
    const { rows } = await pool_1.pool.query("INSERT INTO jelovnik (naziv, kategorija, cijena) VALUES ($1, $2, $3) RETURNING id, naziv, kategorija, cijena", [tijelo.naziv.trim(), tijelo.kategorija.trim(), tijelo.cijena]);
    return mapJelo(rows[0]);
}
async function validateStavke(stavke) {
    const jelovnik = await getJelovnik();
    const mapa = new Map(jelovnik.map((j) => [j.id, j]));
    const validated = [];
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
async function zabiljeziNarudzbu(narudzbaId, imeStola, ukupno) {
    await pool_1.pool.query("INSERT INTO narudzba_zapisi (narudzba_id, ime_stola, ukupno) VALUES ($1, $2, $3)", [narudzbaId, imeStola, ukupno]);
}
async function getIzvjestaj() {
    const jela = await pool_1.pool.query("SELECT COUNT(*)::text AS count FROM jelovnik");
    const narudzbe = await pool_1.pool.query("SELECT COUNT(*)::text AS count, COALESCE(SUM(ukupno), 0)::text AS sum FROM narudzba_zapisi");
    return {
        broj_jela: Number(jela.rows[0].count),
        broj_narudzbi: Number(narudzbe.rows[0].count),
        ukupni_promet: Number(narudzbe.rows[0].sum ?? 0),
    };
}
async function pingDatabase() {
    await pool_1.pool.query("SELECT 1");
}
async function getKomunikacijaMode() {
    const { rows } = await pool_1.pool.query("SELECT vrijednost FROM postavke WHERE kljuc = 'komunikacija'");
    const value = rows[0]?.vrijednost?.toLowerCase();
    return value === "async" ? "async" : "sync";
}
async function setKomunikacijaMode(mode) {
    await pool_1.pool.query(`INSERT INTO postavke (kljuc, vrijednost) VALUES ('komunikacija', $1)
     ON CONFLICT (kljuc) DO UPDATE SET vrijednost = EXCLUDED.vrijednost`, [mode]);
    return mode;
}
