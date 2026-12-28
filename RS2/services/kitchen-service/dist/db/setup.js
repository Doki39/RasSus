"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupDatabase = setupDatabase;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const pool_1 = require("./pool");
async function setupDatabase() {
    const { rows } = await pool_1.pool.query(`SELECT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'tickets' AND column_name = 'jelo_id'
     ) AS exists`);
    if (rows[0]?.exists) {
        await pool_1.pool.query("DROP TABLE IF EXISTS tickets");
    }
    const schemaPath = path_1.default.join(__dirname, "../../db/schema.sql");
    const schema = fs_1.default.readFileSync(schemaPath, "utf8");
    await pool_1.pool.query(schema);
}
