"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupDatabase = setupDatabase;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const pool_1 = require("./pool");
const seed_1 = require("./seed");
async function setupDatabase() {
    const schemaPath = path_1.default.join(__dirname, "../../db/schema.sql");
    const schema = fs_1.default.readFileSync(schemaPath, "utf8");
    await pool_1.pool.query(schema);
    const { rows } = await pool_1.pool.query("SELECT COUNT(*)::text AS count FROM jelovnik");
    await pool_1.pool.query(`INSERT INTO postavke (kljuc, vrijednost) VALUES ('komunikacija', 'sync')
     ON CONFLICT (kljuc) DO NOTHING`);
    if (Number(rows[0].count) === 0) {
        for (const jelo of seed_1.pocetniJelovnik) {
            await pool_1.pool.query("INSERT INTO jelovnik (naziv, kategorija, cijena) VALUES ($1, $2, $3)", [jelo.naziv, jelo.kategorija, jelo.cijena]);
        }
    }
}
